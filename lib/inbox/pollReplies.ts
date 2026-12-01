/** One job: pull new guest replies from the host's inbox and hand each to processInbound (the same path as the webhook). */
import { CLOSE_EMAIL_RETRY_MS } from "../close/closeEvent";
import { processInbound } from "../guests/processReply";
import type { AppDeps } from "../deps";
import type { Inbox } from "./gmailInbox";
import { isMailboxAlias } from "../email/replyAddress";

export interface PollResult { checked: number; processed: number; actions: Record<string, number> }

/** Looks at events that are open or closed within the last 24 h (late replies are still recorded, not counted). */
export async function pollReplies(deps: AppDeps, inbox: Inbox): Promise<PollResult> {
  const now = +deps.clock.now();
  const events = (await deps.store.listEvents()).filter((e) => !e.closed_at || now - +e.closed_at < CLOSE_EMAIL_RETRY_MS);
  const result: PollResult = { checked: events.length, processed: 0, actions: {} };
  if (!events.length) return result;
  const guests = (await Promise.all(events.map((e) => deps.store.listGuests(e.id)))).flat();
  const tokens = guests.map((g) => g.reply_token);
  // Guests on the host's own plus-addresses (demo lists): their replies come back addressed to the alias, not the token.
  const aliases = [...new Set(guests.map((g) => g.email).filter((e) => isMailboxAlias(e, deps.replyMailbox)))];
  const since = new Date(Math.min(...events.map((e) => +e.t0)) - 60 * 60_000);
  const mails = await inbox.fetchReplies(tokens, since, async (mid) => !!(await deps.store.findMessageByProviderId(mid)), aliases);
  for (const mail of mails.sort((a, b) => +a.receivedAt - +b.receivedAt)) {
    const r = await processInbound(deps, mail);
    result.processed++;
    result.actions[r.action] = (result.actions[r.action] ?? 0) + 1;
  }
  return result;
}
