import { closeEvent, needsCloseRetry, sendCloseEmails } from "../close/closeEvent";
import { sendToGuest, type SendDeps } from "../email/send";
import * as T from "../email/templates";
import { canEmail } from "../rules/contact";

export interface TickResult { invites: number; reminders: number; closed: number }

/** Idempotent scheduler pass (HR-3, HR-4, HR-12). Sends are guarded by canEmail + unique idempotency keys; state updates follow successful sends. */
export async function tick(deps: SendDeps): Promise<TickResult> {
  const out: TickResult = { invites: 0, reminders: 0, closed: 0 };
  for (const ev of await deps.store.listOpenEvents()) {
    const now = deps.clock.now();
    if (now < ev.closes_at) {
      for (const g0 of await deps.store.listGuests(ev.id)) {
        let g = g0;
        if (canEmail(ev, g, "invite", now).ok) {
          const r = await sendToGuest(deps, ev.id, g.id, "invite", `${g.id}:invite`, T.invite);
          // "duplicate" = a previous run claimed the key but crashed before the state update: repair it, don't resend.
          if (r.sent || r.reason === "duplicate") {
            g = await deps.store.updateGuest(g.id, { state: "INVITED" });
            if (r.sent) out.invites++;
          }
        }
        const n = g.reminders_sent + 1;
        if (g.state === "INVITED" && canEmail(ev, g, "reminder", deps.clock.now()).ok) {
          const r = await sendToGuest(deps, ev.id, g.id, "reminder", `${g.id}:reminder:${n}`, T.reminder);
          if (r.sent || r.reason === "duplicate") {
            await deps.store.updateGuest(g.id, { reminders_sent: n });
            if (r.sent) out.reminders++;
          }
        }
      }
    }
    if (deps.clock.now() >= ev.closes_at && (await closeEvent(deps, ev.id)).closed) out.closed++;
  }
  // Retry close emails (final headcount, waitlist, escalations) that failed during a provider outage at close.
  for (const ev of await deps.store.listEvents()) {
    if (ev.closed_at && (await needsCloseRetry(deps, ev.id, ev.closed_at))) await sendCloseEmails(deps, ev.id);
  }
  return out;
}
