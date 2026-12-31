import type { FormEvent, ReactNode, Ref } from "react";
import { RULE_PRESETS } from "../../shared/rule-presets.ts";
import { TRUST_LEVELS, type TrustLevel } from "../../shared/types.ts";
import { Button, Letter } from "../theme";
import type { Flow, FlowEvent } from "./flow.ts";
import { FREE_TEXT_MAX } from "./rules.ts";

export interface PageProps {
  flow: Flow;
  send: (event: FlowEvent) => void;
  headingRef: Ref<HTMLHeadingElement>;
}

function Heading({ headingRef, children }: { headingRef: PageProps["headingRef"]; children: ReactNode }) {
  return <h1 ref={headingRef} tabIndex={-1} className="ob-heading">{children}</h1>;
}

const onSubmit = (run: () => void) => (event: FormEvent) => {
  event.preventDefault();
  run();
};

export function MeetPage({ send, headingRef }: PageProps) {
  return (
    <>
      <Heading headingRef={headingRef}>There is an elf in the house</Heading>
      <p className="ob-lead">It handles your life admin while you sleep: the small stuff that piles up, like a double-booked afternoon or a to-do you finished weeks ago.</p>
      <p>In the morning it leaves a note saying exactly what it did, and asks about anything it wasn't sure of.</p>
      <p className="ob-aside">It only moves when you aren't looking. Switch to another tab, then come back.</p>
      <div className="ob-actions"><Button onClick={() => send({ type: "next" })}>Let it stay</Button></div>
    </>
  );
}

/** Must stay true to src/server/gate. */
export const TRUST_COPY: Record<TrustLevel, { name: string; may: string }> = {
  watch: { name: "Watch", may: "Only suggests. It changes nothing." },
  helper: { name: "Helper", may: "Does things that can be undone. Asks first about everything else, like messaging someone." },
  trusted: {
    name: "Trusted",
    may: "Does what Helper does, and also sends routine messages without asking: a polite no to invitations your rules turn away, or a set reminder about a signup sheet. Sent messages can't be undone.",
  },
};

export function TrustPage({ flow, send, headingRef }: PageProps) {
  return (
    <form onSubmit={onSubmit(() => send({ type: "next" }))}>
      <Heading headingRef={headingRef}>How much may the elf do on its own?</Heading>
      <fieldset className="ob-trust">
        <legend className="ob-sr">Trust level</legend>
        {TRUST_LEVELS.map((level) => (
          <label key={level} className="ob-level" data-level={level}>
            <input
              type="radio" name="trust-level" value={level} checked={flow.trustLevel === level}
              aria-labelledby={`ob-${level}-name`} aria-describedby={`ob-${level}-may`}
              onChange={() => send({ type: "trust", level })}
            />
            <span>
              <span id={`ob-${level}-name`} className="ob-level__name">{TRUST_COPY[level].name}</span>
              <span id={`ob-${level}-may`} className="ob-level__may">{TRUST_COPY[level].may}</span>
            </span>
          </label>
        ))}
      </fieldset>
      <section className="ob-always" aria-labelledby="ob-always">
        <h2 id="ob-always">Whatever you pick, it never does these without asking</h2>
        <ul>
          <li>Delete anything for good, or merge code</li>
          <li>Touch anything medical, legal, financial or about exams</li>
          <li>Send a message in its own words</li>
          <li>Act when it isn't sure, your rules clash, it doesn't know the sender, or there is far more to change than usual</li>
        </ul>
        <p>If you don't answer, it doesn't do it.</p>
      </section>
      <div className="ob-actions">
        <Button tone="plain" onClick={() => send({ type: "back" })}>Back</Button>
        <Button type="submit">Next: invitations</Button>
      </div>
    </form>
  );
}

export function RulesPage({ flow, send, headingRef, allowFreeText, onRead }: PageProps & { allowFreeText: boolean; onRead: () => void }) {
  return (
    <form onSubmit={onSubmit(onRead)}>
      <Heading headingRef={headingRef}>Which invitations are welcome?</Heading>
      <p id="ob-rules-help">Pick as many rules as you like. If two rules clash, or none fits, the elf asks you.</p>
      <fieldset aria-describedby="ob-rules-help">
        <legend className="ob-sr">Invitation rules</legend>
        <div className="ob-tags">
          {RULE_PRESETS.map((rule) => (
            <label key={rule.id} className="ob-tag">
              <input type="checkbox" checked={flow.pickedIds.includes(rule.id)} onChange={() => send({ type: "toggle-rule", id: rule.id })} />
              <span>{rule.label} <small>{rule.text}</small></span>
            </label>
          ))}
        </div>
      </fieldset>
      {allowFreeText && (
        <div className="ob-own">
          <label htmlFor="ob-own-rules">Add your own, one per line</label>
          <textarea
            id="ob-own-rules" rows={3} maxLength={FREE_TEXT_MAX} value={flow.freeText}
            onChange={(event) => send({ type: "free-text", text: event.target.value })}
          />
        </div>
      )}
      <div role="alert">{flow.needsRule && <p className="ob-problem">Pick at least one rule first.</p>}</div>
      <div className="ob-actions">
        <Button tone="plain" onClick={() => send({ type: "back" })}>Back</Button>
        <Button type="submit">Show the elf</Button>
      </div>
    </form>
  );
}

export function ConfirmPage({ flow, send, headingRef, onRead, onConfirm }: PageProps & { onRead: () => void; onConfirm: () => void }) {
  const { reading, saving } = flow;
  const busy = saving.status === "busy";
  // aria-disabled, not disabled, so the pressed button keeps keyboard focus.
  const change = <Button tone="plain" aria-disabled={busy} onClick={() => send({ type: "back" })}>Change my rules</Button>;

  if (reading?.status === "failed") {
    return (
      <>
        <Heading headingRef={headingRef}>The elf couldn't read your rules</Heading>
        <p className="ob-problem">{reading.error}</p>
        <p>Nothing was saved, and your choices are still here.</p>
        <div className="ob-actions">{change}<Button onClick={onRead}>Try again</Button></div>
      </>
    );
  }
  if (reading?.status !== "ready") {
    return (
      <>
        <Heading headingRef={headingRef}>The elf is reading your rules</Heading>
        <p>This can take a few seconds.</p>
        <div className="ob-waiting" aria-hidden="true"><i /><i /><i /></div>
        <div className="ob-actions">{change}</div>
      </>
    );
  }
  return (
    <>
      <Heading headingRef={headingRef}>Did the elf get this right?</Heading>
      <p>You asked for: {reading.text.split("\n").join("; ")}.</p>
      <Letter className="ob-letter" aria-labelledby="ob-understood">
        <h2 id="ob-understood">What the elf understood</h2>
        <ul>{reading.rules.interpretation.map((line, i) => <li key={i}>{line}</li>)}</ul>
      </Letter>
      <p>Trust level: <strong>{TRUST_COPY[flow.trustLevel].name}</strong></p>
      <div role="alert">
        {saving.status === "failed" && <p className="ob-problem">{saving.error} Your choices are still here.</p>}
      </div>
      <div className="ob-actions">
        {change}
        <Button tone="yes" aria-disabled={busy} onClick={onConfirm}>
          {busy ? "Saving…" : saving.status === "failed" ? "Try again" : "Yes, that's right"}
        </Button>
      </div>
    </>
  );
}

export function DonePage({ headingRef }: Pick<PageProps, "headingRef">) {
  return (
    <>
      <Heading headingRef={headingRef}>The elf is ready</Heading>
      <p className="ob-lead">Your trust level and rules are saved.</p>
    </>
  );
}
