/** One job: the address a guest's reply goes to, and the domain for our Message-IDs. */

/**
 * With REPLY_MAILBOX (the host's Gmail): host+rsvp-<token>@gmail.com, which Gmail delivers to the host's inbox and the
 * app reads back (lib/inbox). Otherwise the older inbound-domain form rsvp+<token>@INBOUND_DOMAIN.
 */
export function replyAddress(d: { replyMailbox?: string; inboundDomain: string }, token: string): string {
  if (d.replyMailbox) {
    const [local, domain] = d.replyMailbox.split("@");
    return `${local.split("+")[0]}+rsvp-${token}@${domain}`;
  }
  return `rsvp+${token}@${d.inboundDomain}`;
}

export const messageIdDomain = (d: { replyMailbox?: string; inboundDomain: string }) => d.replyMailbox?.split("@")[1] ?? d.inboundDomain;

/**
 * True when `email` is a plus-alias of the host's own mailbox (host+meera@gmail.com for host@gmail.com).
 * Such a "guest" is the host: when they reply to an invite Gmail sent from their own account, Gmail ignores Reply-To
 * and addresses the reply to the alias, so these replies are found by alias and matched by In-Reply-To instead of token.
 */
export function isMailboxAlias(email: string, mailbox?: string): boolean {
  if (!mailbox) return false;
  const [l, d] = email.toLowerCase().split("@");
  const [ml, md] = mailbox.toLowerCase().split("@");
  return !!l && d === md && l !== ml && l.split("+")[0] === ml.split("+")[0] && !tokenFromAddress(email);
}

/** Finds a guest's reply token in an address of either form. */
export const tokenFromAddress = (addr: string) => /rsvp[+-]([A-Za-z0-9_-]+)@/i.exec(addr)?.[1] ?? null;
