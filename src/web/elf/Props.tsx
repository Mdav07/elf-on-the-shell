import type { ReactNode } from "react";
import { palette as c } from "../theme/palette";
import { LINE } from "./Body";

export function Clipboard() {
  return (
    <g transform="translate(118 216) rotate(-7)">
      <rect x={-29} y={-24} width={58} height={50} rx={7} fill={c.boot} stroke={c.ink} strokeWidth={LINE} />
      <rect x={-22} y={-16} width={44} height={36} rx={3} fill={c.white} />
      <path d="M-17 -8 l3 3 l5 -6 M-17 4 l3 3 l5 -6" stroke={c.mossDark} strokeWidth={3.5} />
      <path d="M-3 -7 H16 M-3 5 H12 M-16 14 H6" stroke={c.inkSoft} strokeWidth={3} opacity={0.55} />
      <rect x={-10} y={-30} width={20} height={11} rx={4} fill={c.mustard} stroke={c.ink} strokeWidth={4} />
    </g>
  );
}

export function Pencil() {
  return (
    <g transform="translate(152 200) rotate(28)">
      <path d="M-5 -26 H5 V18 L0 29 L-5 18Z" fill={c.berry} stroke={c.ink} strokeWidth={4} />
      <path d="M-4 19 H4 L0 27Z" fill={c.skin} />
    </g>
  );
}

export function CheckCard({ children }: { children?: ReactNode }) {
  return (
    <g transform="translate(120 214) rotate(-2)">
      <rect x={-60} y={-31} width={120} height={70} rx={12} fill={c.ink} opacity={0.18} />
      <rect x={-60} y={-36} width={120} height={70} rx={12} fill={c.white} stroke={c.ink} strokeWidth={LINE} />
      <rect x={-53} y={-29} width={106} height={56} rx={7} stroke={c.mustard} strokeWidth={2.5} strokeDasharray="6 6" />
      <g transform="translate(-52 -32)">
        {children ?? (
          <>
            <path d="M42 22 C42 8 64 8 64 22 C64 31 53 30 53 39" stroke={c.ink} strokeWidth={14} />
            <circle cx={53} cy={52} r={7} fill={c.ink} />
            <path d="M42 22 C42 8 64 8 64 22 C64 31 53 30 53 39" stroke={c.berry} strokeWidth={6.5} />
            <circle cx={53} cy={52} r={3.6} fill={c.berry} />
          </>
        )}
      </g>
    </g>
  );
}

const STAR = "M0 -12 C2 -4 4 -2 12 0 C4 2 2 4 0 12 C-2 4 -4 2 -12 0 C-4 -2 -2 -4 0 -12Z";

export function Sparkles() {
  return (
    <g className="elf__sparkles" fill={c.mustard} stroke={c.ink} strokeWidth={3.5}>
      <path d={STAR} transform="translate(30 66) scale(1.15)" />
      <path d={STAR} transform="translate(206 196) scale(1)" />
      <path d={STAR} transform="translate(40 204) scale(.75)" />
    </g>
  );
}

export function SweatDrops() {
  return (
    <g fill={c.sky} stroke={c.ink} strokeWidth={3.5}>
      <path d="M198 74 C206 78 210 86 204 91 C198 95 191 89 198 74Z" />
      <path d="M182 52 C188 56 191 62 186 65 C181 68 176 63 182 52Z" />
    </g>
  );
}

/** A chocolate chip cookie, bite already taken. */
export function Cookie() {
  return (
    <g transform="translate(212 154)">
      <path
        d="M-8 -21 C6 -27 22 -17 23 -2 C24 13 12 23 -1 23 C-15 23 -24 12 -23 -1 C-19 1 -14 -1 -14 -6 C-8 -5 -5 -10 -8 -14 C-6 -16 -6 -19 -8 -21Z"
        fill={c.mustardDark} stroke={c.ink} strokeWidth={LINE}
      />
      <path d="M-14 6 C-10 16 4 19 14 10" stroke={c.boot} strokeWidth={4} opacity={0.45} />
      <path d="M2 -12 h.01 M12 -3 h.01 M1 3 h.01 M-9 9 h.01 M9 11 h.01" stroke={c.bootDark} strokeWidth={7} />
      <path d="M-22 -16 h.01 M-28 -7 h.01" stroke={c.mustardDark} strokeWidth={5} />
    </g>
  );
}
