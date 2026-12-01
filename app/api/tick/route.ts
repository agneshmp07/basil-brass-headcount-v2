import { NextResponse } from "next/server";
import { safeEqual } from "@/lib/auth";
import { getDeps } from "@/lib/deps";
import { runScheduler } from "@/lib/scheduler/runScheduler";

export const dynamic = "force-dynamic";
export const maxDuration = 60; // a pass may send a batch of emails

async function handle(req: Request) {
  const secret = process.env.CRON_SECRET ?? "";
  const m = /^Bearer (.+)$/.exec(req.headers.get("authorization") ?? "");
  if (!secret || !m || !safeEqual(m[1], secret)) {
    console.warn(`[tick] rejected: ${m ? "wrong secret" : "no Bearer header"} (${req.method})`); // shows a misconfigured cron in the logs
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const result = await runScheduler(await getDeps());
  console.log(`[tick] ok ${req.method} ${JSON.stringify(result)}`); // one line per scheduler run, so the cron can be checked in the logs
  return NextResponse.json(result);
}
export const POST = handle;
export const GET = handle; // Vercel Cron issues GET with Authorization: Bearer $CRON_SECRET
