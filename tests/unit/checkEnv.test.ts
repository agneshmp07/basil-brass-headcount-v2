import { describe, expect, it } from "vitest";
// @ts-expect-error plain .mjs script, no types
import { checkEnv } from "../../scripts/check-env.mjs";

const base = { OPENROUTER_API_KEY: "k", ADMIN_PASSCODE: "p", CRON_SECRET: "c", INBOUND_WEBHOOK_SECRET: "w", FROM_EMAIL: "h@host.test", INBOUND_DOMAIN: "in.host.test" };

describe("checkEnv", () => {
  it("passes a complete postmark config", () => {
    const r = checkEnv({ ...base, EMAIL_PROVIDER: "postmark", POSTMARK_TOKEN: "t", DATABASE_URL: "postgres://x" });
    expect(r.errors).toEqual([]);
    expect(r.warnings).toEqual([]);
  });
  it("reports missing secrets and missing provider token", () => {
    const r = checkEnv({ FROM_EMAIL: "h@host.test", INBOUND_DOMAIN: "in.host.test", EMAIL_PROVIDER: "postmark" });
    expect(r.errors).toContain("LLM_API_KEY or OPENROUTER_API_KEY is required for any run");
    expect(r.errors).toContain("POSTMARK_TOKEN is required when EMAIL_PROVIDER=postmark");
  });
  it("accepts smtp with Google OAuth instead of a password", () => {
    const env = { ...base, EMAIL_PROVIDER: "smtp", SMTP_USER: "a@b.c", GOOGLE_CLIENT_ID: "i", GOOGLE_CLIENT_SECRET: "s", GOOGLE_REFRESH_TOKEN: "r", DATABASE_URL: "x" };
    expect(checkEnv(env).errors).toEqual([]);
    expect(checkEnv({ ...env, GOOGLE_REFRESH_TOKEN: "" }).errors).toEqual(["EMAIL_PROVIDER=smtp needs SMTP_PASS or the GOOGLE_CLIENT_ID/GOOGLE_CLIENT_SECRET/GOOGLE_REFRESH_TOKEN set"]);
  });
  it("rejects unknown provider and allocation mode", () => {
    const r = checkEnv({ ...base, EMAIL_PROVIDER: "sendgrid", ALLOCATION_MODE: "greedy" });
    expect(r.errors.some((e: string) => e.includes("EMAIL_PROVIDER=sendgrid"))).toBe(true);
    expect(r.errors.some((e: string) => e.includes("ALLOCATION_MODE=greedy"))).toBe(true);
  });
  it("warns about in-memory state and example.com domains", () => {
    const r = checkEnv({ ...base, FROM_EMAIL: "h@example.com" });
    expect(r.warnings).toContain("no DATABASE_URL: state is in memory and lost on restart");
    expect(r.warnings).toContain("FROM_EMAIL or INBOUND_DOMAIN still uses example.com");
  });
});
