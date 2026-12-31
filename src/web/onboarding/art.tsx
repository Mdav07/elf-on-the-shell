import type { ReactNode } from "react";
import type { RulePresetId } from "../../shared/rule-presets.ts";
import type { TrustLevel } from "../../shared/types.ts";
import { Elf } from "../elf";
import { palette as c } from "../theme";
import { TRUST_POSES } from "./flow.ts";
import { Gift } from "./Stage.tsx";

const ink = { fill: "none", stroke: c.ink, strokeWidth: 5, strokeLinecap: "round", strokeLinejoin: "round" } as const;

/** A painting of the elf at one trust level. Decorative: the label beside it says which. */
export function Portrait({ level }: { level: TrustLevel }) {
  const outside = level === "trusted";
  return (
    <svg viewBox="0 0 240 240" aria-hidden="true">
      <g {...ink}>
        <rect width={240} height={240} fill={outside ? c.sky : level === "watch" ? c.plum : c.paper} stroke="none" />
        <path d="M-5 190 H245 V245 H-5Z" fill={outside ? c.white : c.boot} />
        {level === "watch" && <path d="M30 36 h.01 M206 52 h.01 M196 24 h.01 M52 74 h.01 M24 112 h.01 M218 104 h.01" stroke={c.white} strokeWidth={8} />}
        {level === "helper" && (
          <g transform="translate(-128 -30) scale(.9)">
            <path d="M322 76 h64 v84 h-64Z" fill={c.white} />
            <path d="M334 98 l5 5 l8 -10 M334 124 l5 5 l8 -10" stroke={c.mossDark} />
            <path d="M356 99 H374 M356 125 H374 M334 146 H366" strokeWidth={4} />
          </g>
        )}
        {outside && (
          <g transform="translate(-118 -34) scale(.88)">
            <path d="M334 250 h16 v66 h-16Z" fill={c.boot} />
            <path d="M298 256 V210 Q298 182 326 182 H362 Q390 182 390 210 V256Z" fill={c.berry} />
            <path d="M308 222 h38 v24 h-38Z M308 222 l19 14 l19 -14" fill={c.white} strokeWidth={4} />
            <path d="M370 206 V164 H386 V178 H370" fill={c.mustard} strokeWidth={4} />
          </g>
        )}
      </g>
      <Elf pose={TRUST_POSES[level]} label="" at={{ watch: { x: 30, y: 24, width: 180 }, helper: { x: 14, y: 16, width: 168 }, trusted: { x: -4, y: 16, width: 168 } }[level]} />
      {level === "watch" && <g {...ink}><Under /></g>}
    </svg>
  );
}

/** Starts just below the mittens, which hang over its edge. */
function Under() {
  return <Gift x={44} y={152} width={152} height={76} />;
}

const RULE_ART: Partial<Record<RulePresetId, ReactNode>> = {
  "no-mornings": (
    <>
      <path d="M40 78 L32 88 M80 78 L88 88" />
      <path d="M26 36 Q22 18 40 18Z M94 36 Q98 18 80 18Z" fill={c.mustard} />
      <circle cx={60} cy={52} r={33} fill={c.berry} />
      <circle cx={60} cy={52} r={24} fill={c.white} strokeWidth={4} />
      <path d="M60 35 V52 L48 45" />
      <path d="M100 30 h10 l-10 12 h10 M106 8 h7 l-7 9 h7" strokeWidth={4} />
    </>
  ),
  robotics: (
    <>
      <path d="M60 22 V10" />
      <circle cx={60} cy={9} r={5} fill={c.berry} />
      <path d="M20 46 v16 M100 46 v16" strokeWidth={9} />
      <rect x={28} y={22} width={64} height={60} rx={14} fill={c.sky} />
      <circle cx={47} cy={46} r={8} fill={c.white} />
      <circle cx={73} cy={46} r={8} fill={c.white} />
      <path d="M48 46 h.01 M74 46 h.01" strokeWidth={8} />
      <path d="M46 65 Q60 75 74 65" />
    </>
  ),
  "no-networking": (
    <>
      <path d="M44 4 L58 26 M76 4 L62 26" stroke={c.berry} strokeWidth={6} />
      <rect x={26} y={26} width={68} height={60} rx={10} fill={c.white} />
      <path d="M28 46 V36 Q28 28 36 28 H84 Q92 28 92 36 V46Z" fill={c.mustard} strokeWidth={4} />
      <circle cx={46} cy={64} r={9} fill={c.skin} strokeWidth={4} />
      <path d="M64 60 H82 M64 72 H76" strokeWidth={4} />
      <path d="M16 82 L104 14" stroke={c.ink} strokeWidth={15} />
      <path d="M16 82 L104 14" stroke={c.berry} strokeWidth={7} />
    </>
  ),
  "free-sundays": (
    <>
      <path d="M44 8 V2 M16 20 L11 15 M72 20 L77 15 M6 48 H0" stroke={c.mustardDark} strokeWidth={6} />
      <circle cx={44} cy={46} r={28} fill={c.mustard} />
      <path d="M34 42 q4 -5 8 0 M50 42 q4 -5 8 0 M38 54 q7 6 14 0" strokeWidth={4} />
      <path d="M94 56 h8 q10 0 10 9 q0 10 -14 10" />
      <path d="M56 48 H96 V74 Q96 86 84 86 H68 Q56 86 56 74Z" fill={c.berry} />
      <path d="M66 38 q-5 -7 0 -13 M82 38 q-5 -7 0 -13" strokeWidth={4} />
    </>
  ),
};

/** Picture for a preset rule. A preset without its own picture gets a plain note. */
export function RuleArt({ id }: { id: RulePresetId }) {
  return (
    <svg viewBox="-4 -4 128 98" aria-hidden="true" {...ink}>
      {RULE_ART[id] ?? <path d="M30 10 H90 V84 H30Z M42 30 H78 M42 46 H78 M42 62 H64" fill={c.white} />}
    </svg>
  );
}
