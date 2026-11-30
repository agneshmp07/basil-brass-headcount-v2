export interface OutboundEmail {
  to: string;
  from: string;
  subject: string;
  body: string;
  replyTo?: string;
  messageId?: string;
  inReplyTo?: string;
  /** Our idempotency key; providers that support it pass it through. */
  idempotencyKey?: string;
}
export interface EmailProvider {
  name: "postmark" | "resend" | "fake";
  send(e: OutboundEmail): Promise<{ providerId: string }>;
}
