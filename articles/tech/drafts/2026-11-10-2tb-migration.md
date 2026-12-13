# I Migrated 2TB from MinIO to SeaweedFS Without 1 Byte Lost: s3mover Build Story

Subtitle: Resumable, date-filtered, and kill -9 safe — how I built a migration tool that guarantees 100% transferred

**Published:** 2026-11-10 | **Pillar:** Tech / Storage & Infra | **Status:** DRAFT → Medium ready

**Tags:** storage, s3, minio, seaweedfs, python, devops

---

## The Hook

I had to move a 2TB bucket from MinIO to SeaweedFS. The first attempt with `rclone` died at 3am, OOM'd MinIO, and left me with no idea what actually made it to the destination.

I built `s3mover` so I could kill it at 35%, resume it, and check every single object's MD5 before I could say "100% transferred". 65 tests later, it worked.

---

## What Failed First

- `rclone --max-age` lists the whole bucket in memory — MinIO memory spikes on large buckets
- `mc mirror` restarts from zero after a crash — no durable state
- My first Python script marked objects "done" before the PUT succeeded — a crash meant gaps I couldn't see

S3 has **no server-side date filter**. `ListObjectsV2` can't ask for "June to August only". You have to list everything and filter locally. The trap is doing it in memory.

---

## What I Built

**s3mover:** date-filtered, resumable MinIO → MinIO / SeaweedFS mover.

Three selection modes:
1. Full move
2. Everything from a date (`--mode since --from 2025-06-01`)
3. Between two dates (`--mode between --from 2025-06-01 --to 2025-08-31`)

Key promises:
- **Resume after anything** — Ctrl+C, server restart, network loss, even `kill -9`
- **Live dashboard** on `http://127.0.0.1:8765` — progress, per-folder counts, before/after window
- **Capped memory + RPS** on mover and both servers
- **Move mode deletes source only after verified copy** (size + checksum)

Quick start:
```bash
pip install -r requirements.txt
cp config.example.yaml config.yaml
python -m s3mover plan -c config.yaml   # dry run: counts only
python -m s3mover run -c config.yaml    # transfer + verify + dashboard
```

Exit codes are honest: `0` complete+verified, `2` incomplete/missing, `3` interrupted (resume), `1` config error.

---

## How It Works (The 5 Guarantees)

**1. Paged listing, not in-memory listing**
- Lists **1,000 keys per page**, one prefix at a time
- Each page is written to SQLite immediately with its resume cursor in one transaction
- Listing cost = objects/1000 requests, **not** 2TB downloaded. Only matched objects are downloaded.
- MinIO memory stays flat regardless of bucket size

**2. Durable state + no duplicates**
- Page + cursor saved atomically. Crash = no gaps, no duplicates.
- Object marked done **only after** destination write succeeds.
- In-flight on resume → HEAD check. Identical = skip, else re-copy.

**3. Token buckets + adaptive back-off**
- Two token buckets (`source_rps`, `dest_rps`) shared by all threads
- On 503 / SlowDown / timeouts: rate halves, recovers gradually
- `max_inflight_mb` caps bytes in memory. > `multipart_threshold_mb` streams in parts.

**4. Verification is independent**
After transfer, full destination listing is saved to disk and SQL-joined with expected set. Reports missing, size mismatches, and extra objects. Does not depend on listing order — SeaweedFS lists differently from MinIO.

**5. Honest COMPLETE**
Run reports `COMPLETE` (exit 0) only if: 0 failed/pending, every shard scanned, verification found 0 missing + 0 mismatched.

Extra gotcha I hit: MinIO folder objects (keys ending `/`). SeaweedFS turns them into directories with 0 bytes. s3mover renames to `.folder-object` on SeaweedFS and stores original key in metadata, so they verify correctly instead of silently losing bytes.

---

## Benchmarks / Proof

**65 tests, all passed** (39 unit + 26 integration) — 2026-10-14, Linux, Python 3.13, real SeaweedFS 4.48 cluster (1 master, 3 volume servers).

**6 scenarios, each hard-killed at ~35% and resumed:**
| # | Destination | Mode | Expected | Verified (MD5) | Peak mover RSS |
|---|---|---|---|---|---|
| 1 | MinIO | full | 4,010 | 4,010/4,010 (100%) | 179 MB |
| 2 | MinIO | since 2025-06-01 | 3,008 | 3,008/3,008 | 90 MB |
| 3 | MinIO | between Jun 1-Aug 31 | 2,006 | 2,006/2,006 | 130 MB |
| 4 | SeaweedFS | full | 4,010 | 4,010/4,010 | 186 MB |
| 5 | SeaweedFS | since | 3,008 | 3,008/3,008 | 154 MB |
| 6 | SeaweedFS | between | 2,006 | 2,006/2,006 | 105 MB |

Dataset: 4,010 objects, 152.4 MB including 24MB multipart, zero-byte, unicode keys, 6-deep keys. 8 workers, source 120 rps / dest 240 rps.

**0 objects outside window copied.** 0 failed.

Same pattern tested for graceful stop (25 objects then finish), `kill -9` resume, move mode, and `--rescan`.

> Lesson: SeaweedFS volume servers need enough `-max` slots or pre-grown volumes per bucket (`volume.grow -collection <bucket>`), otherwise PUTs stall with `no writable volumes`. s3mover retries with back-off, but can't invent capacity.

---

## What I'd Do Differently

- Add a metrics endpoint for Prometheus (dashboard is great for humans, but alerts need metrics)
- Support date pruning for `yyyy/mm/dd` folders out-of-box — I added it, but it should be default for large EPCIS-style buckets
- Add a `--fresh` guardrail warning before discarding state

---

## Next in This Series

I'm extending this exact resumability design to **AI Agents** — agents that do infra tasks need the same durable state, retries, and verification. No more "agent says done" without proof.

**Follow for:**
- Part 2: S3 Has No Date Filter — How s3mover Lists 1,000 Keys at a Time Without OOM
- Part 3: One YAML to Rule 2 Datacenters — SeaweedFS Primary+DR

**GitHub:** `s3mover/` + `seaweedfs-cluster/` in this repo. Try `python -m s3mover plan` first — it's a dry run.

What migration horror story have you lived? Drop it in comments, I'll reply.

---
**Internal links to add on Medium:** Link to upcoming Part 2 + Agent AI post *Agents Need Resumability Too*.
**Cover image idea:** Dashboard screenshot: complete, verified 100%, run #1 killed.
