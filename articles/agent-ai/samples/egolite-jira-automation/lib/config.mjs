import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

const REQUIRED = [
  ["jira.baseUrl", (c) => c.jira?.baseUrl],
  ["jira.sourceUrl", (c) => c.jira?.sourceUrl],
  ["jira.projectKey", (c) => c.jira?.projectKey],
  ["git.repoPath", (c) => c.git?.repoPath],
];

function expandHome(value) {
  if (typeof value !== "string") return value;
  if (value === "~") return os.homedir();
  if (value.startsWith("~/")) return path.join(os.homedir(), value.slice(2));
  return value;
}

export function normalizeConfig(raw, configPath = "config.json") {
  const cfg = structuredClone(raw);

  for (const [name, get] of REQUIRED) {
    const value = get(cfg);
    if (!value || typeof value !== "string") {
      throw new Error(`config: missing required string "${name}"`);
    }
  }

  cfg.jira.baseUrl = cfg.jira.baseUrl.replace(/\/+$/, "");
  cfg.jira.timeoutMs = Number(cfg.jira.timeoutMs ?? 30_000);
  cfg.jira.issueUrlTemplate =
    cfg.jira.issueUrlTemplate ?? "{baseUrl}/browse/{key}";
  cfg.jira.scrollToLoad = cfg.jira.scrollToLoad ?? true;

  cfg.git.repoPath = path.resolve(
    path.dirname(path.resolve(configPath)),
    expandHome(cfg.git.repoPath),
  );
  cfg.git.baseBranch = cfg.git.baseBranch ?? "main";
  cfg.git.branchPrefix = cfg.git.branchPrefix ?? "feature";
  cfg.git.workDir = cfg.git.workDir ?? ".egolite";

  cfg.safety = {
    dryRun: true,
    allowWrites: false,
    stopBeforeSubmit: true,
    allowDirty: false,
    ...cfg.safety,
  };

  cfg.selectors = cfg.jira.selectors ?? cfg.selectors;

  if (!cfg.selectors?.issue || !cfg.selectors?.list) {
    throw new Error("config: selectors.issue and selectors.list are required");
  }

  for (const group of ["issue", "list"]) {
    for (const [name, value] of Object.entries(cfg.selectors[group])) {
      cfg.selectors[group][name] = Array.isArray(value) ? value : [value];
    }
  }

  return cfg;
}

export async function loadConfig(configPath) {
  const raw = await fs.readFile(configPath, "utf8");
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch (error) {
    throw new Error(`config: ${configPath} is not valid JSON: ${error.message}`);
  }
  return normalizeConfig(parsed, configPath);
}

export function issueUrl(cfg, key) {
  return cfg.jira.issueUrlTemplate
    .replaceAll("{baseUrl}", cfg.jira.baseUrl)
    .replaceAll("{key}", key);
}
