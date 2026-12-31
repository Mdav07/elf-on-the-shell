import type { FormEvent, ReactNode } from "react";
import { RULE_PRESETS } from "../../shared/rule-presets.ts";
import { TRUST_LEVELS, type TrustLevel } from "../../shared/types.ts";
import { ElfMaker } from "../adopt/index.ts";
import { Button, Letter, Tag } from "../theme";
import { Portrait, RuleArt } from "./art.tsx";
import type { Flow, FlowEvent } from "./flow.ts";
import { FREE_TEXT_MAX } from "./rules.ts";

export interface PageProps {
  flow: Flow;
  send: (event: FlowEvent) => void;
}

const onSubmit = (run: () => void) => (event: FormEvent) => {
  event.preventDefault();
  run();
};

const Actions = ({ children }: { children: ReactNode }) => <div className="ob-actions">{children}</div>;

export function MeetPage({ send }: PageProps) {
  return <Actions><Button onClick={() => send({ type: "next" })}>Come on in</Button></Actions>;
}

export function AdoptPage({ flow, send }: PageProps) {
  return (
    <div className="ob-form">
      <div className="ob-body">
        <ElfMaker
          value={flow.elf} notice="One shared house: the newest elf moves in."
          onChange={(elf) => send({ type: "elf", elf })}
          onSkip={(elf) => { send({ type: "elf", elf }); send({ type: "next" }); }}
        />
      </div>
      <Actions>
        <Button tone="plain" onClick={() => send({ type: "back" })}>Back</Button>
        <Button onClick={() => send({ type: "next" })}>Next</Button>
      </Actions>
    </div>
  );
}

/** `may` is the full story behind the short `line`. Both must stay true to src/server/gate. */
export const TRUST_COPY: Record<TrustLevel, { name: string; line: string; may: string }> = {
  watch: { name: "Watch", line: "Only suggests.", may: "Only suggests. Changes nothing." },
  helper: {
    name: "Helper", line: "Does what can be undone. Asks about the rest.",
    may: "Does what can be undone. Asks about the rest, like messaging someone. Organizers can see when it accepts an invitation.",
  },
  trusted: {
    name: "Trusted", line: "Also sends routine replies.",
    may: "Does what Helper does, and sends two routine messages without asking: a polite no to invitations your rules turn away, and a set reminder about a signup sheet. Sent messages can't be undone.",
  },
};

export function TrustPage({ flow, send }: PageProps) {
  return (
    <form className="ob-form" onSubmit={onSubmit(() => send({ type: "next" }))}>
      <div className="ob-body">
        <fieldset className="ob-levels">
          <legend className="sr-only">Trust level</legend>
          {TRUST_LEVELS.map((level) => (
            <label key={level} className="ob-level" data-level={level}>
              <span className="ob-frame"><Portrait level={level} /></span>
              <input
                type="radio" name="trust-level" value={level} checked={flow.trustLevel === level}
                aria-labelledby={`ob-${level}`} aria-describedby={`ob-${level}-may`}
                onChange={() => send({ type: "trust", level })}
              />
              <span className="ob-level__words">
                <strong id={`ob-${level}`}>{TRUST_COPY[level].name}</strong>
                <span>{TRUST_COPY[level].line}</span>
              </span>
              <span id={`ob-${level}-may`} hidden>{TRUST_COPY[level].may}</span>
            </label>
          ))}
        </fieldset>
        <details className="ob-always">
          <summary>Big or private things? I always ask first.</summary>
          <dl>
            {TRUST_LEVELS.map((level) => (
              <div key={level}><dt>{TRUST_COPY[level].name}</dt><dd>{TRUST_COPY[level].may}</dd></div>
            ))}
          </dl>
          <h3>Whatever you pick, I never do these without asking</h3>
          <ul>
            <li>Delete anything for good, or merge code</li>
            <li>Touch anything medical, legal, financial or about exams</li>
            <li>Send a message in my own words</li>
            <li>Act when I'm not sure, your rules clash, I don't know the sender, or there is far more to change than usual</li>
          </ul>
          <p>If you don't answer, I don't do it.</p>
        </details>
      </div>
      <Actions>
        <Button tone="plain" onClick={() => send({ type: "back" })}>Back</Button>
        <Button type="submit">Next</Button>
      </Actions>
    </form>
  );
}

export function RulesPage({ flow, send, allowFreeText, onRead }: PageProps & { allowFreeText: boolean; onRead: () => void }) {
  return (
    <form className="ob-form" onSubmit={onSubmit(onRead)}>
      <div className="ob-body">
        <fieldset className="ob-rules" aria-describedby="ob-unsure">
          <legend className="sr-only">Calendar rules</legend>
          {RULE_PRESETS.map((rule) => (
            <label key={rule.id} className="ob-rule">
              <input
                type="checkbox" checked={flow.pickedIds.includes(rule.id)}
                aria-labelledby={`ob-rule-${rule.id}`} aria-describedby={`ob-rule-${rule.id}-text`}
                onChange={() => send({ type: "toggle-rule", id: rule.id })}
              />
              <RuleArt id={rule.id} />
              <span id={`ob-rule-${rule.id}`}>{rule.label}</span>
              <span id={`ob-rule-${rule.id}-text`} hidden>{rule.text}</span>
            </label>
          ))}
        </fieldset>
        {allowFreeText && (
          <div className="ob-own">
            <label htmlFor="ob-own-rules">Your own, one per line</label>
            <textarea
              id="ob-own-rules" rows={2} maxLength={FREE_TEXT_MAX} value={flow.freeText}
              onChange={(event) => send({ type: "free-text", text: event.target.value })}
            />
          </div>
        )}
        <p id="ob-unsure" className="ob-small">Rules clash, or none fits? I'll ask.</p>
        <div role="alert">{flow.needsRule && <p className="ob-problem">Pick at least one.</p>}</div>
      </div>
      <Actions>
        <Button tone="plain" onClick={() => send({ type: "back" })}>Back</Button>
        <Button type="submit">Next</Button>
      </Actions>
    </form>
  );
}

export function ConfirmPage({ flow, send, onRead, onConfirm }: PageProps & { onRead: () => void; onConfirm: () => void }) {
  const { reading, saving } = flow;
  const busy = saving.status === "busy";
  // aria-disabled, not disabled, so the pressed button keeps keyboard focus.
  const change = <Button tone="plain" aria-disabled={busy} onClick={() => send({ type: "back" })}>Change</Button>;

  if (reading?.status === "failed") {
    return (
      <div className="ob-form">
        <div className="ob-body"><p className="ob-problem">{reading.error}</p></div>
        <Actions>{change}<Button onClick={onRead}>Try again</Button></Actions>
      </div>
    );
  }
  if (reading?.status !== "ready") return <Actions>{change}</Actions>;
  return (
    <div className="ob-form">
      <div className="ob-body">
        <Letter className="ob-letter" aria-label="How I read your rules">
          <ul>{reading.rules.interpretation.map((line, i) => <li key={i}>{line}</li>)}</ul>
          <Tag color="mustard"><span className="sr-only">Trust level: </span>{TRUST_COPY[flow.trustLevel].name}</Tag>
        </Letter>
        <div role="alert">{saving.status === "failed" && <p className="ob-problem">{saving.error}</p>}</div>
      </div>
      <Actions>
        {change}
        <Button tone="yes" aria-disabled={busy} onClick={onConfirm}>
          {busy ? "Saving…" : saving.status === "failed" ? "Try again" : "Yes!"}
        </Button>
      </Actions>
    </div>
  );
}
