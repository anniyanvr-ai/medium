# The ego lite Jira Demo, in Text

Subtitle: A three-minute workflow that turns a Jira ticket into a branch and a review comment. Here is the actual output, including the part where the agent stops.

**Published:** 2026-12-05 | **Pillar:** AI Agents / Developer Tools | **Status:** DRAFT → Medium short

**Tags:** ai agents, jira, browser automation, developer tools, ego lite

---

Most browser-agent demos end on a success screen. The interesting part of this one is the pause before it.

The workflow is deliberately small: read a Jira board into a standup note, turn one issue into a git branch, then draft the review comment from the real diff. The agent drives the browser session you are already signed into, so there is no API token and no second login. The write to Jira is the one step it refuses to finish alone.

Here is the workflow in text, with the output you would actually see.

## Start with a fake Jira

```bash
unzip egolite-jira-automation.zip
cd egolite-jira-automation
cp config.lab.json config.json
bash lab/setup-repo.sh
python3 lab/serve.py
```

That serves six issues in project ABC at `http://127.0.0.1:8765`. The lab is a synthetic Jira: a board, issue pages, a comment editor, a status menu. It exists so you can watch the flow before you point an agent at a real project.

## Sample 1: the standup digest

```markdown
# Standup — 2026-12-05

**Project:** ABC
**Source:** http://127.0.0.1:8765/?view=board
**Issues:** 6

## In Progress (2)

- **ABC-101** — Fix SSO redirect loop on login
  - Assignee: arun · http://127.0.0.1:8765/?issue=ABC-101
- **ABC-104** — Flaky test: checkout retry path
  - Assignee: lee · http://127.0.0.1:8765/?issue=ABC-104

## In Review (1)

- **ABC-103** — Upgrade Node runtime to 22
  - Assignee: maya · http://127.0.0.1:8765/?issue=ABC-103
```

That is the whole read path: one page, one extraction pass, grouped by status, with a link back to each issue. No Save, no transition, no git. If the board fails to load, the script writes a warning instead of an empty file.

## Sample 2: the branch

```bash
./run.sh scripts/02-start-issue.mjs ABC-101
```

```text
{
  issue: {
    key: 'ABC-101',
    title: 'Fix SSO redirect loop on login',
    status: 'In Progress',
    assignee: 'arun',
    url: 'http://127.0.0.1:8765/?issue=ABC-101'
  },
  branch: 'feature/ABC-101-fix-sso-redirect-loop-on-login',
  baseBranch: 'main',
  applied: false,
  brief: null,
  jira: { comment: false, status: null }
}

Dry run. Re-run with --apply to create the branch and write the brief.
```

With `--apply`, it creates the branch and writes `.egolite/ABC-101.md` with the description, acceptance criteria, and a working agreement. Jira still has not changed.

## Sample 3: the comment that stops

One sample commit gives the finish step a real diff. It writes a PR draft and pastes this into the Jira comment editor:

```text
Work is ready for review on `feature/ABC-101-fix-sso-redirect-loop-on-login`.

*Commits*
- 1ba9996 Preserve deep link after SSO redirect

*Files changed*
- `M` src/app.js

*PR draft*
`.egolite/pr/ABC-101.md`

egolite-jira:finish:ABC-101:feature/ABC-101-fix-sso-redirect-loop-on-login

_Generated draft. Edit before posting._
```

Then it hands the tab back. You edit, you click Save.

The last line is not decoration. It is an idempotency marker. On a re-run, the script looks for it and skips the draft instead of posting a duplicate. The start step uses a separate `start` marker, so the two phases do not block each other.

## The defaults are the demo

- `dryRun: true`
- `allowWrites: false`
- `stopBeforeSubmit: true`
- `allowDirty: false`

A click is not a save. After a write, the script reads the comment back and checks that the text is actually in the list. If it is not, the run fails loudly.

## Try it

```bash
./run.sh scripts/01-standup-digest.mjs
./run.sh scripts/02-start-issue.mjs ABC-101 --apply
bash lab/make-change.sh
./run.sh scripts/03-finish-issue.mjs ABC-101 --write
```

The last command leaves the comment in the editor and the tab open. That is the end of the demo on purpose.

## What this does not prove

It runs against the lab. The real-Jira selectors are a starting point, not a guarantee. I have not run this against a live Jira or the real `ego-browser` runtime; the scripts were exercised through a CDP stand-in for the Page API. If your instance renders comments differently, run `00-inspect.mjs` and fix the selector pack before you trust a write.

The full walkthrough, the guardrails, and the repo are in the companion article. The point of this one is narrower: the output is boring, and that is what makes it safe.
