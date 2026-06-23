# SPEC — Deferred #1: Feature B weekly merchant-nudge server push (pg_cron + edge fn)

> Builder = Sonnet. Build STRICTLY to spec. Model the edge fn on the EXISTING `supabase/functions/lifecycle-push/index.ts` (cron-driven batch push w/ claim-dedup) — reuse its helpers/patterns verbatim where possible. If reality differs from a stated path/signature, STOP and report. Do NOT deploy or apply the migration (Opus does that after review). Do NOT commit/push.

## GOAL
A weekly cron computes, per user, the top "smart swap" merchant nudge (server-side, DETERMINISTIC — same logic as `lib/merchantInsights.ts`) and sends ONE Expo push. Dedup so a user isn't pushed more than once per ~4 weeks. Localized copy ×8 langs.

## CONFIRMED ANCHORS (Opus recon)
- `lifecycle-push/index.ts`: cron auth `Authorization: Bearer ${TRUELAYER_CRON_SECRET}` via `assertCronAuthorization`; `createServiceClient()` (SUPABASE_URL + SERVICE_ROLE_KEY); `push_tokens` table `{user_id, token}`; Expo push → POST `https://exp.host/--/api/v2/push/send` with `[{to,sound:'default',title,body,data}]` batched 100 (`sendExpoPush`/`chunkArray`); claim-before-send + rollback-on-failure dedup (`claimTouch`/`releaseClaim`, dup = code 23505); returns a JSON summary; deployed with `verify_jwt=false`.
- Client logic to PORT (faithfully, same thresholds): `lib/merchantNormalize.ts::normalizeMerchant` (canonical brand map + ref-code/store-number stripping) and `lib/merchantInsights.ts` (`MERCHANT_NUDGE_DEFAULTS` = {windowDays:90,minVisits:3,minPctGap:0.15,minAbsGap:5,minMonthlySaving:5}; per-(category,merchant) stats; `findMerchantNudges` picks pricier/cheaper per category; `isInternalTransferRow` exclusion of savings/transfer rows — REQUIRED so it never compares "Locked"/"Withdrawn From Saving").
- `transactions` columns: `merchant, category, amount(signed), type('expense'), created_at, user_id`.
- pg_cron pattern (mirror `supabase/migrations/20260514000001_notify_card_alerts_cron.sql`): GUCs `app.supabase_functions_base_url` + `app.truelayer_cron_secret` already set on the DB; `cron.schedule(name, sched, $$ SELECT net.http_post(url := current_setting('app.supabase_functions_base_url')||'/<fn>', headers := jsonb_build_object('Content-Type','application/json','Authorization','Bearer '||current_setting('app.truelayer_cron_secret')), body := jsonb_build_object('job','<fn>','scheduled_at',NOW())) $$)` with a `DO $$ BEGIN PERFORM cron.unschedule('<name>'); EXCEPTION WHEN OTHERS THEN NULL; END $$;` first.
- `profiles.language` holds the user locale code (en/ar/de/es/fr/it/nl/tr).

## FILES

### 1. `supabase/functions/_shared/merchantNudge.ts` (NEW, pure Deno TS)
Port of the client logic. Export:
```ts
export interface MerchantTxn { merchant: string; category: string; amount: number; date: string; }
export interface TopNudge { category: string; pricier: string; cheaper: string; avgPricier: number; avgCheaper: number; estMonthlySaving: number; }
export function normalizeMerchant(raw: string): string;
export function findTopMerchantNudge(txns: MerchantTxn[], now: Date): TopNudge | null;
```
- `normalizeMerchant`: copy the canonical map + cleaning rules from `lib/merchantNormalize.ts` (uppercase/trim, strip diacritics + ref codes + store numbers + POS/DD/CARD tokens, CANONICAL_MAP lookup, Title-Case fallback, 'Unknown' for empty).
- Internal-transfer exclusion: copy `isInternalTransferRow` (EXCLUDED_CATEGORIES savings/transfer/income + INTERNAL_NAME_RE) from `lib/merchantInsights.ts`.
- `findTopMerchantNudge`: window 90d; group by (category, normMerchant) excluding internal rows; keep visits≥3; per category with ≥2 merchants, pricier=max avg, cheaper=min avg; emit when `avgPricier ≥ avgCheaper*1.15` AND `(avgPricier-avgCheaper)≥5` AND `estMonthlySaving≥5` where `estMonthlySaving = round2((avgPricier-avgCheaper) * (visitsPricier/(90/30)))`; return the single highest-saving candidate across all categories (or null).
- No IO. round2 helper.

### 2. `supabase/functions/notify-merchant-nudge/index.ts` (NEW)
Mirror lifecycle-push structure. `Deno.serve` → OPTIONS, POST-only, `assertCronAuthorization` (TRUELAYER_CRON_SECRET), `createServiceClient`, run job, return summary `{scanned, candidates, pushed, skipped, errors}`. `verify_jwt=false` semantics (cron-secret protected).
Job:
1. Eligible users = `push_tokens.user_id` (distinct) MINUS users with a `merchant_nudge_log` row in the last 28 days MINUS users with `profiles.merchant_nudge_push_enabled = false`. (Fetch distinct push-token user_ids; fetch recent-log user_ids; fetch opted-out user_ids; set-difference. Cap the batch to 1000 users/run — `log()` if capped.)
2. For each eligible user: fetch last-90d expense transactions `select('merchant,category,amount,created_at').eq('user_id',u).eq('type','expense').gte('created_at', now-90d).limit(1000)`; map to `MerchantTxn{merchant,category:category??'Other',amount:Math.abs(amount),date:created_at}`; `findTopMerchantNudge`. If null → skip.
3. CLAIM before send: `insert into merchant_nudge_log {user_id, category, est_saving}` (this is the dedup record). On 23505/duplicate → skip. (A weekly cron is effectively single-run, but claim-first keeps it safe.)
4. Build localized push copy from a `MERCHANT_PUSH_COPY` map keyed by language (en + ar/de/es/fr/it/nl/tr), each `{title, body}` with placeholders `{pricier}`,`{cheaper}`,`{saving}`,`{symbol}` interpolated (fetch the user's `profiles.currency_symbol` + `language` — batch these with the eligible-users query). Default to 'en' when language missing. Example EN: title `💸 A cheaper option for {category}`, body `You spend more at {pricier} than {cheaper} — switching could save about {symbol}{saving}/month.`
5. Send Expo push to all the user's tokens (`sendExpoPush`, copy verbatim from lifecycle-push), `data:{type:'merchant_nudge', category, target:'audit'}`. On send failure → delete the claim row (rollback) + record error.
6. Tally summary.
- Copy the helper fns (cors, json, requireEnv, createServiceClient, assertCronAuthorization, chunkArray, sendExpoPush, isDuplicateError, getErrorMessage) from lifecycle-push.

### 3. `supabase/migrations/20260621000001_merchant_nudge_push.sql` (NEW — WRITE, do not apply)
```sql
-- Dedup/send log (service-role only)
CREATE TABLE IF NOT EXISTS public.merchant_nudge_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  category text NOT NULL,
  est_saving numeric NOT NULL DEFAULT 0,
  sent_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_merchant_nudge_log_user_sent ON public.merchant_nudge_log(user_id, sent_at DESC);
ALTER TABLE public.merchant_nudge_log ENABLE ROW LEVEL SECURITY;
-- No client policies → only the service role (which bypasses RLS) can read/write.

-- Server-readable opt-out for the weekly push channel (default on)
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS merchant_nudge_push_enabled boolean NOT NULL DEFAULT true;

-- Weekly cron — Sunday 18:00 UTC
CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;
DO $$ BEGIN PERFORM cron.unschedule('notify-merchant-nudge'); EXCEPTION WHEN OTHERS THEN NULL; END $$;
SELECT cron.schedule('notify-merchant-nudge', '0 18 * * 0', $$
  SELECT net.http_post(
    url := current_setting('app.supabase_functions_base_url') || '/notify-merchant-nudge',
    headers := jsonb_build_object('Content-Type','application/json','Authorization','Bearer '||current_setting('app.truelayer_cron_secret')),
    body := jsonb_build_object('job','notify-merchant-nudge','scheduled_at',NOW())
  ) AS request_id;
$$);
```

## NOTES / SCOPE
- The in-app per-category opt-out (`lib/merchantNudgeState.ts`, AsyncStorage device-local) is SEPARATE from this server channel; the server gates on `profiles.merchant_nudge_push_enabled` + the 28-day cooldown. (A future bridge could sync the in-app opt-out to the DB — out of scope here; note it.)
- Push delivery to a real device needs a registered token + qualifying data; the gate verification is: deploys clean, runs (200 + summary), writes/reads the dedup log correctly.

## GATE
- `npx tsc --noEmit` won't typecheck Deno files (excluded) — that's fine; ensure the client build is unaffected: `grep -E 'merchantNudge|notify-merchant' /tmp/tsc.log` empty.
- Report: paste `_shared/merchantNudge.ts`, the `notify-merchant-nudge/index.ts` job + copy map, the migration, and confirm parity of thresholds with `lib/merchantInsights.ts`. Any STOP/deviation.
