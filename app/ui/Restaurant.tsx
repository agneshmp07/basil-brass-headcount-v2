/** Shared restaurant visuals used by the home page, the real event page and /demo. Pure render, no hooks. Styles: app/restaurant.css. */

const PAL = ["#7cf2b0", "#d9a94f", "#ff7a8a", "#7cc8ff", "#c9a7ff", "#ffd36e", "#5fe3d0", "#ff9f5a"];

/** Stable colour per name. */
export function colorOf(name: string): string {
  let h = 0;
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return PAL[h % PAL.length];
}

export const initials = (name: string) => name.split(/\s+/).filter(Boolean).map((w) => w[0]).join("").slice(0, 2).toUpperCase();

export interface SeatGuest { name: string; vip?: boolean }
export interface DoorParty { name: string; size: number }

export function NeonSign({ on = true }: { on?: boolean }) {
  return <div className={`dm-neon ${on ? "on" : ""}`}>Basil <span>&amp;</span> Brass</div>;
}

/** Round tables of four. `seats` is in seating order; the last table may have fewer chairs. */
export function FloorPlan({ seats, waitlist, title = "Floor plan", note = "VIPs first, then first come" }:
  { seats: (SeatGuest | null)[]; waitlist: DoorParty[]; title?: string; note?: string }) {
  const tables = Math.ceil(seats.length / 4);
  return (
    <div className="dm-panel dm-floor">
      <h2>{title} <small>{note}</small></h2>
      <div className="dm-tables">
        {Array.from({ length: tables }, (_, t) => {
          const chairs = seats.slice(t * 4, t * 4 + 4);
          const full = chairs.every(Boolean);
          return (
            <div key={t} className={`dm-table ${full ? "full" : ""}`}>
              <div className="top">T{t + 1}</div>
              {full && <><i className="steam s1" /><i className="steam s2" /><i className="steam s3" /></>}
              {chairs.map((p, c) => (
                <div key={`${c}-${p?.name ?? "x"}`} data-seat={t * 4 + c}
                  className={`dm-chair c${c} ${p ? "taken" : ""} ${p?.vip ? "vip" : ""}`}
                  style={p ? { background: colorOf(p.name) } : undefined} title={p?.name}>
                  {p ? initials(p.name) : ""}
                </div>
              ))}
            </div>
          );
        })}
      </div>
      <div className="dm-door">
        <span className="dm-door-label">🚪 Waitlist at the door</span>
        <div className="dm-queue">
          {waitlist.length === 0 && <span className="dm-empty">nobody yet</span>}
          {waitlist.map((p) => (
            <span key={p.name} className="dm-q" style={{ borderColor: colorOf(p.name) }}>{p.name} · {p.size}</span>
          ))}
        </div>
      </div>
    </div>
  );
}

const C = 2 * Math.PI * 54;

export function Gauge({ value, shown, capacity }: { value: number; shown?: number; capacity: number }) {
  return (
    <div className="dm-gauge">
      <svg viewBox="0 0 120 120" aria-hidden="true">
        <circle cx="60" cy="60" r="54" className="bg" />
        <circle cx="60" cy="60" r="54" className="fg" strokeDasharray={C} strokeDashoffset={C * (1 - Math.min(1, value / Math.max(1, capacity)))} />
      </svg>
      <div><b>{shown ?? value}</b><span>/ {capacity} covers</span></div>
    </div>
  );
}

export function PrepBoard({ diets }: { diets: [string, number][] }) {
  const max = Math.max(1, ...diets.map((d) => d[1]));
  return (
    <>
      <h3>Prep board</h3>
      <ul className="dm-prep">
        {diets.length === 0 && <li className="dm-empty">No special plates yet</li>}
        {diets.map(([d, n]) => (
          <li key={d}><span>🍽 {d.replace(/_/g, " ")}</span><i style={{ width: `${(n / max) * 100}%` }} /><b>×{n}</b></li>
        ))}
      </ul>
    </>
  );
}
