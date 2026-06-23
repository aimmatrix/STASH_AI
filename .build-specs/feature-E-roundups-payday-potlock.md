# SPEC — Feature E: Roundups + Payday Auto-Save + Pot Locking (Phase 2)

> Builder = Sonnet. Build STRICTLY to spec. If reality differs from a stated path/signature/field, **STOP and report to Opus** — do not improvise. Branch `feat/affordability-split-receipt` (continue; do NOT switch/commit/push). Do NOT apply the migration or deploy edge fns (Opus does that after review). OpenWolf RETIRED — don't touch `.wolf/*`.

## WHY
Phase 2 of the "beat competitors" roadmap (`MARKET_RESEARCH.md` §6 — retention via "psychology of the pot"). Monzo/Plum-style mechanics layered on the EXISTING pots system. **Gating: FREE** (retention is the binding growth constraint) — flags exist only as kill-switches.

## CONFIRMED ANCHORS (Opus-verified)
- **Pots:** table `public.pots` (owner RLS already enabled). Columns incl. `id, user_id, name, emoji, amount_locked (numeric, current balance), goal_type, monthly_target, cap_amount`. **NO `lock_until` column — add it.**
- **Pot money-move (REUSE):** `lib/wallet.ts::moveMoneyToPot(userId, potId, amount, ...)` (~L75) — updates `pots.amount_locked += amount` AND inserts a `'Manual Stash'` transaction (audit). `withdrawFromPot(...)` (~L154) subtracts + inserts a reversal `'Manual Stash'` transaction. `returnPotFundsToWallet` (~L225). READ this file first — replicate its EXACT transaction shape (category `'Manual Stash'`, the `type` it uses) in the server RPC below.
- **Transactions:** inserts MUST set `type` ('expense'|'income'|'transfer') or `update_balance_on_transaction` ignores them. `'Manual Stash'` + `'Goal'` categories are in `lib/transactionFilters.ts::INTERNAL_TRANSFER_CATEGORIES` (excluded from spend totals) — roundup/sweep stashes use `'Manual Stash'`, so they won't pollute spend.
- **Expense insert (roundup hook point):** `components/QuickExpenseModal.tsx` — TWO success paths: ~L116 (no bank account; sets `type:'expense'`) and ~L153 (`supabase.from('transactions').insert(...)`, bank-account path). Hook fires AFTER a successful expense insert on BOTH paths.
- **Pay cycle:** `utils/payCycle.ts::getPayCycle(profile, now)` → `{cycleStart, nextPayday, daysRemaining}`. `profiles` cols: `pay_day(int), next_payday(date), pay_frequency, working_days_only, monthly_income`.
- **Cron model (REUSE):** model the payday edge fn on `supabase/functions/lifecycle-push/index.ts` — `assertCronAuthorization` (Bearer `TRUELAYER_CRON_SECRET`), `createServiceClient()`, Expo push helper, batch. pg_cron pattern: `cron.schedule(name, sched, $$ SELECT net.http_post(url:=current_setting('app.supabase_functions_base_url')||'/<fn>', headers:=jsonb_build_object('Authorization','Bearer '||current_setting('app.truelayer_cron_secret'),...), body:=...) $$)` preceded by a guarded `cron.unschedule`.
- **Migration/RLS template:** `supabase/migrations/20260623000000_complaint_assistant.sql` (owner RLS, all 4 ops, GRANT to authenticated, updated_at trigger). **Pull live `pg_get_functiondef` before any CREATE OR REPLACE of an existing fn.**
- **Rules-table analog:** `transaction_rules` (owner RLS + JSONB-ish config). Settings analog: `user_nudge_state`.
- **i18n:** `constants/i18n/supplementalStrings.ts` ×7 (ar/de/fr/es/it/nl/tr) + `translateUiString`. **Analytics:** `lib/analytics.ts` `Analytics`+`track`. **Wrappers:** `components/Pressable.tsx`, `components/TextInput.tsx`. **Money:** `lib/parseMoneyInput.ts`.

---

# E-BACKEND (build first)

## E0. `constants/featureFlags.ts` (EDIT) — add:
```ts
roundups: true,         // Phase 2 — round-up spare change to a pot (FREE)
paydayAutoSave: true,   // Phase 2 — payday sweep to a pot (FREE)
potLocking: true,       // Phase 2 — lock a pot until a date (FREE)
```

## E1. `lib/roundup.ts` (NEW, PURE, tested) — the deterministic core
```ts
export interface RoundupResult { roundup: number; roundedTotal: number; }
export const DEFAULT_ROUND_TO = 1;        // round expenses UP to nearest £1
export const ROUND_TO_OPTIONS = [0.5, 1, 2, 5] as const;
// Spare change to sweep for a single expense. expenseAmount = positive major units.
export function computeRoundup(expenseAmount: number, roundTo?: number, minExpense?: number): RoundupResult;
```
Logic: `amt = Math.abs(expenseAmount)`; `step = roundTo && roundTo>0 ? roundTo : DEFAULT_ROUND_TO`; if `amt <= 0` or `amt < (minExpense ?? 0)` → `{roundup:0, roundedTotal: round2(amt)}`. `roundedTotal = Math.ceil(round2(amt/step - 1e-9)) * step` (epsilon guards float). `roundup = round2(roundedTotal - amt)`. If `roundup <= 0` (whole multiple) → roundup 0. Use `round2(n)=Math.round(n*100)/100`.
**Tests `__tests__/roundup.test.ts` (≥10):** £3.40 @1→£0.60; £4.00 @1→£0 (whole); £3.40 @0.5→£0.10; @2 → ceil to even; @5; minExpense filter (£0.50 expense, min £1 → 0); roundTo<=0 falls back to 1; 0/negative → 0; float-safe (£0.10*n sums); rounding base 0.5 with £2.25→£2.50→£0.25.

## E2. Migration FILE (WRITE only): `supabase/migrations/20260623000001_auto_save_and_pot_lock.sql`
```sql
-- Phase 2: pot locking + auto-save rules (roundups + payday sweep).

-- 1) Pot locking — self-imposed friction (client-writable via existing pots owner RLS).
ALTER TABLE public.pots ADD COLUMN IF NOT EXISTS lock_until timestamptz;

-- 2) auto_save_rules — per-user roundup + payday-sweep config.
CREATE TABLE IF NOT EXISTS public.auto_save_rules (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id            uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  kind               text NOT NULL CHECK (kind IN ('roundup','payday_sweep')),
  enabled            boolean NOT NULL DEFAULT true,
  destination_pot_id uuid REFERENCES public.pots(id) ON DELETE SET NULL,
  round_to           numeric,        -- roundup: nearest unit (e.g. 1.00)
  min_expense        numeric,        -- roundup: ignore expenses below this
  sweep_mode         text CHECK (sweep_mode IN ('fixed','topup_to')),  -- payday_sweep
  sweep_amount       numeric,        -- payday_sweep: amount (fixed) or target (topup_to)
  last_run_at        timestamptz,    -- payday_sweep dedupe
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, kind)
);
CREATE INDEX IF NOT EXISTS idx_auto_save_rules_user ON public.auto_save_rules(user_id);

ALTER TABLE public.auto_save_rules ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS auto_save_rules_select_own ON public.auto_save_rules;
CREATE POLICY auto_save_rules_select_own ON public.auto_save_rules FOR SELECT TO authenticated USING (auth.uid()=user_id);
DROP POLICY IF EXISTS auto_save_rules_insert_own ON public.auto_save_rules;
CREATE POLICY auto_save_rules_insert_own ON public.auto_save_rules FOR INSERT TO authenticated WITH CHECK (auth.uid()=user_id);
DROP POLICY IF EXISTS auto_save_rules_update_own ON public.auto_save_rules;
CREATE POLICY auto_save_rules_update_own ON public.auto_save_rules FOR UPDATE TO authenticated USING (auth.uid()=user_id) WITH CHECK (auth.uid()=user_id);
DROP POLICY IF EXISTS auto_save_rules_delete_own ON public.auto_save_rules;
CREATE POLICY auto_save_rules_delete_own ON public.auto_save_rules FOR DELETE TO authenticated USING (auth.uid()=user_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.auto_save_rules TO authenticated;

CREATE OR REPLACE FUNCTION public.touch_auto_save_rules_updated_at() RETURNS trigger
LANGUAGE plpgsql AS $$ BEGIN NEW.updated_at = now(); RETURN NEW; END; $$;
DROP TRIGGER IF EXISTS trg_auto_save_rules_updated_at ON public.auto_save_rules;
CREATE TRIGGER trg_auto_save_rules_updated_at BEFORE UPDATE ON public.auto_save_rules
  FOR EACH ROW EXECUTE FUNCTION public.touch_auto_save_rules_updated_at();

-- 3) apply_pot_stash — server-callable pot stash used by the payday cron.
--    MUST replicate lib/wallet.ts::moveMoneyToPot's writes EXACTLY (read it first):
--    update pots.amount_locked += amount (owner-scoped) + insert a 'Manual Stash'
--    transaction with the SAME type/sign moveMoneyToPot uses.
CREATE OR REPLACE FUNCTION public.apply_pot_stash(p_user_id uuid, p_pot_id uuid, p_amount numeric, p_label text DEFAULT 'Auto-save')
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_owned boolean; BEGIN
  IF p_amount IS NULL OR p_amount <= 0 THEN RETURN jsonb_build_object('success',false,'error','bad_amount'); END IF;
  SELECT EXISTS(SELECT 1 FROM pots WHERE id=p_pot_id AND user_id=p_user_id) INTO v_owned;
  IF NOT v_owned THEN RETURN jsonb_build_object('success',false,'error','not_owner'); END IF;
  UPDATE pots SET amount_locked = COALESCE(amount_locked,0) + p_amount WHERE id=p_pot_id AND user_id=p_user_id;
  -- BUILDER: mirror moveMoneyToPot's transaction insert exactly (type + sign + fields).
  INSERT INTO transactions (user_id, amount, category, type, merchant, created_at)
    VALUES (p_user_id, /* match moveMoneyToPot sign */ -ABS(p_amount), 'Manual Stash', /* match */ 'transfer', p_label, now());
  RETURN jsonb_build_object('success',true);
END; $$;
REVOKE ALL ON FUNCTION public.apply_pot_stash(uuid,uuid,numeric,text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.apply_pot_stash(uuid,uuid,numeric,text) TO authenticated, service_role;
```
**STOP-CHECK:** before finalizing the `INSERT INTO transactions` inside `apply_pot_stash`, READ `moveMoneyToPot` in `lib/wallet.ts` and match its transaction `type`, sign, and columns EXACTLY. If moveMoneyToPot does NOT insert a transaction with `type` set, or uses different columns, STOP-report rather than guess (wrong `type` silently breaks the balance trigger).

## E3. `supabase/functions/payday-autosave/index.ts` (NEW) — daily cron
Mirror `lifecycle-push/index.ts` structure (OPTIONS, POST-only, `assertCronAuthorization` with `TRUELAYER_CRON_SECRET`, `createServiceClient`, JSON summary, `verify_jwt=false` semantics). Copy its helpers verbatim (cors, json, requireEnv, createServiceClient, assertCronAuthorization).
Job:
1. Fetch enabled payday_sweep rules joined to profiles: `auto_save_rules` where `kind='payday_sweep' AND enabled AND destination_pot_id IS NOT NULL`, plus the user's `profiles.next_payday, pay_day, currency_symbol, language, push tokens`.
2. **Payday-today gate:** fire only when the user's payday is today (UTC date). Prefer `profiles.next_payday::date = current_date`. (Keep it simple — do NOT reimplement full getPayCycle in Deno; rely on next_payday. If next_payday is null, skip.)
3. **Dedupe:** skip if `last_run_at` is within the last 25 days (a month-ish guard). On fire, `UPDATE auto_save_rules SET last_run_at=now()` BEFORE the stash (claim-first).
4. **Amount:** `fixed` → `sweep_amount`; `topup_to` → `max(0, sweep_amount - pots.amount_locked)` for the destination pot. Skip if computed amount <= 0.
5. Stash via `rpc('apply_pot_stash', {p_user_id, p_pot_id: destination_pot_id, p_amount, p_label:'Payday auto-save'})`. On failure, roll back `last_run_at` (set back to prior) + record error.
6. Send one Expo push (reuse lifecycle `sendExpoPush`): localized "💰 Payday auto-save — {symbol}{amount} moved to {pot}." `data:{type:'payday_autosave', target:'pots'}`. Localize via a small `PAYDAY_COPY` map keyed by language (en + 7 langs), default en.
7. Return summary `{scanned, swept, skipped, errors}`.
**Migration cron** (append to E2 file OR a separate `20260623000002_payday_cron.sql` — your choice, state which): `CREATE EXTENSION IF NOT EXISTS pg_cron; pg_net;` then guarded `cron.unschedule('payday-autosave')` + `cron.schedule('payday-autosave','0 6 * * *', $$ ...net.http_post .../payday-autosave... $$)` (daily 06:00 UTC), mirroring `notify-merchant-nudge` exactly.

## E-BACKEND GATE
`npx tsc --noEmit` (grep changed files — 0 new). `npx jest __tests__/roundup.test.ts`. `npx eslint lib/roundup.ts constants/featureFlags.ts`. Report RAW + paste `lib/roundup.ts`, the migration(s), the payday-autosave job + the `apply_pot_stash` transaction insert (with confirmation it matches moveMoneyToPot), and any STOP/deviation. Do NOT deploy/apply.

---

# E-CLIENT (build after E-BACKEND review)

## E4. `lib/autoSaveRules.ts` (NEW) — client CRUD/service
```ts
export interface RoundupRule { id?: string; enabled: boolean; destinationPotId: string | null; roundTo: number; minExpense: number; }
export interface PaydaySweepRule { id?: string; enabled: boolean; destinationPotId: string | null; sweepMode: 'fixed'|'topup_to'; sweepAmount: number; }
export async function getRoundupRule(): Promise<RoundupRule | null>;       // select where kind='roundup'
export async function getPaydaySweepRule(): Promise<PaydaySweepRule | null>;
export async function upsertRoundupRule(r: RoundupRule): Promise<void>;     // upsert onConflict (user_id,kind)
export async function upsertPaydaySweepRule(r: PaydaySweepRule): Promise<void>;
```
Use existing `supabase` client; map camel↔snake; RLS sets user_id (include `user_id` from `supabase.auth.getUser()` on insert).

## E5. Roundup hook in `components/QuickExpenseModal.tsx`
- After a SUCCESSFUL expense insert on BOTH success paths (the ~L116 path and the ~L153 path), add a best-effort (never blocks/throws) roundup:
  - guard `FEATURE_FLAGS.roundups`; fetch the cached roundup rule (load once via `getRoundupRule()` in a `useEffect`, store in state — do NOT fetch on every expense); if `rule?.enabled && rule.destinationPotId`:
    - `const { roundup } = computeRoundup(amountValue, rule.roundTo, rule.minExpense);`
    - if `roundup > 0`: `await moveMoneyToPot(userId, rule.destinationPotId, roundup, ... )` (match its signature from lib/wallet.ts) inside try/catch; `Analytics.roundupSwept({ amount: roundup })`.
  - Only roundup expense rows (category not in INTERNAL_TRANSFER_CATEGORIES, and `type==='expense'`). Do NOT roundup the stash transaction itself (infinite-loop guard: moveMoneyToPot writes a 'Manual Stash' row, which is not an expense, so it won't re-trigger — but the hook is in QuickExpenseModal only, not a global txn listener, so safe).

## E6. Pot locking — `lib/wallet.ts` + UI
- `lib/wallet.ts::withdrawFromPot`: add an optional `opts?: { force?: boolean }`. Before withdrawing, fetch the pot's `lock_until`; if `lock_until` is in the future and `!opts.force`, return a typed result `{ ok:false, locked:true, lockUntil }` (do NOT throw). Keep existing behavior when unlocked or forced. (If withdrawFromPot's current return shape differs, adapt minimally + STOP-report.)
- Add `lib/potLock.ts`: `lockPot(potId, untilISO)` / `unlockPot(potId)` = `supabase.from('pots').update({lock_until}).eq('id',potId)` (RLS owner). `isPotLocked(lockUntil, nowISO): boolean`.
- UI: in the pot detail / withdraw flow (grep where withdrawFromPot is called — likely a pot detail screen / modal), if locked, show a confirm: `translateUiString('This pot is locked until {date}. Withdraw anyway?')` → on confirm call withdraw with `{force:true}`. Add a lock toggle (lock until a date picker) in the pot edit UI. `Analytics.potLocked`/`potUnlocked`/`potEarlyWithdraw`.

## E7. Settings UI — `app/auto-save.tsx` (NEW) + entry point
A simple screen to configure both rules (reuse `Pressable`, `TextInput`, `parseMoneyInput`, `translateUiString`):
- **Roundups** section: enable toggle; round-to selector (ROUND_TO_OPTIONS chips); destination-pot picker (list user's pots — grep how pots are listed, e.g. a `usePots`/`useGoals` hook); a one-line "rounds each expense up to the nearest {symbol}{roundTo} and tucks the change into {pot}."
- **Payday auto-save** section: enable toggle; mode (fixed amount / top up to); amount input; destination-pot picker; "on payday we'll move {…} into {pot}."
- Save → `upsertRoundupRule` / `upsertPaydaySweepRule`. Analytics on save.
- **Entry point:** add an "Auto-save & Round-ups" row in **Profile → Money Tools** (mirror the Complaint Assistant entry added there) → route `/auto-save`.

## E8. Analytics (`lib/analytics.ts`) + E9. i18n (×7)
- Analytics methods: `roundupSwept({amount})`, `roundupRuleSaved({round_to, enabled})`, `paydaySweepRuleSaved({mode, enabled})`, `potLocked({days})`, `potUnlocked()`, `potEarlyWithdraw()`, `autoSaveOpened()`.
- i18n ×7 for all new strings (toggles, "Round-ups", "Payday auto-save", "Spare change", the lock confirm w/ `{date}`, "Auto-save & Round-ups", section descriptions). Genuine native translations; keep `{...}` placeholders.

## E-CLIENT GATE
`npx tsc --noEmit` (grep changed files — 0 new). `npx eslint lib/autoSaveRules.ts lib/potLock.ts app/auto-save.tsx`. Report RAW + the roundup hook diff in QuickExpenseModal + the withdrawFromPot lock change + where you put the entry point + any STOP.

## REPORT (to Opus)
What shipped; tests; migration(s) flagged for prod apply; payday-autosave deploy note (verify_jwt=false + cron); FOUNDER-DECISIONS (all FREE; round-to default £1; payday cron 06:00 UTC; roundup covers manually-logged expenses only since bank-sync is parked — server-side roundup deferred).
