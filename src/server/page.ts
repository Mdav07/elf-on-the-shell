import { readFileSync } from "node:fs";
import { Hono } from "hono";

/** Serves the built page with this house's own address in its link preview. */
export function homePage(houseUrl: string, file = "./dist/index.html"): Hono {
  const address = houseUrl.replace(/\/+$/, "").replace(/[&"<>]/g, (c) => `&#${c.charCodeAt(0)};`);
  const app = new Hono();
  // Read on each visit, so a rebuild shows up without a restart.
  app.get("/", (c) => c.html(readFileSync(file, "utf8").replaceAll("__HOUSE_URL__", () => address)));
  return app;
}
