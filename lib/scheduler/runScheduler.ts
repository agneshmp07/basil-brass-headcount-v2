import type { AppDeps } from "../deps";
import { pollReplies } from "../inbox/pollReplies";
import { tick } from "./tick";

/** One scheduler pass: read new replies from the host's Gmail first (so this pass sees them), then send/close. A Gmail problem must not stop the sending. */
export async function runScheduler(deps: AppDeps) {
  let replies: unknown = "inbox not configured";
  if (deps.inbox) {
    try { replies = await pollReplies(deps, deps.inbox); } catch (e) { replies = { error: (e as Error).message }; console.error("pollReplies failed", e); }
  }
  return { ...(await tick(deps)), replies };
}
