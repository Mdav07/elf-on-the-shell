import { palette as c } from "../theme/palette";
import { tint } from "./look";
import type { Leg as LegSpec, Point } from "./poses";

/** Outline weight for the whole character. */
export const LINE = 5;

const TUNIC =
  "M98 164 C88 184 82 206 78 226 Q88 243 99 231 Q109 246 120 233 Q131 246 141 231 Q152 243 162 226 C158 206 152 184 142 164 Z";

export function Torso() {
  return (
    <g>
      <path d={TUNIC} fill={tint.outfit} stroke={c.ink} strokeWidth={LINE} />
      <path d="M146 180 C152 196 156 212 158 226 Q151 238 142 228 C146 212 147 196 146 180Z" fill={tint["outfit-dark"]} opacity={0.55} />
      <path d="M84 208 Q120 219 156 208" stroke={c.ink} strokeWidth={13} strokeLinecap="butt" />
      <path d="M85 208 Q120 219 155 208" stroke={c.boot} strokeWidth={6} strokeLinecap="butt" />
      <rect x={111} y={205} width={18} height={17} rx={5} fill={c.mustard} stroke={c.ink} strokeWidth={4} />
      {/* scarf */}
      <path d="M136 172 C144 182 146 192 143 203 L128 201 C130 190 128 182 122 174 Z" fill={c.berryDark} stroke={c.ink} strokeWidth={4} />
      <path d="M85 164 C98 176 142 176 155 164 C163 172 160 182 152 185 C134 192 106 192 88 185 C80 182 77 172 85 164Z" fill={c.berry} stroke={c.ink} strokeWidth={LINE} />
      <path d="M98 180 L95 186 M112 183 L110 189 M128 183 L129 189" stroke={c.berryDark} strokeWidth={3} />
    </g>
  );
}

export function ArmSleeve({ d }: { d: string }) {
  return (
    <g>
      <path d={d} stroke={c.ink} strokeWidth={24} />
      <path d={d} stroke={tint.outfit} strokeWidth={14.5} />
    </g>
  );
}

export function Mitten({ at: [x, y], thumb, over = false, open = false }: { at: Point; thumb: number; over?: boolean; open?: boolean | undefined }) {
  if (open) {
    return (
      <g transform={`translate(${x} ${y}) scale(${thumb === 0 ? 1 : -1} 1) rotate(-14)`}>
        <path
          d="M-11 6 C-16 -4 -16 -18 -10 -19 C-7 -19.5 -6 -17 -5 -13 C-5 -20 -3 -23 1 -23 C5 -23 6 -19 6 -12 C8 -4 9 -4 13 -8 C18 -12 22 -7 18 -1 C14 6 10 13 0 13 C-6 13 -9 10 -11 6Z"
          fill={c.mustard} stroke={c.ink} strokeWidth={LINE}
        />
      </g>
    );
  }
  return (
    <g transform={`translate(${x} ${y})`}>
      {over ? (
        <>
          <path d="M-14 2 C-14 -13 14 -13 14 2 C14 15 -14 15 -14 2Z" fill={c.mustard} stroke={c.ink} strokeWidth={LINE} />
          <path d="M-5 5 V10 M5 5 V10" stroke={c.mustardDark} strokeWidth={3} />
        </>
      ) : (
        <>
          <g transform={`rotate(${thumb})`}>
            <ellipse cx={11} cy={0} rx={7} ry={5.5} fill={c.mustard} stroke={c.ink} strokeWidth={LINE} />
          </g>
          <circle r={11.5} fill={c.mustard} stroke={c.ink} strokeWidth={LINE} />
          <g transform={`rotate(${thumb})`}>
            <ellipse cx={9.5} cy={0} rx={5} ry={3.2} fill={c.mustard} />
          </g>
          <path d="M-5 -5 Q-2 -8 2 -7" stroke={c.white} strokeWidth={2.5} opacity={0.7} />
        </>
      )}
    </g>
  );
}

export function Leg({ d, ankle: [x, y], turn, facing }: LegSpec) {
  return (
    <g>
      <path d={d} stroke={c.ink} strokeWidth={22} />
      <path d={d} stroke={c.paper} strokeWidth={12.5} strokeLinecap="butt" />
      <path d={d} stroke={c.berry} strokeWidth={12.5} strokeLinecap="butt" strokeDasharray="5 6" />
      <g transform={`translate(${x} ${y}) rotate(${turn}) scale(${facing === "left" ? 1 : -1} 1)`}>
        <path
          d="M-11 -6 H12 V12 C12 18 8 20 2 20 H-18 C-31 20 -35 8 -27 3 C-22 0 -18 5 -21 8 C-16 9 -11 4 -11 -6Z"
          fill={c.boot} stroke={c.ink} strokeWidth={LINE}
        />
        <path d="M-11 -6 H12" stroke={c.ink} strokeWidth={12} />
        <path d="M-11 -6 H12" stroke={c.mustard} strokeWidth={4} />
        <circle cx={-28} cy={2} r={4.5} fill={c.mustard} stroke={c.ink} strokeWidth={3} />
      </g>
    </g>
  );
}
