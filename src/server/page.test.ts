import { expect, test } from "vitest";
import { homePage } from "./page.ts";

test("link previews use the house's full address, safely", async () => {
  const html = await (await homePage('https://elf.example.com/"><script>', "index.html").request("/")).text();
  expect(html).not.toContain("__HOUSE_URL__");
  expect(html).not.toContain('"><script>/');
  const plain = await (await homePage("https://elf.example.com/", "index.html").request("/")).text();
  expect(plain).toContain('content="https://elf.example.com/preview.png"');
});
