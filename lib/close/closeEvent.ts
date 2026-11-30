import { allocate, allocationMode } from "../allocate/allocate";
import { sendToGuest, sendToHost, type SendDeps } from "../email/send";
import * as T from "../email/templates";
import { finalReport } from "../report/finalReport";

/** Window close (BUILD_PROMPT §8). Idempotent: markClosed is compare-and-set; every send has an idempotency key. */
export async function closeEvent(deps: SendDeps, eventId: string): Promise<{ closed: boolean }> {
  const now = deps.clock.now();
  const event = await deps.store.getEvent(eventId);
  if (!event || now < event.closes_at) return { closed: false };
  if (!(await deps.store.markClosed(eventId, now))) return { closed: false }; // already closed → replies frozen

  const guests = await deps.store.listGuests(eventId);
  const allocation = allocate(guests, event.venue_capacity, allocationMode());
  const used = [...allocation.values()].reduce((s, a) => s + (a.status === "ATTENDING" ? a.party_size : 0), 0);

  await deps.store.saveFinalResults(guests.map((g) => ({
    event_id: eventId, guest_id: g.id, status: allocation.get(g.id)!.status, party_size: allocation.get(g.id)!.party_size, reason: g.outcome_note,
  })));

  for (const g of guests) {
    if (allocation.get(g.id)!.status === "WAITLISTED") await sendToGuest(deps, eventId, g.id, "waitlist", `${g.id}:waitlist`, T.waitlist);
  }
  const closedEvent = { ...event, closed_at: now };
  for (const g of guests) {
    if (g.vip && allocation.get(g.id)!.status === "NO_REPLY") {
      await sendToHost(deps, closedEvent, event.host_email, "escalation", `${eventId}:escalation:${g.id}`, T.escalation(closedEvent, g, event.venue_capacity - used));
    }
  }
  const inbound = await deps.store.listMessages({ eventId, direction: "in" });
  const lateIds = new Set(inbound.filter((m) => m.late && m.kind === "reply" && m.guest_id).map((m) => m.guest_id!));
  const lateReplies = guests.filter((g) => lateIds.has(g.id)).map((g) => ({ guest_code: g.guest_code, name: g.name }));
  const body = finalReport({ guests, allocation, lateReplies });
  await sendToHost(deps, closedEvent, event.host_email, "final", `${eventId}:final`, T.finalHeadcount(body));
  return { closed: true };
}
