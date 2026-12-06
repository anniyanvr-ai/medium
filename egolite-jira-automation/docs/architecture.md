# Architecture

## One sentence

The agent drives the Jira UI in an ego lite Space, while the local Node.js runtime does the git work and writes reviewable files.

## Sequence: standup digest

```
run.sh
  └─ ego-browser nodejs < templated script
       ├─ taskSpace("Jira standup 2026-12-05")
       ├─ page.goto(sourceUrl)
       ├─ page.waitForTimeout(1500)
       ├─ isLoginPage? → task.handOff() → stop
       ├─ page.evaluate(...) → issue rows
       ├─ scroll + collect (optional)
       ├─ standupMarkdown(...)
       └─ task.finish({ keep: [] })
```

Output:

- `out/standup-YYYY-MM-DD.md`
- `out/standup-YYYY-MM-DD.json`

## Sequence: start issue

```
run.sh scripts/02-start-issue.mjs ABC-123 --apply
  ├─ assertRepo + assertClean
  ├─ taskSpace("Jira start ABC-123")
  ├─ page.goto(/browse/ABC-123)
  ├─ readIssue(...)
  ├─ branch = feature/ABC-123-<slug>
  ├─ git checkout -b branch main
  ├─ write .egolite/ABC-123.md
  ├─ [--write] draft comment → save → verify
  ├─ [--write] status → In Progress → verify
  └─ task.finish(...)
```

The branch is created only with `--apply` (or `dryRun: false`). The Jira write is a second, explicit opt-in: `--write` plus `safety.allowWrites: true`.

## Sequence: finish issue

```
run.sh scripts/03-finish-issue.mjs ABC-123 --write
  ├─ currentBranch → infer ABC-123
  ├─ taskSpace("Jira finish ABC-123")
  ├─ readIssue(...)
  ├─ git log base..HEAD
  ├─ git diff --stat base...HEAD
  ├─ git diff --name-status base...HEAD
  ├─ write .egolite/pr/ABC-123.md
  ├─ check comments for marker → skip if present
  ├─ draftComment(...)  (keyboard.paste, not fill)
  ├─ task.handOff()     (stop before Save)
  └─ stop
```

If `safety.stopBeforeSubmit` is `false` and you pass `--submit`, the script clicks Save and verifies that the comment is visible.

## Why the scripts are stateless

Each `ego-browser nodejs` invocation is a new Node.js process. JavaScript variables do not survive. The only durable state is:

- the ego lite Space and its Page labels,
- the files under `out/` and `.egolite/`,
- the git repository itself.

That is deliberate. It matches the resumability lesson from long-running jobs: write the state down, verify it independently, and do not trust a process to remember.

## Failure boundaries

| Boundary | What can fail | What the script does |
|---|---|---|
| Login | SSO, CAPTCHA, 2FA | `task.handOff()`, stop |
| Board load | Lazy rendering, virtualized rows | Scroll + collect, save a snapshot if empty |
| Selector | Jira redesign, A/B test | Try the pack, then fail with a snapshot path |
| Comment editor | Rich text, iframe, shadow DOM | `keyboard.paste`, verify by reading comments |
| Transition | Required dialog | Stop and ask the human to finish |
| Git | Dirty tree, missing base branch | Refuse before touching Jira |
| Duplicate | Re-run after a timeout | Marker check before drafting |

## Where the Jira API is better

Use the API for:

- bulk reads and reporting,
- CI jobs that do not have a browser,
- writes that must be transactional,
- anything with more than a handful of issues.

Use this repo for the last mile: the board as the team sees it, the comment editor a human will review, and the local git context the API does not have.
