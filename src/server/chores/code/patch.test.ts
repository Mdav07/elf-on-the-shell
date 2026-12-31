import { describe, expect, it } from "vitest";
import { changedLines } from "./patch.ts";
import { findSecrets, forbiddenPath } from "./safety.ts";

describe("changedLines", () => {
  it.each([
    ["same", "a\nb\n", "a\nb\n", 0],
    ["one edited line", "a\nb\nc\n", "a\nB\nc\n", 2],
    ["one added line", "a\nb\n", "a\nx\nb\n", 1],
    ["two distant edits", "a\nb\nc\nd\ne\n", "A\nb\nc\nd\nE\n", 4],
    ["everything removed", "a\nb", "", 3],
  ])("counts %s", (_name, before, after, count) => expect(changedLines(before, after)).toBe(count));
});

describe("safety patterns", () => {
  it.each(["README.md", "docs/environment.md", "src/monkey.ts", "src/lock.ts"])("allows %s", (path) => expect(forbiddenPath(path)).toBeNull());

  it.each([
    "", "/etc/passwd", "../x.md", "a/../b.md", "a//b.md", "C:\\x.md", "a\nb.md", ".git/config", "sub/.GIT/config", ".github/workflows/ci.yml",
    ".env", ".env.local", "prod.env", "env.production", "keys/server.pem", "id_ed25519", "my-secrets/a.md", "credentials.json",
    "package.json", "web/package.json", "package-lock.json", "pnpm-lock.yaml", "yarn.lock", "bun.lockb", "Makefile",
  ])("forbids %j", (path) => expect(forbiddenPath(path)).toEqual(expect.any(String)));

  it("does not mistake ordinary code for a secret", () => {
    expect(findSecrets("const token = readTokenFromHeader(request);\npassword: process.env.PASSWORD,")).toEqual([]);
    expect(findSecrets("API_KEY=abcdef123456")).toHaveLength(1);
  });
});
