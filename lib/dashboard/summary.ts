/** One job: turn stored events, guests, messages and final results into the numbers the host dashboard shows. Pure. */
import type { Event, FinalResult, Guest, Message } from "../types";
import { baseKey } from "../email/failureAlert";

export interface EventRow {
  id: string; code: string; name: string; open: boolean; closesAt: Date; closedAt: Date | null;
  guests: number; replied: number; seats: number; capacity: number;
  coming: number; notComing: number; unclear: number; noReply: number;
}
export interface Attention { kind: "escalation" | "delivery" | "unmatched"; eventId: string; code: string; title: string; detail: string }

const REPLIED = new Set(["YES", "NO", "UNCLEAR", "CLARIFY_SENT", "OPT_OUT"]);

export function eventRow(e: Event, guests: Guest[], results: FinalResult[]): EventRow {
  const coming = guests.filter((g) => g.state === "YES");
  // Once closed, seats come from the final allocation; while open, from the replies so far.
  const seats = e.closed_at
    ? results.filter((r) => r.status === "ATTENDING").reduce((n, r) => n + r.party_size, 0)
    : coming.reduce((n, g) => n + 1 + g.plus_ones, 0);
  return {
    id: e.id, code: e.event_code, name: e.name, open: !e.closed_at, closesAt: e.closes_at, closedAt: e.closed_at,
    guests: guests.length, replied: guests.filter((g) => REPLIED.has(g.state)).length, seats, capacity: e.venue_capacity,
    coming: coming.length, notComing: guests.filter((g) => g.state === "NO" || g.state === "OPT_OUT").length,
    unclear: guests.filter((g) => g.state === "UNCLEAR" || g.state === "CLARIFY_SENT").length,
    noReply: guests.filter((g) => !REPLIED.has(g.state)).length,
  };
}

/** Things the host should act on: escalations sent, emails still not delivered, replies from unknown addresses. */
export function attentionItems(e: Event, messages: Message[]): Attention[] {
  const items: Attention[] = [];
  const out = messages.filter((m) => m.direction === "out");
  for (const m of out.filter((m) => m.kind === "escalation" && m.status === "sent"))
    items.push({ kind: "escalation", eventId: e.id, code: e.event_code, title: m.subject.replace(/^\[[^\]]+\]\s*/, ""), detail: "Escalated to you at close. Follow up personally." });
  const delivered = new Set(out.filter((m) => m.status === "sent").map((m) => m.idempotency_key));
  const failed = new Map<string, Message[]>();
  for (const m of out) if (m.status === "failed" && m.kind !== "send_failure") failed.set(baseKey(m), [...(failed.get(baseKey(m)) ?? []), m]);
  for (const [key, ms] of failed) if (!delivered.has(key))
    items.push({ kind: "delivery", eventId: e.id, code: e.event_code, title: `${ms[0].kind} to ${ms[0].to_email ?? "unknown"}`, detail: `Failed ${ms.length} time${ms.length > 1 ? "s" : ""}, still not delivered. Retrying automatically.` });
  for (const m of messages.filter((m) => m.direction === "in" && !m.matched))
    items.push({ kind: "unmatched", eventId: e.id, code: e.event_code, title: m.subject || "(no subject)", detail: "Reply from an address not on the guest list. Stored, not counted." });
  return items;
}
