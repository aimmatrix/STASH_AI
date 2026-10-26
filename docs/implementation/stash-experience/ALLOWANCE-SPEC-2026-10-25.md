# Spec — a free weekly allowance of manual expenses after the free Pro ends (D26, 25 Oct 2026)

Owner request: "after the 14 days, allow a small free weekly allowance of manual expenses (scans, AI and new plans stay
Pro), behind a server config switch, with tests and copy updates."

## Rules

- **Who:** pilot members whose grant has ENDED and who have no other entitlement (today's `expired` phase, server:
  `access_core_enforced` true AND a grant exists AND `grant.ends_at <= now`). Not-started members, legacy accounts,
  subscribers and active grants are unaffected.
- **What:** new `transactions` rows with `type = 'expense'` AND `source = 'manual'` AND a negative `amount` (the app
  stores every expense as a negative amount; a zero or positive manual `expense` is refused with the ordinary hint and
  takes no slot), inserted by the caller's own request. Nothing else: income ("Add money"), transfers, statement imports and scans (`statement_import`,
  `statement_scan`), split bills, new plans / bills / goals / budgets, Atlas / Solon / scans (edge functions) all stay
  Pro. Editing and deleting existing rows stay free, as today.
- **How many:** `expired_allowance_per_week` (default 5, CHECK 1–20) per calendar week, Monday 00:00 to Monday 00:00
  **Europe/London** (the cohort is UK-only).
- **Switch:** `expired_allowance_enabled boolean not null default false`. Off = today's strict behaviour, byte for
  byte. Both columns live on `public.access_pilot_config` (service role only), set by the operator like the others.
- **Counting:** a ledger, not a count of existing rows, so deleting an expense later never gives a slot back:
  `public.access_allowance_uses (id uuid pk default gen_random_uuid(), user_id uuid not null, week_start date not null,
  transaction_id uuid not null unique, created_at timestamptz not null default now())`, RLS on, no client grants,
  index `(user_id, week_start)`. Concurrency: take `pg_advisory_xact_lock(hashtextextended('access_allowance:' ||
  user_id, 0))` before counting, so two simultaneous saves can never both take the last slot.
- **Undo gives the slot back (within 10 minutes):** deleting an expense whose ledger row was created less than 10
  minutes ago (Undo, or the app rolling back a save whose balance step failed) deletes that ledger row with it, so the
  slot is free again; a delete after 10 minutes keeps the slot used. The refund and the delete commit together and
  inserts are serialised by the lock, so a refund only ever lowers the count: the free expenses a member keeps from a
  week can never exceed `per_week`. Inert while the switch is off or the owner is not enforced.
- **A free expense stays a manual expense:** while the switch is on and the owner is enforced, a row that took a slot
  cannot be updated (by the member's own request) to `type` other than `'expense'`, `source` other than `'manual'`, an
  `amount` that is zero or positive (the app stores an expense as a negative amount), or a different `id`; refused as
  `PT402` / `access_required` with the ordinary hint. Merchant, category, date, notes, wallet and another negative
  amount stay free. Rows that never took a slot are as free to edit as before (D3).
- **Offline admissions:** a row bound to an open admission still passes first (existing path) and does NOT consume the
  allowance.
- **Refusal:** beyond the allowance the insert is refused exactly as today (`PT402`, `access_required`), with hint
  `'allowance_used'` so the client can tell "used up this week" from "locked".

## Server (one additive migration `20261025120000_access_expired_allowance.sql`)

1. `alter table public.access_pilot_config add column if not exists expired_allowance_enabled boolean not null
   default false, add column if not exists expired_allowance_per_week integer not null default 5 check (between 1
   and 20)`.
2. The ledger table above.
3. `public.access_allowance_week_start(p_now timestamptz) returns date` (Monday, Europe/London) and
   `public.access_allowance_status(p_user uuid, p_now timestamptz default now()) returns jsonb`:
   `{ "enabled": bool, "per_week": int, "applies": bool /* member with an ended grant, enforced */, "used_this_week":
   int, "remaining": int /* 0 unless applies */, "week_start": date, "resets_at": timestamptz /* next Monday 00:00
   London */ }`. Security definer, `search_path = ''`, service role only.
4. `create or replace function public.enforce_core_access_transactions()`: same as today, plus, after the admission
   check and before refusing: if the allowance applies, `new.type = 'expense'`, `new.source = 'manual'`, `new.amount < 0`, lock, count
   this week's ledger rows, and if `< per_week` insert the ledger row (`new.id`) and `return new`; otherwise raise with
   hint `'allowance_used'` (or the normal hint when the allowance does not apply). Keep it AFTER INSERT (see the
   existing header comment for why).
4b. Two guards on `public.transactions` for rows that took a slot (security definer, `search_path = ''`, no client
   grants, `pg_trigger_depth() > 1` skipped, inert with the switch off or an owner who is not enforced):
   `trg_access_allowance_row_guard` BEFORE UPDATE OF `id, type, source, amount` (the "stays a manual expense" rule
   above; the caller's own request only, so the service role is not refused) and `trg_access_allowance_undo` AFTER
   DELETE (the 10-minute refund above).
5. `access_state_for` returns one more key: `"expired_allowance": access_allowance_status(p_user, v_now)` (always
   present for an authenticated caller; `enabled` tells the client whether to promise it).
6. Reporting: add `allowance_expenses` (ledger rows per member) to the existing reporting function/view if it is a
   simple join; otherwise leave reporting alone and say so.
7. `rollback-seven-day-access.sql`: part 1 also turns `expired_allowance_enabled` off and drops the two guards of 4b;
   part 2 drops the ledger and the two columns.
8. DB smoke cases (scripts/audit/access-pilot-*.mjs), run against a disposable PostgreSQL: allowance off → the first
   manual expense of an expired member is refused (unchanged); on → `per_week` manual expenses pass, the next is
   refused with hint `allowance_used`; income, transfer, `statement_scan`, `statement_import` and a core table (e.g.
   `goals`) are refused; a manual expense with a positive, zero or NaN amount is refused with the ordinary hint and takes no
   slot (also through the RPC, in a batch, and with the week used up) while negative amounts count; a delete after 10 minutes does not free a slot, while Undo inside 10 minutes does (9 min 50 s
   yes, 10 min 10 s no; not with the switch off, with enforcement off, for a subscriber or for a row that never took a
   slot; save-and-undo churn, also from 16 workers, and undos racing new saves keep rows and ledger equal and never
   above `per_week`); an allowance row cannot be updated into income, a transfer, a scan or import row, a zero or
   positive amount, or a new id (also through an upsert), while an ordinary edit passes and the guard stands down for the
   service role, with the switch or enforcement off and for a subscriber; a new London week (Sunday 23:59 → Monday
   00:00, also across the 25 Oct / 28 Mar clock changes) resets; an active, subscribed, not-started member or a legacy
   account is never counted; an admitted offline row passes without consuming; two concurrent inserts at
   `per_week − 1` used → exactly one passes (also right after an Undo).

## Client contract

- `AccessServerState.expiredAllowance: { enabled: boolean; perWeek: number; applies: boolean; usedThisWeek: number;
  remaining: number; resetsAt: number /* ms */ } | null` parsed from `expired_allowance` (absent → null, so an old
  server is today's behaviour). Exposed on the access context as `access.expiredAllowance`. Cached with the state.
- `requireAccess('manualExpense', trigger)`: a new work kind used ONLY by the Quick Expense "Expense" save (not "Add
  money", not split, not receipt / voice / scan cards). For phase `expired` with `applies && remaining > 0` it allows;
  otherwise it behaves exactly like `coreWrite`. After a successful allowance save: decrement locally (optimistic),
  refresh the access state in the background, emit `access_allowance_used { remaining }`. If the save is undone or
  rolled back within 10 minutes the server has already given the slot back: refresh the state (never trust a local
  increment alone); a delete after 10 minutes leaves the slot used. On a server refusal with hint
  `allowance_used`: refresh, keep the draft (existing kept-row behaviour) and open the membership screen with
  `reason=allowance_used`.
- Offline: an expired member with a cached `remaining > 0` may queue a manual expense. The queued row is tagged
  `allowance_save` (persisted with it, never sent to the server), and the free count everywhere (the gate, the quiet
  line, the banner and the toast) is ONE derived view: the server's `remaining` (live or cached, rolled over to a new
  week) minus the tagged rows still in the persisted queue, so a restart offline cannot promise more than the server
  will take. A flush that sends such a row reports it: one `access_allowance_used` per row it inserted, then the state
  is re-read. A later server refusal is handled by the existing kept-row path (the row stays queued and counted).

## Copy (all eight languages; numbers via `{count}` tokens, plural-safe like the existing count strings)

| Surface | When the allowance is on |
|---|---|
| Start notice "after" line | "After that, you can still see and export everything and add {count} expenses a week. Everything else new needs Stash Pro." (today's line when off) |
| Home expired banner body | "No payment was taken. You can still add {count} expenses a week for free." / when used up: "You've used this week's free expenses. More on {weekday}." (button unchanged) |
| Quick Expense, expired member | one quiet line above the amount: "{remaining} of {count} free expenses left this week"; the Scan transactions / Scan receipt / Speak it cards show a small lock and open the membership screen; "Split this with others" is hidden |
| Toast after an allowance save | "£X logged · {remaining} free expenses left this week" / last one: "£X logged · that was this week's last free expense" |
| Membership / expiry screen | Always free gains "Add up to {count} expenses a week"; Needs Stash Pro "Add expenses and scans" becomes "Unlimited expenses, and scans"; with `reason=allowance_used` a line at the top: "You've used this week's {count} free expenses. They come back on {weekday}." |
| "Has ended" reminder body | UNCHANGED: "Nothing was charged. Your records are still here." The scheduled note never mentions the allowance (it is shown days after it is scheduled, when the switch may have changed); only live screens that read the server's switch promise it |
| LEGAL-DRAFTS.md, ACCESS-MATRIX.md, RELEASE-HANDOFF §5 | the allowance, its switch and that it is off by default |

## Done

tsc clean; eslint 0 errors on changed files; access / onboarding / plan / home / first-use / paywall suites green;
DB smoke suite green on a disposable PostgreSQL (report the counts); no dependency changes; no commits.
