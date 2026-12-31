import { serve } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import { createApp } from "./app.ts";
import { openHouse } from "./house.ts";

const app = createApp(openHouse());
app.use("/*", serveStatic({ root: "./dist" }));
const port = Number(process.env.PORT ?? 8080);
serve({ fetch: app.fetch, port }, () => console.log(`Elf on the Shell is listening on port ${port}`));
