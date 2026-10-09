# Home simplification plan (7 Oct 2026)

Status: **planning only**. No code has been written or changed for this.
Starting point: Astra's proposal (pasted 7 Oct), checked against the code that is
live today and against real usage. Read `docs/design/PRINCIPLES.md` and
`docs/design/interaction-principles.md` first; this plan applies them to Home.

Code basis: `origin/main` @4c1d702c. `app/(tabs)/index.tsx` and
`components/BalanceHeader.tsx` there are byte-identical to the live iOS 2.3.1 OTA
(@0f764b29), so everything below describes what iPhone users see now.

---

## 0. The short version

Someone said Home feels like "too much going on". The data agrees, and the cost
is not only how it looks:

- **69 real people opened Home in the last 9 days. Only about 4 tapped
  Add expense.** More people tapped through popups, close buttons and tips than
  reached the one thing Home exists for.
- **2 of the 36 real people who signed up in the last 28 days have ever logged
  an expense.** Logging on 2+ days in week 1 is the only behaviour we know goes
  with people staying (PostHog audit, 22 Sep).
- **The hero alone can show up to ~13 money figures**, and Home can show up to
  **7 filled buttons** at once. The principles allow one.

So the job is not "make Home prettier". It is: **on every visit, make the money
answer obvious and make Add expense the thing the eye lands on, with nothing else
asking for attention unless it really matters.**

Astra's direction is right. This plan keeps it and changes five things:

1. **Some of Astra's examples are already gone.** The Getting started checklist,
   the Call Solon card, the ring-colour nudge and the "Make it yours" tip were
   removed in September. The daily insight has no voice-call promo. Step 3 can't
   build on the checklist; it has to build on the hero and the plan row.
2. **Popups are already handled; the inline stack is not.** Popups already show
   one at a time (`components/dashboard/dashboardModalSequence.ts`) and wait until
   an account has opened the app on 5 different days. What is uncoordinated is
   the **inline** cards, banners and tips, plus many **duplicate** entry points.
3. **Duplicates first.** Many things appear two or three times. Removing
   duplicates is the cheapest, safest win and takes nothing away from anyone.
4. **One old decision needs revisiting: the Runway card.** It sits permanently
   under the hero for everyone and can't be hidden. For anyone without a runway
   it's a permanent setup card. It's also the most-tapped labelled thing on Home.
5. **No A/B test.** At ~5 sign-ups a day, a split test would take months. Test
   with 5 students first, then compare sign-up groups before and after.

---

## 1. What is on Home today

Top to bottom, as drawn by `app/(tabs)/index.tsx`.

| # | Element | When it shows | What you can tap |
|---|---|---|---|
| 1 | App update banner | iOS, device behind the App Store | **Update now** (filled) |
| 2 | Pro banner (`PromoBanner`) | Free/expiring users. Now in its "expired" phase until ~16 Oct, or the first-month offer card | **Keep Pro** (filled amber) |
| 3 | Reminders-off banner | Notifications denied, after day 3, 14-day snooze | Open Settings |
| 4 | Plan Pro card (`PlanHomeSection`) | Free weekly-plan users, 7-day snooze | See plans (outlined), X |
| 5 | Card alerts + error banners | Credit-card alerts in the last 14 days / fetch failed | View card, Retry |
| 6 | **Hero** (`BalanceHeader`) | Always. Details in §5.1 | Customize, Reports, eye, ring, pill/line, wallet ✎, other accounts |
| 7 | Hint line under hero | Windfall today / income cadence / stretch mode | none |
| 8 | Daily insight ("AI Whisper") | Pinned under hero; hideable | Card → weekly recap; one action link; free users get an "Upgrade to Pro" line after the day's read |
| 9 | **Runway card** | Always; fixed, can't be hidden | No runway: "Got some money that needs to last?" (students: "Loan just landed? Make it last until the next one") + Start a stretch. Active: progress, days left, left to spend |
| 10 | Home Screen widget tip | iOS 17+, until dismissed | Show me how, X |
| 11 | Shortcut chips | Always | Spending review & swaps, Money dates, Split with housemates, (Student support) |
| 12 | Automatic cards | Each decides for itself | Habit change (Pro), Plan reality check (**filled** "Make the plan realistic"), How money reaches you (**filled** "Takes 10 seconds") |
| 13 | Friend request card | A request is waiting | **Accept** (filled), Ignore |
| 14 | Layout offer | One-time, non-salary user with a saved layout | Apply, X |
| 15 | Goal group | Top goal (under 100%), Budget rebalance row (Pro), Shopping lists | **Add money** (filled green), rows |
| 16 | Category budgets | Hidden by default | Edit (empty state has **filled** "Set up budget") |
| 17 | "Your money" header + 5 pills | Always | Add money, Runway, Daily Scan, Scan Statement, Debt |
| 18 | Debt summary | Has debts or is overdrawn | Strategy toggles |
| 19 | Tile grid | Always (some tiles gated) | Budget, Total Balance, In Pots, Goals, Activity, Subscriptions + "See all bills", Split Bills, Friends, Money profile |
| 20 | Student verification banner | Student discount verification expiring within 30 days | Whole card |
| 21 | **Add expense** (floating) | Always outside edit mode, also offline | Opens the form: Scan bank app, Scan receipt, amount, Save expense |

The giveaway card is wired in but switched off in production (`FLAGS.giveaway`
is false).

There are also about 16 popups that take turns (tour, what's new, weekly recap, PMF
survey, paywall, notification ask, subscription toast/confirm/billed, roast
invite, bank name, giveaway, coach style, plan date, free-scan gift, weekly
intro). One thing gets around that queue: the habit-change card can fire a native
Alert ("{category} could squeeze your plan").

A long-standing account can see **~20 sections and 25+ tap targets** on one
screen. Not everyone sees all of them, but nothing limits how many show at once.

### Things that appear more than once

| Thing | Where it appears | Notes |
|---|---|---|
| Runway | Runway card (#9), "Runway" pill (#17); when active the hero shows the runway's daily figure; widget tip (#10) is about the same number | 3–4 surfaces for one idea |
| Total balance | Hero wallet card "Total, incl. savings & debt" and the Total Balance tile | Same figure, two names |
| Pots | Hero wallet card "Locked in Pots" and the In Pots tile | Same figure twice |
| Goals | Goals tab, Top goal card (#15), Goals tile (#19) | Card and tile usually show the same goal |
| "Add money" | Pill in #17 adds **income**; Top goal button adds **savings to a goal** | Same label, different actions |
| Spending review | Reports icon in hero and "Spending review & swaps" chip | Both open `app/(tabs)/audit.tsx` (confirmed) |
| Scanning today's spending | "Daily Scan" pill and Add expense → Scan bank app | Both open `/scan-expenses` (confirmed) |
| Logging streak | Hero "🔥 N" chip and the daily insight's streak pill | Two flames |
| Split / friends | Chip (#11), Split Bills tile, Friends tile, friend-request card | |
| "What can I spend" | Hero weekly/daily figure, Budget tile (monthly), category budgets, plan | Four framings |

### Principles Home breaks today

- **"Never two green buttons."** Up to 7 filled buttons can show at once: Add
  expense, the goal's Add money, Keep Pro, Make the plan realistic, Takes 10
  seconds, Accept, Update now (plus Set up budget if category budgets is on).
- **"If we have to explain that something can be tapped, the design failed."**
  Tiles carry "Tap to edit" / "Tap to view" / "View accounts" on top of their
  chevrons; the insight says "Tap for weekly recap ›".
- **"Show only what the user needs to decide the next thing."** The grid repeats
  numbers the hero already shows.
- **"No jargon."** "AI Whisper", "Stretch / day", "Safe to Spend" next to
  "Left this week" (two labels for one number).

---

## 2. What real usage says

Real people only (internal accounts excluded). Read-only queries run 7 Oct.

**PostHog: Home taps in the last 9 days, all app versions** (69 people opened Home)

| What was tapped | People |
|---|---|
| A control with no label (older builds don't send labels) | 18 |
| Runway card (empty or live; we can't tell which) | 12 |
| Feature tour popup | 10 |
| Call Solon card (still on older builds) | 9 |
| Generic popup / close (X) | 8 / 8 |
| Ring / safe-to-spend number | 7 |
| Tips (quiet notices) | 7 |
| Daily insight · Goals tile · Total Balance tile | 6 each |
| Coach-style prompt · notification ask · nudge banner | 5 each |
| Bills "See all" | 5 |
| **Add expense** | **4** (expense form 5, Save 3) |
| Plan week card · Plan Pro card | 4 · 3 |
| Reports · Budget tile · Top goal · Runway pill | 3 each |

Home viewers by version: 2.3.0 (36), 2.3.1 (28), 2.2.6 (6), others (4). Older
builds don't send tap labels, so the "no label" row hides some real taps,
possibly including Add expense. Small numbers: treat as a hint, not a verdict.

**Supabase (real accounts)**
- 36 sign-ups in the last 28 days (22 of them in the last 7).
- 2 of those 36 have ever logged an expense.
- 12 people logged any expense in the last 14 days (25 expenses).

**Earlier audits:** 80% of sign-ups never log; people who log on 2+ days in
week 1 are far more likely to still be around in month 2 (22 Sep). A Home control
drew rage taps from 15 people (29 Sep digest); which one is still unknown.

**What this means**
- People are curious about the Runway card. Don't remove it on taste; test it.
- Interruptions took more taps than the main action. That supports §4.
- Few taps don't prove something is useless. Add expense is low, and it's the
  most important control we have.

---

## 3. Goal and how we'll know

**Goal:** someone opening Home for the first time can say in about five words
what it's for, read the main number correctly, and log an expense without help.
Someone who uses it daily still finds everything in the same place.

**Primary metric:** % of new real sign-ups who log an expense in their first
7 days (Supabase, `transactions.type = 'expense'`, internal accounts excluded).
Today: 2 of 36 have ever done it.

**Secondary:** % logging on 2+ days in week 1 (the activation metric);
Add expense taps per Home view (PostHog `home.add-expense`).

**Guardrails (must not get worse):**
- Pro trials and purchases (RevenueCat only, never DB flags).
- Regulars: people who logged in each of the last 2 weeks keep logging.
- Close/dismiss taps and rage taps on Home go down, not up.
- No "where did X go" messages.

---

## 4. The attention rules (the core of the plan)

Give Home five layers, each with a fixed budget. Today only popups have one;
this extends the same idea to everything on the screen itself.

| Layer | Budget | What lives here |
|---|---|---|
| **A. Status** | 0–1 optional item, top of screen | Things that are true, matter, and are time-bound: data failed, card alert, app update, Pro offer/expiry |
| **B. Money answer** | 1 number + its period + 1 context line + "Why this number" | The hero |
| **C. Next step** | **0–1 card** | The single most useful suggestion right now, or nothing |
| **D. Your stuff** | Same order every visit | Runway (when active), insight, chips, goal group, "Your money" |
| **E. Main action** | 1, always in the same place | Add expense |

### Layer A: status

Priority when more than one applies:
1. Money data failed or out of date. Never show a misleading £0; say what failed
   and offer Retry. (The hero already has an "Allowance unavailable / Pull down to
   retry" state.)
2. Card alert (a payment is at risk).
3. App update (only old builds ever see it).
4. Pro offer / expiry (`PromoBanner`). It keeps its spot near the top for
   eligible users, as `interaction-principles.md` requires.

Errors and money risks are never limited: if 1 and 2 both apply, both show. The
budget only limits optional asks. The reminders-off banner moves to Layer C;
it's a suggestion, not a status.

### Layer C: next step

One shared rule picks which candidate gets the slot. Every inline card or tip
that today decides for itself becomes a candidate instead.

| Priority | Candidate (today's component) | Shows when |
|---|---|---|
| 1 | How money reaches you (`IncomeModeCatchUpCard`) | Income mode unset, so the number assumes a monthly paycheck |
| 2 | Plan reality check (`RecalibrateCard`) | 3+ days over in a row |
| 3 | Make your money last (Runway empty state) | No runway, and the user is a student or has no income. See D1 |
| 4 | Friend request (`FriendsHomeSection`) | A real person is waiting |
| 5 | Student verification expiring (`StudentDiscountBanner`) | Within 30 days of expiry |
| 6 | Spending running hot (`HabitChangeCard`, Pro) | Server flags a category |
| 7 | Rebalance your budget (`BudgetRebalanceCard`, Pro) | A proposal exists |
| 8 | Reminders off (`RemindersOffBanner`) | Notifications denied, after day 3 |
| 9 | Home Screen widget (`HomeWidgetNudge`) | iOS 17+, and only after the user has logged at least once |
| 10 | Layout offer (mode-layout `NudgeBanner`) | One-time |
| — | Giveaway | Off in production; lowest priority if it ever comes back |

How it behaves:
- **Dismissed means gone for this visit.** The slot stays empty until the next
  app open. Don't replace a dismissed card straight away.
- **At most one new suggestion a day** per account.
- **Quiet days** (until the app has been opened on 5 days, the existing
  `useInQuietDays`): only candidates 1–4.
- **Popups and the slot don't stack.** If a popup showed this visit, the slot
  stays empty for that visit.
- **Card buttons are outlined or text.** Only Add expense is filled green. Today
  three of these cards have filled buttons.
- The habit-change native Alert either goes through the popup queue or goes
  away (the card already says the same thing).
- Dismissal storage stays where it is (`user_nudge_state`, the per-card
  AsyncStorage keys, `feature_nudges`). Only who gets to show changes.
- Log an event when a candidate shows and when it's dismissed (see §8).

### Layer E: one main action

- Add expense stays the only filled green button on Home.
- It stays where it is (floating, bottom right, labelled) and never changes what
  it does. The scroll area needs enough bottom padding that it never covers the
  last row.
- Scanning lives inside it (Scan bank app, then Scan receipt, then type an
  amount). That form already exists and works offline ("Save offline").

---

## 5. Changes, section by section

Phases are in §7.

### 5.1 The money answer (hero)

What `BalanceHeader` can show today:
- **Top row:** Customize icon, a title ("Weekly Safe to Spend", "Daily Safe to
  Spend" or "Stretch / day"), a streak chip, a trend arrow (almost never
  reachable now that budget heroes are weekly), an eye toggle, the Reports icon.
- **Ring:** caption ("Left this week" / "Left today"), the amount, "of £X/week"
  or "of £X/day". People with 2+ accounts get swipeable pages with dots and a
  footnote.
- **One line under the ring.** This part already shows one thing at a time: the
  weekly pill ("About £X a day until Sunday"), "From tomorrow…", the plan line
  ("Night out: £30 planned for today") or the zero reason ("Your bills are more
  than your budget this cycle").
- **More lines:** goal-reserve footnote ("Holding £X for your goals until
  payday"), stretch subtitle, the plan row ("Improve your plan" / "Your plan
  ended… Set a new date").
- **Wallet card:** wallet balance with a pencil (updates the balance), tracked
  debt, total incl. savings & debt, locked in pots, and up to 3 other accounts.
- **Under the hero:** windfall / income cadence / stretch hint.

That's up to ~13 money figures. A typical weekly-budget user with goals and pots
sees 6–8.

Proposal: **number, period, one line, wallet balance.**
- **Keep:** the ring, the amount, its period ("Left this week", "of £X"), the
  one-line-under-the-ring rule, "Why this number", the wallet balance row with
  its pencil (it's how people correct the number), the eye toggle, Customize
  (owner decision 29 Sep: customisation stays).
- **One label, not two.** The title "Weekly Safe to Spend" and the caption "Left
  this week" say the same thing. Keep one; test which reads better.
- **Phase 1, small fixes:**
  - Plan users: the "of £X/day" caption repeats the amount. Drop it there.
  - Delete the trend arrow (practically unreachable).
  - One streak, in one place (keep the hero chip; logging is the job).
  - Remove the Reports icon (the chip opens the same screen).
- **Phase 3, the real trim:**
  - Move tracked debt, total, pots and other accounts to "Your money", where the
    Total Balance and In Pots tiles already live. That removes two duplicates.
  - Move the goal-reserve footnote and the windfall/cadence hint into "Why this
    number". They explain the number; they don't need to sit under it.
- **Don't change any calculation in the same release** as a presentation change.
  If someone sees a different-looking number we must know whether the look or the
  maths changed it.

### 5.2 Runway (decision D1)

What's true today:
- When a runway is active, the hero already shows the runway's daily figure, and
  the card underneath adds progress, days left and "Left to spend £X". That's
  supporting detail, not a second competing number.
- When there's no runway, **everyone** sees a setup card ("Got some money that
  needs to last?" / students: "Loan just landed? Make it last until the next
  one", button "Start a stretch"). It's fixed and can't be hidden (5 Sep
  decision: "the one number the dashboard is built around").
- 12 people tapped the card in 9 days, the most of any labelled control. We can't
  tell whether they tapped the setup card or a live runway.

Recommendation:
- **Runway active:** keep the card right under the hero, as today.
- **No runway, student or no income:** the setup card becomes Layer C candidate 3.
  It still shows first for these users most days, but it can be dismissed, and
  then it's a chip.
- **No runway, salaried:** no card. A "Make money last" chip instead.
- Remove the Runway pill from "Your money" (third door to the same screen).
- Test this in the prototype round before shipping (Phase 3), and split the
  tap label into empty vs live first so we know what people were tapping.

This partly reverses the 5 Sep "fixed, not hideable" decision, so it's yours to
make.

### 5.3 Daily insight

- Keep it pinned and hideable.
- Rename "AI Whisper" to plain words, e.g. "Today's tip" or "From Atlas".
- Drop "Tap for weekly recap ›" and use a chevron.
- The "Upgrade to Pro" line counts as a Pro ask (5.7).
- Prototype question: does it read better as its own card or as one line under
  the hero?

### 5.4 Shortcut chips

Keep the compact horizontal strip (your stated preference in
`interaction-principles.md`). Content:
- Spending review & swaps
- Money dates
- Make money last (runway; for people without the card)
- Split with housemates
- Student support (students only, as today)

Each chip needs a 44pt touch target and must stay readable at the largest text
size.

### 5.5 "Your money" section (pills + grid)

Pills today: Add money · Runway · Daily Scan · Scan Statement · Debt.
- **Add money → "Add income".** Fixes the clash with the goal button.
- **Runway:** remove (5.2).
- **Daily Scan:** remove. Add expense → Scan bank app opens the same
  `/scan-expenses` screen. One difference: from the form, someone with no scans
  left gets the Pro sheet before leaving the form (`components/QuickExpenseModal.tsx`);
  the pill goes straight to the screen's own gate. The form's way is better.
- Scan Statement and Debt stay.

Grid today: Budget, Total Balance, In Pots, Goals, Activity, Subscriptions,
Split Bills, Friends, Money profile.
- **Phase 1:** delete the "Tap to edit / Tap to view / View accounts" lines; the
  chevrons already say it.
- **Phase 1:** hide the Goals tile while the Top goal card is showing (same goal,
  and Goals is a tab).
- **Phase 4, only if the prototype wins:** turn the grid into labelled rows (the
  QuietRow style already used on Home), grouped:
  - *What you have:* Total balance (wallet, accounts, pots and debt inside it)
  - *What's planned:* Monthly budget, Bills & subscriptions
  - *What happened:* Recent activity
  - *People:* Split bills, Friends
  Same destinations, same order every visit. The grid might still scan faster
  for regulars, so test it rather than assume.

### 5.6 Goal group

- Top goal card stays (shipped 6 Oct). Its button becomes outlined **"Add to
  goal"**, so Add expense is the only filled green button and "Add money" means
  one thing.
- The Budget rebalance row moves to Layer C (it's a suggestion, not a goal).
- Shopping lists stays.

### 5.7 Pro asks

On Home today: the Pro banner (`PromoBanner`), the Plan Pro card, the insight's
"Upgrade to Pro" line, and paywall popups. (The student verification banner is
about keeping a discount, not a sale.)
- **One Pro ask on screen at a time.** The Pro banner wins when eligible; while it
  shows, the Plan Pro card and the insight's upgrade line stay hidden.
- Price, expiry and what happens at expiry stay on the banner. No shrinking.
- **Timing:** the RevenueCat paywall test (expb3c1743cdc) runs until 31 Oct.
  Home changes hit both arms equally, so they don't bias it, but they change how
  many people reach the paywall. Ship the Pro part of Phase 2 after 31 Oct.
- The promo-expired banner phase ends around 16 Oct. After that, the always-on
  Pro asks are the Plan Pro card and the insight line, so check that free users
  still see one clear route to Pro.

### 5.8 What stays exactly as it is

- Bottom tabs (Home, Goals, Chat, Profile).
- Add expense: position, label, and the form behind it.
- Customize / edit mode and saved layouts. Nothing reorders a saved layout.
- The popup queue and the quiet-days rules.
- Every destination. Everything removed has another route at most one tap away
  (§6).

---

## 6. Nothing gets lost

| Removed or moved | Still reachable from |
|---|---|
| Runway pill | Runway card, or the Make money last chip |
| Daily Scan pill | Add expense → Scan bank app |
| Reports icon | Spending review & swaps chip (same screen) |
| Goals tile (while Top goal shows) | Top goal card, Goals tab |
| "Tap to …" lines | Chevrons on the same tiles |
| Debt / total / pots / other accounts in the hero | "Your money" |
| Goal-reserve and windfall lines | "Why this number" |
| Permanent Runway setup card | Chip for everyone; Layer C for students / no income |
| Second streak flame | Hero streak chip |

---

## 7. Phases

Everything here is JavaScript, so it can ship by OTA. Each phase is its own OTA
with its own rollback, following `docs/deploy/ota-safety.md` (`npm run
ota:prepare` / `ota:publish`, `npm run test:release`, release-device test,
descend from the commit being served). 2.3.2 is in App Store review; once it's
live, decide per phase whether it goes to 2.3.1, 2.3.2 or both.

| Phase | What | Risk | When (suggested) |
|---|---|---|---|
| **0. Prototype and test** | Current vs proposed Home in 4 states (§9). 5 moderated sessions. No code. | None | Now → ~24 Oct |
| **1. Duplicates and labels** | Add money → Add income; goal button outlined "Add to goal"; delete "Tap to…" lines; remove Daily Scan and Runway pills and the Reports icon; hide Goals tile while Top goal shows; drop the trend arrow, the repeated plan caption and the second streak; rename "AI Whisper"; tap labels for every Home control, runway split into empty/live | Low: nothing moves, every destination stays | Week of 13 Oct, alongside Phase 0 |
| **2. Attention rules** | Layers A and C (§4), one shared picker, Layer C buttons outlined, habit Alert into the queue, show/dismiss events. Pro "one ask" rule after 31 Oct | Medium: changes when cards appear | ~1 week after Phase 1 |
| **3. Hero trim + runway** | One label; balance lines to "Your money"; explanations into "Why this number"; runway per D1 | Medium–high: the most-looked-at part of Home | Only after the prototype round passes |
| **4. "Your money" as rows** | Grid → grouped rows | Medium: regulars' habits | Only if the prototype beats the grid |

Wait at least a week between phases and read §3. With these numbers we're looking
for big moves, not small percentages.

---

## 8. Measuring it

**Why no A/B test:** ~5 real sign-ups a day and a first-expense rate in single
digits. Split in two, it would take months to show anything. Instead:

1. **5 moderated sessions before any big change (Phase 0).** UK students, ideally
   3 new to Stash and 2 who use it. 15 minutes each, in person or on a call with
   screen share. Five people find most usability problems; fix those before
   testing more.
2. **Before/after groups after each phase.** Sign-ups in the 3 weeks before vs the
   3 weeks after, on the §3 metrics. At ~60–100 sign-ups per window, only large
   changes (say from ~5% to ~20% logging in week 1) will show, which is the size
   of change we're after. Split by creator code / source, because the creator push
   changes who's signing up. Write down anything else that changed in the window
   (promo end 15 Oct, 2.3.2 release, paywall test).
3. **Ask the regulars directly.** About 12 people log in a fortnight. After
   Phases 1 and 4, message a few and ask if anything got harder to find.

**Instrumentation to add**
- Phase 1: a `ph-label` on every tappable Home element so "no label" disappears and
  the rage-tap control can be named. Re-run `scripts/posthog/digest.mjs` a week
  later. Separate labels for the Runway card's empty and live states.
- Phase 2: `home_slot_shown {candidate}`, `home_slot_dismissed {candidate}`,
  `home_status_shown {kind}`. Today we can't tell which tip someone saw.
- Phase 3: confirm "Why this number" opens are tracked; add an event if not.

---

## 9. The prototype round (Phase 0)

**What to make:** static screens (Figma, a design canvas, or simulator
screenshots behind a dev-only flag) of current Home vs proposed Home, each in:
1. Brand-new account, day 0, weekly plan, nothing logged
2. Regular: plan running, some expenses, one goal
3. Student with an active runway
4. Data failed / offline

Also check: loading skeleton, largest text size, one non-English language with
long words, no goals.

**Tasks (don't explain the screen first):**
1. "What is this screen for?" (should take about five words)
2. "What's the big number, and what period is it for?"
3. "You just bought a £3.50 coffee. Show me how you'd record it."
4. "How much money do you have in total?"
5. "When's your next bill or subscription payment?"
6. For regulars: "Show me where you'd go to [thing they normally use]."
7. "Is there anything here you'd ignore or don't understand?"

**Watch for:** pauses over 3 seconds, wrong first taps, misreading the number
(e.g. taking safe-to-spend for their bank balance), and where they look first.
"Which looks cleaner?" on its own isn't enough.

**The proposal passes if** at least 4 of 5 read the number and its period
correctly, at least 4 of 5 log the coffee without help, and no regular fails to
find something they use.

---

## 10. States to design and check

| State | Hero | Layer C | Add expense |
|---|---|---|---|
| Day 0, nothing logged | Number + one line pointing at logging | Candidates 1–4 only | The most obvious thing on screen |
| Quiet days (first 5 opening days) | Normal | Candidates 1–4 only | Normal |
| Just logged or scanned | Confirm it and show the effect ("£9 left today") | Empty this visit | Normal |
| Everything up to date | Normal | Empty is fine; don't invent a task | Normal |
| Weekly plan ended | Plan row says so, with Set a new date | Normal | Normal |
| Number unavailable | "Allowance unavailable / Pull down to retry", never £0 | Empty | Still works, queues offline |
| Offline | Existing offline screen | — | Add expense saves offline (exists today) |
| Loading | Skeleton matches the new layout | — | Visible |
| Pro expiring / offer | Pro banner in Layer A | Normal | Normal |
| Largest text size | Number wraps, never cut off; chips scroll | Card grows | Never covers content |

---

## 11. Decisions for you

| # | Decision | My recommendation |
|---|---|---|
| D1 | Runway card: stay permanent for everyone, or permanent only when active? | Permanent when active. A dismissible suggestion for students / no income without one. A chip for everyone else. Test first (Phase 3). |
| D2 | Does the Pro banner count against the one-suggestion budget? | No. It keeps its own status spot, but only one Pro ask shows at a time. |
| D3 | Phases 1–2 for everyone, or new accounts only? | Everyone. They remove duplicates and limit tips without moving anything. |
| D4 | Phase 4 (grid → rows): everyone or new accounts? | Decide after the prototype round. If regulars do worse with rows, new accounts only, through the saved-layout system. |
| D5 | Who finds the 5 test students, and when? | You, through a creator or campus contact, before 24 Oct. |
| D6 | Daily Scan pill: remove, or keep for people who already use it? | Remove. It opens the same screen as Add expense → Scan bank app. |
| D7 | Hero title: "Weekly Safe to Spend" or just "Left this week"? | Test both in Phase 0. |

---

## 12. Not in this plan

Kept from Astra: no new navigation, no visual redesign, no longer tutorial, no
generic "More" button, no making customisation required, no shrinking text or
hiding money context.

Added:
- No reordering based on recent usage. Stable places build habits.
- No new features on Home while this runs. Anything new takes a Layer C slot or
  replaces something.
- No calculation changes bundled with presentation changes.
- No reviving retired widgets (cashflow, net worth, tax, monthly review, etc.).
  The retirement rule in `lib/dashboardWidgets.ts` still applies.

---

## 13. Risks

| Risk | What we do about it |
|---|---|
| Regulars can't find something | §6; nothing removed without a one-tap alternative; message regulars after each phase |
| Fewer tips → fewer trials (Pro asks are tips too) | The Pro banner keeps its spot; RevenueCat checked each phase; Pro rule waits for 31 Oct |
| Runway change hides the most-tapped card | Prototype test first; split the tap label; only the empty state changes |
| Small numbers mislead | Look for big moves only; pair numbers with the sessions |
| Parallel OTAs undo each other | Follow the OTA lineage rule: start from the served commit and re-check right before publishing |
| Layer C hides something urgent | Errors and money risks live in Layer A and are never limited |
