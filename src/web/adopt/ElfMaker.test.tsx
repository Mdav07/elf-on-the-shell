import { renderToStaticMarkup } from "react-dom/server";
import { expect, test, vi } from "vitest";
import { ACCESSORIES, DEFAULT_ELF, HAIRS, OUTFITS, SKINS } from "../../shared/elf.ts";
import { ElfMaker, type ElfMakerProps } from "./ElfMaker.tsx";

const render = (props: Partial<ElfMakerProps> = {}) => renderToStaticMarkup(<ElfMaker value={DEFAULT_ELF} onChange={vi.fn()} {...props} />);
const checked = (html: string) => [...html.matchAll(/<input[^>]*checked=""[^>]*>/g)].map(([tag]) => tag.match(/value="([^"]*)"/)![1]);

test("every choice is a radio, with the current elf selected", () => {
  const html = render({ value: { name: "Bramble", look: { outfit: "plum", skin: "deep", hair: "silver", accessory: "holly" } } });
  for (const id of [...OUTFITS, ...SKINS, ...HAIRS, ...ACCESSORIES]) expect(html).toContain(`value="${id}"`);
  expect(checked(html)).toEqual(["plum", "deep", "silver", "holly", "Bramble"]);
});
test("a chosen name that isn't among the first tags still gets one", () => {
  expect(checked(render({ value: { ...DEFAULT_ELF, name: "Tinklewick" } }))).toContain("Tinklewick");
});
test("there is no text box unless custom names are allowed", () => {
  expect(render()).not.toContain('type="text"');
  expect(render({ allowCustomName: true, value: { ...DEFAULT_ELF, name: "Mary Ann" } })).toMatch(/type="text"[^>]*value="Mary Ann"/);
});
test("the notice and skip button show only when asked for", () => {
  expect(render()).not.toContain("I&#x27;ll take");
  const html = render({ notice: "One shared house.", onSkip: vi.fn() });
  expect(html).toContain("One shared house.");
  expect(html).toContain("I&#x27;ll take Nutmeg");
});
test("two shops on one page keep their choices apart", () => {
  const html = renderToStaticMarkup(<><ElfMaker value={DEFAULT_ELF} onChange={vi.fn()} /><ElfMaker value={DEFAULT_ELF} onChange={vi.fn()} /></>);
  expect(new Set([...html.matchAll(/ name="([^"]*)"/g)].map((m) => m[1])).size).toBe(10);
  const ids = [...html.matchAll(/ id="([^"]*)"/g)].map((m) => m[1]);
  expect(new Set(ids).size).toBe(ids.length);
});
