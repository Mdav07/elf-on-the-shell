import type { ComponentPropsWithoutRef, ReactNode } from "react";
import { palette as c } from "./palette";
import "./theme.css";

const join = (...names: (string | undefined)[]) => names.filter(Boolean).join(" ");

export interface ButtonProps extends ComponentPropsWithoutRef<"button"> {
  tone?: "main" | "yes" | "no" | "plain";
}

export function Button({ tone = "main", type = "button", className, ...rest }: ButtonProps) {
  return <button type={type} data-tone={tone} className={join("t-button", className)} {...rest} />;
}

export function Card({ className, ...rest }: ComponentPropsWithoutRef<"div">) {
  return <div className={join("t-card", className)} {...rest} />;
}

/** Letter paper with a candy-cane border. */
export function Letter({ className, children, ...rest }: ComponentPropsWithoutRef<"article">) {
  return (
    <article className={join("t-letter", className)} {...rest}>
      <div className="t-letter__sheet">{children}</div>
    </article>
  );
}

export interface BubbleProps extends ComponentPropsWithoutRef<"div"> {
  tail?: "left" | "right";
}

export function Bubble({ tail = "left", className, children, ...rest }: BubbleProps) {
  return (
    <div className={join("t-bubble", className)} data-tail={tail} {...rest}>
      {children}
      <svg className="t-bubble__tail" viewBox="0 0 30 24" aria-hidden="true">
        <path d="M3 0 C4 10 2 17 -4 22 C10 21 21 13 25 0Z" fill={c.white} />
        <path d="M3 1.5 C4 10 2 17 -4 22 C10 21 21 13 25 1.5" fill="none" stroke={c.ink} strokeWidth={3} strokeLinejoin="round" />
      </svg>
    </div>
  );
}

export function Tag({ color = "sky", children }: { color?: keyof typeof c; children: ReactNode }) {
  return <span className="t-tag" style={{ background: c[color] }}>{children}</span>;
}

/** Wax seal stamped with the elf's hat. Decorative. */
export function WaxSeal({ size = 76 }: { size?: number }) {
  return (
    <svg className="t-seal" viewBox="0 0 80 80" width={size} height={size} aria-hidden="true" strokeLinejoin="round" strokeLinecap="round">
      <path
        d="M40 4 C49 2 54 9 61 12 C70 16 76 22 75 32 C74 40 78 46 73 55 C69 64 61 65 54 71 C46 78 37 76 29 73 C20 71 12 68 8 58 C5 50 3 44 5 35 C6 25 11 19 19 13 C26 8 31 6 40 4Z"
        fill={c.berry} stroke={c.ink} strokeWidth={4}
      />
      <circle cx={40} cy={40} r={24} fill={c.berryDark} />
      <path d="M26 46 C26 32 33 25 43 25 C52 25 57 33 57 40 C53 36 50 36 49 38 L50 46Z" fill={c.blush} />
      <rect x={22} y={44} width={32} height={8} rx={4} fill={c.blush} />
      <circle cx={57} cy={43} r={4.5} fill={c.blush} />
      <path d="M15 28 C18 21 23 17 29 15" stroke={c.white} strokeWidth={3.5} opacity={0.6} fill="none" />
    </svg>
  );
}
