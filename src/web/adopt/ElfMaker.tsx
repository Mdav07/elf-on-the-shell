import { useId, useState, type ReactNode } from "react";
import {
  ACCESSORIES, DEFAULT_ELF, drawNames, ELF_NAMES, HAIRS, isListedName, MAX_ELF_NAME, OUTFITS, parseElfName, shuffleLook, SKINS,
  type ElfLook, type ElfProfile,
} from "../../shared/elf.ts";
import { Elf, type ElfPose } from "../elf/index.ts";
import { Button, Letter, WaxSeal } from "../theme/index.ts";
import { Doll, Hat, Portrait, Yarn } from "./Goods.tsx";
import "./adopt.css";

export interface ElfMakerProps {
  value: ElfProfile;
  /** Only ever called with a complete, usable elf. */
  onChange: (elf: ElfProfile) => void;
  /** Lets people write their own name. Keep it off in the public demo, where the server refuses such names. */
  allowCustomName?: boolean;
  /** One short line about whose elf this is, such as who sees it. */
  notice?: string;
  /** Shows a button that goes on with the default elf in one click. */
  onSkip?: (elf: ElfProfile) => void;
}

const NAMES_SHOWN = 5;
const words = (id: string) => (id === "none" ? "Nothing" : id[0]!.toUpperCase() + id.slice(1));
const describe = (l: ElfLook) => `${l.outfit} outfit, ${l.skin} skin, ${l.hair} hair${l.accessory === "none" ? "" : `, ${l.accessory}`}`;

export function ElfMaker({ value, onChange, allowCustomName = false, notice, onSkip }: ElfMakerProps) {
  const { look, name } = value;
  // The elf moves only as the direct result of a choice: one hop, then still again.
  const [hop, setHop] = useState<{ count: number; pose: ElfPose }>({ count: 0, pose: "idle" });
  const [said, setSaid] = useState("");

  const change = (next: ElfProfile, pose: ElfPose, say = "") => {
    setHop(({ count }) => ({ count: count + 1, pose }));
    setSaid(say);
    onChange(next);
  };
  const choose = (part: Partial<ElfLook>) => change({ ...value, look: { ...look, ...part } }, "idle");
  const surprise = () => {
    const next = shuffleLook(look);
    change({ ...value, look: next }, "caught", `Now wearing: ${describe(next)}.`);
  };

  return (
    <div className="adopt">
      <div className="adopt__shop">
        <div className="adopt__window">
          <div className="adopt__awning" aria-hidden="true">{Array.from({ length: 10 }, (_, i) => <i key={i} />)}</div>
          <div className="adopt__stand" key={hop.count} data-hop={hop.count > 0 || undefined}>
            <Elf pose={hop.pose} look={look} size="100%" label={`${name}, an elf: ${describe(look)}`} />
          </div>
          <div className="adopt__counter">
            <p className="adopt__nametag">{name}</p>
            <Button className="adopt__surprise" onClick={surprise} aria-label="Surprise me with a random look">Surprise me</Button>
          </div>
          <p className="adopt__sr" role="status">{said}</p>
        </div>

        <div className="adopt__shelves">
          <Shelf title="Outfit" options={OUTFITS} value={look.outfit} onPick={(outfit) => choose({ outfit })} draw={(outfit) => <Hat outfit={outfit} />} />
          <Shelf title="Skin" options={SKINS} value={look.skin} onPick={(skin) => choose({ skin })} draw={(skin) => <Doll skin={skin} />} />
          <Shelf title="Hair" options={HAIRS} value={look.hair} onPick={(hair) => choose({ hair })} draw={(hair) => <Yarn hair={hair} />} />
          <Shelf title="Extra" options={ACCESSORIES} value={look.accessory} onPick={(accessory) => choose({ accessory })} draw={(accessory) => <Portrait look={{ ...look, accessory }} />} />
        </div>
      </div>

      <Letter className="adopt__papers">
        <Names name={name} allowCustomName={allowCustomName} onPick={(next) => change({ ...value, name: next }, "proud")} onDraw={setSaid} />
        <WaxSeal size={64} />
      </Letter>

      {notice && <p className="adopt__notice">{notice}</p>}
      {onSkip && (
        <Button
          tone="plain" className="adopt__skip" aria-label={`I'll take ${DEFAULT_ELF.name}. Skips choosing and keeps the usual elf.`}
          onClick={() => { onChange(DEFAULT_ELF); onSkip(DEFAULT_ELF); }}
        >
          I'll take {DEFAULT_ELF.name}
        </Button>
      )}
    </div>
  );
}

interface ShelfProps<T extends string> {
  title: string;
  options: readonly T[];
  value: T;
  onPick: (id: T) => void;
  draw: (id: T) => ReactNode;
}

function Shelf<T extends string>({ title, options, value, onPick, draw }: ShelfProps<T>) {
  const group = useId();
  return (
    <fieldset className="adopt__shelf">
      <legend>{title}</legend>
      <div className="adopt__row">
        {options.map((id) => (
          <label key={id} className="adopt__item">
            <input type="radio" name={group} value={id} checked={id === value} onChange={() => onPick(id)} />
            <span className="adopt__good">{draw(id)}</span>
            <span className="adopt__price">{words(id)}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

interface NamesProps {
  name: string;
  allowCustomName: boolean;
  onPick: (name: string) => void;
  onDraw: (said: string) => void;
}

function Names({ name, allowCustomName, onPick, onDraw }: NamesProps) {
  const group = useId();
  const [drawn, setDrawn] = useState<string[]>(() => ELF_NAMES.slice(0, NAMES_SHOWN));
  // The chosen name always has a tag, even when it came from somewhere else.
  const tags = drawn.includes(name) || !isListedName(name) ? drawn : [name, ...drawn.slice(0, NAMES_SHOWN - 1)];
  const [draft, setDraft] = useState(isListedName(name) ? "" : name);
  const unusable = draft.trim() !== "" && parseElfName(draft) === null;

  const drawMore = () => {
    const kept = tags.includes(name) ? [name] : [];
    const fresh = drawNames(NAMES_SHOWN - kept.length, tags);
    setDrawn([...kept, ...fresh]);
    onDraw(`New names: ${fresh.join(", ")}.`);
  };

  return (
    <>
      <fieldset className="adopt__names">
        <legend>Name your elf</legend>
        <div className="adopt__tags">
          {tags.map((n) => (
            <label key={n} className="adopt__tag">
              <input type="radio" name={group} value={n} checked={n === name} onChange={() => { setDraft(""); onPick(n); }} />
              <span>{n}</span>
            </label>
          ))}
          <button type="button" className="adopt__more" onClick={drawMore}>More names</button>
        </div>
      </fieldset>
      {allowCustomName && (
        <label className="adopt__own">
          <span>Or write one</span>
          <input
            type="text" value={draft} maxLength={MAX_ELF_NAME} autoComplete="off" aria-invalid={unusable} aria-describedby={`${group}-help`}
            onChange={(e) => {
              setDraft(e.target.value);
              const usable = parseElfName(e.target.value);
              if (usable) onPick(usable);
            }}
          />
          <small id={`${group}-help`} role="status">{unusable && "Letters only, please."}</small>
        </label>
      )}
    </>
  );
}
