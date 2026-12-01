/** UNIT: dashboard numbers and attention items; sign-in cookie. */
import { afterEach, describe, expect, it, vi } from "vitest";
import { attentionItems, eventRow } from "@/lib/dashboard/summary";
import { dashToken, isSignedIn } from "@/lib/dashboard/session";
import type { Event, FinalResult, Guest, Message } from "@/lib/types";

const ev = (closed = false) => ({ id: "e1", event_code: "EV-01", name: "Dinner", venue_capacity: 10, closes_at: new Date(), closed_at: closed ? new Date() : null } as Event);
const g = (state: Guest["state"], plus_ones = 0) => ({ state, plus_ones } as Guest);
const msg = (p: Partial<Message>) => ({ direction: "out", matched: true, subject: "", to_email: "a@x.com", ...p } as Message);

describe("eventRow", () => {
  const guests = [g("YES", 2), g("YES"), g("NO"), g("OPT_OUT"), g("CLARIFY_SENT"), g("INVITED"), g("AWAITING")];
  it("open event: seats from replies (guest + plus-ones); every state counted once", () => {
    const r = eventRow(ev(), guests, []);
    expect(r).toMatchObject({ open: true, guests: 7, replied: 5, seats: 4, coming: 2, notComing: 2, unclear: 1, noReply: 2 });
  });
  it("closed event: seats from the final allocation, not the replies", () => {
    const res = [{ status: "ATTENDING", party_size: 3 }, { status: "WAITLISTED", party_size: 2 }] as FinalResult[];
    expect(eventRow(ev(true), guests, res).seats).toBe(3);
  });
  it("edge: no guests", () => { expect(eventRow(ev(), [], [])).toMatchObject({ guests: 0, replied: 0, seats: 0 }); });
});

describe("attentionItems", () => {
  it("lists escalations, undelivered emails and unmatched replies; a failure later delivered is not listed", () => {
    const items = attentionItems(ev(), [
      msg({ kind: "escalation", status: "sent", subject: "[EV-01] VIP G006 never replied" }),
      msg({ kind: "invite", status: "failed", idempotency_key: "k1:failed:1" }),
      msg({ kind: "invite", status: "failed", idempotency_key: "k1:failed:2" }),
      msg({ kind: "invite", status: "failed", idempotency_key: "k2:failed:3" }),
      msg({ kind: "invite", status: "sent", idempotency_key: "k2" }),
      msg({ kind: "send_failure", status: "failed", idempotency_key: "k3:failed:4" }),
      msg({ direction: "in", kind: "reply", matched: false, subject: "Re: invite" }),
    ]);
    expect(items.map((i) => i.kind)).toEqual(["escalation", "delivery", "unmatched"]);
    expect(items[0].title).toBe("VIP G006 never replied");
    expect(items[1].detail).toContain("Failed 2 times");
  });
});

describe("dashboard sign-in cookie", () => {
  afterEach(() => vi.unstubAllEnvs());
  it("accepts only the token for the current passcode", () => {
    vi.stubEnv("ADMIN_PASSCODE", "secret");
    expect(isSignedIn(dashToken("secret"))).toBe(true);
    expect(isSignedIn(dashToken("other"))).toBe(false);
    expect(isSignedIn(undefined)).toBe(false);
    expect(dashToken("secret")).not.toContain("secret");
  });
  it("edge: no passcode configured locks the dashboard", () => {
    vi.stubEnv("ADMIN_PASSCODE", "");
    expect(isSignedIn("")).toBe(false);
  });
});
