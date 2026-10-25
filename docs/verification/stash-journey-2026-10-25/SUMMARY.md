# Summary: 14-day free Pro, new onboarding and weekly allowance (25 Oct 2026)

**Status:** built, reviewed and verified end to end on iOS simulators against a local copy of the backend.
Committed locally on branch `feat/stash-experience-onboarding` (worktree
`/Users/ammad/Downloads/Projects/stash-wt-integration`), latest commit `aade169b`.
**Not pushed, not deployed, no production migration applied, nobody enrolled.**

---

## 1. What a new UK user now gets

1. **Welcome.** An example card ("£33.28 a day, until your next payday"), "No bank connection needed" and, when
   the server says the pilot is open, "New accounts: 14 days of Pro free, no card."
2. **Three quick questions.** Balance (focused on arrival, "A rough number is fine"), payday (today is marked) and
   bills (one list, a "Nothing due" checkbox). The plan maths was checked on device in every case tried.
3. **Your plan.** One big number with small pence, the date, one bar. No repeated figures.
4. **Sign-up after the number.** Apple, Google or email. "New accounts get 14 days of Stash Pro, free. No card
   needed." All sign-in options and the terms line fit on an iPhone SE.
5. **Free Pro starts by itself** on the first Home visit. The server grants exactly 14 days. One notice shows a dated
   timeline (today / reminder and price 3 days before the end / end: nothing charged, records stay), no price and no
   "Not now". "Let's go" asks for notification permission and sets a daily 8:30 pm check-in, said before the tap.
6. **Day 1 on Home.** "Free Pro until Sun 8 Nov · 14 days left". The "Keep your number true" card sits under the
   number. Logging spend shows the number move ("£111.70 → £110.67 a day"), then one tap "How did you hear about
   Stash?".
7. **Last 3 days.** Amber banner with the end date and time, the person's own activity, and both prices at equal
   weight ("£3.99 first month, then £6.99 a month"). The recap opens at the same time. Membership screen has the
   renewal line and Terms / Privacy links.
8. **After 14 days.** "No payment was taken. Your records are still here." Lists of what stays free and what needs
   Pro. Viewing, editing, deleting, exporting and billing stay free.

## 2. Weekly allowance after the free Pro ends (owner request)

- With the server switch on, an expired member can still add **5 manual expenses a week** (Monday to Monday, UK
  time; number set on the server, 1–20). Income, scans, receipts, voice, imports, split bills, new plans/bills/goals
  and AI stay Pro.
- Quick Expense shows "3 of 5 free expenses left this week"; the toast counts down; when used up the app explains
  when they come back and keeps the draft. Undo within 10 minutes gives the slot back.
- Loopholes closed on the server: two simultaneous saves can't take the last slot, deleting later doesn't refund,
  a free expense can't be edited into income or a positive amount, offline saves count against the week.
- **Switch:** `access_pilot_config.expired_allowance_enabled`, **off by default** (off = the strict behaviour).

## 3. How it was built

| Step | What happened |
|---|---|
| Research (Sonnet + REA) | UK onboarding teardown (Emma, Cleo, Snoop, Plum, Chip, Monzo + US benchmarks), no-card trial mechanics and pricing rules, visual design benchmark with a per-screen beautify spec |
| Audit (Sonnet) | Two read-only gap audits of the branch (40 findings, e.g. the "14 days free" line could never show on a fresh install; the free 14 days could silently fail to start) |
| Spec (Opus) | One build spec with owner decisions kept and new decisions recorded |
| Build (Sonnet) | Shared design foundation → pilot and onboarding in parallel → Home integration → weekly allowance (database + app) |
| Review (Opus + me) | Independent correctness and design reviews after every build round; each finding sent back with a decided fix |
| Simulator (me) | Full journey run twice on iPhone 17 and iPhone SE against a local Supabase stack; device findings sent back (button overlap, missing day-1 number, overflowing amounts, small-screen layout) |
| Rounds | 9 build/fix rounds in total until the reviewers found no blockers |

## 4. Where Stash stands against competitors (independent judge, before the last two rounds)

| Step | Stash | Best competitor |
|---|---|---|
| First screen | 7 | YNAB 7 |
| Inputs to first number | 8 | Cleo 6 |
| Plan reveal | 6 | Emma 8 |
| Sign-up | 7.5 | Monarch 6.5 |
| Trial start | 8 | Duolingo 8 |
| Day-1 Home | 5.5 (since improved) | Emma 8 |
| First logged spend | 7 | Emma / Snoop 8 |
| Mid-trial return | 4.5 (daily check-in added since) | Duolingo 9 |
| Price reveal | 7 | Duolingo 8 |
| Expiry and win-back | 4 (weekly allowance added since) | Emma 7 |

**Verdict:** the first half (first screen to trial start) now beats UK rivals: no bank link, no card, a number before
the account. The second half was weaker; the last two rounds added the daily check-in and the weekly allowance to
close the biggest gaps. Installs, not this journey, remain the main constraint at ~12 a week.

## 5. Decisions recorded (DECISIONS.md)

| | Decision |
|---|---|
| D18 | New onboarding is the default (`STASH_ONBOARDING_VNEXT=0` rolls back at build time) |
| D19 | Welcome shows a labelled example number (changes the approved canvas, **owner to confirm**) |
| D20 | Start notice asks for notification permission, dated timeline, quiet-hours reminders |
| D21 | The pre-sign-up promise uses the phone's region (the store isn't available before sign-up) |
| D22 | The recap opens with the price, 72 h before the end |
| D23 | A typed code hides the 14-day line |
| D24 | Home in the first days: one way to add spending, card under the number |
| D25 | Default 8:30 pm daily check-in; one "how did you hear" question |
| D26 | Free weekly allowance after expiry, behind a server switch (off) |

Kept as the owner decided: 14 days, automatic start, no price until the last 3 days.

## 6. Verification

- **Type check:** clean.
- **App tests:** 1,105 suites pass. The one failure, `storeBilledI18n`, also fails on untouched main.
- **Database:** 52/52 smoke checks on a disposable Postgres (31 pilot + 21 allowance), including concurrency and the
  25 Oct / 28 Mar clock changes.
- **Simulator:** fresh install → onboarding → email sign-up → automatic 14-day grant → notice and permission → first
  expense → ending soon → recap → membership → expired lock → weekly allowance (5, undo, used up, switch off).
  Evidence: `E2E.md` and 39 screenshots in `screenshots/`.
- No dependency changes.

## 7. Not verified or not done

- Real store prices and purchases (sandbox), RevenueCat offerings, Apple/Google sign-in, push delivery, Android.
- Arabic and the largest text size on the final layout; Reduce Motion.
- Native-speaker review of all new non-English copy (first-pass translations).
- Whether production Supabase has "Confirm email" switched on.
- Owner options not built: one-time extension for engaged lapsers, yearly plan at the price moment, service emails
  for the end reminders, a money-outcome line at the price moment, an in-context lock sheet.

## 8. Before any release

1. Owner review of `RELEASE-HANDOFF.md` §3: legal wording (`LEGAL-DRAFTS.md`), translations, store intro offer
   check and a sandbox purchase, internal-account flags, start date and member cap.
2. Apply the pilot migrations and `20261025120000_access_expired_allowance.sql` through the normal migration process
   (**never `supabase db push`**); switches stay off until each step is decided.
3. Ship with the 2.3.5 binary (fresh installs run the binary's own onboarding), following `docs/deploy/ota-safety.md`.
4. **Delete the worktree's `.env` before any OTA or build** — it points at the local backend (127.0.0.1).

## 9. Local setup left running

- Local backend: `~/.stash-qa/sbl-1025` (start `up.sh`, stop `down.sh`); pilot and allowance switched on there only.
- Metro: "Integration Metro (stash-wt-integration)", port 8114.
- Simulators: `STASH-vnext 17` and `STASH-vnext SE` (no production account on either).
- Local-only test accounts `qa+e2e1/2/3@stash.test` (credentials in `~/.stash-qa/sbl-1025/`, not in the repo).

## 10. Where things are

| File | What |
|---|---|
| `docs/verification/stash-journey-2026-10-25/E2E.md` | End-to-end run record |
| `docs/verification/stash-journey-2026-10-25/FINAL-REVIEW.md` | Competitive scorecard and remaining gaps |
| `docs/implementation/stash-experience/DECISIONS.md` | D15–D26 |
| `docs/implementation/stash-experience/BUILD-SPEC-2026-10-25.md` | Build spec |
| `docs/implementation/stash-experience/ALLOWANCE-SPEC-2026-10-25.md` | Weekly allowance spec |
| `docs/implementation/stash-experience/RELEASE-HANDOFF.md` | Release prerequisites and order |
| `docs/strategy/2026-10-25-*.md` | The three research reports |

## 11. Commits (on top of 2a4595f1)

| Commit | What |
|---|---|
| `511fa599` | Research, gap audit and build spec |
| `e5ecc9c8` | Wave 1: foundation, pilot, onboarding, Home |
| `54d5767b` | Review and simulator fixes |
| `762b76a4` | iPhone SE polish and end-to-end record |
| `5a2b305c` | Final-review regressions, daily check-in, source question |
| `aade169b` | Free weekly allowance after expiry |
