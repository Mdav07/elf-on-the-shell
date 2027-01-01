import { z } from "zod";
import { composio, type ComposioAccount } from "./composio.ts";
import { ConflictError, NotFoundError, type TasksClient, type TodoTask } from "./types.ts";

/** Fixed, so a new version can't change what the elf's requests mean. */
const TOOLS_VERSION = "20261201_00";
const MAX_PAGES = 10;
/** Todoist only looks up finished to-dos by date, about three months at a time. */
const DONE_DAYS = 90;
const DAY_MS = 86_400_000;

const taskShape = z.object({
  id: z.string().min(1), content: z.string(), description: z.string().nullish(), project_id: z.string().nullish(), parent_id: z.string().nullish(),
  due: z.object({ date: z.string().nullish(), is_recurring: z.boolean().nullish() }).nullish(),
  checked: z.boolean().nullish(), is_deleted: z.boolean().nullish(), updated_at: z.string().nullish(), completed_at: z.string().nullish(),
});
type Task = z.infer<typeof taskShape>;
const cursor = z.string().nullish();
const tasksPage = z.object({ tasks: z.array(taskShape), next_cursor: cursor });
const projectsPage = z.object({ projects: z.array(z.object({ id: z.string(), is_shared: z.boolean() })), next_cursor: cursor });
const donePage = z.object({ items: z.array(taskShape), next_cursor: cursor });

function toTask(t: Task, done = Boolean(t.checked)): TodoTask {
  // Finished to-dos come without a last-changed time in one of the two replies, so the finish time stands in for it in both.
  const changed = Date.parse((done ? t.completed_at : t.updated_at) ?? "");
  if (Number.isNaN(changed)) throw new Error("Todoist sent a to-do without a usable time");
  return {
    id: t.id, title: t.content, notes: t.description ?? "", ...(t.due?.date ? { due: t.due.date } : {}),
    status: done ? "completed" : "open", updated: new Date(changed).toISOString(), url: `https://app.todoist.com/app/task/${encodeURIComponent(t.id)}`,
  };
}

/** The person's own Todoist, reached through their Composio account and the Sprites gateway. It never adds or deletes a to-do. */
export function createTodoist({ now = () => new Date(), ...account }: ComposioAccount & { now?: () => Date }): TasksClient {
  const run = composio(account, { name: "Todoist", prefix: "TODOIST", version: TOOLS_VERSION, gone: "That to-do no longer exists" });

  async function* pages<T extends { next_cursor?: string | null | undefined }>(tool: string, args: Record<string, unknown>, shape: z.ZodType<T>): AsyncGenerator<T> {
    let next: string | null | undefined;
    for (let page = 0; page < MAX_PAGES; page++) {
      const data = shape.parse(await run(tool, { ...args, limit: 200, ...(next ? { cursor: next } : {}) }));
      yield data;
      next = data.next_cursor;
      if (!next) return;
    }
    throw new Error("There is too much in Todoist to read safely");
  }

  async function find(id: string): Promise<{ raw: Task; task: TodoTask }> {
    try {
      const raw = taskShape.parse(await run("GET_TASK2", { task_id: id }));
      if (raw.id !== id) throw new Error("Todoist sent a different to-do");
      if (raw.is_deleted) throw new NotFoundError("That to-do was deleted");
      return { raw, task: toTask(raw) };
    } catch (error) {
      if (!(error instanceof NotFoundError)) throw error;
      // That tool may only know open to-dos, so a finished one is looked up separately.
      const time = now().getTime();
      const range = { since: new Date(time - DONE_DAYS * DAY_MS).toISOString(), until: new Date(time + DAY_MS).toISOString() };
      for await (const { items } of pages("GET_COMPLETED_TASKS_BY_COMPLETION_DATE", range, donePage)) {
        const raw = items.find((t) => t.id === id);
        if (raw) return { raw, task: toTask(raw, true) };
      }
      throw error;
    }
  }
  const get = async (id: string) => (await find(id)).task;

  /** Reads the to-do back, because a request that timed out may still have gone through. */
  async function change(tool: string, args: { task_id: string } & Record<string, unknown>, done: (task: TodoTask) => boolean): Promise<TodoTask> {
    let failure: unknown;
    try { await run(tool, args); } catch (error) { failure = error; }
    const task = await get(args.task_id).catch((error: unknown) => { throw failure ?? error; });
    if (done(task)) return task;
    throw failure ?? new Error("Todoist accepted the change, but the to-do is not as expected");
  }

  const never = async (): Promise<never> => { throw new Error("The elf doesn't add or delete to-dos in Todoist"); };
  return {
    /** Leaves out what can't be finished and undone cleanly, or isn't only the owner's. */
    async list() {
      const shared = new Set<string>();
      for await (const { projects } of pages("GET_ALL_PROJECTS", {}, projectsPage)) for (const p of projects) if (p.is_shared) shared.add(p.id);
      const all: Task[] = [];
      for await (const { tasks } of pages("GET_ALL_TASKS", {}, tasksPage)) all.push(...tasks);
      // Finishing a parent also finishes everything under it.
      const parents = new Set(all.map((t) => t.parent_id));
      return all.filter((t) => !t.is_deleted && !t.checked && !t.due?.is_recurring && !parents.has(t.id) && !shared.has(t.project_id ?? "")).map((t) => toTask(t));
    },
    get,
    add: never,
    remove: never,
    async complete(id) {
      // Finishing a repeating to-do moves it to its next date, and that can't be undone.
      if ((await find(id)).raw.due?.is_recurring) throw new ConflictError("That to-do repeats now, so I left it alone.");
      return change("CLOSE_TASK_V1", { task_id: id }, (t) => t.status === "completed");
    },
    reopen: (id) => change("REOPEN_TASK2", { task_id: id }, (t) => t.status === "open"),
    update: (id, { title, notes }) => change("UPDATE_TASK",
      { task_id: id, ...(title === undefined ? {} : { content: title }), ...(notes === undefined ? {} : { description: notes }) },
      (t) => (title === undefined || t.title === title) && (notes === undefined || t.notes === notes)),
  };
}
