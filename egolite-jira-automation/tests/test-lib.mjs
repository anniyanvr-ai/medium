import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { normalizeConfig } from "../lib/config.mjs";
import {
  commentMarker,
  issueBrief,
  jiraComment,
  prDraft,
  standupMarkdown,
} from "../lib/markdown.mjs";
import {
  issueKeyFromBranch,
  issueKeyFromText,
  parseArgs,
  slugify,
} from "../lib/util.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");

let passed = 0;
const failures = [];

async function test(name, fn) {
  try {
    await fn();
    passed += 1;
    console.log(`ok   ${name}`);
  } catch (error) {
    failures.push({ name, error });
    console.error(`FAIL ${name}\n     ${error.message}`);
  }
}

await test("slugify normalizes punctuation and case", () => {
  assert.equal(slugify("Fix SSO redirect loop on login!"), "fix-sso-redirect-loop-on-login");
  assert.equal(slugify("  Café / déjà vu  "), "cafe-deja-vu");
  assert.equal(slugify(""), "issue");
});

await test("issue key extraction is project-scoped", () => {
  assert.equal(issueKeyFromText("feature/ABC-123-fix-login", "ABC"), "ABC-123");
  assert.equal(issueKeyFromBranch("ABC-9", "ABC"), "ABC-9");
  assert.equal(issueKeyFromText("XYZ-123", "ABC"), null);
});

await test("parseArgs separates flags and values", () => {
  const args = parseArgs(["ABC-123", "--apply", "--write"]);
  assert.deepEqual(args.values, ["ABC-123"]);
  assert.equal(args.has("apply"), true);
  assert.equal(args.has("--write"), true);
  assert.equal(args.has("submit"), false);
});

await test("standup markdown groups by status", () => {
  const markdown = standupMarkdown({
    date: "2026-12-05",
    sourceUrl: "https://example.invalid/board",
    projectKey: "ABC",
    issues: [
      { key: "ABC-1", summary: "One", status: "In Progress", assignee: "arun" },
      { key: "ABC-2", summary: "Two", status: "To Do", assignee: null },
      { key: "ABC-3", summary: "Three", status: "In Progress", assignee: "maya" },
    ],
  });
  assert.match(markdown, /# Standup — 2026-12-05/);
  assert.match(markdown, /## In Progress \(2\)/);
  assert.match(markdown, /## To Do \(1\)/);
  assert.match(markdown, /\*\*ABC-2\*\* — Two/);
});

await test("standup markdown handles an empty board", () => {
  const markdown = standupMarkdown({
    date: "2026-12-05",
    sourceUrl: "https://example.invalid/board",
    projectKey: "ABC",
    issues: [],
  });
  assert.match(markdown, /No issues were found/);
});

await test("issue brief includes branch and acceptance", () => {
  const brief = issueBrief({
    issue: {
      key: "ABC-7",
      title: "Add export",
      status: "To Do",
      assignee: "arun",
      priority: "High",
      url: "https://example.invalid/browse/ABC-7",
      description: "Export the report.",
      acceptance: "- CSV downloads",
    },
    branch: "feature/ABC-7-add-export",
    baseBranch: "main",
  });
  assert.match(brief, /# ABC-7 — Add export/);
  assert.match(brief, /feature\/ABC-7-add-export/);
  assert.match(brief, /CSV downloads/);
});

await test("PR draft includes commits and files", () => {
  const pr = prDraft({
    issue: { key: "ABC-7", title: "Add export", url: "https://example.invalid/browse/ABC-7" },
    branch: "feature/ABC-7-add-export",
    baseBranch: "main",
    commits: ["abc1234\tAdd CSV endpoint"],
    diffStat: "src/export.js | 42 +++++++++",
    files: ["M\tsrc/export.js", "A\ttest/export.test.js"],
    repoPath: "/tmp/repo",
  });
  assert.match(pr, /Add CSV endpoint/);
  assert.match(pr, /`M` src\/export\.js/);
  assert.match(pr, /Test plan/);
});

await test("Jira comment carries an idempotency marker", () => {
  const marker = commentMarker("ABC-7", "feature/ABC-7-add-export", "finish");
  const comment = jiraComment({
    issue: { key: "ABC-7" },
    branch: "feature/ABC-7-add-export",
    commits: ["abc1234\tAdd CSV endpoint"],
    files: ["M\tsrc/export.js"],
    prPath: "/tmp/repo/.egolite/pr/ABC-7.md",
  });
  assert.match(comment, /egolite-jira:finish:ABC-7:feature\/ABC-7-add-export/);
  assert.equal(
    marker,
    "egolite-jira:finish:ABC-7:feature/ABC-7-add-export",
  );
  assert.notEqual(
    commentMarker("ABC-7", "feature/ABC-7-add-export", "start"),
    marker,
  );
});

await test("config normalization applies safety defaults", async () => {
  const raw = JSON.parse(
    await fs.readFile(path.join(root, "config.lab.json"), "utf8"),
  );
  const cfg = normalizeConfig(raw, path.join(root, "config.lab.json"));
  assert.equal(cfg.safety.dryRun, true);
  assert.equal(cfg.safety.allowWrites, true);
  assert.equal(cfg.safety.stopBeforeSubmit, true);
  assert.match(cfg.git.repoPath, /lab\/sample-repo$/);
  assert.equal(cfg.jira.timeoutMs, 15000);
});

await test("config validation rejects missing fields", () => {
  assert.throws(
    () => normalizeConfig({ jira: {}, git: {}, selectors: {} }),
    /missing required string "jira.baseUrl"/,
  );
});

console.log(`\n${passed} passed, ${failures.length} failed`);
if (failures.length) process.exitCode = 1;
