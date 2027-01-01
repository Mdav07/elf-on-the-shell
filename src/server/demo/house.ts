import { randomUUID } from "node:crypto";
import { createFakes, type FakeWorld } from "../connectors/fakes.ts";
import { ConflictError, NotFoundError, type CalendarEvent, type Connectors, type TodoTask } from "../connectors/types.ts";
import { getValue, setValue, type Db } from "../db/index.ts";
import { SAMPLE_WEEKS, sampleWorld } from "./world.ts";

/** Whatever holds the demo person's calendar, sheet, to-dos and email. */
export interface DemoHouse { reset(): Promise<void> }

export type SampleConnectors = Pick<Connectors, "calendar" | "sheets" | "tasks" | "evidence" | "mail">;
const KEY = "demo.world";
const WEEK_KEY = "demo.week";
const REAL_KEY = "house.realCalendar";

/** Marks the database as real for good. Letters hold real event names, so they must never end up in a sample house, or the other way round. */
export function claimForRealCalendar(db: Db): void {
  if (getValue(db, KEY)) throw new Error("This database has sample data in it, so it can't be used with a real calendar. Use another DB_PATH.");
  setValue(db, REAL_KEY, true);
}

/**
 * Sample data kept in SQLite, so the whole demo works without a Google account and survives a restart.
 * Nothing leaves the house: "sent" mail is only written down here.
 */
export function createSampleHouse(db: Db, { timeZone, now = () => new Date() }: { timeZone: string; now?: () => Date }) {
  if (getValue(db, REAL_KEY)) throw new Error("This database belongs to a real calendar, so it can't be used with sample data. Use another DB_PATH.");
  if (!getValue(db, KEY)) setValue(db, KEY, sampleWorld(now(), timeZone));

  const world = (): FakeWorld => getValue<FakeWorld>(db, KEY)!;
  const read = () => createFakes(world(), { now }).connectors;
  /** Read, change and save in one step, so two changes at once can't lose either. */
  function change<T>(edit: (w: FakeWorld) => T): T {
    db.exec("BEGIN IMMEDIATE");
    try {
      const w = world();
      const result = edit(w);
      setValue(db, KEY, w);
      db.exec("COMMIT");
      return result;
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
  }
  const find = <T extends { id: string }>(items: T[], id: string): T => {
    const item = items.find((i) => i.id === id);
    if (!item) throw new NotFoundError("I can't find that any more.");
    return item;
  };
  const editEvent = (id: string, edit: (e: CalendarEvent) => void) =>
    change((w) => { const e = find(w.events, id); edit(e); e.etag = randomUUID(); return e; });
  const editTask = (id: string, patch: Partial<TodoTask>) =>
    change((w) => Object.assign(find(w.tasks, id), patch, { updated: now().toISOString() }));

  const connectors: SampleConnectors = {
    calendar: {
      list: async (range) => read().calendar.list(range),
      get: async (id) => find(world().events, id),
      move: async (id, { start, end }, etag) => editEvent(id, (e) => {
        if (e.etag !== etag) throw new ConflictError(`"${e.title}" changed since I looked at it.`);
        Object.assign(e, { start, end });
      }),
      setMyResponse: async (id, response) => editEvent(id, (e) => {
        const mine = e.attendees.find((a) => a.self);
        if (!mine) throw new NotFoundError("That invitation isn't yours to answer.");
        mine.response = response;
      }),
    },
    sheets: {
      read: async (sheetId, range) => {
        if (!Object.hasOwn(world().sheets, sheetId)) throw new NotFoundError("I can't find that sheet.");
        return read().sheets.read(sheetId, range);
      },
      write: async (sheetId, cells) => change((w) => {
        const sheet = Object.hasOwn(w.sheets, sheetId) ? w.sheets[sheetId] : undefined;
        if (!sheet) throw new NotFoundError("I can't find that sheet.");
        for (const { range, value } of cells) {
          const cell = range.slice(range.lastIndexOf("!") + 1).toUpperCase();
          if (!/^[A-Z]+[1-9]\d*$/.test(cell)) throw new Error(`Write one cell at a time, got ${range}`);
          sheet[cell] = value;
        }
      }),
    },
    tasks: {
      list: async () => world().tasks,
      get: async (id) => find(world().tasks, id),
      add: async (fields) => change((w) => {
        const id = `added-${randomUUID()}`;
        const added: TodoTask = { id, ...fields, status: "open", updated: now().toISOString(), url: `/sample/task/${id}` };
        w.tasks.push(added);
        return added;
      }),
      remove: async (id) => change((w) => { w.tasks.splice(w.tasks.indexOf(find(w.tasks, id)), 1); }),
      complete: async (id) => editTask(id, { status: "completed" }),
      reopen: async (id) => editTask(id, { status: "open" }),
      update: async (id, { title, notes }) =>
        editTask(id, { ...(title !== undefined && { title }), ...(notes !== undefined && { notes }) }),
    },
    evidence: {
      searchEmail: async (query) => read().evidence.searchEmail(query),
      searchFiles: async (query) => read().evidence.searchFiles(query),
    },
    mail: { send: async (message) => change((w) => ({ id: `sample-mail-${w.sentMail.push(message)}` })) },
  };

  /** A different week each night. The first night of a new house gets the first week, which it already shows. */
  async function reset(): Promise<void> {
    const week = ((getValue<number>(db, WEEK_KEY) ?? -1) + 1) % SAMPLE_WEEKS;
    setValue(db, WEEK_KEY, week);
    setValue(db, KEY, sampleWorld(now(), timeZone, week));
  }

  return { connectors, world, reset } satisfies DemoHouse & Record<string, unknown>;
}
export type SampleHouse = ReturnType<typeof createSampleHouse>;
