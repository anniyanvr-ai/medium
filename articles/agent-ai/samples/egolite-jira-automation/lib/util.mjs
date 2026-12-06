import fs from "node:fs/promises";
import path from "node:path";

export function assert(condition, message) {
  if (!condition) throw new Error(message);
}

export function asArray(value) {
  if (Array.isArray(value)) return value.filter(Boolean);
  return value ? [value] : [];
}

export async function pickSelector(
  page,
  selectors,
  { timeout = 1_500, state = "attached" } = {},
) {
  for (const selector of asArray(selectors)) {
    try {
      await page.waitForSelector(selector, { timeout, state });
      return selector;
    } catch {
      // Try the next selector in the pack.
    }
  }
  return null;
}

export async function readText(page, selectors) {
  const list = asArray(selectors);
  if (!list.length) return null;
  return page.evaluate((sels) => {
    for (const selector of sels) {
      const node = document.querySelector(selector);
      const text = node?.innerText?.trim();
      if (text) return text;
    }
    return null;
  }, list);
}

export async function readAllText(page, selectors) {
  const list = asArray(selectors);
  if (!list.length) return [];
  return page.evaluate((sels) => {
    const nodes = new Set();
    for (const selector of sels) {
      document.querySelectorAll(selector).forEach((node) => nodes.add(node));
    }
    return [...nodes]
      .map((node) => node.innerText?.trim())
      .filter(Boolean);
  }, list);
}

export async function bodyText(page) {
  return page.evaluate(() => document.body?.innerText?.trim() ?? "");
}

export async function isLoginPage(page) {
  const url = await page.url();
  const title = await page.title().catch(() => "");
  const hasPassword = await page
    .evaluate(() => Boolean(document.querySelector('input[type="password"]')))
    .catch(() => false);
  return (
    /(^https?:\/\/)?(id\.atlassian\.com|.*\/login(\.jsp)?|\/sso\/|\/auth\/)/i.test(
      url,
    ) ||
    /log in|sign in|login/i.test(title) ||
    hasPassword
  );
}

export function parseArgs(args) {
  const flags = new Set(args.filter((arg) => arg.startsWith("--")));
  const values = args.filter((arg) => !arg.startsWith("--"));
  return {
    flags,
    values,
    has: (flag) => flags.has(flag.startsWith("--") ? flag : `--${flag}`),
  };
}

export function slugify(value, maxLength = 60) {
  const slug = String(value ?? "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, maxLength)
    .replace(/-+$/g, "");
  return slug || "issue";
}

export function issueKeyFromText(value, projectKey) {
  const pattern = new RegExp(`\\b${escapeRegExp(projectKey)}-\\d+\\b`, "i");
  return String(value ?? "").match(pattern)?.[0]?.toUpperCase() ?? null;
}

export function issueKeyFromBranch(branch, projectKey) {
  return issueKeyFromText(branch, projectKey);
}

export function escapeRegExp(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function dateStamp(date = new Date()) {
  return date.toISOString().slice(0, 10);
}

export function fileStamp(date = new Date()) {
  return date.toISOString().replace(/[:.]/g, "-");
}

export async function writeText(filePath, text) {
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  await fs.writeFile(filePath, text.endsWith("\n") ? text : `${text}\n`, "utf8");
  return filePath;
}

export async function writeJson(filePath, value) {
  return writeText(filePath, `${JSON.stringify(value, null, 2)}\n`);
}
