import { issueUrl } from "./config.mjs";
import {
  assert,
  bodyText,
  isLoginPage,
  pickSelector,
  readAllText,
  readText,
} from "./util.mjs";

const KEY_RE = /\b([A-Z][A-Z0-9]+-\d+)\b/;

function cleanLine(value) {
  return String(value ?? "")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .join(" ")
    .replace(/^(status|assignee|reporter|priority)\s*:\s*/i, "")
    .trim();
}

function truncate(value, max = 12_000) {
  if (!value) return null;
  return value.length > max ? `${value.slice(0, max)}\n\n[truncated]` : value;
}

export async function openPage(task, cfg, url, { pageLabel = "p1" } = {}) {
  const page = task.page(pageLabel);
  await page.goto(url, {
    waitUntil: "domcontentloaded",
    timeout: cfg.jira.timeoutMs,
  });
  await page
    .waitForLoadState("domcontentloaded", { timeout: 5_000 })
    .catch(() => {});
  return page;
}

export async function handOffIfLogin(task, page) {
  if (await isLoginPage(page)) {
    await task.handOff();
    return true;
  }
  return false;
}

export async function openIssue(task, cfg, key, options = {}) {
  const page = await openPage(task, cfg, issueUrl(cfg, key), options);
  await pickSelector(page, cfg.selectors.issue.title, { timeout: 10_000 });
  return page;
}

export async function readIssue(page, cfg) {
  const selectors = cfg.selectors.issue;
  const url = await page.url();
  const keyFromUrl = url.match(/\/browse\/([A-Z][A-Z0-9]+-\d+)/i)?.[1] ?? null;
  const keyFromPage = await readText(page, selectors.key);
  const key = (keyFromUrl ?? keyFromPage?.match(KEY_RE)?.[1] ?? null)?.toUpperCase();

  const title = cleanLine(await readText(page, selectors.title));
  const status = cleanLine(await readText(page, selectors.status));
  const assignee = cleanLine(await readText(page, selectors.assignee));
  const priority = cleanLine(await readText(page, selectors.priority));
  const description = truncate(await readText(page, selectors.description));

  let acceptance = truncate(await readText(page, selectors.acceptance));
  if (!acceptance) {
    const text = await bodyText(page);
    acceptance =
      text
        .match(
          /acceptance criteria\s*[:\n]+([\s\S]*?)(?=\n(?:definition of done|notes|comments|activity|attachments)\b|$)/i,
        )?.[1]
        ?.trim() ?? null;
  }

  return {
    key,
    title,
    status,
    assignee,
    priority,
    description,
    acceptance: truncate(acceptance, 6_000),
    comments: await readComments(page, cfg),
    url,
    readAt: new Date().toISOString(),
  };
}

export async function readComments(page, cfg) {
  return readAllText(page, cfg.selectors.issue.commentBody);
}

function firstLineAfterKey(text, key) {
  return String(text ?? "")
    .replace(key, "")
    .split("\n")
    .map((line) => line.trim())
    .find(Boolean)
    ?.slice(0, 180) ?? null;
}

async function readConfiguredRows(page, cfg) {
  const list = cfg.selectors.list;
  return page.evaluate(
    ({ selectors, projectKey }) => {
      const first = (root, values) => {
        for (const selector of values ?? []) {
          const node = root.querySelector(selector);
          const text = node?.innerText?.trim();
          if (text) return text;
        }
        return null;
      };

      const nodes = [];
      for (const selector of selectors.row ?? []) {
        document.querySelectorAll(selector).forEach((node) => nodes.push(node));
      }

      const re = new RegExp(`\\b${projectKey}-\\d+\\b`, "i");
      return [...new Set(nodes)]
        .map((node) => {
          const text = node.innerText?.trim() ?? "";
          const rawKey =
            first(node, selectors.key) ?? text.match(re)?.[0] ?? "";
          const key = rawKey.toUpperCase().match(re)?.[0] ?? null;
          const column = selectors.column?.[0]
            ? node.closest(selectors.column[0])
            : null;
          const columnStatus = column
            ? first(column, selectors.columnHeader)
            : null;
          return {
            key,
            summary:
              first(node, selectors.summary) ??
              (key ? text.replace(key, "").split("\n").map((s) => s.trim()).find(Boolean) : null),
            status: first(node, selectors.status) ?? columnStatus,
            assignee: first(node, selectors.assignee),
            url:
              node.querySelector('a[href*="/browse/"]')?.href ??
              (node.matches("a[href]") ? node.href : null),
          };
        })
        .filter((row) => row.key);
    },
    { selectors: list, projectKey: cfg.jira.projectKey },
  );
}

async function readFallbackLinks(page, cfg) {
  return page.evaluate(
    ({ projectKey }) => {
      const re = new RegExp(`\\b${projectKey}-\\d+\\b`, "i");
      const found = new Map();
      for (const anchor of document.querySelectorAll('a[href*="/browse/"]')) {
        const href = anchor.getAttribute("href") ?? "";
        const key = (
          href.match(re)?.[0] ??
          anchor.textContent?.match(re)?.[0] ??
          ""
        ).toUpperCase();
        if (!key || found.has(key)) continue;
        const container =
          anchor.closest('[data-testid*="card"], tr, li, [role="row"]') ??
          anchor.parentElement;
        found.set(key, {
          key,
          summary:
            container?.innerText
              ?.trim()
              .split("\n")
              .map((line) => line.trim())
              .filter(Boolean)
              .slice(0, 3)
              .join(" ") ?? anchor.textContent?.trim() ?? null,
          status: null,
          assignee: null,
          url: anchor.href,
        });
      }
      return [...found.values()];
    },
    { projectKey: cfg.jira.projectKey },
  );
}

export async function readList(page, cfg) {
  const configured = await readConfiguredRows(page, cfg);
  if (configured.length) return configured;
  return readFallbackLinks(page, cfg);
}

export async function collectList(page, cfg, { scroll = cfg.jira.scrollToLoad } = {}) {
  const all = new Map();
  const rounds = scroll ? 12 : 1;

  for (let round = 0; round < rounds; round += 1) {
    const batch = await readList(page, cfg);
    for (const issue of batch) {
      all.set(issue.key, { ...(all.get(issue.key) ?? {}), ...issue });
    }

    if (!scroll) break;

    const moved = await page.evaluate((containerSelector) => {
      const container = containerSelector
        ? document.querySelector(containerSelector)
        : null;
      if (container) {
        const before = container.scrollTop;
        container.scrollTop += container.clientHeight * 0.8;
        return container.scrollTop !== before;
      }
      const before = window.scrollY;
      window.scrollBy(0, window.innerHeight * 0.8);
      return window.scrollY !== before;
    }, cfg.jira.scrollContainer ?? null);

    if (!moved) break;
    await page.waitForTimeout(300);
  }

  return [...all.values()].sort((a, b) => a.key.localeCompare(b.key));
}

export async function draftComment(page, cfg, text) {
  const editor = await pickSelector(page, cfg.selectors.issue.commentEditor, {
    timeout: 8_000,
    state: "visible",
  });
  assert(
    editor,
    "Could not find the comment editor. Run scripts/00-inspect.mjs and update selectors.issue.commentEditor.",
  );

  await page.click(editor, { label: "focus Jira comment editor" });
  await page.keyboard.press("ControlOrMeta+A");
  try {
    await page.keyboard.paste({ text });
  } catch {
    await page.keyboard.insertText(text);
  }
  return editor;
}

export async function saveComment(page, cfg, text) {
  const save = await pickSelector(page, cfg.selectors.issue.commentSave, {
    timeout: 8_000,
    state: "visible",
  });
  assert(
    save,
    "Could not find the comment Save button. Update selectors.issue.commentSave.",
  );

  await page.click(save, { label: "save Jira comment" });
  const needle = String(text).replace(/\s+/g, " ").trim().slice(0, 48);
  await page
    .waitForFunction(
      (value) => document.body.innerText.replace(/\s+/g, " ").includes(value),
      needle,
      { timeout: 15_000 },
    )
    .catch(() => {});

  const comments = await readComments(page, cfg);
  const verified = comments.some((comment) =>
    comment.replace(/\s+/g, " ").includes(needle),
  );
  assert(verified, "Comment was not visible after saving. Check the page state.");
  return true;
}

export async function transitionIssue(page, cfg, targetStatus) {
  const button = await pickSelector(page, cfg.selectors.issue.statusButton, {
    timeout: 8_000,
    state: "visible",
  });
  assert(
    button,
    "Could not find the status button. Update selectors.issue.statusButton.",
  );

  await page.click(button, { label: "open Jira status menu" });
  await page.waitForTimeout(300);

  const candidates = [
    `loc=role:menuitem[name="${targetStatus}"]`,
    `loc=role:option[name="${targetStatus}"]`,
    `text="${targetStatus}"`,
  ];

  let clicked = false;
  for (const selector of candidates) {
    try {
      await page.click(selector, { label: `move issue to ${targetStatus}`, timeout: 2_000 });
      clicked = true;
      break;
    } catch {
      // Try the next selector.
    }
  }
  assert(
    clicked,
    `Could not choose status "${targetStatus}". The transition may need a dialog; hand off to the user.`,
  );

  await page
    .waitForFunction(
      (status) => document.body.innerText.includes(status),
      targetStatus,
      { timeout: 10_000 },
    )
    .catch(() => {});

  const info = await page.info().catch(() => null);
  if (info?.dialog) {
    throw new Error(
      "The transition opened a dialog. Review it in ego lite and finish the transition manually.",
    );
  }

  const current = cleanLine(await readText(page, cfg.selectors.issue.status));
  assert(
    current?.toLowerCase().includes(targetStatus.toLowerCase()),
    `Status did not change to "${targetStatus}" (saw "${current ?? "unknown"}").`,
  );
  return true;
}

export async function saveDebugSnapshot(page, root, name = "snapshot") {
  const fs = await import("node:fs/promises");
  const path = await import("node:path");
  const { fileStamp } = await import("./util.mjs");
  const dir = path.join(root, "out");
  const file = path.join(dir, `${name}-${fileStamp()}.txt`);
  await fs.mkdir(dir, { recursive: true });
  const snapshot = await page.snapshot({ scope: "full_page" });
  await fs.writeFile(file, snapshot, "utf8");
  return { file, snapshot };
}
