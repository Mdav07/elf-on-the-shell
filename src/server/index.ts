import { serve } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import { createApp } from "./app.ts";
import { openDb } from "./db/index.ts";

const app = createApp(openDb(process.env.DB_PATH ?? "data/elf.db"));
app.use("/*", serveStatic({ root: "./dist" }));
const port = Number(process.env.PORT ?? 8080);
serve({ fetch: app.fetch, port }, () => console.log(`Elf on the Shell is listening on port ${port}`));
