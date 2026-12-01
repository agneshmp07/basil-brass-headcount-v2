import { NextResponse } from "next/server";
import { safeEqual } from "@/lib/auth";
import { getDeps } from "@/lib/deps";
import { tick } from "@/lib/scheduler/tick";
import { pollReplies } from "@/lib/inbox/pollReplies";

export const dynamic = "force-dynamic";

async function handle(req: Request) {
  const secret = process.env.CRON_SECRET ?? "";
  const m = /^Bearer (.+)$/.exec(req.headers.get("authorization") ?? "");
  if (!secret || !m || !safeEqual(m[1], secret)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const deps = await getDeps();
  // Read new replies from the host's Gmail first, so this pass sees them. A Gmail problem must not stop the sending.
  let replies: unknown = "inbox not configured";
  if (deps.inbox) {
    try { replies = await pollReplies(deps, deps.inbox); } catch (e) { replies = { error: (e as Error).message }; console.error("pollReplies failed", e); }
  }
  return NextResponse.json({ ...(await tick(deps)), replies });
}
export const POST = handle;
export const GET = handle; // Vercel Cron issues GET with Authorization: Bearer $CRON_SECRET
