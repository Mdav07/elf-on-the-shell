import { palette as c } from "../theme/palette";
import { LINE } from "./Body";
import { tint, type ElfLook } from "./look";
import type { Eyes, Hat, Mouth, PoseSpec } from "./poses";

function Ear({ lift }: { lift: number }) {
  return (
    <g transform={`rotate(${lift} 68 132)`}>
      <path d="M74 112 C54 100 32 98 14 106 C18 130 42 150 74 150 Z" fill={tint.skin} stroke={c.ink} strokeWidth={LINE} />
      <path d="M66 120 C52 112 40 110 28 112 C34 126 48 136 66 138 Z" fill={tint.blush} opacity={0.65} />
    </g>
  );
}

export function Ears({ lift }: { lift: number }) {
  return (
    <>
      <Ear lift={lift} />
      <g transform="translate(240 0) scale(-1 1)"><Ear lift={lift} /></g>
    </>
  );
}

const HEAD = "M61 124 C61 88 86 70 120 70 C154 70 179 88 179 124 C179 156 154 172 120 172 C86 172 61 156 61 124Z";

export function Face({ eyes, mouth, brows }: Pick<PoseSpec, "eyes" | "mouth" | "brows">) {
  return (
    <g>
      <path d={HEAD} fill={tint.skin} stroke={c.ink} strokeWidth={LINE} />
      <ellipse cx={77} cy={147} rx={11} ry={7.5} fill={tint.blush} opacity={0.8} />
      <ellipse cx={163} cy={147} rx={11} ry={7.5} fill={tint.blush} opacity={0.8} />
      <path d="M73 145 l-2 4 M80 145 l-2 4 M161 145 l-2 4 M168 145 l-2 4" stroke={c.berry} strokeWidth={2} opacity={0.6} />
      {/* fringe */}
      <path d="M67 112 C66 92 100 80 134 84 C132 98 118 108 100 108 C103 105 104 103 104 100 C94 109 80 115 67 112Z" fill={tint.hair} stroke={c.ink} strokeWidth={4} />
      <path d="M128 84 C150 80 172 92 174 111 C156 112 138 104 128 84Z" fill={tint.hair} stroke={c.ink} strokeWidth={4} />
      <EyePair kind={eyes} />
      <Brows {...brows} />
      <path d="M115 142 Q120 137 125 142 Q124 147 120 147 Q116 147 115 142Z" fill={tint["skin-dark"]} stroke={c.ink} strokeWidth={3} />
      <MouthShape kind={mouth} />
    </g>
  );
}

function Brows({ y, inner }: { y: number; inner: number }) {
  return (
    <g transform={`translate(0 ${y})`} stroke={tint.brow} strokeWidth={4.5}>
      <path d={`M84 111 Q91 ${106 - inner / 2} 100 ${110 - inner}`} />
      <path d={`M156 111 Q149 ${106 - inner / 2} 140 ${110 - inner}`} />
    </g>
  );
}

function EyePair({ kind }: { kind: Eyes }) {
  if (kind === "happy") {
    return (
      <g stroke={c.ink} strokeWidth={6}>
        <path d="M84 134 Q94 119 104 134" />
        <path d="M136 134 Q146 119 156 134" />
      </g>
    );
  }
  if (kind === "wink") {
    return (
      <>
        <g className="elf__eyes"><Eye x={93} kind="open" /></g>
        <path d="M136 135 Q147 120 158 135" stroke={c.ink} strokeWidth={6} />
      </>
    );
  }
  return (
    <g className="elf__eyes">
      <Eye x={93} kind={kind} />
      <Eye x={147} kind={kind} />
    </g>
  );
}

function Eye({ x, kind }: { x: number; kind: Exclude<Eyes, "happy" | "wink"> }) {
  if (kind === "wide") {
    return (
      <g transform={`translate(${x} 127)`}>
        <ellipse rx={15} ry={17} fill={c.white} stroke={c.ink} strokeWidth={4.5} />
        <circle r={6} fill={c.ink} />
        <circle cx={-2} cy={-2.5} r={2.2} fill={c.white} />
      </g>
    );
  }
  if (kind === "sheepish") {
    // Big eyes that can't quite meet yours
    return (
      <g transform={`translate(${x} 129)`}>
        <ellipse rx={15} ry={16.5} fill={c.white} stroke={c.ink} strokeWidth={4.5} />
        <circle cx={6} cy={-6} r={7} fill={c.ink} />
        <circle cx={4} cy={-8.5} r={2.4} fill={c.white} />
      </g>
    );
  }
  const shift = kind === "side" ? 5 : 0;
  const drop = kind === "focus" ? 2 : 0;
  return (
    <g transform={`translate(${x + shift} ${131 + drop})`}>
      <ellipse rx={12.5} ry={kind === "focus" ? 13.5 : 16} fill={c.ink} />
      <ellipse cx={0} cy={kind === "focus" ? -6 : 7} rx={8} ry={6} fill={c.boot} />
      <circle cx={-3.5 + shift} cy={kind === "focus" ? 3 : -5.5} r={5.4} fill={c.white} />
      <circle cx={4.5} cy={kind === "focus" ? -4 : 4} r={2.3} fill={c.white} />
      {kind === "sad" && (
        <>
          <path d="M-8 9 Q0 5 8 9 Q4 14 0 14 Q-4 14 -8 9Z" fill={c.sky} />
          <circle cx={4.5} cy={-1} r={2} fill={c.white} />
        </>
      )}
          </g>
  );
}

function MouthShape({ kind }: { kind: Mouth }) {
  const line = { stroke: c.ink, strokeWidth: 4 };
  switch (kind) {
    case "none":
      return null;
    case "smirk":
      return <path d="M108 155 Q124 163 134 149 M130 147 Q134 147 137 150" {...line} />;
    case "smile":
      return <path d="M111 153 Q120 161 129 153" {...line} />;
    case "frown":
      return <path d="M112 158 Q116 153 120 156 Q124 159 128 156" {...line} />;
    case "eep":
      return <path d="M108 157 Q111 152 114 156 Q117 160 120 156 Q123 152 126 156 Q129 160 132 155" {...line} />;
    case "oops":
      return (
        <>
          <path d="M102 151 Q120 145 138 151 Q140 163 130 163 Q120 158 110 163 Q100 163 102 151Z" fill={c.white} stroke={c.ink} strokeWidth={4} />
          <path d="M103 156 Q120 151 137 156 M111 150 V161 M120 148 V158 M129 150 V161" stroke={c.ink} strokeWidth={2.2} />
        </>
      );
    case "tongue":
      return (
        <>
          <path d="M122 156 C122 166 133 166 132 154Z" fill={c.berry} stroke={c.ink} strokeWidth={3.5} />
          <path d="M110 154 Q121 159 133 153" {...line} />
        </>
      );
    case "giggle":
      return (
        <>
          <path d="M102 150 Q121 156 139 148 C139 162 130 168 121 168 C110 168 103 161 102 150Z" fill={c.berryDark} />
          <path d="M103 150 Q121 156 138 148 L136 156 Q121 162 106 157Z" fill={c.white} />
          <path d="M121 154 V160" stroke={c.inkSoft} strokeWidth={2} />
          <path d="M102 150 Q121 156 139 148 C139 162 130 168 121 168 C110 168 103 161 102 150Z" stroke={c.ink} strokeWidth={4} />
          <path d="M97 158 h.01 M100 165 h.01 M143 158 h.01" stroke={c.bootDark} strokeWidth={4} />
        </>
      );
    case "grin":
      return (
        <>
          <path d="M105 151 Q120 155 135 151 C134 164 128 168 120 168 C112 168 106 164 105 151Z" fill={c.berryDark} stroke={c.ink} strokeWidth={4} />
          <path d="M112 163 Q120 157 128 163 Q124 166 120 166 Q116 166 112 163Z" fill={c.blush} />
        </>
      );
  }
}

const HATS: Record<Hat, { cone: string; stripes: string; pom: readonly [number, number] }> = {
  flop: {
    cone: "M72 88 C72 50 94 18 130 14 C166 10 196 28 208 56 C212 68 204 76 195 70 C186 62 176 58 166 60 C168 72 170 82 168 90 Z",
    stripes: "M66 66 Q112 44 164 64 M92 24 Q132 28 160 60 M140 6 Q166 26 172 62 M176 12 Q188 36 186 70",
    pom: [205, 76],
  },
  up: {
    cone: "M72 88 C76 56 92 24 112 -8 C118 -18 130 -16 132 -6 C140 28 160 56 168 90 Z",
    stripes: "M66 68 Q120 48 172 68 M80 42 Q120 26 160 42 M94 16 Q120 4 146 16",
    pom: [121, -18],
  },
  droop: {
    cone: "M72 88 C72 58 92 34 124 32 C160 30 192 46 204 82 C208 98 212 112 208 122 C200 130 190 126 188 116 C184 98 178 86 168 82 L168 90 Z",
    stripes: "M66 70 Q112 52 164 72 M108 26 Q142 40 164 74 M156 28 Q174 54 172 88 M214 78 Q194 82 180 100",
    pom: [200, 128],
  },
};

export function HatPiece({ shape, clipId }: { shape: Hat; clipId: string }) {
  const { cone, stripes, pom: [px, py] } = HATS[shape];
  return (
    <g transform="translate(0 -9)">
      <clipPath id={clipId}><path d={cone} /></clipPath>
      <g className="elf__hat">
        <path d={cone} fill={tint.outfit} />
        <path d={stripes} stroke={tint["outfit-light"]} strokeWidth={9} clipPath={`url(#${clipId})`} />
        <path d={cone} stroke={c.ink} strokeWidth={LINE} />
        <Pom x={px} y={py} />
      </g>
      <path
        d="M60 102 C58 90 63 82 73 78 C103 65 137 65 167 78 C177 82 182 90 180 102 C179 109 171 110 164 107 C136 95 104 95 76 107 C69 110 61 109 60 102Z"
        fill={c.mustard} stroke={c.ink} strokeWidth={LINE}
      />
      <path d="M76 87 L79 98 M91 81 L93 92 M106 78 L107 88 M120 77 V87 M134 78 L133 88 M149 81 L147 92 M164 87 L161 98" stroke={c.mustardDark} strokeWidth={3.5} />
    </g>
  );
}

function Pom({ x, y }: { x: number; y: number }) {
  const lobes = Array.from({ length: 8 }, (_, i) => {
    const a = (i * Math.PI) / 4;
    return [Math.round(Math.cos(a) * 90) / 10, Math.round(Math.sin(a) * 90) / 10] as const;
  });
  return (
    <g transform={`translate(${x} ${y})`}>
      {lobes.map(([lx, ly]) => <circle key={`${lx},${ly}`} cx={lx} cy={ly} r={5.5} fill={c.paper} stroke={c.ink} strokeWidth={LINE} />)}
      <circle r={11} fill={c.paper} />
      <path d="M-5 -3 l2 -3 M3 -5 l3 2 M-3 5 l3 1 M5 4 l1 -2" stroke={c.mustardDark} strokeWidth={2.5} opacity={0.7} />
    </g>
  );
}

/** Worn on the face or ears, so it tilts with the head. */
export function Accessory({ kind }: { kind: ElfLook["accessory"] }) {
  switch (kind) {
    case "none":
      return null;
    case "glasses":
      return (
        <g>
          <circle cx={93} cy={131} r={21} fill={c.white} fillOpacity={0.18} stroke={c.ink} strokeWidth={8} />
          <circle cx={147} cy={131} r={21} fill={c.white} fillOpacity={0.18} stroke={c.ink} strokeWidth={8} />
          <path d="M114 129 Q120 124 126 129" stroke={c.ink} strokeWidth={8} />
          <circle cx={93} cy={131} r={21} stroke={c.mustard} strokeWidth={3} />
          <circle cx={147} cy={131} r={21} stroke={c.mustard} strokeWidth={3} />
          <path d="M114 129 Q120 124 126 129" stroke={c.mustard} strokeWidth={3} />
        </g>
      );
    case "holly":
      return (
        <g stroke={c.ink} strokeWidth={3.5}>
          <path d="M84 82 C74 84 70 78 60 82 C62 74 58 70 62 64 C70 68 78 64 84 74Z" fill="#4f8a55" />
          <path d="M86 80 C94 86 100 82 108 88 C110 80 114 76 110 70 C102 72 94 66 86 74Z" fill="#4f8a55" />
          <circle cx={81} cy={74} r={6} fill={c.berry} />
          <circle cx={91} cy={71} r={6} fill={c.berry} />
          <circle cx={87} cy={81} r={6} fill={c.berry} />
        </g>
      );
    case "earring":
      return (
        <g stroke={c.ink} strokeWidth={3.5}>
          <circle cx={42} cy={146} r={8} fill={c.mustard} />
          <path d="M42 147 v3" />
        </g>
      );
    case "freckles":
      return <path d="M100 145 h.01 M107 149 h.01 M106 142 h.01 M133 149 h.01 M140 145 h.01 M134 142 h.01" stroke={c.boot} strokeWidth={4} opacity={0.75} />;
  }
}
