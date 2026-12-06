# Jira selectors and the inspect loop

Jira is not one DOM. Cloud, Data Center, the board, the filter, and the issue view all differ. The config keeps every selector in one place so you can fix a break without editing a script.

## The inspect loop

1. Run the inspector against the page that is failing:

   ```bash
   ./run.sh scripts/00-inspect.mjs
   ./run.sh scripts/00-inspect.mjs "https://your-domain.atlassian.net/browse/ABC-123"
   ```

2. Open the newest file in `out/snapshot-*.txt`.
3. Find the control by its role and name, not by its position.
4. Update the smallest selector pack in `config.json`.
5. Re-run the read-only workflow.

The inspector also prints the first 30 `/browse/` links with their `data-testid`, which is usually enough to repair a board or filter row.

## Selector packs

### Lab (exact, shipped)

```json
{
  "issue": {
    "key": ["[data-testid='lab-issue-key']"],
    "title": ["[data-testid='lab-issue-title']"],
    "status": ["[data-testid='lab-issue-status']"],
    "commentEditor": ["[data-testid='lab-comment-editor']"],
    "commentSave": ["[data-testid='lab-comment-save']"]
  },
  "list": {
    "row": ["[data-testid='lab-card']", "[data-testid='lab-row']"]
  }
}
```

### Jira Cloud (starting point)

These are the selectors in `config.example.json`. Treat them as a starting point, not a contract.

| Field | Candidate |
|---|---|
| Issue key | `[data-testid='issue.views.issue-base.foundation.breadcrumbs.current-issue.item']` |
| Summary | `[data-testid='issue.views.issue-base.foundation.summary.heading']` |
| Status | `[data-testid='issue.views.issue-base.foundation.status.status-button']` |
| Assignee | `[data-testid='issue.views.issue-base.foundation.assignee.assignee']` |
| Description | `[data-testid='issue.views.issue-base.foundation.description']` |
| Comment editor | `[data-testid='comment-field.ui.editor-container'] [contenteditable='true']` |
| Comment save | `[data-testid='comment-field.ui.comment-save-button']` |
| Comment body | `[data-testid='issue-comment-body']` |
| Board card | `[data-testid='platform-board-kit.ui.card.card']` |
| Card key | `[data-testid='platform-card.ui.card.card-issue-key']` |
| Card summary | `[data-testid='platform-card.ui.card.card-summary']` |
| Filter row | `[data-testid='issue-navigator.ui.issue-results.detail-view.row']` |

### Jira Data Center (starting point)

Data Center often uses stable IDs instead of `data-testid`:

| Field | Candidate |
|---|---|
| Issue key | `#key-val` |
| Summary | `#summary-val` |
| Status | `#status-val` |
| Assignee | `#assignee-val` |
| Description | `#description-val` |
| Comment editor | `#comment` |
| Comment save | `#issue-comment-add-submit` |
| Comment body | `.action-body` |

The workflow transition UI is different enough that you should expect to finish the status change by hand on Data Center. That is fine. The comment draft is still useful.

## Selector syntax the runtime accepts

From the installed `ego-browser` usage guide:

- Snapshot refs: `@21` or `ref=21` (only while the page state is current).
- Text: `text=Save changes` (substring, case-insensitive), `text="Save changes"` (exact).
- Roles: `loc=role:button[name='Save']`, `loc=role:menuitem[name='In Progress']`.
- CSS: `loc=css:#comment`, or a raw CSS selector.
- Href: `loc=href:/browse/ABC-123`.
- Small Playwright subset: `css=...`, `:has-text("...")`, `:text-is("...")`, `>> nth=N`.

`page.click()` and friends require exactly one match. If a selector matches a wrapper and a button, narrow it or use `>> nth=0`.

## Common failure modes

### The board is virtualized

A board only renders the cards near the viewport. `page.snapshot()` shows the viewport by default. The scripts scroll and collect, but a filter URL is more reliable than a board for a complete list.

**Fix:** use `sourceUrl` pointing at `/issues/?filter=...` or a saved filter. Set `jira.scrollToLoad` to `false` if the filter renders all rows at once.

### The snapshot says "more content below the viewport"

That means the content was omitted, not absent. Use `page.snapshot({ scope: "full_page" })` (the inspector does) or scroll before concluding a record is missing.

### The comment editor ignores `fill()`

Jira uses a rich-text editor. `fill()` may not trigger the editor's internal state.

**Fix:** click the editor, then `page.keyboard.paste({ text })`. The scripts do this. If the editor is inside an iframe, take a subtree snapshot and use the ref or a frame-aware selector.

### The click worked but nothing saved

A receipt only confirms dispatch. Jira may show a validation error, a permissions error, or a silent failure.

**Fix:** read the comment list or the status after the action. The scripts do. If the read-back fails, they stop.

### The transition opens a dialog

Some transitions require a resolution, a comment, or a required field.

**Fix:** stop and let a human finish. Do not guess the dialog. The script throws a clear error and leaves the Space open.

### SSO, CAPTCHA, or 2FA

The script calls `task.handOff()`. Finish the challenge in ego lite, then run the script again. Do not paste credentials into the chat.

### Duplicate comments after a timeout

A save may have succeeded even if the response timed out. Re-running the script would add a second comment.

**Fix:** the comment includes a marker (`egolite-jira:<phase>:ABC-123:feature/...`). The script checks existing comments before drafting. Keep the marker in your edited comment, or the next run will not see it.

### Jira changes the DOM

This is not an if. It is a when. Keep the selector packs small, keep the inspector handy, and add a test project where a break is cheap.

## A note on roles vs test IDs

`data-testid` is fast and precise, but it is an implementation detail. Accessible roles and names are closer to what a human sees, and they survive more redesigns. Use test IDs for extraction, roles for actions when both work.
