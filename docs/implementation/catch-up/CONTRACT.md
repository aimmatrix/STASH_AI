# Catch-up check-ins: foundation contract (slice F)

Status: **built and tested locally; migration NOT applied; flag `catchUpPilot` OFF.**
Branch `feat/catchup-foundation`, based on `origin/main` `810cd4a3`.
Spec: `docs/strategy/logging-habit-plan-2026-11-03.md` (4 November brief, §2, §4, §9).
Other slices (Home journey UI, reminder migration, analytics) build on this API. It is meant to be stable; change it here first.

## What it is

A small, user-owned log of **deliberate catch-up activity**. Progress (today, this week, days credited) is **derived** from these rows. There is no incremented server streak. It is **not the money ledger**: a no-spend fact never creates a transaction and never moves a balance. `lib/loggingStreak.ts` is untouched (legacy streak display unchanged, nothing migrated or zeroed).

## Table `public.catchup_checkins`

Migration: `supabase/migrations/20261104120000_catchup_checkins.sql` (additive, idempotent, header says NOT APPLIED + rollback).

| Column | Notes |
|---|---|
| `id` uuid | server default |
| `user_id` uuid | owner; `DEFAULT auth.uid()`, RLS pins it to `auth.uid()`; cascades on account delete |
| `operation_id` text | client-minted idempotency key, 8–80 chars, **unique per owner** |
| `kind` text | CHECK in `expense_save`, `reviewed_import`, `up_to_date`, `no_spend` |
| `local_day` date | captured local calendar day (in `time_zone`); **the day that earns credit** |
| `time_zone` text | IANA zone the day was computed in (informational; `local_day` is authoritative) |
| `no_spend_date` date | `no_spend` only: the one date declared. Usually = `local_day`; a historical declaration names one earlier date and still credits `local_day` only |
| `scope` jsonb | `no_spend` only: `{ v: 1, all_tracked, account_ids?, includes_cash? }`, ≤ 2 KB, never amounts/merchants |
| `linked_operation_id` text | `transactions.external_id` of the linked expense; plain text on purpose (the transaction may sync later or never) |
| `captured_at` timestamptz | device clock at capture |
| `undone_at` | person undid it. **Monotone** (trigger) |
| `superseded_at` | later spending ended the zero-spend claim; the day **keeps** its credit. **Monotone** |
| `created_at` | server default |

Shape rule: `no_spend` ⇔ has `no_spend_date` and `scope`; every other kind has neither. `local_day` must be within ±1 day of the UTC date of `captured_at`.

**Security:** RLS on; owner can SELECT own, INSERT own (born live: `undone_at`/`superseded_at` must be null), UPDATE own. No DELETE policy and no DELETE privilege. `anon` gets nothing. Column grants: INSERT only the 9 client columns; UPDATE only `undone_at`, `superseded_at`.

**Write shapes (must not change without the migration):**
- record: `upsert(row, { onConflict: 'user_id,operation_id', ignoreDuplicates: true })` (`ON CONFLICT DO NOTHING`). **Never a DO UPDATE upsert**: column-level UPDATE excludes `id`, so it fails 42501 like the `profiles` upsert did.
- undo: `update({ undone_at }).eq('user_id', me).eq('operation_id', id).is('undone_at', null)`
- supersede: `update({ superseded_at }).eq('user_id', me).eq('kind','no_spend').eq('no_spend_date', d).is('superseded_at', null).is('undone_at', null)`

Credit is a habit signal: the client's clock is trusted (only a ±1 day sanity CHECK). **Never use facts to gate entitlement, money or paywalls.**

## Kinds and rules

| Concept | In code |
|---|---|
| Check-in day | one local day with ≥1 credited fact; **one credit per day however many rows** |
| Credited fact | `undone_at == null` and not server-rejected |
| Balance check | **not a kind.** Cannot be recorded (`invalid_kind`) |
| Automatic/background import | **not a kind.** Earns nothing until a person reviews it and the flow records `reviewed_import` / `up_to_date` |
| Weekly habit | ≥1 credited day in the Monday–Sunday week of the **captured** local days |
| No-spend | own typed fact, one standing claim per date; affects nothing but `declaredNoSpendDates` |
| Supersession | real spending dated D ends D's claim; credit kept; claim no longer in `declaredNoSpendDates` |
| Undo | marks `undone_at`; credit for the day drops only if nothing else qualifies it |
| Partial batch | credit for what was durably saved; **never "all caught up"** while rows are unresolved (`classifyReviewOutcome`) |

Time rules: the day is computed **once at capture** (zone-aware) and stored as a key; weeks and "today" are exact day-number arithmetic (`utils/calendarDays.ts`), never `Math.ceil` on ms. Offline replay preserves `local_day`, `time_zone` and `captured_at`. Travel and DST never move a stored day.

## API

Import pure pieces from `lib/catchUp` (no supabase import). Import the hook from its own file.

```ts
import { useCatchUpStatus } from '../lib/catchUp/useCatchUpStatus';
import { mintCatchUpOperationId, classifyReviewOutcome, isNoSpendOfferable } from '../lib/catchUp';
```

### `useCatchUpStatus(): CatchUpStatus`

```ts
interface CatchUpStatus {
  enabled: boolean;          // false = flag off or signed out: inert, writes refused
  ready: boolean;            // this account's on-device state has been read
  today: CatchUpTodayState;  // { status: 'none'|'checked_in'|'no_spend'|'queued', kind, operationId, noSpendSuperseded }
  week: WeekProgress;        // { weekStart, weekEnd, days[7]{day,completed,isToday,isFuture}, completedDays, completedCount, habitMet }
  creditedDayCount: number;  // distinct credited days in the cached window (~70 days)
  declaredNoSpendDates: string[]; // standing no-spend dates (queued ones included) for the guide/runway slice
  pendingCount: number;      // > 0 = "Saved on this phone, will sync"
  recordCatchUp(input: RecordCatchUpInput): Promise<RecordCatchUpResult>;
  undoCatchUp(operationId: string): Promise<UndoCatchUpResult>;
  supersedeNoSpendForDate(spendDate: string): Promise<{ ok: boolean; affectedLocally: number }>;
  refresh(): Promise<void>; // send queued work, re-read server
}
```

`today.status`: `queued` = counted on this phone only; `checked_in` = synced real catch-up (or a no-spend that later spending superseded, `noSpendSuperseded: true`); `no_spend` = a standing synced claim. Real spending beats a zero-spend claim the same day. `today.operationId` is what to pass to `undoCatchUp`.

Effects are keyed on `user?.id`; facts shown are only the loaded account's (a different login sees none of the previous account's, not even for one render). Flag off = no reads, writes, listeners or timers.

### `recordCatchUp(input)`

```ts
interface RecordCatchUpInput {
  kind: 'expense_save' | 'reviewed_import' | 'up_to_date' | 'no_spend';
  operationId?: string;          // mint ONCE per flow (mintCatchUpOperationId) and reuse on every retry / double tap
  linkedOperationId?: string|null; // the expense's external_id, when there is one
  noSpendDate?: string;          // no_spend only; default = captured local day; never in the future
  scope?: NoSpendScope;          // REQUIRED for no_spend; forbidden otherwise
}
type RecordCatchUpResult =
  | { ok: true; fact; operationId; duplicate: boolean; synced: boolean }
  | { ok: false; reason: 'disabled'|'invalid_kind'|'invalid_input'|'wrong_account'|'persist_failed'; message? };
```

Durable on the phone **first**, then sent; on failure it stays queued and replays with the same operation id, under the same account, with its captured day. `duplicate: true` = already recorded (retry, double tap, or that date's no-spend claim already stands): nothing was written. `synced: false` is the "Saved on this phone, will sync" state. Never throws. `ok: false` is only validation, flag off, or the phone's own storage failing (nothing claimed).

### `undoCatchUp(operationId)` → `{ ok, found, synced }`
Before or after sync. Reverses **only the check-in fact**. The caller reverses the linked expense with the existing expense undo. A record that landed with a lost acknowledgement is still undone (record then undo replay in order).

### `supersedeNoSpendForDate(spendDate)`
Call after **any** transaction lands dated `spendDate` (manual, scan, import, bank). No standing claim = harmless no-op. Also works when the claim exists only on another device.

### Pure helpers (`lib/catchUp`)
`classifyReviewOutcome({foundRows, savedRows, duplicateRows, unresolvedRows}) → { kind | null, allCaughtUp }` · `isNoSpendOfferable(date, knownSpendDates)` · `declaredNoSpendDates(facts, knownSpendDates?)` (known spending wins over a claim even before a supersede write arrives) · `weekProgress`, `todayState`, `creditedDays`, `localDayKey(date, tz)`, `weekDayKeys(key)`.

## What other slices must do

**Home journey UI**
1. Gate every catch-up surface on `useCatchUpStatus().enabled`. With it false, render exactly what exists today.
2. **Order of operations for an expense:** commit the transaction first through the existing path (live or `lib/offlineQueue.ts`), **then** `recordCatchUp({ kind, operationId, linkedOperationId: <that expense's external_id> })`. If the fact write fails the expense stays saved; the fact reconciles by operation id; **never resubmit the expense to repair progress.**
3. Mint `operationId` when the sheet/flow opens, reuse it on retry. For a batch: **one** fact for the whole batch (`classifyReviewOutcome`), never one per row.
4. "Nothing today": offer only if `isNoSpendOfferable(today, knownSpendDates)`; otherwise show "All spending added". Record with `kind: 'no_spend'` and a readable `scope` (`{ v: 1, all_tracked: true }`). It is never an expense.
5. After saving any expense with date D: `supersedeNoSpendForDate(D)`.
6. Show `pendingCount > 0` as "Saved on this phone, will sync", not "Synced". Never show success before `ok: true`. Never claim "All caught up" while unresolved rows remain.
7. Do not record a balance check here. It is a separate observation.

**Reminder migration**
- "Suppress today's slot after a durable qualifying check-in" = `today.status !== 'none'` (undone ⇒ `none` again, so an undo re-opens eligibility). A balance check never suppresses the habit slot.
- Weekly users: `week.habitMet`. Key reminder reads on user id; stop an old account's schedules on logout (facts are per-account on device already).

**Guide / runway slice (no-spend effect on the figure)**
- Read `declaredNoSpendDates` and pass it to `lib/unloggedDays.ts` as exempt dates (exact date only; see plan §11–12C). Combine with the known spending dates you already have via `declaredNoSpendDates(facts, knownSpendDates)`. A queued declaration is a local estimate until synced.

**Analytics**
- Use `kind`, `synced`, `duplicate`, counts and bands only. No amounts, merchants, dates or free text. `operationId` correlates retries (count once). An analytics failure must never block the record.

## Offline, ownership, identity

- Storage: one AsyncStorage key per account, `@stashai_catchup_v1:<userId>`; typed ops `record | undo | supersede`, **not** `OfflineTransaction`s (a no-spend can never become an expense). Each op also carries its owner.
- Replay only while the op's owner is the signed-in account (`getSession`, no network). A flush for another account sends nothing; a flush running when someone signs out stops (`lib/signOutEpoch.ts`) and writes nothing back. Sign-out already clears AsyncStorage (`lib/safeSignOut.ts`).
- Retry rules mirror the expense queue (`lib/catchUp/retry.ts`, pinned by `catchUpRetryParity.test.ts`): offline burns no attempt; transient errors back off 30 s → 30 min and park after 5; payload-level errors (22xxx/23xxx) park at once. **A missing table (migration not applied) keeps the work and retries every 10 minutes: shipping the client before the migration loses nothing.**
- Reinstall restores synced facts from the server; unsynced phone-only work cannot survive uninstall.
- Triggers for a flush: after every record/undo/supersede, hook mount, reconnect (NetInfo), app foreground. `refresh()` also re-reads the last ~70 days.

## Rollout order

1. Review this branch. 2. Owner applies the migration **by name** in the authorised release workflow (below). 3. Ship a build with `catchUpPilot` enabled for the pilot cohort (see "Flag wiring"). Flag off remains the default and changes nothing.

### Apply (owner, when authorised)
Apply only `supabase/migrations/20261104120000_catchup_checkins.sql` by name (MCP `apply_migration`, name `catchup_checkins`). **Never `supabase db push`.** Confirm live by name: `select to_regclass('public.catchup_checkins')`, 3 policies, trigger `catchup_checkins_keep_state`. Re-running the file is safe.
Rollback (destroys any facts written): `DROP TABLE IF EXISTS public.catchup_checkins; DROP FUNCTION IF EXISTS public.catchup_checkins_keep_state();`

### Flag wiring
`lib/featureFlags.ts` has `catchUpPilot` (default `false`, parsed like the others, `isCatchUpPilotEnabled()`). It is read from `extra.featureFlags` in `app.config.js`, which this slice did **not** edit; a bundle only gets the flag when `app.config.js` bakes it (e.g. `catchUpPilot: process.env['STASH_CATCHUP_PILOT'] === '1'` next to `botOnboarding`). Do that in the pilot slice.

## Tests and evidence

`__tests__/catchUp*.test.ts(x)`: days (DST/midnight/travel, zone pinned), derive, store model, controller (idempotent retry, double tap, lost ack, crash after persist, undo pre/post sync, partial batch, supersession, one credit per day, different login, sign-out fence, two devices, reinstall, midnight, DST, travel, offline replay day, unapplied migration), migration contract (client ↔ SQL agreement, additive, no delete, lane guards), hook (inert flag-off, user-id keying), flag, retry parity.
`migration-smoke.mjs`: the SQL on a real Postgres (PGlite): 25 checks, including the DO UPDATE upsert refusal, RLS across two users, monotone undo, anon denied, idempotent re-run.

## Known limits / not done here

- No UI, no reminder changes, no `app.config.js` flag wiring. (Analytics is wired by the integration branch from outside `lib/catchUp/**`: `lib/catchUpTelemetry.ts`, see `docs/metrics/catch-up/EVENTS.md`.)
- No server-side supersession: spending from a bank feed or another device ends a claim only when a client calls `supersedeNoSpendForDate`, or at read time via `declaredNoSpendDates(facts, knownSpendDates)`. A DB trigger on `transactions` was deliberately not added (it would touch the money table). Consumers should use the read-time form.
- A client can lie about `local_day` within ±1 day of its clock. Facts are a habit signal only.
- Legacy `{count, lastDate}` streaks are neither imported nor zeroed.
