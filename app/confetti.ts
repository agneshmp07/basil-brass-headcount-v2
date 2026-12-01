const COLORS = ["#7cf2b0", "#d9a94f", "#ff7a8a", "#ffffff", "#7cc8ff"];

/** Bursts confetti from the centre of the screen. Pure DOM, removes itself. Styles: .confetto in effects.css. */
export function confetti(count = 120) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  for (let i = 0; i < count; i++) {
    const p = document.createElement("i");
    const angle = Math.random() * Math.PI * 2;
    const dist = 200 + Math.random() * 520;
    p.className = "confetto";
    p.style.background = COLORS[i % COLORS.length];
    p.style.setProperty("--x", `${Math.cos(angle) * dist}px`);
    p.style.setProperty("--y", `${Math.sin(angle) * dist - 160}px`);
    p.style.setProperty("--r", `${Math.random() * 1080 - 540}deg`);
    p.style.animationDelay = `${Math.random() * 0.15}s`;
    document.body.appendChild(p);
    setTimeout(() => p.remove(), 2600);
  }
}
