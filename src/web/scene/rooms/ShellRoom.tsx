import type { ReactNode } from "react";
import { palette as c } from "../../theme/index.ts";
import { line, Peek, Pokable, StringLights, thin, useOpen, type SideRoomProps } from "../Room.tsx";

const GLOW = "#6fe08a";
const DEEP = "#0f2a20";
const mono = { fontFamily: "ui-monospace, Menlo, Consolas, monospace", fontWeight: 700 } as const;

/** What falls down the walls: snow, shell bits and a few festive words, read downward. */
const FALLING = ["*HOHOHO$*01", "✻1ELF0*>_01", "$SNOW*01✻10", "01*JOLLY✻>_", ">_NICE*0110", "*10SLEIGH✻0", "✻NAUGHTY?01"];
/** Each column has two trails, half a fall apart. */
const COLUMNS = Array.from({ length: 27 }, (_, i) => ({ x: 8 + i * 46, trails: [FALLING[(i * 3) % FALLING.length]!, FALLING[(i * 3 + 4) % FALLING.length]!], seconds: 9 + ((i * 5) % 8), start: (i * 7) % 17, rest: ((i * 131) % 420) - 60 }));

function CodeSnow() {
  const red = useOpen("redBauble");
  const frozen = useOpen("greenBauble");
  return (
    <g clipPath="url(#shell-wall)" className={frozen ? "shell__code shell__code--frozen" : "shell__code"} fontSize={25} textAnchor="middle" pointerEvents="none" aria-hidden="true" {...mono}>
      {COLUMNS.map(({ x, trails, seconds, start, rest }, i) => (
        <g key={x} transform={`translate(${x} ${rest})`}>
          {trails.map((text, trail) => <g key={trail} className="shell__fall" style={{ animationDuration: `${seconds}s`, animationDelay: `${-start - (trail * seconds) / 2}s` }}>
            {[...text].map((glyph, row, all) => (
              <text key={row} y={row * 27} fill={row === all.length - 1 ? c.white : red && (row + i) % 2 ? c.paper : red ? "#ff7288" : GLOW} opacity={row === all.length - 1 ? 0.95 : 0.12 + (row / all.length) * 0.6}>{glyph}</text>
            ))}
          </g>)}
        </g>
      ))}
    </g>
  );
}

/** The elf's own corner of the computer: a shell, on a shelf, with an elf on it. */
export function ShellRoom({ hiding, sheepish, wrapElf }: SideRoomProps) {
  const at = (spot: string, elf: ReactNode) => (hiding === spot ? wrapElf(elf) : null);
  return (
    <>
      <defs>
        <clipPath id="shell-wall"><rect x={-20} y={-20} width={1240} height={586} /></clipPath>
        <radialGradient id="shell-light"><stop offset="0" stopColor={GLOW} stopOpacity={0.38} /><stop offset="1" stopColor={GLOW} stopOpacity={0} /></radialGradient>
      </defs>
      <rect x={-20} y={-20} width={1240} height={600} fill={DEEP} />
      <CodeSnow />
      <rect x={-20} y={566} width={1240} height={180} fill="#332a4d" />
      <path d="M-20 566 H1220" {...line} />
      <path d="M-20 602 H1220 M-20 652 H1220 M600 568 V720 M480 568 L420 720 M720 568 L780 720 M340 568 L200 720 M860 568 L1000 720 M180 568 L-20 720 M1020 568 L1220 720" stroke={GLOW} strokeWidth={2.5} opacity={0.4} />
      <circle cx={600} cy={310} r={330} fill="url(#shell-light)" />
      <StringLights tangled={false} />
      {at("server-rack", <Peek sheepish={sheepish} x={172} y={226} width={128} />)}
      <Rack />
      <g transform="translate(0 34)">
        {at("terminal", <Peek sheepish={sheepish} x={600} y={196} width={150} />)}
        <Terminal />
      </g>
      <Agent />
      <Rabbit />
      <Cane />
      <Baubles />
    </>
  );
}

function Terminal() {
  const run = useOpen("terminal");
  return (
    <g>
      <path d="M440 446 V500 L486 446 M760 446 V500 L714 446" fill="#5b3b2d" {...line} />
      <rect x={380} y={424} width={440} height={24} rx={8} fill="#a5684a" {...line} />
      <Pokable id="terminal">
        <path d="M560 398 H640 L654 424 H546Z" fill={c.paperDeep} {...line} />
        <rect x={430} y={192} width={340} height={210} rx={24} fill={c.paper} {...line} />
        <rect x={452} y={212} width={296} height={160} rx={14} fill="#0b1f17" {...line} />
        <circle cx={736} cy={387} r={5} fill={run ? c.berry : GLOW} {...thin} />
        <g fontSize={18} fill={GLOW} {...mono}>
          {run ? (
            <g className="room__pop">
              <text x={468} y={242}>$ sudo make cookies</text>
              <text x={468} y={274} fill={c.mustard}>1 for you</text>
              <text x={468} y={300} fill={c.mustard}>9 for me</text>
              <text x={468} y={352}>$ yum<tspan className="shell__cursor"> █</tspan></text>
              <g textAnchor="middle" fontSize={19}><text x={690} y={276} fill={c.mustard}>★</text><text x={690} y={296}>***</text><text x={690} y={314}>*****</text><text x={690} y={332}>*******</text><text x={690} y={350} fill="#c98d5e">|</text></g>
            </g>
          ) : (
            <>
              <text x={468} y={242}>$ whoami</text>
              <text x={468} y={270} fill={c.white}>elf</text>
              <text x={468} y={304}>$ pwd</text>
              <text x={468} y={332} fill={c.white}>/on/the/shell</text>
              <text x={468} y={360}>$<tspan className="shell__cursor"> █</tspan></text>
            </>
          )}
        </g>
      </Pokable>
    </g>
  );
}

function Rack() {
  const open = useOpen("rack");
  return (
    <Pokable id="rack">
      <rect x={82} y={226} width={180} height={352} rx={14} fill="#524873" {...line} />
      {open ? (
        <g>
          <rect x={98} y={244} width={148} height={316} rx={8} fill="#6b2f35" {...thin} />
          {[330, 430, 530].map((y) => (
            <g key={y}>
              {[126, 172, 218].map((x) => <g key={x}><circle cx={x} cy={y - 20} r={18} fill="#d99a52" {...thin} /><path d={`M${x - 6} ${y - 25} h.01 M${x + 6} ${y - 21} h.01 M${x - 2} ${y - 12} h.01`} stroke="#6d3f29" strokeWidth={6} /></g>)}
              <path d={`M100 ${y} H244`} stroke={c.ink} strokeWidth={6} />
              <path className="shell__steam" d={`M150 ${y - 48} q-7 -9 0 -17 t0 -17 M194 ${y - 48} q-7 -9 0 -17 t0 -17`} stroke={c.paper} strokeWidth={4} opacity={0.7} />
            </g>
          ))}
          <path d="M262 232 L302 214 V592 L262 572Z" fill="#6a5e90" {...line} />
        </g>
      ) : [252, 316, 380, 444, 508].map((y, row) => (
        <g key={y}>
          <rect x={100} y={y} width={144} height={48} rx={8} fill="#2a2342" {...thin} />
          <path d={`M116 ${y + 16} H176 M116 ${y + 31} H176`} stroke="#7a6da3" strokeWidth={4} />
          {[0, 1, 2].map((i) => <circle key={i} className="room__bulb" style={{ animationDelay: `${(row + i * 2) * -0.6}s` }} cx={194 + i * 17} cy={y + 24} r={6} fill={[GLOW, c.berry, c.mustard][(row + i) % 3]} />)}
        </g>
      ))}
    </Pokable>
  );
}

function Agent() {
  const bare = useOpen("agent");
  return (
    <Pokable id="agent">
      <g transform="translate(486 536)">
        <path d="M-15 20 L-24 70 M15 20 L24 70 M-20 6 L-52 -6 M20 6 L52 -6" stroke={c.ink} strokeWidth={31} />
        <path d="M-15 20 L-24 70 M15 20 L24 70 M-20 6 L-52 -6 M20 6 L52 -6" stroke="#c98144" strokeWidth={21} />
        <ellipse cy={12} rx={29} ry={33} fill="#2c2838" {...line} />
        <path d="M-9 -14 L0 4 L9 -14Z" fill={c.white} {...thin} />
        <path d="M0 -4 L-5 16 L0 24 L5 16Z" fill={c.berry} />
        <circle cy={-45} r={37} fill="#c98144" {...line} />
        <path d="M-28 -62 q7 -6 14 0 t14 0 t14 0 t14 0" stroke={c.white} strokeWidth={4} />
        {bare && <path d="M-13 -48 h.01 M13 -48 h.01" stroke={c.ink} strokeWidth={9} />}
        <path d={bare ? "M-7 -26 a7 7 0 1 0 14 0 a7 7 0 1 0 -14 0" : "M-9 -26 H9"} {...thin} />
        <g className={bare ? "room__pop" : undefined} transform={bare ? "translate(0 -34) rotate(-12)" : undefined}>
          <path d="M-30 -53 H-3 L-6 -39 H-24Z M3 -53 H30 L24 -39 H6Z M-4 -51 H4" fill="#1c1826" {...thin} />
        </g>
      </g>
    </Pokable>
  );
}

function Rabbit() {
  const out = useOpen("rabbit");
  return (
    <Pokable id="rabbit">
      {out && (
        <g className="room__pop">
          <path d="M688 482 C672 440 682 420 694 430 C704 440 704 466 702 482 M732 482 C748 440 738 420 726 430 C716 440 716 466 718 482" fill={c.white} {...line} />
          <path d="M682 474 L660 452 M668 460 L652 466 M668 460 L668 440 M738 474 L760 452 M752 460 L768 466 M752 460 L752 440" stroke={c.ink} strokeWidth={11} />
          <path d="M682 474 L660 452 M668 460 L652 466 M668 460 L668 440 M738 474 L760 452 M752 460 L768 466 M752 460 L752 440" stroke="#b9794c" strokeWidth={5} />
          <ellipse cx={710} cy={506} rx={37} ry={34} fill={c.white} {...line} />
          <path d="M697 500 h.01 M723 500 h.01" stroke={c.ink} strokeWidth={8} />
          <circle cx={710} cy={512} r={6} fill={c.berry} {...thin} />
          <path d="M702 522 q8 7 16 0" {...thin} />
        </g>
      )}
      <path d="M668 536 H752 L744 606 H676Z" fill={c.plum} {...line} />
      <path d="M673 578 H748 L746 594 H675Z" fill={c.berry} {...thin} />
      <rect x={648} y={526} width={124} height={16} rx={8} fill={c.plum} {...line} />
      {!out && <path d="M690 525 C682 500 692 490 700 502 V525 M730 525 C738 500 728 490 720 502 V525" fill={c.white} {...thin} />}
    </Pokable>
  );
}

function Cane() {
  const bent = useOpen("cane");
  const d = bent ? "M980 330 C1050 300 910 270 985 240 C1030 214 1014 172 984 184 C966 192 968 206 972 214" : "M988 330 V208 C988 166 1040 166 1040 208 V218";
  return (
    <Pokable id="cane">
      <rect x={926} y={132} width={148} height={222} rx={18} fill="#1d4334" {...line} />
      <g className={bent ? "room__pop" : undefined}>
        <path d={d} stroke={c.ink} strokeWidth={26} />
        <path d={d} stroke={c.white} strokeWidth={17} />
        <path d={d} stroke={c.berry} strokeWidth={17} strokeLinecap="butt" strokeDasharray="12 14" />
      </g>
    </Pokable>
  );
}

function Baubles() {
  const ball = (x: number, fill: string, on: boolean) => (
    <g>
      {on && <circle cx={x} cy={446} r={48} fill={fill} opacity={0.4} />}
      <rect x={x - 8} y={408} width={16} height={13} rx={4} fill={c.mustard} {...thin} />
      <circle cx={x} cy={446} r={28} fill={fill} {...line} />
      <path d={`M${x - 15} 438 q4 -11 13 -13`} stroke={c.white} strokeWidth={5} />
    </g>
  );
  return (
    <g>
      <path d="M956 500 H1064 L1052 592 H968Z" fill="#524873" {...line} />
      <path d="M902 482 Q1010 462 1118 482 Q1124 506 1100 508 H920 Q896 506 902 482Z" fill={c.plum} {...line} />
      <Pokable id="redBauble">{ball(958, c.berry, useOpen("redBauble"))}</Pokable>
      <Pokable id="greenBauble">{ball(1062, "#58b56c", useOpen("greenBauble"))}</Pokable>
    </g>
  );
}
