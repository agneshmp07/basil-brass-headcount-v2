/** Tiny Web Audio synth for /demo. No audio files. Every call is a no-op when muted or unsupported. */

let ctx: AudioContext | null = null;
let enabled = true;

export function setSound(on: boolean) { enabled = on; if (on) ac(); }

function ac(): AudioContext | null {
  if (typeof window === "undefined" || !("AudioContext" in window)) return null;
  ctx ??= new AudioContext();
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}

function out(): { c: AudioContext; t: number } | null {
  if (!enabled) return null;
  const c = ac();
  return c && c.state === "running" ? { c, t: c.currentTime } : null;
}

function tone(freq: number, dur: number, opts: { type?: OscillatorType; gain?: number; at?: number; to?: number } = {}) {
  const o = out(); if (!o) return;
  const { c, t } = o; const start = t + (opts.at ?? 0);
  const osc = c.createOscillator(); const g = c.createGain();
  osc.type = opts.type ?? "sine";
  osc.frequency.setValueAtTime(freq, start);
  if (opts.to) osc.frequency.exponentialRampToValueAtTime(opts.to, start + dur);
  g.gain.setValueAtTime(opts.gain ?? 0.2, start);
  g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  osc.connect(g).connect(c.destination);
  osc.start(start); osc.stop(start + dur + 0.02);
}

function noise(dur: number, opts: { gain?: number; at?: number; type?: BiquadFilterType; freq?: number; to?: number } = {}) {
  const o = out(); if (!o) return;
  const { c, t } = o; const start = t + (opts.at ?? 0);
  const buf = c.createBuffer(1, Math.ceil(c.sampleRate * dur), c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const src = c.createBufferSource(); src.buffer = buf;
  const f = c.createBiquadFilter(); f.type = opts.type ?? "highpass";
  f.frequency.setValueAtTime(opts.freq ?? 2000, start);
  if (opts.to) f.frequency.exponentialRampToValueAtTime(opts.to, start + dur);
  const g = c.createGain();
  g.gain.setValueAtTime(opts.gain ?? 0.15, start);
  g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  src.connect(f).connect(g).connect(c.destination);
  src.start(start); src.stop(start + dur);
}

export const sfx = {
  /** Kitchen ticket printer chatter. */
  printer() { for (let i = 0; i < 9; i++) noise(0.025, { at: i * 0.04, gain: 0.12, freq: 3500 }); },
  /** AI scanner sweep. */
  whoosh() { noise(0.4, { type: "bandpass", freq: 400, to: 3000, gain: 0.18 }); },
  /** Rubber stamp. Lower and harder for a decline. */
  thud(hard: boolean) {
    tone(hard ? 110 : 160, 0.2, { to: 45, gain: 0.5 });
    noise(0.07, { type: "lowpass", freq: 900, gain: 0.3 });
  },
  /** A guest lands in a chair; pitch rises per seat. */
  pop(n: number) { tone(520 + n * 90, 0.12, { type: "triangle", to: 900 + n * 90, gain: 0.16 }); },
  /** Party sent to the door. */
  door() { tone(330, 0.25, { type: "sawtooth", to: 180, gain: 0.07 }); },
  /** Countdown tick; `go` is the higher start note. */
  beep(go = false) { tone(go ? 1320 : 880, go ? 0.35 : 0.12, { type: "square", gain: 0.06 }); },
  /** Service bell: two strikes with a bright partial. */
  ding() {
    for (const at of [0, 0.35]) {
      tone(1318, 1.8, { at, gain: 0.22 });
      tone(2637, 1.2, { at, gain: 0.08 });
      tone(3951, 0.6, { at, gain: 0.04 });
    }
  },
};
