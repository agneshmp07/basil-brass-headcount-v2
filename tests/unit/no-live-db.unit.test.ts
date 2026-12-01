/** Guard: tests must never see the live database or a real email provider (a test once wrote to the live DB). */
import { expect, it } from "vitest";
import { getDeps } from "@/lib/deps";
import { MemoryStore } from "@/lib/store/memory";
import { FakeProvider } from "@/lib/email/fake";

it("the app's own settings give tests an in-memory store and the fake email provider", async () => {
  expect(process.env.DATABASE_URL).toBeUndefined();
  expect(process.env.EMAIL_PROVIDER).toBeUndefined();
  const d = await getDeps();
  expect(d.store).toBeInstanceOf(MemoryStore);
  expect(d.provider).toBeInstanceOf(FakeProvider);
});
