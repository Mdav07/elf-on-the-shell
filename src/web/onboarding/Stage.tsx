import { Elf, ELF_FLOOR_Y, ELF_LEDGE_Y, ELF_VIEWBOX, type ElfPose } from "../elf";
import { daylightAt, OUTSIDE, useMinutes } from "../scene/daylight.ts";
import { palette as c } from "../theme";

/** Drawn in a 400 x 400 space. The page's CSS draws the floor from y = 320 down, across the whole screen. */
const FEET = 352;
const GIFT_TOP = 246;
const ELF_WIDTH = 280;
const elfScale = ELF_WIDTH / ELF_VIEWBOX.width;

/** The elf in its room. It is never animated here: someone is looking. */
export function Stage({ pose, name, door = false, pinned = 0 }: { pose: ElfPose; name?: string; door?: boolean; pinned?: number }) {
  const outside = OUTSIDE[daylightAt(Math.floor(useMinutes() / 60))];
  const hiding = pose === "hiding";
  const y = hiding ? GIFT_TOP - ELF_LEDGE_Y * elfScale : FEET - ELF_FLOOR_Y * elfScale;
  return (
    <svg className="ob-stage" viewBox="0 0 400 400">
      <g aria-hidden="true" fill="none" stroke={c.ink} strokeWidth={5} strokeLinecap="round" strokeLinejoin="round">
        {door ? <Door pinned={pinned} sky={outside.sky} /> : <Window sky={outside.sky} snow={outside.snow} />}
        <ellipse cx={200} cy={352} rx={160} ry={25} fill={c.berry} />
        <ellipse cx={200} cy={352} rx={135} ry={16} stroke={c.paperDeep} strokeWidth={4} strokeDasharray="10 9" />
        {hiding && <Gift x={82} y={GIFT_TOP} width={236} height={124} />}
      </g>
      <Elf pose={pose} at={{ x: (400 - ELF_WIDTH) / 2, y, width: ELF_WIDTH }} />
      {name && <Nameplate name={name} />}
    </svg>
  );
}

/** Hidden from screen readers: the page says the name in words. */
function Nameplate({ name }: { name: string }) {
  const width = Math.max(90, [...name].length * 17 + 44);
  return (
    <g aria-hidden="true">
      <rect x={200 - width / 2} y={354} width={width} height={42} rx={11} fill={c.mustard} stroke={c.ink} strokeWidth={5} />
      <text x={200} y={385} textAnchor="middle" fill={c.ink} fontFamily="var(--font-display)" fontSize={30} fontWeight={600}>{name}</text>
    </g>
  );
}

export function Gift({ x, y, width, height }: { x: number; y: number; width: number; height: number }) {
  const middle = x + width / 2;
  return (
    <g>
      <rect x={x} y={y} width={width} height={height} rx={10} fill={c.sky} />
      <path d={`M${middle} ${y + 3} V${y + height - 3}`} stroke={c.berry} strokeWidth={26} strokeLinecap="butt" />
      <path d={`M${middle - 14} ${y + 3} V${y + height - 3} M${middle + 14} ${y + 3} V${y + height - 3}`} strokeWidth={4} />
    </g>
  );
}

function Window({ sky, snow }: { sky: string; snow: string }) {
  return (
    <g transform="translate(-14 -62)">
      <rect x={18} y={64} width={112} height={138} rx={14} fill={sky} />
      <path d="M20 176 C46 158 70 184 128 166 V188 Q128 200 116 200 H32 Q20 200 20 188Z" fill={snow} strokeWidth={4} />
      <path d="M44 92 h.01 M98 84 h.01 M52 134 h.01 M104 140 h.01 M88 112 h.01" stroke={c.white} strokeWidth={7} />
      <path d="M74 66 V200 M20 130 H128" />
      <rect x={8} y={198} width={132} height={14} rx={6} fill={c.boot} />
    </g>
  );
}

const PIN_TILT = [-7, 6, 5, -5, -3, 8];
const PIN_FILL = [c.blush, c.mustard, c.white];

/** Each chosen rule is pinned beside the door, up to six. */
function Door({ pinned, sky }: { pinned: number; sky: string }) {
  return (
    <g>
      <path d="M94 320 V68 Q94 0 200 0 Q306 0 306 68 V320Z" fill={c.boot} />
      <path d="M112 320 V74 Q112 18 200 18 Q288 18 288 74 V320Z" fill={sky} />
      <path d="M156 28 V318 M244 28 V318" strokeWidth={3} opacity={0.35} />
      <circle cx={272} cy={212} r={8} fill={c.mustard} />
      {PIN_TILT.slice(0, pinned).map((tilt, i) => (
        <g key={i} transform={`translate(${i % 2 === 0 ? 40 : 360} ${60 + Math.floor(i / 2) * 70}) rotate(${tilt})`}>
          <path d="M-30 -18 L-20 -26 H20 L30 -18 V24 H-30Z" fill={PIN_FILL[i % 3]} strokeWidth={4} />
          <path d="M-16 0 H16 M-16 12 H8" strokeWidth={3.5} />
          <circle cx={0} cy={-15} r={4} fill={c.berry} strokeWidth={3} />
        </g>
      ))}
    </g>
  );
}
