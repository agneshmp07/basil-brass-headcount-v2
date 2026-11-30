import nodemailer, { type Transporter } from "nodemailer";
import type { EmailProvider, OutboundEmail } from "./provider";

/**
 * SMTP sender (Google Workspace / Gmail: smtp.gmail.com:465 with an App Password).
 * Used so mail is sent AS the host's own address, which the domain's SPF/DKIM already authorise.
 * Replies still come back through Resend inbound via the Reply-To rsvp+token@INBOUND_DOMAIN.
 */
export class SmtpProvider implements EmailProvider {
  name = "smtp" as const;
  private transport: Pick<Transporter, "sendMail">;
  constructor(transport?: Pick<Transporter, "sendMail">) {
    this.transport = transport ?? nodemailer.createTransport({
      host: process.env.SMTP_HOST || "smtp.gmail.com",
      port: Number(process.env.SMTP_PORT || 465),
      secure: Number(process.env.SMTP_PORT || 465) === 465,
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    });
  }
  async send(e: OutboundEmail): Promise<{ providerId: string }> {
    const info = await this.transport.sendMail({
      from: e.from, to: e.to, subject: e.subject, text: e.body,
      ...(e.replyTo ? { replyTo: e.replyTo } : {}),
      ...(e.messageId ? { messageId: e.messageId } : {}),
      ...(e.inReplyTo ? { inReplyTo: e.inReplyTo } : {}),
    });
    return { providerId: info.messageId ?? e.messageId ?? "" };
  }
}
