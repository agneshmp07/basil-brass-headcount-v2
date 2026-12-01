"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

/** Keeps an open event page live: nudges the scheduler (demo mode) and re-renders with fresh data. Stops once service closes. */
export function LivePulse({ eventId, closed }: { eventId: string; closed: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [lastSync, setLastSync] = useState<string>("");

  useEffect(() => {
    if (closed) return;
    let stop = false;
    let inFlight = false;
    const sync = () => {
      if (stop) return;
      router.refresh();
      setLastSync(new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }));
    };
    const beat = async () => {
      if (inFlight) { sync(); return; } // a long pass is still running: just show what has landed so far
      inFlight = true; setBusy(true);
      try { await fetch(`/api/events/${eventId}/pulse`, { method: "POST" }); } catch { /* next beat retries */ }
      inFlight = false; setBusy(false);
      sync();
    };
    void beat();
    const iv = setInterval(beat, 8_000);
    return () => { stop = true; clearInterval(iv); };
  }, [eventId, closed, router]);

  if (closed) return <span className="dm-live done">● Service closed</span>;
  return <span className={`dm-live ${busy ? "busy" : ""}`}>● Live{lastSync ? ` · synced ${lastSync}` : ""}</span>;
}
