import { execFile, spawn } from "node:child_process";
import { constants } from "node:fs";
import { lstat, mkdir, mkdtemp, open, realpath, rm } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import { dirname, join, relative, resolve } from "node:path";
import { promisify } from "node:util";
import type { GitHubClient, TestRunner } from "./types.ts";

/**
 * Runs a repo's tests on the machine that also hosts the elf, so the repo's code is treated as hostile.
 *
 * "bubblewrap" (Linux) gives the command its own empty network, process list and file tree. It cannot reach
 * sprite.internal, and so no connector; nor the internet, the elf's database, its settings or other processes.
 * It does NOT limit CPU, memory or disk use before the timeout, and it shares the kernel, so a kernel bug could break out.
 * With no network, the repo's tests must run without installing anything.
 *
 * "none" only strips the environment and stops the process group. The command can reach every connector this
 * Sprite can use, read any file this user can, and leave a detached process behind. Use it only for trusted code.
 */
export type Isolation = "bubblewrap" | "none";

export interface TestRunnerOptions {
  /** Files come through this client, so it needs no Git credential. File modes and binary contents are not kept. */
  github: Pick<GitHubClient, "listFiles" | "readFile">;
  allowedRepo: string;
  isolation?: Isolation;
  /** Folders the repo's code must never see, besides the app's own and the user's home. */
  privateFolders?: string[];
  maxOutputBytes?: number;
  tempRoot?: string;
}

const MAX_FILES = 1000;
const DOWNLOADS_AT_ONCE = 8;
const TIMED_OUT = 124; // Same exit code as timeout(1).
const run = promisify(execFile);

export function createTestRunner(options: TestRunnerOptions): TestRunner {
  const { github, allowedRepo, isolation = "bubblewrap", privateFolders = [], maxOutputBytes = 64_000, tempRoot = tmpdir() } = options;
  return {
    async run(repo, files, { command, timeoutMs }) {
      if (repo.toLowerCase() !== allowedRepo.toLowerCase()) throw new Error(`The elf may not run code from ${repo}`);
      if (!(timeoutMs > 0)) throw new Error("Tests need a time limit");
      const root = await realpath(await mkdtemp(join(tempRoot, "elf-tests-")));
      try {
        const work = join(root, "repo");
        await mkdir(work);
        const launch = isolation === "bubblewrap" ? await bubblewrap(work, command, [process.cwd(), homedir(), ...privateFolders]) : await unprotected(root, work, command);
        await checkOut(github, repo, work, new Set(files.map((file) => file.path)));
        for (const file of files) await writeInside(work, file.path, file.content);
        return await execute(launch, timeoutMs, maxOutputBytes);
      } finally {
        await removeAll(root);
      }
    },
  };
}

async function checkOut(github: TestRunnerOptions["github"], repo: string, work: string, replaced: Set<string>): Promise<void> {
  const paths = (await github.listFiles(repo)).filter((path) => !replaced.has(path));
  if (paths.length > MAX_FILES) throw new Error(`${repo} has too many files to test`);
  for (let i = 0; i < paths.length; i += DOWNLOADS_AT_ONCE) {
    const batch = paths.slice(i, i + DOWNLOADS_AT_ONCE);
    const contents = await Promise.all(batch.map((path) => github.readFile(repo, path)));
    for (const [j, path] of batch.entries()) await writeInside(work, path, contents[j]!);
  }
}

/** Writes a file under `root`. Refuses any path that leaves it, by name or through a symlink. */
export async function writeInside(root: string, path: string, content: string): Promise<void> {
  const parts = path.split("/");
  const bad = parts.some((part) => part === "" || part === "." || part === ".." || part.toLowerCase() === ".git");
  if (bad || /[\\\0]/.test(path)) throw new Error(`Not a safe file path: ${JSON.stringify(path)}`);
  let folder = root;
  for (const part of parts.slice(0, -1)) {
    folder = join(folder, part);
    const existing = await lstat(folder).catch(() => null);
    if (!existing) await mkdir(folder);
    else if (!existing.isDirectory()) throw new Error(`Not a safe file path: ${JSON.stringify(path)}`); // Includes symlinks.
  }
  const { O_WRONLY, O_CREAT, O_TRUNC, O_NOFOLLOW } = constants;
  const file = await open(join(root, path), O_WRONLY | O_CREAT | O_TRUNC | O_NOFOLLOW, 0o644);
  try { await file.writeFile(content); } finally { await file.close(); }
}

interface Launch { file: string; args: string[]; cwd: string; env: Record<string, string> }

/** Nothing is inherited from the server's own environment. */
const baseEnv = (nodeBin: string, home: string) => ({
  PATH: [nodeBin, "/usr/local/bin", "/usr/bin", "/bin"].join(":"),
  HOME: home, TMPDIR: home, LANG: "C.UTF-8", CI: "1", npm_config_update_notifier: "false",
});

async function unprotected(root: string, work: string, command: string): Promise<Launch> {
  const home = join(root, "home");
  await mkdir(home);
  return { file: "/bin/sh", args: ["-c", command], cwd: work, env: baseEnv(dirname(process.execPath), home) };
}

/** The sandbox can read Node's folder, so that folder must not hold anything private. */
export async function assertHoldsNothingPrivate(folder: string, privateFolders: string[]): Promise<void> {
  const real = (path: string) => realpath(path).catch(() => resolve(path));
  const outer = await real(folder);
  for (const path of privateFolders) {
    const inside = relative(outer, await real(path));
    if (inside !== ".." && !inside.startsWith("../")) {
      throw new Error("The tests did not run, because Node is installed in a folder that also holds the elf's private files");
    }
  }
}

/** Options: https://github.com/containers/bubblewrap/blob/main/bwrap.xml */
async function bubblewrap(work: string, command: string, privateFolders: string[]): Promise<Launch> {
  const nodeBin = dirname(await realpath(process.execPath));
  const nodeHome = dirname(nodeBin); // Holds npm as well as node.
  const system = ["/usr", "/bin", "/sbin", "/lib", "/lib64", "/etc/alternatives", "/etc/ld.so.cache"];
  if (nodeHome !== "/usr" && !nodeHome.startsWith("/usr/")) {
    await assertHoldsNothingPrivate(nodeHome, privateFolders);
    system.push(nodeHome);
  }
  const args = [
    // --unshare-all only tries for a user namespace; asking by name makes failure an error.
    "--unshare-all", "--unshare-user", "--die-with-parent", "--new-session", "--cap-drop", "ALL", "--clearenv",
    ...Object.entries(baseEnv(nodeBin, "/tmp")).flatMap(([key, value]) => ["--setenv", key, value]),
    ...system.flatMap((path) => ["--ro-bind-try", path, path]),
    // No /proc: Sprites refuse to mount a new one, and binding the real one would show the tests other processes.
    "--dev", "/dev", "--tmpfs", "/tmp", "--bind", work, "/work", "--chdir", "/work",
  ];
  const env = { PATH: "/usr/bin:/bin" };
  // Never fall back to running without the sandbox.
  await run("bwrap", [...args, "/bin/sh", "-c", "true"], { env, timeout: 10_000 }).catch(() => {
    throw new Error("The tests did not run, because the sandbox that keeps them away from your accounts isn't available");
  });
  return { file: "bwrap", args: [...args, "/bin/sh", "-c", command], cwd: work, env };
}

function execute({ file, args, cwd, env }: Launch, timeoutMs: number, maxBytes: number): Promise<{ exitCode: number; output: string }> {
  return new Promise((resolve, reject) => {
    // `detached` makes a new process group, so children can be stopped too.
    const child = spawn(file, args, { cwd, env, detached: true, stdio: ["ignore", "pipe", "pipe"] });
    let kept = Buffer.alloc(0);
    let dropped = false;
    let timedOut = false;
    const keep = (chunk: Buffer) => {
      kept = Buffer.concat([kept, chunk]);
      if (kept.length > maxBytes) { kept = kept.subarray(-maxBytes); dropped = true; } // Failures are summed up at the end.
    };
    const killGroup = () => { try { process.kill(-child.pid!, "SIGKILL"); } catch { /* Already gone. */ } };
    child.stdout.on("data", keep);
    child.stderr.on("data", keep);
    const timer = setTimeout(() => { timedOut = true; killGroup(); }, timeoutMs);
    child.once("error", (error) => { clearTimeout(timer); reject(error); });
    child.once("exit", (code) => {
      clearTimeout(timer);
      killGroup(); // Stops anything the command left running.
      const finish = () => {
        clearTimeout(grace);
        child.stdout.destroy();
        child.stderr.destroy();
        const output = `${dropped ? "[earlier output removed]\n" : ""}${kept.toString("utf8")}`;
        resolve(timedOut
          ? { exitCode: TIMED_OUT, output: `${output}\nStopped: the tests took longer than ${timeoutMs / 1000} seconds.` }
          : { exitCode: code ?? 1, output });
      };
      // A detached leftover can hold the pipes open, so don't wait for them forever.
      const grace = setTimeout(finish, 1000);
      child.once("close", finish);
    });
  });
}

async function removeAll(root: string): Promise<void> {
  try {
    await rm(root, { recursive: true, force: true, maxRetries: 3 });
  } catch {
    // Tests can leave folders without write permission.
    await run("chmod", ["-R", "u+rwX", root]).catch(() => {});
    await rm(root, { recursive: true, force: true, maxRetries: 3 });
  }
}
