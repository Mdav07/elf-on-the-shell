import { execFileSync } from "node:child_process";
import { mkdtemp, readdir, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import { assertHoldsNothingPrivate, createTestRunner, writeInside, type TestRunnerOptions } from "./test-runner.ts";

const repo = "holly/demo";
let temp: string;
beforeEach(async () => { temp = await mkdtemp(join(tmpdir(), "runner-test-")); });
afterEach(async () => { await rm(temp, { recursive: true, force: true }); });

function runner(repoFiles: Record<string, string> = {}, options: Partial<TestRunnerOptions> = {}) {
  const github = { listFiles: async () => Object.keys(repoFiles), readFile: async (_repo: string, path: string) => repoFiles[path]! };
  return createTestRunner({ github, allowedRepo: repo, isolation: "none", tempRoot: temp, ...options });
}
const alive = (pid: number) => { try { process.kill(pid, 0); return true; } catch { return false; } };

test("runs the command on the repo with the changes applied, then cleans up", async () => {
  const result = await runner({ "a.txt": "old", "docs/b.txt": "kept" })
    .run(repo, [{ path: "a.txt", content: "new" }, { path: "x/y/c.txt", content: "added" }], { command: "cat a.txt docs/b.txt x/y/c.txt; exit 3", timeoutMs: 5000 });
  expect(result).toEqual({ exitCode: 3, output: "newkeptadded" });
  expect(await readdir(temp)).toEqual([]);
});

test("refuses other repos before downloading anything", async () => {
  await expect(runner().run("someone/else", [], { command: "true", timeoutMs: 1000 })).rejects.toThrow(/may not run code/);
  expect(await readdir(temp)).toEqual([]);
});

test("the command sees none of the server's environment", async () => {
  process.env.ELF_TEST_SECRET = "hunter2";
  try {
    const { output } = await runner().run(repo, [], { command: "env", timeoutMs: 5000 });
    expect(output).not.toMatch(/ELF_TEST_SECRET|hunter2/);
    expect(output).toMatch(/^HOME=.*elf-tests-/m);
  } finally { delete process.env.ELF_TEST_SECRET; }
});

test("a timeout stops the command and its children, and still cleans up", async () => {
  const started = Date.now();
  const { exitCode, output } = await runner().run(repo, [], { command: "sleep 60 & echo $!; wait", timeoutMs: 300 });
  expect(exitCode).toBe(124);
  expect(output).toContain("longer than 0.3 seconds");
  expect(Date.now() - started).toBeLessThan(5000);
  await expect.poll(() => alive(Number.parseInt(output, 10))).toBe(false);
  expect(await readdir(temp)).toEqual([]);
});

test("children left behind by a finished command are stopped", async () => {
  const { exitCode, output } = await runner().run(repo, [], { command: "sleep 60 & echo $!", timeoutMs: 5000 });
  expect(exitCode).toBe(0);
  await expect.poll(() => alive(Number.parseInt(output, 10))).toBe(false);
});

test("long output keeps only its end", async () => {
  const { output } = await runner({}, { maxOutputBytes: 100 }).run(repo, [], { command: "yes | head -c 500000; echo LAST", timeoutMs: 10_000 });
  expect(output.length).toBeLessThan(200);
  expect(output).toMatch(/^\[earlier output removed\]/);
  expect(output).toMatch(/LAST\n$/);
});

test("cleans up after a failed download and after folders are locked", async () => {
  const broken = { listFiles: async () => ["a"], readFile: async () => { throw new Error("offline"); } };
  await expect(runner({}, { github: broken }).run(repo, [], { command: "true", timeoutMs: 1000 })).rejects.toThrow("offline");
  await runner().run(repo, [], { command: "mkdir -p d/e; touch d/e/f; chmod 000 d", timeoutMs: 5000 });
  expect(await readdir(temp)).toEqual([]);
});

test.each(["../out.txt", "/etc/x", "a/../../out.txt", "a//b", "./a", "", "a\\..\\b", "a\0b", ".git/hooks/pre-commit", "sub/.GIT/config"])(
  "refuses the path %j from the repo or the change", async (path) => {
    await expect(runner().run(repo, [{ path, content: "x" }], { command: "true", timeoutMs: 1000 })).rejects.toThrow(/safe file path/);
    await expect(runner({ [path]: "x" }).run(repo, [], { command: "true", timeoutMs: 1000 })).rejects.toThrow(/safe file path/);
  });

test("never writes through a symlink", async () => {
  const outside = await mkdtemp(join(tmpdir(), "outside-"));
  try {
    await writeFile(join(outside, "file"), "safe");
    await symlink(outside, join(temp, "folder"));
    await symlink(join(outside, "file"), join(temp, "link"));
    await expect(writeInside(temp, "folder/file", "bad")).rejects.toThrow(/safe file path/);
    await expect(writeInside(temp, "link", "bad")).rejects.toThrow();
    expect(await readFile(join(outside, "file"), "utf8")).toBe("safe");
  } finally { await rm(outside, { recursive: true, force: true }); }
});

const sandboxWorks = (() => {
  try { execFileSync("bwrap", ["--unshare-user", "--ro-bind", "/", "/", "true"], { stdio: "ignore" }); return true; } catch { return false; }
})();

test.skipIf(sandboxWorks)("without a working sandbox, nothing runs", async () => {
  await expect(runner({}, { isolation: "bubblewrap" }).run(repo, [], { command: "true", timeoutMs: 1000 })).rejects.toThrow(/sandbox/);
});

test.runIf(sandboxWorks)("the sandbox hides the network, files, processes and environment", async () => {
  const server = createServer((_req, res) => res.end("reached")).listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  const secret = join(temp, "secret.txt");
  await writeFile(secret, "hunter2");
  const script = `
    const { existsSync, readdirSync } = require("node:fs");
    const at = "http://127.0.0.1:${(server.address() as AddressInfo).port}";
    fetch(at).then(() => "reached", () => "blocked").then((net) => console.log(JSON.stringify({
      net, secret: existsSync(${JSON.stringify(secret)}), home: existsSync("/home") || existsSync("/root") || existsSync("/.fly"),
      parent: readdirSync("/proc").includes("${process.pid}"), env: Object.keys(process.env).filter((k) => /VITEST|NODE_ENV/.test(k)), cwd: process.cwd() })));`;
  try {
    const { exitCode, output } = await runner({ "probe.cjs": script }, { isolation: "bubblewrap" }).run(repo, [], { command: "node probe.cjs", timeoutMs: 20_000 });
    expect({ exitCode, ...JSON.parse(output) }).toEqual({ exitCode: 0, net: "blocked", secret: false, home: false, parent: false, env: [], cwd: "/work" });
  } finally { server.close(); }
});

test.runIf(sandboxWorks)("the sandbox also stops a process that detaches itself", async () => {
  const marker = `elf-${process.pid}-${Date.now()}`;
  await runner({}, { isolation: "bubblewrap" }).run(repo, [], { command: `setsid sh -c 'sleep 60; echo ${marker}' & sleep 0.2`, timeoutMs: 5000 });
  await expect.poll(() => execFileSync("ps", ["-eo", "args"]).toString().includes(marker)).toBe(false);
});

test("refuses to share a Node folder that holds private files", async () => {
  for (const folder of ["/", "/home/sprite", "/home/sprite/elf"]) {
    await expect(assertHoldsNothingPrivate(folder, ["/home/sprite/elf"])).rejects.toThrow("private files");
  }
  for (const folder of ["/home/sprite/.nvm/node", "/home/sprite/elf-node", "/opt/node"]) {
    await expect(assertHoldsNothingPrivate(folder, ["/home/sprite/elf", "/home/sprite"])).resolves.toBeUndefined();
  }
});
