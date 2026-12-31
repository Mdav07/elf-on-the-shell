import { Hono } from "hono";
import { html } from "hono/html";
import type { SampleHouse } from "./house.ts";

/** Read-only pages, so evidence links in the sample house open something real. `html` escapes every value. */
export function samplePages(house: SampleHouse, timeZone: string): Hono {
  const app = new Hono();
  const when = (iso: string) => new Intl.DateTimeFormat("en-US", { dateStyle: "full", timeStyle: "short", timeZone }).format(new Date(iso));
  const page = (title: string, rows: [string, string][]) => html`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="robots" content="noindex">
<title>${title} (sample data)</title>
<style>body{font:18px/1.5 system-ui,sans-serif;background:#fff8ec;color:#3b2a20;max-width:40rem;margin:2rem auto;padding:0 1rem}
.tag{background:#c8323c;color:#fff;border-radius:1rem;padding:.25rem .75rem;display:inline-block}dt{font-weight:700;margin-top:1rem}dd{margin:0;white-space:pre-wrap;overflow-wrap:anywhere}</style></head>
<body><p class="tag">Sample data</p><p>Holly Winters is made up, and so is everything in this house.</p>
<h1>${title}</h1><dl>${rows.filter(([, value]) => value).map(([name, value]) => html`<dt>${name}</dt><dd>${value}</dd>`)}</dl>
<p><a href="/">Back to the house</a></p></body></html>`;

  app.get("/email/:id", (c) => {
    const m = house.world().emails.find((e) => e.id === c.req.param("id"));
    return m ? c.html(page(m.subject, [["From", m.from], ["To", m.to], ["Sent", when(m.date)], ["Message", m.body]])) : c.notFound();
  });
  app.get("/event/:id", (c) => {
    const e = house.world().events.find((x) => x.id === c.req.param("id"));
    if (!e) return c.notFound();
    const mine = e.attendees.find((a) => a.self)?.response;
    const answer = mine && { accepted: "Going", declined: "Not going", tentative: "Maybe", needsAction: "Not answered yet" }[mine];
    return c.html(page(e.title, [
      ["Starts", when(e.start)], ["Ends", when(e.end)], ["Organizer", e.organizer.email],
      ["Guests", e.attendees.map((a) => a.name ?? a.email).join(", ")], ["Holly's answer", answer ?? ""], ["Description", e.description],
    ]));
  });
  app.get("/task/:id", (c) => {
    const t = house.world().tasks.find((x) => x.id === c.req.param("id"));
    return t ? c.html(page(t.title, [["Status", t.status === "open" ? "Open" : "Done"], ["Due", t.due ?? ""], ["Notes", t.notes]])) : c.notFound();
  });
  app.get("/file/:id", (c) => {
    const f = house.world().files.find((x) => x.id === c.req.param("id"));
    return f ? c.html(page(f.name, [["Last changed", when(f.modifiedTime)]])) : c.notFound();
  });
  return app;
}
