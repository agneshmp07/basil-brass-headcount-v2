"use client";
import { useEffect, useRef, useState } from "react";
import { confetti } from "./confetti";
import { NeonSign } from "./ui/Restaurant";
import { useRouter } from "next/navigation";
import { demoMode } from "@/lib/demoMode";

type Res = { ok: boolean; errors: string[]; warnings: string[]; eventId?: string; showOnPage?: boolean; message?: string };

const TICKER = "Mise en place · Invites out · Tickets in · Tables set · Service! · ";
const STEPS = ["Fill the template", "Upload it", "Guests reply", "Get the headcount"];

export default function Home() {
  const [res, setRes] = useState<Res | null>(null);
  const [busy, setBusy] = useState(false);
  const [fileName, setFileName] = useState("");
  const [dragging, setDragging] = useState(false);
  const router = useRouter();
  const open = demoMode(); // local demo: no passcode
  const fileInput = useRef<HTMLInputElement>(null);
  const glow = useRef<HTMLDivElement>(null);

  // Cursor glow follows the pointer.
  useEffect(() => {
    const move = (e: PointerEvent) => {
      if (glow.current) { glow.current.style.left = `${e.clientX}px`; glow.current.style.top = `${e.clientY}px`; }
    };
    window.addEventListener("pointermove", move);
    return () => window.removeEventListener("pointermove", move);
  }, []);

  // Celebrate a successful upload, then go straight to the live floor for that event.
  useEffect(() => {
    if (!res?.ok || !res.eventId) return;
    confetti();
    const t = setTimeout(() => router.push(`/events/${res.eventId}`), 1400);
    return () => clearTimeout(t);
  }, [res, router]);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    try {
      const r = await fetch("/api/upload", { method: "POST", body: new FormData(e.currentTarget) });
      setRes(await r.json());
    } catch {
      setRes({ ok: false, errors: ["Upload failed. Please try again."], warnings: [] });
    }
    setBusy(false);
  }

  // Tilt a card toward the pointer.
  const tilt = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5;
    const y = (e.clientY - r.top) / r.height - 0.5;
    e.currentTarget.style.transform = `perspective(700px) rotateX(${-y * 14}deg) rotateY(${x * 14}deg) translateY(-6px)`;
  };
  const untilt = (e: React.PointerEvent<HTMLDivElement>) => { e.currentTarget.style.transform = ""; };

  // Magnetic button: pulled toward the pointer.
  const magnet = (e: React.PointerEvent<HTMLButtonElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - (r.left + r.width / 2);
    const y = e.clientY - (r.top + r.height / 2);
    e.currentTarget.style.transform = `translate(${x * 0.25}px, ${y * 0.35}px) scale(1.05)`;
  };
  const unmagnet = (e: React.PointerEvent<HTMLButtonElement>) => { e.currentTarget.style.transform = ""; };

  return (
    <main className="wrap">
      <div ref={glow} className="glow" aria-hidden="true" />

      <section className="hero">
        <div className="hero-sign"><NeonSign /></div>
        <h1 aria-label="Upload guest list">
          {"Upload guest list".split("").map((c, i) => (
            // Hue sweeps basil (150°) to brass (40°) across the word.
            <span key={i} className="letter" style={{ animationDelay: `${i * 0.04}s`, ["--c" as string]: `hsl(${150 - (110 * i) / 16} 80% 65%)` }} aria-hidden="true">{c === " " ? " " : c}</span>
          ))}
        </h1>
        <p>We invite, read every reply, and hand you the headcount.</p>
      </section>

      <div className="ticker" aria-hidden="true"><span>{TICKER.repeat(3)}</span></div>

      <section className="steps" aria-label="How it works">
        {STEPS.map((t, i) => (
          <div key={i} className="step" style={{ animationDelay: `${0.3 + i * 0.12}s` }} onPointerMove={tilt} onPointerLeave={untilt}>
            <b>{`0${i + 1}`}</b><small className="course">Course {i + 1}</small>{t}
          </div>
        ))}
      </section>

      <div className="card order">
        <div className="order-head"><b>ORDER · NEW EVENT</b></div>
        <form onSubmit={submit} className="form">
          {!open && (
            <label className="field">
              Passcode
              <input name="passcode" type="password" required autoComplete="off" />
            </label>
          )}
          <label className={`drop ${dragging ? "over" : ""}`}
            onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              // Explicit drop: put the dropped file into the real input so the form submits it.
              e.preventDefault();
              setDragging(false);
              const f = e.dataTransfer.files?.[0];
              if (!f || !fileInput.current) return;
              const dt = new DataTransfer();
              dt.items.add(f);
              fileInput.current.files = dt.files;
              setFileName(f.name);
            }}>
            <strong>{fileName || "Drop guest list (.xlsx)"}</strong>
            <span>{fileName ? "Click to swap" : "or click to browse"}</span>
            <input ref={fileInput} name="file" type="file" accept=".xlsx,.xls" required onChange={(e) => setFileName(e.currentTarget.files?.[0]?.name ?? "")} />
          </label>
          <button className="go" disabled={busy} onPointerMove={magnet} onPointerLeave={unmagnet}>
            {busy ? "Firing…" : "🔥 Fire the invites"}
          </button>
        </form>

        {res && (
          <section className={`result ${res.ok ? "ok" : "bad"}`} role="status">
            {res.ok && <p>Order fired. Opening the floor… <a href={`/events/${res.eventId}`}>→</a></p>}
            {!res.ok && res.message && <p>{res.message}</p>}
            {!res.ok && !res.showOnPage && res.errors.length > 0 && <p>The host has been emailed the problems below.</p>}
            {res.errors.length > 0 && <ul>{res.errors.map((x, i) => <li key={i}>{x}</li>)}</ul>}
            {res.warnings.length > 0 && <ul>{res.warnings.map((x, i) => <li key={i}>{x}</li>)}</ul>}
          </section>
        )}
      </div>

      <nav className="links">
        <a href="/demo" className="demo-link">▶ Live demo</a>
        <a href="/dashboard">Dashboard</a>
        <a href="/BasilBrass_Input_Template.xlsx" download>Template</a>
        <a href="/BasilBrass_Demo_Guests.xlsx" download>Demo sheet</a>
        <a href="/privacy">Privacy</a>
      </nav>
    </main>
  );
}
