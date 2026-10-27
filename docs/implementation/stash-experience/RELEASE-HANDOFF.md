# Release handoff — free-access pilot (14 days; see DECISIONS D15–D17)

**Nothing in this document has been done in production.** No migration applied, no function deployed, no flag,
offering or price changed, no OTA or store build, no user enrolled, no message sent. Every step below needs separate
authorization from the owner. Conditional and rollback operations are written in prose on purpose.

## 1. Completion state

| | State |
|---|---|
| Implemented | Server pilot (3 migrations, plus the optional weekly-allowance migration of D26, OFF by default), edge gate, client screens S01/S07/S08, Home banner + first finding, reminders, widget state, CSV export, offline/scan admissions, price-arm resolver, analytics events, reporting function, translations (7 languages), draft terms/privacy/FAQ |
| Tested | Isolated PostgreSQL 17.6 (52 checks, 21 of them for the allowance), jest (access suites + full suite), simulator in `__DEV__` fixture mode (screenshots). See VERIFICATION.md |
| Committed | On `main` (PR #164, 26 Oct); release follow-ups on `release/2.3.5-journey` (R7 events, R12 prune, via-store label) |
| Deployed | **26 Oct 2026 ~19:45-19:52 UTC.** Database steps 1 done: the six migrations applied by name (seven_day_access_pilot, seven_day_access_enforcement, seven_day_access_reporting, weekly_plans_vnext_fields, access_expired_allowance, schedule_access_pilot_prune); all 34 function bodies verified identical to the files; a legacy account's authenticated insert/update/delete verified in a rolled-back probe. Step 2 done: atlas-checkin v23, splitbill-create v59, whisper-stt v54, tts-stream v57, analyze-bank-statement v81, gemini-proxy v197, each = the live source (v22/58/53/56/80/196) plus only the gate. App 2.3.5 (iOS 152 / Android 25) built with `accessPilot` OFF (setting the EAS variable `STASH_ACCESS_PILOT=1` needs the owner) |
| Live | Server objects live and inert: enrollment, enforcement, experiment and allowance all OFF, 0 members. Nobody enrolled |
| Not verified anywhere | store-sandbox purchases (both arms), release-device run, push/notification delivery, delivered Solon responses, edge functions under Deno, old-binary compatibility, onboarding (S02–S04) integration |

## 2. Production facts recorded for this handoff (read-only, 23 Oct 2026 10:24 UTC)

| Component | Live now | Candidate |
|---|---|---|
| Postgres | 17.6; latest migration `20261020151858`; no `access_*` objects; prerequisites present (`canonical_email()`, `store_subscription_evidence`, `revenuecat_webhook_events`, `ai_calls`, `profiles.is_internal`) | +3 additive migrations |
| `gemini-proxy` | v196 — **deployed from a separate folder, not from main** (project memory, 15 Oct) | port the access hook onto the live source |
| `analyze-bank-statement` | v80 | branch file |
| `splitbill-create` | v58 | branch file |
| `atlas-checkin` | v22 | branch file |
| `whisper-stt` / `tts-stream` | v53 / v56 (use `_shared/auth.ts` `requireSolonVoiceAccess`) | redeploy to pick up the gate |
| App, iOS | App Store 2.3.4 live (memory, 22 Oct); 2.3.4 OTA chain head `045e784f` | this branch has `app.json` 2.3.5 |
| App, Android | 2.3.1 OTA chain head `b6054c7f` (memory) | — |

Re-check every row immediately before acting; these are dated observations.

## 3. Prerequisites before any production step (owner decisions / external)

| # | Prerequisite | Who | Blocks |
|---|---|---|---|
| R1 | Decided 23 Oct 2026: 14 days of free Pro started automatically on the first Home visit, then subscribe to add new things; price shown only in the last 3 days; legacy unaffected (D15/D16). Confirm after legal review | Owner | everything |
| R2 | Legal review of the draft terms and privacy wording in `LEGAL-DRAFTS.md` (held back: the marketing-site pages on this branch are unchanged from `main`), then insert it as described there with a new "Last updated" date | Owner / counsel | enrollment |
| R3 | Native-speaker review of the 29 money-promise strings (`ACCESS_PILOT_MONEY_STRINGS`) before non-English UI users can enrol | Reviewer per language | enrollment of non-English UI users |
| R4 | Verify in App Store Connect / Play Console: `stash_ai_pro_monthly` renews at **£6.99** in the UK and its intro is **£3.99 for 1 month, pay-as-you-go**; record Android base-plan/offer ids | Owner (classifier blocks Claude from store writes; read is fine) | arm A, P06 |
| R5 | Create the arm B product (monthly, £6.99 UK, **no introductory offer**, same subscription group / RevenueCat entitlement `stash_ai_pro`) on both stores, attach to RevenueCat | Owner | experiment only |
| R6 | Store-sandbox purchases: arm A eligible + ineligible, arm B, cancel, pending (Ask to Buy), restore, early purchase during the free week (ACCEPTANCE B02–B07) | Owner + tester | experiment; B-rows |
| R7 | Wire the four remaining `meaningful_return` actions (`scan_saved`, `bill_reviewed`, `plan_updated`, `action_approved`) before enrollment so the frozen definition has its full input (EXPERIMENT §6) | Engineering | metric validity |
| R8 | Mark staff, review and demo accounts `profiles.is_internal = true` | Operator | enrollment (keeps them out) |
| R9 | Decide `eligible_after` (the policy start instant) and an initial `max_members` cap | Owner | enrollment |
| R10 | Done 25 Oct: integrated with onboarding vNext; the start is automatic on the first Home visit (D15) and the journey was run end to end on a local stack (`docs/verification/stash-journey-2026-10-25/E2E.md`) | — | — |
| R11 | Release-device test of the candidate binary/OTA (ota-safety.md) | Owner + tester | any client release |
| R12 | Prepared 26 Oct: `20261026120000_schedule_access_pilot_prune.sql` schedules `prune_access_pilot_evidence()` daily (`50 3 * * *`, job `prune-access-pilot-evidence`) so the 400-day email-hash retention stated in the privacy draft is met. Done once that migration is applied (section 4 step 1) and the job shows in `cron.job` | Operator (apply) | enrollment |
| R13 | Resolved by D15: there is no "Not now"; the start is automatic, and a failed start is retried | — | — |
| R14 | Decide whether to switch the free weekly allowance of manual expenses on (D26), and its size (default 5, 1–20). The allowance paragraph in `LEGAL-DRAFTS.md` must be reviewed and on the Terms page, and a client build that reads `access_state().expired_allowance` must be live, before `expired_allowance_enabled` is set | Owner / counsel | switching the allowance on (it ships off) |
| R15 | Existing accounts (D27, `EXISTING-ACCOUNTS.md`): legal review of the "Existing accounts" paragraph in `LEGAL-DRAFTS.md` (the Terms say the app "offers a free tier"), the notice period, and whether the owner's email is a service notice or marketing under PECR | Owner / counsel | switching `include_existing_accounts` on |
| R16 | Existing accounts: mark staff, review and demo accounts `is_internal` first (they are old accounts, so they are exactly who the switch enrols), and register the sending domain with Apple's private email relay before the email (63 of 262 are relay addresses) | Operator | switching `include_existing_accounts` on; the email |

## 4. Release order (dependency-aware)

Each step is independently reversible and leaves everyone on today's behaviour until enrollment is switched on.

1. **Database (inert).** Apply, in order, through the project's authorised migration path — never `supabase db push`
   (memory: 221 local migrations have no remote row):
   `20261023120000_seven_day_access_pilot.sql` → `20261023120100_seven_day_access_enforcement.sql` →
   `20261023120200_seven_day_access_reporting.sql` → `20261025120000_access_expired_allowance.sql` (the weekly
   allowance of D26: two config columns, a ledger table, helper functions, two guards on `transactions`
   (`trg_access_allowance_row_guard`, `trg_access_allowance_undo`), and replacements of
   `enforce_core_access_transactions`, `access_state_for` and `access_pilot_report`; inert while
   `expired_allowance_enabled` is false) → `20261026120000_schedule_access_pilot_prune.sql` (R12: daily pg_cron
   job `prune-access-pilot-evidence` at 03:50 UTC; needs only `20261023120000`). (Onboarding vNext's optional
   `20261023130000_weekly_plans_vnext_fields.sql` is independent of these.)
   To shorten the free period later: one config update setting `grant_hours` (whole days, 3–30) AND a new
   `policy_version` together; grants already running keep their end.
   Before: confirm none of the five names exists in `supabase_migrations.schema_migrations`.
   After: `access_pilot_config` has one row with enrollment, enforcement, experiment and the allowance off; `access_pilot_members`
   and `access_grants` are empty; a legacy account's insert into `transactions` still succeeds; `access_state()` for
   any account answers `enrollment_closed` and carries `expired_allowance` with `enabled: false`. The migrations add triggers to `profiles`, `transactions` and ~20 core
   tables; with no members they return immediately (DB checks 1, 16, 29).
2. **Edge functions.** Deploy from a fresh copy that starts from the **live** source of each function, with the
   branch's changes ported on top (`_shared/accessGate.ts` new; `_shared/auth.ts`; and the call sites in
   `gemini-proxy`, `analyze-bank-statement`, `splitbill-create`, `atlas-checkin`; then redeploy `whisper-stt` and
   `tts-stream`). For `gemini-proxy`, diff live v196 against `origin/main` first (memory: deploy folders go stale in
   hours). The gate fails open (an RPC error or a missing migration never refuses anyone) and is a no-op for
   non-members, so this step changes nothing for current users. Verify: a legacy account's scan and Atlas call
   behave as before; function logs show no `[accessGate]` warnings.
3. **Client.** The branch is on `main` (app version **2.3.5**), so it ships **with the 2.3.5 binary** (or as a later
   OTA to the 2.3.5 runtime once that binary is live). It **cannot** be published as an OTA to 2.3.4 / 2.3.1: main
   contains 2.3.5 native widget work and the OTA chains require descent from their served heads (§2). Build with
   `STASH_ACCESS_PILOT=1` only when you want the bundle able to show pilot surfaces; with enrollment off on the
   server it is still inert for everyone (§6). Follow `docs/deploy/ota-safety.md` (`npm run test:release`,
   `ota:prepare`/`ota:publish`, release-device test) for any OTA.
4. **Store / RevenueCat.** R4–R6. Record product ids in `access_pilot_config.arm_products`
   (`{"A":{"ios":"…","android":"<product>:<base plan>"},"B":{…}}`) and set `offer_config_version` to a dated label.
5. **Soft pilot, no lock.** Set `eligible_after` (R9), a small `max_members`, and turn `enrollment_enabled` on with
   `enforcement_enabled` **off**. New eligible UK accounts see the offer and can start the week; nobody is refused
   anything. Watch: starts, 402s (should be none), crash rate, support. There is no allowlist: the first eligible
   accounts are real new UK users, so keep the cap small.
6. **Enforcement.** After the soak shows no 402s to non-members and old clients behave (A22), turn
   `enforcement_enabled` on. From then, members without a valid entitlement are refused new core records.
7. **Price experiment.** Only after R5/R6 and only when traffic supports a decision (EXPERIMENT §9): turn
   `experiment_enabled` on (the CHECK refuses it without both arm products).
8. **Weekly allowance (optional, D26).** Only after R14 and after enforcement has soaked: set
   `expired_allowance_enabled` true (and `expired_allowance_per_week` if not 5). Members whose 14 days have ended can
   then add that many manual expenses a week (London Monday 00:00 reset; an expense undone or rolled back within 10
   minutes of saving gives its slot back, a later delete does not); scans, AI and new plans stay Pro. An app
   build without the allowance code shows such a member the ordinary lock and never tries to save (so the server
   allowing it changes nothing for that build); a build with it promises the allowance only while the server says `enabled`. Watch: 402s with hint
   `allowance_used` (expected), 402s with the ordinary hint for manual expenses (should only be members with no
   allowance), `allowance_expenses` in the readout.

## 5. Configuration manifest

### Server (`public.access_pilot_config`, one row, service role only)

| Field | Ships as | Set at step | Meaning |
|---|---|---|---|
| `enrollment_enabled` | false | 5 | New members may join at the offer view |
| `starts_enabled` | true | — | Members may start their week (off = pause starts and release not-started members) |
| `enforcement_enabled` | false | 6 | Refuse new core records to members without access |
| `experiment_enabled` | false | 7 | Assign price arms (requires `arm_products` A and B + `offer_config_version`) |
| `eligible_after` | null | 5 | Accounts created at/after this instant are "new under this policy" (required for enrollment) |
| `eligible_currencies` / `eligible_storefronts` | `{GBP}` / `{GBR}` | — | UK cohort |
| `max_members` | null | 5 | Cohort cap |
| `offline_admission_limit` / `admission_completion_hours` | 30 / 72 | — | Offline lease bound (D4) |
| `scan_admission_hours` / `scan_admission_max_rows` / `scan_admission_window_cap` | 24 / 200 / 3 | — | Scan admission bound (D4) |
| `arm_products`, `offer_config_version` | `{}`, `unconfigured` | 4 | Store products per arm |
| `expired_allowance_enabled` | false | 8 | Free weekly allowance of manual expenses after the free grant has ended (D26). Off = the strict lock. Only matters while `enforcement_enabled` is on |
| `expired_allowance_per_week` | 5 | 8 | Manual expenses per London calendar week (CHECK 1–20); read live, so a change applies at once to the current week |
| `include_existing_accounts` | false | 5b | Accounts created before `eligible_after` join by the same rules as new ones (D27). Needs `eligible_after`. Existing accounts are never put in the price experiment. See `EXISTING-ACCOUNTS.md` for the release order |

Operator statements (described, not scripted): to open enrollment, update the single config row setting
`eligible_after` to the chosen instant, `max_members` to the cap and `enrollment_enabled` to true, with `updated_by`
naming the operator. To pause, set `enrollment_enabled` false (and `enforcement_enabled` false if the problem is
enforcement). To switch the weekly allowance on, set `expired_allowance_enabled` to true (and
`expired_allowance_per_week` if it should not be 5); to take it away again, set `expired_allowance_enabled` to false,
which restores the strict lock at once and keeps the ledger. Each change is audited by the row's `updated_at`/`updated_by`.

### Client

| Setting | Where | Default | Effect |
|---|---|---|---|
| `STASH_ACCESS_PILOT=1` | build / OTA environment → `app.config.js` `extra.featureFlags.accessPilot` | off | Bundle may show pilot surfaces to server-confirmed members. Bundle-time: it must be present in the environment used by `ota:prepare` (memory: config that is not in the export environment ships dead). |
| `EXPO_PUBLIC_ACCESS_PILOT_FIXTURE`, `…_FIXTURE_TERMS` | local `.env` only | unset | `__DEV__` synthetic states for review; ignored in release bundles |

### Store / RevenueCat (to verify or create — R4, R5)

| Item | Value | Status |
|---|---|---|
| Entitlement | `stash_ai_pro` | exists |
| Arm A iOS | `stash_ai_pro_monthly`, intro £3.99 × 1 month pay-as-you-go, then £6.99 | intro per memory 4 Oct; £6.99 unverified |
| Arm A Android | monthly base plan + intro offer phase | ids unrecorded |
| Arm B iOS / Android | new monthly product, £6.99, **no intro**, same group / entitlement | **does not exist** |
| Offering | the current offering must contain both arms' packages so the client can find them by product id | to configure |

## 6. Compatibility

| Client bundle | Server: migrations not applied | Migrations applied, enrollment off | Enrollment on, enforcement off | Enforcement on |
|---|---|---|---|---|
| Flag off (any current/old build) | today | today | today (members are only created by flag-on bundles' offer view) | a member who later opens a flag-off build sees a refused save as an ordinary failed save (the sheet keeps the draft; an offline row is parked, not deleted) and the legacy paywall; no pilot screens |
| Flag on | access RPC missing → `not_deployed` → legacy rules | everyone `not_in_pilot` → legacy | eligible new UK accounts see the offer | full pilot |

Enforcement is server-side and applies only to members; legacy accounts can never be enforced (DB check 16).

Allowance compatibility (D26): a client build that does not know `expired_allowance` reads the state without it and
shows the ordinary lock, so it can neither promise nor use the allowance; a build that knows it treats a server
without the key (migration not applied, or an older function) as "no allowance". The refusal is the same `402`
`access_required` with only the hint changed, so older builds treat a used-up week like any other refused save.

## 7. Rollback

- **Wrong prices or terms shown:** turn `experiment_enabled` off (members keep their arm for reporting; new members
  get the default monthly package with its true terms). If the store product itself is wrong, remove it from the
  offering; the client shows "price couldn't load" instead of another price.
- **Entitlement or access errors (anyone refused who should not be):** turn `enforcement_enabled` off — writes unlock
  immediately; grants, members and data are untouched (DB check 25).
- **Allowance unwanted or misbehaving:** set `expired_allowance_enabled` false — the strict lock returns at once (same
  message and hint as before D26); members, grants and the ledger are untouched, and the week's count resumes if it is
  switched back on. The structural rollback (part 1) also drops the two allowance guards on `transactions`; part 2
  also removes the ledger and the two columns.
- **Too many members / cost:** turn `enrollment_enabled` off (existing members keep their week and terms) or lower
  `max_members`.
- **Notification problems:** reminders are local, three per grant (end − 3 days, end − 24 h, end), keyed by grant id; a client update that stops
  scheduling them is the fix; nothing server-side sends them.
- **Full removal:** `docs/implementation/stash-experience/rollback-seven-day-access.sql`. Part 1 lifts every refusal
  and turns the switches off; part 2 removes the pilot objects and **refuses to run while any grant is still running**
  (DB check 30). It never touches paid or other entitlements. Run part 2 only after the last week has ended and the
  readout has been exported.
- **Client:** a bundle without the flag is the compatible fallback; no data migration is needed either way.

## 8. Known limitations and follow-ups

- Onboarding S02–S04 integration (R10) is not done here; first-value currently comes from the first finding on Home.
- The server cash-flow mirror (`cashflow-summary`) lacks the charge-day matching that fixed the client double
  deduction (D8); Home and server may disagree on the bill due day until it is ported (pre-existing divergence).
- Storefront is client-reported (EXPERIMENT §2).
- Deleted members' pre-deletion revenue is lost from the readout join (EXPERIMENT §11).
- The Solon handoff seed from the first finding is English (it is a prompt to Solon, which answers in the user's
  language).
- No allowlist for an internal-only production pilot; use a staging project or a small `max_members`.
- The terms and privacy drafts are not on the pages (`LEGAL-DRAFTS.md`); merging this branch changes neither page.
- Weekly allowance (D26):
  - a row that took a free slot cannot be updated into income, a scan or import, a zero or positive amount or a new id
    (`trg_access_allowance_row_guard`), so an edit flow that lets the member flip an expense's direction gets a `402`
    with the ordinary hint for such a row while the allowance is on;
  - Undo within 10 minutes deletes the ledger row with the expense (`trg_access_allowance_undo`; the window is fixed
    in the trigger, not a config value), so a member can save and undo freely but never keep more than
    `expired_allowance_per_week` a week;
  - the database counts any direct insert of a negative-amount expense with `source = 'manual'` (including the app's own
    `log_manual_transaction` RPC, which runs with the member's JWT), so the app, not the server, keeps debt payments,
    pot ledger rows, plan-day logs and Atlas action cards off the allowance;
  - slots are counted in the week the server receives a row (a Sunday offline expense flushed on Monday takes a Monday
    slot); the ledger keeps one row per kept allowed expense (a later delete leaves it; an Undo removes it) for the
    life of the account (at most `expired_allowance_per_week` a week) and is deleted with it;
  - PostgREST returns the hint to supabase-js as `error.hint`, which the migration's smoke suite checks at the database
    (`err.hint`), not through PostgREST.

## 9. Running the candidate locally

- **Full journey against a local backend (25 Oct):** `~/.stash-qa/sbl-1025/up.sh` starts colima + a local Supabase
  with the production schema dump and every branch migration (pilot config already open in the LOCAL DB). The
  worktree `.env` holds the local URL/anon key, `STASH_ACCESS_PILOT=1` and `EXPO_PUBLIC_ACCESS_PILOT_DEV_STOREFRONT=GBR:GBP`
  (a simulator has no store currency). Start the "Integration Metro (stash-wt-integration)" launch entry (port 8114)
  and use the isolated `STASH-vnext` simulators. Move a grant in time with `admin_adjust_access_grant` on the local
  DB. Delete `.env` before any OTA or build.

- Worktree: `/Users/ammad/Downloads/Projects/stash-wt-experience`. `npm ci` (lockfile unchanged from base).
- Synthetic states without a server: in `.env` set `STASH_ACCESS_PILOT=1`,
  `EXPO_PUBLIC_ACCESS_PILOT_FIXTURE=eligible|not_started|active|ending_soon|expired|subscribed` and
  `EXPO_PUBLIC_ACCESS_PILOT_FIXTURE_TERMS=intro|regular|unavailable`; start Metro (`npx expo start --dev-client`) and
  open `stashai:///access/dev` for the switcher and the banner gallery. No server call or purchase is made.
- Database suite (52 checks, 21 of them for the allowance): start a disposable PostgreSQL 17 on port 55433 and run
  `DATABASE_URL=postgres://postgres@127.0.0.1:55433/postgres PG_MODULE=<path to pg>/lib/index.js node scripts/audit/access-pilot-smoke.mjs`
  (it creates and drops its own database; never point it at a shared server). Use a vanilla or `supabase/postgres`
  17.6.1.063 server: the `17.6.1.106` image (the local Supabase stack's) segfaults on ANY call to a function the role may
  not execute (checked 25 Oct with `set role authenticated; select public.f()`), which the suite's permission-denied
  checks trigger; a database restart is the only damage, but do not aim the suite at a stack other work is using.
- Tests: `npx jest __tests__/access*` and the full `npx jest`.
