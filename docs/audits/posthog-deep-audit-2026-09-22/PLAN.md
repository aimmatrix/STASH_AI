# The plan: UK students who log their spending every day (22 Sep 2026, v3)

Evidence is in `REPORT.md` in this folder. This file is the to-do list, checked against the code as it is today.

**Who it's for:** UK university students, reached through UK creators (the JSMCC free month starts 1 Oct) and campus sharing.
- Most users so far are Nigerian because they came from your own Snapchat and Instagram, which you used as a test audience. They keep using the app, but we don't build for them, and they're kept out of the targets.

**The promise on screen:** *"Your loan just landed. Make it last."* In the app that becomes one number: **"£X a day until your next loan."**

**The one number we're moving:** % of new **UK** sign-ups who log spending on 2+ days in their first week.
- **Today:** 1 of 100 UK accounts. Only 2 of 100 logged anything on their first day.
- **Target by 3 Nov:** 20%.
- Among all users, the few who log on 2+ days are still here in month two at 56%, against 11% for everyone else. Nothing else in the app comes close.

**The deadline:** the new first session has to be live **before the creators post**. Anyone who arrives earlier lands in today's first week, where about 1 in 50 logs anything.

---

## Decisions (you, 22 Sep)

1. **Scanning:** the onboarding screenshot scan is free, plus **one more free scan** after sign-up. From the next scan on it's Pro.
   - So a free user's daily habit is *typing* (quick add), and the screenshot shortcut becomes the Pro upsell: "Tired of typing? Screenshot it."
   - *(If you meant only the onboarding scan is free, it's a one-number change.)*
2. **Launch:** creators and campus sharing start around **1 Oct**, so everything ships by **30 Sep**.
3. **Open Banking:** hide it everywhere until it's actually ready: connect-bank buttons, the TrueLayer / Enable Banking / Plaid screens, onboarding copy and Atlas's answers. It goes behind a flag so it can come back. **Screenshots only.**
   - Bank accounts people typed in by hand (11 real users) are not Open Banking and stay.
4. **Android:** after the first-week number is proven (Phase 5).

*Default:* the reminder goes out at 8:30pm, and each user can change it.

---

## Phase 0: make it measurable (this week, 1–2 days)

| # | Change | Done when |
|---|---|---|
| 0.1 | Mark internal accounts with an `is_internal` person property (no email to PostHog) and switch every PostHog filter to it | Your own usage disappears from the dashboards |
| 0.2 | Count expense logging from the database, excluding the `'Initial Setup'` starting-balance row. PostHog sees 7 of the 43 people who log | A daily chart: new users with ≥1 expense on day 0, and on 2+ days in week 1 |
| 0.3 | Save each user's notification state (none / quiet / full / denied) on the profile. Today a denial isn't recorded anywhere a server job can read | We know who a push can reach, and who needs email instead |
| 0.4 | Track notification taps (one handler in `app/_layout.tsx` ~775–827) and email opens and clicks (Resend webhook) | We can tell whether a reminder or email led to a log |
| 0.5 | Fix onboarding tracking: `onboarding_step_viewed` only fires when someone goes back, and the flow is still tagged `v5_deferred_auth` | We can see which screen people quit on |
| 0.6 | **Record where each sign-up came from and which market they're in:** creator code (JSMCC and future codes), a link per university or society (`?src=uni-name`), or organic; plus UK vs elsewhere | Every chart splits by source, and the targets read UK sign-ups only |

---

## Phase 1: the new first session for UK students (before creators post)

**Today (since 7 Sep):** welcome → money → date → payments → (budget) → reveal → save (sign-up happens here).
- Nothing asks what the person spent, and onboarding never asks for notification permission.

**New:**
1. **Welcome.**
2. **Money:** how you get money. Student loan first (this term's amount), plus part-time job and family.
3. **Date:** when your next loan payment lands. This is already in the flow and powers the daily number.
4. **New step: screenshot today's or yesterday's spending.** "Screenshot your banking app: Monzo, Starling, Revolut, Santander or any bank." Up to 6 screenshots. Two ways out:
   - "Type it instead" (category buttons plus an amount).
   - "Nothing yet."
5. **Reveal:** *"You spent £X today · You've got £Y a day until 6 Jan."*
6. **Save:** sign up with Apple, Google or email. The reviewed expenses are written here with the rest of the plan.
7. **"We'll remind you at 8:30pm to log today."** On by default (Phase 2). This is where we ask for full notification permission.

**Payments and budget become optional** ("add later").

**How to build it:**
- **Reuse the scanner** (`lib/scanTransactions.ts` → gemini-proxy `scan_transactions`). It already reads banking-app screenshots, has a review step, unticks likely duplicates, and writes `source='statement_scan'`.
- **Scanning before sign-up:** there's no session until the save screen. Scan with an anonymous token, **keep the reviewed rows in the onboarding draft**, and insert them in `savePlan` after sign-up. Writing under the anonymous user would orphan them, because that session is signed out at sign-up.
- **Free-scan allowance (server):** `scan_transactions` is Pro-only in gemini-proxy. Allow one scan for the anonymous onboarding session and one lifetime free scan after sign-up (tracked in `free_action_usage`), then return the usual 402 so the paywall opens. The app reads the same allowance, so the scan button doesn't lie.
- **Hide Open Banking (decision 3):** turn off every connect-bank entry point (connected accounts, onboarding, profile), the provider routes (`/truelayer-callback`, `/enablebanking-*`, `/plaid-*`) and Atlas's bank-linking knowledge in gemini-proxy, behind a flag in `lib/featureGates.ts`.
- **Before creators post, test the scanner** on real screenshots from the apps UK students use: Monzo, Starling, Revolut, Santander, HSBC, NatWest, Lloyds, Barclays and Nationwide.
- **Remove from the first days:** coach walkthrough, feature tour, first-wins card, "aha" button, Pro welcome, Roast prompt and what's new. Review ask and PMF survey only after 5+ active days.

**Watch-outs:**
- **Privacy.** Say on the screen what's kept (amount, merchant, date) and that the image isn't stored.
- **Speed.** A scan can take up to 55 seconds, so show progress.
- **Cash spenders** have "Type it instead".

**Done when:** ≥50% of new UK sign-ups save at least one expense on day one, and ≥80% finish onboarding (45% in September).

---

## Phase 2: reminders on by default (same release)

**Today:**
- The reminder is off unless the user finds `/logging-reminder` (2 real people ever have). It's stored only on the phone.
- Tapping it opens the Pro-only scanner.
- An older one-off 8:30pm reminder also exists (`lib/notificationService.ts` ~481).

**New:**
- **Get quiet permission at sign-up with no pop-up:** `requestPermissionsAsync({ ios: { allowProvisional: true } })`. Then schedule the 8:30pm reminder straight away. Quiet notifications land in Notification Center; full permission is asked in step 7.
  - *Engineering note:* expo-notifications reports quiet permission as `granted: false` with `ios.status === PROVISIONAL`. `lib/loggingReminder.ts` checks `.granted` in both the save and restore paths, so treat PROVISIONAL as allowed or the full pop-up appears anyway.
- **One reminder, not two.** Fold the old one-off into this.
- **The reminder:** "What did you spend today? 10 seconds." Tapping opens **quick add** for free users who've used their free scan, and the scanner for Pro users or anyone with a free scan left. It must never land on a paywall.
  - The quick-add sheet shows a small "Screenshot it with Pro" link, which is the upsell.
- **Later version:** skip it on days they've already logged.
- **If notifications are off:**
  - Show a home banner, "Reminders are off", with a button to Settings.
  - **No daily emails**, only the capped emails in Phase 3.

**Done when:** ≥70% of new sign-ups have a reminder scheduled (today 22% of all users can get any notification).

---

## Phase 3: "you haven't logged anything yet", your idea

**It already exists but has never worked:**
- The `d2_no_aha` push and `email_d14_winback` only go to users who aren't "activated". "Activated" counts *any* transaction, and onboarding writes a starting-balance row, so both have effectively never been sent.
- `email_d1_setup` already says "screenshot your bank app". But it goes to everyone, and its button opens the website.

**Fix it:**
1. **Redefine "activated"** in `get_lifecycle_cohort` as "has a real expense (not the Initial Setup row) or has messaged Atlas". Pull the live definition first. It's a production migration, and you fire it.
2. **About 24 hours, nothing logged:** push. "Takes 10 seconds: log yesterday's spending." Tapping opens the scanner if their free scan is unused, otherwise quick add.
3. **About 72 hours, still nothing:** email. "We noticed you haven't logged anything yet." One button into the app: the scanner if their free scan is unused, otherwise quick add. App Store if the app isn't installed. Users with no expense get this *instead of* the trial-pitch email that goes out around the same time.
4. **Stop both the moment they log.**

**Safety fixes:**
- Route lifecycle emails through the shared email gate (unsubscribes).
- Add a confirmed-email check (nothing checks it today).
- Cap everyone at **one marketing email per 7 days** across all sends.
- Keep one of the two welcome emails.

**Existing accounts (one send):**
- **Who:** the ~209 older accounts with no expense, a confirmed email and no unsubscribe. The automatic messages only cover accounts under 18 days old. Send through `adhoc-email`.
- **When:** Tue 7 Oct (after the promo ends and after the new flow is live).
- **The button:** goes to the App Store, because only 21 of them are on the current version.
- **You fire it** after a dry-run list.

**Done when:** each message is measured (opened, clicked, and % who log within 48 hours).

---

## Phase 4: the daily loop for students (weeks 3–6)

- **Home:** one number (*£X a day until your next loan*) and one button (+ Log spending). Spending goes into the tab bar in place of Friends.
- **Atlas:** lead with "Can I afford…?" (for example, "Can I afford a £40 night out this week?"), the #1 thing people ask it. Let it create a budget, edit or delete a transaction, and set a balance: the three things users asked for and it refused.
- **Sunday recap push:** spent this week vs last, and the daily number.
- **Old app versions:** the update wall added on 21 Sep only works in versions that contain it. People on 2.2.3 or older can only be moved by email. Raise the minimum when 2.2.7 ships.
- **Cut list:** hide in one release, delete in the next.
  - **Remove:** giveaway, summer, challenges, family (settle its live money first), complaints, credit health, net worth, money plan, debts and debt help, auto-save, money personality, check-ins, get-money, UK tax (students rarely pay it) and shopping lists. Pots get merged into goals.
  - **Keep, because it's the UK student core:** the runway / daily number, and savings goals.
  - **Freeze and revisit with real UK data:** split bill (flatmates might use it), Solon voice, and student verification (only matters if student pricing happens).

## Phase 5: automate and grow (once the number passes 15%)
- Open Banking sync for UK banks: bring it back only when it works end to end for real users (decision 3).
- Android on Play (decision 4).
- Campus sharing at scale, per-university links, and more creators, doubling down on whichever sources bring students who log.
- A student price test after the JSMCC months end (1 Nov onwards). Logging and the daily number stay free.

## Not doing until the number passes 15%
- New features.
- More work on Solon or split bill.
- Paid acquisition beyond the creators already lined up.
- Open Banking and Android (decisions 3 and 4).

## How it ships
- **App changes:** OTA through `npm run ota:prepare` / `npm run ota:publish` with the release gate, tested on a release device. You fire it.
- **Server changes** (free scanning, lifecycle messages, the cohort migration): staged. You deploy or fire them.
- **Emails and pushes:** a dry-run list first. You fire them.

## Dates
| When | What |
|---|---|
| 23–26 Sep | Phase 0; build Phases 1–3 and hide Open Banking on a separate branch; scanner test on UK bank apps |
| 28 & 30 Sep | Promo-expiry pushes already planned. Don't stack anything on them |
| By 30 Sep | Free scanning deployed, then the OTA with the new first session and reminders (you fire it), **before creators post** |
| 1 Oct | JSMCC free month starts |
| 7 Oct | One-time "nothing logged yet" email to older accounts (you fire it) |
| 13 Oct | First read of the number for UK sign-ups, by source |
| 3 Nov | Review: at 15%+, move to Phase 5; if not, talk to the students who did log before building anything else |
