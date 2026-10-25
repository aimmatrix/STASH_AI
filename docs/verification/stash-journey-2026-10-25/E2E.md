# End-to-end run — 14-day free Pro + onboarding vNext (25 Oct 2026)

Branch `feat/stash-experience-onboarding`, worktree `/Users/ammad/Downloads/Projects/stash-wt-integration`.
Everything ran locally. Nothing touched production: no production account, no production write, no store purchase.

## Setup

| Piece | What ran |
|---|---|
| Backend | Local Supabase in colima, project dir `~/.stash-qa/sbl-1025`: the 1 Oct production public-schema dump + every later repo migration + the four branch migrations (pilot, enforcement, reporting, vNext fields). Pilot config set in the LOCAL DB only: enrolment, starts and enforcement on, `eligible_after` = seed time − 1 day, 336 h. Email sign-ups auto-confirm. |
| App | Dev client 2.3.5 (build 150) on isolated simulators `STASH-vnext 17` (402×874) and `STASH-vnext SE` (375×667), Metro on port 8114 from the worktree's `.env` (local URL and anon key, `STASH_ACCESS_PILOT=1`, `EXPO_PUBLIC_ACCESS_PILOT_DEV_STOREFRONT=GBR:GBP`). No RevenueCat, PostHog, Sentry or Gemini keys, so there are no store prices on the real path; the price UI was checked with the `__DEV__` switcher at `stashai:///access/dev` (fixture terms "intro"). |
| Accounts | Two localhost-only test accounts created through the app's own email sign-up (`qa+e2e1@stash.test`, `qa+e2e2@stash.test`); credentials are in `~/.stash-qa/sbl-1025/` (chmod 600), not in the repo. |
| Time travel | `admin_adjust_access_grant` on the local DB moved the e2e1 grant into ending-soon (2 days left) and then expired. |

How to restart it: `~/.stash-qa/sbl-1025/up.sh`, then the "Integration Metro (stash-wt-integration)" launch entry
(port 8114), then open `exp+stash-ai://expo-development-client/?url=http%3A%2F%2Flocalhost%3A8114` on one of the two
simulators. **Delete the worktree's `.env` before any `ota:prepare`, `ota:publish` or EAS build** (it points at
127.0.0.1).

## What was verified (screenshots in `screenshots/`)

| Step | Result | Evidence |
|---|---|---|
| Fresh install opens vNext (D18) | Welcome with the example card, "No bank connection needed.", "New accounts: 14 days of Pro free, no card." (server says the pilot is open for GB) | se-01 |
| Money | Autofocus on arrival, whole row focuses, green underline, "A rough number is fine." | i17-02, se-02 |
| Date | Today ringed, selected day circle, "Fri 6 Nov · in 12 days" | i17-03, se-03 |
| Bills | One list, right-aligned amounts, due-date sheet, "Nothing due" checkbox, "See my plan" always live | i17-04/05, se-04 |
| Your plan | £1,200 − £650 rent = £550 over 12 days = **£45.83 a day** (correct); £850 / 5 days = £170 | se-05 |
| Save | Summary, "Keep your plan.", "New accounts get 14 days of Stash Pro, free. No card needed.", Apple / Google / email all visible on SE | i17-07, se-06, se-07 |
| Email sign-up (local) | Account created, plan saved, lands on Home | — |
| Automatic start | The notice opens by itself; the local server grants **exactly 14 days** (started_at → ends_at in `access_grants`); dated timeline; no price; no "Not now" | i17-08/09, se-08/09 |
| Notification permission | Asked at "Let's go"; Allow (17) and Don't Allow (SE) both land on Home; copy adapts ("Tap Let's go to get a reminder on Thu 5 Nov.") | i17-10, se-09 |
| Active Home | "Free Pro until Sun 8 Nov · 14 days left", no promo banner, first-use card, floating Add expense hidden while the card shows | se-10 (i17-11 shows the overlap before the fix) |
| First expense | £25 logged → £165 a day (correct); card shows **"£170.00 → £165.00 a day"** | se-11 |
| Ending soon (real data) | Amber banner, exact end time, "You've logged 1 expense.", honest no-store fallback "Nothing is charged unless you choose to subscribe." | i17-13 |
| Ending soon (fixture prices) | "£3.99 first month / Then £6.99 a month / Cancel any time…", outlined Keep Pro | i17-18 |
| Membership screen | Both prices at equal weight, renewal and billing line above the button, Terms of Use and Privacy Policy links | i17-15, i17-19 |
| Recap | Opens 72 h before the end, lists what the person did | i17-14 |
| Expired (real data, enforcement on) | Banner "Your free Pro has ended. No payment was taken. Your records are still here."; expiry screen with Always free / Needs Stash Pro lists and one Subscribe button | i17-16, i17-17 |

## Final pass after the last review (iPhone SE, third local account)

| Check | Result | Evidence |
|---|---|---|
| Save screen on SE | Summary on one line ("£111.70 a day until 6 Nov"), perk, Apple / Google / email and the full consent line above the fold | se-12 |
| Money field on SE | £1,340.50 shows in full (the size steps down to fit) | (fixer checked on SE; tests) |
| Notice copy | "Ask Stash AI about your money, by chat or call, and get a weekly recap"; "Tap Let's go to get a reminder on Thu 5 Nov and a daily check-in at 20:30." | se-13 |
| Day-1 Home on SE | The first-use card sits directly under the number, its button visible on arrival; no floating button over it | se-14 |
| First expense | "1 expense saved." (one success row), "£111.70 → £110.67 a day" (correct), the one-tap source question, "Daily check-in at 20:30 · Change", "Add an expense" | se-15 |
| Source answer | Tapping "A friend" records it once and the row disappears | se-16 |

Full jest after the last commit: 1,091 suites pass; only `storeBilledI18n` fails (it also fails on untouched main). tsc clean.

## Free weekly allowance after expiry (D26), local backend, iPhone 17

Migration `20261025120000_access_expired_allowance.sql` applied to the LOCAL stack only; switch on locally
(`expired_allowance_enabled = true`, 5 a week). Test account qa+e2e1 (grant ended).

| Check | Result | Evidence |
|---|---|---|
| Home, expired | "No payment was taken. You can still add 5 expenses a week for free." | allow-01 |
| Quick Expense | "5 of 5 free expenses left this week"; Scan transactions / Scan receipt / Speak it locked | allow-02 |
| First free expense | Saved; server ledger 1; toast "£6.50 logged · 4 free expenses left this week"; wallet and daily number updated | allow-03 |
| Undo within 10 minutes | Row deleted and the slot given back (server remaining stayed 4) | DB check |
| Last free expense | "£4.75 logged · that was this week's last free expense"; server remaining 0 | allow-04 |
| Used up | Quick Expense says "You've used this week's free expenses. More on Monday."; saving opens the membership screen with "You've used this week's 5 free expenses. They come back on Monday."; nothing reaches the server | allow-05, allow-06 |
| Switch off | The same screens return to the strict lists live (no allowance promised) | allow-07 |

DB smoke suite on a disposable Postgres: 52/52 (31 pilot + 21 allowance), including concurrency, London week
boundaries across both clock changes, the 10-minute undo refund, the edit guard and the negative-amount rule.

## Found on the device and fixed in this branch

1. The floating Add expense covered the first-use card's buttons (fixed: hidden while the card shows).
2. The day-1 before/after number never showed after the first launch (fixed: the snapshot waits for the plan to load).
3. The plan reveal repeated the bills total under the legend (removed).
4. The 14-day line vanished in email sign-up (now a compact line).
5. "Use Apple or Google instead" did not look tappable (link style).
6. Money field only focused on the digits and not on arrival (whole row + autofocus).
7. Two calendar styles in one flow, no today marker, Welcome example floating in empty space, missing comma on the notice.

## Not verified (needs a real build, store or person)

- Real store prices and purchases (sandbox), RevenueCat offerings, Apple/Google sign-in, push delivery.
- Android (BackHandler is unit-tested only).
- Arabic and the largest text size on the final layout; Reduce Motion.
- The production Supabase "Confirm email" setting (gap audit P-G08) — local auto-confirms.
- Native-speaker review of every new non-English string.
