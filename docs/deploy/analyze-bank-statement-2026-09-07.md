# Deploy: analyze-bank-statement (2026-09-07)

Staged, NOT deployed. Repo copy was byte-identical to live v53 before these edits.

## What changed

`supabase/functions/analyze-bank-statement/index.ts`

1. **Closing balance on the response.** New `closingBalanceFor(files)` helper next to
   `reconcileParsedFiles`. It returns a value **only when every file that produced rows
   carried a balance column** (the same honesty rule reconciliation uses), otherwise `null`.
   `date` = latest transaction date across those files (`YYYY-MM-DD`), or `null` when no row
   carried a parseable date.

   **It does NOT sum across files** (this is where it differs from `reconcileParsedFiles`).
   The normal multi-file upload is two months of the *same* account, and summing two closing
   balances would double the user's money and then offer that as today's balance. A closing
   balance is a point in time, not a quantity — so the helper picks the **single file whose
   latest transaction date is the most recent** and uses that file's `closing`. Files with
   identical latest dates (or no parseable dates at all) leave nothing to rank on, so the
   first such file wins: arbitrary, but never inflated.
   All three `jsonResponse({ success: true, analysis … })` sites (deterministic CSV path,
   Gemini-failure deterministic fallback, Gemini success path) now carry two new **top-level**
   fields. No existing field changed.

   ```jsonc
   {
     "success": true,
     "analysis": { /* unchanged */ },
     "reconciliation": { /* unchanged */ },
     "closing_balance": { "amount": 1234.56, "date": "2026-08-31" }, // or null
     "bank_name": null,                                              // always null today
     "message": "…"
   }
   ```

   On the Gemini path the value comes from the same parsed-file data when CSV rows were
   parsed; PDF/screenshot-only runs get `null`.

2. **`bank_name` is honestly null.** `_shared/statementParsing.ts` detects *number format*
   (`detectNumberFormat`) and *date order* (`detectDateOrder`) only — there is **no bank or
   export-format name detection anywhere in the parser**. Nothing was invented; the field is
   emitted as `null` so the client contract is stable if detection is added later.

3. **Anonymous users capped at one free scan.** New `const ANON_FREE_SCANS = 1` beside
   `ONBOARDING_FREE_SCANS = 3`. `user.is_anonymous` is captured into `isAnonymousUser` right
   after `serviceClient.auth.getUser(jwt)` (the `user` object is block-scoped), and the quota
   check uses `const freeScans = isAnonymousUser ? ANON_FREE_SCANS : ONBOARDING_FREE_SCANS`.
   Rationale: anonymous sessions come from the pre-sign-up statement upload in onboarding, and
   a new anonymous user is a new profile — a lifetime cap is only a cap when the identity is
   durable. The compare-and-swap `onboarding_scan_count` increment is unchanged.

4. **Rate limiting.** `_shared/userRateLimit.ts` is already imported and `assertUserRateLimit`
   runs before any Gemini call (`ai:statement:min` 6/60s, `ai:statement:hour` 60/3600s).
   For `isAnonymousUser` sessions there is a **second, per-IP bucket** immediately after the
   per-user check: `ai:statement:anon-ip:hour`, limit 40 / 3600s, keyed on
   `anon-ip:<first hop of x-forwarded-for>` and skipped when that header is empty. Anonymous
   users are free to mint: without an IP bucket the per-user limit is one sign-up away from
   being uncapped.

`lib/plan/statementScan.ts`

- `closingBalance` now reads `data.closing_balance` first, falling back to the existing
  defensive `analysis.closing_balance` / `analysis.current_balance` reads; date falls back to
  `analysis.closing_balance.date` then `analysis.date_range.end`.
- `bankName` reads `data.bank_name` first, then `analysis.bank_name`.
- The client is therefore safe against both the old and new function versions.

## Deploy

```bash
supabase functions deploy analyze-bank-statement --project-ref inilmwnucqhxdnznlidt
```

`supabase/config.toml` already declares the function with `verify_jwt = false` (confirmed,
lines 38–42) — auth is handled internally via `getUser()`. No config change needed.

## Prerequisites (Supabase dashboard, before the anon path can be used)

1. **Authentication → Sign In / Providers → "Allow anonymous sign-ins" = ON.** Without it the
   client's pre-sign-up upload cannot mint a session and every call 401s.
2. **Profiles row for anonymous users.** Already handled: the `handle_new_user` trigger on
   `auth.users` inserts into `profiles` by `id` only, so anonymous users get a row (and hence
   an `onboarding_scan_count` to CAS against). Worth eyeballing once after enabling anonymous
   sign-ins — if no profile row exists, the SELECT returns null and the function fail-closes
   to the Pro gate (402), which is the safe failure but looks like a bug.

## Rollback

```bash
git stash            # or: git checkout <previous-sha> -- supabase/functions/analyze-bank-statement/index.ts
supabase functions deploy analyze-bank-statement --project-ref inilmwnucqhxdnznlidt
```

Previous revision at time of writing: `7491b40f`.
