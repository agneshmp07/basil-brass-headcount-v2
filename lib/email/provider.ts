export interface OutboundEmail {
  to: string;
  from: string;
  subject: string;
  body: string;
  replyTo?: string;
  messageId?: string;
  inReplyTo?: string;
}
export interface EmailProvider {
  name: "postmark" | "fake";
  send(e: OutboundEmail): Promise<{ providerId: string }>;
}
