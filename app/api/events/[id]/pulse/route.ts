import { NextResponse } from "next/server";
import { getDeps } from "@/lib/deps";
import { isEventId } from "@/lib/ids";
import { runScheduler } from "@/lib/scheduler/runScheduler";

export const dynamic = "force-dynamic";
export const maxDuration = 60; // sending a batch of invites over Gmail SMTP can take tens of seconds

// Per server instance: at most one scheduler pass per 15 s, however many tabs are open.
let last = 0;
let running: Promise<unknown> | null = null;

/**
 * An open event page calls this every few seconds, so the scheduler runs while the host is watching even without a cron.
 * Only a real event's (unguessable) id can trigger it; the pass is idempotent (duplicate calls send nothing new).
 */
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isEventId(id)) return NextResponse.json({ error: "not found" }, { status: 404 });
  // Don't queue behind a long pass; the page just refreshes and checks again.
  if (running) return NextResponse.json({ ran: false, reason: "pass in progress" });
  if (Date.now() - last < 15_000) return NextResponse.json({ ran: false, reason: "throttled" });
  const deps = await getDeps();
  if (!(await deps.store.getEvent(id))) return NextResponse.json({ error: "not found" }, { status: 404 });
  last = Date.now();
  running = runScheduler(deps);
  try {
    const result = await running;
    console.log(`[pulse] ${JSON.stringify(result)}`);
    return NextResponse.json({ ran: true, result });
  } finally { running = null; }
}
