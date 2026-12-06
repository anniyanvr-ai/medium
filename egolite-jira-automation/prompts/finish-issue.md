# Finish issue prompt

Replace the placeholders, then paste this into your agent after `/ego-browser`.

```text
/ego-browser

Work in the local repository at <REPO_PATH>. The current branch is the work
branch. Infer the Jira key from the branch name, or use <KEY> if I gave one.

1. Read the issue at <ISSUE_URL>.
2. Run git log <BASE_BRANCH>..HEAD and git diff --stat <BASE_BRANCH>...HEAD.
3. Write a PR draft to <REPO_PATH>/.egolite/pr/<KEY>.md with:
   - summary
   - commits
   - files changed
   - test plan
   - risk and rollout
   - the Jira link
4. Draft a short Jira comment that links the branch, the commits, and the PR
   draft.

Then open the Jira issue and paste the comment into the comment editor.

STOP. Do not click Save. Do not change the status. Call task.handOff() and tell
me the comment is ready for review.

Rules:
- Do not invent test results. If you did not run the tests, write "not run".
- Do not include secrets, tokens, customer names, or internal URLs that should
  not be in the ticket.
- If a comment with the marker egolite-jira:finish:<KEY>:<BRANCH> already exists, do not
  draft a duplicate.
- If you hit a login page, CAPTCHA, or 2FA, call task.handOff().
```
