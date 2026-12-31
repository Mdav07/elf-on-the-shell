/** The things standing on the shop's shelves. All decorative: each one has a text label beside it. */
import type { ElfLook } from "../../shared/elf.ts";
import { Elf, HAIR_COLORS, OUTFIT_COLORS, SKIN_COLORS } from "../elf/index.ts";
import { palette as c } from "../theme/index.ts";

const art = { fill: "none", strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true } as const;
const line = { stroke: c.ink, strokeWidth: 3.5 };

const CONE = "M16 60 C17 36 28 14 44 12 C60 11 68 24 70 38 C64 40 60 36 56 32 C60 42 63 50 64 60Z";

export function Hat({ outfit }: { outfit: ElfLook["outfit"] }) {
  const [main, , stripe] = OUTFIT_COLORS[outfit];
  return (
    <svg viewBox="0 0 80 80" {...art}>
      <path d={CONE} fill={main} />
      <path d="M20 47 Q38 36 58 45 M29 27 Q44 24 54 33" stroke={stripe} strokeWidth={6} strokeLinecap="butt" />
      <path d={CONE} {...line} />
      <circle cx={70} cy={43} r={7} fill={c.paper} {...line} />
      <rect x={10} y={58} width={60} height={16} rx={8} fill={c.mustard} {...line} />
      <path d="M22 63 v6 M34 63 v6 M46 63 v6 M58 63 v6" stroke={c.mustardDark} strokeWidth={3} />
    </svg>
  );
}

export function Doll({ skin }: { skin: ElfLook["skin"] }) {
  const [main, , pink] = SKIN_COLORS[skin];
  return (
    <svg viewBox="0 0 80 80" {...art}>
      <path d="M22 40 C14 32 8 31 2 33 C4 44 12 53 24 54Z M58 40 C66 32 72 31 78 33 C76 44 68 53 56 54Z" fill={main} {...line} />
      <path d="M40 18 C56 18 65 30 65 46 C65 63 54 74 40 74 C26 74 15 63 15 46 C15 30 24 18 40 18Z" fill={main} {...line} />
      <ellipse cx={24} cy={56} rx={5} ry={3.5} fill={pink} />
      <ellipse cx={56} cy={56} rx={5} ry={3.5} fill={pink} />
      <ellipse cx={30} cy={46} rx={4.5} ry={6} fill={c.ink} />
      <ellipse cx={50} cy={46} rx={4.5} ry={6} fill={c.ink} />
      <path d="M28.5 43.5 h.01 M48.5 43.5 h.01" stroke={c.white} strokeWidth={4} />
      <path d="M35 59 Q40 63 45 59" {...line} />
    </svg>
  );
}

export function Yarn({ hair }: { hair: ElfLook["hair"] }) {
  const [main, strand] = HAIR_COLORS[hair];
  return (
    <svg viewBox="0 0 80 80" {...art}>
      <path d="M58 66 C64 74 72 73 75 66" stroke={c.ink} strokeWidth={9} />
      <path d="M58 66 C64 74 72 73 75 66" stroke={main} strokeWidth={3.5} />
      <circle cx={38} cy={46} r={28} fill={main} {...line} />
      <path d="M14 38 C26 26 46 24 60 34 M12 48 C26 34 50 34 64 47 M16 60 C28 46 48 46 60 60" stroke={strand} strokeWidth={3} opacity={0.75} />
      <path d="M30 21 C22 34 22 54 32 71 M42 21 C36 32 36 38 38 40" stroke={strand} strokeWidth={3} opacity={0.75} />
    </svg>
  );
}

/** The elf's own face, so freckles and earrings show as they will look. */
export function Portrait({ look }: { look: ElfLook }) {
  return (
    <svg className="adopt__portrait" viewBox="16 44 208 160" {...art}>
      <Elf look={look} label="" at={{ x: 0, y: 0, width: 240 }} />
    </svg>
  );
}
