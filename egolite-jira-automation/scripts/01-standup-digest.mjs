/**
 * Read-only standup digest.
 *
 * Usage:
 *   ./run.sh scripts/01-standup-digest.mjs
 *   ./run.sh scripts/01-standup-digest.mjs https://your-domain.atlassian.net/issues/?filter=12345
 *
 * Opens the board or filter you are already logged into, extracts the issue
 * keys, groups them by status, and writes Markdown + JSON under out/.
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
const { collectList, handOffIfLogin, saveDebugSnapshot } = await load("lib/jira.mjs");
const { standupMarkdown } = await load("lib/markdown.mjs");
const { dateStamp, parseArgs, writeJson, writeText } = await load("lib/util.mjs");

try {
  const cfg = await loadConfig(CONFIG_PATH);
  const { values } = parseArgs(ARGS);
  const sourceUrl = values[0] ?? cfg.jira.sourceUrl;
  const today = dateStamp();

  const task = await taskSpace(`Jira standup ${today}`);
  const page = task.page("p1");

  await page.goto(sourceUrl, {
    waitUntil: "domcontentloaded",
    timeout: cfg.jira.timeoutMs,
  });
  await page.waitForTimeout(1_500);

  if (await handOffIfLogin(task, page)) {
    console.log(
      "Jira needs you to sign in. Finish the login in ego lite, then run this script again.",
    );
  } else {
    const issues = await collectList(page, cfg);

    if (!issues.length) {
      const debug = await saveDebugSnapshot(page, ROOT, "standup-empty");
      throw new Error(
        `No issues found. The board may not be loaded, or the selectors need updating. Snapshot: ${debug.file}`,
      );
    }

    const markdown = standupMarkdown({
      date: today,
      sourceUrl,
      projectKey: cfg.jira.projectKey,
      issues,
    });

    const mdPath = path.join(ROOT, "out", `standup-${today}.md`);
    const jsonPath = path.join(ROOT, "out", `standup-${today}.json`);

    await writeText(mdPath, markdown);
    await writeJson(jsonPath, {
      date: today,
      sourceUrl,
      projectKey: cfg.jira.projectKey,
      count: issues.length,
      issues,
    });

    const byStatus = Object.fromEntries(
      [...new Set(issues.map((issue) => issue.status ?? "Unknown"))].map(
        (status) => [
          status,
          issues.filter((issue) => (issue.status ?? "Unknown") === status).length,
        ],
      ),
    );

    console.log({
      issues: issues.length,
      byStatus,
      markdown: mdPath,
      json: jsonPath,
    });

    await task.finish({ keep: [] });
  }
} catch (error) {
  console.error(`\n[egolite-jira] ${error.message}`);
  process.exitCode = 1;
}
