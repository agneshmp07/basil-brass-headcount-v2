import { cookies } from "next/headers";
import type { CSSProperties, ReactNode } from "react";
import { getDeps } from "@/lib/deps";
import { attentionItems, eventRow, type Attention } from "@/lib/dashboard/summary";
import { DASH_COOKIE, isSignedIn } from "@/lib/dashboard/session";

export const dynamic = "force-dynamic";
export const metadata = { title: "Dashboard · Basil & Brass Headcount" };

const C = { ink: "#1C2321", muted: "#5B6460", body: "#3F4744", line: "#E4E1D8", soft: "#EEEBE3", bg: "#F6F5F0", brand: "#2F5D50", brandSoft: "#E2EFE9" };
const card: CSSProperties = { background: "#fff", border: `1px solid ${C.line}`, borderRadius: 14, padding: 20 };
const h2: CSSProperties = { margin: 0, fontSize: 20, fontWeight: 600 };
const pill = (bg: string, fg: string): CSSProperties => ({ display: "inline-block", padding: "3px 10px", borderRadius: 99, fontSize: 12, fontWeight: 600, background: bg, color: fg });
const btn: CSSProperties = { minHeight: 44, padding: "0 18px", borderRadius: 10, border: 0, background: C.brand, color: "#fff", font: "inherit", fontWeight: 600, cursor: "pointer" };
const ATT: Record<Attention["kind"], { label: string; bg: string; fg: string }> = {
  escalation: { label: "Escalation", bg: "#FBE9D9", fg: "#8A3B12" },
  delivery: { label: "Email not delivered", bg: "#FFF1CC", fg: "#6B4A00" },
  unmatched: { label: "Unmatched reply", bg: "#E6EEF6", fg: "#2B5C8A" },
};
const time = (d: Date) => d.toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });
const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);

/** Breaks out of the narrow root layout so the dashboard can use the full width. */
function Shell({ children }: { children: ReactNode }) {
  return (
    <div style={{ position: "relative", left: "50%", transform: "translateX(-50%)", width: "min(1240px, calc(100vw - 32px))", color: C.ink, lineHeight: 1.5 }}>
      <header style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "12px 24px", paddingBottom: 16, borderBottom: `1px solid ${C.line}`, marginBottom: 24 }}>
        <b style={{ fontSize: 18 }}>Basil &amp; Brass <span style={{ fontWeight: 400, color: C.muted, fontSize: 14 }}>Headcount dashboard</span></b>
        <nav style={{ display: "flex", gap: 16, flexWrap: "wrap", marginLeft: "auto", alignItems: "center" }}>
          <a href="/" style={{ color: C.brand }}>Upload guest list</a>
          <a href="/rules" style={{ color: C.brand }}>Reader rules</a>
        </nav>
      </header>
      {children}
    </div>
  );
}

function SignIn({ wrong }: { wrong: boolean }) {
  return (
    <Shell>
      <section style={{ ...card, maxWidth: 420 }}>
        <h1 style={{ ...h2, fontSize: 24 }}>Sign in</h1>
        <p style={{ color: C.body }}>Enter the host passcode to see your events.</p>
        <form method="post" action="/api/dashboard/login" style={{ display: "grid", gap: 12 }}>
          <label style={{ display: "grid", gap: 4, fontWeight: 500 }}>Passcode
            <input name="passcode" type="password" required autoFocus style={{ minHeight: 44, padding: "0 12px", border: "1px solid #C9C5BA", borderRadius: 10, font: "inherit" }} />
          </label>
          {wrong && <p role="alert" style={{ margin: 0, color: "#8A3B12" }}>Wrong passcode.</p>}
          <button style={btn}>Sign in</button>
        </form>
      </section>
    </Shell>
  );
}

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ wrong?: string }> }) {
  if (!isSignedIn((await cookies()).get(DASH_COOKIE)?.value)) return <SignIn wrong={(await searchParams).wrong === "1"} />;

  const { store, clock } = await getDeps();
  const events = (await store.listEvents()).sort((a, b) => +b.created_at - +a.created_at);
  const data = await Promise.all(events.map(async (e) => {
    const [guests, messages, results] = await Promise.all([store.listGuests(e.id), store.listMessages({ eventId: e.id }), store.listFinalResults(e.id)]);
    return { row: eventRow(e, guests, results), attention: attentionItems(e, messages) };
  }));
  const rows = data.map((d) => d.row);
  const attention = data.flatMap((d) => d.attention);
  const open = rows.filter((r) => r.open);
  const invited = open.reduce((n, r) => n + r.guests, 0);
  const replied = open.reduce((n, r) => n + r.replied, 0);
  const now = +clock.now();

  const stats: [string, string, string][] = [
    ["Open right now", `${open.length} event${open.length === 1 ? "" : "s"}`, `${invited} guests invited`],
    ["Replies so far", `${pct(replied, invited)}%`, `${replied} of ${invited} guests, open events`],
    ["Seats confirmed", `${open.reduce((n, r) => n + r.seats, 0)} / ${open.reduce((n, r) => n + r.capacity, 0)}`, "guests + plus-ones, open events"],
    ["Needs your attention", String(attention.length), "escalations, delivery problems, unknown replies"],
  ];

  return (
    <Shell>
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "flex-end", justifyContent: "space-between", gap: 12, marginBottom: 20 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 32 }}>Events</h1>
          <p style={{ margin: "4px 0 0", color: C.muted }}>{rows.length} total · reload to refresh (the app checks every minute)</p>
        </div>
        <form method="post" action="/api/dashboard/login"><input type="hidden" name="signout" value="1" /><button style={{ ...btn, background: "#fff", color: C.brand, border: `1px solid ${C.brand}` }}>Sign out</button></form>
      </div>

      <section aria-label="Summary" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 16, marginBottom: 24 }}>
        {stats.map(([label, value, sub], i) => (
          <div key={label} style={{ ...card, ...(i === 3 && attention.length ? { background: "#FFF6E3", borderColor: "#E9D7AE" } : {}) }}>
            <div style={{ fontSize: 13, color: C.muted, fontWeight: 500 }}>{label}</div>
            <div style={{ fontSize: 30, fontWeight: 600 }}>{value}</div>
            <div style={{ fontSize: 13, color: C.muted }}>{sub}</div>
          </div>
        ))}
      </section>

      <div style={{ display: "flex", flexWrap: "wrap", gap: 24, alignItems: "flex-start" }}>
        <section aria-labelledby="ev-h" style={{ ...card, padding: 0, flex: "999 1 560px", minWidth: 0 }}>
          <h2 id="ev-h" style={{ ...h2, padding: "18px 20px", borderBottom: `1px solid ${C.soft}` }}>All events</h2>
          {rows.length === 0 ? <p style={{ padding: "0 20px", color: C.body }}>No events yet. <a href="/">Upload a guest list</a> to start one.</p> : (
            <div style={{ overflowX: "auto" }}>
              <table style={{ width: "100%", minWidth: 720, borderCollapse: "collapse", fontSize: 14 }}>
                <thead><tr style={{ textAlign: "left", color: C.muted, fontSize: 12, textTransform: "uppercase", letterSpacing: "0.04em" }}>
                  {["Event", "Status", "Replies", "Seats", "Breakdown"].map((h) => <th key={h} scope="col" style={{ padding: "12px 16px", fontWeight: 600 }}>{h}</th>)}
                </tr></thead>
                <tbody>
                  {rows.map((r) => {
                    const mins = Math.max(0, Math.round((+r.closesAt - now) / 60000));
                    return (
                      <tr key={r.id} style={{ borderTop: `1px solid ${C.soft}`, verticalAlign: "top" }}>
                        <td style={{ padding: "14px 16px" }}>
                          <a href={`/events/${r.id}`} style={{ fontWeight: 600, color: C.ink }}>{r.name}</a>
                          <div style={{ fontSize: 13, color: C.muted }}>{r.code} · {r.guests} guests</div>
                        </td>
                        <td style={{ padding: "14px 16px" }}>
                          <span style={r.open ? pill(C.brandSoft, "#1F4238") : pill(C.soft, C.body)}>{r.open ? "Open" : "Closed"}</span>
                          <div style={{ fontSize: 13, color: C.muted, marginTop: 4 }}>{r.open ? `Closes in ${mins} min` : `Closed ${time(r.closedAt!)}`}</div>
                        </td>
                        <td style={{ padding: "14px 16px", minWidth: 140 }}>
                          <div style={{ fontSize: 13 }}>{r.replied} of {r.guests} ({pct(r.replied, r.guests)}%)</div>
                          <div aria-hidden="true" style={{ height: 6, background: C.soft, borderRadius: 99, marginTop: 6 }}><div style={{ height: 6, borderRadius: 99, background: C.brand, width: `${pct(r.replied, r.guests)}%` }} /></div>
                        </td>
                        <td style={{ padding: "14px 16px", fontVariantNumeric: "tabular-nums" }}><b>{r.seats}</b><span style={{ color: C.muted }}> / {r.capacity}</span></td>
                        <td style={{ padding: "14px 16px", fontSize: 13, color: C.body }}>{r.coming} coming · {r.notComing} not · {r.unclear} unclear · {r.noReply} no reply</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <aside aria-labelledby="att-h" style={{ flex: "1 1 320px", minWidth: 0, display: "grid", gap: 12 }}>
          <h2 id="att-h" style={h2}>Needs your attention</h2>
          {attention.length === 0 && <p style={{ ...card, margin: 0, color: C.body }}>Nothing right now.</p>}
          {attention.map((a, i) => (
            <article key={i} style={card}>
              <div style={{ ...pill(ATT[a.kind].bg, ATT[a.kind].fg), marginBottom: 6 }}>{ATT[a.kind].label} · {a.code}</div>
              <div style={{ fontWeight: 600, overflowWrap: "anywhere" }}>{a.title}</div>
              <p style={{ margin: "4px 0 0", fontSize: 14, color: C.body }}>{a.detail} <a href={`/events/${a.eventId}`}>Open event</a></p>
            </article>
          ))}
        </aside>
      </div>
    </Shell>
  );
}
