/**
 * Start work on a Jira issue: create a branch and a local brief.
 *
 * Usage:
 *   ./run.sh scripts/02-start-issue.mjs ABC-123
 *   ./run.sh scripts/02-start-issue.mjs ABC-123 --apply
 *   ./run.sh scripts/02-start-issue.mjs ABC-123 --apply --write
 *
 * Defaults are read-only: the branch is printed but not created, and nothing is
 * written to Jira. --apply creates the branch; --write also comments and moves
 * the issue to In Progress, but only when safety.allowWrites is true.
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
  assertClean,
  assertRepo,
  branchExists,
  createBranch,
} = await load("lib/git.mjs");
const {
  draftComment,
  handOffIfLogin,
  openIssue,
  readIssue,
  saveComment,
  transitionIssue,
} = await load("lib/jira.mjs");
const { issueBrief, commentMarker } = await load("lib/markdown.mjs");
const { parseArgs, slugify, writeText } = await load("lib/util.mjs");

try {
  const cfg = await loadConfig(CONFIG_PATH);
  const args = parseArgs(ARGS);
  const key = args.values.find((value) => /^[A-Z][A-Z0-9]+-\d+$/i.test(value));

  if (!key) {
    throw new Error(
      "Usage: ./run.sh scripts/02-start-issue.mjs ABC-123 [--apply] [--write]",
    );
  }

  const apply = args.has("--apply") || !cfg.safety.dryRun;
  const writeJira = args.has("--write") && cfg.safety.allowWrites && apply;

  await assertRepo(cfg.git.repoPath);
  if (apply && !cfg.safety.allowDirty) {
    await assertClean(cfg.git.repoPath);
  }

  const task = await taskSpace(`Jira start ${key}`);
  const page = await openIssue(task, cfg, key);

  if (await handOffIfLogin(task, page)) {
    console.log(
      "Jira needs you to sign in. Finish the login in ego lite, then run this script again.",
    );
  } else {
    const issue = await readIssue(page, cfg);
    if (!issue.key) throw new Error("Could not read the issue key from the page.");

    const branch = `${cfg.git.branchPrefix}/${issue.key}-${slugify(issue.title)}`;

    if (await branchExists(cfg.git.repoPath, branch)) {
      throw new Error(`Branch already exists: ${branch}`);
    }

    const result = {
      issue: {
        key: issue.key,
        title: issue.title,
        status: issue.status,
        assignee: issue.assignee,
        url: issue.url,
      },
      branch,
      baseBranch: cfg.git.baseBranch,
      applied: false,
      brief: null,
      jira: { comment: false, status: null },
    };

    if (apply) {
      await createBranch(cfg.git.repoPath, branch, cfg.git.baseBranch);
      const briefPath = path.join(
        cfg.git.repoPath,
        cfg.git.workDir,
        `${issue.key}.md`,
      );
      await writeText(
        briefPath,
        issueBrief({
          issue,
          branch,
          baseBranch: cfg.git.baseBranch,
        }),
      );
      result.applied = true;
      result.brief = briefPath;
    }

    if (writeJira) {
      const marker = commentMarker(issue.key, branch, "start");
      const alreadyCommented = issue.comments.some((comment) =>
        comment.includes(marker),
      );

      if (!alreadyCommented) {
        const comment = `Started work on \`${branch}\`.\n\n${marker}`;
        await draftComment(page, cfg, comment);
        await saveComment(page, cfg, comment);
        result.jira.comment = true;
      }

      try {
        await transitionIssue(page, cfg, "In Progress");
        result.jira.status = "In Progress";
      } catch (error) {
        result.jira.status = `not changed: ${error.message}`;
      }
    } else if (args.has("--write")) {
      result.jira.status =
        "skipped: set safety.allowWrites=true in config.json to write to Jira";
    }

    console.log(result);

    if (result.applied) {
      console.log(
        `\nNext: cd ${cfg.git.repoPath} && open ${path.join(
          cfg.git.workDir,
          `${issue.key}.md`,
        )}`,
      );
    } else {
      console.log(
        "\nDry run. Re-run with --apply to create the branch and write the brief.",
      );
    }

    await task.finish({ keep: args.has("--keep") ? ["p1"] : [] });
  }
} catch (error) {
  console.error(`\n[egolite-jira] ${error.message}`);
  process.exitCode = 1;
}
