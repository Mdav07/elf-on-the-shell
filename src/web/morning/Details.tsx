import type { Evidence, ReportedAction } from "../../shared/types";
import { payloadDetails, safeLink } from "./note";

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
      {children} <span className="m-host">({link.host}, opens in a new tab)</span>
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

export function EvidenceList({ evidence }: { evidence: Evidence[] }) {
  const rest = evidence.slice(SHOWN);
  if (!evidence.length) return <p className="m-small">I have no proof to show for this one.</p>;
  return (
    <div className="m-small">
      <p>What I saw:</p>
      <EvidenceItems items={evidence.slice(0, SHOWN)} />
      {rest.length > 0 && <details><summary>{rest.length} more</summary><EvidenceItems items={rest} /></details>}
    </div>
  );
}

/** The exact words or files involved, when the plain sentence can't hold them all. */
export function ExactWords({ item }: { item: ReportedAction }) {
  const details = payloadDetails(item.action.payload);
  if (!details.length) return null;
  return (
    <dl className="m-words">
      {details.map((d, i) => <div key={i}><dt>{d.label}</dt><dd>{d.text}</dd></div>)}
    </dl>
  );
}
