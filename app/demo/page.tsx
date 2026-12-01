"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { confetti } from "../confetti";
import { DEMO_EVENT, DEMO_REPLIES, type DemoReply } from "./data";
import { setSound, sfx } from "./sound";
import { colorOf, initials, FloorPlan, Gauge, NeonSign, PrepBoard } from "../ui/Restaurant";

const NAMES = [...new Set(DEMO_REPLIES.map((r) => r.name))];
const LEN = DEMO_REPLIES.length;
const TICK = 1900; // ms per reply at normal speed; all timings below scale with speed
const reduced = () => typeof window !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;

type Phase = "idle" | "count" | "live" | "closed";
interface Party { r: DemoReply; order: number; size: number }

/** Smoothly tweens a number toward its target. */
function useTween(target: number, ms = 700) {
  const [v, setV] = useState(target);
  const from = useRef(target);
  useEffect(() => {
    const a = from.current;
    let start = -1;
    let raf = 0;
    const step = (t: number) => {
      if (start < 0) start = t; // first frame's own clock, so k never goes negative
      const k = Math.max(0, Math.min(1, (t - start) / ms));
      const cur = a + (target - a) * (1 - Math.pow(1 - k, 3));
      from.current = cur;
      setV(cur);
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target, ms]);
  return Math.round(v);
}

/** Demo-only mirror of the real rules: latest reply wins, auto-replies ignored, VIPs seated first, first-fit by arrival. */
function compute(n: number) {
  const latest = new Map<string, { r: DemoReply; order: number }>();
  DEMO_REPLIES.slice(0, n).forEach((r, order) => { if (r.kind !== "auto") latest.set(r.name, { r, order }); });
  const parties: Party[] = [...latest.values()].filter((x) => x.r.kind === "yes")
    .map((x) => ({ ...x, size: 1 + (x.r.plus ?? 0) }))
    .sort((a, b) => Number(!!b.r.vip) - Number(!!a.r.vip) || a.order - b.order);
  const seats: (Party | null)[] = Array(DEMO_EVENT.capacity).fill(null);
  const waitlist: Party[] = [];
  let used = 0;
  for (const p of parties) {
    if (used + p.size <= DEMO_EVENT.capacity) { for (let k = 0; k < p.size; k++) seats[used + k] = p; used += p.size; }
    else waitlist.push(p);
  }
  const vals = [...latest.values()];
  const diets = new Map<string, number>();
  for (const p of parties) for (const d of p.r.diet ?? []) diets.set(d, (diets.get(d) ?? 0) + 1);
  return {
    seats, waitlist, covers: used,
    waitHeads: waitlist.reduce((s, p) => s + p.size, 0),
    declined: vals.filter((x) => x.r.kind === "no" || x.r.kind === "optout").length,
    unclear: vals.filter((x) => x.r.kind === "unclear").length,
    awaiting: NAMES.length - latest.size,
    diets: [...diets.entries()].sort((a, b) => b[1] - a[1]),
  };
}

function stamp(r: DemoReply) {
  switch (r.kind) {
    case "yes": return { text: r.clarified ? "CLARIFIED · YES" : `YES${r.plus ? ` +${r.plus}` : ""}`, cls: "ok" };
    case "no": return { text: "86'd", cls: "no" };
    case "unclear": return { text: "CLARIFY?", cls: "warn" };
    case "auto": return { text: "AUTO-REPLY · SKIP", cls: "mute" };
    case "optout": return { text: "OPT-OUT · DNC", cls: "no" };
  }
}

/** What the AI reader returns for this reply (auto-replies never reach the model: code filters them). */
function readerJson(r: DemoReply): string {
  if (r.kind === "auto") return `// auto-reply detected by code\n// model not called\n{ "skipped": "auto_reply" }`;
  const conf = r.kind === "unclear" ? 0.41 : 0.9 + (r.name.length % 9) / 100;
  return JSON.stringify({
    attendance: r.kind === "optout" ? "no" : r.kind,
    plus_ones: r.plus ?? 0,
    dietary: [...new Set(r.diet ?? [])],
    opt_out: r.kind === "optout",
    confidence: Number(conf.toFixed(2)),
  }, null, 2);
}

/** Types `text` out after `delay` ms. */
function Typewriter({ text, delay, speed }: { text: string; delay: number; speed: number }) {
  const [n, setN] = useState(0);
  useEffect(() => {
    let iv = 0;
    const t = window.setTimeout(() => {
      iv = window.setInterval(() => setN((x) => (x >= text.length ? (clearInterval(iv), x) : x + 2)), 14 / speed);
    }, delay);
    return () => { clearTimeout(t); clearInterval(iv); };
  }, [text, delay, speed]);
  return <>{text.slice(0, n)}<span className="dm-caret">▌</span></>;
}

/** Fly a colour token from the newest ticket's stamp to each chair the party takes (or to the door). */
function fly(name: string, seatIdx: number[], k: number) {
  const src = document.querySelector(".dm-ticket.fresh .dm-stamp")?.getBoundingClientRect();
  if (!src) return;
  const targets = seatIdx.length
    ? seatIdx.map((s) => document.querySelector(`[data-seat="${s}"]`)?.getBoundingClientRect())
    : [document.querySelector(".dm-door-label")?.getBoundingClientRect()];
  const sx = src.left + src.width / 2, sy = src.top + src.height / 2;
  targets.forEach((r, n) => {
    if (!r) return;
    const tx = r.left + r.width / 2, ty = r.top + r.height / 2;
    const el = document.createElement("i");
    el.className = `dm-fly ${seatIdx.length ? "" : "door"}`;
    el.style.background = colorOf(name);
    el.textContent = initials(name);
    document.body.appendChild(el);
    const lift = Math.min(260, 80 + Math.abs(tx - sx) * 0.35);
    const anim = el.animate([
      { transform: `translate(${sx}px, ${sy}px) scale(0.4) rotate(0deg)`, opacity: 0 },
      { transform: `translate(${(sx + tx) / 2}px, ${Math.min(sy, ty) - lift}px) scale(1.5) rotate(200deg)`, opacity: 1, offset: 0.5 },
      { transform: `translate(${tx}px, ${ty}px) scale(1) rotate(360deg)`, opacity: 1 },
    ], { duration: 700 * k, delay: n * 90 * k, easing: "cubic-bezier(.45,0,.25,1)", fill: "both" });
    anim.onfinish = () => { el.remove(); if (seatIdx.length) sfx.pop(n); else sfx.door(); };
  });
}

const clock = (i: number) => { const m = 30 + i * 2; return `${19 + Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}`; };

export default function Demo() {
  const [phase, setPhase] = useState<Phase>("idle");
  const [count, setCount] = useState(3);
  const [i, setI] = useState(0);          // replies printed on the rail
  const [seatN, setSeatN] = useState(0);  // replies applied to the floor (lags so tokens land first)
  const [speed, setSpeed] = useState(1);
  const [sound, setSoundOn] = useState(true);
  const s = useMemo(() => compute(seatN), [seatN]);
  const k = 1 / speed;

  useEffect(() => { setSound(sound); }, [sound]);

  // Phase machine: countdown -> live ticks -> closed.
  useEffect(() => {
    if (phase === "count") {
      sfx.beep();
      const t = setTimeout(() => (count > 1 ? setCount(count - 1) : (sfx.beep(true), setPhase("live"))), 850);
      return () => clearTimeout(t);
    }
    if (phase === "live") {
      const t = setTimeout(() => (i < LEN ? setI(i + 1) : setPhase("closed")), i < LEN ? TICK * k : 1400);
      return () => clearTimeout(t);
    }
    if (phase === "closed") {
      setSeatN(LEN);
      sfx.ding(); confetti(160);
      const t = setTimeout(() => confetti(90), 700);
      return () => clearTimeout(t);
    }
  }, [phase, count, i, k]);

  // Per-ticket choreography: print, scan, stamp, fly, seat.
  useEffect(() => {
    if (phase !== "live" || i === 0) return;
    const r = DEMO_REPLIES[i - 1];
    const timers: number[] = [];
    const at = (ms: number, f: () => void) => timers.push(window.setTimeout(f, ms * k));
    sfx.printer();
    if (r.kind !== "auto") at(450, sfx.whoosh);
    at(1150, () => {
      sfx.thud(r.kind === "no" || r.kind === "optout");
      if (r.kind === "yes" && !reduced()) {
        const next = compute(i);
        const idx = next.seats.flatMap((p, n) => (p?.r.name === r.name ? [n] : []));
        fly(r.name, idx, k);
      }
    });
    at(r.kind === "yes" ? 1850 : 1250, () => setSeatN(i));
    return () => timers.forEach(clearTimeout);
  }, [i]); // eslint-disable-line react-hooks/exhaustive-deps

  const start = () => { setSound(sound); setI(0); setSeatN(0); setCount(3); setPhase("count"); };
  // /demo?autoplay starts service on load (kiosk / presentation mode). Sound unlocks on the first click.
  useEffect(() => { if (new URLSearchParams(location.search).has("autoplay")) start(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const covers = useTween(s.covers);
  const wait = useTween(s.waitHeads);
  const declined = useTween(s.declined);
  const awaiting = useTween(s.awaiting);

  const tickets = DEMO_REPLIES.slice(0, i).map((r, n) => ({ r, n })).slice(-5).reverse();
  const latest = i > 0 ? DEMO_REPLIES[i - 1] : null;


  return (
    <main className="dm" style={{ ["--k" as string]: k }} onPointerDown={() => setSound(sound)}>
      <header className="dm-head">
        <NeonSign on={phase !== "idle"} />
        <p className="dm-sub">{DEMO_EVENT.name} · {DEMO_EVENT.capacity} covers · live RSVP service</p>
        <div className="dm-controls">
          {phase === "idle" || phase === "closed"
            ? <button className="go" onClick={start}>{phase === "idle" ? "▶ Start service" : "↻ Run it again"}</button>
            : <button className="dm-speed" onClick={() => setSpeed(speed === 1 ? 2.5 : 1)}>{speed === 1 ? "⏩ Fast" : "▶ Normal"}</button>}
          <a href="/">← Back to upload</a>
        </div>
      </header>

      <button className="dm-sound" onClick={() => setSoundOn(!sound)} aria-pressed={sound} aria-label={sound ? "Mute sound" : "Turn sound on"} title={sound ? "Mute" : "Sound on"}>
        <span aria-hidden="true">{sound ? "🔊" : "🔇"}</span>{sound ? "Sound on" : "Sound off"}
      </button>

      {phase === "count" && <div className="dm-count" key={count} aria-live="assertive">{count}</div>}

      <div className="dm-window" aria-label="RSVP window">
        <span>19:30 · invites out</span>
        <div className="bar"><i style={{ width: `${(i / LEN) * 100}%` }} /><b style={{ left: `${(i / LEN) * 100}%` }}>{clock(i)}</b></div>
        <span>{phase === "closed" ? "window closed" : "20:14 · window closes"}</span>
      </div>

      <section className="dm-grid">
        {/* Ticket rail + AI reader terminal */}
        <div className="dm-panel dm-rail">
          <h2>Ticket rail <small>replies → AI reader</small></h2>
          <div className="dm-term" aria-live="off">
            <div className="dm-term-bar"><i /><i /><i /><span>reader · gemini-3.1-flash-lite</span></div>
            <pre>{latest ? <Typewriter key={i} text={readerJson(latest)} delay={450 * k} speed={speed} /> : <span className="dm-dim">$ waiting for mail…</span>}</pre>
          </div>
          <div className="dm-wire" />
          {tickets.length === 0 && <p className="dm-empty">Waiting for the first reply…</p>}
          {tickets.map(({ r, n }) => {
            const st = stamp(r);
            return (
              <article key={n} className={`dm-ticket ${n === i - 1 ? "fresh" : ""} ${st.cls === "no" ? "is-no" : ""}`}>
                <header><b>#{String(n + 1).padStart(3, "0")}</b><span>{clock(n)}</span></header>
                <p className="who">{r.name}{r.vip && <em> ★ VIP</em>}</p>
                <p className="txt">“{r.text}”</p>
                {!!r.diet?.length && <p className="diet">{[...new Set(r.diet)].map((d) => <span key={d}>{d}</span>)}</p>}
                <i className="dm-scan" />
                <strong className={`dm-stamp ${st.cls}`}>{st.text}</strong>
              </article>
            );
          })}
        </div>

        <FloorPlan seats={s.seats.map((p) => (p ? { name: p.r.name, vip: p.r.vip } : null))}
          waitlist={s.waitlist.map((p) => ({ name: p.r.name, size: p.size }))} />

        {/* Pass: numbers + prep board */}
        <div className="dm-panel dm-pass">
          <h2>The pass</h2>
          <Gauge value={s.covers} shown={covers} capacity={DEMO_EVENT.capacity} />
          <div className="dm-stats">
            <div><b>{wait}</b><span>waitlisted</span></div>
            <div><b>{declined}</b><span>86&apos;d</span></div>
            <div><b>{awaiting}</b><span>awaiting</span></div>
            <div><b>{s.unclear}</b><span>clarifying</span></div>
          </div>
          <PrepBoard diets={s.diets} />
        </div>
      </section>

      {phase === "closed" && (
        <section className="dm-final" role="status">
          <div className="dm-bell">🛎️</div>
          <h2>Service! Final headcount</h2>
          <p><b>{covers}</b> seated · <b>{wait}</b> waitlisted · <b>{declined}</b> declined · {s.diets.reduce((a, d) => a + d[1], 0)} special plates</p>
          <p className="dm-note">Every reply read by AI. Every seat decided by plain, tested code.</p>
        </section>
      )}
    </main>
  );
}
