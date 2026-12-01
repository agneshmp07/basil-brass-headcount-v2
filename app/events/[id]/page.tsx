import { getDeps } from "@/lib/deps";
import { isEventId } from "@/lib/ids";
import { allocate, allocationMode, type Allocation } from "@/lib/allocate/allocate";
import { cleanReply } from "@/lib/reader/clean";
import type { Guest, Message } from "@/lib/types";
import { time } from "@/app/dashboard/ui";
import { FloorPlan, Gauge, NeonSign, PrepBoard, type SeatGuest } from "@/app/ui/Restaurant";
import { PrintButton } from "./PrintButton";
import { LivePulse } from "./LivePulse";

export const dynamic = "force-dynamic";

const ALLERGEN = /allerg|nut|peanut|gluten|dairy|lactose|shellfish|egg|soy|sesame/i;
const CHASE: Guest["state"][] = ["PENDING", "INVITED", "AWAITING", "UNCLEAR", "CLARIFY_SENT"];

/** Rubber stamp for one inbound reply on the ticket rail. */
function stampFor(m: Message, g: Guest | undefined): { text: string; cls: string } {
  if (!m.matched) return { text: "UNMATCHED", cls: "mute" };
  if (m.kind === "auto_reply") return { text: "AUTO-REPLY", cls: "mute" };
  if (m.late) return { text: "LATE", cls: "warn" };
  switch (g?.state) {
    case "YES": return { text: `YES${g.plus_ones ? ` +${g.plus_ones}` : ""}`, cls: "ok" };
    case "NO": return { text: "86'd", cls: "no" };
    case "OPT_OUT": return { text: "OPT-OUT", cls: "no" };
    case "UNCLEAR": case "CLARIFY_SENT": return { text: "CLARIFY?", cls: "warn" };
    default: return { text: "READ", cls: "mute" };
  }
}

export default async function EventPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { store } = await getDeps();
  // Only the event's random id (the link the host gets after upload) opens this page. The event code (EV-01) is in every
  // guest email subject, so looking events up by code would let a guest see the whole guest list.
  const event = isEventId(id) ? await store.getEvent(id) : null;
  if (!event) return <main className="dm"><header className="dm-head"><NeonSign on={false} /><h1 className="dm-title">Event not found</h1></header></main>;
  const [guests, messages, results] = await Promise.all([store.listGuests(event.id), store.listMessages({ eventId: event.id }), store.listFinalResults(event.id)]);
  const byId = new Map(guests.map((g) => [g.id, g]));

  // Same source of truth as the final email: saved results once closed, otherwise the live allocation of replies so far.
  const closed = !!event.closed_at && results.length === guests.length;
  const alloc: Map<string, Allocation> = closed
    ? new Map(results.map((r) => [r.guest_id, { status: r.status, party_size: r.party_size }]))
    : allocate(guests, event.venue_capacity, allocationMode());
  const order = (a: Guest, b: Guest) => Number(b.vip) - Number(a.vip) || (a.replied_at?.getTime() ?? 0) - (b.replied_at?.getTime() ?? 0);
  const attending = guests.filter((g) => alloc.get(g.id)?.status === "ATTENDING").sort(order);
  const waitlisted = guests.filter((g) => alloc.get(g.id)?.status === "WAITLISTED").sort(order);
  const size = (g: Guest) => alloc.get(g.id)?.party_size || 1 + g.plus_ones;

  const seats: (SeatGuest | null)[] = Array(event.venue_capacity).fill(null);
  let used = 0;
  for (const g of attending) for (let k = 0; k < size(g) && used < seats.length; k++) seats[used++] = { name: g.name, vip: g.vip };
  const tableOf = (g: Guest) => { const i = seats.findIndex((s) => s?.name === g.name); return i < 0 ? "—" : `T${Math.floor(i / 4) + 1}`; };

  // Kitchen: one plate per cover; special plates from the guest's and their plus-ones' needs.
  const diets = new Map<string, number>();
  const allergens: { guest: string; need: string }[] = [];
  for (const g of attending) for (const d of [...g.dietary, ...g.plus_one_dietary]) {
    diets.set(d, (diets.get(d) ?? 0) + 1);
    if (ALLERGEN.test(d)) allergens.push({ guest: g.name, need: d.replace(/_/g, " ") });
  }
  const special = [...diets.values()].reduce((a, b) => a + b, 0);
  const dietList = [...diets.entries()].sort((a, b) => b[1] - a[1]);
  const declined = guests.filter((g) => g.state === "NO" || g.state === "OPT_OUT").length;
  const chase = guests.filter((g) => CHASE.includes(g.state) && !g.do_not_contact);
  const vips = guests.filter((g) => g.vip);
  const inbound = messages.filter((m) => m.direction === "in").reverse().slice(0, 8);
  const outbound = messages.filter((m) => m.direction === "out");

  // Service stepper: where this event is in invite → reply → headcount.
  const invited = outbound.filter((m) => m.kind === "invite" && m.status === "sent").length;
  const toInvite = guests.filter((g) => !g.do_not_contact).length;
  const replied = messages.filter((m) => m.direction === "in" && m.kind === "reply").length;
  const finalSent = outbound.some((m) => m.kind === "final" && m.status === "sent");
  const steps = [
    { label: "Tables set", detail: `${event.venue_capacity} covers`, done: true },
    { label: "Invites out", detail: `${invited}/${toInvite}`, done: invited >= toInvite },
    { label: "Reading replies", detail: `${replied} read`, done: !!event.closed_at },
    { label: "Headcount", detail: finalSent ? `${used} seated · emailed` : "at close", done: finalSent },
  ];
  const activeStep = steps.findIndex((s) => !s.done);

  const now = Date.now();
  const span = event.closes_at.getTime() - event.t0.getTime();
  const pct = Math.max(0, Math.min(100, ((now - event.t0.getTime()) / Math.max(1, span)) * 100));

  return (
    <main className="dm">
      <header className="dm-head">
        <NeonSign />
        <h1 className="dm-title">{event.name}</h1>
        <p className="dm-sub">[{event.event_code}] · {event.venue_capacity} covers · {closed ? "service closed" : event.closed_at ? "closing" : "RSVPs open"}</p>
        <div className="dm-controls"><LivePulse eventId={event.id} closed={!!event.closed_at && finalSent} /><PrintButton /><a href="/">← New list</a><a href="/dashboard">All events</a></div>
      </header>

      <ol className="dm-steps" aria-label="Service progress">
        {steps.map((s, i) => (
          <li key={s.label} className={s.done ? "done" : i === activeStep ? "active" : ""}>
            <i>{s.done ? "✓" : i + 1}</i><b>{s.label}</b><span>{s.detail}</span>
          </li>
        ))}
      </ol>

      <div className="dm-window" aria-label="RSVP window">
        <span>{time(event.t0)} · invites out</span>
        <div className="bar"><i style={{ width: `${closed ? 100 : pct}%` }} /><b style={{ left: `${closed ? 100 : pct}%` }}>{closed ? "closed" : "now"}</b></div>
        <span>{time(event.closes_at)} · window closes</span>
      </div>

      {allergens.length > 0 && (
        <div className="dm-alert" role="alert">
          <b>⚠ Allergen alert for the kitchen</b>
          {allergens.map((a, i) => <span key={i}>{a.need} — {a.guest}</span>)}
        </div>
      )}

      <section className="dm-grid">
        <div className="dm-panel dm-rail">
          <h2>Ticket rail <small>read by AI</small></h2>
          <div className="dm-wire" />
          {inbound.length === 0 && <p className="dm-empty">No replies yet.</p>}
          {inbound.map((m) => {
            const g = m.guest_id ? byId.get(m.guest_id) : undefined;
            const st = stampFor(m, g);
            const text = cleanReply(m.body).split("\n").filter(Boolean).join(" ").slice(0, 140);
            return (
              <article key={m.id} className="dm-ticket live">
                <header><b>{g?.guest_code ?? "—"}</b><span>{m.sent_at ? time(m.sent_at) : ""}</span></header>
                <p className="who">{g?.name ?? "Unknown sender"}{g?.vip && <em> ★ VIP</em>}</p>
                <p className="txt">“{text || m.subject}”</p>
                {!!g?.dietary.length && <p className="diet">{g.dietary.map((d) => <span key={d}>{d.replace(/_/g, " ")}</span>)}</p>}
                <strong className={`dm-stamp ${st.cls}`}>{st.text}</strong>
              </article>
            );
          })}
        </div>

        <FloorPlan seats={seats} waitlist={waitlisted.map((g) => ({ name: g.name, size: size(g) }))}
          note={closed ? "final" : "live · VIPs first"} />

        <div className="dm-panel dm-pass">
          <h2>The pass</h2>
          <Gauge value={used} capacity={event.venue_capacity} />
          <div className="dm-stats">
            <div><b>{used}</b><span>plates to prep</span></div>
            <div><b>{Math.max(0, used - special)}</b><span>standard</span></div>
            <div><b>{special}</b><span>special</span></div>
            <div><b>{waitlisted.reduce((a, g) => a + size(g), 0)}</b><span>at the door</span></div>
            <div><b>{declined}</b><span>86&apos;d</span></div>
            <div><b>{chase.length}</b><span>to chase</span></div>
          </div>
          <PrepBoard diets={dietList} />
        </div>
      </section>

      <section className="dm-lower">
        <div className="dm-panel">
          <h2>To chase</h2>
          {chase.length === 0 ? <p className="dm-empty">All answered.</p> : (
            <ul className="dm-list">{chase.map((g) => <li key={g.id}><b>{g.name}</b>{g.vip && <em> ★ VIP</em>}<span>{g.state.replace("_", " ").toLowerCase()} · {g.reminders_sent} reminder(s)</span></li>)}</ul>
          )}
        </div>
        <div className="dm-panel">
          <h2>VIPs</h2>
          {vips.length === 0 ? <p className="dm-empty">None.</p> : (
            <ul className="dm-list">{vips.map((g) => <li key={g.id}><b>★ {g.name}</b><span>{alloc.get(g.id)?.status.toLowerCase().replace("_", " ")} · {tableOf(g)}</span></li>)}</ul>
          )}
        </div>
        <div className="dm-panel">
          <h2>Mail <small>{outbound.length} sent</small></h2>
          <ul className="dm-list">{outbound.slice(-8).reverse().map((m) => <li key={m.id}><b>{m.kind}</b><span>{m.to_email} · {m.status}{m.sent_at ? ` · ${time(m.sent_at)}` : ""}</span></li>)}</ul>
        </div>
      </section>

      <details className="dm-panel dm-book">
        <summary>Guest book ({guests.length})</summary>
        <div className="dm-scroll">
          <table>
            <thead><tr><th>ID</th><th>Name</th><th>VIP</th><th>Reply</th><th>Party</th><th>Table</th><th>Diet</th><th>Final</th></tr></thead>
            <tbody>
              {guests.map((g) => (
                <tr key={g.id}>
                  <td>{g.guest_code}</td><td>{g.name}</td><td>{g.vip ? "★" : ""}</td><td>{g.state}{g.do_not_contact ? " (DNC)" : ""}</td>
                  <td>{alloc.get(g.id)?.status === "ATTENDING" ? size(g) : "—"}</td><td>{tableOf(g)}</td>
                  <td>{[...g.dietary, ...g.plus_one_dietary].join(", ") || "—"}</td><td>{alloc.get(g.id)?.status ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>

      {/* Printed instead of the page: one sheet for the kitchen and the door. */}
      <section className="print-only">
        <h1>{event.name} [{event.event_code}] — kitchen sheet</h1>
        <p>{closed ? "Final" : `Live as of ${time(new Date(now))}`} · {used} covers of {event.venue_capacity} · {special} special plates · {Math.max(0, used - special)} standard</p>
        {allergens.length > 0 && <><h2>⚠ Allergens</h2><ul>{allergens.map((a, i) => <li key={i}><b>{a.need}</b> — {a.guest}</li>)}</ul></>}
        <h2>Special plates</h2>
        <ul>{dietList.length ? dietList.map(([d, n]) => <li key={d}>{d.replace(/_/g, " ")} × {n}</li>) : <li>None</li>}</ul>
        <h2>Seating</h2>
        <table><thead><tr><th>Table</th><th>Guest</th><th>Party</th><th>Needs</th></tr></thead>
          <tbody>{attending.map((g) => <tr key={g.id}><td>{tableOf(g)}</td><td>{g.vip ? "★ " : ""}{g.name}</td><td>{size(g)}</td><td>{[...g.dietary, ...g.plus_one_dietary].join(", ")}</td></tr>)}</tbody>
        </table>
        {waitlisted.length > 0 && <><h2>Waitlist (door)</h2><ul>{waitlisted.map((g) => <li key={g.id}>{g.name} × {size(g)}</li>)}</ul></>}
      </section>
    </main>
  );
}
