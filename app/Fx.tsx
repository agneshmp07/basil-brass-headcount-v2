"use client";
import { useEffect, useRef } from "react";

const PALETTE = ["#7cf2b0", "#d9a94f", "#ff7a8a", "#7cc8ff", "#ffffff"];

/** Site-wide motion layer: particle field that reacts to the pointer, a spark trail, and click ripples. Respects reduced motion. */
export default function Fx() {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const c = canvas.current;
    if (!c || reduce) return;
    const ctx = c.getContext("2d");
    if (!ctx) return;

    let w = 0, h = 0, dpr = 1;
    const mouse = { x: -9999, y: -9999 };
    type P = { x: number; y: number; vx: number; vy: number; r: number; c: string; a: number };
    let parts: P[] = [];

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = window.innerWidth; h = window.innerHeight;
      c.width = w * dpr; c.height = h * dpr;
      c.style.width = `${w}px`; c.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const n = Math.min(140, Math.floor((w * h) / 9000));
      parts = Array.from({ length: n }, () => ({
        x: Math.random() * w, y: Math.random() * h,
        vx: (Math.random() - 0.5) * 0.4, vy: (Math.random() - 0.5) * 0.4,
        r: 1 + Math.random() * 2.6, c: PALETTE[(Math.random() * PALETTE.length) | 0], a: 0.4 + Math.random() * 0.6,
      }));
    };
    resize();
    window.addEventListener("resize", resize);

    const onMove = (e: PointerEvent) => {
      mouse.x = e.clientX; mouse.y = e.clientY;
      // Spark trail: a few short-lived dots at the cursor.
      for (let i = 0; i < 2; i++) spawnSpark(e.clientX, e.clientY);
    };
    const onLeave = () => { mouse.x = mouse.y = -9999; };
    const onDown = (e: PointerEvent) => ripple(e.clientX, e.clientY);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerleave", onLeave);
    window.addEventListener("pointerdown", onDown);

    let raf = 0;
    const frame = () => {
      ctx.clearRect(0, 0, w, h);
      // Links between nearby particles.
      for (let i = 0; i < parts.length; i++) {
        const p = parts[i];
        const dx = p.x - mouse.x, dy = p.y - mouse.y;
        const d2 = dx * dx + dy * dy;
        if (d2 < 22000) { const f = (22000 - d2) / 22000 * 0.6; p.vx += (dx / Math.sqrt(d2 + 1)) * f; p.vy += (dy / Math.sqrt(d2 + 1)) * f; }
        p.vx *= 0.985; p.vy *= 0.985;
        p.x += p.vx; p.y += p.vy;
        if (p.x < 0) p.x = w; if (p.x > w) p.x = 0; if (p.y < 0) p.y = h; if (p.y > h) p.y = 0;
      }
      ctx.lineWidth = 1;
      for (let i = 0; i < parts.length; i++) {
        const a = parts[i];
        for (let j = i + 1; j < parts.length; j++) {
          const b = parts[j];
          const dx = a.x - b.x, dy = a.y - b.y;
          const d = dx * dx + dy * dy;
          if (d < 9000) {
            ctx.strokeStyle = `rgba(124,242,176,${(1 - d / 9000) * 0.18})`;
            ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
          }
        }
      }
      for (const p of parts) {
        ctx.globalAlpha = p.a;
        ctx.fillStyle = p.c;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = 1;
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerleave", onLeave);
      window.removeEventListener("pointerdown", onDown);
    };
  }, []);

  return <canvas ref={canvas} className="fx-canvas" aria-hidden="true" />;
}

/** One spark that drifts and fades. Removes itself. */
function spawnSpark(x: number, y: number) {
  if (document.hidden) return;
  const s = document.createElement("i");
  s.className = "spark";
  const size = 3 + Math.random() * 5;
  s.style.left = `${x}px`; s.style.top = `${y}px`;
  s.style.width = s.style.height = `${size}px`;
  s.style.background = PALETTE[(Math.random() * PALETTE.length) | 0];
  s.style.setProperty("--dx", `${(Math.random() - 0.5) * 60}px`);
  s.style.setProperty("--dy", `${20 + Math.random() * 50}px`);
  document.body.appendChild(s);
  setTimeout(() => s.remove(), 900);
}

/** Expanding ring at the click point. */
function ripple(x: number, y: number) {
  const r = document.createElement("i");
  r.className = "ripple";
  r.style.left = `${x}px`; r.style.top = `${y}px`;
  document.body.appendChild(r);
  setTimeout(() => r.remove(), 900);
}
