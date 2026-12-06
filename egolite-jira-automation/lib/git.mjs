import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { assert, issueKeyFromBranch } from "./util.mjs";

const exec = promisify(execFile);

export async function git(repoPath, args, { allowFailure = false } = {}) {
  try {
    const { stdout, stderr } = await exec("git", ["-C", repoPath, ...args], {
      maxBuffer: 10 * 1024 * 1024,
    });
    return { ok: true, stdout: stdout.trim(), stderr: stderr.trim() };
  } catch (error) {
    if (allowFailure) {
      return {
        ok: false,
        stdout: String(error.stdout ?? "").trim(),
        stderr: String(error.stderr ?? error.message).trim(),
      };
    }
    throw new Error(
      `git ${args.join(" ")} failed: ${String(error.stderr ?? error.message).trim()}`,
    );
  }
}

export async function assertRepo(repoPath) {
  const result = await git(repoPath, ["rev-parse", "--is-inside-work-tree"], {
    allowFailure: true,
  });
  assert(
    result.ok && result.stdout === "true",
    `Not a git repository: ${repoPath}. Set git.repoPath in config.json.`,
  );
}

export async function currentBranch(repoPath) {
  const result = await git(repoPath, ["rev-parse", "--abbrev-ref", "HEAD"]);
  return result.stdout;
}

export async function headSha(repoPath) {
  return (await git(repoPath, ["rev-parse", "--short", "HEAD"])).stdout;
}

export async function assertClean(repoPath) {
  const result = await git(repoPath, [
    "status",
    "--porcelain",
    "--untracked-files=no",
  ]);
  assert(
    result.stdout === "",
    `Working tree has tracked changes. Commit or stash them first:\n${result.stdout}`,
  );
}

export async function branchExists(repoPath, branch) {
  const result = await git(
    repoPath,
    ["show-ref", "--verify", "--quiet", `refs/heads/${branch}`],
    { allowFailure: true },
  );
  return result.ok;
}

export async function createBranch(repoPath, branch, baseBranch) {
  assert(
    !(await branchExists(repoPath, branch)),
    `Branch already exists: ${branch}`,
  );
  assert(
    await branchExists(repoPath, baseBranch),
    `Base branch does not exist locally: ${baseBranch}`,
  );
  await git(repoPath, ["checkout", "-b", branch, baseBranch]);
  return branch;
}

export async function commitsSince(repoPath, baseBranch) {
  const result = await git(repoPath, [
    "log",
    "--no-decorate",
    "--format=%h%x09%s",
    `${baseBranch}..HEAD`,
  ]);
  return result.stdout ? result.stdout.split("\n") : [];
}

export async function diffStat(repoPath, baseBranch) {
  const result = await git(repoPath, ["diff", "--stat", `${baseBranch}...HEAD`]);
  return result.stdout;
}

export async function changedFiles(repoPath, baseBranch) {
  const result = await git(repoPath, [
    "diff",
    "--name-status",
    `${baseBranch}...HEAD`,
  ]);
  return result.stdout ? result.stdout.split("\n") : [];
}

export async function changedFileCount(repoPath, baseBranch) {
  return (await changedFiles(repoPath, baseBranch)).length;
}

export function inferIssueKey(branch, projectKey) {
  return issueKeyFromBranch(branch, projectKey);
}
