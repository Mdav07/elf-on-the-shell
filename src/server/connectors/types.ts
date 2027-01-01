import type { CellWrite, FileChange } from "../../shared/types.ts";

/** Connector interfaces. T3 implements them over the Sprites gateway; fakes.ts implements them in memory. */

export interface Attendee { email: string; name?: string; self?: boolean; response: ResponseStatus }
export type ResponseStatus = "needsAction" | "accepted" | "tentative" | "declined";
export interface CalendarEvent {
  id: string; etag: string; title: string; description: string; location?: string;
  start: string; end: string; allDay: boolean; timeZone: string;
  status: "confirmed" | "tentative" | "cancelled";
  organizer: { email: string; self: boolean };
  attendees: Attendee[]; attendeesOmitted: boolean;
  recurringEventId?: string; eventType: string; transparency: "opaque" | "transparent"; url: string;
}
export interface CalendarClient {
  list(range: { from: string; to: string }): Promise<CalendarEvent[]>;
  get(id: string): Promise<CalendarEvent>;
  /** Throws ConflictError if the etag no longer matches. */
  move(id: string, to: { start: string; end: string }, etag: string): Promise<CalendarEvent>;
  setMyResponse(id: string, response: ResponseStatus): Promise<CalendarEvent>;
}

export interface SheetsClient {
  read(sheetId: string, range: string): Promise<string[][]>;
  write(sheetId: string, cells: CellWrite[]): Promise<void>;
}

export interface TodoTask {
  id: string; title: string; notes: string; due?: string;
  status: "open" | "completed"; updated: string; url: string;
}
export interface TasksClient {
  list(): Promise<TodoTask[]>;
  get(id: string): Promise<TodoTask>;
  add(task: { title: string; notes: string; due: string }): Promise<TodoTask>;
  remove(id: string): Promise<void>;
  complete(id: string): Promise<TodoTask>;
  reopen(id: string): Promise<TodoTask>;
  update(id: string, patch: { title?: string; notes?: string }): Promise<TodoTask>;
}

export interface EmailHit { id: string; from: string; to: string; date: string; subject: string; body: string; url: string }
export interface FileHit { id: string; name: string; modifiedTime: string; url: string }
export interface EvidenceClient {
  searchEmail(query: string): Promise<EmailHit[]>;
  searchFiles(query: string): Promise<FileHit[]>;
}

export interface MailClient { send(message: { to: string; subject: string; body: string }): Promise<{ id: string }> }

export interface Issue { number: number; title: string; body: string; labels: string[]; url: string }
export interface PullRequest { number: number; branch: string; title: string; state: "open" | "closed"; url: string }
/** No merge method, on purpose. */
export interface GitHubClient {
  listIssues(repo: string, label?: string): Promise<Issue[]>;
  getIssue(repo: string, number: number): Promise<Issue>;
  listFiles(repo: string): Promise<string[]>;
  readFile(repo: string, path: string): Promise<string>;
  findOpenPrs(repo: string, branch: string): Promise<PullRequest[]>;
  /** Every open pull request from the repo's own branches. Leaves out forks, whose branch names anyone can choose. */
  listOpenPrs(repo: string): Promise<PullRequest[]>;
  createBranch(repo: string, branch: string): Promise<void>;
  commitFiles(repo: string, branch: string, message: string, files: FileChange[]): Promise<void>;
  openPr(repo: string, pr: { branch: string; title: string; body: string }): Promise<PullRequest>;
  closePr(repo: string, number: number): Promise<void>;
}

export interface DiscordClient { post(text: string): Promise<void> }

/** Reads text aloud and returns an MP3. */
export interface VoiceClient { speak(text: string): Promise<Uint8Array> }

export interface ModelClient {
  /** Returns JSON checked by `parse`, which must throw on bad output. Put outside text in `untrusted`, never in `system`. */
  json<T>(request: { name: string; system: string; prompt: string; untrusted?: Record<string, string>; parse: (value: unknown) => T }): Promise<T>;
}

export interface TestRunner {
  /** Checks out the repo, applies the files and runs the configured command with a stripped environment. */
  run(repo: string, files: FileChange[], options: { command: string; timeoutMs: number }): Promise<{ exitCode: number; output: string }>;
}

export interface Connectors {
  calendar: CalendarClient; sheets: SheetsClient; tasks: TasksClient; evidence: EvidenceClient;
  mail: MailClient; github: GitHubClient; discord: DiscordClient; model: ModelClient; testRunner: TestRunner;
  /** Missing until a voice is connected. */
  voice?: VoiceClient;
}

export class NotFoundError extends Error {}
/** The item changed since it was read. */
export class ConflictError extends Error {}
