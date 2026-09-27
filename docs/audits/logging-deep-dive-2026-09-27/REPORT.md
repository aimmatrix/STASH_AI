# Why people don't log spending, and what to change (27 Sep 2026)

This builds on `docs/audits/posthog-deep-audit-2026-09-22/`. That audit showed *that* 80% never log. This one asks *why*. Read-only: nothing in prod was changed.

**Sources:** Supabase `transactions` + `profiles` (266 real accounts, `is_internal` excluded), joined to PostHog project 156279 day-by-day activity (per person, 1 Apr – 27 Sep). No user ids or emails are in this file.

---

## 1. The real number is worse than we thought

The 22 Sep audit counted every `type='expense'` row as logging (43–46 people). Most of those rows aren't someone typing in a purchase:

| What the "expense" row really is | Rows | People |
|---|---|---|
| Typed in by hand (Quick Expense etc.) | 144 | **12** |
| Balance fixed on the main account card ("Manual Balance Adjustment") | 70 | **27** |
| Saved to a goal or pot | 54 | 24 |
| Subscriptions auto-billed by the app | 41 | 7 |
| Bank statement import or screenshot scan | 119 | 3 (one import of 119 rows made one person look like a 32-day logger) |

- **12 of 266 real accounts (4.5%) have ever typed a purchase in.** 7 of them did it on one day only. Only 3 did it on 5+ days, and all 3 are Nigerian.
- **UK:** 4 of 105 GBP accounts ever typed a purchase; 2 did it on 2+ days.
- **The one metric** (logged on 2+ days in week 1): 3 people ever, all markets.

**Fix the metric before 13 Oct.** "Logged spending" must exclude `Adjustment`, `Goal`, `Manual Stash`, `Savings`, auto-billed rows and bulk imports, or the first read of the UK number will be inflated by goal deposits and balance fixes.

## 2. The biggest finding: people fix their balance instead of logging

- **27 people fixed their balance** by typing a new total on the main account card. That's more than twice the 12 who ever typed a purchase. The field's own placeholder suggests "Forgot to log spend" (`components/EditWalletModal.tsx:200`).
- People who fixed their balance but never logged a purchase came back **as well as or better than** people who logged: 78% returned in days 1–7 and 83% were active after day 8, against 42% and 42% for everyone else who finished onboarding. (Correlation: engaged people do both. But it shows the balance is the number they care about.)
- **The promise doesn't need itemised logging.** "£X a day until your next loan" = balance ÷ days to the loan date. One number a day keeps it true. Five purchases a day is a much bigger ask.

## 3. Most never-loggers didn't leave. They came back and still didn't log

Of the 197 never-loggers we can see in PostHog:
- **56% came back on a later day**, and **35% (69 people) were active on 3+ days.**
- Those 69 people opened Home on **325 of 331** active days. They opened `/spending` on 30. They reached any add-spending screen on **3**.
- 52% opened chat and 52% opened goals. **59% saw a paywall** (72% of those who finished onboarding).

So for about a third of sign-ups, the problem isn't getting them back. It's that **Home never turns a visit into a log.** They look and leave.

## 4. The first days are buried in prompts

PostHog, all persons, first 72 hours after `onboarding_completed`:
- **Aug+ sign-ups: 6.8 prompts or overlays per person, against 5.7 Home views.** More interruptions than views of Home. (Pre-August: 3.8.)
- Reach across all sign-ups: paywall 201 people, "aha" button 144, feature nudge 127, coach walkthrough 121, first-wins card 120, first-run hero 90, feature tour 85, Pro welcome 70, roast prompt 58, review prompt 51, what's new 35 … against **`transaction_logged`: 11.**
- The first-wins "log an expense" row was completed by 6 people; "add an account" by 120.

## 5. Once people log, most still stop

- 25 of 46 people with any expense row did so on one day only. 52% of them opened the app again later and didn't log.
- 41 of 46 haven't logged in 14+ days. 19 of those still opened the app after their last log (1–7 more days), and then went quiet.

## 6. The 2.3.0 fixes haven't reached anyone yet

- Only **3 real accounts** are on 2.3.0 (live 25 Sep); 30 are on 2.2.6, and 233 have no recorded version (old builds; 8 of them active in 14 days).
- `notification_state` is set for 3 accounts, and `logging_reminder_minutes` for 0. The onboarding scan has been used by 1 real account.
- So the new first session, default-on reminders and free scan are **untested on real users**. 1 Oct creator traffic is the first real test. The lifecycle "nothing logged" messages aren't live (migrations held).

## 7. Measurement gaps that hide the answer

- The Quick Expense sheet has no "opened" event, so we can't tell "never tried" from "opened and gave up". `/quick-expense` reached 6 people as a screen; `transaction_logged` fired for 11 people.
- `transactions.source` is `'manual'` for typed rows, balance fixes, goal deposits and auto-billed subscriptions alike, so the database can't say *how* something was logged.
- `profiles.last_active_at` is unreliable: for many people it's earlier than their last transaction.
- 195 of 201 `paywall_viewed` events carry no `source`, so we can't say which paywall people hit.

- The server-side "real expense" rule (`is_real_expense`, migration `20260923100450`) isn't live yet. When it is, it still counts the 41 auto-billed subscription rows and the `Savings` category as "logged", so someone whose Netflix auto-bills would never get the "nothing logged" nudge.

---

## 8. What the code does to a would-be logger (origin/main, the live 2.3.0 OTA)

Checked against `origin/main`, not the local checkout (local `main` is ~98 commits behind and missing the uk-activation work). The live database defaults `transactions.type` to `'expense'`, so typed saves are counted correctly.

**It punishes the log:**
- Every log is checked for "impulse" spending, and a push titled **"Heads up"** follows if a rule trips: a spend over 30% of today's allowance, a 3rd food spend in 24 hours, or *"Late-night impulse window — these decisions don't always age well"* (`lib/afterExpenseLogged.ts:64` → `lib/solonTrigger.ts:50,130`, `lib/notificationService.ts:505`). No Pro or first-days limit. The student who does what we asked gets told off for it.
- The Home form asks "**Over your tracked balance … Log it anyway?**" when a spend is bigger than the tracked wallet (`components/TransactionBottomSheet.tsx:307-313`). The wallet only goes down as people log, so the most diligent loggers see this most often.
- A log can only make "£X a day" go down. Nothing on the plan card says "logged today", and the streak chip is in `BalanceHeader`, which plan students never see (`app/(tabs)/index.tsx:2984`).

**Home uses the slower of two forms:**
- Both "Add expense" buttons on Home open `TransactionBottomSheet`: 4 taps plus about 8 keystrokes. It waits on `auth.getUser()` and then 4–5 network calls in turn, with no timeout and no offline fallback, and Return doesn't save.
- The fast form, `QuickExpenseModal`, takes 2 taps via a recent-merchant chip. It closes straight away, saves offline and lets Return save. It only opens from reminders, shake (off by default), Siri or the widget.
- There's no date field, so yesterday's spending can't be caught up by hand.

**Reminders land in the wrong place:**
- The 20:30 reminder is on by default under quiet (provisional) permission, so it arrives silently in Notification Centre.
- It repeats every day, even on days already logged (`lib/loggingReminder.ts:95`). The cancel after a log only clears the old one-off reminder.
- A tap opens the **scanner** for anyone who is Pro or has a free scan left (`lib/logEntryTarget.ts`). The scanner has no "type it instead". **1 Oct creator users get a free Pro month (JSMCC), so the whole target group lands on a screenshot-only screen at 8:30pm.**

**It's slow to reach:**
- A 3.8s splash that can't be skipped plays on every cold start, including reminder taps (`components/AnimatedSplashScreen.tsx:17`).
- The Face ID lock is on by default after 72 hours.
- From day 3, a "Enable shake to add?" overlay appears over the log sheet 30% of the time.
- Free users see a "Scan receipt" tile that opens the paywall.

**Already fixed in 2.3.0 (verify on the 1 Oct cohort):** the first 72 hours are quiet (no tour, coach marks or nudges), onboarding asks "What did you spend today?", and the reminder is on by default. The 6.8-prompts-in-72-hours number above comes from older builds.

---

## 9. What to do

### Decision for you: what is the daily habit?

**A. The balance check-in is the habit, and itemising is optional** *(recommended)*
- The reminder, the plan card and the widget ask one question: **"What's in your account now?"**
- The app shows "£18 spent since yesterday: what was it?" with a few optional category chips, and "£X a day until your loan" updates straight away.
- Why:
  - 27 people already do this, against 12 who itemise.
  - The daily number only needs the balance.
  - It's 1 field instead of 5 purchases.
  - It works for cash and for spends someone forgot.
  - A screenshot of the bank app's home screen could fill it in.
- Cost: less category detail for Atlas and budgets. "Checked in" has to count toward the one metric.

**B. Itemised logging stays the habit, with less friction.** Do only the list below.

Either way, do the list below. A is a change of copy and placement on top of `EditWalletModal`, which already works.

### Before 1 Oct (JS-only, can ship by OTA through the release gate; you fire it)

Delete first:
1. Delete the "Over your tracked balance … Log it anyway?" confirmation.
2. No "Heads up" impulse push after a log in the first 14 days or for free users. Keep the in-app flag.
3. Remove the 30% "Enable shake to add?" overlay on top of the log sheet.
4. Remove the paywalled "Scan receipt" tile for free users.

Then simplify:

5. Both Home "Add expense" buttons open Quick Expense. Retire the expense path in `TransactionBottomSheet`. One form, 2 taps, works offline.
6. A reminder tap always opens Quick Expense, with "Screenshot it" as a tile inside. Add "Type it instead" to the scanner. **This is critical for the Pro JSMCC cohort.**
7. After a log, the plan card shows "Logged today ✓ · 2 days this week".
8. Cut the signed-in cold-start splash to under half a second.

### Before the 13 Oct read (measurement)
- Add a `log_sheet_opened` event with the entry point (home, plan card, reminder, Siri, widget), so we can tell "never tried" from "opened and gave up".
- Have typed saves write a `source`. Check the live CHECK constraint first (`lib/transactionSource.ts`); a new value needs a migration in the same commit.
- The metric uses `is_real_expense`, plus a rule excluding auto-billed rows and `Savings`. Apply the lifecycle migration so the day-1 push and day-3 email can go out.
- Add a `source` to `paywall_viewed`.

### Weeks 2–4 (if the 13 Oct number moves)
- Make the reminder skip days already logged: one-off daily reminders, and cancel today's on a log.
- Add a Today / Yesterday chip on Quick Expense for catching up.
- For the third who come back and don't log: the plan card's one button is the check-in or log. Nothing else competes for it.

### Last: automate (native build, not OTA)
- **Apple Pay → logged automatically.** An App Intent that takes amount and merchant, runs without opening the app, and logs. The user sets up an iOS Shortcuts "Transaction" automation once, and every tap of their card logs itself. While Open Banking is hidden, this is the only zero-effort path for students who pay with Apple Pay.
- Today the only intent takes one free-text string and always opens the app (`plugins/siri/StashAppIntents.swift:81-99`).

