import type { ActionPayload, Evidence, ReportedAction } from "../../shared/types";
import { freshEvidence, payloadDetails, safeLink, SAMPLE_HOST } from "./note";

const EVIDENCE_NAMES: Record<Evidence["type"], string> = {
  email: "Email", file: "File", event: "Event", task: "To-do", sheet: "Sheet", issue: "Issue", "test-run": "Test run", rule: "Your rule",
};
const SHOWN = 3;

/** Text from outside, linked only when the address is a plain web one. */
export function OutsideLink({ url, children }: { url?: string | undefined; children: string }) {
  const link = safeLink(url);
  if (!link) return <>{children}</>;
  return (
    <a href={link.href} target="_blank" rel="noopener noreferrer">
      {children} {link.host !== SAMPLE_HOST && <span className="m-host">({link.host})</span>}<span className="m-hidden"> ({link.host === SAMPLE_HOST && `${SAMPLE_HOST}, `}opens in a new tab)</span>
    </a>
  );
}

function EvidenceItems({ items }: { items: Evidence[] }) {
  return (
    <ul className="m-evidence">
      {items.map((e, i) => (
        <li key={i}><b>{EVIDENCE_NAMES[e.type]}:</b> <OutsideLink url={e.url}>{e.summary}</OutsideLink></li>
      ))}
    </ul>
  );
}

export function EvidenceList({ action }: { action: ReportedAction["action"] }) {
  if (!action.evidence.length) return <p>I have no proof to show for this one.</p>;
  const evidence = freshEvidence(action);
  if (!evidence.length) return null;
  const rest = evidence.slice(SHOWN);
  return (
    <div>
      <p>What I saw:</p>
      <EvidenceItems items={evidence.slice(0, SHOWN)} />
      {rest.length > 0 && <details><summary>{rest.length} more</summary><EvidenceItems items={rest} /></details>}
    </div>
  );
}

/** The exact words or files involved, when the plain sentence can't hold them all. */
export function ExactWords({ payload }: { payload: ActionPayload }) {
  const details = payloadDetails(payload);
  if (!details.length) return null;
  return (
    <dl className="m-words">
      {details.map((d, i) => <div key={i}><dt>{d.label}</dt><dd>{d.text}</dd></div>)}
    </dl>
  );
}
