import { useContext, useId, type CSSProperties, type ReactNode } from "react";
import { palette as c } from "../theme/palette";
import { ArmSleeve, Leg, Mitten, Torso } from "./Body";
import { Accessory, Ears, Face, HatPiece } from "./Head";
import { CheckCard, Clipboard, Cookie, Pencil, Sparkles, SweatDrops } from "./Props";
import { ElfLookContext, lookStyle, type ElfLook } from "./look";
import { ELF_LEDGE_Y, ELF_VIEWBOX, POSES, SHEEPISH, type ElfPose } from "./poses";
import "./elf.css";

export interface ElfProps {
  pose?: ElfPose;
  /** Colors and accessory. Defaults to the look set by ElfLookContext. */
  look?: ElfLook;
  /** Rendered width; any CSS length. Height follows. */
  size?: number | string;
  /** Place the elf inside another SVG, in that drawing's units, instead of in the page. */
  at?: { x: number; y: number; width: number };
  /** Mirror the elf. */
  flip?: boolean;
  /** Caught! A sheepish face on whatever pose this is. */
  sheepish?: boolean;
  /**
   * Breathing, blinking and hat wobble. Off by default: in the living room the elf has to be
   * perfectly still. Ignored when the viewer prefers reduced motion.
   */
  animated?: boolean;
  /** Replaces the question mark on the card in the "holding-card" pose. Drawn in a 104 x 62 box. */
  card?: ReactNode;
  /** Screen-reader description. Pass "" when nearby text already says it. */
  label?: string;
  className?: string;
  style?: CSSProperties;
}

export function Elf({
  pose = "idle",
  look: ownLook,
  size = 240,
  at,
  flip = false,
  sheepish = false,
  animated = false,
  card,
  label,
  className,
  style,
}: ElfProps) {
  const pageLook = useContext(ElfLookContext);
  const look = ownLook ?? pageLook;
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const hiding = pose === "hiding";
  const spec = sheepish ? { ...POSES[pose], ...SHEEPISH, mouth: hiding ? "none" as const : "oops" as const } : POSES[pose];
  const title = label ?? spec.label;
  const { width, height } = ELF_VIEWBOX;

  return (
    <svg
      className={["elf", animated && "elf--animated", className].filter(Boolean).join(" ")}
      data-pose={pose}
      viewBox={`0 0 ${width} ${height}`}
      {...(at && { x: at.x, y: at.y, width: at.width, height: (at.width * height) / width })}
      style={{ ...lookStyle(look), ...(!at && { width: size, height: "auto" }), overflow: "visible", ...style }}
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
      {...(title ? { role: "img", "aria-label": title } : { "aria-hidden": true })}
    >
      <defs>
        <clipPath id={`${uid}-ledge`}>
          <rect x={-60} y={-60} width={width + 120} height={ELF_LEDGE_Y + 60} />
        </clipPath>
      </defs>
      <g transform={flip ? `translate(${width} 0) scale(-1 1)` : undefined}>
        {!hiding && <ellipse cx={120} cy={283} rx={62} ry={7} fill={c.ink} opacity={0.16} />}
        {spec.legs?.map((leg) => <Leg key={leg.facing + leg.d} {...leg} />)}
        <g className="elf__upper">
          <g clipPath={hiding ? `url(#${uid}-ledge)` : undefined}>
            {!hiding && <Torso />}
            {pose !== "holding-card" && spec.arms?.map((a) => <ArmSleeve key={a.d} d={a.d} />)}
            <g transform={`rotate(${spec.headTilt} 120 162)`}>
              <Ears lift={spec.ears} />
              <Face eyes={spec.eyes} mouth={spec.mouth} brows={spec.brows} />
              <HatPiece shape={spec.hat} clipId={`${uid}-hat`} />
              {sheepish && <path d="M70 146 h12 M158 146 h12" stroke={c.berry} strokeWidth={11} opacity={0.45} />}
              <Accessory kind={look.accessory} />
            </g>
          </g>

          {pose === "working" && <Clipboard />}
          {pose === "holding-card" && (
            <>
              {spec.arms?.map((a) => <ArmSleeve key={a.d} d={a.d} />)}
              <CheckCard>{card}</CheckCard>
            </>
          )}
          {pose === "working" && <Pencil />}
          {pose === "mischief" && <Cookie />}
          {spec.arms?.map((a) => <Mitten key={a.d} at={a.hand} thumb={a.thumb} open={a.open} />)}
          {hiding && (
            <>
              <Mitten at={[56, ELF_LEDGE_Y]} thumb={0} over />
              <Mitten at={[184, ELF_LEDGE_Y]} thumb={180} over />
            </>
          )}
          {pose === "proud" && <Sparkles />}
          {(pose === "caught" || sheepish) && <SweatDrops />}
        </g>
      </g>
    </svg>
  );
}
