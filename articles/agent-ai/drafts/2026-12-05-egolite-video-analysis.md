# Two ego lite Demos and the Layer They Skip

Subtitle: Both videos prove an agent can drive your logged-in browser. Neither shows what happens on the second run.

**Published:** 2026-12-05 | **Pillar:** AI Agents / Developer Tools | **Status:** DRAFT → Medium short

**Tags:** ai agents, browser automation, ego lite, developer tools, jira

---

Two ego lite videos, two useful demos, one gap. The videos are [This AI Browser Can Automate Your Workflows](https://www.youtube.com/watch?v=GviZRqm9ldk) and [AI Agents + ego lite: Automate Websites Without APIs](https://www.youtube.com/watch?v=ie3QsYLDjgE).

In the first, an agent searches Google Jobs and then runs a Redfin mortgage calculation. In the second, it researches events, mines complaints on X, and fills a $25,000 multi-step form. Both use real sites. Both inherit a logged-in browser. Both stop somewhere sensible — a bot check, a submit button.

What neither shows is the part that decides whether you can use this on a Tuesday: what happens when the page changes, the click misses, or the task runs twice.

## What the videos get right

- **The session is the unlock.** The agent does not get another browser or an API token. It gets your browser, in a separate Space, with your logins already there.
- **The handoff is on camera.** The Redfin run hits bot detection, the agent asks for help, and the human solves the challenge before the agent resumes. That is the most honest moment in either video.
- **Stop before submit is explicit.** The $25,000 form is filled completely and then left for review. That is the right pattern.
- **Multi-agent is real.** The same `ego-browser` skill works from Claude Code and from ChatGPT.
- **The privacy warning is direct.** Keep banking and primary email out of the setup. Page content still reaches the model provider; the browser data stays local, but the task does not.

## Where each demo stops

The first video is a product walkthrough. It shows install, Chrome migration, Spaces, and two live tasks. It does not show code, so you cannot reproduce the workflow. It treats a click as success. It does not discuss what happens on a re-run or when the DOM changes. And it does not draw the API boundary: Jira, Salesforce, and Stripe all have APIs, and the browser is the wrong tool for bulk work.

The second video is better on setup. You see the app install, the `npx` skill install, and the first run. It shows the same skill from a second agent and explains Spaces versus profiles. But it also stops at the demo. The form is shown filled, not read back. Selector drift, validation errors, and duplicate submissions are not covered. The "up to 5× faster" line is presented as current, while the repo still describes experience accumulation as coming soon.

Neither video is wrong. They are answering "can it work?" The question that matters after the demo is "how do I keep it working?"

## The missing layer, in one sample

The smallest piece of that layer is a marker plus a read-back. Here is the marker from the repo:

```js
export function commentMarker(key, branch, phase = "note") {
  return `egolite-jira:${phase}:${key}:${branch}`;
}
```

Every generated comment ends with one:

```text
egolite-jira:finish:ABC-101:feature/ABC-101-fix-sso-redirect-loop-on-login
```

Before drafting, the script reads the existing comments and skips the write if the marker is already there. That is idempotency, and it is the difference between a demo and something you can retry.

The read-back is the other half. A click is not a save. After submitting, the script waits for the first part of the comment text to appear in the page body, and fails if it does not. Same idea for the status transition: read the new status, do not assume the menu click worked.

## Claims worth checking

- **Stars.** The video quotes about 16.2k GitHub stars. The repo now shows roughly 26.4k. Time-sensitive, not a flaw.
- **Windows.** The video says Windows support is on the way. There is a Windows download now. Check the date before repeating the caveat.
- **Linux.** Still described as a roadmap item in the docs reviewed. Do not promise a date.
- **"Up to 5× faster."** The repo describes reusable-skill accumulation as coming soon. Treat it as a roadmap claim until the docs say otherwise.
- **Benchmarks.** 47–63% faster, 93.5% success, about $1.64 per task across 31 tasks. Those are the vendor's numbers. I did not reproduce them, and neither video explains the methodology.
- **"No API needed."** True for these demos. False as a general rule. Use the API for bulk and transactional work; use the browser for the last mile.
- **"Browser data stays local."** The browser profile does. Page content still goes to the model provider. The second video says this; keep saying it.
- **Crash reports.** The warning about sensitive data in crash reports is a caution, not an audit. Repeat it as a caution.

## What I built instead

A narrow workflow: one Jira issue at a time, read the ticket, create a branch, draft the comment from the diff, stop before Save. Plus the unglamorous parts the videos leave out:

- a synthetic Jira lab, so the first run is not against production;
- Cloud and Data Center selector packs, plus an inspector for drift;
- a marker in every comment and a read-back after every write;
- `task.handOff()` before the irreversible step;
- tests for the pure functions, so the browser is not the only test harness.

None of that makes a better demo. It makes a workflow you can run next week.

## The point

The browser is the easy part now. ego lite makes the logged-in session available, and the Space model keeps the agent out of your tabs. The hard part is the same as every automation: deciding what counts as done, and who is allowed to say so.

The videos show the agent doing the work. The layer they skip is the part that lets you trust it.
