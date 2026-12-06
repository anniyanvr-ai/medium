# Inspect prompt

Use this when a selector breaks and you want the agent to find the new one.

```text
/ego-browser

Open <URL> in ego lite. Do not click anything that changes state.

1. Save a full-page snapshot to out/snapshot-<timestamp>.txt.
2. Print the page title, URL, and the first 80 lines of the snapshot.
3. List every element that looks like one of these, with its role, accessible
   name, visible text, and data-testid if present:
   - issue key
   - issue summary
   - status control
   - assignee
   - description container
   - comment editor
   - comment save button
   - issue cards or table rows
4. Compare the result with config.json and propose the smallest selector change.

Do not update config.json until I approve the change.
```
