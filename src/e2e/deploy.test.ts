import { execFileSync, spawnSync } from "node:child_process";
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, test } from "vitest";

/** Runs the real scripts against a stand-in `fly` that writes down what it was asked and never touches the network. */
const FAKE_FLY = `#!/usr/bin/env bash
echo "$*" >> "$FAKE/calls"
case "$*" in
  *"sprites info"*--json*)
    n=$(( $(cat "$FAKE/reads" 2>/dev/null || echo 0) + 1 )); echo $n > "$FAKE/reads"
    auth="$FAKE_AUTH"; [ $n -gt 1 ] && auth="\${FAKE_AUTH_LATER:-$FAKE_AUTH}"
    [ "$auth" = error ] && exit 1
    [ "$auth" = missing ] && { echo '{}'; exit 0; }
    echo "{\\"url_settings\\":{\\"auth\\":\\"$auth\\"}}" ;;
  *"sprites info"*) [ -z "\${FAKE_NEW:-}" ] ;;
  *"sprites url"*) echo "https://sprite.example" ;;
  *"connectors find"*composio) echo "{\\"match\\":\\"\${FAKE_COMPOSIO:-connected}\\",\\"connector\\":{\\"provider\\":\\"composio\\",\\"gateway_base_url\\":\\"http://gw/composio\\"}}" ;;
  *"connectors find"*) echo '{"match":"available"}' ;;
  *"file push"*elf.env*) for a in "$@"; do case "$a" in *elf.env) cp "$a" "$FAKE/elf.env" ;; esac; done ;;
  *"sprites exec"*ENV_FILE*) printf '%b' "\${FAKE_INSIDE:-}" ;;
esac
`;
let root: string;
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "elf-deploy-"));
  for (const d of ["bin", "fake", "repo/scripts"]) mkdirSync(join(root, d), { recursive: true });
  cpSync("scripts/deploy", join(root, "repo/scripts/deploy"), { recursive: true });
  const script = (name: string, text: string) => { writeFileSync(join(root, "bin", name), text); chmodSync(join(root, "bin", name), 0o755); };
  script("fly", FAKE_FLY);
  script("curl", '#!/usr/bin/env bash\nprintf "%s" "${FAKE_CODE:-302}"\n');
  const git = (...args: string[]) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.com", ...args], { cwd: join(root, "repo") });
  git("init", "-q"); git("add", "."); git("commit", "-qm", "test");
});
afterEach(() => rmSync(root, { recursive: true }));

function run(script: string, env: Record<string, string> = {}, ...args: string[]) {
  const { status, stdout, stderr } = spawnSync("bash", [join(root, "repo/scripts/deploy", script), ...args], {
    cwd: join(root, "repo"), encoding: "utf8",
    env: { PATH: `${join(root, "bin")}:${process.env.PATH}`, HOME: root, TMPDIR: root, FAKE: join(root, "fake"), FAKE_AUTH: "sprite", ...env } as unknown as NodeJS.ProcessEnv,
  });
  const read = (name: string) => (existsSync(join(root, "fake", name)) ? readFileSync(join(root, "fake", name), "utf8") : "");
  return { status, out: stdout + stderr, calls: read("calls"), settings: read("elf.env") };
}
const MINE = { SPRITE: "my-elf", GOOGLE_CALENDAR_ACCOUNT: "ca_test" };
const CHANGES = /sprites (create|exec|file|services|config)/;

describe("deploying with a real calendar", () => {
  test("a private page gets the calendar and its own database", () => {
    const { status, out, settings, calls } = run("deploy.sh", MINE);
    expect(status, out).toBe(0);
    expect(settings).toContain("COMPOSIO_GATEWAY_URL=http://gw/composio\nGOOGLE_CALENDAR_ACCOUNT=ca_test\nELF_PRIVATE=1\n");
    expect(settings).toContain("DB_PATH=/home/sprite/elf/data/calendar.db\n");
    expect(calls).not.toContain("url-auth public");
  });
  test.each([
    ["a public page", { FAKE_AUTH: "public" }, /open to everyone/],
    ["a setting that can't be read", { FAKE_AUTH: "error" }, /couldn't confirm/],
    ["a missing setting", { FAKE_AUTH: "missing" }, /couldn't confirm/],
    ["an unknown setting", { FAKE_AUTH: "org" }, /couldn't confirm/],
    ["no Composio connector", { FAKE_COMPOSIO: "available" }, /Composio Tools/],
    ["the public house", { SPRITE: "elf-house" }, /another Sprite name/],
    ["no name, which means the public house", { SPRITE: "" }, /another Sprite name/],
    ["a name that shares its connectors", { SPRITE: "elf-mine" }, /another Sprite name/],
    ["a prefix of its name", { SPRITE: "elf" }, /another Sprite name/],
  ])("%s stops it before anything changes", (_, env, message) => {
    const { status, out, calls, settings } = run("deploy.sh", { ...MINE, ...env });
    expect(status).toBe(1);
    expect(out).toMatch(message);
    expect(calls).not.toMatch(CHANGES);
    expect(settings).toBe("");
  });
  test("Todoist is added next to the calendar, and never on its own", () => {
    expect(run("deploy.sh", MINE).settings).not.toContain("TODOIST");
    expect(run("deploy.sh", { ...MINE, TODOIST_ACCOUNT: "ca_todo" }).settings).toContain("TODOIST_ACCOUNT=ca_todo\n");
  });
  test("Todoist without a calendar stops before anything changes", () => {
    const { status, out, calls } = run("deploy.sh", { TODOIST_ACCOUNT: "ca_todo" });
    expect(status).toBe(1);
    expect(out).toMatch(/only together with/);
    expect(calls).not.toMatch(CHANGES);
  });
  test("--public is refused", () => {
    const { status, out, calls } = run("deploy.sh", MINE, "--public");
    expect(status).toBe(1);
    expect(out).toMatch(/can't be public/);
    expect(calls).not.toMatch(CHANGES);
  });
  test("a page opened during the build stops it before the settings are sent", () => {
    const { status, settings } = run("deploy.sh", { ...MINE, FAKE_AUTH_LATER: "public" });
    expect(status).toBe(1);
    expect(settings).toBe("");
  });
  test("a new Sprite is checked as soon as it exists", () => {
    const { status, calls } = run("deploy.sh", { ...MINE, FAKE_NEW: "1", FAKE_AUTH: "public" });
    expect(status).toBe(1);
    expect(calls).toContain("sprites create");
    expect(calls).not.toMatch(/sprites (exec|file|services)/);
  });
});

test("a normal public deploy is unchanged, even with Composio connected", () => {
  const { status, out, settings, calls } = run("deploy.sh", { FAKE_AUTH: "public" }, "--public");
  expect(status, out).toBe(0);
  expect(settings).toContain("DB_PATH=/home/sprite/elf/data/elf.db\n");
  expect(settings).not.toMatch(/COMPOSIO|GOOGLE_CALENDAR|ELF_PRIVATE/);
  expect(calls).toContain("sprites config update elf-house --url-auth public");
});

test("the schedule goes to the chosen Sprite", () => {
  const { status, calls, out } = run("schedule.sh", { SPRITE: "my-elf", ELF_TIME_ZONE: "America/New_York" });
  expect(status).toBe(0);
  expect(calls).toMatch(/-s my-elf night --paused .*--timezone America\/New_York/);
  expect(out).not.toContain("elf-house");
});

test("the check fails if a real calendar's page is not private", () => {
  const inside = { SPRITE: "my-elf", FAKE_INSIDE: "calendar on\\nok the database exists\\n" };
  const ok = run("smoke.sh", inside);
  expect(ok.status, ok.out).toBe(0);
  expect(ok.calls).not.toContain("elf-house");
  for (const code of ["200", "000"]) expect(run("smoke.sh", { ...inside, FAKE_CODE: code }).status).toBe(1);
  expect(run("smoke.sh", { FAKE_CODE: "200", FAKE_INSIDE: "ok the database exists\\n" }).status).toBe(0);
});
