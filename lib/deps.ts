import { systemClock } from "./clock";
import { FakeProvider } from "./email/fake";
import { PostmarkProvider } from "./email/postmark";
import { ResendProvider } from "./email/resend";
import { SmtpProvider } from "./email/smtp";
import type { SendDeps } from "./email/send";
import { readReply, type Reader } from "./reader/readReply";
import { MemoryStore } from "./store/memory";
import { PgStore } from "./store/postgres";
import type { Store } from "./store/types";
import { SupabaseStore } from "./store/supabase";
import { GmailInbox, type Inbox } from "./inbox/gmailInbox";

export type AppDeps = SendDeps & { reader: Reader; inbox?: Inbox };

// Local-dev singletons so state survives across requests in one server process.
let memStore: MemoryStore | undefined;
let pgStore: PgStore | undefined;
let fakeProvider: FakeProvider | undefined;

export async function getDeps(): Promise<AppDeps> {
  const fake = (process.env.EMAIL_PROVIDER ?? "fake") === "fake";
  const store: Store = process.env.DATABASE_URL ? (pgStore ??= PgStore.fromEnv())
    : process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY ? SupabaseStore.fromEnv()
    : (memStore ??= new MemoryStore());
  const provider = fake ? (fakeProvider ??= new FakeProvider()) : process.env.EMAIL_PROVIDER === "smtp" ? new SmtpProvider() : process.env.EMAIL_PROVIDER === "resend" ? new ResendProvider() : new PostmarkProvider();
  return {
    store, provider, clock: systemClock, reader: readReply,
    fromEmail: process.env.FROM_EMAIL ?? "headcount@example.com",
    inboundDomain: process.env.INBOUND_DOMAIN ?? "inbound.example.com",
    // REPLY_MAILBOX (the host's Gmail) = guests reply to it and the app reads replies from it (lib/inbox).
    replyMailbox: process.env.REPLY_MAILBOX || undefined,
    inbox: gmailInbox(),
  };
}

function gmailInbox(): Inbox | undefined {
  const { REPLY_MAILBOX, GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_REFRESH_TOKEN } = process.env;
  if (!REPLY_MAILBOX || !GOOGLE_CLIENT_ID || !GOOGLE_CLIENT_SECRET || !GOOGLE_REFRESH_TOKEN) return undefined;
  return new GmailInbox(REPLY_MAILBOX, { clientId: GOOGLE_CLIENT_ID, clientSecret: GOOGLE_CLIENT_SECRET, refreshToken: GOOGLE_REFRESH_TOKEN });
}
