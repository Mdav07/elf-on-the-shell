import type { ReactNode } from "react";
import { palette as c } from "../../theme/index.ts";
import { line, Peek, Pokable, StringLights, thin, useOpen, type SideRoomProps } from "../Room.tsx";

const WOOD = "#a5684a";
const WOOD_DARK = "#7c4830";

export function Workshop({ hiding, sheepish, wrapElf }: SideRoomProps) {
  const at = (spot: string, elf: ReactNode) => (hiding === spot ? wrapElf(elf) : null);
  return (
    <>
      <rect x={-20} y={-20} width={1240} height={600} fill="#9cc0ad" />
      <path d="M80 -20 V566 M200 -20 V566 M320 -20 V566 M440 -20 V566 M560 -20 V566 M680 -20 V566 M800 -20 V566 M920 -20 V566 M1040 -20 V566 M1160 -20 V566" stroke="#83aa96" strokeWidth={5} />
      <rect x={-20} y={566} width={1240} height={180} fill="#c98d5e" />
      <path d="M-20 566 H1220" {...line} />
      <path d="M-20 612 H1220 M-20 664 H1220 M210 568 V612 M700 568 V612 M430 612 V664 M930 612 V664 M260 664 V720 M820 664 V720" stroke="#ac7248" strokeWidth={3.5} />
      {/* wood shavings */}
      <path d="M420 640 q10 -14 20 0 t20 0 M640 676 q10 -14 20 0 t20 0 M780 634 q8 -12 16 0 t16 0" stroke="#f0cf9c" strokeWidth={6} />
      <StringLights tangled={false} />
      <g transform="translate(34 0)"><Machine>{at("toy-machine", <Peek sheepish={sheepish} x={170} y={214} width={130} />)}</Machine></g>
      <Train />
      <Bench />
      <NiceList />
      <g transform="translate(-38 0)"><Sack>{at("toy-sack", <Peek sheepish={sheepish} x={1070} y={418} width={134} />)}</Sack></g>
    </>
  );
}

function Machine({ children }: { children: ReactNode }) {
  const made = useOpen("machine");
  return (
    <g>
      <path d="M96 214 H244" stroke={c.ink} strokeWidth={14} />
      {children}
      <Pokable id="machine">
        <path d="M88 212 H252 L206 292 H134Z" fill={c.mustard} {...line} />
        <rect x={62} y={290} width={216} height={286} rx={24} fill={c.berry} {...line} />
        <circle cx={128} cy={358} r={36} fill={c.paper} {...line} />
        <path d={made ? "M128 358 L150 340" : "M128 358 L108 338"} stroke={c.berryDark} strokeWidth={7} />
        <path d="M101 372 h.01 M128 330 h.01 M155 372 h.01" stroke={c.ink} strokeWidth={6} />
        {[0, 1, 2].map((i) => <circle key={i} className={made ? "room__bulb" : undefined} style={{ animationDelay: `${i * -0.7}s` }} cx={200 + i * 24} cy={336} r={9} fill={[c.mustard, c.mossLight, c.sky][i]} {...thin} />)}
        <g className={made ? "shop__gear" : undefined}><circle cx={224} cy={394} r={22} fill={c.sky} stroke={c.ink} strokeWidth={9} strokeDasharray="9 8" /><circle cx={224} cy={394} r={19} fill={c.sky} /><circle cx={224} cy={394} r={7} fill={c.paper} {...thin} /></g>
        {/* lever */}
        <path d={made ? "M62 440 L28 488" : "M62 440 L28 392"} stroke={c.ink} strokeWidth={15} />
        <path d={made ? "M62 440 L28 488" : "M62 440 L28 392"} stroke={c.paperDeep} strokeWidth={6} />
        <circle cx={28} cy={made ? 488 : 392} r={14} fill={c.mustard} {...line} />
        <path d="M150 566 V488 Q150 454 184 454 H278 V566Z" fill="#6b2f35" {...line} />
        <rect x={150} y={540} width={246} height={28} rx={14} fill="#5a4a5e" {...line} />
        <path d="M172 554 h.01 M212 554 h.01 M252 554 h.01 M292 554 h.01 M332 554 h.01 M372 554 h.01" stroke={c.paperDeep} strokeWidth={11} />
        {made && (
          <g className="shop__out">
            <path d="M296 510 C292 538 312 540 332 540 C358 540 372 524 370 500 C356 512 342 508 334 502Z" fill={c.mustard} {...line} />
            <circle cx={318} cy={484} r={25} fill={c.mustard} {...line} />
            <path d="M296 484 L276 491 L297 498Z" fill="#ef8240" {...thin} />
            <path d="M311 479 h.01" stroke={c.ink} strokeWidth={8} />
            <path d="M298 466 Q318 432 342 466Z" fill={c.moss} {...thin} /><circle cx={320} cy={444} r={7} fill={c.white} {...thin} />
          </g>
        )}
      </Pokable>
    </g>
  );
}

function Train() {
  const off = useOpen("train");
  return (
    <g>
      <path d="M452 292 V322 L478 292 M838 292 V322 L812 292" fill={WOOD_DARK} {...line} />
      <rect x={410} y={274} width={470} height={18} rx={8} fill={WOOD} {...line} />
      <Pokable id="train">
        <g className="shop__train" style={{ transform: off ? "translateX(168px)" : undefined }}>
          {off && <g className="room__pop" fill={c.white}><circle cx={596} cy={154} r={15} {...thin} /><circle cx={572} cy={132} r={20} {...thin} /></g>}
          <path d="M508 252 H540" stroke={c.ink} strokeWidth={8} />
          <rect x={432} y={216} width={82} height={42} rx={7} fill={c.sky} {...line} />
          <path d="M448 216 V196 H474 V216 M461 196 V216 M482 216 a13 13 0 0 1 24 0" fill={c.mossLight} {...thin} />
          <rect x={536} y={184} width={44} height={74} rx={7} fill={c.berry} {...line} />
          <rect x={547} y={196} width={22} height={24} rx={4} fill={c.paper} {...thin} />
          <rect x={578} y={212} width={62} height={46} rx={14} fill={c.moss} {...line} />
          <path d="M602 212 V184 H620 V212" fill={c.mustard} {...line} />
          <path d="M530 182 H586" stroke={c.ink} strokeWidth={10} />
          {[450, 496, 556, 594, 626].map((x) => <circle key={x} cx={x} cy={262} r={12} fill={c.mustard} {...line} />)}
        </g>
      </Pokable>
    </g>
  );
}

function Bench() {
  const hug = useOpen("robot");
  const spilled = useOpen("paint");
  return (
    <g>
      <path d="M470 464 V590 M830 464 V590" stroke={c.ink} strokeWidth={32} />
      <path d="M470 464 V590 M830 464 V590" stroke={WOOD} strokeWidth={21} />
      <path d="M470 536 H830" stroke={c.ink} strokeWidth={22} /><path d="M470 536 H830" stroke={WOOD} strokeWidth={12} />
      <rect x={430} y={440} width={440} height={30} rx={9} fill={WOOD} {...line} />
      <Pokable id="robot">
        <path d={hug ? "M508 394 L470 356 M592 394 L630 356" : "M508 390 L482 420 M592 390 L618 420"} stroke={c.ink} strokeWidth={17} />
        <path d={hug ? "M508 394 L470 356 M592 394 L630 356" : "M508 390 L482 420 M592 390 L618 420"} stroke={c.paperDeep} strokeWidth={8} />
        <rect x={508} y={378} width={84} height={62} rx={12} fill={c.sky} {...line} />
        <path d="M550 422 l-14 -14 a9 9 0 0 1 14 -10 a9 9 0 0 1 14 10Z" fill={hug ? c.berry : c.paper} {...thin} />
        <path d="M550 320 V304" {...line} /><circle cx={550} cy={302} r={7} className={hug ? "room__bulb" : undefined} fill={hug ? c.berry : c.mustard} {...thin} />
        <rect x={514} y={320} width={72} height={52} rx={14} fill={c.mossLight} {...line} />
        {hug ? <path d="M526 344 q7 -9 14 0 M560 344 q7 -9 14 0 M538 356 q12 9 24 0" {...line} /> : <path d="M534 342 h.01 M566 342 h.01" stroke={c.ink} strokeWidth={11} />}
        {!hug && <path d="M540 358 H560" {...thin} />}
      </Pokable>
      <Pokable id="paint">
        {spilled && <path className="room__pop" d="M690 438 C676 474 684 500 698 500 C710 500 706 472 716 470 C730 468 724 530 740 530 C756 530 748 480 760 470 L806 440Z" fill={c.berry} {...line} />}
        {([[806, c.sky], [664, c.moss]] as const).map(([x, fill]) => (
          <g key={x}><path d={`M${x - 22} 396 V440 H${x + 22} V396Z`} fill={c.paper} {...line} /><ellipse cx={x} cy={396} rx={22} ry={7} fill={fill} {...thin} /><path d={`M${x - 22} 408 V422 q7 11 14 0 V408Z`} fill={fill} /></g>
        ))}
        <g transform={spilled ? "rotate(-78 740 430)" : undefined}><path d="M716 386 V438 H764 V386Z" fill={c.paper} {...line} /><ellipse cx={740} cy={386} rx={24} ry={8} fill={c.berry} {...thin} />{!spilled && <><path d="M748 384 L770 342" stroke={c.ink} strokeWidth={12} /><path d="M748 384 L770 342" stroke={c.mustard} strokeWidth={5} /></>}</g>
      </Pokable>
    </g>
  );
}

function NiceList() {
  const long = useOpen("list");
  const end = long ? 392 : 238;
  return (
    <Pokable id="list">
      <rect x={910} y={112} width={104} height={end - 112} fill={c.paper} {...line} />
      <path d="M962 134 l5 10 11 1 -8 8 2 11 -10 -5 -10 5 2 -11 -8 -8 11 -1Z" fill={c.mustard} {...thin} />
      {[188, 214, ...(long ? [240, 266, 292, 318] : [])].map((y) => (
        <g key={y}><path d={`M954 ${y} H996`} stroke="#c9a88a" strokeWidth={6} /><path d={`M926 ${y} l6 6 11 -13`} stroke={c.mossDark} strokeWidth={5} /></g>
      ))}
      {long && <g className="room__pop"><path d="M926 344 l13 14 M939 344 l-13 14" stroke={c.berryDark} strokeWidth={5} /><path d="M956 360 L972 338 L990 354 Q996 366 984 364 H958Z" fill={c.moss} {...thin} /><circle cx={972} cy={337} r={5} fill={c.white} {...thin} /></g>}
      <rect x={896} y={102} width={132} height={19} rx={9} fill={c.berry} {...line} />
      <rect x={896} y={end - 6} width={132} height={19} rx={9} fill={c.berry} {...line} />
    </Pokable>
  );
}

function Sack({ children }: { children: ReactNode }) {
  const open = useOpen("sack");
  return (
    <g>
      <ellipse cx={1070} cy={418} rx={74} ry={18} fill="#6b2f35" {...line} />
      {children}
      <Pokable id="sack">
        {open && (
          <g className="room__pop">
            <circle cx={1018} cy={392} r={30} fill={c.sky} {...line} /><path d="M991 380 Q1018 398 1045 380" stroke={c.white} strokeWidth={8} />
            <circle cx={1102} cy={362} r={13} fill="#b9794c" {...line} /><circle cx={1140} cy={362} r={13} fill="#b9794c" {...line} />
            <circle cx={1121} cy={388} r={32} fill="#b9794c" {...line} /><path d="M1110 382 h.01 M1132 382 h.01" stroke={c.ink} strokeWidth={8} /><ellipse cx={1121} cy={398} rx={11} ry={8} fill={c.paperDeep} {...thin} />
          </g>
        )}
        <path d="M994 420 Q1070 446 1146 420 C1152 456 1190 506 1184 566 C1180 604 1140 606 1070 606 C1000 606 960 604 956 566 C950 506 988 456 994 420Z" fill={c.berry} {...line} />
        <path d="M1000 458 Q1070 480 1140 458" stroke={c.ink} strokeWidth={16} /><path d="M1000 458 Q1070 480 1140 458" stroke={c.mustard} strokeWidth={7} />
        <path d="M1070 500 l9 19 21 2 -16 14 5 21 -19 -11 -19 11 5 -21 -16 -14 21 -2Z" fill={c.mustard} {...thin} />
      </Pokable>
    </g>
  );
}
