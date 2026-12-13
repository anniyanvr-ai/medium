# Jira Without API Tokens: Automating Ticket-to-Branch With an AI Browser

Subtitle: ego lite gives your coding agent the browser you are already logged into. Here is the Jira + git workflow I built, the guardrails that keep it from writing something stupid, and a repo you can run against a local lab.

**Published:** 2026-12-05 | **Pillar:** AI Agents / Developer Tools | **Status:** DRAFT → Medium ready

**Tags:** ai agents, jira, browser automation, developer tools, ego lite

---

## The 9-Minute Tax

Every ticket starts with the same ritual.

Open Jira. Find the issue. Copy the key. Create a branch. Paste the summary into a scratch file. Skim the acceptance criteria. Forget one of them. Two days later, write a comment that says "done" and hope the reviewer can reconstruct what changed.

None of that is hard. It is just tax. It is also exactly the kind of work an agent should take off your plate, because the steps are repetitive, the inputs are already on screen, and the output is easy to verify.

So I wired it up. The agent opens Jira in [ego lite](https://lite.ego.app/), reads the ticket you are already allowed to see, proposes a branch, and — after you approve — creates it in your local repo and drafts the review comment from the actual diff. By default, it stops before submitting anything.

This post is the workflow, the code, and the failure modes. The sample repo is at the end. It includes a synthetic Jira lab, so you can run the whole thing before you point it at a real project.

One thing up front: **the agent does not get an API token.** It uses the browser session you already have. That is the point, and also the risk.

---

## What ego lite Actually Is

I watched two ego lite videos before I wired this up:

- **"AI Browser Can Automate Your Workflows"** — a sponsored walkthrough with two live tasks: a Google Jobs search and a Redfin mortgage calculation. The Redfin run hits bot detection, hands control to the human, and resumes after the challenge.
- **"AI Agents + ego lite: Automate Websites Without APIs"** — a setup-and-demo video: install the app, add the `ego-browser` skill, research events, mine complaints on X, fill a long multi-step form with a $25,000 request, and stop before submitting.

Both videos show the same core idea, and it is a good one: the agent should not get another browser. It should get **your** browser, with your logins, in a separate workspace.

ego lite is a Chromium browser for macOS and Windows. The `ego-browser` skill is the connection layer. Your agent writes a JavaScript snippet that calls browser helpers — `goto`, `snapshot`, `click`, `fill`, `waitForSelector`, `evaluate`, `keyboard.paste` — and the runtime executes it in a Space. A Space is an isolated workspace inside the same browser, so the agent does not steal your tabs or your mouse.

The important architectural difference is the unit of work. Most browser tools make the agent go one command at a time: click, wait, read, click, wait. ego lite lets the agent write a short program that does several actions in one pass, then observes the result. That is why it can be faster and cheaper on complex tasks, and why the code in this post looks like code instead of a chain of tool calls.

What ego lite is **not**: a magic selector engine. It still has to find the right button. Jira still changes its DOM. The agent still needs a guardrail.

The vendor's own benchmark claims 47–63% faster runs, a 93.5% success rate, and about $1.64 per task across 31 complex tasks. I did not reproduce those numbers. Treat them as the vendor's measurement, not a law of nature. The workflow below is useful even if the speedup is smaller on your machine.

---

## Why Jira Is the Right Test

Jira has an API. For a lot of work, you should use it. Bulk reads, reporting, CI jobs, and anything that must be transactional are better through REST than through a browser.

But the last mile of a developer's day is UI-shaped:

- The board is the source of truth for what the team is actually doing.
- The issue view renders custom fields and plugins that the API may expose, but not in the shape you need.
- The comment editor is where a human will review your update.
- The instance may sit behind SSO, a VPN, or a corporate proxy that makes token management someone else's full-time job.
- You may not have permission to create an API token at all.

ego lite is a good fit for that last mile. It is a bad fit for "update 400 issues." The repo is deliberately scoped to one issue at a time.

The workflow has three moves:

```
Jira board / filter  ──read──>  standup-YYYY-MM-DD.md
Jira issue           ──read──>  git branch + .egolite/ABC-123.md
git log / diff       ──read──>  .egolite/pr/ABC-123.md
                                      │
                                      ▼
                              draft Jira comment
                                      │
                                      ▼
                              human clicks Save
```

The agent reads. The local Node.js runtime writes files and runs git. The human approves the write to Jira.

That split is the whole design. The browser is the input surface. Git is the local context. The human is the commit gate.

---

## Setup

You need ego lite, an agent CLI that can load the skill, Node 20+, Python 3, and git. The repo has no npm dependencies.

```bash
# Download egolite-jira-automation.zip from this post, then unzip it
unzip egolite-jira-automation.zip
cd egolite-jira-automation

# The app must be installed; this adds the skill to your agent
npx skills add citrolabs/ego-lite

# Start with the synthetic lab, not real Jira
cp config.lab.json config.json
bash lab/setup-repo.sh
python3 lab/serve.py
```

In a second terminal:

```bash
./run.sh scripts/01-standup-digest.mjs
./run.sh scripts/02-start-issue.mjs ABC-101
./run.sh scripts/02-start-issue.mjs ABC-101 --apply
bash lab/make-change.sh
./run.sh scripts/03-finish-issue.mjs ABC-101
```

The first command is read-only. The second prints the branch it would create. The third actually creates it. The fourth adds one sample commit so the diff is not empty. The fifth writes a PR draft from that branch diff.

The lab is a small synthetic Jira clone: a board, a filter, issue pages, a comment editor, and a status menu. It has no real data. It exists so you can watch the flow work before you give an agent your production session.

For real Jira, copy `config.example.json`, set `jira.baseUrl`, `jira.sourceUrl`, `jira.projectKey`, and `git.repoPath`, then run the inspector:

```bash
./run.sh scripts/00-inspect.mjs
```

The inspector saves a full-page snapshot under `out/` and prints the first 30 `/browse/` links with their `data-testid`. That is how you repair a selector after a Jira redesign, instead of guessing.

---

## Automation 1: The Standup Digest

The first workflow is the safest: read the board, group by status, write a Markdown file. No writes to Jira, no writes to git.

The core is a single `page.evaluate` that pulls structured rows out of the page:

```js
// lib/jira.mjs (simplified)
const rows = await page.evaluate(
  ({ selectors, projectKey }) => {
    const first = (root, list) => {
      for (const selector of list ?? []) {
        const node = root.querySelector(selector);
        const text = node?.innerText?.trim();
        if (text) return text;
      }
      return null;
    };

    const nodes = [];
    for (const selector of selectors.row) {
      document.querySelectorAll(selector).forEach((node) => nodes.push(node));
    }

    const re = new RegExp(`\\b${projectKey}-\\d+\\b`, "i");
    return [...new Set(nodes)].map((node) => {
      const text = node.innerText?.trim() ?? "";
      return {
        key: text.match(re)?.[0]?.toUpperCase() ?? null,
        summary: first(node, selectors.summary),
        status: first(node, selectors.status),
        assignee: first(node, selectors.assignee),
        url:
          node.querySelector('a[href*="/browse/"]')?.href ??
          (node.matches("a[href]") ? node.href : null),
      };
    }).filter((row) => row.key);
  },
  { selectors: cfg.selectors.list, projectKey: cfg.jira.projectKey },
);
```

Then the Markdown template groups by status:

```js
const markdown = standupMarkdown({
  date: "2026-12-05",
  sourceUrl,
  projectKey: "ABC",
  issues,
});

await writeText("out/standup-2026-12-05.md", markdown);
await writeJson("out/standup-2026-12-05.json", { issues });
```

Two details matter more than the code.

**First, a snapshot is not a table.** `page.snapshot()` is the best way to find a control, but a repeated table is better extracted with `page.evaluate` after you inspect the DOM. The docs are explicit about this: snapshot for named controls, DOM extraction for many rows, screenshot for canvas. Use the right observation for the question.

**Second, a board is virtualized.** Jira only renders the cards near the viewport. If you scroll and collect, you get more. If you point `sourceUrl` at a saved filter, you usually get a stable table instead. The script supports both, but the filter is the less fragile choice.

The output is boring on purpose:

```md
## In Progress (2)

- **ABC-101** — Fix SSO redirect loop on login
  - Assignee: arun · http://127.0.0.1:8765/?issue=ABC-101
- **ABC-104** — Flaky test: checkout retry path
  - Assignee: lee · http://127.0.0.1:8765/?issue=ABC-104
```

Boring is good. You can read it in the terminal, paste it into Slack, or feed it to another agent.

---

## Automation 2: Ticket to Branch

This is where the workflow starts to pay for itself. The agent reads the issue, builds a branch name from the key and the summary, and writes a local brief with the description and acceptance criteria.

The git side is intentionally conservative:

```js
// lib/git.mjs (simplified)
export async function assertClean(repoPath) {
  const result = await git(repoPath, [
    "status",
    "--porcelain",
    "--untracked-files=no",
  ]);
  assert(
    result.stdout === "",
    `Working tree has tracked changes. Commit or stash them first:\n${result.stdout}`,
  );
}

export async function createBranch(repoPath, branch, baseBranch) {
  assert(!(await branchExists(repoPath, branch)), `Branch already exists: ${branch}`);
  assert(await branchExists(repoPath, baseBranch), `Base branch missing: ${baseBranch}`);
  await git(repoPath, ["checkout", "-b", branch, baseBranch]);
  return branch;
}
```

The script refuses to branch on top of tracked changes. It refuses to reuse an existing branch. It does not commit, push, or stash. If you want the agent to do any of those, that is a separate decision with a separate guardrail.

The branch name is deterministic:

```js
const branch = `${cfg.git.branchPrefix}/${issue.key}-${slugify(issue.title)}`;
// feature/ABC-101-fix-sso-redirect-loop-on-login
```

The brief lands at `.egolite/ABC-101.md`:

```md
# ABC-101 — Fix SSO redirect loop on login

## Acceptance criteria

- Expired session redirects once to the IdP.
- After login, the user lands on the original deep link.
- Add a regression test for the redirect chain.

## Branch

- Branch: `feature/ABC-101-fix-sso-redirect-loop-on-login`
- Base: `main`
```

That file is the context the next agent session needs. It is also the thing you can attach to a PR or paste into a chat without re-opening Jira.

The default is a dry run:

```bash
./run.sh scripts/02-start-issue.mjs ABC-101
```

It prints the issue, the proposed branch, and the acceptance criteria. Nothing changes. When the plan looks right:

```bash
./run.sh scripts/02-start-issue.mjs ABC-101 --apply
```

Only `--apply` creates the branch and the brief. Only `--write` (plus `safety.allowWrites: true`) comments on Jira and moves the issue to In Progress.

---

## Automation 3: Branch to Review Draft

The last workflow is the one that saves the most typing, and the one that needs the most restraint.

It reads the current branch, infers the issue key, collects the commits and the diff, and writes a PR draft:

```bash
git log --oneline main..HEAD
git diff --stat main...HEAD
git diff --name-status main...HEAD
```

Then it opens the Jira issue and pastes a comment into the editor. The paste is deliberate: Jira's editor is a rich-text control, and `fill()` is not reliable on it. The runtime's `keyboard.paste()` is the right tool.

```js
export async function draftComment(page, cfg, text) {
  const editor = await pickSelector(page, cfg.selectors.issue.commentEditor, {
    timeout: 8_000,
    state: "visible",
  });
  assert(editor, "Could not find the comment editor. Run the inspector.");

  await page.click(editor, { label: "focus Jira comment editor" });
  await page.keyboard.press("ControlOrMeta+A");
  await page.keyboard.paste({ text });
  return editor;
}
```

And then it stops:

```js
await draftComment(page, cfg, comment);
await task.handOff();

console.log("Comment is drafted in ego lite. Review it, then click Save.");
```

`task.handOff()` is the most important line in the repo. It gives control back to the human with the comment already in the editor. You can edit it, delete it, or click Save. The agent does not get to decide that the work is done.

If you want the script to save the comment, you have to change two things: set `safety.stopBeforeSubmit` to `false`, and pass `--submit`. That is a deliberate two-key turn. Do it in a test project first.

The verification path is also explicit. After a save, the script reads the comment list and checks for the text it just wrote:

```js
const comments = await readComments(page, cfg);
const verified = comments.some((comment) =>
  comment.replace(/\s+/g, " ").includes(needle),
);
assert(verified, "Comment was not visible after saving.");
```

A click receipt is not proof. A read-back is.

---

## What Breaks (and What Will Break for You)

The repo ships a synthetic lab so you can test the flow without real Jira. It is deliberately close to Jira's shape, but real instances have more edges. These are the failure modes I designed for, the ones the lab can reproduce, and the ones you should expect.

### 1. The login page can look like a board

If the session expires, the page can look like a board but actually be a login form. The script tries to read issue cards and finds nothing.

**Fix:** check the URL, the title, and the presence of a password field before reading. If it looks like a login, call `task.handOff()` and stop. Do not ask the model to guess credentials.

### 2. The board is virtualized

A full-page snapshot is not a full board. Jira renders a window of cards and loads more as you scroll. A naive digest can miss half the issues.

**Fix:** scroll and collect, or use a filter URL. The script does both, but the filter is more reliable.

### 3. The rich-text editor ignores `fill()`

`page.fill()` works on inputs and textareas. Jira's comment box is a contenteditable editor with its own state. Filling it can look right and save nothing.

**Fix:** click the editor, select all, and `keyboard.paste({ text })`. If the editor is inside an iframe, take a subtree snapshot and use the ref or a frame-aware selector.

### 4. The click worked, the save did not

A click receipt confirms dispatch. It does not confirm that Jira accepted the comment. A save button click can produce a validation error that the script never read.

**Fix:** read the comment list or the status after the action. If the read-back fails, stop and leave the Space open for inspection.

### 5. The transition can open a dialog

Some workflows require a resolution, a comment, or a required field. The status menu closes, a dialog appears, and the script's "did the status change?" check fails.

**Fix:** stop. A human should finish the dialog. The script throws a clear error instead of guessing.

### 6. A retry can create a duplicate comment

A save can time out. The retry can succeed. The issue ends up with two nearly identical comments.

**Fix:** put a marker in every generated comment:

```
egolite-jira:finish:ABC-101:feature/ABC-101-fix-sso-redirect-loop-on-login
```

Before drafting, read the existing comments and skip if the same phase and branch are present. The start comment uses the `start` phase, so it does not suppress the finish comment. It is not elegant, but it is durable. The same idea as an idempotency key in a payment API.

### 7. The selector can move

Jira can change a `data-testid`. The script fails with a timeout.

**Fix:** the inspector. Save the snapshot, find the control by role and name, update the smallest selector pack. Do not add five fallbacks and hope. The repo keeps selectors in one config file for exactly this reason.

---

## The Guardrails

The difference between a useful agent and a liability is not the model. It is the transaction around it.

| Guardrail | Default | Why |
|---|---|---|
| `safety.dryRun` | `true` | Print the plan, write nothing |
| `safety.allowWrites` | `false` | No Jira comments or transitions |
| `safety.stopBeforeSubmit` | `true` | Paste the comment, human clicks Save |
| `safety.allowDirty` | `false` | Refuse to branch on tracked changes |
| Idempotency marker | Always | Re-runs do not duplicate comments |
| Read-back verification | Always | A click is not a save |
| One issue at a time | Always | No bulk writes in this repo |
| Dedicated profile | Recommended | Audit logs are unambiguous |

The rule I keep coming back to: **read narrowly, write into the flow, and let a human sign.** It is the same rule I use for infrastructure agents. The blast radius is smaller here, but the principle is identical.

---

## What the Videos Get Right — and What They Skip

Both videos are worth watching, but they are demos, not implementation guides.

**What they get right:**

- The logged-in browser is the unlock. The agent does not need another account; it needs the session you already have.
- Spaces are the right isolation model. The agent works in its own workspace, and you keep your tabs.
- The handoff is a feature. The Redfin bot check and the $25,000 form both stop for a human. That is the correct behavior.
- The unit of work is a script, not a command. That is why the agent can do a multi-step form in one pass.

**What they skip:**

- **Selector maintenance.** A demo works once. A workflow has to survive a redesign.
- **Verification.** A click is shown as success. A saved record is the real success.
- **Idempotency.** Re-running a demo is free. Re-running a comment bot is not.
- **The API boundary.** Jira has an API. A good workflow uses it where it is better and the browser where it is not.
- **The repo.** Neither video leaves you with code you can run. That is the gap this post fills.

The second video is the more honest of the two: it shows the setup, the skill install, the login handoff, and the stop-before-submit form. The first is a better product demo. Neither is a substitute for a test project and a read-back check.

---

## The Repo

The sample repo is `egolite-jira-automation`. It includes:

```
run.sh                    # templates paths + args, calls ego-browser
config.example.json       # real Jira starting point
config.lab.json           # synthetic lab
lib/
  config.mjs              # load + validate config
  git.mjs                 # branch, log, diff
  jira.mjs                # reads, comment draft, transition
  markdown.mjs            # standup, brief, PR, comment templates
  util.mjs                # selectors, text, args, slugs
scripts/
  00-inspect.mjs
  01-standup-digest.mjs
  02-start-issue.mjs
  03-finish-issue.mjs
prompts/                  # natural-language versions for your agent
lab/                      # synthetic Jira + throwaway git repo
docs/
  architecture.md
  guardrails.md
  jira-selectors.md
tests/test-lib.mjs
```

Start with the lab:

```bash
cp config.lab.json config.json
bash lab/setup-repo.sh
python3 lab/serve.py
```

Then run the three workflows in another terminal. When the lab is boring, switch to `config.example.json`, run the inspector, and fix the selectors for your instance.

The repo is a template, not a product. The scripts are syntax-checked, the pure functions have tests, and I ran the three workflows end-to-end against the lab through a CDP stand-in for the ego-browser Page API. I have not run them against a live Jira or the real ego-browser runtime. The real-Jira selectors are a starting point. You will need to inspect your own instance. That is not a bug in the repo; it is the nature of browser automation.

---

## What I Learned

I came into this thinking the hard part would be teaching the agent to use Jira. It was not. The hard part was the same hard part as every other automation I have built: **what counts as done, and who is allowed to say so.**

The model can read the ticket. It can write the branch name. It can draft a better comment than I would at 6 p.m. on a Friday. But it should not be the one who clicks Save on a customer-facing issue tracker.

The browser is the easy part now. ego lite makes the logged-in session available to the agent, and the Space model keeps it out of your tabs. The code is a few hundred lines of Node.js. The guardrails are a config file and a `handOff()`.

The part that makes it trustworthy is the boring part: read the record after you write it, put a marker in every generated comment, refuse to branch on a dirty tree, and stop before submitting.

That is the workflow. The agent does the tax. You keep the judgment.

---

## Code and References

- Downloadable sample: `egolite-jira-automation.zip` (attached to this post)
- Sample repo: [github.com/anniyanvr-ai/medium/tree/main/egolite-jira-automation](https://github.com/anniyanvr-ai/medium/tree/main/egolite-jira-automation)
- ego lite: [lite.ego.app](https://lite.ego.app/)
- ego lite docs: [lite.ego.app/document](https://lite.ego.app/document/en/docs/quick-start)
- ego lite GitHub: [github.com/citrolabs/ego-lite](https://github.com/citrolabs/ego-lite)
- Video 1: [AI Browser Can Automate Your Workflows](https://www.youtube.com/watch?v=GviZRqm9ldk)
- Video 2: [AI Agents + ego lite: Automate Websites Without APIs](https://www.youtube.com/watch?v=ie3QsYLDjgE)
- Jira REST API: [developer.atlassian.com](https://developer.atlassian.com/cloud/jira/platform/rest/v3/intro/)

Related posts in this series:

- Agents Need Resumability Too: What s3mover Taught Me About Building Reliable Agents
- Agentic AI Inside Epic's Flow: The Model Is the Easy Part

---

**Before publishing:**

- The sample lives at `egolite-jira-automation/` in the medium repo and is linked as `https://github.com/anniyanvr-ai/medium/tree/main/egolite-jira-automation`. Attach `articles/agent-ai/samples/egolite-jira-automation.zip` to the draft for readers who do not want to browse the repo.
- Run the lab on the publish machine and replace the illustrative output with a real screenshot of the board, the issue view, and the drafted comment.
- If you have a real Jira sandbox, run `00-inspect.mjs` and update the selector pack in `config.example.json` with what actually matched. Keep the current pack as a fallback.
- Medium does not render tables natively; after HTML import, check the guardrail table or convert it to an image.
- Cover image idea: a split screen, left side a Jira board, right side a terminal with `feature/ABC-101-...` and a green `task.finish` line. No logos you do not have permission to use.
- Add the demo video link when it is recorded. The companion short `2026-12-05-egolite-jira-automation-video-script.md` describes the same run in text, with the real output readers can check.
- Final fact check: the benchmark numbers are the vendor's, not yours. Keep the attribution. Confirm the ego lite version you used on the publish date.
