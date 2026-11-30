# Components Map: Basil & Brass Headcount System

Companion to `BUILD_PROMPT.md`. This maps every component to its lane, its job, and the file or table that implements it.

**Principle:** the AI reads, the code decides. The host decides at three gates. The caterer is outside the system.

## 1. Flow

```mermaid
flowchart LR
  subgraph HOST[Host]
    H1[Uploads guest list]
    H2[Gets file error]
    H3{{Gate: decides on silent VIPs}}
    H4{{Gate: reviews & forwards to caterer}}
    H5[Records actual arrivals]
    H6{{Gate: approves fixes}}
  end
  subgraph GUESTS[Guests]
    G1[Gets invite / reminders / clarification]
    G2[Replies in own words]
    G3[Gets waitlist notice]
  end
  subgraph CRON[cron-job.org]
    C1[Every 1 min: POST /api/tick + Bearer CRON_SECRET]
  end
  subgraph EMAIL[Email]
    E1[Outbound sender: host's Google Workspace SMTP, subject starts EV-ID]
    E2[Reply inbox: Resend inbound webhook, rsvp+token at resend.app]
    E3[Result emails]
  end
  subgraph AI[LLM reply reader]
    A1[Reads each reply → JSON]
    A2[Misread finder: v2]
  end
  subgraph APP[Headcount app: code]
    P1[Validates file]
    P2[Scheduler & contact rules]
    P3[[Seat allocator]]
    P4[Final headcount report]
    P5[Accuracy report: v2]
    P6[Insights: v2]
  end
  subgraph DB[Neon Postgres]
    D1[(events, guests)]
    D2[(messages, reply_readings)]
    D3[(final_results)]
    D4[(actuals)]
    D5[(rule_versions)]
  end

  H1 --> P1
  P1 -- invalid --> H2
  P1 -- valid --> D1
  P1 --> P2
  C1 --> P2
  D2 --> P2
  P2 --> E1 --> G1 --> G2 --> E2 --> A1
  A1 -- unclear, first time --> E1
  A1 --> D2
  A1 --> P3
  P3 --> P4 --> E3
  P3 -- silent VIP --> H3
  E3 --> H4
  E3 --> G3
  P4 --> D3
  H4 --> H5 --> P5 --> D4
  P5 --> P6 --> A2
  D4 --> A2 --> H6 --> D5
  D5 -. next event .-> A1
  D5 -. next event .-> P3
  H4 -. host forwards, never the app .-> CATERER[(Caterer: outside system)]
```

## 2. Components by lane

| # | Component | Lane | Stage | Does | Implemented in |
|---|---|---|---|---|---|
| 1 | Upload page | Host | Trigger | Passcode, file input, shows errors if there is no host email | `app/page.tsx`, `app/api/upload/route.ts` |
| 2 | Roster parser | App | Input | Reads the `Guests` and `Event` sheets, normalises headers and VIP values | `lib/roster/parse.ts` |
| 3 | File validator | App | Input | Collects every error; if any, emails the host and sends nothing to guests | `lib/roster/validate.ts` |
| 4 | File-error email | Host | Input | Lists what is wrong | `lib/email/templates.ts#fileError` |
| 5 | Scheduler (tick) | App | Context | Every minute: due invites, reminders, clarifications, window close | `app/api/tick/route.ts`, `lib/scheduler/tick.ts` |
| 5a | External cron | cron-job.org | Trigger | Calls `POST /api/tick` every minute with `Authorization: Bearer CRON_SECRET` (Vercel Hobby allows only daily crons). Unauthorised calls get 401. | cron-job.org job (outside the repo) |
| 6 | Contact rules | App | Context | `canEmail(guest, kind)`: do-not-contact, ≤2 reminders, ≤1 clarification, before close | `lib/rules/contact.ts` |
| 7 | Outbound sender | Email | Context | Re-checks `canEmail` at send time; `[EV-ID]` subject; Reply-To token | `lib/email/send.ts`, `lib/email/provider.ts`; sends via `lib/email/smtp.ts` (host's Google Workspace account) |
| 8 | Guest emails | Guests | Context | Invite, reminder, clarification | `lib/email/templates.ts` |
| 9 | Reply inbox | Email | Processing | Webhook; matches the reply to a guest by token; stores raw text; skips auto-replies | `app/api/inbound/resend/route.ts` (Resend `email.received`, Svix-signed; body fetched via API); `app/api/inbound/route.ts` (Postmark, alternative) |
| 10 | Reply reader | AI | Processing | One reply becomes a `ReplyReading` (schema-checked, confidence) | `lib/reader/readReply.ts`, `lib/reader/prompt.ts` |
| 11 | Guest state updater | App | Processing | Applies the reading: YES / NO / UNCLEAR / OPT_OUT, sets `do_not_contact` | `lib/guests/applyReading.ts` |
| 12 | Seat allocator | App | Processing | Pure function: VIPs first, reply order, first-fit, capacity assert | `lib/allocate/allocate.ts` |
| 13 | Window close job | App | Output | Freeze, allocate, waitlist emails, escalations, report, save | `lib/close/closeEvent.ts` |
| 14 | Final headcount report | App | Output | Exact `G001 \| ATTENDING \| 2` format, total, dietary counts | `lib/report/finalReport.ts` |
| 15 | ESCALATION email | Host | Output | One per VIP with no reply: `[EV-01] ESCALATION [G004]` | `lib/email/templates.ts#escalation` |
| 16 | Waitlist notice | Guests | Output | Clear "no seat yet" email | `lib/email/templates.ts#waitlist` |
| 17 | Host review gate | Host | Output | The host checks the report and forwards it to the caterer (manual) | — (outside the app) |
| 18 | Actuals form | Host | Feedback | Enter who actually came | `app/events/[id]/actuals/page.tsx` (v2) |
| 19 | Accuracy report | App | Feedback | Predicted vs actual, misreads flagged by the host | `lib/feedback/accuracy.ts` (v2) |
| 20 | Insights | App | Improve | Across events: no-reply rate, clarification rate, error trend | `lib/feedback/insights.ts` (v2) |
| 21 | Misread finder | AI | Improve | Suggests prompt and category fixes; never applies them | `lib/feedback/misreadFinder.ts` (v2) |
| 22 | Approve gate | Host | Improve | Accept or reject each suggestion | `app/rules/page.tsx` (v2) |

## 3. Data model (Neon Postgres; migrations in `supabase/migrations/`, run with `npm run migrate`)

```sql
events(
  id uuid pk, event_code text unique,          -- "EV-01"
  name text, venue_capacity int, host_email text,
  reminder_gap_minutes int, rsvp_window_minutes int,
  t0 timestamptz, closes_at timestamptz, closed_at timestamptz null,
  rule_version_id uuid null, created_at timestamptz
)
guests(
  id uuid pk, event_id fk, guest_code text,     -- "G001"
  name text, email text, vip bool, sheet_order int,
  reply_token text unique,
  state text,                                   -- PENDING | INVITED | AWAITING | YES | NO | UNCLEAR | CLARIFY_SENT | OPT_OUT
  plus_ones int default 0, dietary text[], plus_one_dietary text[],
  reminders_sent int default 0, clarification_sent bool default false,
  do_not_contact bool default false,
  replied_at timestamptz null,                  -- time of the reply that set final YES
  unique(event_id, guest_code), unique(event_id, email)
)
messages(
  id uuid pk, event_id fk, guest_id fk null,
  direction text,                               -- out | in
  kind text,                                    -- invite | reminder | clarification | waitlist | final | escalation | file_error | reply
  subject text, body text, provider_id text,
  idempotency_key text unique,                  -- e.g. "{guest_id}:reminder:2"
  sent_at timestamptz, matched bool default true
)
reply_readings(
  id uuid pk, message_id fk, guest_id fk,
  reading jsonb, confidence numeric, model text, prompt_version text,
  host_marked_wrong bool default false, created_at timestamptz
)
final_results(
  id uuid pk, event_id fk, guest_id fk,
  status text,                                  -- ATTENDING | DECLINED | WAITLISTED | NO_REPLY
  party_size int, reason text, created_at timestamptz
)
actuals(event_id fk, guest_id fk null, arrived_count int, recorded_at timestamptz)   -- v2
rule_versions(id uuid pk, prompt text, dietary_categories text[], status text, approved_at timestamptz)  -- v2
```

`messages.idempotency_key` being unique is what makes the tick safe to run twice.

## 3a. Deployment

| Piece | Service |
|---|---|
| App + API | Vercel (Hobby) — https://basil-brass-headcount-nu.vercel.app |
| Database | Neon Postgres (`DATABASE_URL`) |
| Scheduler | cron-job.org → `/api/tick` every minute |
| Send email | Host's Google Workspace SMTP (`EMAIL_PROVIDER=smtp`) — sent as the host's own address |
| Receive replies | Resend inbound (`*.resend.app`) → `/api/inbound/resend` |
| LLM | OpenRouter: reader `LLM_MODEL`, misread finder `MISREAD_MODEL` |

## 4. Repo layout

```
app/
  page.tsx                      upload
  api/upload/route.ts
  api/inbound/route.ts          email webhook
  api/tick/route.ts             cron, CRON_SECRET
  events/[id]/page.tsx          read-only status (guests, states, emails sent)
  events/[id]/actuals/page.tsx  v2
  rules/page.tsx                v2
lib/
  clock.ts                      now(), injectable
  db.ts
  roster/{parse,validate}.ts
  rules/contact.ts
  scheduler/tick.ts
  email/{provider,postmark,fake,send,templates}.ts
  reader/{readReply,prompt,schema,clean}.ts
  guests/applyReading.ts
  allocate/allocate.ts
  close/closeEvent.ts
  report/finalReport.ts
  feedback/{accuracy,insights,misreadFinder}.ts   v2
supabase/migrations/
tests/
  fixtures/{valid,missing-sheet,empty-guests,no-email,no-host}.xlsx
  fixtures/replies.json
  roster.test.ts  contact.test.ts  reader.test.ts
  allocate.test.ts  report.golden.test.ts  e2e.simulation.test.ts
scripts/simulate-event.ts
```

## 5. Hard rule → enforcing component → test

| Rule | Enforced by | Test |
|---|---|---|
| Never contact the caterer | No caterer address anywhere; the sender only allows guest and host emails for the event | `send.test.ts` rejects other recipients |
| Bad file sends nothing | `validate.ts` runs before any guest is created | `roster.test.ts`: guest message count = 0 |
| ≤ 2 reminders, unreplied only | `contact.ts` + idempotency key | `contact.test.ts` over a fake clock |
| Declined or opted out are never emailed | `contact.ts` re-checked inside `send.ts` | Reply "no", then advance the clock: zero sends |
| ≤ 1 clarification; still unclear = not attending | `applyReading.ts` | Two unclear replies give DECLINED |
| Capacity incl. plus-ones | `allocate.ts` assert | Property-based test |
| VIPs first, then reply order | `allocate.ts` sort | `allocate.test.ts` |
| Silent VIP: escalation, not counted | `closeEvent.ts` | E2E asserts the `[EV-01] ESCALATION [G004]` subject |
| `[EV-ID]` prefix on every subject | `send.ts` adds it | Every outbound subject matches `^\[EV-` |
| Reply text is untrusted | `prompt.ts` + `schema.ts` + confidence floor | The injection fixture stays unchanged |
| Idempotent tick | Unique `idempotency_key`, `closed_at` guard | Run the tick twice: same message count |
