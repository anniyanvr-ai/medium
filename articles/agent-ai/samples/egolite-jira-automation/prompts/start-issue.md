# Start issue prompt

Replace the placeholders, then paste this into your agent after `/ego-browser`.

```text
/ego-browser

Open <ISSUE_URL> in ego lite. Read the issue:
- key, summary, status, assignee, priority
- description
- acceptance criteria
- existing comments

Then work in the local repository at <REPO_PATH>:
1. Confirm it is a git repository.
2. Confirm there are no tracked changes. If there are, stop and show me the
   status. Do not stash or commit anything.
3. Confirm the base branch <BASE_BRANCH> exists.
4. Propose a branch name: feature/<KEY>-<short-kebab-summary>.
5. If the branch already exists, stop and tell me.

Do not create the branch yet. Show me the plan first:
- issue key and title
- proposed branch
- base branch
- the acceptance criteria you found
- anything missing or ambiguous

After I say "apply", create the branch and write a brief to
<REPO_PATH>/.egolite/<KEY>.md with the description, acceptance criteria, and
branch name.

Do not comment on Jira. Do not change the status. Do not commit or push.

If you hit a login page, CAPTCHA, or 2FA, call task.handOff() and tell me what to
do.
```
