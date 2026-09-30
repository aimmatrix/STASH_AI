# Website money check → app handoff (spec, 2026-09-30)

Owner ask: on stashai.co.uk, people upload the last 1–3 months of bank
statements, get a financial audit + a score, are told to go deeper in the app,
and can **continue in the app without re-uploading**. The site also shows the
real App Store reviews.

Owner decisions (2026-09-30):
- Handoff = **both**: onboarding pre-fills from the web audit AND, after
  sign-up, the full Money Scan opens with the audit loaded.
- Unclaimed web audits are kept **7 days**, then deleted. The uploaded file is
  never stored; only the parsed analysis is.

Nothing here is deployed or committed by builders. Work in this worktree only.
Read `docs/design/PRINCIPLES.md` before any UI.

## 1. The audit code

- Alphabet `ABCDEFGHJKMNPQRSTUVWXYZ23456789` (31 chars, no I L O 0 1), length
  **10**, generated server-side. Displayed as `XXXXX-XXXXX`.
- Normalise: uppercase, strip every char not in `[A-Z0-9]`. Valid iff it
  matches `^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{10}$` after normalising.
- Referral codes are always exactly 8 chars (server-generated), so a 10-char
  code is never a referral code. Creator codes must never be issued as exactly
  10 chars of this alphabet (write that rule next to the app regex).

## 2. Links

- Custom scheme (what the website button opens): `stashai://web-audit/<CODE>`
- Universal link (QR on desktop, emails): `https://stashai.co.uk/audit/<CODE>`
  (also `www.`). AASA gains `/audit/*` (NOT `/audit` itself — that is the
  web page). `app/(tabs)/audit.tsx` already owns the in-app `/audit` route, so
  `app/+native-intent.ts` rewrites `/audit/<CODE>` → `/web-audit/<CODE>`.
- Android App Links would need a native build; Android relies on the custom
  scheme button for now.

## 3. Database (one migration: `supabase/migrations/20260930150000_web_audits.sql`)

`public.web_audits`
- `id uuid pk default gen_random_uuid()`
- `code text not null unique check (code ~ '^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{10}$')`
- `created_by uuid unique references auth.users(id) on delete set null` — the
  (anonymous) session that made it; one live audit per session.
- `payload jsonb not null check (pg_column_size(payload) <= 65536)` — shape
  `{ v: 1, analysis: {...}, closing_balance: {amount,date}|null, currency_code: 'GBP' }`
  where `analysis` is exactly the `analysis` object `analyze-bank-statement`
  returned (incl. `itemized_transactions`).
- `score smallint null check (score between 0 and 100)` — as reported by the
  page; analytics only, never trusted for anything else.
- `created_at timestamptz not null default now()`,
  `expires_at timestamptz not null default now() + interval '7 days'`
- `claimed_by uuid references auth.users(id) on delete set null`, `claimed_at timestamptz`
- RLS enabled, **no policies**; `revoke all` from `anon`, `authenticated`.

`public.web_audit_daily_stats(day date pk, created int not null default 0, claimed int not null default 0)`
— funnel counts with no personal data; RLS on, no policies.

`public.create_web_audit(p_created_by uuid, p_payload jsonb) returns jsonb`
(revised after review round 2: **service_role only**, called by
`analyze-bank-statement`, never by the browser, so an audit can only hold what the
server itself parsed)
- `security definer`, `set search_path = public, pg_temp`; `p_created_by` required.
- Rate limit with `public.rate_limit_hit('web_audit_create', p_created_by::text, 5, 3600)`.
- Keep only the top-level keys `v, analysis, closing_balance, reconciliation, currency_code`;
  `analysis` must be a JSON object; enforce the size cap.
- Replace the caller's existing row only while it is unclaimed; a claimed row is
  detached (`created_by = null`) and a new row inserted. Codes come from
  `gen_random_bytes`, with up to 5 retries on a unique violation.
- Upsert `web_audit_daily_stats.created += 1` (UTC day). `score` stays null.
- Returns `{ code, expires_at }`.

`public.get_my_web_audit() returns jsonb` (authenticated): the caller's own
unclaimed, unexpired audit → `{status:'ok', code, expires_at, payload}`, else
`{status:'none'}`. The web page uses it to recover after a lost response, a 402
or a same-tab reload.

`public.claim_web_audit(p_code text) returns jsonb`
- `security definer`; requires `auth.uid()`; grant to `authenticated` only.
- Normalise the code as in §1. Invalid format → `{status:'not_found'}`.
- Rate limits: per caller `rate_limit_hit('web_audit_claim', auth.uid()::text, 20, 3600)`;
  a global breaker on misses only: `rate_limit_hit('web_audit_claim_miss', 'global', 1000, 3600)`.
  Any limit hit → `{status:'rate_limited'}`.
- `is_anon := coalesce((auth.jwt()->>'is_anonymous')::boolean, false)`.
- Row lookup by code with `expires_at > now()`. Missing → `{status:'not_found'}`
  (count a miss). `claimed_by` set and ≠ caller → `{status:'not_found'}`.
- Real (non-anonymous) caller and `claimed_by is null` → bind it
  (`claimed_by = auth.uid(), claimed_at = now()`, stats `claimed += 1`).
  Re-claims by the same user keep working until expiry ("tapped it twice").
- Anonymous caller (onboarding pre-fill) may read an unbound audit but never
  binds it.
- Returns `{ status:'ok', payload, expires_at }`.

Purge: `cron.schedule('web-audits-purge', '17 * * * *', $$delete from public.web_audits where expires_at < now()$$)`,
guarded with the unschedule-if-exists pattern used in
`20260928130213_notify_friend_request_reminder_cron.sql`.

## 4. analyze-bank-statement changes (same change set)

- `ALLOWED_ORIGINS` += `'http://localhost:8766'` (local site preview).
- The anonymous per-IP bucket (`ai:statement:anon-ip:hour`) uses a salted hash from
  `_shared/clientIp.ts`, as `gemini-proxy` does, instead of the raw
  `x-forwarded-for` hop. The limit is **20 / 3600s**.
- **Saves the web audit (review round 2).** With `save_web_audit: true` from an
  **anonymous** caller only, every success path, once the usable-analysis check has
  passed, calls `create_web_audit` with the service role. It stores a minimised
  payload: itemized rows capped at 120 and reduced to
  `{date, merchant ≤60, amount, type, category}`, subscription names ≤60,
  `closing_balance`, `reconciliation`, and a currency taken from the server's
  region map (GB → GBP; an unknown region is not saved). The response then carries
  `web_audit: {code, expires_at} | null`. A failed save never fails the scan.
- The live function (v71) matched origin/main on 2026-09-30 in every file except
  `_shared/auth.ts` (the Solon free-call change, not used by this function).
- Residual: a crafted CSV is parsed deterministically, so an audit can still carry
  merchant text an attacker wrote. The cost is one anonymous session per audit,
  under the 20/IP/hour bucket. The victim must type the code, and both onboarding
  and Money Scan need a review tap before anything is applied.

## 5. Website contracts

Supabase URL `https://inilmwnucqhxdnznlidt.supabase.co`; anon key = the one
already inlined in `marketing-site/join.html`.

1. Anonymous session: `POST /auth/v1/signup` with body `{}` and headers
   `apikey`, `Content-Type: application/json` → `access_token`. Keep it in
   `sessionStorage` so a retry in the same tab reuses the same anonymous user
   (the function allows ONE free statement check per user id).
2. `POST /functions/v1/analyze-bank-statement`, headers
   `Authorization: Bearer <access_token>`, `apikey`; body
   `{ file_pdfs: [b64...], file_texts: [text...], file_images: [{data, mimeType}...], region_code: 'GB', include_itemized: true, save_web_audit: true }`
   (limits: ≤3 PDF/CSV/text files, ≤10 MB each; ≤6 images).
   Errors: 402 `PRO_REQUIRED` = free check already used; 429 = busy;
   `INVALID_PROVIDER_RESPONSE` / empty analysis = unreadable.
3. `score = window.StashMoneyScore.scoreFromResponse(json, { currencyCode: 'GBP', currencySymbol: '£' })`
   (null = nothing scorable → treat as unreadable).
4. `json.web_audit` → `{ code, expires_at }` (handoff card) or `null` (the score is
   shown and the App Store is the only action). On a 402, a network failure, or a
   reload with a stored session, first try `POST /rest/v1/rpc/get_my_web_audit`.
5. `localStorage['stash.webAudit'] = { code, expiresAt, score, band }` — never
   transactions.

Bundled browser helpers (generated, committed, in `marketing-site/js/`):
- `money-score.js` → `window.StashMoneyScore.scoreFromResponse(response, opts)`
  returns the app's own `StatementScore` (same TS as `BankImportScreen`).
- `qr.js` → `window.StashQR.matrix(text)` returns `boolean[][]` (ECC level M).

## 6. App contracts (JS only; ships in an OTA, never a native build)

`lib/webAudit.ts`:
- `WEB_AUDIT_CODE_RE`, `normalizeWebAuditCode(raw)`, `isWebAuditCode(raw)`,
  `formatWebAuditCode(code)` → `XXXXX-XXXXX`.
- `parseWebAuditUrl(url)` → code | null for `stashai://web-audit/<CODE>` and
  `https://(www.)stashai.co.uk/audit/<CODE>` (query/fragment ignored).
- `PENDING_WEB_AUDIT_KEY = 'pending:web_audit_code'` + get/set/clear helpers.
- `claimWebAudit(code)` → `{status:'ok', payload}` | `{status:'not_found'|'rate_limited'|'error'}`.

Flows:
- Deep link while signed out → pending key (like the goal/challenge keys in
  `app/_layout.tsx` handleDeepLink). Signed in → `app/web-audit/[code].tsx`.
- Onboarding (`PlanOnboardingFlow`) with a pending code → anonymous
  `claimWebAudit` → pre-fill exactly what a statement scan would
  (`addFoundPayments` / `draft.statement` / balance from `closing_balance`).
- Typed code: `SavePlanScreen` "Have a code?" checks `isWebAuditCode` FIRST;
  a match becomes the pending web-audit code and never reaches the referral or
  creator paths.
- After onboarding completes (`app/(auth)/onboarding.tsx` handleComplete) or
  when an onboarded user opens the link → bound `claimWebAudit` → open
  Money Scan (`BankImportScreen`) with the audit already loaded (no upload, no
  Gemini call) → the user sees the full score, can add the transactions and
  apply the budget. Clear the pending key only when Money Scan acknowledges it
  processed the audit, on `not_found`, or on a currency mismatch (the audit's
  `currency_code`, missing = GBP, differs from the account's; nothing is
  applied). Anything else keeps the key for the next cold start; an in-session
  latch stops the same code reopening Money Scan in a loop.
- Review round 2: the claiming user id is pinned. If the signed-in account
  changes while a claim is in flight, the result is dropped (`account_changed`,
  key kept). Money Scan only takes a handoff whose claimant is the current user,
  and a user change clears the in-memory handoff. A v1 payload that fails the
  shape check on read is `invalid` and is treated as `not_found`.
- Review round 1 (2026-09-30) also made claimed rows immutable (a new create
  from the same web session detaches the claimed row and inserts a new one)
  and forbids creator codes in the audit-code shape (DB constraint).
