/**
 * Read-only page inspector.
 *
 * Usage:
 *   ./run.sh scripts/00-inspect.mjs
 *   ./run.sh scripts/00-inspect.mjs https://your-domain.atlassian.net/browse/ABC-123
 *
 * Prints the page snapshot, saves it under out/, and lists candidate links.
 * Use it when a selector in config.json stops matching after a Jira update.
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
const { fileStamp, parseArgs } = await load("lib/util.mjs");

try {
  const cfg = await loadConfig(CONFIG_PATH);
  const { values } = parseArgs(ARGS);
  const url = values[0] ?? cfg.jira.sourceUrl;

  const task = await taskSpace(`Jira inspect ${new URL(url).hostname}`);
  const page = task.page("p1");

  await page.goto(url, {
    waitUntil: "domcontentloaded",
    timeout: cfg.jira.timeoutMs,
  });
  await page.waitForTimeout(1_500);

  const snapshot = await page.snapshot({ scope: "full_page" });
  const outDir = path.join(ROOT, "out");
  const file = path.join(outDir, `snapshot-${fileStamp()}.txt`);
  await fs.mkdir(outDir, { recursive: true });
  await fs.writeFile(file, snapshot, "utf8");

  const links = await page.evaluate(() =>
    [...document.querySelectorAll('a[href*="/browse/"]')]
      .slice(0, 30)
      .map((anchor) => ({
        text: anchor.textContent?.trim()?.slice(0, 120),
        href: anchor.href,
        testid: anchor.getAttribute("data-testid"),
      })),
  );

  console.log({
    url: await page.url(),
    title: await page.title(),
    snapshot: file,
    snapshotChars: snapshot.length,
    browseLinks: links,
  });

  // Print the snapshot in chunks so the terminal does not truncate the useful
  // part. The full file is on disk.
  console.log("\n--- snapshot preview ---\n");
  console.log(snapshot.slice(0, 6_000));
  if (snapshot.length > 6_000) {
    console.log(`\n[${snapshot.length - 6_000} more chars in ${file}]`);
  }

  await task.finish({ keep: [] });
} catch (error) {
  console.error(`\n[egolite-jira] ${error.message}`);
  process.exitCode = 1;
}
