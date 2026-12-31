import type { ReactNode } from "react";
import { Elf, ELF_FLOOR_Y, ELF_LEDGE_Y, ELF_VIEWBOX, type ElfPose } from "../elf";
import { Bubble, palette as c } from "../theme";

export type Setting = "window" | "chores" | "mailbox" | "door";

/** Pictures are drawn in a 400 x 400 space. The CSS draws the floor from y = 320 across the whole page. */
const FEET = 352;
const GIFT_TOP = 246;
const ELF_WIDTH = 280;
const elfScale = ELF_WIDTH / ELF_VIEWBOX.width;

interface SceneProps { setting: Setting; pose: ElfPose; says: ReactNode; pinned?: number }

/** The picture page: the elf, what it says, and where it is. The elf is never animated here. */
export function Scene({ setting, pose, says, pinned = 0 }: SceneProps) {
  const hiding = pose === "hiding";
  const y = hiding ? GIFT_TOP - ELF_LEDGE_Y * elfScale : FEET - ELF_FLOOR_Y * elfScale;
  return (
    <div className="ob-picture" data-place={setting === "mailbox" ? "outside" : "room"}>
      <Bubble className="ob-says">{says}</Bubble>
      <svg className="ob-set" viewBox="0 0 400 400">
        <g aria-hidden="true" fill="none" stroke={c.ink} strokeWidth={5} strokeLinecap="round" strokeLinejoin="round">
          {setting === "door" && <Door pinned={pinned} />}
          {setting !== "mailbox" && <Rug />}
          {setting === "window" && <Window />}
          {setting === "chores" && <ChoreWall />}
          {setting === "mailbox" && <Mailbox />}
          {hiding && <BigGift />}
        </g>
        <Elf pose={pose} at={{ x: (400 - ELF_WIDTH) / 2 - (setting === "mailbox" ? 34 : 0), y, width: ELF_WIDTH }} />
      </svg>
    </div>
  );
}

function Rug() {
  return (
    <g>
      <ellipse cx={200} cy={352} rx={150} ry={24} fill={c.berry} />
      <ellipse cx={200} cy={352} rx={126} ry={15} stroke={c.paperDeep} strokeWidth={4} strokeDasharray="10 9" />
    </g>
  );
}

function Window() {
  return (
    <g transform="translate(-14 -62)">
      <rect x={18} y={64} width={112} height={138} rx={14} fill={c.plum} />
      <path d="M20 176 C46 158 70 184 128 166 V188 Q128 200 116 200 H32 Q20 200 20 188Z" fill={c.white} strokeWidth={4} />
      <path d="M44 92 h.01 M98 84 h.01 M52 134 h.01 M104 140 h.01 M88 112 h.01" stroke={c.white} strokeWidth={7} />
      <path d="M74 66 V200 M20 130 H128" />
      <rect x={8} y={198} width={132} height={14} rx={6} fill={c.boot} />
    </g>
  );
}

function BigGift() {
  return (
    <g>
      <rect x={82} y={GIFT_TOP} width={236} height={124} rx={10} fill={c.moss} />
      <path d="M200 249 V367" stroke={c.mustard} strokeWidth={26} strokeLinecap="butt" />
      <path d="M186 249 V367 M214 249 V367" strokeWidth={4} />
      <path d="M112 284 h.01 M150 330 h.01 M116 342 h.01 M252 288 h.01 M292 322 h.01 M250 346 h.01" stroke={c.mossLight} strokeWidth={13} />
    </g>
  );
}

function ChoreWall() {
  return (
    <g transform="translate(0 -52)">
      <g transform="rotate(-4 66 130)">
        <rect x={18} y={78} width={92} height={96} rx={9} fill={c.white} />
        <path d="M20 102 V88 Q20 80 28 80 H100 Q108 80 108 88 V102Z" fill={c.berry} />
        <path d="M36 122 h.01 M56 122 h.01 M76 122 h.01 M94 122 h.01 M36 140 h.01 M76 140 h.01 M94 140 h.01 M36 157 h.01 M56 157 h.01" stroke={c.boot} strokeWidth={8} />
        <circle cx={56} cy={140} r={9} stroke={c.berry} strokeWidth={4} />
      </g>
      <g transform="rotate(5 338 120)">
        <rect x={298} y={66} width={80} height={104} rx={6} fill={c.white} />
        <path d="M312 94 l5 5 l8 -10 M312 120 l5 5 l8 -10" stroke={c.mossDark} />
        <path d="M336 96 H362 M336 122 H358 M314 148 H354" strokeWidth={4} />
        <circle cx={338} cy={68} r={6} fill={c.berry} strokeWidth={4} />
      </g>
    </g>
  );
}

function Mailbox() {
  return (
    <g>
      <path d="M52 44 h.01 M340 30 h.01 M96 116 h.01 M362 116 h.01 M300 76 h.01 M20 168 h.01" stroke={c.white} strokeWidth={10} />
      <rect x={326} y={250} width={20} height={106} fill={c.boot} />
      <path d="M290 256 V210 Q290 182 318 182 H360 Q388 182 388 210 V256Z" fill={c.berry} />
      <path d="M290 256 V210 Q290 182 316 182 Q342 182 342 210 V256Z" fill={c.berryDark} />
      <path d="M298 226 l30 -10 l9 24 l-30 11Z" fill={c.white} strokeWidth={4} />
      <path d="M298 226 l20 9 l10 -19" strokeWidth={3.5} />
      <path d="M366 206 V162 H382 V176 H366" fill={c.mustard} strokeWidth={4} />
      <path d="M302 360 Q312 344 336 346 Q364 344 372 360Z" fill={c.white} strokeWidth={4} />
    </g>
  );
}

const PIN_TILT = [-7, 6, 5, -5, -3, 8];
const PIN_FILL = [c.blush, c.mustard, c.white];

/** Each chosen rule is pinned beside the door, up to six. */
function Door({ pinned }: { pinned: number }) {
  return (
    <g>
      <path d="M94 320 V68 Q94 0 200 0 Q306 0 306 68 V320Z" fill={c.boot} />
      <path d="M112 320 V74 Q112 18 200 18 Q288 18 288 74 V320Z" fill={c.moss} />
      <path d="M156 28 V318 M244 28 V318" stroke={c.mossDark} strokeWidth={4} />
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
