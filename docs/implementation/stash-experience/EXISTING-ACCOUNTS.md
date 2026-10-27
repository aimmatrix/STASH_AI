# Existing accounts: the same 14-day free Pro clock (DECISIONS D27)

**Status: built on `feat/existing-user-clock`, off by default, nothing applied or sent.** No migration is applied, no
flag or switch is changed, no build or OTA is published, nobody is enrolled and no email is sent. Every step in
"Release order" below needs a separate go from the owner.

## What the owner decided (27 Oct 2026)

Accounts that already exist and are on the free tier get the same 14 days of full Pro as a new account, started
automatically the first time they open a build that has the pilot on. After day 14 they get the **same lock as a new
account**: new records, scans, Atlas/Solon and new plans, bills and goals need Stash Pro; viewing, editing, deleting,
CSV export, billing and account deletion stay free (D3). The owner sends an email to tell them; the app shows one
notice when they open it.

## How it works for a person

| When | What they see |
|---|---|
| Email (owner sends) | "14 days of Stash Pro, free", what happens on day 15, and "update the app first". |
| First Home visit in an updated build | The start notice opens by itself: "14 days of Stash Pro, free", the line "You've been using Stash free. Now every Pro feature is yours too. No card, nothing to pay.", the dated timeline whose last row reads "Pro ends. Nothing is charged. Your records stay. Adding new things needs Pro.", one button, "Let's go". The 14 days start the moment the notice opens. |
| Days 1 to 10 | Full Pro; the green countdown on Home. Unchanged from new accounts. |
| Day 11 | The banner turns amber with the store's real price; a local reminder fires (if notifications are on). Unchanged. |
| Day 13 | The recap and the second reminder. Unchanged. |
| Day 14 | Pro ends. Nothing is charged. New records need Pro; everything they logged stays and can be edited, deleted and exported. |

Two properties are deliberate:

- **Nobody is locked who has not seen the notice.** An account becomes a member only at its first Home visit in a build
  with the pilot on, and the 14 days start in the same moment. An account that never opens such a build is never a
  member, is never enforced (`access_core_enforced` returns false for non-members) and notices nothing.
- **Nothing happens on an old build.** A build without the pilot flag (2.3.4 and earlier, or 2.3.5 until a flag-on
  update) never joins anyone. The email must say "update the app first".

## What changed

### Server: `supabase/migrations/20261028120000_access_existing_accounts.sql`

| Change | Detail |
|---|---|
| New switch | `access_pilot_config.include_existing_accounts boolean not null default false`, with a CHECK that it needs `eligible_after`. Inert until set. |
| `access_eligibility` | The `not_new` test is skipped for accounts older than `eligible_after` only while the switch is on. Every later rule is unchanged and applies to them exactly as to a new account: verified email, not internal, no paid / lifetime / family / referral / points / creator / retention access, no earlier subscription (profile or store evidence), no earlier grant for the same mailbox, UK store, member cap. |
| `prepare_access_offer` | Records `eligibility.existing_account` on the member row at the moment of joining, and **never assigns an existing account a price-experiment arm** (the experiment stays a new-account experiment). |
| `access_state_for` | One new key, `existing_account` (true for an existing member as recorded; for a non-member, true when the account is older than `eligible_after`). |
| `access_existing_accounts_report(p_as_of)` | Service role only. One row per cohort (`existing`, `new`): joined, started, ended, still running, paid after joining (production RevenueCat events only, test members excluded). |

`eligible_after` keeps its meaning: it is the new/existing boundary, not an "enrolment opens" date for existing
accounts. `max_members` still counts every member under the policy version, so size it for both groups.

The function bodies are the live ones (verified identical to the files on 26 Oct 2026) with only the changes above;
the migration is re-runnable (`create or replace`, `add column if not exists`, constraint dropped and re-added).

### App

| File | Change |
|---|---|
| `lib/access/accessPolicy.ts` | `AccessServerState.existingAccount`, parsed from `existing_account`; false when the server does not say (an older server). |
| `app/access/start.tsx` | For an existing account the subtitle and the last timeline row use the wording above. Nothing else on the notice changes. |
| `constants/i18n/accessPilotStrings.ts` | Two new sources, translated into the 7 languages and listed in `ACCESS_PILOT_MONEY_STRINGS` (native review, R3). |
| `lib/access/devFixture.ts`, `app/access/dev.tsx` | A dev-only "Account: new / existing" toggle on `/access/dev` (no new environment variable, so the build env guard is untouched). |

No analytics event or property was added: the server ledger already carries the cohort (`access_pilot_members.eligibility`,
`access_existing_accounts_report`), and the pilot's client events are never the source of a result (accessEvents.ts).

## Who this reaches (read-only prod query, 27 Oct 2026 ~22:30 UTC)

| | Count |
|---|---|
| Real (non-anonymous) accounts | 288 |
| With no Pro, promo, referral, creator or retention access, not internal | 262 |
| ...with a confirmed email | 260 |
| ...who have ever subscribed | 0 |
| ...with at least one transaction | 206 |
| ...who logged a transaction in the last 30 days | 29 |
| ...who opened the app in the last 14 / 30 days | 4 / 11 |
| ...whose email is an Apple "Hide My Email" relay | 63 |

Read this as: the in-app notice reaches the few who open the app now; the email is what brings the rest back. The 63
relay addresses only receive mail from a sender domain registered with Apple's private email relay (Apple Developer
account, Sign in with Apple, email communication), so register the sending domain first or about a quarter of the email
will not arrive. Accounts with a store country outside the UK are excluded by the existing rule (`unsupported_storefront`).
Store country is client-reported at the offer view, so the exact number who qualify is only known once they open the app.

## Release order (each step needs the owner)

1. **Legal (R2, new R15).** The Terms (section 4) say Stash "offers a free tier" and the page has no change-of-terms
   clause. This changes what existing accounts get free. Review the wording in `LEGAL-DRAFTS.md` ("Existing accounts")
   and the notice period; the email below doubles as notice.
2. **Translations (R3).** The two new sources are in `ACCESS_PILOT_MONEY_STRINGS`; the 7 translations are not
   native-reviewed.
3. **Tag internal accounts (R8) before turning this on.** Staff, review and demo accounts are *old* accounts, so they
   are exactly who this switch would enrol. Mark them `profiles.is_internal = true` and check the list of the 262
   (there are also a few mistyped domains such as `gmai.con`).
4. **Database.** Apply `20261028120000_access_existing_accounts.sql` through the authorised path **by name, never
   `supabase db push`**. Before: confirm the name is absent from `supabase_migrations.schema_migrations` and that the
   live bodies of `access_eligibility`, `prepare_access_offer` and `access_state_for` are still the ones in
   `20261023120000` / `20261025120000` (md5 of `pg_get_functiondef`), because the migration replaces them. After:
   `access_pilot_config.include_existing_accounts` is false; `access_state()` carries `existing_account`;
   `access_existing_accounts_report()` returns `[]`.
5. **Client.** The pilot flag is off in the live 2.3.5 binary (per the 27 Oct release notes; re-check). Turning it on needs the owner to set the EAS
   variable `STASH_ACCESS_PILOT=1` (blocked for Claude), then a flag-on OTA built from `main` with this branch merged,
   through `npm run ota:prepare` / `ota:publish` only (docs/deploy/ota-safety.md: `npm run test:release`, served
   manifest ancestry per platform, release-device test). It reaches only 2.3.5 runtimes.
6. **Soft start, no lock.** Set `eligible_after` to the instant of switching on (so every current account is
   "existing" and every later sign-up is "new"), `include_existing_accounts` true, `max_members` to a cap that
   covers both groups, `enrollment_enabled` true, `enforcement_enabled` **false**. Existing accounts that open the
   updated app get the notice and the 14 days; nobody is refused anything. Watch starts and crashes.
7. **Email.** Send it only after step 6 is live, otherwise people open the app and nothing happens.
8. **Enforcement.** After the soak (no 402s to non-members, old builds behave), set `enforcement_enabled` true. Members
   whose 14 days have ended are then locked as new accounts are. The earliest any existing account can be locked is
   14 days after it opened the updated app.
9. **Optional.** Decide the weekly allowance of 5 free manual expenses (R14, D26) before step 8: for people who log
   today it is the difference between "locked out of the habit" and "still logging a little".

Rollback: set `include_existing_accounts` false (no new existing account joins; members keep their grant and lock
rules), or `enforcement_enabled` false (every refusal lifts at once, nothing is deleted). The structural rollback file
`rollback-seven-day-access.sql` also switches the new switch off and drops the report function.

## Known gaps

- **Bill auto-posting stops for locked accounts.** Actions whose ledger row is refused (bill auto-posting, debt
  payments, pot moves) stop in the app before a balance moves (D3). An existing account with recurring bills set up
  will see them stop posting on day 15 unless it subscribes.
- **Two devices.** A member who also opens an older build sees a refused save as an ordinary failed save (RELEASE-HANDOFF §6).
- **An existing account whose promo or referral Pro window is running** is excluded now (`has_access`) and becomes
  eligible, with its own 14 days, at its first Home visit after the window ends, if the switch is still on.
- **Store country** is client-reported (EXPERIMENT §2); a UK account on a non-UK store is excluded.
- **Not verified:** a simulator or device run of the existing-account notice (the wording is covered by tests only),
  store-sandbox purchases, push delivery, a release-device run.

## Verification

- Database: `node scripts/audit/access-pilot-smoke.mjs` against a throwaway PostgreSQL 17.6, 61 checks (the earlier 52
  plus E01 to E09 in `access-pilot-existing-accounts-cases.mjs`, the re-apply check and the rollback check updated for
  the new migration).
- App: `__tests__/accessExistingAccount.test.tsx` (flag parsing, both notice variants, translations, money-string
  listing); the pilot's other suites unchanged and passing.

## Draft copy

### In-app notice (existing account), exact strings

| Place | English source |
|---|---|
| Heading (unchanged) | `{days} days of Stash Pro, free` |
| Subtitle | You've been using Stash free. Now every Pro feature is yours too. No card, nothing to pay. |
| Timeline, today (unchanged) | Every Pro feature is on |
| Timeline, price day (unchanged) | We remind you and show the price |
| Timeline, end | Pro ends. Nothing is charged. Your records stay. Adding new things needs Pro. |
| Button (unchanged) | Let's go |

### Email (the owner sends it; nothing in the app sends it)

Send from `support@stashai.co.uk` so replies reach you. Keep it plain text or a very light layout. Suggested subject
(pick one):

1. 14 days of Stash Pro, free, starting when you next open the app
2. A free 14 days of Stash Pro for you
3. What's changing in Stash, and a free 14 days of Pro

Preheader: No card, nothing to pay. Here's exactly what happens after.

```
Hi {first_name},

You've been using Stash free, so we'd like to give you every Pro feature for 14 days. No card, nothing to pay.

It starts the next time you open Stash. Update the app first, so you get the latest version. Stash will show you the exact day it ends.

For those 14 days you get:
- Ask Stash AI about your money, by chat or call, and get a weekly recap
- Screenshot your bank app to log spending
- Plans, bills and goals, and your records to export any time

What happens on day 15
Nothing is charged. Everything you've logged stays, and you can still look at it, edit it, delete it and export it. Adding new things (new expenses, scans, plans, bills and goals) will need Stash Pro. We'll remind you 3 days before the end and show the price then. You only pay if you choose to.

Why we're doing this
Stash costs money to run, and Pro is how we keep it going. We'd rather tell you now than surprise you later.

If you don't open the app, nothing changes for you. If you have questions, reply to this email.

{signature}
```

Notes for the owner before sending:

- If the weekly allowance is switched on, add after "What happens on day 15": "You can still add up to {n} expenses a week for free." The number must equal the configured value.
- "Why we're doing this" is a draft sentence; replace it with your own.
- `{first_name}`: use "Hi there" where the name is unknown (an Apple relay account may have none).
- Send only after the updated app is live and the switch is on (release order, step 7), and say "update the app first" as above: older builds do nothing.
- This message tells people about a change to what the free tier includes **and** promotes Pro. Marketing email to individuals needs a lawful basis under PECR (consent, or the soft opt-in for customers who bought something similar), and free-tier users are not purchasers. Include sender identity and an unsubscribe link, and ask counsel whether a service notice is sufficient (R15). Not legal advice.
- 63 of the 262 are Apple "Hide My Email" relay addresses; register the sending domain with Apple's private email relay or they will not receive it.
