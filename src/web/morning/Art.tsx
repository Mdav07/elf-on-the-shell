import type { ReactNode } from "react";
import type { ActionStatus } from "../../shared/types";
import { palette as c } from "../theme";
import type { Area } from "./note";

const star = "M40 8 L49 29 L72 31 L55 46 L60 69 L40 57 L20 69 L25 46 L8 31 L31 29Z";
const cane = "M30 70 V30 C30 10 58 10 58 30 V36";

const STICKERS: Record<Area | "prank", ReactNode> = {
  calendar: (
    <>
      <path d={star} fill={c.mustard} />
      <path d="M33 38 h.01 M47 38 h.01" strokeWidth={6} />
      <path d="M35 46 Q40 51 45 46" fill="none" strokeWidth={3} />
    </>
  ),
  todos: (
    <>
      <path d="M40 8 C51 8 57 16 55 25 C54 29 52 31 50 33 C58 31 68 33 68 40 C68 47 60 48 53 46 C54 53 63 58 60 66 C57 73 46 70 40 60 C34 70 23 73 20 66 C17 58 26 53 27 46 C20 48 12 47 12 40 C12 33 22 31 30 33 C28 31 26 29 25 25 C23 16 29 8 40 8Z" fill={c.mustardDark} />
      <path d="M35 20 h.01 M45 20 h.01" strokeWidth={5.5} />
      <path d="M35 27 Q40 31 45 27" fill="none" strokeWidth={3} />
      <path d="M40 41 h.01 M40 51 h.01" stroke={c.berry} strokeWidth={7} />
    </>
  ),
  reminders: (
    <>
      <path d="M40 10 V18" />
      <path d="M16 58 C24 50 20 36 24 28 C30 15 50 15 56 28 C60 36 56 50 64 58Z" fill={c.mustard} />
      <path d="M33 62 C34 72 46 72 47 62" fill={c.berry} />
      <path d="M35 36 h.01 M46 36 h.01" strokeWidth={6} />
      <path d="M35 44 Q40 49 46 44" fill="none" strokeWidth={3} />
    </>
  ),
  party: (
    <>
      <path d={cane} fill="none" strokeWidth={21} />
      <path d={cane} fill="none" stroke={c.white} strokeWidth={13} />
      <path d={cane} fill="none" stroke={c.berry} strokeWidth={13} strokeDasharray="8 9" strokeLinecap="butt" />
    </>
  ),
  code: (
    <>
      <path d="M38 44 C30 46 28 54 18 52 C18 46 10 44 10 36 C17 36 16 26 24 24 C28 30 38 30 38 44Z" fill={c.moss} />
      <path d="M42 44 C50 46 52 54 62 52 C62 46 70 44 70 36 C63 36 64 26 56 24 C52 30 42 30 42 44Z" fill={c.mossLight} />
      <circle cx={33} cy={52} r={8} fill={c.berry} />
      <circle cx={48} cy={53} r={8} fill={c.berry} />
      <circle cx={40} cy={43} r={8} fill={c.berry} />
    </>
  ),
  // The elf's own hat, knocked sideways
  prank: (
    <>
      <path d="M16 56 C16 34 26 16 44 14 C58 13 66 24 68 40 C62 41 58 37 54 33 C58 42 62 48 63 56Z" fill={c.moss} />
      <circle cx={68} cy={45} r={7} fill={c.white} />
      <rect x={9} y={53} width={60} height={16} rx={8} fill={c.mustard} />
    </>
  ),
};

const ARROWS = { play: "M11 7 L25 16 L11 25Z", stop: "M9 9 H23 V23 H9Z", more: "M7 16 h.01 M16 16 h.01 M25 16 h.01", close: "M8 8 L24 24 M24 8 L8 24", up: "M8 20 L16 12 L24 20", back: "M12 8 L6 14 L12 20 M6 14 H19 C28 14 28 25 19 25 H13" };

export function Arrow({ kind }: { kind: keyof typeof ARROWS }) {
  return (
    <svg className="m-arrow" viewBox="0 0 32 32" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth={4} strokeLinecap="round" strokeLinejoin="round">
      <path d={ARROWS[kind]} />
    </svg>
  );
}

/** Die-cut sticker: the same art drawn twice, with a fat white outline behind. Decorative. */
export function Sticker({ kind }: { kind: Area | "prank" }) {
  return (
    <svg className="m-sticker" viewBox="0 0 80 80" aria-hidden="true" stroke={c.ink} strokeWidth={4} strokeLinecap="round" strokeLinejoin="round">
      <g className="m-sticker__edge">{STICKERS[kind]}</g>
      {STICKERS[kind]}
    </svg>
  );
}

const MARKS: Record<ActionStatus | "skipped", { d: string; fill: string }> = {
  done: { d: "M10 17 L15 22 L24 11", fill: c.mossLight },
  asked: { d: "M12 13 C12 7 21 7 21 13 C21 17 16.5 16 16.5 20 M16.5 25 v.01", fill: c.mustard },
  suggested: { d: "M12.5 19 C8 14 11 8 16.5 8 C22 8 25 14 20.5 19 Z M14 24 H19", fill: c.sky },
  denied: { d: "M10 16.5 H23", fill: c.paperDeep },
  failed: { d: "M11 11 L22 22 M22 11 L11 22", fill: c.blush },
  undone: { d: "M14 9 L9 14 L14 19 M9 14 H19 C26 14 26 24 18 24", fill: c.white },
  skipped: { d: "M11 17 h.01 M16.5 17 h.01 M22 17 h.01", fill: c.paperDeep },
};

/** A shape per status, always next to the status in words. */
export function Mark({ status }: { status: ActionStatus | "skipped" }) {
  const { d, fill } = MARKS[status];
  return (
    <svg className="m-mark" viewBox="0 0 33 33" aria-hidden="true" fill="none" stroke={c.ink} strokeWidth={3.2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M17 2.5 C26 2 31 9 30.5 17 C30 26 24 31 16 30.5 C7 30 2 24 2.5 16 C3 8 9 3 17 2.5Z" fill={fill} strokeWidth={2.6} />
      <path d={d} />
    </svg>
  );
}

/** Wavy cancellation lines over the stamp. Decorative. */
export function Postmark() {
  return (
    <svg className="m-postmark" viewBox="0 0 120 60" aria-hidden="true" fill="none" stroke={c.inkSoft} strokeWidth={2.5} strokeLinecap="round">
      {[12, 24, 36, 48].map((y) => <path key={y} d={`M4 ${y} q9 -8 18 0 t18 0 t18 0 t18 0 t18 0 t18 0`} />)}
    </svg>
  );
}
