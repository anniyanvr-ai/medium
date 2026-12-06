/**
 * Finish work: build a PR draft and a Jira comment from the branch diff.
 *
 * Usage:
 *   ./run.sh scripts/03-finish-issue.mjs
 *   ./run.sh scripts/03-finish-issue.mjs ABC-123
 *   ./run.sh scripts/03-finish-issue.mjs ABC-123 --write
 *   ./run.sh scripts/03-finish-issue.mjs ABC-123 --write --submit
 *
 * Defaults are read-only: it writes .egolite/pr/ABC-123.md and prints the
 * comment. --write pastes the comment into Jira and stops before Save. --submit
 * clicks Save, but only when safety.stopBeforeSubmit is false.
 */
const ROOT = "__PROJECT_ROOT__";
const CONFIG_PATH = "__CONFIG_PATH__";
const ARGS = __ARGS_JSON__;

const fs = await import("node:fs/promises");
const path = await import("node:path");
const { pathToFileURL } = await import("node:url");

const load = (relative) =>
  import(pathToFileURL(path.join(ROOT, relative)).href);

const { loadConfig } = await load("lib/config.mjs");
const {
  assertRepo,
  changedFiles,
  commitsSince,
  currentBranch,
  diffStat,
  inferIssueKey,
} = await load("lib/git.mjs");
const {
  draftComment,
  handOffIfLogin,
  openIssue,
  readIssue,
  saveComment,
} = await load("lib/jira.mjs");
const { commentMarker, jiraComment, prDraft } = await load("lib/markdown.mjs");
const { parseArgs, writeText } = await load("lib/util.mjs");

try {
  const cfg = await loadConfig(CONFIG_PATH);
  const args = parseArgs(ARGS);

  await assertRepo(cfg.git.repoPath);
  const branch = await currentBranch(cfg.git.repoPath);
  const key =
    args.values.find((value) => /^[A-Z][A-Z0-9]+-\d+$/i.test(value)) ??
    inferIssueKey(branch, cfg.jira.projectKey);

  if (!key) {
    throw new Error(
      `Could not infer an issue key from branch "${branch}". Pass it explicitly: ./run.sh scripts/03-finish-issue.mjs ABC-123`,
    );
  }

  const task = await taskSpace(`Jira finish ${key}`);
  const page = await openIssue(task, cfg, key);

  if (await handOffIfLogin(task, page)) {
    console.log(
      "Jira needs you to sign in. Finish the login in ego lite, then run this script again.",
    );
  } else {
    const issue = await readIssue(page, cfg);
    const commits = await commitsSince(cfg.git.repoPath, cfg.git.baseBranch);
    const files = await changedFiles(cfg.git.repoPath, cfg.git.baseBranch);
    const stat = await diffStat(cfg.git.repoPath, cfg.git.baseBranch);

    const prPath = path.join(
      cfg.git.repoPath,
      cfg.git.workDir,
      "pr",
      `${issue.key}.md`,
    );
    const pr = prDraft({
      issue,
      branch,
      baseBranch: cfg.git.baseBranch,
      commits,
      diffStat: stat,
      files,
      repoPath: cfg.git.repoPath,
    });
    await writeText(prPath, pr);

    const comment = jiraComment({
      issue,
      branch,
      commits,
      files,
      prPath,
    });
    const marker = commentMarker(issue.key, branch, "finish");
    const alreadyCommented = issue.comments.some((body) =>
      body.includes(marker),
    );

    const result = {
      issue: {
        key: issue.key,
        title: issue.title,
        status: issue.status,
        url: issue.url,
      },
      branch,
      baseBranch: cfg.git.baseBranch,
      commits: commits.length,
      files: files.length,
      prDraft: prPath,
      jira: { drafted: false, submitted: false, skipped: null },
    };

    const writeJira = args.has("--write") && cfg.safety.allowWrites;
    let handedOff = false;

    if (!writeJira) {
      result.jira.skipped = args.has("--write")
        ? "set safety.allowWrites=true in config.json to write to Jira"
        : "read-only run; pass --write to draft the comment in Jira";
    } else if (alreadyCommented) {
      result.jira.skipped = "comment marker already present; not drafting again";
    } else {
      await draftComment(page, cfg, comment);
      result.jira.drafted = true;

      if (cfg.safety.stopBeforeSubmit) {
        await task.handOff();
        handedOff = true;
        console.log(result);
        console.log(
          "\nComment is drafted in ego lite. Review it, edit if needed, then click Save. The script did not submit it.",
        );
        console.log(`PR draft: ${prPath}`);
      } else if (args.has("--submit")) {
        await saveComment(page, cfg, comment);
        result.jira.submitted = true;
      } else {
        result.jira.skipped =
          "comment drafted but not submitted; pass --submit to save it";
      }
    }

    if (!handedOff) {
      console.log(result);
      console.log(`\nPR draft: ${prPath}`);
      await task.finish({ keep: args.has("--keep") ? ["p1"] : [] });
    }
  }
} catch (error) {
  console.error(`\n[egolite-jira] ${error.message}`);
  process.exitCode = 1;
}
