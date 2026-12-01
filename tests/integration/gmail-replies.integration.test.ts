/**
 * INTEGRATION: guests reply to the host's own Gmail (host+rsvp-<token>@gmail.com); the scheduler reads those replies
 * from the inbox and they are understood exactly like replies that arrive by webhook.
 */
import { beforeEach, describe, expect, it } from "vitest";
import { tick } from "@/lib/scheduler/tick";
import { isMailboxAlias, replyAddress, tokenFromAddress } from "@/lib/email/replyAddress";
import { GmailInbox, bodyText, type Inbox } from "@/lib/inbox/gmailInbox";
import { pollReplies } from "@/lib/inbox/pollReplies";
import type { InboundMail } from "@/lib/guests/processReply";
import { makeDeps, sentOut, setupEvent, type TestDeps } from "../support";

const HOST = "host.person@gmail.com";
let d: TestDeps;
/** A fake inbox: holds mails, returns those to the asked tokens that are not yet known (like the real one). */
class FakeInbox implements Inbox {
  mails: InboundMail[] = [];
  async fetchReplies(tokens: string[], since: Date, isKnown: (mid: string) => Promise<boolean>) {
    const out: InboundMail[] = [];
    for (const m of this.mails) {
      const t = m.to.map(tokenFromAddress).find(Boolean);
      if (!t || !tokens.includes(t) || m.receivedAt < since || (await isKnown(m.headers!["Message-ID"]))) continue;
      out.push(m);
    }
    return out;
  }
}
let inbox: FakeInbox;
let n = 0;
const reply = (to: string, from: string, body: string): InboundMail =>
  ({ from, to: [to], subject: "Re: invitation", body, headers: { "Message-ID": `<r${++n}@mail.gmail.com>` }, receivedAt: d.clock.now() });
const addr = (token: string) => `host.person+rsvp-${token}@gmail.com`;

beforeEach(() => { d = { ...makeDeps(), replyMailbox: HOST }; inbox = new FakeInbox(); });

describe("reply address", () => {
  it("is the host's Gmail with a plus tag, and the token reads back from it", () => {
    const a = replyAddress({ replyMailbox: HOST, inboundDomain: "x" }, "abc123");
    expect(a).toBe("host.person+rsvp-abc123@gmail.com");
    expect(tokenFromAddress(`"Host" <${a}>`)).toBe("abc123");
    expect(tokenFromAddress("rsvp+old@in.test")).toBe("old"); // older form still understood
    expect(replyAddress({ inboundDomain: "in.test" }, "t")).toBe("rsvp+t@in.test");
  });
  it("a 32-character token keeps the address within Gmail's 64-character local part", () => {
    expect(replyAddress({ replyMailbox: "abcdefghijklmnopqrst@gmail.com", inboundDomain: "" }, "a".repeat(32)).split("@")[0].length).toBeLessThanOrEqual(64);
  });
});

describe("replies read from the inbox", () => {
  it("invites carry the Gmail reply address; a guest's reply in the inbox is read and counted", async () => {
    const { guests } = await setupEvent(d, { guests: 2 });
    await tick(d);
    const inv = d.provider.sent.filter((e) => e.to === guests[0].email)[0];
    expect(inv.replyTo).toBe(addr(guests[0].reply_token));
    expect(inv.messageId).toMatch(/@gmail\.com>$/);
    inbox.mails.push(reply(inv.replyTo!, guests[0].email, "Yes, I'll be there!"));
    inbox.mails.push(reply(addr(guests[1].reply_token), guests[1].email, "Sorry, can't make it"));
    const r = await pollReplies(d, inbox);
    expect(r.processed).toBe(2);
    expect((await d.store.getGuest(guests[0].id))!.state).toBe("YES");
    expect((await d.store.getGuest(guests[1].id))!.state).toBe("NO");
  });

  it("the same reply is never processed twice across polls", async () => {
    const { guests } = await setupEvent(d, { guests: 1 });
    await tick(d);
    inbox.mails.push(reply(addr(guests[0].reply_token), guests[0].email, "yes"));
    expect((await pollReplies(d, inbox)).processed).toBe(1);
    expect((await pollReplies(d, inbox)).processed).toBe(0);
    expect(await d.store.listMessages({ guestId: guests[0].id, direction: "in" })).toHaveLength(1);
  });

  it("an unclear reply read from the inbox gets the one clarification email", async () => {
    const { eventId, guests } = await setupEvent(d, { guests: 1 });
    await tick(d);
    inbox.mails.push(reply(addr(guests[0].reply_token), guests[0].email, "maybe"));
    await pollReplies(d, inbox);
    expect((await sentOut(d, eventId)).filter((m) => m.kind === "clarification")).toHaveLength(1);
  });

  it("a reply after the window closes is recorded as late and not counted", async () => {
    const { guests } = await setupEvent(d, { guests: 1, window: 30 });
    await tick(d);
    d.clock.advanceMinutes(31); await tick(d);
    inbox.mails.push(reply(addr(guests[0].reply_token), guests[0].email, "yes"));
    expect((await pollReplies(d, inbox)).actions).toEqual({ late: 1 });
    expect((await d.store.getGuest(guests[0].id))!.state).not.toBe("YES");
  });

  it("no events: the inbox is not even asked", async () => {
    let asked = false;
    const r = await pollReplies(d, { fetchReplies: async () => { asked = true; return []; } });
    expect(r).toEqual({ checked: 0, processed: 0, actions: {} });
    expect(asked).toBe(false);
  });
});

describe("Gmail API reader", () => {
  const b64 = (s: string) => Buffer.from(s).toString("base64url");
  it("searches only the guests' reply addresses, skips known messages, and returns sender, recipients and text", async () => {
    const calls: string[] = [];
    const fake = (async (url: string) => {
      calls.push(url);
      const json = (o: unknown) => new Response(JSON.stringify(o), { status: 200 });
      if (url.includes("oauth2")) return json({ access_token: "at", expires_in: 3600 });
      if (url.includes("/messages?q=")) return json({ messages: [{ id: "m1" }, { id: "m2" }] });
      const id = url.includes("/messages/m1") ? "m1" : "m2";
      const headers = [{ name: "Message-ID", value: `<${id}@mail>` }, { name: "From", value: "Guest <g@x.com>" }, { name: "To", value: addr("tok1") }, { name: "Subject", value: "Re: [EV-01] invite" }, { name: "In-Reply-To", value: "<orig@gmail.com>" }];
      return json({ id, internalDate: "1767261600000", payload: { mimeType: "multipart/alternative", headers, parts: [{ mimeType: "text/html", body: { data: b64("<p>no</p>") } }, { mimeType: "text/plain", body: { data: b64("Yes please, +1") } }] } });
    }) as unknown as typeof fetch;
    const gi = new GmailInbox(HOST, { clientId: "c", clientSecret: "s", refreshToken: "r" }, fake);
    const out = await gi.fetchReplies(["tok1", "tok2"], new Date("2026-01-01T09:00:00Z"), async (mid) => mid === "<m2@mail>");
    const q = decodeURIComponent(calls.find((c) => c.includes("?q="))!.split("q=")[1].split("&")[0]);
    expect(q).toBe(`{to:${addr("tok1")} to:${addr("tok2")}} after:1767258000`);
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ from: "Guest <g@x.com>", to: [addr("tok1")], body: "Yes please, +1", inReplyTo: "<orig@gmail.com>", receivedAt: new Date(1767261600000) });
    expect(calls.filter((c) => c.includes("format=full"))).toHaveLength(1); // the known message was never downloaded
  });
  it("also finds the host's own replies to plus-alias guests, but never their sent invites", async () => {
    const calls: string[] = [];
    const fake = (async (url: string) => {
      calls.push(url);
      const json = (o: unknown) => new Response(JSON.stringify(o), { status: 200 });
      if (url.includes("oauth2")) return json({ access_token: "at", expires_in: 3600 });
      if (url.includes("/messages?q=")) return json({ messages: decodeURIComponent(url).includes("from:me") ? [{ id: "re1" }, { id: "inv1" }] : [] });
      const id = url.includes("/messages/re1") ? "re1" : "inv1";
      const headers = id === "re1"
        ? [{ name: "Message-ID", value: "<re1@mail>" }, { name: "From", value: HOST }, { name: "To", value: "host.person+meera@gmail.com" }, { name: "Subject", value: "Re: [EV-01] You're invited" }, { name: "In-Reply-To", value: "<inv@gmail.com>" }]
        : [{ name: "Message-ID", value: "<inv1@mail>" }, { name: "From", value: HOST }, { name: "To", value: "host.person+meera@gmail.com" }, { name: "Subject", value: "[EV-01] You're invited" }];
      return json({ id, internalDate: "1767261600000", payload: { mimeType: "text/plain", headers, body: { data: b64("yes") } } });
    }) as unknown as typeof fetch;
    const gi = new GmailInbox(HOST, { clientId: "c", clientSecret: "s", refreshToken: "r" }, fake);
    const out = await gi.fetchReplies(["tok1"], new Date("2026-01-01T09:00:00Z"), async () => false, ["host.person+meera@gmail.com"]);
    const qs = calls.filter((c) => c.includes("?q=")).map((c) => decodeURIComponent(c.split("q=")[1].split("&")[0]));
    expect(qs).toContain("{to:host.person+meera@gmail.com} from:me subject:Re after:1767258000");
    expect(out.map((m) => m.headers!["Message-ID"])).toEqual(["<re1@mail>"]); // the sent invite is dropped
  });

  it("demo list on the host's own plus-addresses: the host's reply is matched by In-Reply-To and counted", async () => {
    const { guests } = await setupEvent(d, { guestRows: [["G001", "Meera", "host.person+meera@gmail.com", "Yes"], ["G002", "Real Guest", "real@example.com", "No"]] });
    await tick(d);
    const inv = d.provider.sent.find((e) => e.to === guests[0].email)!;
    let asked: string[] = [];
    const selfReply: Inbox = {
      fetchReplies: async (_t, _s, _k, aliases = []) => {
        asked = aliases;
        return [{ from: HOST, to: [guests[0].email], subject: "Re: [EV-01] You're invited", body: "Yes, I'll be there!", headers: { "Message-ID": "<self1@mail.gmail.com>" }, inReplyTo: inv.messageId, receivedAt: d.clock.now() }];
      },
    };
    const r = await pollReplies(d, selfReply);
    expect(asked).toEqual(["host.person+meera@gmail.com"]); // the real guest's address is never searched
    expect(r.actions).not.toHaveProperty("unmatched");
    expect((await d.store.getGuest(guests[0].id))!.state).toBe("YES");
  });

  it("isMailboxAlias: only plus-aliases of the mailbox itself, never the mailbox, other people or reply tokens", () => {
    expect(isMailboxAlias("host.person+meera@gmail.com", HOST)).toBe(true);
    expect(isMailboxAlias("HOST.PERSON+Meera@Gmail.com", HOST)).toBe(true);
    expect(isMailboxAlias(HOST, HOST)).toBe(false);
    expect(isMailboxAlias("someone+x@gmail.com", HOST)).toBe(false);
    expect(isMailboxAlias("host.person+x@yahoo.com", HOST)).toBe(false);
    expect(isMailboxAlias("host.person+rsvp-abc@gmail.com", HOST)).toBe(false);
    expect(isMailboxAlias("host.person+x@gmail.com", undefined)).toBe(false);
  });

  it("falls back to the HTML body with tags removed", () => {
    expect(bodyText({ mimeType: "text/html", body: { data: b64("Yes<br>we&amp;us") } })).toBe("Yes\nwe&us");
  });
});
