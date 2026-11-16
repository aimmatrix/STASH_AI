# Security phase S5: server hardening and emergency tools

## Built
- **S5.1 Changing the keys.** `npm run rekey -- <db> [--backup <path>]`, server stopped (takes the store lock). Old keys from
  `STORE_KEY` / `BANK_TOKEN_KEY` / `ANALYTICS_KEY`, new from the `*_NEXT` values. A backup first (refuses without one); every record
  checked with the old keys; one transaction re-seals every row, every vault value inside it, the keyed hashes, meta, the price book's
  contributor hashes and (when asked) the analytics user keys; every row read back with the new keys before COMMIT; then the sealed side
  files are swapped in, the file is VACUUMed and reopened through the store. Counts only. A failure or kill leaves the old file readable.
- **S5.2 The emergency stop.** `npm run lockdown -- <db>` prints what it would do (read-only, no provider call). With `--yes`: every
  bank revoked at its provider (`LOCKDOWN_REVOKE_TIMEOUT_MS` 15 s each, `LOCKDOWN_CONCURRENCY` 4), every credential and sealed payee
  offer cleared whatever the provider says, each bank marked `needs_relink`; every link, add-a-bank, re-link, pay, billing, split and
  verify token ended. Counts and the runbook's next steps (`LOCKDOWN_NEXT_STEPS`). No message; `--notify` only queues the re-link text.
- **S5.3 Headers on every page** (always on, `src/server/pageHeaders.ts`): `Cache-Control: no-store`, `X-Robots-Tag: noindex,
  nofollow`, `nosniff`, a per-page CSP with `frame-ancestors 'none'` and `base-uri 'none'`, HSTS on https, `no-referrer` on token
  pages (split pages keep `same-origin` for their Origin check). A page nobody listed gets the strictest set (no script).
- **S5.4 Watching (`SECURITY_WATCH_ENABLED=1`).** Counters in memory: failed Face ID checks (`PASSKEY_ALERT_PER_HOUR` 20), dead-link
  hits per address (`DEAD_TOKEN_ALERT_PER_ADDRESS` 30, equal to the page limiters), webhook signature failures
  (`WEBHOOK_SIG_ALERT_PER_HOUR` 20), a quiet number failing to verify (`DORMANT_FAIL_ALERT` 5). One fixed-words line an hour per kind;
  `/api/health` gains plain counts under `security`. Memory bounded (`MAX_WATCHED_KEYS`).
- **S5.5 Dependency check.** `npm audit --omit=dev`: 3 moderate findings via `@fastify/static` 10.1.6 (glob GHSA-3g3m-2fjr-6pw4,
  minimatch GHSA-g3hv-75wg-m249); 10.1.11 clears them. Nothing changed (no bumps in this run).

## Tests
`test/rekey.spec.ts` (10), `test/lockdownCli.spec.ts` (6), `test/pageHeaders.spec.ts` (11), `test/securityCounters.spec.ts` (12).

## Commits
- 30ae7cc0 wip: S5 rekey, lockdown, page headers, security counters (with S4.2/S4.3/S4.5) (before review)
- b73fd3dc wip: S5.3 link-page headers and dormant failure counter (with S4.4) (before review)

## Verify-first findings
- The user-id and phone hashes and the price book's contributor hashes depend on `STORE_KEY`: remade by the rekey. Analytics user
  keys use `ANALYTICS_KEY`, or are derived from `STORE_KEY` when it is unset (then a store rekey changes them too); remade for everyone
  still in the store. Once-only event keys cannot be remade: an action counted once may be counted once more (said in the output).
- Nothing in `src/` was an emergency stop before (`test/lockdown.spec.ts` is Phase 3's route test, a different thing).
- The link page loads no Plaid Link script (`hosted_link` redirect): no Plaid origin in any CSP. The waitlist page loads Google Fonts
  and Fontshare only.
- `/api/health` stays free of anything about a person: plain counts that do not grow with the number of people.

## Accepted limits
- The store loads everyone into memory: a break-in to the running server can read live data. The stop and rekey limit the damage.
- Counters reset on restart.

## Owner questions
194 (B1 key service), 209 (`@fastify/static`), 210 (`WAITLIST_NOINDEX`), 217 (alert thresholds).
