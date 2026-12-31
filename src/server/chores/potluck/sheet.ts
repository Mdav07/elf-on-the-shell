import type { SheetsClient } from "../../connectors/types.ts";

export type Category = "main" | "side" | "dessert" | "drink";
export const CATEGORIES: Category[] = ["main", "side", "dessert", "drink"];

export interface Entry {
  row: number;
  /** Cell for the elf's suggestion, with the sheet name if the range had one. */
  cell: string;
  name: string;
  dish: string;
  type: string;
  email: string;
  suggestion: string;
}
export interface Signup { sheetId: string; range: string; entries: Entry[]; hasEmails: boolean }

const letterToNumber = (s: string) => [...s].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0);
function numberToLetter(n: number): string {
  let out = "";
  for (; n > 0; n = Math.floor((n - 1) / 26)) out = String.fromCharCode(65 + ((n - 1) % 26)) + out;
  return out;
}

/** Finds columns by their headers, so moving a column never makes the elf write over someone's entry. */
export async function readSignup(sheets: SheetsClient, sheetId: string, range: string): Promise<Signup> {
  const rows = await sheets.read(sheetId, range);
  const bang = range.lastIndexOf("!");
  const prefix = range.slice(0, bang + 1);
  const start = /^([A-Z]+)(\d*)/.exec(range.slice(bang + 1).toUpperCase());
  if (!start) throw new Error(`Can't read the potluck range ${range}`);
  const firstColumn = letterToNumber(start[1]!);
  const firstRow = Number(start[2] || 1);

  const headers = (rows[0] ?? []).map((h) => h.trim().toLowerCase());
  const column = (pattern: RegExp) => headers.findIndex((h) => pattern.test(h));
  const columns = {
    name: column(/^name$/), dish: column(/^dish$/), type: column(/^(type|category)$/),
    email: column(/^e-?mail$/), suggestion: column(/^elf suggestions?$/),
  };
  for (const [key, header] of [["name", "Name"], ["dish", "Dish"], ["suggestion", "Elf suggestions"]] as const) {
    if (columns[key] < 0) throw new Error(`The signup sheet has no "${header}" column`);
  }

  const entries = rows.slice(1).map((cells, i): Entry => {
    const value = (index: number) => (index < 0 ? "" : (cells[index] ?? "").trim());
    const row = firstRow + 1 + i;
    return {
      row, cell: `${prefix}${numberToLetter(firstColumn + columns.suggestion)}${row}`,
      name: value(columns.name), dish: value(columns.dish), type: value(columns.type),
      email: value(columns.email), suggestion: value(columns.suggestion),
    };
  });
  return { sheetId, range, entries: entries.filter((e) => e.name || e.dish), hasEmails: columns.email >= 0 };
}
