# Standup digest prompt

Replace the placeholders, then paste this into your agent after `/ego-browser`.

```text
/ego-browser

Open <FILTER_OR_BOARD_URL> in ego lite. You are already signed in; do not ask for
credentials.

Read every issue you can see. For each one, capture:
- key
- summary
- status
- assignee
- priority, if visible
- the issue URL

If the page is lazy-loading, scroll until no new issues appear. Do not guess a
missing value; write "unknown".

Write the result to out/standup-<YYYY-MM-DD>.md, grouped by status, with a count
per group. Also write out/standup-<YYYY-MM-DD>.json with the raw rows.

Rules:
- Read-only. Do not click Save, Submit, Transition, or any button that changes
  state.
- If you hit a login page, CAPTCHA, or 2FA, call task.handOff() and tell me what
  to do.
- If zero issues are found, save a full-page snapshot under out/ and stop. Do not
  invent rows.
- At the end, verify the Markdown file exists and print the issue count.
```
