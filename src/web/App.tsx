import { nightReport } from "../../fixtures/night-report.ts";

/** Placeholder until the scene, onboarding and morning note are wired in (T17). */
export function App() {
  return (
    <main>
      <h1>Elf on the Shell</h1>
      <p>{nightReport.greeting}</p>
      <ul>{nightReport.chores.map((c) => <li key={c.chore}>{c.plain}</li>)}</ul>
    </main>
  );
}
