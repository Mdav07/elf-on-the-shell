import type { EmailHit } from "../../connectors/types.ts";

export type Kind = "trial" | "return" | "bill";
export interface Deadline { kind: Kind; /** Who sent it, short and safe to show. */ from: string; /** YYYY-MM-DD */ date: string; quote: string }

/** The words that must share a sentence with a date. Order matters: the first match wins. */
const SIGNS: [Kind, RegExp][] = [
  ["trial", /\b(free )?trial\b.*\b(ends?|renews?|expires?)\b/i],
  ["return", /\b(return|send back)\b.*\b(by|until|before)\b|\breturn window\b/i],
  ["bill", /\b(bill|invoice|payment|balance)\b.*\bdue\b/i],
];
export const SEARCHES = ["trial", "return", "due"];

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const DATE = /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.? (\d{1,2})(?:st|nd|rd|th)?\b(?:,? (\d{4}))?/i;
const DAY_MS = 86_400_000;

/** A date such as "January 4". Without a year it means the next one after the email was sent. */
export function readDate(text: string, sent: string): string | null {
  const match = DATE.exec(text);
  const sentAt = Date.parse(sent);
  if (!match || Number.isNaN(sentAt)) return null;
  const month = MONTHS.indexOf(match[1]!.toLowerCase());
  const day = Number(match[2]);
  const sentYear = new Date(sentAt).getUTCFullYear();
  for (const year of match[3] ? [Number(match[3])] : [sentYear, sentYear + 1]) {
    const at = new Date(Date.UTC(year, month, day));
    if (at.getUTCMonth() !== month || at.getUTCDate() !== day) return null;
    if (match[3] || at.getTime() >= sentAt - DAY_MS) return at.toISOString().slice(0, 10);
  }
  return null;
}

/** A plain short name from a From line, or null. Anything odd is left out instead of shown. */
export function senderName(header: string): string | null {
  const name = header.replace(/<[^>]*>/g, "").replace(/"/g, "").trim();
  return /^[\p{L}\p{N}][\p{L}\p{N}.&' -]{0,39}$/u.test(name) ? name : null;
}

export function findDeadline(mail: EmailHit): Deadline | null {
  const from = senderName(mail.from);
  if (!from) return null;
  for (const sentence of mail.body.split(/(?<=[.!?])\s+|\n+/)) {
    const kind = SIGNS.find(([, sign]) => sign.test(sentence))?.[0];
    const date = kind && readDate(sentence, mail.date);
    if (date) return { kind, from, date, quote: sentence.trim().slice(0, 160) };
  }
  return null;
}
