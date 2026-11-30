import { getDeps } from "@/lib/deps";
import { ActionButton } from "./ClientButtons";

export const dynamic = "force-dynamic";

export default async function RulesPage() {
  const { store } = await getDeps();
  const rules = (await store.listRuleVersions()).sort((a, b) => +b.created_at - +a.created_at);
  return (
    <main style={{ fontFamily: "system-ui", maxWidth: 960, margin: "2rem auto", padding: "0 1rem" }}>
      <h1>Reader rules</h1>
      <p>Suggestions are only proposals. Nothing changes until you approve; new events then use the latest approved version.</p>
      <ActionButton url="/api/rules/suggest" label="Find misreads" />
      <ul>
        {rules.map((r) => (
          <li key={r.id} style={{ margin: "1rem 0" }}>
            <b>{r.status}</b> · {r.created_at.toISOString()}<br />
            {r.rationale}<br />
            <small>Categories: {r.dietary_categories.join(", ")}</small>
            <pre style={{ whiteSpace: "pre-wrap" }}>{r.prompt}</pre>
            {r.status === "suggested" && (<><ActionButton url={`/api/rules/${r.id}/approve`} label="Approve" /> <ActionButton url={`/api/rules/${r.id}/reject`} label="Reject" /></>)}
          </li>
        ))}
      </ul>
    </main>
  );
}
