/**
 * Builds public/BasilBrass_Demo_Guests.xlsx: a ready-to-upload demo guest list.
 * Every guest email is a plus-address of DEMO_INBOX, so all invites land in one inbox you control and you can reply as any guest.
 * Run: DEMO_INBOX=you@gmail.com DEMO_EVENT_ID=EV-94 npx tsx scripts/make-demo-sheet.ts (each upload needs a new event ID)
 */
import * as XLSX from "xlsx";
import { writeFileSync } from "node:fs";
import { parseWorkbook } from "../lib/roster/parse";
import { validateRoster } from "../lib/roster/validate";

const inbox = process.env.DEMO_INBOX ?? "host@example.com";
const [local, domain] = inbox.split("@");
const plus = (tag: string) => `${local}+${tag}@${domain}`;

const guests: [string, string][] = [
  ["Meera Kapoor", "Yes"], ["Aarav Mehta", "No"], ["Priya Nair", "No"], ["Rohan Iyer", "No"],
  ["Fatima Sheikh", "Yes"], ["Kabir Shah", "No"], ["Ananya Rao", "No"], ["Vikram Singh", "No"],
  ["Isha Patel", "No"], ["Dev Malhotra", "No"], ["Sara Thomas", "No"], ["Zoya Khan", "Yes"],
  ["Rahul Verma", "No"], ["Nikhil Joshi", "No"], ["Leela Pillai", "No"], ["Omar Siddiqui", "No"],
];

const wb = XLSX.utils.book_new();
XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([
  ["guest_id", "name", "email", "vip"],
  ...guests.map(([name, vip], i) => [`G${String(i + 1).padStart(3, "0")}`, name, plus(name.split(" ")[0].toLowerCase()), vip]),
]), "Guests");
// 16 invitees, 12 covers: enough yeses overflow to the waitlist. 20-minute window, reminders every 5, so the demo closes quickly.
XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([
  ["event_id", "event_name", "venue_capacity", "host_email", "reminder_gap_minutes", "rsvp_window_minutes"],
  [process.env.DEMO_EVENT_ID ?? "EV-92", "Basil & Brass Chef's Table", 12, inbox, 5, 20],
]), "Event");

const buf = XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;
const check = validateRoster(parseWorkbook(buf));
if (!check.ok) { console.error("Demo sheet fails the app's own validation:", check); process.exit(1); }
writeFileSync("public/BasilBrass_Demo_Guests.xlsx", buf);
console.log(`Wrote public/BasilBrass_Demo_Guests.xlsx (${guests.length} guests, inbox ${inbox}) and it passes validation.`);
