import { useState, type FormEvent, type ReactNode } from "react";
import { CUSTOM_ANSWERS, CUSTOM_EVENTS, RULE_PRESETS } from "../../shared/rule-presets.ts";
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

/** A copy with real accounts is already home, and nothing in it is pretend. */
export function MeetPage({ send, sampleData, onTakeHome }: PageProps & { sampleData: boolean; onTakeHome: () => void }) {
  if (!sampleData) return <Actions><Button onClick={() => send({ type: "next" })}>Come on in</Button></Actions>;
  return (
    <Actions>
      <Button tone="plain" className="ob-choice" onClick={onTakeHome}>Take me home<small>with your stuff</small></Button>
      <Button className="ob-choice" onClick={() => send({ type: "next" })}>Come on in<small>with pretend stuff</small></Button>
    </Actions>
  );
}

export const REPO_URL = "https://github.com/Mdav07/elf-on-the-shell";
export const CALENDAR_STEPS_URL = `${REPO_URL}#add-your-google-calendar`;
const COMMANDS = ["fly auth login", "ELF_REPO=you/your-repo scripts/deploy/deploy.sh"] as const;
/** Leaves out the deploy: pasted, it would run at once, before anything is plugged in and with a made-up repo name. */
const FIRST_COMMANDS = [`git clone ${REPO_URL}`, "cd elf-on-the-shell", COMMANDS[0]].join("\n");

/** How to run your own copy. Must stay true to "Get your own elf" in README.md. */
export function TakeHomePage({ onBack, onTry }: { onBack: () => void; onTry: () => void }) {
  const [copied, setCopied] = useState<"no" | "yes" | "failed">("no");
  const link = (href: string, words: string) => <a href={href} target="_blank" rel="noopener noreferrer">{words}<span className="sr-only"> (opens in a new tab)</span></a>;
  const copy = async () => {
    try { await navigator.clipboard.writeText(FIRST_COMMANDS); setCopied("yes"); } catch { setCopied("failed"); }
  };
  return (
    <div className="ob-form">
      <div className="ob-body">
        <Letter className="ob-letter ob-home" aria-label="How to get your own elf">
          <ol>
            <li><span><b>Copy</b> {link(REPO_URL, "my house")}.</span></li>
            <li><span><b>Sign in</b> to Fly. <code>{COMMANDS[0]}</code></span></li>
            <li><span><b>Plug in</b> {link("https://fly.io/dashboard", "your GitHub and Claude")}.</span></li>
            <li><span><b>Wake me.</b> <code>{COMMANDS[1]}</code></span></li>
          </ol>
          <p className="ob-home__more">
            <Button tone="plain" onClick={() => void copy()}>{copied === "yes" ? "Copied!" : "Copy steps 1 and 2"}</Button>
            {link(`${REPO_URL}#get-your-own-elf`, "Every step")}
          </p>
          <span role="status" className={copied === "failed" ? undefined : "sr-only"}>{copied === "yes" ? "Copied" : copied === "failed" ? "I couldn't copy. They're all in Every step." : ""}</span>
          <p className="ob-home__note">Optional: your {link(CALENDAR_STEPS_URL, "real Google Calendar")} and Todoist. No mail yet. Fly, Claude and Composio may charge you.</p>
        </Letter>
      </div>
      <Actions>
        <Button tone="plain" onClick={onBack}>Back</Button>
        <Button onClick={onTry}>Try here</Button>
      </Actions>
    </div>
  );
}

export function AdoptPage({ flow, send }: PageProps) {
  return (
    <div className="ob-form">
      <div className="ob-body">
        <ElfMaker
          value={flow.elf}
          onChange={(elf) => send({ type: "elf", elf })}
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
    name: "Helper", line: "Does what can be undone. Else, asks.",
    may: "Does what can be undone. Asks about the rest, like messaging someone. Organizers can see when it accepts an invitation.",
  },
  trusted: {
    name: "Trusted", line: "Also sends routine replies.",
    may: "Does what Helper does, and sends one routine message without asking: a polite no to invitations your rules turn away. Sent messages can't be undone.",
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
          <summary>Big or private? I always ask.</summary>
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

/** Two lists that read as one sentence, such as "Say no to" "Fridays". */
function RuleMaker({ flow: { custom }, send }: PageProps) {
  let next = 0;
  return (
    <div className="ob-maker" role="group" aria-label="Your own rule">
      <select aria-label="What I should do" value={custom.answer} onChange={(e) => send({ type: "custom", custom: { ...custom, answer: Number(e.target.value) } })}>
        {CUSTOM_ANSWERS.map((answer, i) => <option key={answer.label} value={i}>{answer.label}</option>)}
      </select>
      <select aria-label="Which events" value={custom.event} onChange={(e) => send({ type: "custom", custom: { ...custom, event: Number(e.target.value) } })}>
        {CUSTOM_EVENTS.map(({ group, options }) => (
          <optgroup key={group} label={group}>
            {options.map((option) => <option key={option.label} value={next++}>{option.label}</option>)}
          </optgroup>
        ))}
      </select>
    </div>
  );
}

export function RulesPage({ flow, send, allowFreeText, onRead }: PageProps & { allowFreeText: boolean; onRead: () => void }) {
  return (
    <form className="ob-form" onSubmit={onSubmit(onRead)}>
      <div className="ob-body">
        <fieldset className="ob-rules">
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
          <label className="ob-rule">
            <input type="checkbox" checked={flow.customOn} aria-labelledby="ob-rule-custom" onChange={() => send({ type: "toggle-custom" })} />
            <RuleArt id="custom" />
            <span id="ob-rule-custom">Make your own</span>
          </label>
        </fieldset>
        {flow.customOn && <RuleMaker flow={flow} send={send} />}
        {allowFreeText && (
          <div className="ob-own">
            <label htmlFor="ob-own-rules">Your own, one per line</label>
            <textarea
              id="ob-own-rules" rows={2} maxLength={FREE_TEXT_MAX} value={flow.freeText}
              onChange={(event) => send({ type: "free-text", text: event.target.value })}
            />
          </div>
        )}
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
