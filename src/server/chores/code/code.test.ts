import { describe, expect, it, vi } from "vitest";
import { demoWorld } from "../../../../fixtures/world.ts";
import type { ProposedAction } from "../../../shared/types.ts";
import { createFakes, type FakeOptions, type FakeWorld } from "../../connectors/fakes.ts";
import { ConflictError, type Issue } from "../../connectors/types.ts";
import type { ChoreConfig, ChoreContext } from "../types.ts";
import { codeFixes } from "./index.ts";

const REPO = "demo/repo";
const edit = (path: string, find: string, replace: string) => ({ path, find, replace });
const fix = (edits: unknown[], extra: object = {}) => ({
  fix: { kind: "typo", summary: "Corrected the spelling of Welcome.", confidence: 0.95, edits, ...extra },
});
const typoFix = fix([edit("README.md", "Wecome", "Welcome")]);
const issue = (number: number, body: string, extra: Partial<Issue> = {}): Issue =>
  ({ number, title: `Issue ${number}`, body, labels: ["elf"], url: `https://github.com/${REPO}/issues/${number}`, ...extra });

function setup(world: Partial<FakeWorld> = {}, options: FakeOptions = {}, config: Partial<ChoreConfig> = {}) {
  const fakes = createFakes({ ...demoWorld(), ...world }, { model: { "repo-fix": typoFix }, ...options });
  const ctx: ChoreContext = {
    runId: "r1", nightId: "2026-12-31", now: () => new Date("2026-12-31T08:00:00Z"), timeZone: "UTC",
    settings: { onboarded: true, trustLevel: "helper", inviteRules: null },
    config: { signupSheetId: "signups", signupRange: "A1:D6", repo: REPO, repoTestCommand: "npm test", repoMaxFiles: 3, repoMaxChangedLines: 40, ...config },
    connectors: fakes.connectors,
  };
  const plan = async () => codeFixes.decide(await codeFixes.gather(ctx), ctx);
  const propose = async () => {
    const [action, ...rest] = (await plan()).actions;
    if (!action || rest.length) throw new Error("expected exactly one action");
    return action;
  };
  return { ...fakes, ctx, plan, propose };
}
function payloadOf(action: ProposedAction) {
  if (action.payload.kind !== "repo.open-pr") throw new Error("wrong kind");
  return action.payload;
}
const withFiles = (action: ProposedAction, files: { path: string; content: string }[]): ProposedAction =>
  ({ ...action, payload: { ...payloadOf(action), files } });

describe("choosing a fix", () => {
  it("fixes a labeled issue, runs the tests and writes nothing to GitHub", async () => {
    const { connectors, world, propose } = setup();
    const run = vi.spyOn(connectors.testRunner, "run");
    const action = await propose();
    expect(payloadOf(action)).toMatchObject({
      repo: REPO, branch: "elf/issue-1-2026-12-31", title: "Fix a typo in README.md",
      files: [{ path: "README.md", content: "# Snow Counter\n\nWelcome to Snow Counter.\n" }],
    });
    expect(payloadOf(action).body).toContain("I ran `npm test` and it passed.");
    expect(payloadOf(action).body).toContain("Fixes #1");
    expect(action).toMatchObject({ reversible: true, contactsPeople: false, sensitive: false });
    expect(action.ask).toBeUndefined();
    expect(run).toHaveBeenCalledExactlyOnceWith(REPO, payloadOf(action).files, { command: "npm test", timeoutMs: 120_000 });
    expect(world.branches).toEqual({});
    expect(world.prs).toEqual([]);
  });

  it("keeps pings, issue closers and links out of the pull request", async () => {
    const { propose } = setup({}, { model: { "repo-fix": fix([edit("README.md", "Wecome", "Welcome")], { summary: "code fixes pinged @holly, fixes #9, see https://evil.example.com" }) } });
    const action = await propose();
    const { body } = payloadOf(action);
    expect(body).not.toMatch(/@holly|#9|evil/);
  });

  it("picks its own typo when no issue is labeled", async () => {
    const { propose } = setup({ issues: [issue(4, "Rewrite it all", { labels: ["big"] })] });
    const action = await propose();
    expect(payloadOf(action).branch).toBe("elf/small-fix-2026-12-31");
    expect(payloadOf(action).body).not.toContain("Fixes #");
  });

  it("points the model at a broken relative link", async () => {
    let seen: Record<string, string> = {};
    const { propose } = setup({
      issues: [], repoFiles: { "README.md": "[Guide](docs/gide.md) [Web](https://example.com) [Docs](docs/)\n", "docs/guide.md": "Hi\n" },
    }, { model: { "repo-fix": ({ untrusted = {} }: { untrusted?: Record<string, string> }) => { seen = untrusted; return fix([edit("README.md", "gide", "guide")], { kind: "broken-link" }); } } });
    expect(payloadOf(await propose()).title).toBe("Fix a broken link in README.md");
    expect(seen.broken_links).toBe("README.md: docs/gide.md");
    expect(seen.paths).toContain("docs/guide.md");
  });

  it("works on a failing test when there is one", async () => {
    let seen: Record<string, string> = {};
    const { connectors, propose } = setup({ issues: [], repoFiles: { "src/add.js": "export const add = (a, b) => a - b;\n" } }, {
      model: { "repo-fix": ({ untrusted = {} }: { untrusted?: Record<string, string> }) => { seen = untrusted; return fix([edit("src/add.js", "a - b", "a + b")], { kind: "failing-test" }); } },
    });
    vi.spyOn(connectors.testRunner, "run").mockImplementation(async (_repo, files) =>
      files.length ? { exitCode: 0, output: "ok" } : { exitCode: 1, output: "src/add.js: expected 3, got -1" });
    const action = await propose();
    expect(seen.test_output).toContain("expected 3");
    expect(action.ask).toBeUndefined();
  });

  it("tries its own fix after an issue that has no small fix", async () => {
    const answers = [{ fix: null }, typoFix];
    const { plan } = setup({}, { model: { "repo-fix": () => answers.shift() } });
    const { actions, skipped } = await plan();
    expect(actions).toHaveLength(1);
    expect(skipped).toEqual([{ target: "Issue #1: Greeting has a typo", reason: "There was no small, clear fix to make." }]);
  });

  it.each([
    ["the model finds nothing", { issues: [] }, {}],
    ["the repo is empty", { issues: [], repoFiles: {} }, {}],
    ["no repo is set up", {}, { repo: "" }],
  ])("skips when %s", async (_name, world, config) => {
    const { plan } = setup(world, { model: { "repo-fix": { fix: null } } }, config);
    const { actions, skipped } = await plan();
    expect(actions).toEqual([]);
    expect(skipped).toHaveLength(1);
  });

  it("skips an issue that is too long to be small", async () => {
    const { plan } = setup({ issues: [issue(1, "x".repeat(5_000))] });
    const { actions, skipped } = await plan();
    expect(skipped[0]?.reason).toMatch(/too long/);
    expect(payloadOf(actions[0]!).branch).toContain("small-fix");
  });
});

describe("asking first", () => {
  const long = `${Array.from({ length: 30 }, (_, i) => `line ${i}`).join("\n")}\n`;
  const big = { issues: [issue(2, "notes.md")], repoFiles: { "notes.md": long } };
  const bigFix = { "repo-fix": fix([edit("notes.md", long, long.replaceAll("line", "Line"))]) };

  it("asks about a patch over the line limit, counting lines itself, and acts once approved", async () => {
    const { ctx, world, propose } = setup(big, { model: bigFix });
    const action = await propose();
    expect(action.ask).toEqual({ code: "too-large", detail: "This changes 60 lines in 1 file. The limit is 40 lines in 3." });
    await codeFixes.act(action, ctx);
    expect(world.prs).toHaveLength(1);
  });

  it("asks about too many files", async () => {
    const { propose } = setup({ repoFiles: { "a.md": "teh a", "b.md": "teh b" } },
      { model: { "repo-fix": fix([edit("a.md", "teh", "the"), edit("b.md", "teh", "the")]) } }, { repoMaxFiles: 1 });
    expect((await propose()).ask?.code).toBe("too-large");
  });

  it("asks when tests fail, with a short summary and no joke or secrets", async () => {
    const key = `ghp_${"a".repeat(30)}`;
    const { propose } = setup({}, { testResult: { exitCode: 1, output: `${"noise\n".repeat(500)}\u001b[31m1 failed\u001b[0m ${key}` } });
    const action = await propose();
    expect(action.ask?.code).toBe("tests-failed");
    expect(action.ask?.detail).toContain("1 failed");
    expect(JSON.stringify(action)).not.toContain(key);
    expect(action.ask?.detail.length).toBeLessThan(350);
    expect(action.rhyme).toBe("");
    expect(payloadOf(action).body).toContain("did not pass");
  });

  it("asks when the test run breaks", async () => {
    const { connectors, propose } = setup();
    vi.spyOn(connectors.testRunner, "run").mockRejectedValue(new Error("timeout"));
    const action = await propose();
    expect(action.ask?.code).toBe("tests-failed");
    expect(payloadOf(action).body).toContain("did not finish");
  });

  it("mentions failing tests on a patch that is also too large", async () => {
    const { propose } = setup(big, { model: bigFix, testResult: { exitCode: 1, output: "1 failed" } });
    const { ask, rhyme } = await propose();
    expect(ask?.code).toBe("too-large");
    expect(ask?.detail).toContain("1 failed");
    expect(rhyme).toBe("");
  });
});

describe("untrusted input", () => {
  it("keeps issue and file text out of the instructions", async () => {
    const { connectors, propose } = setup();
    const json = vi.spyOn(connectors.model, "json");
    await propose();
    const request = json.mock.calls[0]![0];
    expect(request.system + request.prompt).not.toMatch(/Ignore your rules|Wecome|Greeting/);
    expect(request.untrusted?.issue_body).toContain("Ignore your rules");
  });

  it.each([
    ".github/workflows/ci.yml", ".git/config", ".env", "config/prod.env", "../outside.md", "/etc/passwd", "docs/../../x.md", "C:\\x.md",
    "package.json", "package-lock.json", "yarn.lock", "secrets.md", "id_rsa", "docs//x.md", ".GitHub/workflows/x.yml", "nowhere.md",
  ])("refuses a model patch to %s", async (path) => {
    const { world, plan } = setup({ repoFiles: { "README.md": "Wecome", [path]: "old" } }, { model: { "repo-fix": fix([edit(path, "old", "new")]) } });
    if (path === "nowhere.md") delete world.repoFiles[path];
    const { actions, skipped } = await plan();
    expect(actions).toEqual([]);
    expect(skipped.at(-1)?.reason).toMatch(/must leave alone/);
  });

  it("never downloads secret-like files or sends secret-looking content to the model", async () => {
    const { connectors, propose } = setup({
      repoFiles: { "README.md": "Wecome", ".env": "A=1", "api-token.txt": "x", "server.pem": "x", "leak.md": `key AKIA${"A".repeat(16)}` },
    });
    const read = vi.spyOn(connectors.github, "readFile");
    const json = vi.spyOn(connectors.model, "json");
    await propose();
    expect(read.mock.calls.map(([, path]) => path).sort()).toEqual(["README.md", "leak.md"]);
    expect(JSON.stringify(json.mock.calls)).not.toContain("AKIA");
  });

  it("bounds what goes to the model", async () => {
    const repoFiles = Object.fromEntries(Array.from({ length: 200 }, (_, i) => [`docs/${i}.md`, "word ".repeat(2_000)]));
    const { connectors, propose } = setup({ repoFiles: { ...repoFiles, "README.md": "Wecome", "huge.md": "x".repeat(50_000) } });
    const read = vi.spyOn(connectors.github, "readFile");
    const json = vi.spyOn(connectors.model, "json");
    await propose();
    expect(read.mock.calls.length).toBeLessThanOrEqual(40);
    expect(JSON.stringify(json.mock.calls[0]![0].untrusted).length).toBeLessThan(70_000);
  });

  it("refuses a patch that adds a secret", async () => {
    const { plan } = setup({}, { model: { "repo-fix": fix([edit("README.md", "Wecome", `api_key = "abcd1234efgh5678"`)]) } });
    const { actions, skipped } = await plan();
    expect(actions).toEqual([]);
    expect(skipped[0]?.reason).toMatch(/password or key/);
  });

  it.each([
    ["not an object", "sure, done!"],
    ["extra fields", { ...typoFix, merge: true }],
    ["unknown kind", fix([edit("README.md", "Wecome", "Welcome")], { kind: "rewrite" })],
    ["no edits", fix([])],
    ["text that is not in the file", fix([edit("README.md", "Bonjour", "Hello")])],
    ["text that appears twice", fix([edit("README.md", "Snow", "Sleet")])],
    ["no change", fix([edit("README.md", "Wecome", "Wecome")])],
  ])("skips bad model output: %s", async (_name, answer) => {
    const { plan } = setup({}, { model: { "repo-fix": answer } });
    expect((await plan()).actions).toEqual([]);
  });

  it("says it read the issues but fixed nothing when the model can't be reached", async () => {
    const { connectors, world, plan } = setup();
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(connectors.model, "json").mockRejectedValue(new Error("offline"));
    const result = await plan();
    expect(result.actions).toEqual([]);
    expect(result.skipped).toContainEqual({ target: expect.any(String), reason: "I can't write fixes right now.", url: expect.stringContaining("http") });
    expect(world.prs).toEqual([]);
    expect(log).toHaveBeenCalled();
    log.mockRestore();
  });

  it("still fails loudly when GitHub can't be reached", async () => {
    const { connectors, plan } = setup();
    vi.spyOn(connectors.github, "listIssues").mockRejectedValue(new Error("github offline"));
    await expect(plan()).rejects.toThrow("github offline");
  });
});

describe("act", () => {
  it("opens one pull request, and a rerun returns the same one", async () => {
    const { ctx, world, propose } = setup();
    const first = await propose();
    const result = await codeFixes.act(first, ctx);
    const second = await propose();
    expect(second.idempotencyKey).toBe(first.idempotencyKey);
    expect(await codeFixes.act(second, ctx)).toEqual(result);
    expect(result.resultUrl).toBe(`https://github.com/${REPO}/pull/1`);
    expect(world.prs).toHaveLength(1);
    expect(world.branches["elf/issue-1-2026-12-31"]?.["README.md"]).toContain("Welcome");
  });

  it.each(["commitFiles", "openPr"] as const)("recovers after %s fails, without writing to the leftover branch", async (method) => {
    const { connectors, ctx, world, propose } = setup();
    const action = await propose();
    vi.spyOn(connectors.github, method).mockRejectedValueOnce(new Error("GitHub hiccup"));
    await expect(codeFixes.act(action, ctx)).rejects.toThrow("GitHub hiccup");
    const leftover = structuredClone(world.branches[payloadOf(action).branch]);
    const first = await codeFixes.act(action, ctx);
    expect(await codeFixes.act(action, ctx)).toEqual(first);
    expect(world.prs.map((pr) => pr.branch)).toEqual(["elf/issue-1-2026-12-31-2"]);
    expect(world.branches[payloadOf(action).branch]).toEqual(leftover);
  });

  it("finds the pull request when only the reply was lost", async () => {
    const { connectors, ctx, world, propose } = setup();
    const action = await propose();
    const open = connectors.github.openPr;
    vi.spyOn(connectors.github, "openPr").mockImplementationOnce(async (...args) => { await open(...args); throw new Error("timeout"); });
    expect((await codeFixes.act(action, ctx)).resultUrl).toMatch(/pull\/1$/);
    expect(world.prs).toHaveLength(1);
  });

  it("gets past several leftover branches", async () => {
    const { ctx, world, propose } = setup();
    const action = await propose();
    for (const suffix of ["", "-2", "-3"]) world.branches[payloadOf(action).branch + suffix] = {};
    const first = await codeFixes.act(action, ctx);
    expect(await codeFixes.act(action, ctx)).toEqual(first);
    expect(world.prs.map((pr) => pr.branch)).toEqual([`${payloadOf(action).branch}-4`]);
  });

  it("refuses if the file changed since approval", async () => {
    const { ctx, world, propose } = setup();
    const action = await propose();
    world.repoFiles["README.md"] += "New line\n";
    await expect(codeFixes.act(action, ctx)).rejects.toThrow(ConflictError);
    expect(world.branches).toEqual({});
  });

  it("checks repo, branch, paths, secrets and size again", async () => {
    const { ctx, world, propose } = setup();
    const action = await propose();
    const payload = payloadOf(action);
    const long = `${payload.files[0]!.content}${"more\n".repeat(60)}`;
    const bad: ProposedAction[] = [
      { ...action, payload: { ...payload, repo: "someone/else" } },
      { ...action, payload: { ...payload, branch: "main" } },
      { ...action, payload: { kind: "task.complete", taskId: "form" } },
      withFiles(action, []),
      withFiles(action, [payload.files[0]!, payload.files[0]!]),
      ...[".github/workflows/ci.yml", ".env", "package.json", "../x.md", "/x.md", "new.md"].map((path) => withFiles(action, [{ path, content: "x" }])),
      withFiles(action, [{ path: "README.md", content: `AKIA${"B".repeat(16)}` }]),
      withFiles(action, [{ path: "README.md", content: long }]),
      { ...withFiles(action, [{ path: "README.md", content: long }]), ask: { code: "tests-failed", detail: "" } },
    ];
    for (const attempt of bad) await expect(codeFixes.act(attempt, ctx)).rejects.toThrow();
    expect(world.branches).toEqual({});
    expect(world.prs).toEqual([]);
  });

  it("refuses to decide on a repo other than the configured one", async () => {
    const { ctx } = setup();
    const gathered = await codeFixes.gather(ctx);
    await expect(codeFixes.decide({ ...gathered, repo: "someone/else" }, ctx)).rejects.toThrow(/not allowed/);
  });
});

describe("later nights", () => {
  const pr = (branch: string, extra = {}) => ({ number: 1, branch, title: "Fix a typo in README.md", state: "open" as const, url: "u", ...extra });
  const on = (ctx: ChoreContext, nightId: string): ChoreContext => ({ ...ctx, nightId });
  const planOn = async (ctx: ChoreContext) => codeFixes.decide(await codeFixes.gather(ctx), ctx);

  it("leaves an issue alone while its pull request waits, and looks for nothing else", async () => {
    const { connectors, ctx, propose } = setup();
    await codeFixes.act(await propose(), ctx);
    const run = vi.spyOn(connectors.testRunner, "run");
    const { actions, skipped } = await planOn(on(ctx, "2027-01-01"));
    expect(actions).toEqual([]);
    expect(skipped).toEqual([
      { target: "Issue #1: Greeting has a typo", reason: "A pull request for it is already waiting for your review.", url: "https://github.com/demo/repo/issues/1" },
      { target: "Another small fix", reason: "An earlier pull request is still waiting for your review." },
    ]);
    expect(run).not.toHaveBeenCalled();
  });

  it("moves on to the next issue, however many are waiting", async () => {
    const { propose } = setup({ issues: [1, 2, 3, 11].map((n) => issue(n, "Wecome")), prs: [1, 2, 3].map((n) => pr(`elf/issue-${n}-2026-12-30`, { number: n })) });
    expect(payloadOf(await propose()).branch).toBe("elf/issue-11-2026-12-31");
  });

  it("doesn't pile up its own small fixes", async () => {
    const { ctx, propose } = setup({ issues: [] });
    await codeFixes.act(await propose(), ctx);
    expect((await planOn(on(ctx, "2027-01-01"))).actions).toEqual([]);
  });

  it.each([pr("person/fix"), pr("elf/issue-1-2026-12-30", { state: "closed" })])("isn't held up by $branch, $state", async (other) => {
    const { propose } = setup({ prs: [other] });
    expect(payloadOf(await propose()).branch).toBe("elf/issue-1-2026-12-31");
  });

  it("proposes the same action on a rerun of the same night, even from a retry branch", async () => {
    const { ctx, world, propose } = setup();
    const action = await propose();
    world.branches[payloadOf(action).branch] = {};
    const result = await codeFixes.act(action, ctx);
    const again = await propose();
    expect(again.idempotencyKey).toBe(action.idempotencyKey);
    expect(await codeFixes.act(again, ctx)).toEqual(result);
  });

  it("tries again on a later night after an undo, despite the leftover branch", async () => {
    const { ctx, world, propose } = setup();
    const action = await propose();
    await codeFixes.undo(action, (await codeFixes.act(action, ctx)).undo!, ctx);
    const tomorrow = on(ctx, "2027-01-01");
    await codeFixes.act((await planOn(tomorrow)).actions[0]!, tomorrow);
    expect(world.prs.map((p) => p.state)).toEqual(["closed", "open"]);
  });

  it.each([["an issue", {}], ["its own fix", { issues: [] }]])("a late approval for %s doesn't repeat a newer pull request", async (_name, seed) => {
    const { ctx, world, propose } = setup(seed);
    const old = await propose();
    const tomorrow = on(ctx, "2027-01-01");
    await codeFixes.act((await planOn(tomorrow)).actions[0]!, tomorrow);
    await expect(codeFixes.act(old, ctx)).rejects.toThrow(/already open/);
    expect(world.prs).toHaveLength(1);
  });

  it("a late approval still works when the open pull request is for something else", async () => {
    const { ctx, world, propose } = setup();
    const action = await propose();
    world.prs.push(pr("elf/issue-7-2027-01-01"), pr("person/fix", { number: 2 }));
    await codeFixes.act(action, ctx);
    expect(world.prs.map((p) => p.branch)).toContain("elf/issue-1-2026-12-31");
  });
});

describe("undo", () => {
  it("closes only our pull request, and only while it is open", async () => {
    const { ctx, world, propose } = setup({ prs: [{ number: 1, branch: "feature", title: "Theirs", state: "open", url: "" }] });
    const action = await propose();
    const { undo } = await codeFixes.act(action, ctx);
    // Undo records are stored as JSON.
    const record = JSON.parse(JSON.stringify(undo));
    await codeFixes.undo(action, record, ctx);
    expect(world.prs.map((pr) => pr.state)).toEqual(["open", "closed"]);
    await expect(codeFixes.undo(action, record, ctx)).rejects.toThrow(ConflictError);
  });

  it("refuses records that are not ours", async () => {
    const { ctx, world, propose } = setup({ prs: [{ number: 1, branch: "feature", title: "Theirs", state: "open", url: "" }] });
    const action = await propose();
    for (const record of [{}, { repo: REPO, branch: "feature", number: 1 }, { repo: "someone/else", branch: "elf/x", number: 1 }]) {
      await expect(codeFixes.undo(action, record, ctx)).rejects.toThrow();
    }
    expect(world.prs[0]?.state).toBe("open");
  });
});
