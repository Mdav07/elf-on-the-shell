import { createContext, useContext, type KeyboardEvent, type ReactNode } from "react";
import type { HidingSpot, PrankId } from "../../shared/types.ts";
import { Elf, ELF_FLOOR_Y, ELF_LEDGE_Y } from "../elf/index.ts";
import { palette as c } from "../theme/index.ts";
import type { FloorSpot, Spot } from "./places.ts";
import type { Daylight } from "./daylight.ts";
import { POKES, type FridgeNews, type Poke } from "./pokes.ts";

export const ROOM = { width: 1200, height: 720 } as const;
const FLOOR = 566;
const LINE = 5;
export const line = { stroke: c.ink, strokeWidth: LINE };
export const thin = { stroke: c.ink, strokeWidth: 3.5 };
const PINE = "#54865a";
const PINE_DARK = "#416d4b";

export interface Pokes { open: ReadonlySet<Poke>; poke: (poke: Poke) => void }
export const PokesContext = createContext<Pokes>({ open: new Set(), poke: () => {} });
export const useOpen = (poke: Poke) => useContext(PokesContext).open.has(poke);

/** Something in the room that reacts to a click. Never wrap the elf in one: it is a button itself. */
export function Pokable({ id, children }: { id: Poke; children: ReactNode }) {
  const { open, poke } = useContext(PokesContext);
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key !== "Enter" && e.key !== " ") return;
    e.preventDefault();
    poke(id);
  };
  return (
    <g className="room__poke" role="button" tabIndex={0} aria-label={POKES[id].name} aria-pressed={open.has(id)} onClick={() => poke(id)} onKeyDown={onKeyDown}>
      {children}
    </g>
  );
}

/** A hiding elf whose mittens rest on the point (x, y). */
export function Peek({ x, y, width, upsideDown = false, sheepish }: { x: number; y: number; width: number; upsideDown?: boolean; sheepish: boolean }) {
  const s = width / 240;
  return (
    <g transform={upsideDown ? `rotate(180 ${x} ${y})` : undefined}>
      <Elf pose="hiding" label="" sheepish={sheepish} at={{ x: x - 120 * s, y: y - ELF_LEDGE_Y * s, width }} />
    </g>
  );
}

/** Where the elf's feet are, across the room's width. */
export const FLOOR_X: Record<FloorSpot, number> = { left: 290, middle: 425, right: 790 };

export function FloorElf({ spot, pose, sheepish }: { spot: FloorSpot; pose: Parameters<typeof Elf>[0]["pose"]; sheepish: boolean }) {
  const width = 200;
  const s = width / 240;
  return <Elf pose={pose} label="" sheepish={sheepish} flip={spot === "left"} at={{ x: FLOOR_X[spot] - 120 * s, y: 676 - ELF_FLOOR_Y * s, width }} />;
}

export interface RoomProps {
  light: Daylight;
  /** What the clock says, in minutes since midnight. */
  minutes: number;
  prank: PrankId | null;
  /** What the elf left in the fridge last night. */
  news: FridgeNews | null;
  /** How many plans it changed last night. */
  plans: number;
  hiding: Spot | null;
  /** The elf has just been found. */
  sheepish: boolean;
  /** Wraps the hidden elf so it can be clicked. */
  wrapElf: (elf: ReactNode) => ReactNode;
}

export type SideRoomProps = Pick<RoomProps, "hiding" | "sheepish" | "wrapElf">;

export function Room({ light, minutes, prank, news, plans, hiding, sheepish, wrapElf }: RoomProps) {
  const at = (spot: HidingSpot, elf: ReactNode) => (hiding === spot ? wrapElf(elf) : null);
  return (
    <>
      <Walls />
      <Window light={light}>{at("window", <Peek sheepish={sheepish} x={360} y={291} width={140} />)}</Window>
      <Bookshelf plans={plans}>{at("bookshelf", <Peek sheepish={sheepish} x={132} y={352} width={122} />)}</Bookshelf>
      <Fireplace minutes={minutes} lit={hiding !== "fireplace"}>{at("fireplace", <Peek sheepish={sheepish} x={610} y={402} width={130} upsideDown />)}</Fireplace>
      <g className="room__lights"><StringLights tangled={prank === "tangled-lights"} /></g>
      <Stockings upsideDown={prank === "upside-down-stocking"}>{at("stocking", <Peek sheepish={sheepish} x={497} y={336} width={92} />)}</Stockings>
      <SideTable
        hat={prank === "hat-on-lamp"}
        elf={at("lamp", <Elf label="" sheepish={sheepish} at={{ x: 311, y: 330, width: 98 }} />)}
      />
      <Tree>{at("christmas-tree", <Peek sheepish={sheepish} x={888} y={352} width={118} />)}</Tree>
      <Fridge snowman={prank === "snowman-in-fridge"} news={news} />
      <CookieJar robbed={prank === "stolen-cookie"}>{at("cookie-jar", <Peek sheepish={sheepish} x={1112} y={268} width={98} />)}</CookieJar>
      <Rug />
      <Gifts>{at("gift-pile", <Peek sheepish={sheepish} x={985} y={553} width={138} />)}</Gifts>
      {prank === "stolen-cookie" && <CrumbTrail />}
    </>
  );
}

function Walls() {
  return (
    <g>
      <defs>
        <pattern id="room-paper" width={64} height={64} patternUnits="userSpaceOnUse">
          <rect width={64} height={64} fill="#f7d9ae" />
          <path d="M16 10 V26 M9 14 L23 22 M23 14 L9 22" stroke="#efc48d" strokeWidth={3} strokeLinecap="round" />
          <circle cx={48} cy={50} r={3.5} fill="#efc48d" />
        </pattern>
      </defs>
      <rect x={-20} y={-20} width={1240} height={600} fill="url(#room-paper)" />
      <rect x={-20} y={468} width={1240} height={100} fill="#e9a988" />
      <path d="M-20 468 H1220" {...line} />
      <path d="M40 486 V552 M140 486 V552 M240 486 V552 M340 486 V552 M440 486 V552 M780 486 V552 M880 486 V552 M980 486 V552 M1080 486 V552" stroke="#d38c6d" strokeWidth={4} />
      <rect x={-20} y={FLOOR} width={1240} height={180} fill="#c98d5e" />
      <path d={`M-20 ${FLOOR} H1220`} {...line} />
      <path d="M-20 612 H1220 M-20 664 H1220 M210 568 V612 M700 568 V612 M1130 568 V612 M90 612 V664 M430 612 V664 M930 612 V664 M260 664 V720 M820 664 V720" stroke="#ac7248" strokeWidth={3.5} />
    </g>
  );
}

/** Sky, sun and snow outside. */
const OUTSIDE: Record<Daylight, { sky: string; sun: { y: number; r: number; fill: string } | null; snow: string }> = {
  dawn: { sky: "#f9c9b4", sun: { y: 206, r: 26, fill: "#ffd978" }, snow: "#fff3ea" },
  day: { sky: "#bfe3e6", sun: { y: 138, r: 22, fill: c.mustard }, snow: c.white },
  sunset: { sky: "#ee9a78", sun: { y: 210, r: 28, fill: "#f7c04f" }, snow: "#fbe0d8" },
  night: { sky: "#3d4a78", sun: null, snow: c.white },
};

function Window({ light, children }: { light: Daylight; children: ReactNode }) {
  const night = light === "night";
  const { sky, sun, snow } = OUTSIDE[light];
  const open = useOpen("window");
  return (
    <g>
      <defs><clipPath id="room-pane"><rect x={272} y={92} width={176} height={199} rx={10} /></clipPath></defs>
      <Pokable id="window"><g clipPath="url(#room-pane)">
        <rect x={272} y={92} width={176} height={200} fill={sky} />
        {!sun
          ? <path d="M418 122 a24 24 0 1 0 12 40 a20 20 0 0 1 -12 -40Z" fill={c.paper} />
          : <circle cx={414} cy={sun.y} r={sun.r} fill={sun.fill} />}
        <path d="M262 262 Q312 214 362 250 Q412 220 462 254 V300 H262Z" fill={snow} />
        <path d="M296 240 l14 -34 l14 34Z M324 236 l10 -25 l10 25Z" fill={night ? "#2e5150" : PINE} />
        <g className="room__snow" fill={c.white}>
          {[[290, 104], [330, 134], [372, 110], [402, 168], [438, 126], [312, 176], [356, 192], [430, 204]].map(([x, y]) => (
            <circle key={x} cx={x} cy={y} r={4} />
          ))}
        </g>
      </g></Pokable>
      {children}
      {open && (
        <g className="room__pop" transform="translate(-106 -4)" pointerEvents="none">
          <path d="M404 150 C398 134 414 128 420 136 C430 126 446 136 440 148 C452 154 446 170 434 168 C430 180 414 180 410 170 C396 172 392 156 404 150Z" fill={c.white} {...line} />
          <path d="M414 176 L410 200 M430 176 L434 192" stroke={c.white} strokeWidth={6} />
        </g>
      )}
      <path d="M360 92 V188 M272 188 H448" stroke={c.ink} strokeWidth={13} />
      <path d="M360 92 V188 M272 188 H448" stroke={c.paper} strokeWidth={5} />
      <rect x={270} y={90} width={180} height={203} rx={12} stroke={c.ink} strokeWidth={15} />
      <rect x={270} y={90} width={180} height={203} rx={12} stroke={c.paper} strokeWidth={6} />
      <rect x={250} y={291} width={220} height={17} rx={8} fill={c.paper} {...line} />
      {/* curtains */}
      <path d="M240 74 H318 C314 128 290 158 256 176 C244 180 236 172 238 158Z" fill={c.berry} {...line} />
      <path d="M480 74 H402 C406 128 430 158 464 176 C476 180 484 172 482 158Z" fill={c.berry} {...line} />
      <path d="M262 80 C262 112 256 138 248 160 M288 80 C286 108 276 134 264 154 M458 80 C458 112 464 138 472 160 M432 80 C434 108 444 134 456 154" stroke={c.berryDark} strokeWidth={4} />
      <rect x={226} y={62} width={268} height={14} rx={7} fill={c.mustard} {...line} />
    </g>
  );
}

const BULBS = [c.berry, c.mustard, c.mossLight, c.sky];

function Bulb({ x, y, i }: { x: number; y: number; i: number }) {
  return (
    <g className="room__bulb" style={{ animationDelay: `${(i % 4) * -0.7}s` }}>
      <ellipse cx={x} cy={y + 10} rx={6.5} ry={9} fill={BULBS[i % BULBS.length]} {...thin} />
    </g>
  );
}

/** A line that wanders past each point, plus the spots where bulbs can sit exactly on it. */
function wander(points: readonly (readonly [number, number])[]) {
  const mids = points.slice(1).map(([x, y], i) => [(x + points[i]![0]) / 2, (y + points[i]![1]) / 2] as const);
  const curves = mids.slice(1).map(([x, y], i) => `Q${points[i + 1]![0]} ${points[i + 1]![1]} ${x} ${y}`);
  return { d: `M${mids[0]![0]} ${mids[0]![1]} ${curves.join(" ")}`, mids };
}

const TANGLE = wander([
  [-60, 10], [60, 44], [180, 50], [300, 48], [420, 44], [520, 20], [590, 34], [690, 96], [640, 142], [560, 96],
  [600, 40], [700, 52], [676, 128], [590, 132], [546, 70], [626, 60], [716, 84], [640, 112], [600, 70], [690, 28],
  [790, 24], [900, 46], [1020, 50], [1140, 44], [1280, 10],
]);

export function StringLights({ tangled }: { tangled: boolean }) {
  const swag = "M-10 20 Q190 72 400 24 Q600 74 800 24 Q1010 72 1210 20";
  const bulbs = tangled
    ? TANGLE.mids.slice(1, -1)
    : [[60, 34], [140, 44], [230, 45], [320, 38], [470, 38], [555, 47], [640, 48], [725, 39], [880, 38], [970, 45], [1060, 45], [1145, 34]] as const;
  return (
    <g>
      <path d={tangled ? TANGLE.d : swag} {...line} />
      {bulbs.map(([x, y], i) => <Bulb key={i} x={x} y={y} i={i} />)}
    </g>
  );
}

function Books({ x, y, spec }: { x: number; y: number; spec: readonly [w: number, h: number, color: string][] }) {
  let left = x;
  return (
    <g>
      {spec.map(([w, h, color], i) => {
        const bx = left;
        left += w;
        return (
          <g key={i}>
            <rect x={bx} y={y - h} width={w} height={h} rx={4} fill={color} {...thin} />
            <path d={`M${bx + 6} ${y - h + 14} H${bx + w - 6}`} stroke={c.paper} strokeWidth={3.5} opacity={0.8} />
          </g>
        );
      })}
    </g>
  );
}

function Bookshelf({ plans, children }: { plans: number; children: ReactNode }) {
  const shaken = useOpen("globe");
  return (
    <g>
      <path d="M28 226 Q132 194 236 226 V584 H28Z" fill={c.boot} {...line} />
      <rect x={44} y={244} width={176} height={152} rx={6} fill={c.bootDark} {...thin} />
      <rect x={44} y={412} width={176} height={70} rx={6} fill={c.bootDark} {...thin} />
      <rect x={44} y={498} width={176} height={68} rx={6} fill={c.bootDark} {...thin} />
      {children}
      <Books x={50} y={396} spec={[[24, 62, c.berry], [20, 54, c.sky]]} />
      <Books x={94} y={396} spec={[[24, 44, c.mustard], [26, 42, c.moss], [26, 44, c.blush]]} />
      <Books x={170} y={396} spec={[[22, 56, c.plum], [22, 64, c.mossLight]]} />
      <Books x={50} y={482} spec={[[22, 52, c.moss], [18, 44, c.paper], [26, 56, c.berryDark]]} />
      {/* snow globe */}
      <Pokable id="globe">
        {/* Easier to hit with a thumb */}
        <rect x={136} y={414} width={64} height={72} fill="transparent" />
        <g className={shaken ? "room__big" : undefined}><g className={shaken ? "room__shake" : undefined}>
          <circle cx={168} cy={445} r={21} fill="#b9dfe2" {...thin} />
          <path d="M160 458 L168 434 L176 458Z" fill={PINE} />
          <circle cx={157} cy={440} r={2.5} fill={c.white} /><circle cx={180} cy={444} r={2.5} fill={c.white} />
          {shaken && <path className="room__swirl" d="M160 432 h.01 M174 431 h.01 M167 437 h.01 M154 448 h.01 M182 451 h.01 M163 446 h.01 M175 440 h.01 M158 455 h.01" stroke={c.white} strokeWidth={5.5} />}
          <rect x={150} y={462} width={36} height={18} rx={5} fill={c.mustard} {...thin} />
        </g></g>
      </Pokable>
      <Books x={122} y={566} spec={[[22, 50, c.mustard], [26, 56, c.sky], [20, 46, c.berry], [22, 52, c.plum]]} />
      <Planner plans={plans} />
    </g>
  );
}

/** A desk calendar. Open, it has one tick for each plan the elf changed last night. */
function Planner({ plans }: { plans: number }) {
  const open = useOpen("planner");
  return (
    <Pokable id="planner">
      {/* Easier to hit with a thumb */}
      <rect x={46} y={500} width={72} height={68} fill="transparent" />
      <g className={open ? "room__pop" : undefined}>
        {open ? (
          <>
            <rect x={36} y={452} width={128} height={114} rx={10} fill={c.paper} {...thin} />
            <path d="M36 480 V462 Q36 452 46 452 H154 Q164 452 164 462 V480Z" fill={c.berry} {...thin} />
            <path d="M66 444 V460 M134 444 V460" {...thin} />
            {Array.from({ length: 6 }, (_, i) => {
              const x = 48 + (i % 3) * 37, y = 490 + Math.floor(i / 3) * 36;
              return (
                <g key={i}>
                  <rect x={x} y={y} width={30} height={28} rx={5} fill={i < plans ? c.mossLight : c.paperDeep} stroke={c.ink} strokeWidth={3} />
                  {i < plans && <path d={`M${x + 8} ${y + 14} l5 6 l9 -11`} stroke={c.ink} strokeWidth={4} />}
                </g>
              );
            })}
          </>
        ) : (
          <>
            <rect x={56} y={518} width={52} height={48} rx={6} fill={c.paper} {...thin} />
            <path d="M56 533 V524 Q56 518 62 518 H102 Q108 518 108 524 V533Z" fill={c.berry} {...thin} />
            <path d="M68 545 h.01 M82 545 h.01 M96 545 h.01 M68 556 h.01 M82 556 h.01" stroke={c.ink} strokeWidth={5.5} />
          </>
        )}
      </g>
    </Pokable>
  );
}

function Fireplace({ minutes, lit: ready, children }: { minutes: number; lit: boolean; children: ReactNode }) {
  const out = useOpen("fire");
  const cuckoo = useOpen("clock");
  const lit = ready && !out;
  return (
    <g>
      {/* chimney breast */}
      <rect x={486} y={-20} width={248} height={300} fill="#f0bd97" {...line} />
      <rect x={462} y={310} width={296} height={274} fill="#d77f68" {...line} />
      <path d="M464 350 H756 M464 396 H756 M464 442 H756 M464 488 H756 M464 534 H756 M500 312 V350 M590 312 V350 M680 312 V350 M480 350 V396 M740 350 V396 M500 396 V442 M722 396 V442 M480 442 V488 M740 442 V488 M500 488 V534 M722 488 V534" stroke="#b9604f" strokeWidth={4} />
      <Pokable id="fire">
      <path d="M518 584 V452 Q518 402 568 402 H652 Q702 402 702 452 V584Z" fill="#54343a" {...line} />
      {ready && out && <path className="room__pop" d="M596 526 C576 512 616 496 598 476 C586 462 610 450 604 436 M626 524 C644 508 612 496 630 480" stroke="#a58a86" strokeWidth={9} />}
      {lit && (
        <g className="room__fire">
          <path d="M560 556 C540 512 572 502 574 462 C600 478 604 496 604 512 C612 498 612 486 620 474 C640 500 672 516 656 556Z" fill="#ee7f3f" {...line} />
          <path d="M584 556 C574 532 594 524 600 504 C616 522 640 530 630 556Z" fill={c.mustard} />
        </g>
      )}
      <path d="M556 564 L660 548 M560 546 L664 564" stroke={c.ink} strokeWidth={22} />
      <path d="M556 564 L660 548 M560 546 L664 564" stroke={c.boot} strokeWidth={12} />
      </Pokable>
      {children}
      <rect x={442} y={280} width={336} height={32} rx={10} fill={c.paper} {...line} />
      {/* wreath */}
      <circle cx={610} cy={178} r={44} stroke={c.ink} strokeWidth={34} />
      <circle cx={610} cy={178} r={44} stroke={PINE} strokeWidth={24} />
      <circle cx={610} cy={178} r={44} stroke={PINE_DARK} strokeWidth={8} strokeDasharray="5 13" />
      {[[572, 154], [648, 154], [566, 194], [654, 194]].map(([x, y]) => <circle key={`${x}${y}`} cx={x} cy={y} r={6} fill={c.berry} {...thin} />)}
      <path d="M610 222 C586 204 576 214 580 230 C584 242 598 236 610 224 C622 236 636 242 640 230 C644 214 634 204 610 222Z M606 226 L594 252 M614 226 L626 252" fill={c.berry} {...line} />
      {/* mantel things */}
      <rect x={690} y={238} width={18} height={42} rx={5} fill={c.white} {...thin} />
      <path d="M699 236 C690 226 698 220 699 212 C704 220 708 228 699 236Z" fill={c.mustard} {...thin} />
      <rect x={722} y={250} width={18} height={30} rx={5} fill={c.white} {...thin} />
      <path d="M731 248 C722 238 730 232 731 224 C736 232 740 240 731 248Z" fill={c.mustard} {...thin} />
      <Pokable id="clock">
        {/* Easier to hit with a thumb */}
        <rect x={474} y={221} width={64} height={64} fill="transparent" />
        {cuckoo && (
          <g className="room__pop">
            <path d="M506 228 V206" {...line} />
            <path d="M486 196 C486 178 508 174 518 186 L534 190 L520 198 C516 212 490 214 486 196Z" fill={c.sky} {...line} />
            <path d="M534 190 L520 198 L519 187Z" fill={c.mustard} {...thin} />
            <path d="M508 189 h.01" stroke={c.ink} strokeWidth={6} />
          </g>
        )}
        <rect x={478} y={226} width={56} height={54} rx={16} fill={c.mustard} {...line} />
        <circle cx={506} cy={253} r={16} fill={c.white} {...thin} />
        <path d="M506 253 V246" transform={`rotate(${minutes / 2} 506 253)`} {...thin} />
        <path d="M506 253 V242" transform={`rotate(${minutes * 6} 506 253)`} {...thin} />
      </Pokable>
    </g>
  );
}

function Stocking({ x, color, upsideDown = false }: { x: number; color: string; upsideDown?: boolean }) {
  return (
    <g transform={`translate(${x} 336)${upsideDown ? " rotate(180 0 46)" : ""}`}>
      <path d="M-23 8 H23 V60 C40 62 44 88 24 92 H-6 C-20 92 -24 80 -23 66Z" fill={color} {...line} />
      <path d="M14 90 C10 76 20 64 32 64 C44 72 40 92 24 92Z" fill={c.paper} {...thin} />
      <rect x={-31} y={-2} width={62} height={22} rx={9} fill={c.white} {...line} />
      <path d="M-14 36 h.01 M8 44 h.01 M-10 62 h.01" stroke={c.paper} strokeWidth={8} />
    </g>
  );
}

function Stockings({ upsideDown, children }: { upsideDown: boolean; children: ReactNode }) {
  const cane = useOpen("stockingRed");
  const coal = useOpen("stockingGreen");
  return (
    <g>
      <path d="M497 312 V336 M724 312 V336" {...line} />
      {children}
      <Pokable id="stockingRed">
        {cane && children === null && (
          <g className="room__pop">
            <path d="M488 352 V322 C488 304 512 304 512 320" stroke={c.ink} strokeWidth={15} />
            <path d="M488 352 V322 C488 304 512 304 512 320" stroke={c.white} strokeWidth={8} />
            <path d="M488 352 V322 C488 304 512 304 512 320" stroke={c.berry} strokeWidth={8} strokeDasharray="5 11" />
          </g>
        )}
        <Stocking x={497} color={c.berry} />
      </Pokable>
      <Pokable id="stockingGreen">
        {coal && !upsideDown && <path className="room__pop" d="M702 344 C698 326 710 314 722 320 C730 310 748 318 746 344Z" fill={c.plum} {...line} />}
        <Stocking x={724} color={c.moss} upsideDown={upsideDown} />
      </Pokable>
      {upsideDown && (
        <g>
          <path d="M716 580 L736 552 C742 542 756 550 750 560 M762 584 L744 572" stroke={c.ink} strokeWidth={13} />
          <path d="M716 580 L736 552 C742 542 756 550 750 560 M762 584 L744 572" stroke={c.white} strokeWidth={6} />
          <path d="M716 580 L736 552 C742 542 756 550 750 560 M762 584 L744 572" stroke={c.berry} strokeWidth={6} strokeDasharray="4 9" />
        </g>
      )}
    </g>
  );
}

function SideTable({ hat, elf }: { hat: boolean; elf: ReactNode }) {
  const glow = useOpen("lamp");
  return (
    <g>
      <path d="M306 460 L294 584 M414 460 L426 584" {...line} strokeWidth={18} />
      <path d="M306 460 L294 584 M414 460 L426 584" stroke={c.bootDark} strokeWidth={8} />
      <rect x={278} y={446} width={164} height={24} rx={11} fill={c.boot} {...line} />
      {elf ?? (
        <>
          <path d="M360 440 V396" {...line} strokeWidth={14} />
          <path d="M334 446 C334 412 386 412 386 446Z" fill={c.sky} {...line} />
        </>
      )}
      {/* The shade sits lower when it is resting on somebody's hat. */}
      <Pokable id="lamp"><g transform={elf ? "translate(0 -8)" : undefined}>
        {glow && <path className="room__pop" d="M306 402 L262 446 H458 L414 402Z" fill="#ffd978" opacity={0.5} />}
        <path d="M332 334 H388 L410 398 Q360 408 310 398Z" fill={glow ? "#ffe08a" : c.mustard} {...line} />
        <path d="M324 380 Q360 387 397 380" stroke={c.white} strokeWidth={5} opacity={0.7} />
        {hat && (
          <g transform="rotate(-8 360 334)">
            <path d="M334 326 C336 300 352 284 370 286 C388 288 398 302 400 314 C392 312 386 314 384 326Z" fill={c.moss} {...line} />
            <rect x={328} y={320} width={62} height={15} rx={7.5} fill={c.berry} {...line} />
            <circle cx={402} cy={317} r={8} fill={c.paper} {...thin} />
          </g>
        )}
      </g></Pokable>
    </g>
  );
}

function Tree({ children }: { children: ReactNode }) {
  const lit = useOpen("tree");
  const baubles: [number, number][] = [[850, 236], [918, 252], [838, 356], [946, 368], [880, 420], [800, 470], [970, 478], [900, 512]];
  return (
    <g>
      <Pokable id="tree">
      <rect x={866} y={520} width={44} height={64} fill={c.bootDark} {...line} />
      <path d="M888 380 C850 440 804 482 762 512 Q776 536 804 524 Q820 548 848 530 Q868 554 888 534 Q908 554 928 530 Q956 548 972 524 Q1000 536 1014 512 C972 482 926 440 888 380Z" fill={PINE} {...line} />
      <path d="M888 262 C860 322 826 364 786 396 Q800 420 826 408 Q842 430 866 412 Q878 428 888 416 Q898 428 910 412 Q934 430 950 408 Q976 420 990 396 C950 364 916 322 888 262Z" fill={PINE} {...line} />
      <path d="M888 122 C866 190 842 238 806 276 Q820 298 844 286 Q858 306 888 290 Q918 306 932 286 Q956 298 970 276 C934 238 910 190 888 122Z" fill={PINE} {...line} />
      <path d="M822 268 Q880 270 926 214 M804 390 Q900 392 958 328 M786 506 Q900 502 984 438" stroke={c.ink} strokeWidth={12} />
      <path d="M822 268 Q880 270 926 214 M804 390 Q900 392 958 328 M786 506 Q900 502 984 438" stroke={c.mustard} strokeWidth={5} strokeDasharray="1 11" />
      {baubles.map(([x, y], i) => (
        <g key={i}>
          {/* Lit bulbs take turns, a third of them at a time. */}
          {lit && <g className="room__glow" style={{ animationDelay: `${(i % 3) * -0.6}s` }}>
            <circle cx={x} cy={y} r={30} fill="#ffe08a" opacity={0.4} /><circle cx={x} cy={y} r={20} fill="#fff1b0" opacity={0.75} />
          </g>}
          <circle cx={x} cy={y} r={lit ? 13 : 11} fill={BULBS[i % BULBS.length]} {...thin} />
          <circle cx={x - 3} cy={y - 4} r={2.5} fill={c.white} />
        </g>
      ))}
      {lit && <g className="room__flare">
        <circle cx={888} cy={118} r={64} fill="#ffe08a" opacity={0.45} /><circle cx={888} cy={118} r={44} fill="#fff1b0" opacity={0.8} />
        <path d="M888 40 V64 M943 63 L926 80 M833 63 L850 80 M966 118 H942 M810 118 H834" stroke={c.mustard} strokeWidth={7} />
      </g>}
      <path d="M888 88 L897 110 L921 111 L902 126 L909 149 L888 136 L867 149 L874 126 L855 111 L879 110Z" fill={c.mustard} {...line} />
      </Pokable>
      {children && (
        <>
          {children}
          <path d="M822 358 Q834 340 850 350 Q864 336 878 348 Q890 338 902 348 Q918 336 930 350 Q946 342 956 360 Q948 384 926 376 Q908 392 888 378 Q868 392 850 376 Q828 382 822 358Z" fill={PINE} {...line} />
        </>
      )}
    </g>
  );
}

function Fridge({ snowman, news }: { snowman: boolean; news: FridgeNews | null }) {
  const poked = useOpen("fridge");
  const open = snowman !== poked;
  return (
    <Pokable id="fridge">
      <rect x={1046} y={352} width={134} height={232} rx={18} fill={c.sky} {...line} />
      {open ? (
        <g>
          <rect x={1060} y={368} width={106} height={200} rx={10} fill="#e9f7f6" {...line} />
          {snowman ? <><path d="M1062 420 H1088 M1140 420 H1164" {...thin} />
          <circle cx={1113} cy={520} r={38} fill={c.white} {...line} />
          <circle cx={1113} cy={460} r={28} fill={c.white} {...line} />
          <path d="M1103 454 h.01 M1123 454 h.01" stroke={c.ink} strokeWidth={8} />
          <path d="M1112 461 L1134 467 L1112 469Z" fill="#ee7f3f" {...thin} />
          <path d="M1101 473 Q1110 481 1120 475" {...thin} />
          <path d="M1090 484 Q1113 496 1137 484" stroke={c.ink} strokeWidth={15} />
          <path d="M1090 484 Q1113 496 1137 484" stroke={c.berry} strokeWidth={7} />
          <path d="M1113 512 h.01 M1113 530 h.01" stroke={c.ink} strokeWidth={8} /></> : <><Groceries />{news && <LeftInFridge {...news} />}</>}
          {/* the door, swung open */}
          <path d="M1180 366 L1214 350 V606 L1180 572Z" fill={c.sky} {...line} />
        </g>
      ) : (
        <g>
          <path d="M1048 424 H1178" {...line} />
          <path d="M1064 384 V406 M1064 444 V494" {...line} strokeWidth={9} />
          <path d="M1120 452 l10 0 l5 -10 l5 10 l10 0 l-8 8 l3 11 l-10 -6 l-10 6 l3 -11Z" fill={c.mustard} {...thin} />
          <rect x={1100} y={482} width={46} height={36} rx={4} fill={c.white} transform="rotate(-5 1123 500)" {...thin} />
          <path d="M1112 496 l10 12 l12 -16" stroke={c.berry} strokeWidth={4} />
        </g>
      )}
    </Pokable>
  );
}

function Groceries() {
  return (
    <g>
      <path d="M1062 434 H1164 M1062 500 H1164" {...thin} />
      {/* milk */}
      <path d="M1072 432 V402 L1080 388 H1092 L1100 402 V432Z" fill={c.white} {...thin} />
      <path d="M1074 412 H1098" stroke={c.sky} strokeWidth={8} />
      {/* cheese, with a small bite */}
      <path d="M1112 432 V416 L1152 400 C1148 410 1154 416 1158 414 V432Z" fill={c.mustard} {...thin} />
      <path d="M1126 422 h.01 M1144 420 h.01" stroke={c.mustardDark} strokeWidth={7} />
      {/* pie */}
      <path d="M1072 480 H1154 L1144 498 H1082Z" fill={c.sky} {...thin} />
      <path d="M1070 480 C1076 454 1150 454 1156 480Z" fill={c.mustardDark} {...thin} />
      <path d="M1100 466 L1106 474 M1114 463 V473 M1128 466 L1122 474" {...thin} />
      {/* sprouts, untouched */}
      <circle cx={1084} cy={552} r={12} fill={c.moss} {...thin} /><circle cx={1108} cy={552} r={12} fill={c.mossLight} {...thin} />
      <circle cx={1096} cy={534} r={12} fill={c.moss} {...thin} />
      <rect x={1132} y={522} width={24} height={42} rx={5} fill={c.berry} {...thin} />
      <path d="M1138 542 H1150" stroke={c.white} strokeWidth={5} />
    </g>
  );
}

/** The elf's own pencil notes on the pie, or a posted letter. Two sheets stand for any number above one. */
function LeftInFridge({ kind, many }: FridgeNews) {
  const sheet = kind === "note" ? (
    <>
      <path d="M-24 -26 H24 V14 L12 28 H-24Z" fill={c.mustard} {...line} />
      <path d="M24 14 H12 V28" fill={c.paper} {...thin} />
      <path d="M-13 -12 H13 M-13 0 H13 M-13 12 H2" {...thin} />
    </>
  ) : (
    <>
      <rect x={-29} y={-20} width={58} height={40} rx={5} fill={c.white} {...line} />
      <path d="M-27 -16 L0 6 L27 -16" {...thin} />
      <circle cy={5} r={7} fill={c.berry} {...thin} />
    </>
  );
  return (
    <g className="room__left">
      {many && <g transform="translate(1096 474) rotate(-14)">{sheet}</g>}
      <g transform="translate(1122 482) rotate(7)">{sheet}</g>
    </g>
  );
}

function CookieJar({ robbed, children }: { robbed: boolean; children: ReactNode }) {
  const poked = useOpen("jar");
  const open = robbed || children !== null || poked;
  return (
    <g>
      {children}
      <Pokable id="jar">
      {poked && !robbed && children === null && (
        <g className="room__pop">
          {[[1092, 262], [1114, 254], [1134, 264]].map(([x, y]) => (
            <g key={x}><circle cx={x} cy={y} r={15} fill={c.mustardDark} {...thin} /><path d={`M${x! - 5} ${y! - 4} h.01 M${x! + 5} ${y! - 6} h.01`} stroke={c.bootDark} strokeWidth={6} /></g>
          ))}
        </g>
      )}
      <path d="M1080 268 H1144 C1168 284 1168 330 1154 348 H1070 C1056 330 1056 284 1080 268Z" fill="#fbe9d0" {...line} />
      <rect x={1086} y={296} width={52} height={28} rx={8} fill={c.berry} {...thin} />
      <circle cx={1112} cy={310} r={8} fill={c.mustardDark} {...thin} />
      <path d="M1068 300 Q1066 316 1070 328" stroke={c.white} strokeWidth={5} />
      <g transform={open ? "translate(-72 74) rotate(-62 1112 262)" : undefined}>
        {!open && <><rect x={1072} y={252} width={80} height={18} rx={9} fill={c.berry} {...line} /><circle cx={1112} cy={244} r={9} fill={c.mustard} {...line} /></>}
      </g>
      {open && (
        <g transform="translate(1168 330) rotate(74)">
          <rect x={-36} y={-9} width={56} height={14} rx={7} fill={c.berry} {...line} />
          <circle cx={-8} cy={-15} r={7} fill={c.mustard} {...thin} />
        </g>
      )}
      </Pokable>
    </g>
  );
}

function CrumbTrail() {
  return (
    <g>
      <path d="M1040 640 h.01 M1012 652 h.01 M968 648 h.01 M930 662 h.01 M884 654 h.01 M850 668 h.01 M1066 626 h.01" stroke={c.ink} strokeWidth={13} />
      <path d="M1040 640 h.01 M1012 652 h.01 M968 648 h.01 M930 662 h.01 M884 654 h.01 M850 668 h.01 M1066 626 h.01" stroke={c.mustardDark} strokeWidth={7} />
      <g transform="translate(1112 640)">
        <ellipse cy={10} rx={46} ry={13} fill={c.white} {...line} />
        <path d="M-20 4 C-22 -14 10 -22 22 -6 C16 -4 16 2 22 6 C10 14 -14 14 -20 4Z" fill={c.mustardDark} {...line} />
        <path d="M-6 -4 h.01 M6 2 h.01" stroke={c.bootDark} strokeWidth={7} />
      </g>
    </g>
  );
}

function Rug() {
  return (
    <g>
      <ellipse cx={600} cy={660} rx={310} ry={50} fill={c.berry} {...line} />
      <ellipse cx={600} cy={660} rx={276} ry={39} stroke={c.paper} strokeWidth={7} strokeDasharray="16 14" />
      <ellipse cx={600} cy={660} rx={222} ry={28} fill={c.berryDark} />
    </g>
  );
}

function Gift({ x, y, w, h, fill, ribbon, open }: { x: number; y: number; w: number; h: number; fill: string; ribbon: string; open: boolean }) {
  const mid = x + w / 2;
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} rx={8} fill={fill} {...line} />
      <path d={`M${mid} ${y + 3} V${y + h - 3} M${x + 3} ${y + h / 2} H${x + w - 3}`} stroke={ribbon} strokeWidth={11} />
      {open ? <Lid x={x - 16} y={y + h - 4} w={w * 0.7} fill={fill} ribbon={ribbon} /> : <path d={`M${mid} ${y} C${mid - 30} ${y - 28} ${mid - 36} ${y - 2} ${mid} ${y} C${mid + 36} ${y - 2} ${mid + 30} ${y - 28} ${mid} ${y}Z`} fill={ribbon} {...thin} />}
    </g>
  );
}

/** A lid tipped back off an opened present. */
function Lid({ x, y, w, fill, ribbon }: { x: number; y: number; w: number; fill: string; ribbon: string }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(-24)`}>
      <rect x={-6} y={-14} width={w + 12} height={18} rx={6} fill={fill} {...line} />
      <path d={`M${w / 2} -12 V2`} stroke={ribbon} strokeWidth={11} />
    </g>
  );
}

function Gifts({ children }: { children: ReactNode }) {
  const small = useOpen("giftSmall");
  // The elf may be behind the big one, so its bear keeps to the side.
  const big = useOpen("giftBig");
  const tiny = useOpen("giftTiny");
  return (
    <g>
      <Pokable id="giftSmall">
        {small && (
          <g className="room__pop">
            <path d="M907 580 L892 566 L922 556 L892 544 L922 534 L907 524" {...line} />
            <circle cx={907} cy={508} r={17} fill={c.berry} {...line} />
            <path d="M901 505 h.01 M913 505 h.01" stroke={c.ink} strokeWidth={5.5} />
            <path d="M900 513 Q907 519 914 513" {...thin} />
          </g>
        )}
        <Gift x={878} y={574} w={58} h={52} fill={c.mustard} ribbon={c.berry} open={small} />
      </Pokable>
      {children}
      <Pokable id="giftBig">
        {big && children === null && (
          <g className="room__pop">
            <circle cx={962} cy={510} r={11} fill={c.boot} {...line} /><circle cx={1008} cy={510} r={11} fill={c.boot} {...line} />
            <path d="M953 560 C948 500 1022 500 1017 560Z" fill={c.boot} {...line} />
            <ellipse cx={985} cy={541} rx={13} ry={10} fill={c.paperDeep} {...thin} />
            <path d="M973 526 h.01 M997 526 h.01 M985 537 h.01" stroke={c.ink} strokeWidth={7} />
          </g>
        )}
        <rect x={932} y={553} width={106} height={76} rx={8} fill={c.moss} {...line} />
        <path d="M985 556 V626 M935 590 H1035" stroke={c.paper} strokeWidth={12} />
      </Pokable>
      <Pokable id="giftTiny">
        {tiny && (
          <g className="room__pop">
            <path d="M1044 590 V552 H1064 V572 C1078 574 1078 590 1066 590Z" fill={c.white} {...line} />
            <path d="M1046 562 H1062" stroke={c.berry} strokeWidth={6} />
          </g>
        )}
        <Gift x={1026} y={582} w={50} h={48} fill={c.plum} ribbon={c.mustard} open={tiny} />
      </Pokable>
    </g>
  );
}

const LIGHTS = [[610, 500, 270], [360, 372, 150], [888, 122, 100]] as const;

/** How dark the room gets by itself. A lit lamp dims a bright room a little, so that its light shows. */
const DIM: Record<Daylight, number> = { dawn: 0, day: 0, sunset: 0.2, night: 0.46 };

/** The room while nobody works: as dark as it is outside, except around whatever is lit. */
export function RoomShade({ light, lamp, tree, fire }: { light: Daylight; lamp: boolean; tree: boolean; fire: boolean }) {
  const dim = Math.max(DIM[light], lamp ? 0.4 : 0);
  if (!dim) return null;
  const dark = light === "sunset" || light === "night";
  return (
    <g className="room__dim" pointerEvents="none">
      <defs>
        <radialGradient id="lamp-pool">
          <stop offset="0.25" stopColor="#000" />
          <stop offset="1" stopColor="#000" stopOpacity={0} />
        </radialGradient>
        <radialGradient id="lamp-warmth">
          <stop offset="0" stopColor="#ffb648" stopOpacity={0.4} />
          <stop offset="1" stopColor="#ffb648" stopOpacity={0} />
        </radialGradient>
        <mask id="lamp-shade" maskUnits="userSpaceOnUse" x={-20} y={-20} width={1240} height={760}>
          <rect x={-20} y={-20} width={1240} height={760} fill="#fff" />
          {lamp && <circle cx={360} cy={420} r={250} fill="url(#lamp-pool)" />}
          {tree && <circle cx={888} cy={330} r={290} fill="url(#lamp-pool)" />}
          {dark && fire && <circle cx={610} cy={500} r={300} fill="url(#lamp-pool)" />}
        </mask>
      </defs>
      <rect x={-20} y={-20} width={1240} height={760} fill="#262457" opacity={dim} mask="url(#lamp-shade)" />
      {lamp && <circle cx={360} cy={420} r={210} fill="url(#lamp-warmth)" />}
      {dark && fire && <circle cx={610} cy={500} r={250} fill="url(#lamp-warmth)" />}
    </g>
  );
}

/** While the elf works: darker still, except where the fire, the lamp and the star light it up. */
export function NightShade() {
  const pools = LIGHTS.map(([x, y, r]) => <circle key={x} cx={x} cy={y} r={r} fill="url(#room-pool)" />);
  return (
    <g pointerEvents="none">
      <defs>
        <radialGradient id="room-pool">
          <stop offset="0" stopColor="#000" stopOpacity={0.95} />
          <stop offset="0.45" stopColor="#000" stopOpacity={0.7} />
          <stop offset="1" stopColor="#000" stopOpacity={0} />
        </radialGradient>
        <radialGradient id="room-warmth">
          <stop offset="0" stopColor="#ffb648" stopOpacity={0.3} />
          <stop offset="1" stopColor="#ffb648" stopOpacity={0} />
        </radialGradient>
        <mask id="room-shade" maskUnits="userSpaceOnUse" x={-20} y={-20} width={1240} height={760}>
          <rect x={-20} y={-20} width={1240} height={760} fill="#fff" />
          {pools}
        </mask>
      </defs>
      <rect x={-20} y={-20} width={1240} height={760} fill="#262457" opacity={0.62} mask="url(#room-shade)" />
      {LIGHTS.map(([x, y, r]) => <circle key={x} cx={x} cy={y} r={r} fill="url(#room-warmth)" />)}
    </g>
  );
}
