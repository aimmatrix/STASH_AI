# User behaviour audit — 28 days to 21 Sep 2026

Sources: Supabase prod (auth.users, profiles, transactions, chat_history, ai_calls, lifecycle_messages, push_tokens, exit_surveys, email_suppressions, auth logs), PostHog project 156279 (every event 24 Aug–21 Sep), git history for what shipped when. Per-user lists: `new-signups-28d.csv` (43 accounts) and `older-users-active-28d.csv` (37 accounts).

Not available: RevenueCat (no key in .env, payer facts below come from `recurring_payments` + memory and should be re-checked), Sentry (pipeline only fixed 18 Sep, nothing before), email opens/clicks (Resend only reports bounces to us).

## 1. The numbers

| | count |
|---|---|
| Accounts created 24 Aug–21 Sep | 43 (previous 28 days: 8) |
| … of which your own test/demo/anon-throwaway | 5 (goals.verify, simverify, demo, 2 anonymous from your IP) |
| … real new accounts | 38 |
| Real new accounts that came back on a later day | 15 (39%) |
| … still active in the last 7 days | 3 (9e89ff8d TR, 9b1e542f GB, plus eb45fa14 who returned once on 19 Sep) |
| One session only, never returned | 17 |
| Never finished signing up (unconfirmed email / anonymous / trapped in onboarding) | 8 (3 real) |
| App installs seen by PostHog (excl. US = your simulators) | ~64 → ~30 created an account (≈50%) |
| Older accounts active in the window | 37, of which 4 are yours; 8 real returning users; 25 came for one session (mostly on an email day) |
| Push-reachable new users | 7 of 43 (16%) |

## 2. What the returning users have in common

Every real user with 5+ active days put their own money data into the app in week one and then used the AI on it:

- **ismohamman** (13 days): logs manually, 42 transactions in 28 days.
- **social.chamomile889** (7 days): imported a statement, 18 transactions, 2 bank connections, 25 AI calls.
- **dikkojunaid21** (6 days, pays £6.99): 11 Atlas messages, 3 Solon calls.
- **zangoamir13** (7 days), **abubakaralijoda7** (6), **ahmedsharfi318** (5), **hjfv26rdwm** (5): all live in Atlas chat.

The one-session users are the mirror image. Across the 70 one-day identified users in PostHog: 7 sent an Atlas message, 1 logged a transaction, 0 imported a statement, 0 connected a bank. They saw the dashboard (70), the Pro-welcome (45), the aha CTA (44), the coach walkthrough (39, skipped by 25), the roast prompt (32, dismissed by 17; 10 opened it and 10 of those got "too thin"), and 11 of them were asked for an App Store review on day one. Nothing in that stack gives them a reason to come back tomorrow, because there is no data in the account yet.

So the leak is not "they didn't understand the app". It is "the app had nothing of theirs in it when they left, and nothing pulled them back": push reach 16%, and the email drip brings people back for one look (see §4) but into a product that still has no data.

## 3. Six concrete faults found in the window

1. **The 17–18 Sep launch crash hit exactly the people the win-back email brought back.** The win-back email went to 166 dormant users at 18:21Z on 17 Sep. Six of them opened the app between 08:34Z and 14:30Z on 18 Sep, all on 2.2.6, four had just updated from the App Store. Sessions lasted 1–3 minutes (the embedded bundle), the bad OTA downloaded in the background, the next launch crashed until the 15:25Z rollback. **Four never came back: rimisuleiman4, syruplovingmaryam, daberennankwocha, zabdullahi228 (who signed up at 12:52Z that day).** dikkojunaid21 (paying) was also on 2.2.6 through the window and has not been seen since 18 Sep. Two survived (nafeesah773, y5qj4ryr6k) because they relaunched after the rollback.
2. **Most of the active base cannot receive any of the fixes you shipped this month.** Of 100 identified active users, 30 are on 2.2.6. 22 are on 2.1.9, 9 on 2.1.8, 9 on 2.1.10, 8 on 2.2.1, 3 on 2.2.3 — none of those get OTAs (OTA needs ≥2.2.4). 13 are on **Android builds 9/76/82/88 (versions 2.0.1–2.0.8, June)**: the Android app is not on Play publicly, so these are testers on a build that predates the route-guard fix, the notification fix, the income-save fix, the referral rebuild and everything else. The store-update nudge has only ever fired for your own account (`app_update_nudge_log`: 2 rows, both you).
3. **The 3 Sep burst (20 accounts in two hours, 17 from Nigeria)** is where most of the "signed up, did nothing" list comes from. 6 of them were on the June Android build. Incomes entered: ₦15k–₦300k/month (≈£7–£150). 3 came back on a later day (inuwaaffafatima 5 days, fatima452009 3, affakhadijainuwa 3), none in the last week. The one referral redemption ever (muazzamibrahim305, referred by zangoamir13) is in this burst and used the app once. Whatever channel drove that burst (it looks like a group broadcast) produced users the product and the price point are not built for.
4. **Route-guard trap (fixed 15 Sep @0ca91616, shipped by OTA 19 Sep).** jorrjagne@gmail.com (4 Sep, Gambia) is the one new account caught: two days of sessions that both end on /onboarding, `has_completed_onboarding=false`. They are on 2.2.1, so the OTA fix never reaches them; the "finish your setup" email (21 Sep) sends them back into the same trapped build.
5. **Account deletion did not delete.** pohaal001@gmail.com answered the deletion survey on 4 Sep ("duplicate account"); the account, profile and budgets are still there. (The other 6 deletion-survey persons in the window resolve to accounts that no longer exist and are geolocated to Harrow/Haringey/Hertfordshire on the days you were testing exit flows: almost certainly your own throwaways.)
6. **Email confirmation and unconfirmed addresses.** streetgamers96 requested confirmation at 00:53 on 3 Sep and registered streetgamers97 at 00:54, so the first email did not arrive fast enough (or at all). Two never-confirmed addresses (matrife@gsnfs.com, streetgamers96) have since received promo, tips and finish-signup marketing emails. The 12 Sep signup-500 was during your own testing; no real email signups have been attempted since 6 Sep, so whether SMTP is healthy today is unverified.

Smaller things seen on the way: `profiles.last_active_at` is null for most of the 3 Sep cohort even though PostHog shows two days of use (the win-back cohort by `last_active_at` is therefore wrong: "107 users dormant 60d+" includes people who were active this month). `review_ask` (14 Sep) went to 22 of the 43 new accounts including 15 who had used the app once. The "tips" broadcast (9–10 Sep) and the win-back (17 Sep) each produced 6–8 one-session returns from old accounts, which is the only evidence we have that email works, and it is measured by side effect because opens are not tracked.

## 4. Email cadence a new user actually received

A user who signed up on 3 Sep and used the app once got: welcome (3 Sep), d7 invite (10 Sep), tips (10 Sep), review ask (14 Sep), win-back (17 Sep) = 5 marketing emails in 14 days after one 10-minute session, with no open/click data to say whether any landed. Anyone who signed up 24–30 Aug got 7–8. Recommendation below is to stop the cadence for this group until there is one email worth sending (promo end on 1 Oct).

## 5. Who to email (lists are in the CSVs, column `email_action`)

**Email now, personally, not as a blast (12 people)**
- Crash apology, 18 Sep victims: rimisuleiman4@gmail.com, syruplovingmaryam@gmail.com, daberennankwocha@gmail.com, zabdullahi228@gmail.com. "Thursday morning the app crashed on launch for a few hours after an update; it's fixed; here's what we owe you."
- dikkojunaid21@gmail.com (payer, renews 2 Oct, PMF "very disappointed", silent since the crash window) and jd8b6sttg2@privaterelay.appleid.com (payer since 9 Sep, one session, on 2.2.3): a founder check-in.
- Feedback asks to the people who actually use it: ismohamman@gmail.com, abubakaralijoda7@gmail.com, zangoamir13@gmail.com, ahmedsharfi318@gmail.com, ajikolomohammed3@gmail.com, and the two deep-first-day-then-gone users inuwaaffafatima@gmail.com and n8hfvpz547@privaterelay.appleid.com ("you set everything up and never came back, what happened?").

**Hold (33 people)**: every one-session / came-back-once account from 24 Aug–16 Sep. They received 3–8 emails already, the last one 4 days ago. Next contact = the 1 Oct promo-end email only, and only if the app they would open has something new in it for them (they are mostly on builds that cannot receive OTA).

**Wait (5 people)**: the 18–19 Sep sign-ups (e5550f07, j12tyw, a.rahmakoko, muhammadtaisir42, and jorrjagne who was emailed on 21 Sep). Too fresh to call; the d1/d7 drip is already running for them.

**Never (13)**: your accounts (ammadatu, matrixm, demo@testing, goals.verify, simverify, testerjohn480), the two unconfirmed addresses, streetgamers96 (duplicate), pohaal001 (asked to delete), the 4 anonymous sessions (no address), and everything in `email_suppressions`.

**Verify first**: social.chamomile889@passfwd.com (7 active days, bank connections, statement import; a forwarding-alias domain). If it is yours, remove it from every count above.

## 6. What to do about it (in Algorithm order)

**Delete**
- Stop `review_ask` and `email_d7_invite` for accounts with < 2 active days. Stop all marketing sends to unconfirmed addresses (add `email_confirmed_at is not null` to `_shared/email.ts` eligibility).
- Delete the day-0 prompt stack down to one thing: get their data in (statement screenshot / manual first week). Roast/coach/review/what's-new/feature-tour have no business on day 0 with zero transactions.

**Fix**
- Honour the deletion for pohaal001 and check why `delete-user` did not run after the survey.
- Force-update gate for builds < 2.2.4 on iOS (they cannot get OTAs) and for Android testers; the nudge that exists has never reached anyone but you.
- Cohort the win-back on PostHog last-seen, not `profiles.last_active_at`.
- Add Resend `email.opened`/`email.clicked` to the webhook so the next send is measurable.
- Re-test email signup on prod once (`/signup` with a real address) to confirm the SMTP path.

**Decide**
- Nigeria: either regional pricing and an Android build on Play, or stop pointing that channel at the app. Today it produces 40% of sign-ups and ~0% of retention.
- Day-0 activation bet: statement import first (the two most retained users both imported/logged data in session one).
