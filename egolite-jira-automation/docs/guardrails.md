# Guardrails

An agent with a logged-in browser is an agent with your permissions. Treat it that way.

## Defaults

| Setting | Default | Why |
|---|---|---|
| `safety.dryRun` | `true` | Print the branch and the plan, write nothing |
| `safety.allowWrites` | `false` | No Jira comments or transitions |
| `safety.stopBeforeSubmit` | `true` | Paste the comment, let a human click Save |
| `safety.allowDirty` | `false` | Refuse to branch on top of tracked changes |

Change one at a time. Run the read-only flow for a week before you enable writes.

## Rules

1. **Read before write.** The first version of any workflow should only read. If the read is flaky, the write will be worse.
2. **Stop before submit.** `task.handOff()` is a feature, not a failure. A human reviews the comment and the status change.
3. **Verify by reading back.** A click receipt means the event was dispatched. It does not mean Jira saved the record. Read the comment or the status after the action.
4. **Idempotency marker.** Every generated comment includes `egolite-jira:<phase>:<KEY>:<BRANCH>`, where `phase` is `start` or `finish`. Check for the same phase before drafting again.
5. **One issue at a time.** No bulk transitions, no bulk comments, no "fix all tickets" prompt.
6. **No secrets in prompts.** The browser already has the session. Never paste cookies, passwords, API tokens, or session IDs into the chat.
7. **Separate identity when possible.** A dedicated browser profile or service account makes audit logs readable. If your admin does not allow it, at least name the Space clearly.
8. **Test project first.** Run the whole flow against a sandbox project before production. The lab in this repo is the first stop.
9. **Keep an audit trail.** `out/` and `.egolite/` are plain files. Commit or archive the ones you need. The scripts print what they did.
10. **Do not hide failures.** If a transition needs a dialog, stop. If a selector breaks, save a snapshot and fix the selector. Do not add a blind retry loop.

## Data handling

- The page content goes to the model provider your agent uses. Check that provider's data policy.
- Jira pages can contain customer names, emails, and internal links. Do not point this at a project with data you are not allowed to send to a model.
- The browser data stays local; the model context does not. Those are different promises.
- Do not enable writes on a project with compliance obligations until security has reviewed the flow.

## Incident response

If the agent writes something wrong:

1. Stop the Space in ego lite.
2. Read the issue activity and the comment. Do not delete evidence.
3. Revert the status or comment manually.
4. Save the snapshot and the script output.
5. Add a guardrail or a test before re-enabling writes.

The goal is not "the agent never makes a mistake." The goal is "the mistake is small, visible, and reversible."
