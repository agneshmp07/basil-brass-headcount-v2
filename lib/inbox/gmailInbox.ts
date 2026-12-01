/**
 * One job: fetch guests' replies from the host's Gmail inbox (Gmail API, same OAuth refresh token as sending).
 * Only messages addressed to the given reply tokens (host+rsvp-<token>@gmail.com) are fetched; nothing else in the inbox is read.
 */
import type { InboundMail } from "../guests/processReply";
import { replyAddress } from "../email/replyAddress";

export interface Inbox {
  /**
   * Replies to these tokens received after `since`, skipping any whose Message-ID `isKnown` says was already handled.
   * `aliases`: guest addresses that are the mailbox's own plus-aliases; the host's replies to those (sent from the mailbox,
   * "Re:" subject, with In-Reply-To) are returned too, and processInbound matches them by In-Reply-To.
   */
  fetchReplies(tokens: string[], since: Date, isKnown: (messageId: string) => Promise<boolean>, aliases?: string[]): Promise<InboundMail[]>;
}
interface GmailHeader { name: string; value: string }
interface GmailPart { mimeType?: string; body?: { data?: string }; parts?: GmailPart[]; headers?: GmailHeader[] }
interface GmailMessage { id: string; internalDate?: string; payload?: GmailPart }

const API = "https://gmail.googleapis.com/gmail/v1/users/me";
const CHUNK = 15; // tokens per search query

const decode = (data?: string) => (data ? Buffer.from(data, "base64url").toString("utf8") : "");
/** Plain-text body: the first text/plain part, else text/html with tags stripped. */
export function bodyText(p?: GmailPart): string {
  const find = (part: GmailPart | undefined, type: string): string | null => {
    if (!part) return null;
    if (part.mimeType === type && part.body?.data) return decode(part.body.data);
    for (const c of part.parts ?? []) { const t = find(c, type); if (t !== null) return t; }
    return null;
  };
  const plain = find(p, "text/plain");
  if (plain !== null) return plain;
  const html = find(p, "text/html");
  return html ? html.replace(/<br\s*\/?>/gi, "\n").replace(/<\/p>/gi, "\n").replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&") : "";
}

export class GmailInbox implements Inbox {
  private token: { value: string; expires: number } | null = null;
  constructor(
    private mailbox: string,
    private creds: { clientId: string; clientSecret: string; refreshToken: string },
    private fetchImpl: typeof fetch = fetch,
  ) {}

  private async accessToken(): Promise<string> {
    if (this.token && this.token.expires > Date.now() + 60_000) return this.token.value;
    const r = await this.fetchImpl("https://oauth2.googleapis.com/token", {
      method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ client_id: this.creds.clientId, client_secret: this.creds.clientSecret, refresh_token: this.creds.refreshToken, grant_type: "refresh_token" }),
    });
    const j = (await r.json()) as { access_token?: string; expires_in?: number; error?: string };
    if (!r.ok || !j.access_token) throw new Error(`Gmail sign-in failed: ${j.error ?? r.status}`);
    this.token = { value: j.access_token, expires: Date.now() + (j.expires_in ?? 3600) * 1000 };
    return j.access_token;
  }

  private async get<T>(path: string): Promise<T> {
    const r = await this.fetchImpl(`${API}${path}`, { headers: { authorization: `Bearer ${await this.accessToken()}` } });
    if (!r.ok) throw new Error(`Gmail API ${r.status} on ${path.split("?")[0]}`);
    return (await r.json()) as T;
  }

  /** Search query for one chunk of tokens, e.g. {to:host+rsvp-a@gmail.com to:host+rsvp-b@gmail.com} after:1764580000 */
  query(tokens: string[], since: Date): string {
    const to = tokens.map((t) => `to:${replyAddress({ replyMailbox: this.mailbox, inboundDomain: "" }, t)}`).join(" ");
    return `{${to}} after:${Math.floor(+since / 1000)}`;
  }

  /** Search query for the host's own replies to plus-alias guests, e.g. {to:host+meera@gmail.com} from:me subject:Re after:… */
  aliasQuery(aliases: string[], since: Date): string {
    return `{${aliases.map((a) => `to:${a}`).join(" ")}} from:me subject:Re after:${Math.floor(+since / 1000)}`;
  }

  private async search(q: string, into: Set<string>) {
    let page: string | undefined;
    do {
      const res = await this.get<{ messages?: { id: string }[]; nextPageToken?: string }>(`/messages?q=${encodeURIComponent(q)}&maxResults=100${page ? `&pageToken=${page}` : ""}`);
      for (const m of res.messages ?? []) into.add(m.id);
      page = res.nextPageToken;
    } while (page);
  }

  async fetchReplies(tokens: string[], since: Date, isKnown: (messageId: string) => Promise<boolean>, aliases: string[] = []): Promise<InboundMail[]> {
    const tokenIds = new Set<string>();
    for (let i = 0; i < tokens.length; i += CHUNK) await this.search(this.query(tokens.slice(i, i + CHUNK), since), tokenIds);
    const aliasIds = new Set<string>();
    for (let i = 0; i < aliases.length; i += CHUNK) await this.search(this.aliasQuery(aliases.slice(i, i + CHUNK), since), aliasIds);
    const ids = new Set([...tokenIds, ...aliasIds]);
    const out: InboundMail[] = [];
    for (const id of ids) {
      const meta = await this.get<GmailMessage>(`/messages/${id}?format=metadata&metadataHeaders=Message-ID`);
      const mid = meta.payload?.headers?.find((h) => h.name.toLowerCase() === "message-id")?.value ?? `<gmail-${id}>`;
      if (await isKnown(mid)) continue;
      const full = await this.get<GmailMessage>(`/messages/${id}?format=full`);
      const headers = Object.fromEntries((full.payload?.headers ?? []).map((h) => [h.name, h.value]));
      const h = (n: string) => Object.entries(headers).find(([k]) => k.toLowerCase() === n)?.[1] ?? "";
      headers["Message-ID"] = mid;
      // Alias hits are the host's own mail: keep only real replies (so a sent invite is never read as an RSVP).
      if (!tokenIds.has(id) && (!/^re:/i.test(h("subject").trim()) || !h("in-reply-to").trim())) continue;
      out.push({
        from: h("from"),
        to: [h("to"), h("cc"), h("delivered-to")].join(",").split(",").map((s) => s.trim()).filter(Boolean),
        subject: h("subject"), body: bodyText(full.payload), headers,
        inReplyTo: h("in-reply-to").trim() || undefined,
        receivedAt: new Date(Number(full.internalDate ?? Date.now())),
      });
    }
    return out;
  }
}
