# Safe-to-spend plans: final review and owner handoff

1 October 2026. Worktree: `STASH_AI-sts-plans`, branch `feat/sts-day-plans`,
base `release/2.3.1-all` at `e36add18`. The implementation and final review fixes
are committed locally in the six groups below. No push, merge, rebase, database
migration, edge-function deployment, build or OTA was performed.

## Cleanup

- Deleted the ignored `.env.local` that selected the local QA database.
- Git status has no changed `.env*`, `ios/`, or `__tests__/qa-local/` entries.
  The existing tracked `.env.example` is unchanged. Local QA files remain ignored
  and outside the commits.
- Reviewed the feature file inventory and scanned added diff lines and new files
  for private keys, AWS/provider keys, JWTs and credential-bearing URLs: no matches.
- `package.json` and `package-lock.json` are unchanged; no new dependencies.
- Stopped the feature worktree's Metro server on port 8099, the `plans-qa`
  simulator, and the local `sbl` Supabase stack (exit 0; its data are backed up in
  Docker volumes). Left Colima running because it also hosts an unrelated GitHub
  MCP container. Ignored iOS/build outputs and local QA files were preserved.

## Adversarial review

Two passes: the first validated findings with failing regressions, and the second
re-reviewed the fixes and the handoff's listed delta. Stopped when no further
validated findings remained in that scope.

Reviewed the toast's sibling touch targets, both sheets' pinned headers/footers,
Atlas action-row wrapping, balanced tracker dots, the planned-day breakdown's
omission of an unspent projection, creation-day replay, currency precision in
amount prefills, and the migration's comeback-range CHECK. Source and component
tests cover default, loading, empty/unsupported, error, retry, expanded picker,
large-text hierarchy, and stale confirmation states. Native geometry, VoiceOver,
and keyboard reachability were not independently re-tested on a device in this
pass; the earlier simulator evidence comes from the handoff. No additional action
hierarchy conflict was validated in the reviewed source/test states.

Validated and fixed:

1. A home-currency change while the manual sheet was open could save the same
   numeric amount in a different currency without a second confirmation. Save now
   redraws the fresh currency and requires another tap.
2. Atlas could display the older chat currency while saving in the loaded home
   currency, and a currency change could pass the amount-only comparison. Its plan
   figures now use the loaded currency; confirmation compares that currency and
   all visible figures.
3. Re-planning could overwrite a same-date plan created or edited between reads,
   including a label-only edit with unchanged amounts. The sheet displays a newly
   discovered plan before offering Save changes. Both surfaces carry the confirmed
   row identity/version (or an explicitly empty date) into the store. The store
   refuses a mismatched or removed row, and an update filters on the exact
   database `updated_at` to protect its own read-to-write gap.

Added 10 regression tests. Seven initial reproductions failed before the fixes
(exit 1); the final targeted run passed 4 suites / 262 tests (exit 0). Updated
existing assertions for the additional write guard and deliberate display of a
concurrent winner's plan.

## Gates

| Gate | Exit | Result |
| --- | --- | --- |
| `npx tsc --noEmit -p .` | 0 | No diagnostics |
| `npx jest --silent` (first run) | 1 | One unchanged `SplitNotifyRow` test failed under full concurrency |
| Isolated `SplitNotifyRow`, `--runInBand` | 0 | 1 suite / 7 tests |
| Full `npx jest --silent --maxWorkers=4` | 0 | 716 suites / 18,127 tests passed; 17 snapshots passed; 1 suite / 28 tests skipped |
| `node scripts/ai-eval/run.mjs --dry-run` | 0 | 97 items, 3 configured runs; drift guards passed; no model calls |
| ESLint on all 83 changed source/test files | 0 | 0 errors, 125 warnings |
| `git diff --check` | 0 | No whitespace errors |
| Dependency-file diff | 0 | Empty |

The full Jest run discovers 717 suites and 18,155 tests, including the skipped
suite/tests. The final pass adds 10 passing tests to the handoff's 18,117.
The AI-eval loader was checked: it imports this worktree's actual modified server
files; its `e36add18` label is the pre-commit HEAD attribution, not an old-code
snapshot. The default Jest failure passed in isolation and on the bounded full
rerun without changing that unrelated component or test. This suggests load
sensitivity; the cause was not proven. The passing full rerun also emitted a
worker teardown warning. Those test-harness issues were not fixed in this feature.

Each timezone used `TZ=<zone> npx jest __tests__/stress --silent`:

| Timezone | Exit | Passed |
| --- | --- | --- |
| `Europe/London` | 0 | 9 suites / 70 tests |
| `America/New_York` | 0 | 9 suites / 70 tests |
| `America/Los_Angeles` | 0 | 9 suites / 70 tests |
| `Asia/Kolkata` | 0 | 9 suites / 70 tests |
| `Australia/Sydney` | 0 | 9 suites / 70 tests |
| `Pacific/Auckland` | 0 | 9 suites / 70 tests |
| `Pacific/Kiritimati` | 0 | 9 suites / 70 tests |
| `Pacific/Pago_Pago` | 0 | 9 suites / 70 tests |

## Local commit groups

1. `feat(sts): add planned-day engine and spend-plan persistence`
2. `feat(atlas): propose daily spending plans with client capability guards`
3. `feat(atlas): render and confirm spending-plan proposals`
4. `feat(ui): add bigger-day sheets and comeback tracking`
5. `feat(i18n): translate spending-plan and comeback surfaces`
6. `test(sts): add timezone stress coverage and release handoff`

The final chat report records the actual commit IDs. All 89 feature/report files
are included; local environment, QA rig, native build output, and dependency
files are excluded.

## Remaining risks and unverified work

- No real-database migration/RLS/concurrency smoke was executed in this pass.
  Migration tests review the SQL structure; the handoff's earlier PGlite/local
  database results were not independently repeated. No production project was
  queried or changed.
- No new native/release-device visual or accessibility verification, release build,
  live Atlas/model evaluation, or production smoke was performed. The AI-eval is
  a dry-run only.
- Translation key/placeholder checks pass and wording was spot-checked. A native
  language review of all seven translations remains outstanding, especially Arabic
  plural grammar and the existing app-wide RTL layout. The optional legacy
  `shortDate` formatting cleanup on delete/affordability cards was left unchanged.
- The spec's accepted replay limits remain: editing/cancelling a big day can
  re-score completed comeback days, and changing device time zone can change the
  local creation day used in replay. The existing app-wide three-decimal comma
  input limitation was not changed.
- The handoff flags likely merge conflicts in `lib/analytics.ts` and
  `lib/analyticsFeatures.json` with the uncommitted monitoring worktree edits.
  That other worktree was not modified or independently audited.

## Release steps for the owner only

1. Apply `20261001120000_spend_plans.sql` first. This is a hard dependency:
   saving a plan requires the table/RPC. The by-hand flow needs the migration.
2. Layer this branch's `_shared` delta onto the LIVE `gemini-proxy` function
   source, deploy that composed source, then smoke Atlas. The live proxy matches
   no commit: do not deploy main or this branch wholesale. Atlas plan cards remain
   inert until the proxy ships.
3. Only after 2.3.1 is live in the App Store, prepare an OTA for runtime 2.3.1
   from a branch containing `release/2.3.1-all`. Read
   `docs/deploy/ota-safety.md`, ensure `app.json` version equals the live store
   version, run `npm run test:release`, use `npm run ota:prepare`, test the candidate
   on a compatible release device, and use `npm run ota:publish`. Never bypass a
   failed gate or use bare `eas update`.

All release actions remain for the owner; this handoff grants no production
publishing authorization.
