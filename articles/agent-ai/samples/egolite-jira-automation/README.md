# egolite-jira-automation

Three small Jira workflows for a coding agent that already has a browser:

1. **Standup digest** — read the board or filter, group issues by status, write Markdown + JSON.
2. **Start issue** — read a Jira ticket, create a git branch, write a local brief.
3. **Finish issue** — turn the branch diff into a PR draft and a Jira comment, then stop before submitting.

The browser layer is [ego lite](https://lite.ego.app/) through the `ego-browser` skill. The git layer is plain `git`. There is no Jira API token, no Playwright install, and no server.

> **Status:** this is a working template, not a turnkey product. The scripts are syntax-checked, the pure functions have tests, and the three workflows have been run end-to-end against the included synthetic lab through a CDP stand-in for the ego-browser Page API. They have not been run against real Jira or the real ego-browser runtime. The lab is synthetic and runs in a normal browser. Real Jira selectors are a starting point: run `scripts/00-inspect.mjs` on your instance and update `config.json`.

---

## Why a browser instead of the Jira API?

Use the Jira REST API when you can. It is better for bulk reads, reporting, and anything you want to run in CI.

Use a browser when the last mile is UI-shaped:

- Jira sits behind SSO and you do not want to mint and rotate API tokens.
- The field you need is rendered by a plugin or a custom app.
- You need to read the board exactly as the team sees it.
- You need to draft a comment in the same editor a human will use.
- The instance is internal and the API is not exposed to your machine.

The interesting part is not "scrape Jira." It is the handoff: the agent reads the ticket, the local repo gets a branch, the diff becomes a review draft, and a human still clicks Save.

---

## Requirements

- macOS or Windows with [ego lite](https://lite.ego.app/download) installed.
- An agent CLI that can load the `ego-browser` skill: Claude Code, Codex, Cursor, OpenCode, and others.
- Node.js 20+ (for the local test runner).
- Python 3 (only for the local lab server and the script templating in `run.sh`).
- Git.
- A Jira account you are already signed into in ego lite.

---

## Quick start: local lab (no Jira account)

The lab is a tiny synthetic Jira clone. It lets you watch the whole flow before you point anything at a real project.

```bash
# 1. Get the repo (unzip the download, or clone your fork)
unzip egolite-jira-automation.zip
cd egolite-jira-automation

# 2. Install the ego-browser skill (the app must also be installed)
npx skills add citrolabs/ego-lite

# 3. Use the lab config and create a throwaway git repo
cp config.lab.json config.json
bash lab/setup-repo.sh

# 4. Serve the lab on http://127.0.0.1:8765
python3 lab/serve.py
```

In a second terminal, run the workflows:

```bash
# Read-only digest
./run.sh scripts/01-standup-digest.mjs

# Dry run: prints the branch it would create
./run.sh scripts/02-start-issue.mjs ABC-101

# Create the branch and the brief
./run.sh scripts/02-start-issue.mjs ABC-101 --apply

# Add one sample commit so the finish workflow has a real diff
bash lab/make-change.sh

# Build the PR draft from the branch diff
./run.sh scripts/03-finish-issue.mjs ABC-101
```

To exercise the Jira writes in the lab, use a second issue so the branch does
not already exist:

```bash
# Comment and move ABC-102 to In Progress
./run.sh scripts/02-start-issue.mjs ABC-102 --apply --write

# Draft a comment for ABC-102 and hand control to you
./run.sh scripts/03-finish-issue.mjs ABC-102 --write
```

The second command stops with the comment already pasted into the editor. Review it in ego lite, edit it if you want, and click **Save** yourself.

---

## Real Jira setup

```bash
cp config.example.json config.json
```

Edit `config.json`:

| Field | What to put there |
|---|---|
| `jira.baseUrl` | `https://your-domain.atlassian.net` |
| `jira.sourceUrl` | Your board or filter URL, e.g. `/jira/software/projects/ABC/boards/1` or `/issues/?filter=12345` |
| `jira.projectKey` | `ABC` |
| `git.repoPath` | Absolute path to the repo you want branches in |
| `git.baseBranch` | `main` (or `develop`) |
| `safety.allowWrites` | Keep `false` until you have run the read-only flows |

Then inspect the page before trusting any selector:

```bash
./run.sh scripts/00-inspect.mjs
```

It saves a full-page snapshot under `out/` and prints candidate links. Compare the snapshot with `config.json` and update the selector packs. Jira Cloud and Jira Data Center do not share a DOM.

Once the read-only digest works:

```bash
# Still read-only: prints the branch, writes nothing
./run.sh scripts/02-start-issue.mjs ABC-123

# Create the branch and the local brief
./run.sh scripts/02-start-issue.mjs ABC-123 --apply
```

To let the script comment and transition the issue, set `safety.allowWrites` to `true` and pass `--write`. To let it click Save on a comment, also set `safety.stopBeforeSubmit` to `false` and pass `--submit`. Do that only in a test project first.

---

## Commands

| Command | Writes to Jira? | Writes to git? | What it does |
|---|---|---|---|
| `./run.sh scripts/00-inspect.mjs [url]` | No | No | Saves a snapshot and lists browse links |
| `./run.sh scripts/01-standup-digest.mjs [url]` | No | No | Writes `out/standup-YYYY-MM-DD.md` and `.json` |
| `./run.sh scripts/02-start-issue.mjs ABC-123` | No | No | Prints the branch it would create |
| `./run.sh scripts/02-start-issue.mjs ABC-123 --apply` | No | Yes | Creates the branch and `.egolite/ABC-123.md` |
| `./run.sh scripts/02-start-issue.mjs ABC-123 --apply --write` | Yes | Yes | Comments and moves the issue to In Progress |
| `./run.sh scripts/03-finish-issue.mjs ABC-123` | No | No | Writes `.egolite/pr/ABC-123.md` |
| `./run.sh scripts/03-finish-issue.mjs ABC-123 --write` | Draft only | No | Pastes the comment, then hands control to you |
| `./run.sh scripts/03-finish-issue.mjs ABC-123 --write --submit` | Yes | No | Saves the comment when `stopBeforeSubmit` is `false` |

`--keep` keeps the browser page open for review:

```bash
./run.sh scripts/01-standup-digest.mjs --keep
```

Use a different config without copying files:

```bash
EGOLITE_JIRA_CONFIG=config.lab.json ./run.sh scripts/01-standup-digest.mjs
```

---

## How it works

```
┌──────────────────────┐      ┌──────────────────────┐
│ Jira board / filter  │      │ Jira issue page      │
│ (you are logged in)  │      │ (you are logged in)  │
└──────────┬───────────┘      └──────────┬───────────┘
           │ snapshot + DOM              │ snapshot + editor
           ▼                             ▼
┌──────────────────────────────────────────────────────┐
│ ego lite Space  ←  ego-browser skill  ←  your agent  │
└──────────┬───────────────────────────────┬───────────┘
           │                               │
           ▼                               ▼
   out/standup-*.md                 draft comment / status
                                           │
                                           ▼
                                  human reviews and saves
           │
           ▼
   git branch + .egolite/ABC-123.md
           │
           ▼
   git log / diff  →  .egolite/pr/ABC-123.md
```

Each script is a Node.js file passed to `ego-browser nodejs`. The runtime gives the script a `taskSpace` and a `page`; the script does the rest with `page.goto`, `page.snapshot`, `page.evaluate`, `page.fill`, `page.click`, `page.keyboard.paste`, `task.handOff`, and `task.finish`.

`run.sh` templates three values into the script before running it: the absolute project root, the absolute config path, and the CLI arguments as JSON. That is necessary because the ego-browser runtime does not inherit your shell's working directory or environment variables.

### Repo layout

```
egolite-jira-automation/
├── run.sh                    # templates paths + args, calls ego-browser
├── config.example.json       # real Jira starting point
├── config.lab.json           # synthetic lab
├── lib/
│   ├── config.mjs            # load + validate config
│   ├── git.mjs               # branch, log, diff helpers
│   ├── jira.mjs              # page reads, comment draft, transition
│   ├── markdown.mjs          # standup, brief, PR, comment templates
│   └── util.mjs              # selectors, text, args, slugs
├── scripts/
│   ├── 00-inspect.mjs
│   ├── 01-standup-digest.mjs
│   ├── 02-start-issue.mjs
│   └── 03-finish-issue.mjs
├── prompts/                  # natural-language versions for your agent
├── lab/                      # synthetic Jira + throwaway git repo
├── tests/test-lib.mjs
└── docs/
    ├── architecture.md
    ├── guardrails.md
    └── jira-selectors.md
```

---

## Safety model

The defaults are deliberately boring:

- **Read-only by default.** `dryRun: true`, `allowWrites: false`.
- **Stop before submit.** `stopBeforeSubmit: true` pastes the comment and calls `task.handOff()`. A human clicks Save.
- **Verify by reading back.** A click receipt is not proof. The scripts read the comment or status after the action.
- **No duplicate comments.** A phase-specific marker (`egolite-jira:start:<KEY>:<BRANCH>` or `egolite-jira:finish:<KEY>:<BRANCH>`) is checked before drafting. Re-running the script does not add another comment, and the start comment does not block the finish comment.
- **No secrets in prompts.** The agent uses the browser's existing login state. Do not paste cookies, passwords, or API tokens into the chat.
- **One issue at a time.** There is no bulk write path in this repo. Add one only after the single-issue flow is boring.
- **Separate profile for automation.** If your Jira admin allows it, use a dedicated browser profile or account so audit logs are unambiguous.

Read [docs/guardrails.md](docs/guardrails.md) before you turn on writes.

---

## Selector drift is the real maintenance cost

Every browser automation project eventually meets a redesign. Jira is no exception. The scripts keep selectors in one place and prefer this order:

1. `data-testid` attributes where Jira provides them.
2. Accessible roles and names (`loc=role:button[name='Save']`).
3. Visible text (`text="In Progress"`).
4. Raw CSS as a last resort.

When something breaks, run the inspector, read the snapshot, and update the smallest selector pack you can. Do not add a chain of five fallbacks and hope. [docs/jira-selectors.md](docs/jira-selectors.md) has the workflow and the common failure modes.

---

## Tests

The pure functions do not need a browser:

```bash
npm test
# or
node tests/test-lib.mjs
```

The scripts themselves need `ego-browser` and a page. The lab is the fastest way to exercise them.

---

## Troubleshooting

**`ego-browser: command not found`**  
Install ego lite, finish onboarding, and reopen your terminal. The skill alone is not the browser.

**`config not found`**  
`cp config.lab.json config.json` for the lab, or `cp config.example.json config.json` for real Jira.

**`No issues found`**  
The board may still be loading, or the selector pack is wrong. The script saves a snapshot under `out/`. Open it and compare. A filter URL is usually more stable than a board URL.

**`Could not find the comment editor`**  
Jira's editor is a rich-text control. Update `selectors.issue.commentEditor` from the snapshot. The script uses `keyboard.paste`, not `fill`, for this reason.

**`Status did not change`**  
Some transitions open a dialog (resolution, required fields). The script stops and asks you to finish manually. That is intentional.

**`Working tree has tracked changes`**  
Commit or stash before `--apply`. The script refuses to create a branch on top of unrelated edits. Untracked files are allowed.

**Login or CAPTCHA**  
The script calls `task.handOff()` and stops. Sign in or solve the challenge in ego lite, then run the script again. Do not ask the model to guess credentials.

---

## What is verified

- The `ego-browser` API shape in these scripts follows the installed usage guide v2.2.1 (ego lite 0.6.3.6, macOS, November 2026).
- The scripts are syntax-checked with Node 25.
- The pure functions have unit tests (`npm test`).
- The lab UI has been exercised in headless Chrome: board render, issue open, comment save, status change, filter view, state persistence, and reset.
- The three workflows were exercised end-to-end against the lab through a CDP stand-in for the ego-browser Page API. That covered list extraction, issue reads, branch creation, comment draft/save, status transition, the duplicate-comment guard, and the stop-before-submit handoff. The stand-in is not the real ego-browser runtime.
- The lab is synthetic and has no real Jira data.
- The ego-browser scripts have not been executed against a live Jira or the real ego-browser runtime in this repo.
- The real-Jira selector pack is a starting point, not a guarantee. Run the inspector on your instance.

---

## License

MIT. See [LICENSE](LICENSE).

Not affiliated with Atlassian. ego lite is a separate product from Citro Labs. Jira is a trademark of Atlassian.
