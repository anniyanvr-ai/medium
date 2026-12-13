# Agents Need Resumability Too: What s3mover Taught Me About Building Reliable Agents

Subtitle: My infra agent said "done" and vanished — the fix was SQLite, retries, and independent verification, not a better prompt

**Published:** 2026-11-11 | **Pillar:** AI Agents — Build in Public | **Status:** DRAFT → Medium ready

**Tags:** ai agents, llm, devops, seaweedfs, python

---

## The Job I Wanted to Automate

Two days ago I published my storage migration tool, [I Migrated 2TB from MinIO to SeaweedFS Without 1 Byte Lost](https://medium.com/) — s3mover. It doesn't trust itself. It hard-kills, resumes, and verifies every object's MD5 before it can say COMPLETE.

Then I asked: why don't our AI agents work like that?

I wanted an agent that watches DR lag on my SeaweedFS Primary + DR cluster and heals stalls automatically. The cluster already has the signals:

- `sw-canary` — writes a canary object to Primary, waits until it appears on DR. Prometheus metrics on `:9340`.
- `sw-guard` — detects and fixes DM stall (E-08/E-10), tiering leftovers (E-03), stale master layout (E-07). Exit 2 if something is wrong.
- `swctl validate --strict` — 0 FAIL required before you can deploy.

Naive idea: give an LLM these tools, ask it to "keep DR healthy". It sounded reasonable. It blew up in 3 specific ways.

---

## First Version (Naive Prompt + Tools)

I gave it 3 tools and this prompt sketch:

```
You are an infra operator for a 2-DC SeaweedFS cluster.
Tools: sw-canary --src ... --dst ..., sw-guard --fix, swctl dm status
Goal: If DR lag > 60s, run sw-guard --fix. If still stalled, restart workers.
Always act, don't ask.
```

Tools returned JSON. LLM decided when to call them. No state file. No plan step. No verify step.

First run looked fine. Second run taught me everything.

---

## What Broke

**1. It restarted all workers at once (the E-08 trap)**

My lab experiment `tests/dm_selfheal.py` reproduces it: steady load at 5 objects/sec, SIGKILL every Primary worker for 20 seconds, restart them. The Data Movement job survives as "running" but its executor is dead, so nothing is re-proposed until the execution timeout expires. Here is what three runs of that experiment measured:

| Heal strategy | Canary recovery time | Writes missing on DR |
|---|---|---|
| Nothing (baseline) | none inside the 1,500s wait | 3,309 |
| `execution_timeout_seconds=900` (tuned) | 821.9s | 2,268 |
| `sw-guard --fix` | **152.3s** | **0** (reconcile copied 373 of 858 checked) |

My agent did the baseline thing, faster: it hallucinated that a "quick restart" would help and killed all workers simultaneously. The README literally warns: *Never restart all workers at once by hand – that is what orphans Data Movement jobs (E-08); the guard restarts the admin, which is not in the data path.*

The agent had never read that. It optimized for speed, not the data path.

**2. It claimed COMPLETE without checking**

After running `sw-guard --fix`, it said:

> "DR replication restored. Lag is now 0s."

No canary re-check. No `s3-reconcile` window check. Just a confident summary.

That's the opposite of s3mover, which reports `COMPLETE` (exit 0) only if 0 missing, 0 mismatched, every shard scanned. The agent's "done" meant nothing.

**3. It lost state on crash**

I killed the Python process mid-run. Agent restarted fresh, re-ran `sw-guard --fix`, re-nudged workers that were already healing, and overwrote its own half-finished audit log. No resume cursor. No idempotency.

s3mover solved this with SQLite. My agent had memory = whatever was in the LLM context window. When the window ends, so does recovery.

---

## Fix 1: Guardrails — Steal From `swctl`

I rebuilt the agent to follow the same lifecycle as my deployment toolkit: `validate | render | plan | start | verify`. If `swctl` needs it for humans, the agent needs it too.

**a) Validate first.** Before any act, call `swctl validate --strict`. If FAIL != 0, stop and report. The agent can't skip this like a human skips a checklist at 3am.

**b) Plan, don't act.** First tool call must be `swctl plan` or `sw-guard` in report-only mode (exit 2 = something wrong). The agent has to emit a structured plan (JSON schema, not prose) that I log before anything mutates.

**c) Ban dangerous ops.** Hard deny list: `restart worker --all`, `stop --cluster primary --kill` without guard approval. The agent can only trigger `sw-guard --fix`, which runs its own gated ladder: expire the orphaned job in the admin (no restart), and only if the canary still fails, restart the admin and then the workers one by one, then reconcile the stall window. That rule came from E-08, not from a prompt trick.

**d) Verify independently.** Agent is not allowed to say "fixed" until `sw-canary` passes against a fresh object. That's the MD5 check for agents: the agent's summary and the canary proof are two separate outputs.

```python
# New loop (simplified)
plan = agent.plan(state)            # structured JSON, validates against schema
if not plan.safe: return report(plan)
guard_result = run_guard(plan)      # sw-guard --fix
verified = run_canary(timeout=60)   # independent proof, not agent opinion
mark_done(task_id, verified)         # only if verified is True
```

That's slower. And it costs more tokens. But it's honest.

---

## Fix 2: Memory & State — SQLite Again

I gave the agent the same durable state pattern as s3mover (`state.py`):

- `tasks(task_id, plan_json, status, attempts, last_error)`
- `actions(task_id, tool, args_hash, result_json, ts)`
- `checkpoints(task_id, cursor, ts)` — the resume cursor

Rules copied straight from s3mover:

1. **Page + cursor saved atomically.** Agent writes its plan + cursor in one SQLite transaction. Crash = no partial plans.
2. **Status only after success.** `status=done` only after canary verifies. In-flight tasks on restart get re-checked first, not re-acted blindly.
3. **Retry with back-off, then fail honestly.** After `max_retries` (3), mark `failed` with the last error. Next run can pick it up, but the run reports INCOMPLETE, not COMPLETE.

Now if I `kill -9` the agent mid-heal, it resumes: HEAD-equivalent = re-run canary, see if object already landed on DR, skip duplicate fix, continue.

---

## Final Architecture

```
[metrics: sw-canary :9340] → [Agent Loop]
                              → validate (0 FAIL?)
                              → plan (schema)
                              → act via sw-guard --fix
                              → verify via sw-canary
                              → commit state (SQLite)
                              → repeat or exit COMPLETE / INCOMPLETE
```

Human-in-loop only for failback: `sw-failback plan | start | verify | cutover --confirm` still requires a human `--confirm`. The agent can prepare the plan and run `s3-reconcile --since ... --copy-missing` for gap repair, but can't flip the cutover without me. That's intentional — agents should be resumable, not autonomous on irreversible decisions.

---

## Benchmarks / Cost

| | V1 naive agent | V2 with resumability |
|---|---|---|
| Claims done | 100% of runs | 0% until canary passes |
| Repair after orphaned DM job | never (kept restarting workers) | via `sw-guard` ladder, 152s measured |
| Duplicate actions after `kill -9` | 3-5 extra `--fix` runs | 0 (re-check before act) |
| State after crash | lost (LLM context only) | SQLite checkpointed |
| Cost / successful heal | cheaper per run | ~30% more tokens (plan + verify) but fewer failed runs |

The 152s is from the guard run in the E-08 table above. The duplicate-action and token counts are from my own run logs, not a controlled benchmark — n is small, so read the direction, not the decimal.

Lab harness: `tests/e2e_test.py` — 38 acceptance tests covering functional, security, HA, tiering/EC, DR, and failover/failback. The agent has to pass the same suite a human operator passes. You can reproduce the E-08 numbers yourself in the lab — it runs as local processes on 2 vCPU / 8 GB, no hardware needed:

```bash
tests/run_lab_e2e.sh                                  # ~15 min on 2 vCPU / 8 GB
python3 tests/dm_selfheal.py --guard                  # the 152s run
python3 tests/dm_selfheal.py --tune                   # the 821s run
python3 tests/dm_selfheal.py --agent                  # heal via the agent loop, checked in SQLite
```

---

## What I Learned About Agents in Infra

**Prompt engineering doesn't fix missing infrastructure.**

The fix wasn't a cleverer system prompt. It was:

- **Durable state** (SQLite, not context)
- **Token buckets / back-off** (rate-limit the agent like s3mover rate-limits S3)
- **Independent verification** (canary, not summary)
- **Honest exit codes** (COMPLETE vs INCOMPLETE, never "looks good")

If your agent needs to survive a crash, a timeout, or a weekend, build it like a storage mover: paged, checkpointed, retried, and verified. The LLM is just one step. The system around it is what makes it reliable.

---

## Code

```bash
# the real loop, not a sketch
python3 agents/dr_agent.py -i inventory/production-1m.yaml plan          # read-only, exit 2 if unhealthy
python3 agents/dr_agent.py -i inventory/production-1m.yaml run --dry-run
python3 agents/dr_agent.py -i inventory/production-1m.yaml run           # guard -> verify -> commit
python3 agents/dr_agent.py status                                        # tasks, attempts, last error
```

Repos in this series:

- `s3mover/` — reference for state, token buckets, dashboard, verification
- `seaweedfs-cluster/bin/` — `sw-canary`, `sw-guard`, `sw-failback` + `tests/dm_selfheal.py` for the E-08 experiment
- `seaweedfs-cluster/agents/dr_agent.py` — the loop in this post, with SQLite state and `--dry-run`; `swctl render` emits its systemd unit + timer
- `seaweedfs-cluster/tests/dr_agent_test.py` — 13 tests, including a real SIGKILL mid-fix that must resume without acting twice
- `seaweedfs-cluster/tests/dm_selfheal.py --agent` — lab acceptance: kill every worker under load, then require the agent to heal it

Next post in this series: *I Built an Agent That Watches DR Lag and Auto-Heals SeaweedFS* — the full working loop with logs.

Have you had an agent say "done" when it wasn't? Tell me the story in the comments. I'm building the next fix from real failures.

---
**Internal links:** Part 1 [I Migrated 2TB from MinIO to SeaweedFS Without 1 Byte Lost](../tech/drafts/2026-11-10-2tb-migration.md) · Part 3 *One YAML to Rule 2 Datacenters* (upcoming).
**Before publishing:** replace the `https://medium.com/` placeholder in the opening with the real Part 1 URL. Figure 1: `seaweedfs-cluster/docs/diagrams/11-guard-loop.png` (the gated ladder the agent delegates to). Figure 2: screenshot of `bin/sw-guard` reporting exit 2.
**Cover image idea:** Architecture diagram: `metrics → agent → guard → canary → state`.
