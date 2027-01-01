import type { CellWrite } from "../../shared/types.ts";
import {
  ConflictError, NotFoundError,
  type CalendarEvent, type Connectors, type EmailHit, type FileHit, type Issue, type PullRequest, type TodoTask,
} from "./types.ts";

export interface FakeWorld {
  myEmail: string;
  events: CalendarEvent[];
  tasks: TodoTask[];
  emails: EmailHit[];
  files: FileHit[];
  /** sheetId -> A1 cell -> value */
  sheets: Record<string, Record<string, string>>;
  issues: Issue[];
  repoFiles: Record<string, string>;
  prs: PullRequest[];
  branches: Record<string, Record<string, string>>;
  sentMail: { to: string; subject: string; body: string }[];
  discord: string[];
}

export function emptyWorld(): FakeWorld {
  return {
    myEmail: "holly@example.com", events: [], tasks: [], emails: [], files: [], sheets: {},
    issues: [], repoFiles: {}, prs: [], branches: {}, sentMail: [], discord: [],
  };
}

export type ModelScript = Record<string, unknown | ((request: { prompt: string; untrusted?: Record<string, string> }) => unknown)>;

export interface FakeOptions {
  model?: ModelScript;
  testResult?: { exitCode: number; output: string };
  now?: () => Date;
}

/** In-memory connectors. `world` is live; `reset()` restores the state it started with. */
export function createFakes(seed: Partial<FakeWorld> = {}, options: FakeOptions = {}) {
  const start = structuredClone({ ...emptyWorld(), ...seed });
  const world: FakeWorld = structuredClone(start);
  const now = options.now ?? (() => new Date("2026-12-31T08:00:00Z"));
  const model: ModelScript = { ...options.model };
  let etag = 0;

  const find = <T>(items: T[], match: (item: T) => boolean, what: string): T => {
    const item = items.find(match);
    if (!item) throw new NotFoundError(`${what} not found`);
    return item;
  };
  const event = (id: string) => find(world.events, (e) => e.id === id, `Event ${id}`);
  const task = (id: string) => find(world.tasks, (t) => t.id === id, `Task ${id}`);
  const matches = (query: string, text: string) =>
    query.toLowerCase().split(/\s+/).filter(Boolean).every((word) => text.toLowerCase().includes(word));

  const connectors: Connectors = {
    calendar: {
      async list({ from, to }) {
        return structuredClone(world.events.filter((e) => Date.parse(e.start) < Date.parse(to) && Date.parse(e.end) > Date.parse(from)));
      },
      async get(id) { return structuredClone(event(id)); },
      async move(id, to, expected) {
        const e = event(id);
        if (e.etag !== expected) throw new ConflictError(`Event ${id} changed`);
        Object.assign(e, to, { etag: `moved-${++etag}` });
        return structuredClone(e);
      },
      async setMyResponse(id, response) {
        const e = event(id);
        const me = find(e.attendees, (a) => a.self === true, "Your invitation");
        me.response = response;
        e.etag = `response-${++etag}`;
        return structuredClone(e);
      },
    },
    sheets: {
      async read(sheetId, range) { return readRange(world.sheets[sheetId] ?? {}, range); },
      async write(sheetId, cells: CellWrite[]) {
        const sheet = (world.sheets[sheetId] ??= {});
        for (const { range, value } of cells) {
          const cell = stripSheet(range);
          if (!/^[A-Z]+\d+$/.test(cell)) throw new Error(`Write one cell at a time, got ${range}`);
          sheet[cell] = value;
        }
      },
    },
    tasks: {
      async list() { return structuredClone(world.tasks); },
      async get(id) { return structuredClone(task(id)); },
      async add(fields) {
        const id = `added-${crypto.randomUUID()}`;
        const added: TodoTask = { id, ...fields, status: "open", updated: now().toISOString(), url: `/sample/task/${id}` };
        world.tasks.push(added);
        return structuredClone(added);
      },
      async remove(id) { world.tasks.splice(world.tasks.indexOf(task(id)), 1); },
      async complete(id) { return structuredClone(Object.assign(task(id), { status: "completed", updated: now().toISOString() })); },
      async reopen(id) { return structuredClone(Object.assign(task(id), { status: "open", updated: now().toISOString() })); },
      async update(id, patch) { return structuredClone(Object.assign(task(id), patch, { updated: now().toISOString() })); },
    },
    evidence: {
      async searchEmail(q) { return structuredClone(world.emails.filter((m) => matches(q, `${m.from} ${m.to} ${m.subject} ${m.body}`))); },
      async searchFiles(q) { return structuredClone(world.files.filter((f) => matches(q, f.name))); },
    },
    mail: { async send(message) { world.sentMail.push(message); return { id: `mail-${world.sentMail.length}` }; } },
    github: {
      async listIssues(_repo, label) { return structuredClone(world.issues.filter((i) => !label || i.labels.includes(label))); },
      async getIssue(_repo, number) { return structuredClone(find(world.issues, (i) => i.number === number, `Issue ${number}`)); },
      async listFiles() { return Object.keys(world.repoFiles); },
      async readFile(_repo, path) {
        const content = world.repoFiles[path];
        if (content === undefined) throw new NotFoundError(`${path} not found`);
        return content;
      },
      async findOpenPrs(_repo, branch) { return structuredClone(world.prs.filter((p) => p.branch === branch && p.state === "open")); },
      async listOpenPrs() { return structuredClone(world.prs.filter((p) => p.state === "open")); },
      async createBranch(_repo, branch) {
        if (world.branches[branch]) throw new ConflictError(`Branch ${branch} exists`);
        world.branches[branch] = { ...world.repoFiles };
      },
      async commitFiles(_repo, branch, _message, files) {
        const tree = world.branches[branch];
        if (!tree) throw new NotFoundError(`Branch ${branch} not found`);
        for (const f of files) tree[f.path] = f.content;
      },
      async openPr(repo, { branch, title }) {
        const number = world.prs.length + 1;
        const pr: PullRequest = { number, branch, title, state: "open", url: `https://github.com/${repo}/pull/${number}` };
        world.prs.push(pr);
        return structuredClone(pr);
      },
      async closePr(_repo, number) { find(world.prs, (p) => p.number === number, `PR ${number}`).state = "closed"; },
    },
    discord: { async post(text) { world.discord.push(text); } },
    model: {
      async json({ name, prompt, untrusted, parse }) {
        if (!(name in model)) throw new Error(`No fake model answer for "${name}"`);
        const answer = model[name];
        return parse(typeof answer === "function" ? answer({ prompt, untrusted }) : structuredClone(answer));
      },
    },
    testRunner: { async run() { return options.testResult ?? { exitCode: 0, output: "ok" }; } },
  };

  return { connectors, world, model, reset() { Object.assign(world, structuredClone(start)); } };
}

const stripSheet = (range: string) => range.slice(range.lastIndexOf("!") + 1).toUpperCase();
const columnNumber = (letters: string) => [...letters].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0);
function columnLetters(n: number): string {
  let out = "";
  for (; n > 0; n = Math.floor((n - 1) / 26)) out = String.fromCharCode(65 + ((n - 1) % 26)) + out;
  return out;
}
function readRange(cells: Record<string, string>, range: string): string[][] {
  const match = /^([A-Z]+)(\d+)(?::([A-Z]+)(\d+))?$/.exec(stripSheet(range));
  if (!match) throw new Error(`Unsupported range ${range}`);
  const [, c1 = "", r1 = "", c2 = c1, r2 = r1] = match;
  const rows: string[][] = [];
  for (let r = Number(r1); r <= Number(r2); r++) {
    const row: string[] = [];
    for (let c = columnNumber(c1); c <= columnNumber(c2); c++) row.push(cells[`${columnLetters(c)}${r}`] ?? "");
    rows.push(row);
  }
  return rows;
}
