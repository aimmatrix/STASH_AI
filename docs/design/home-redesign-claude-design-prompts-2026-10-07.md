# Home redesign: Claude Design prompts (7 Oct 2026)

One prompt per Claude Design session. Each prompt is complete on its own:
copy the whole grey block into a new session. They describe the live app as of
7 Oct (`origin/main` @4c1d702c) and the options in
[home-simplification-plan-2026-10-07.md](home-simplification-plan-2026-10-07.md).
These are designs only; nothing ships from them without the OTA process.

| Session | What you get | Plan phases |
|---|---|---|
| 0 · Today | The current Home recreated in the same 5 states. A fair baseline at the same detail as the redesigns. Skip it if you'd rather compare against phone screenshots | baseline |
| 1 · A · Tidy | Same layout and order; duplicates gone; one optional card at a time; one green button | 1–2 |
| 2 · B · Focused | Tidy + hero cut to number, period, one line, wallet; runway card only when useful | 1–3 |
| 3 · C · Calm | Focused + one-line tip + "Your money" as grouped rows | 1–4 |
| 4 · Runway options | Decision D1: 3 options without a runway, 3 with one | D1 |
| 5 · Card kit | Every status and suggestion card in one style. Run this after you've picked a direction | 2 |

Sessions 0 to 3 all use the same person (Maya), the same numbers and the same
five states (New, Busy, Calm, Student runway, Can't load), so you can put frames
side by side.

**Before you run them**
- For session 0, attach screenshots of your real Home (scroll the whole page) so
  it matches exactly.
- If your Claude Design account has a Stash design system, attach it in every
  session. The prompts include the colours and fonts either way.

**How to compare**
1. Put the BUSY frames from 0, 1, 2 and 3 next to each other. Count what's asking
   for attention.
2. Then the CALM frames (what regulars see most days), then NEW (first visit).
3. For each one, ask yourself (or better, a student who hasn't seen Stash):
   What is this screen for, in about five words? Where does your eye land first?
   Is Add expense obvious? Can you find your total balance and your next bill?
4. Tell me which direction, which runway option (1a/1b/1c and 2a/2b/2c), and
   which hero title (with or without "Weekly Safe to Spend"). Mixing is fine,
   e.g. "Focused, but with Calm's rows".

Maya and her numbers are made up.

---

## Session 0 · Today (baseline)

```text
Design a high-fidelity set of iPhone mockups for the Home screen of the Stash AI app. This session is the direction called "Today": a faithful recreation of the current Home, used as the baseline. Read everything below before you start, and follow it exactly.

=== ABOUT STASH ===
Stash AI is an iPhone money app for UK university students (18 to 22, living on student loans, part-time work or money from family). Home (the "Dashboard" tab) has two jobs: (1) answer "how much can I safely spend?" and (2) get people to log what they spend, using the "Add expense" button. Most new users never log anything, and testers say Home feels like "too much going on". We are redesigning Home. I'm running several directions in separate sessions and will compare them side by side, so every direction uses the same person, the same numbers and the same states.

=== RULES EVERY FRAME MUST FOLLOW ===
1. Show only what the user needs to decide the next thing.
2. One main action: "Add expense". It is the only filled green button on Home. (The one allowed exception is the amber "Keep Pro" button on the Pro banner.)
3. Things you can tap look tappable (rows end in a chevron ›). Nothing else does. Never write "Tap to ...".
4. Plain words, no jargon. Every amount says what period it covers ("left this week", "a day until Sunday").
5. Delete before you add.
6. Never hide errors, money risks, prices, expiry dates, or what happens when something expires, just to make the screen shorter.
7. No new features. Everything shown must already exist in the app.

=== VISUAL STYLE (match the real app) ===
- Dark UI. Page background #111827. Cards #1F2937, 1px borders #374151 where a card needs an edge, corner radius 16 (the hero card 20), card padding 16 to 20, page side padding 20, 12 to 16pt between cards.
- Text colours: primary #FFFFFF, secondary #E5E7EB, muted #9CA3AF, faint #6B7280.
- Accent emerald #10B981 (lighter #34D399). Text on emerald is #04140E. Amber #FBBF24 for warnings and Pro offers. Red #EF4444 for overspent or overdrawn. Sky blue #38BDF8 for forward-looking hints.
- Font: Inter 400/500/600/700. Money amounts use tabular figures. Card titles 14 to 15pt semibold, card amounts 28pt bold, labels 12 to 13pt.
- Icons: Lucide, 1.5 to 2px stroke.
- Device: iPhone 15 (393 x 852 pt). Status bar showing 9:41, Dynamic Island.
- Header bar under the status bar: "STASH AI" wordmark on the left (bold, all caps, wide letter-spacing, white) and an emerald outline calendar icon on the right.
- Bottom tab bar on #111827: Dashboard (LayoutDashboard icon, active, emerald), Goals (Target icon), Chat (MessageSquare icon), Profile (User icon). Inactive items grey #666666. Labels under the icons.
- Safe-to-spend ring: a 210pt circle with a 12pt stroke and a gradient that drains as money is used. Healthy: #0B8C63 to #34D8A4, amount text #10B981. Warning (under 40% left): #B45309 to #FBBF24. Low (under 15% left): #7F1D1D to #EF4444. The amount sits large in the middle, with a small caption above and below it.
- Floating "Add expense" button: bottom right, 20pt from the edge, 30pt above the tab bar, a 56pt-tall pill with emerald fill, a black plus icon and the label "Add expense" (16pt bold, #04140E). The page has enough bottom padding that it never covers the last row.
- Quiet rows and tips: #1F2937, radius 16, min height 56, title 15pt white, detail 13pt muted, an emerald action written as text (not a button), and an X in the top right when it can be dismissed.

=== THE PERSON AND HER DATA (use exactly these numbers) ===
- Maya, 19, second year at the University of Leeds. Currency GBP. Bank: Monzo. Free user (no Pro). Today is Wednesday 8 October.
- Wallet (Monzo): £642.18. Savings pots: £150.00. No debt. Total including savings: £792.18.
- Monthly budget: £480.00. Weekly budget: £120.00 (weeks run Monday to Sunday).
- Goals: "Ibiza with the girls" 🏝️ £190 of £500 (38%), her top goal. "New laptop" 💻 £120 of £900 (13%).
- Logging streak: 4 days.
- Recent spending: Tesco Express −£6.40 (today), Pret A Manger −£3.50 (today), Uber −£8.90 (yesterday).
- Subscriptions: 3 active, about £27.97 a month: Spotify Premium Student £5.99, Netflix Standard £12.99, Amazon Prime Student £8.99. Next payment: Netflix £12.99 on Sunday 12 October.
- Split bills: Jess owes her £14.50. Friends: 3.
- Shopping lists: 1 active list.
- Daily tip text: "Food out is your biggest spend this week at £18. Swapping two Pret lunches for a meal deal keeps Ibiza on track."
- Pro banner (free user whose free Pro has ended): title "Your free Pro has ended", body "Your data is all still here. Atlas is back to 5 messages a day and the forecast is locked until you keep Pro.", amber filled button "Keep Pro", X to dismiss.

=== THIS SESSION: DIRECTION "TODAY" (the current Home, recreated faithfully) ===
This is the baseline. Recreate the current Home exactly as it is, problems included. Do not tidy, simplify or improve anything; I need it at the same detail level as the redesigns so the comparison is fair. If I attached a screenshot, match it.

Top to bottom, with which states show each part:

1. Pro banner (BUSY only): amber-tinted card (amber at about 10% fill, amber border), the title and body from the data section, a filled amber "Keep Pro" button with dark text, and an X.
2. Reminders tip (BUSY only): quiet notice "Reminders are off" / "Turn them on in Settings so Stash can remind you to log." / emerald text "Open Settings" / X.
3. Plan Pro card (NEW only): "Keep your plan current with Pro", an outlined emerald "See plans" button, and an X.
4. Hero card (#1F2937, radius 20):
   - Top row: a round grey button with a sliders icon on the left (Customize dashboard); a centred title, "Weekly Safe to Spend" (BUSY, CALM) or "Daily Safe to Spend" (NEW, RUNWAY); an amber "🔥 4" streak chip (not in NEW); an eye icon (hide amounts); a round button with an emerald document icon on the right (View reports).
   - Ring. BUSY and CALM: small caption above "Left this week", the amount, caption below "of £120.00/week". NEW: amount "£17.14" with the caption "of £17.14/day" (yes, the same number twice; that's how it is today). RUNWAY: "£19.17" with "of £19.17/day".
   - Under the ring, one pill with a coloured dot and a chevron: BUSY "About £4.32 a day until Sunday" (red dot), CALM "About £16.84 a day until Sunday" (green dot). NEW instead shows a grey text row with a chevron: "Improve your plan ›".
   - A small muted footnote (BUSY, CALM, RUNWAY): "Holding £12.00 for your goals until payday".
   - A wallet box inside the hero: "Monzo  £642.18" with a pencil icon, "Locked in Pots  £150.00", "Total, incl. savings & debt  £792.18". NEW shows only "Monzo  £600.00" with the pencil.
5. Daily insight card titled "AI Whisper" (sparkle icon), an amber "🔥 4" streak pill in its header, the tip text, thumbs up/down, and a footer "Tap for weekly recap ›". BUSY adds a last line: "That's today's read — Pro gets you a fresh one whenever your numbers move. Upgrade to Pro" ("Upgrade to Pro" as a green link). NEW: header plus "Start logging a few expenses — or import a bank statement — and I'll give you a useful first read."
6. Runway card (everyone sees it; it can't be hidden). Without a runway (NEW, BUSY, CALM): title "Loan just landed? Make it last until the next one", body "Tell us how much you have and when it needs to last until...", outlined emerald button "Start a stretch". RUNWAY: a thin progress bar at 19%, "Day 18 of 96" on the left, "78 days left" on the right, a row "Left to spend £1,495.40", and the whole card is tappable.
7. Home Screen widget tip (BUSY only): quiet notice "Put this week's number on your Home Screen" / emerald text "Show me how" / X.
8. Shortcut chips in a horizontal scroll: "Spending review & swaps", "Money dates", "Split with housemates", "Student support". Pill chips, #111827 fill, emerald border at 22% opacity, 13pt semibold #E5E7EB text.
9. Plan reality check (BUSY only): sky-blue kicker "RECALIBRATE", title "Your plan says £120/week. Reality says £165.", body "That's 3 days in a row — the plan is what's off, not you.", a filled sky-blue button "Make the plan realistic", and text links "Find where it leaks" and "Not now".
10. Income question (BUSY only): title "Tell us how money reaches you", body "STASH still assumes a monthly paycheck for you...", a filled emerald button "Takes 10 seconds", and an X.
11. Friend request (BUSY only): Sam Okafor's avatar, "Sam Okafor sent you a friend request", a filled emerald "Accept" and a grey "Ignore".
12. Goal group (not in NEW): Top goal card with a 🏝️ emoji tile, "Ibiza with the girls", "38%" on the right, a progress bar, "£190.00 of £500.00", and a full-width filled emerald button "+ Add money". Below it, a quiet row "Shopping lists · 1 active list ›". NEW shows only a "Shopping lists ›" row.
13. Section title "Your money" (16pt semibold) with a horizontal row of small pill buttons: "Add money" (wallet icon, emerald text), "Runway" (timer icon, emerald), "Daily Scan" (scan icon, emerald), "Scan Statement" (upload icon, grey), "Debt" (plus icon, grey).
14. Two-column grid of tiles (#1F2937, radius 16, padding 20; emerald icon, title, chevron or pencil on the right, 28pt amount, 12pt label, then a hint line):
   - Budget (coins icon, pencil): "£480.00", "Monthly Limit", "Tap to edit". NEW: "£0.00", "Monthly Limit", "Tap to edit".
   - Total Balance (wallet icon): "£792.18", "Accounts + savings", "View accounts". NEW: "£600.00".
   - In Pots (lock icon): "£150.00", "Locked Away", "Tap to view". Not in NEW.
   - Goals (target icon): "38%", "🏝️ Ibiza with the girls", progress bar. NEW: "--", "No goals yet", "Tap to create".
   - Activity (trending-up icon): two rows, "Tesco Express −£6.40" and "Pret A Manger −£3.50". NEW: "No recent activity", "Tap to view".
   - Subscriptions: "£27.97", "3 active • est. monthly", and a link "See all bills & subscriptions ›". NEW: "—", "None tracked".
   - Split Bills: "Jess owes you £14.50". NEW: "No debts tracked yet", "Track who owes who...", an outlined chip "Log an IOU".
   - Friends: three small avatars and "3 friends" (BUSY adds a red badge "1"). NEW: "No friends yet", "Split bills & share goals", "Add a friend".
15. The floating "Add expense" button.

CAN'T LOAD today is a full-page offline screen: a WifiOff icon, "You're offline", "We couldn't load your dashboard.", "Tap Add expense to log a purchase. It will sync when you reconnect.", grey text "Retry", and the floating Add expense button. No hero and no cards; header and tab bar as usual.

For the "What changed from today" list, write "Baseline: nothing changed" and instead list the problems you can see (duplicates, competing buttons, repeated numbers).

=== THE FIVE STATES (draw every state as its own phone frame) ===
1. NEW: she signed up an hour ago. In onboarding she said she has £600 that needs to last until her next loan payment on 12 November (35 days), so her plan gives £17.14 a day. Nothing logged yet. No goals, no pots, no subscriptions, no friends, no split bills, no shopping lists. Her first days are "quiet": no tips except ones the number depends on. Her wallet shows £600.00.
2. BUSY: three weeks in, free user, all the data above, but she has overspent: £21.60 left this week of £120.00 (ring in the low, red tone), "About £4.32 a day until Sunday". Everything that can ask for attention is eligible at the same time: the Pro banner, notifications turned off ("Reminders are off"), the Home Screen widget tip, a friend request from Sam Okafor, the plan reality check ("Your plan says £120/week. Reality says £165.", 3 days in a row over), and the one-time question "Tell us how money reaches you" (she never answered it). This state shows how the design copes with competing asks.
3. CALM: the everyday state. All the data above, £84.20 left this week of £120.00 (healthy tone), "About £16.84 a day until Sunday". Nothing is asking for attention unless this direction decides to show it.
4. STUDENT RUNWAY: like CALM, but she has started "Make your money last" for her loan: £1,840 to last until 12 January. Today's amount: £19.17 a day. Day 18 of 96, 78 days left, £1,495.40 left to spend. When a runway is active, the hero number is the runway's daily amount.
5. CAN'T LOAD: she's offline and the dashboard can't load. She must still be able to add an expense (it saves offline and syncs later). Never show a misleading £0.

=== HOW TO PRESENT IT ===
- One canvas with a row of five phone frames, left to right in the state order above. Caption each "<direction name> · <state name>".
- Draw each frame at full scroll length (the whole Home, top to bottom, nothing cut off). Mark the bottom of the first screen with a thin dashed line and a small label "end of first screen" at 852pt, so I can see what's visible without scrolling. Pin the tab bar and the floating Add expense button to the bottom of the first screen.
- Add a sixth frame: the expense sheet that opens from Add expense, over a dimmed Home. Big amount "£0" at the top with the number pad up, two small cards above the amount, "Scan bank app" (phone icon) and "Scan receipt" (receipt icon), rows "Category · Food ›" and "Pay from · Monzo ›", and one filled emerald "Save expense" button at the bottom. This sheet is the same in every direction.
- If the tool supports it, make the frames clickable: Add expense opens the sheet, and tapping an X removes that card and leaves no gap.
- Under the frames, add a short "What changed from today" list for this direction, and for the BUSY frame a count of: cards on screen, filled buttons, and money figures above the fold.
- Make it as real as an App Store screenshot: real copy, real numbers, real icons. No lorem ipsum, no grey placeholder boxes.
```

---

## Session 1 · A · Tidy

```text
Design a high-fidelity set of iPhone mockups for the Home screen of the Stash AI app. This session is the direction called "A · Tidy": today's layout with duplicates removed and only one card asking for attention at a time. Read everything below before you start, and follow it exactly.

=== ABOUT STASH ===
Stash AI is an iPhone money app for UK university students (18 to 22, living on student loans, part-time work or money from family). Home (the "Dashboard" tab) has two jobs: (1) answer "how much can I safely spend?" and (2) get people to log what they spend, using the "Add expense" button. Most new users never log anything, and testers say Home feels like "too much going on". We are redesigning Home. I'm running several directions in separate sessions and will compare them side by side, so every direction uses the same person, the same numbers and the same states.

=== RULES EVERY FRAME MUST FOLLOW ===
1. Show only what the user needs to decide the next thing.
2. One main action: "Add expense". It is the only filled green button on Home. (The one allowed exception is the amber "Keep Pro" button on the Pro banner.)
3. Things you can tap look tappable (rows end in a chevron ›). Nothing else does. Never write "Tap to ...".
4. Plain words, no jargon. Every amount says what period it covers ("left this week", "a day until Sunday").
5. Delete before you add.
6. Never hide errors, money risks, prices, expiry dates, or what happens when something expires, just to make the screen shorter.
7. No new features. Everything shown must already exist in the app.

=== VISUAL STYLE (match the real app) ===
- Dark UI. Page background #111827. Cards #1F2937, 1px borders #374151 where a card needs an edge, corner radius 16 (the hero card 20), card padding 16 to 20, page side padding 20, 12 to 16pt between cards.
- Text colours: primary #FFFFFF, secondary #E5E7EB, muted #9CA3AF, faint #6B7280.
- Accent emerald #10B981 (lighter #34D399). Text on emerald is #04140E. Amber #FBBF24 for warnings and Pro offers. Red #EF4444 for overspent or overdrawn. Sky blue #38BDF8 for forward-looking hints.
- Font: Inter 400/500/600/700. Money amounts use tabular figures. Card titles 14 to 15pt semibold, card amounts 28pt bold, labels 12 to 13pt.
- Icons: Lucide, 1.5 to 2px stroke.
- Device: iPhone 15 (393 x 852 pt). Status bar showing 9:41, Dynamic Island.
- Header bar under the status bar: "STASH AI" wordmark on the left (bold, all caps, wide letter-spacing, white) and an emerald outline calendar icon on the right.
- Bottom tab bar on #111827: Dashboard (LayoutDashboard icon, active, emerald), Goals (Target icon), Chat (MessageSquare icon), Profile (User icon). Inactive items grey #666666. Labels under the icons.
- Safe-to-spend ring: a 210pt circle with a 12pt stroke and a gradient that drains as money is used. Healthy: #0B8C63 to #34D8A4, amount text #10B981. Warning (under 40% left): #B45309 to #FBBF24. Low (under 15% left): #7F1D1D to #EF4444. The amount sits large in the middle, with a small caption above and below it.
- Floating "Add expense" button: bottom right, 20pt from the edge, 30pt above the tab bar, a 56pt-tall pill with emerald fill, a black plus icon and the label "Add expense" (16pt bold, #04140E). The page has enough bottom padding that it never covers the last row.
- Quiet rows and tips: #1F2937, radius 16, min height 56, title 15pt white, detail 13pt muted, an emerald action written as text (not a button), and an X in the top right when it can be dismissed.

=== THE PERSON AND HER DATA (use exactly these numbers) ===
- Maya, 19, second year at the University of Leeds. Currency GBP. Bank: Monzo. Free user (no Pro). Today is Wednesday 8 October.
- Wallet (Monzo): £642.18. Savings pots: £150.00. No debt. Total including savings: £792.18.
- Monthly budget: £480.00. Weekly budget: £120.00 (weeks run Monday to Sunday).
- Goals: "Ibiza with the girls" 🏝️ £190 of £500 (38%), her top goal. "New laptop" 💻 £120 of £900 (13%).
- Logging streak: 4 days.
- Recent spending: Tesco Express −£6.40 (today), Pret A Manger −£3.50 (today), Uber −£8.90 (yesterday).
- Subscriptions: 3 active, about £27.97 a month: Spotify Premium Student £5.99, Netflix Standard £12.99, Amazon Prime Student £8.99. Next payment: Netflix £12.99 on Sunday 12 October.
- Split bills: Jess owes her £14.50. Friends: 3.
- Shopping lists: 1 active list.
- Daily tip text: "Food out is your biggest spend this week at £18. Swapping two Pret lunches for a meal deal keeps Ibiza on track."
- Pro banner (free user whose free Pro has ended): title "Your free Pro has ended", body "Your data is all still here. Atlas is back to 5 messages a day and the forecast is locked until you keep Pro.", amber filled button "Keep Pro", X to dismiss.

=== THIS SESSION: DIRECTION "A · TIDY" ===
Idea: keep today's layout and order so nobody loses their place, but remove duplicates, fix confusing labels, and let only one optional card ask for attention at a time. This is the smallest, safest change.

Top to bottom:

1. Status spot (0 or 1 optional item, top of the page). BUSY: only the Pro banner (its amber "Keep Pro" is the one allowed filled button besides Add expense). Nothing else goes here; "Reminders are off" is no longer a banner (it becomes a suggestion, see 7).
2. Plan Pro card, NEW only (it's the only Pro ask in that state): "Keep your plan current with Pro", outlined emerald "See plans", X. Hidden whenever the Pro banner shows.
3. Hero card, as today but:
   - Top row: sliders icon (left), title "Weekly Safe to Spend" (BUSY, CALM) or "Daily Safe to Spend" (NEW, RUNWAY), amber "🔥 4" streak chip (not NEW), eye icon. The reports button is removed (the "Spending review & swaps" chip opens the same screen).
   - Ring: BUSY and CALM caption above "Left this week", amount, below "of £120.00/week". NEW: "£17.14" with "a day until 12 Nov" underneath (no repeated number). RUNWAY: "£19.17" with "a day until 12 Jan".
   - One pill under the ring with a chevron: BUSY "About £4.32 a day until Sunday" (red dot), CALM "About £16.84 a day until Sunday" (green dot). NEW: grey row "Improve your plan ›".
   - Footnote (BUSY, CALM, RUNWAY): "Holding £12.00 for your goals until payday".
   - Wallet box: "Monzo  £642.18" with a pencil, "Locked in Pots  £150.00", "Total, incl. savings & debt  £792.18". NEW: "Monzo  £600.00" with the pencil.
4. Daily tip card, renamed "Today's tip" (sparkle icon). No streak pill (the streak lives in the hero only). The tip text, thumbs up/down, and a chevron in place of "Tap for weekly recap". No "Upgrade to Pro" line while the Pro banner is showing. NEW: "Log a few expenses and I'll give you a useful first read."
5. Runway card as today (everyone sees it). No runway: "Loan just landed? Make it last until the next one", "Tell us how much you have and when it needs to last until...", outlined "Start a stretch". RUNWAY: progress bar at 19%, "Day 18 of 96", "78 days left", "Left to spend £1,495.40 ›".
6. Shortcut chips (same style as today): "Spending review & swaps", "Money dates", "Split with housemates", "Student support".
7. Next-step slot: at most ONE suggestion card, in the same place the automatic cards sit today. A single priority list picks it: (1) "Tell us how money reaches you", (2) plan reality check, (3) friend request, (4) reminders off, (5) Home Screen widget tip. Its actions are outlined buttons or text links, never filled.
   - BUSY: the income question wins: "Tell us how money reaches you" / "Stash assumes a monthly paycheck until you tell us. It takes 10 seconds." / outlined emerald "Answer now" / X. Next to the frame, add a small annotation: "Waiting their turn: plan reality check, friend request, reminders off, widget tip". The Friends tile shows a red "1" badge so the request isn't lost.
   - NEW, CALM, RUNWAY: the slot is empty. Draw nothing and leave no gap.
8. Goal group (not NEW): Top goal card as today, but its button is OUTLINED (emerald border and text) and says "Add to goal". Then the row "Shopping lists · 1 active list ›". NEW: "Shopping lists ›".
9. "Your money" title with three small pills: "Add income" (wallet icon), "Scan statement" (upload icon), "Debt" (plus icon). The Runway and Daily Scan pills are gone (Runway has its card; Daily Scan is inside Add expense as "Scan bank app").
10. Tile grid, same tiles as today, but:
   - No hint lines ("Tap to edit", "Tap to view", "View accounts", "Tap to create"); the chevron or pencil already says it.
   - The Goals tile is hidden while the Top goal card shows. In NEW (no top goal) it shows as "Goals · No goals yet ›".
   - NEW: the Budget tile says "Not set" instead of £0.00.
   - BUSY: the Friends tile has a red "1" badge.
11. The floating "Add expense" button: the only filled green button on the page.

CAN'T LOAD: the offline page, with friendlier copy: WifiOff icon, "You're offline", "Your numbers will come back when you reconnect. You can still add an expense: it saves now and syncs later.", grey text "Try again", and the floating Add expense button.

Changes from today, for your annotation: one optional status item at a time; one suggestion card at a time; Add money renamed Add income; the goal button is outlined and says Add to goal; Daily Scan, Runway pill and Reports icon removed; one streak instead of two; "Tap to ..." lines removed; Goals tile hidden while the Top goal card shows; no repeated daily number; "AI Whisper" renamed "Today's tip"; at most one Pro ask on screen.

=== THE FIVE STATES (draw every state as its own phone frame) ===
1. NEW: she signed up an hour ago. In onboarding she said she has £600 that needs to last until her next loan payment on 12 November (35 days), so her plan gives £17.14 a day. Nothing logged yet. No goals, no pots, no subscriptions, no friends, no split bills, no shopping lists. Her first days are "quiet": no tips except ones the number depends on. Her wallet shows £600.00.
2. BUSY: three weeks in, free user, all the data above, but she has overspent: £21.60 left this week of £120.00 (ring in the low, red tone), "About £4.32 a day until Sunday". Everything that can ask for attention is eligible at the same time: the Pro banner, notifications turned off ("Reminders are off"), the Home Screen widget tip, a friend request from Sam Okafor, the plan reality check ("Your plan says £120/week. Reality says £165.", 3 days in a row over), and the one-time question "Tell us how money reaches you" (she never answered it). This state shows how the design copes with competing asks.
3. CALM: the everyday state. All the data above, £84.20 left this week of £120.00 (healthy tone), "About £16.84 a day until Sunday". Nothing is asking for attention unless this direction decides to show it.
4. STUDENT RUNWAY: like CALM, but she has started "Make your money last" for her loan: £1,840 to last until 12 January. Today's amount: £19.17 a day. Day 18 of 96, 78 days left, £1,495.40 left to spend. When a runway is active, the hero number is the runway's daily amount.
5. CAN'T LOAD: she's offline and the dashboard can't load. She must still be able to add an expense (it saves offline and syncs later). Never show a misleading £0.

=== HOW TO PRESENT IT ===
- One canvas with a row of five phone frames, left to right in the state order above. Caption each "<direction name> · <state name>".
- Draw each frame at full scroll length (the whole Home, top to bottom, nothing cut off). Mark the bottom of the first screen with a thin dashed line and a small label "end of first screen" at 852pt, so I can see what's visible without scrolling. Pin the tab bar and the floating Add expense button to the bottom of the first screen.
- Add a sixth frame: the expense sheet that opens from Add expense, over a dimmed Home. Big amount "£0" at the top with the number pad up, two small cards above the amount, "Scan bank app" (phone icon) and "Scan receipt" (receipt icon), rows "Category · Food ›" and "Pay from · Monzo ›", and one filled emerald "Save expense" button at the bottom. This sheet is the same in every direction.
- If the tool supports it, make the frames clickable: Add expense opens the sheet, and tapping an X removes that card and leaves no gap.
- Under the frames, add a short "What changed from today" list for this direction, and for the BUSY frame a count of: cards on screen, filled buttons, and money figures above the fold.
- Make it as real as an App Store screenshot: real copy, real numbers, real icons. No lorem ipsum, no grey placeholder boxes.
```

---

## Session 2 · B · Focused

```text
Design a high-fidelity set of iPhone mockups for the Home screen of the Stash AI app. This session is the direction called "B · Focused": Tidy plus a much simpler hero and a runway card only when it's useful. Read everything below before you start, and follow it exactly.

=== ABOUT STASH ===
Stash AI is an iPhone money app for UK university students (18 to 22, living on student loans, part-time work or money from family). Home (the "Dashboard" tab) has two jobs: (1) answer "how much can I safely spend?" and (2) get people to log what they spend, using the "Add expense" button. Most new users never log anything, and testers say Home feels like "too much going on". We are redesigning Home. I'm running several directions in separate sessions and will compare them side by side, so every direction uses the same person, the same numbers and the same states.

=== RULES EVERY FRAME MUST FOLLOW ===
1. Show only what the user needs to decide the next thing.
2. One main action: "Add expense". It is the only filled green button on Home. (The one allowed exception is the amber "Keep Pro" button on the Pro banner.)
3. Things you can tap look tappable (rows end in a chevron ›). Nothing else does. Never write "Tap to ...".
4. Plain words, no jargon. Every amount says what period it covers ("left this week", "a day until Sunday").
5. Delete before you add.
6. Never hide errors, money risks, prices, expiry dates, or what happens when something expires, just to make the screen shorter.
7. No new features. Everything shown must already exist in the app.

=== VISUAL STYLE (match the real app) ===
- Dark UI. Page background #111827. Cards #1F2937, 1px borders #374151 where a card needs an edge, corner radius 16 (the hero card 20), card padding 16 to 20, page side padding 20, 12 to 16pt between cards.
- Text colours: primary #FFFFFF, secondary #E5E7EB, muted #9CA3AF, faint #6B7280.
- Accent emerald #10B981 (lighter #34D399). Text on emerald is #04140E. Amber #FBBF24 for warnings and Pro offers. Red #EF4444 for overspent or overdrawn. Sky blue #38BDF8 for forward-looking hints.
- Font: Inter 400/500/600/700. Money amounts use tabular figures. Card titles 14 to 15pt semibold, card amounts 28pt bold, labels 12 to 13pt.
- Icons: Lucide, 1.5 to 2px stroke.
- Device: iPhone 15 (393 x 852 pt). Status bar showing 9:41, Dynamic Island.
- Header bar under the status bar: "STASH AI" wordmark on the left (bold, all caps, wide letter-spacing, white) and an emerald outline calendar icon on the right.
- Bottom tab bar on #111827: Dashboard (LayoutDashboard icon, active, emerald), Goals (Target icon), Chat (MessageSquare icon), Profile (User icon). Inactive items grey #666666. Labels under the icons.
- Safe-to-spend ring: a 210pt circle with a 12pt stroke and a gradient that drains as money is used. Healthy: #0B8C63 to #34D8A4, amount text #10B981. Warning (under 40% left): #B45309 to #FBBF24. Low (under 15% left): #7F1D1D to #EF4444. The amount sits large in the middle, with a small caption above and below it.
- Floating "Add expense" button: bottom right, 20pt from the edge, 30pt above the tab bar, a 56pt-tall pill with emerald fill, a black plus icon and the label "Add expense" (16pt bold, #04140E). The page has enough bottom padding that it never covers the last row.
- Quiet rows and tips: #1F2937, radius 16, min height 56, title 15pt white, detail 13pt muted, an emerald action written as text (not a button), and an X in the top right when it can be dismissed.

=== THE PERSON AND HER DATA (use exactly these numbers) ===
- Maya, 19, second year at the University of Leeds. Currency GBP. Bank: Monzo. Free user (no Pro). Today is Wednesday 8 October.
- Wallet (Monzo): £642.18. Savings pots: £150.00. No debt. Total including savings: £792.18.
- Monthly budget: £480.00. Weekly budget: £120.00 (weeks run Monday to Sunday).
- Goals: "Ibiza with the girls" 🏝️ £190 of £500 (38%), her top goal. "New laptop" 💻 £120 of £900 (13%).
- Logging streak: 4 days.
- Recent spending: Tesco Express −£6.40 (today), Pret A Manger −£3.50 (today), Uber −£8.90 (yesterday).
- Subscriptions: 3 active, about £27.97 a month: Spotify Premium Student £5.99, Netflix Standard £12.99, Amazon Prime Student £8.99. Next payment: Netflix £12.99 on Sunday 12 October.
- Split bills: Jess owes her £14.50. Friends: 3.
- Shopping lists: 1 active list.
- Daily tip text: "Food out is your biggest spend this week at £18. Swapping two Pret lunches for a meal deal keeps Ibiza on track."
- Pro banner (free user whose free Pro has ended): title "Your free Pro has ended", body "Your data is all still here. Atlas is back to 5 messages a day and the forecast is locked until you keep Pro.", amber filled button "Keep Pro", X to dismiss.

=== THIS SESSION: DIRECTION "B · FOCUSED" ===
Idea: everything from "Tidy", plus a hero cut down to four things (the number, its period, one line, the wallet balance), and the runway card only when it's useful. The money answer should be unmistakable at a glance.

Top to bottom:

1. Status spot (0 or 1 optional item). BUSY: the Pro banner only (amber "Keep Pro" is the one allowed filled button besides Add expense).
2. Plan Pro card, NEW only: "Keep your plan current with Pro", outlined emerald "See plans", X. Hidden whenever the Pro banner shows.
3. Hero card, trimmed:
   - Top row: sliders icon (left, Customize dashboard); a small amber chip "🔥 4 days" (not NEW); eye icon (right). No title text: the caption on the ring names the number. No reports button.
   - Ring. BUSY and CALM: small caption above "Left this week", the amount, caption below "of £120.00". NEW: caption above "Today", "£17.14", below "a day until 12 Nov". RUNWAY: caption above "Today", "£19.17", below "a day until 12 Jan".
   - ONE line under the ring, as a pill with a chevron that opens "Why this number": BUSY "About £4.32 a day until Sunday" (red dot), CALM "About £16.84 a day until Sunday" (green dot), RUNWAY "Why this number ›". NEW: grey row "Improve your plan ›".
   - Wallet: a single row "Monzo  £642.18" with a pencil (it updates the balance). NEW: "Monzo  £600.00". Pots, the total and the goal footnote are no longer in the hero (total and pots live under "Your money"; the goal hold is explained in "Why this number").
4. Daily tip card "Today's tip" (sparkle icon), tip text, thumbs up/down, chevron. No streak pill. No "Upgrade to Pro" line while the Pro banner shows. NEW: "Log a few expenses and I'll give you a useful first read."
5. Runway:
   - RUNWAY state: a card directly under the hero: label "Make your money last", a thin progress bar at 19%, "Day 18 of 96" and "78 days left", "£1,495.40 left to spend ›".
   - No runway (NEW, BUSY, CALM): no permanent card. Setting one up becomes a suggestion that competes for the next-step slot (see 6).
6. Next-step slot: at most ONE suggestion card, placed straight after the daily tip. Priority: (1) "Tell us how money reaches you", (2) plan reality check, (3) "Make your money last" setup (for students or people with no income who haven't got a runway), (4) friend request, (5) reminders off, (6) Home Screen widget tip. Actions are outlined buttons or text, never filled. Every card has an X.
   - NEW: "Loan just landed? Make it last until the next one" / "Tell us how much you have and when it needs to last. We'll give you a daily amount." / outlined emerald "Start" / X.
   - BUSY: the income question wins: "Tell us how money reaches you" / "Stash assumes a monthly paycheck until you tell us. It takes 10 seconds." / outlined "Answer now" / X. Annotation next to the frame: "Waiting their turn: plan reality check, runway setup, friend request, reminders off, widget tip". The Friends tile shows a red "1" badge.
   - CALM: the runway setup card (same as NEW).
   - RUNWAY: empty. No gap.
7. Shortcut chips: "Spending review & swaps", "Make money last", "Money dates", "Split with housemates", "Student support".
8. Goal group (not NEW): Top goal card with an OUTLINED "Add to goal" button, then "Shopping lists · 1 active list ›". NEW: "Shopping lists ›".
9. "Your money" title with three small pills: "Add income", "Scan statement", "Debt".
10. Tile grid without hint lines: Budget "£480.00 Monthly" (pencil), Total Balance "£792.18", detail "Monzo £642.18 + pots £150.00" (chevron), In Pots "£150.00", Activity, Subscriptions with "See all bills & subscriptions ›", Split Bills, Friends (BUSY: red "1"). The Goals tile is hidden while the Top goal card shows. NEW: Budget "Not set", Total Balance "£600.00", Goals "No goals yet ›", Activity "Nothing logged yet", Subscriptions "None yet", Split Bills "No one owes anything", Friends "Add a friend".
11. The floating "Add expense" button, the only filled green button.

CAN'T LOAD: the hero stays in place but says "We couldn't work out your number" / "You're offline. Your numbers come back when you reconnect." with a text button "Try again" (no amount, no ring gradient, no £0). Under it, one muted line: "You can still add an expense. It saves now and syncs later." Everything else is hidden. Floating Add expense stays.

Extra frames for this session (put them after the six frames):
- "Why this number" sheet (from CALM): a bottom sheet titled "Left this week £84.20", subtitle "About £16.84 a day until Sunday", then "How this week adds up": "Weekly budget £120.00", "Spent so far −£35.80", "Left this week £84.20"; a second group "Held for your goals £12.00 until payday" and "Upcoming: Netflix £12.99 on Sunday"; a link "Ask Atlas about this ›"; an outlined "Close" button.
- Hero title test: two cropped first-screen frames of CALM side by side, labelled "Title option 1: no title" (as above) and "Title option 2: 'Weekly Safe to Spend' above the ring".
- Large text check: CALM, first screen only, at the largest iOS accessibility text size. Nothing may be cut off; chips scroll; the number may wrap.

Changes from today, for your annotation: everything in Tidy (one status item, one suggestion, Add income, outlined Add to goal, no Daily Scan, Runway pill or Reports icon, one streak, no "Tap to ..." lines, no repeated daily number, "Today's tip"), plus: the hero shows only the number, its period, one line and the wallet balance; pots, total and the goal footnote move out of the hero; no permanent runway setup card (it's a dismissible suggestion for students, and a chip); the next-step slot sits right after the tip.

=== THE FIVE STATES (draw every state as its own phone frame) ===
1. NEW: she signed up an hour ago. In onboarding she said she has £600 that needs to last until her next loan payment on 12 November (35 days), so her plan gives £17.14 a day. Nothing logged yet. No goals, no pots, no subscriptions, no friends, no split bills, no shopping lists. Her first days are "quiet": no tips except ones the number depends on. Her wallet shows £600.00.
2. BUSY: three weeks in, free user, all the data above, but she has overspent: £21.60 left this week of £120.00 (ring in the low, red tone), "About £4.32 a day until Sunday". Everything that can ask for attention is eligible at the same time: the Pro banner, notifications turned off ("Reminders are off"), the Home Screen widget tip, a friend request from Sam Okafor, the plan reality check ("Your plan says £120/week. Reality says £165.", 3 days in a row over), and the one-time question "Tell us how money reaches you" (she never answered it). This state shows how the design copes with competing asks.
3. CALM: the everyday state. All the data above, £84.20 left this week of £120.00 (healthy tone), "About £16.84 a day until Sunday". Nothing is asking for attention unless this direction decides to show it.
4. STUDENT RUNWAY: like CALM, but she has started "Make your money last" for her loan: £1,840 to last until 12 January. Today's amount: £19.17 a day. Day 18 of 96, 78 days left, £1,495.40 left to spend. When a runway is active, the hero number is the runway's daily amount.
5. CAN'T LOAD: she's offline and the dashboard can't load. She must still be able to add an expense (it saves offline and syncs later). Never show a misleading £0.

=== HOW TO PRESENT IT ===
- One canvas with a row of five phone frames, left to right in the state order above. Caption each "<direction name> · <state name>".
- Draw each frame at full scroll length (the whole Home, top to bottom, nothing cut off). Mark the bottom of the first screen with a thin dashed line and a small label "end of first screen" at 852pt, so I can see what's visible without scrolling. Pin the tab bar and the floating Add expense button to the bottom of the first screen.
- Add a sixth frame: the expense sheet that opens from Add expense, over a dimmed Home. Big amount "£0" at the top with the number pad up, two small cards above the amount, "Scan bank app" (phone icon) and "Scan receipt" (receipt icon), rows "Category · Food ›" and "Pay from · Monzo ›", and one filled emerald "Save expense" button at the bottom. This sheet is the same in every direction.
- If the tool supports it, make the frames clickable: Add expense opens the sheet, and tapping an X removes that card and leaves no gap.
- Under the frames, add a short "What changed from today" list for this direction, and for the BUSY frame a count of: cards on screen, filled buttons, and money figures above the fold.
- Make it as real as an App Store screenshot: real copy, real numbers, real icons. No lorem ipsum, no grey placeholder boxes.
```

---

## Session 3 · C · Calm

```text
Design a high-fidelity set of iPhone mockups for the Home screen of the Stash AI app. This session is the direction called "C · Calm": Focused plus a one-line daily tip and the tile grid turned into a short grouped list. Read everything below before you start, and follow it exactly.

=== ABOUT STASH ===
Stash AI is an iPhone money app for UK university students (18 to 22, living on student loans, part-time work or money from family). Home (the "Dashboard" tab) has two jobs: (1) answer "how much can I safely spend?" and (2) get people to log what they spend, using the "Add expense" button. Most new users never log anything, and testers say Home feels like "too much going on". We are redesigning Home. I'm running several directions in separate sessions and will compare them side by side, so every direction uses the same person, the same numbers and the same states.

=== RULES EVERY FRAME MUST FOLLOW ===
1. Show only what the user needs to decide the next thing.
2. One main action: "Add expense". It is the only filled green button on Home. (The one allowed exception is the amber "Keep Pro" button on the Pro banner.)
3. Things you can tap look tappable (rows end in a chevron ›). Nothing else does. Never write "Tap to ...".
4. Plain words, no jargon. Every amount says what period it covers ("left this week", "a day until Sunday").
5. Delete before you add.
6. Never hide errors, money risks, prices, expiry dates, or what happens when something expires, just to make the screen shorter.
7. No new features. Everything shown must already exist in the app.

=== VISUAL STYLE (match the real app) ===
- Dark UI. Page background #111827. Cards #1F2937, 1px borders #374151 where a card needs an edge, corner radius 16 (the hero card 20), card padding 16 to 20, page side padding 20, 12 to 16pt between cards.
- Text colours: primary #FFFFFF, secondary #E5E7EB, muted #9CA3AF, faint #6B7280.
- Accent emerald #10B981 (lighter #34D399). Text on emerald is #04140E. Amber #FBBF24 for warnings and Pro offers. Red #EF4444 for overspent or overdrawn. Sky blue #38BDF8 for forward-looking hints.
- Font: Inter 400/500/600/700. Money amounts use tabular figures. Card titles 14 to 15pt semibold, card amounts 28pt bold, labels 12 to 13pt.
- Icons: Lucide, 1.5 to 2px stroke.
- Device: iPhone 15 (393 x 852 pt). Status bar showing 9:41, Dynamic Island.
- Header bar under the status bar: "STASH AI" wordmark on the left (bold, all caps, wide letter-spacing, white) and an emerald outline calendar icon on the right.
- Bottom tab bar on #111827: Dashboard (LayoutDashboard icon, active, emerald), Goals (Target icon), Chat (MessageSquare icon), Profile (User icon). Inactive items grey #666666. Labels under the icons.
- Safe-to-spend ring: a 210pt circle with a 12pt stroke and a gradient that drains as money is used. Healthy: #0B8C63 to #34D8A4, amount text #10B981. Warning (under 40% left): #B45309 to #FBBF24. Low (under 15% left): #7F1D1D to #EF4444. The amount sits large in the middle, with a small caption above and below it.
- Floating "Add expense" button: bottom right, 20pt from the edge, 30pt above the tab bar, a 56pt-tall pill with emerald fill, a black plus icon and the label "Add expense" (16pt bold, #04140E). The page has enough bottom padding that it never covers the last row.
- Quiet rows and tips: #1F2937, radius 16, min height 56, title 15pt white, detail 13pt muted, an emerald action written as text (not a button), and an X in the top right when it can be dismissed.

=== THE PERSON AND HER DATA (use exactly these numbers) ===
- Maya, 19, second year at the University of Leeds. Currency GBP. Bank: Monzo. Free user (no Pro). Today is Wednesday 8 October.
- Wallet (Monzo): £642.18. Savings pots: £150.00. No debt. Total including savings: £792.18.
- Monthly budget: £480.00. Weekly budget: £120.00 (weeks run Monday to Sunday).
- Goals: "Ibiza with the girls" 🏝️ £190 of £500 (38%), her top goal. "New laptop" 💻 £120 of £900 (13%).
- Logging streak: 4 days.
- Recent spending: Tesco Express −£6.40 (today), Pret A Manger −£3.50 (today), Uber −£8.90 (yesterday).
- Subscriptions: 3 active, about £27.97 a month: Spotify Premium Student £5.99, Netflix Standard £12.99, Amazon Prime Student £8.99. Next payment: Netflix £12.99 on Sunday 12 October.
- Split bills: Jess owes her £14.50. Friends: 3.
- Shopping lists: 1 active list.
- Daily tip text: "Food out is your biggest spend this week at £18. Swapping two Pret lunches for a meal deal keeps Ibiza on track."
- Pro banner (free user whose free Pro has ended): title "Your free Pro has ended", body "Your data is all still here. Atlas is back to 5 messages a day and the forecast is locked until you keep Pro.", amber filled button "Keep Pro", X to dismiss.

=== THIS SESSION: DIRECTION "C · CALM" ===
Idea: everything from "Focused", plus the daily tip shrinks to one line under the hero, and the tile grid becomes a short grouped list. The calmest version: one number, one action, then a tidy list of your stuff.

Top to bottom:

1. Status spot (0 or 1 optional item). BUSY: the Pro banner only.
2. Plan Pro card, NEW only: "Keep your plan current with Pro", outlined emerald "See plans", X. Hidden whenever the Pro banner shows.
3. Hero card, exactly as in Focused:
   - Top row: sliders icon (left), amber "🔥 4 days" chip (not NEW), eye icon (right). No title, no reports button.
   - Ring. BUSY and CALM: "Left this week" / amount / "of £120.00". NEW: "Today" / "£17.14" / "a day until 12 Nov". RUNWAY: "Today" / "£19.17" / "a day until 12 Jan".
   - One line under the ring (pill with chevron, opens "Why this number"): BUSY "About £4.32 a day until Sunday" (red dot), CALM "About £16.84 a day until Sunday" (green dot), RUNWAY "Why this number ›", NEW grey "Improve your plan ›".
   - Wallet: one row "Monzo  £642.18" with a pencil. NEW "Monzo  £600.00".
4. Daily tip as ONE line directly under the hero card, not a card: sparkle icon + "Today's tip: food out is your biggest spend this week ›" (one line, truncates with an ellipsis; tapping opens the full tip). NEW: "Today's tip: add your first expense and I'll start reading your spending ›".
5. Runway: RUNWAY state shows the card under the tip line: "Make your money last", progress bar at 19%, "Day 18 of 96", "78 days left", "£1,495.40 left to spend ›". No permanent card without a runway.
6. Next-step slot (0 or 1 card, actions outlined or text, X on each), straight after the tip line or runway card. Priority: (1) income question, (2) plan reality check, (3) "Make your money last" setup for students without a runway, (4) friend request, (5) reminders off, (6) widget tip.
   - NEW and CALM: "Loan just landed? Make it last until the next one" / "Tell us how much you have and when it needs to last. We'll give you a daily amount." / outlined "Start" / X.
   - BUSY: "Tell us how money reaches you" / "Stash assumes a monthly paycheck until you tell us. It takes 10 seconds." / outlined "Answer now" / X, with the annotation "Waiting their turn: plan reality check, runway setup, friend request, reminders off, widget tip".
   - RUNWAY: empty.
7. Shortcut chips: "Spending review & swaps", "Make money last", "Money dates", "Split with housemates", "Student support".
8. Goal group (not NEW): Top goal card with an outlined "Add to goal" button, then "Shopping lists · 1 active list ›".
9. "Your money" title with three small pills ("Add income", "Scan statement", "Debt"), then grouped rows instead of tiles. Rows use the quiet-row style: label on the left (15pt white), value on the right, a 13pt muted detail line under the label, chevron. Small muted group labels above each group, 8pt between rows:
   - What you have: "Total balance  £792.18 ›", detail "Monzo £642.18 · Pots £150.00"
   - What's planned: "Monthly budget  £480.00 ›"; "Bills & subscriptions  £27.97 a month ›", detail "Next: Netflix £12.99 on Sun 12 Oct"
   - What happened: "Recent activity ›", detail "Tesco Express −£6.40 · Pret A Manger −£3.50"
   - People: "Split bills ›", detail "Jess owes you £14.50"; "Friends  3 ›" (BUSY: a red "1 request" badge on this row)
   - NEW: "Total balance £600.00", "Monthly budget · Not set", "Goals · Set your first goal ›" (in What's planned), "Bills & subscriptions · None yet", "Recent activity · Nothing logged yet", "Split bills · No one owes anything", "Friends · Add a friend".
10. The floating "Add expense" button, the only filled green button.

CAN'T LOAD: as in Focused. The hero says "We couldn't work out your number" / "You're offline. Your numbers come back when you reconnect." / text button "Try again" (no amount, no £0), one muted line "You can still add an expense. It saves now and syncs later.", the rest hidden, floating Add expense.

Extra frames for this session (after the six frames):
- Full tip: the sheet that opens from the one-line tip, with the whole tip text, thumbs up/down, and "Ask Atlas about this ›".
- Grid vs rows: two cropped frames of CALM's "Your money" area side by side, labelled "Tiles (Focused)" and "Rows (Calm)", drawn at the same width so I can compare how fast each scans.
- Large text check: CALM, first screen only, at the largest iOS accessibility text size.

Changes from today, for your annotation: everything in Focused, plus: the daily tip is one line under the hero; the "Your money" tiles become four short groups of rows (What you have, What's planned, What happened, People); the empty states are one-line row values instead of empty tiles.

=== THE FIVE STATES (draw every state as its own phone frame) ===
1. NEW: she signed up an hour ago. In onboarding she said she has £600 that needs to last until her next loan payment on 12 November (35 days), so her plan gives £17.14 a day. Nothing logged yet. No goals, no pots, no subscriptions, no friends, no split bills, no shopping lists. Her first days are "quiet": no tips except ones the number depends on. Her wallet shows £600.00.
2. BUSY: three weeks in, free user, all the data above, but she has overspent: £21.60 left this week of £120.00 (ring in the low, red tone), "About £4.32 a day until Sunday". Everything that can ask for attention is eligible at the same time: the Pro banner, notifications turned off ("Reminders are off"), the Home Screen widget tip, a friend request from Sam Okafor, the plan reality check ("Your plan says £120/week. Reality says £165.", 3 days in a row over), and the one-time question "Tell us how money reaches you" (she never answered it). This state shows how the design copes with competing asks.
3. CALM: the everyday state. All the data above, £84.20 left this week of £120.00 (healthy tone), "About £16.84 a day until Sunday". Nothing is asking for attention unless this direction decides to show it.
4. STUDENT RUNWAY: like CALM, but she has started "Make your money last" for her loan: £1,840 to last until 12 January. Today's amount: £19.17 a day. Day 18 of 96, 78 days left, £1,495.40 left to spend. When a runway is active, the hero number is the runway's daily amount.
5. CAN'T LOAD: she's offline and the dashboard can't load. She must still be able to add an expense (it saves offline and syncs later). Never show a misleading £0.

=== HOW TO PRESENT IT ===
- One canvas with a row of five phone frames, left to right in the state order above. Caption each "<direction name> · <state name>".
- Draw each frame at full scroll length (the whole Home, top to bottom, nothing cut off). Mark the bottom of the first screen with a thin dashed line and a small label "end of first screen" at 852pt, so I can see what's visible without scrolling. Pin the tab bar and the floating Add expense button to the bottom of the first screen.
- Add a sixth frame: the expense sheet that opens from Add expense, over a dimmed Home. Big amount "£0" at the top with the number pad up, two small cards above the amount, "Scan bank app" (phone icon) and "Scan receipt" (receipt icon), rows "Category · Food ›" and "Pay from · Monzo ›", and one filled emerald "Save expense" button at the bottom. This sheet is the same in every direction.
- If the tool supports it, make the frames clickable: Add expense opens the sheet, and tapping an X removes that card and leaves no gap.
- Under the frames, add a short "What changed from today" list for this direction, and for the BUSY frame a count of: cards on screen, filled buttons, and money figures above the fold.
- Make it as real as an App Store screenshot: real copy, real numbers, real icons. No lorem ipsum, no grey placeholder boxes.
```

---

## Session 4 · Runway options

```text
Design a high-fidelity comparison board of iPhone mockups for one decision on the Home screen of the Stash AI app: how the "Make your money last" (runway) card should behave. Read everything below before you start, and follow it exactly.

=== ABOUT STASH ===
Stash AI is an iPhone money app for UK university students (18 to 22, living on student loans, part-time work or money from family). Home (the "Dashboard" tab) has two jobs: (1) answer "how much can I safely spend?" and (2) get people to log what they spend, using the "Add expense" button. Most new users never log anything, and testers say Home feels like "too much going on". We are redesigning Home. I'm running several directions in separate sessions and will compare them side by side, so every direction uses the same person, the same numbers and the same states.

=== RULES EVERY FRAME MUST FOLLOW ===
1. Show only what the user needs to decide the next thing.
2. One main action: "Add expense". It is the only filled green button on Home. (The one allowed exception is the amber "Keep Pro" button on the Pro banner.)
3. Things you can tap look tappable (rows end in a chevron ›). Nothing else does. Never write "Tap to ...".
4. Plain words, no jargon. Every amount says what period it covers ("left this week", "a day until Sunday").
5. Delete before you add.
6. Never hide errors, money risks, prices, expiry dates, or what happens when something expires, just to make the screen shorter.
7. No new features. Everything shown must already exist in the app.

=== VISUAL STYLE (match the real app) ===
- Dark UI. Page background #111827. Cards #1F2937, 1px borders #374151 where a card needs an edge, corner radius 16 (the hero card 20), card padding 16 to 20, page side padding 20, 12 to 16pt between cards.
- Text colours: primary #FFFFFF, secondary #E5E7EB, muted #9CA3AF, faint #6B7280.
- Accent emerald #10B981 (lighter #34D399). Text on emerald is #04140E. Amber #FBBF24 for warnings and Pro offers. Red #EF4444 for overspent or overdrawn. Sky blue #38BDF8 for forward-looking hints.
- Font: Inter 400/500/600/700. Money amounts use tabular figures. Card titles 14 to 15pt semibold, card amounts 28pt bold, labels 12 to 13pt.
- Icons: Lucide, 1.5 to 2px stroke.
- Device: iPhone 15 (393 x 852 pt). Status bar showing 9:41, Dynamic Island.
- Header bar under the status bar: "STASH AI" wordmark on the left (bold, all caps, wide letter-spacing, white) and an emerald outline calendar icon on the right.
- Bottom tab bar on #111827: Dashboard (LayoutDashboard icon, active, emerald), Goals (Target icon), Chat (MessageSquare icon), Profile (User icon). Inactive items grey #666666. Labels under the icons.
- Safe-to-spend ring: a 210pt circle with a 12pt stroke and a gradient that drains as money is used. Healthy: #0B8C63 to #34D8A4, amount text #10B981. Warning (under 40% left): #B45309 to #FBBF24. Low (under 15% left): #7F1D1D to #EF4444. The amount sits large in the middle, with a small caption above and below it.
- Floating "Add expense" button: bottom right, 20pt from the edge, 30pt above the tab bar, a 56pt-tall pill with emerald fill, a black plus icon and the label "Add expense" (16pt bold, #04140E). The page has enough bottom padding that it never covers the last row.
- Quiet rows and tips: #1F2937, radius 16, min height 56, title 15pt white, detail 13pt muted, an emerald action written as text (not a button), and an X in the top right when it can be dismissed.

=== THE PERSON AND HER DATA (use exactly these numbers) ===
- Maya, 19, second year at the University of Leeds. Currency GBP. Bank: Monzo. Free user (no Pro). Today is Wednesday 8 October.
- Wallet (Monzo): £642.18. Savings pots: £150.00. No debt. Total including savings: £792.18.
- Monthly budget: £480.00. Weekly budget: £120.00 (weeks run Monday to Sunday).
- Goals: "Ibiza with the girls" 🏝️ £190 of £500 (38%), her top goal. "New laptop" 💻 £120 of £900 (13%).
- Logging streak: 4 days.
- Recent spending: Tesco Express −£6.40 (today), Pret A Manger −£3.50 (today), Uber −£8.90 (yesterday).
- Subscriptions: 3 active, about £27.97 a month: Spotify Premium Student £5.99, Netflix Standard £12.99, Amazon Prime Student £8.99. Next payment: Netflix £12.99 on Sunday 12 October.
- Split bills: Jess owes her £14.50. Friends: 3.
- Shopping lists: 1 active list.
- Daily tip text: "Food out is your biggest spend this week at £18. Swapping two Pret lunches for a meal deal keeps Ibiza on track."
- Pro banner (free user whose free Pro has ended): title "Your free Pro has ended", body "Your data is all still here. Atlas is back to 5 messages a day and the forecast is locked until you keep Pro.", amber filled button "Keep Pro", X to dismiss.

=== THIS SESSION: "RUNWAY OPTIONS" (one decision, six ways) ===
"Make your money last" (internally "runway") gives a student a daily amount for a fixed pot of money that has to last until a date, for example a loan that has to last until the next one. Today a runway card sits permanently under the hero for everyone and can't be hidden. Without a runway it's a permanent setup card ("Loan just landed? Make it last until the next one" / "Start a stretch"). It's also the most-tapped labelled thing on Home. I need to decide how it should work, so draw these options side by side.

Draw FIRST-SCREEN frames only (the top 852pt: status bar, header, Home content, the floating Add expense button and the tab bar). For everything except the runway, use this simplified Home:
- Hero card: top row with a sliders icon (left), amber "🔥 4 days" chip, eye icon (right); ring with "Left this week" / "£84.20" / "of £120.00"; one pill under it "About £16.84 a day until Sunday ›"; one wallet row "Monzo  £642.18" with a pencil.
- Daily tip card "Today's tip" with the tip text and a chevron.
- Shortcut chips: "Spending review & swaps", "Money dates", "Split with housemates", "Student support" (+ "Make money last" where an option says so).
- Top goal card ("Ibiza with the girls", 38%, "£190.00 of £500.00", outlined "Add to goal").
- Floating "Add expense".

ROW 1: Maya has NO runway yet (CALM data, £84.20 left this week).
- 1a "Always there" (today): a permanent card directly under the hero: "Loan just landed? Make it last until the next one" / "Tell us how much you have and when it needs to last until..." / outlined "Start a stretch". No X.
- 1b "Suggestion": the same card, but as the one dismissible next-step suggestion (X in the corner, button "Start"), placed after the daily tip. Next to it, a second frame "1b after dismissing": the card is gone and a "Make money last" chip appears in the shortcut row.
- 1c "Chip only": no card at all; just the "Make money last" chip, second in the shortcut row.

ROW 2: runway ACTIVE (STUDENT RUNWAY data: £1,840 to last until 12 January; £19.17 a day today; day 18 of 96; 78 days left; £1,495.40 left to spend). The hero number is now the runway's daily amount.
- 2a "Card under the hero" (today): ring "Today" / "£19.17" / "a day until 12 Jan"; under the hero a card "Make your money last", progress bar at 19%, "Day 18 of 96", "78 days left", "£1,495.40 left to spend ›".
- 2b "One line in the hero": the same ring, but no separate card. The one line under the ring reads "78 days left · £1,495.40 to last until 12 Jan ›".
- 2c "Days lead": the hero leads with time instead of money: the ring shows days used (18 of 96) and the big number is "78 days", caption "of money left". The line under it reads "£19.17 a day until 12 Jan ›".

Captions: under each frame, one line saying what it's good at and one line saying what it risks. For example, 1a: "Can't be missed / a permanent ask for people who'll never use it". 2c: "Feels like a countdown, very clear for loans / the daily amount becomes secondary".

Layout: one canvas, two labelled rows, frames left to right as listed. Make it as real as an App Store screenshot.
```

---

## Session 5 · Card kit (optional, after you pick)

```text
Design a high-fidelity component sheet for the Stash AI iPhone app: every status and suggestion card that can appear on the Home screen, in one consistent style. Read everything below before you start, and follow it exactly.

=== ABOUT STASH ===
Stash AI is an iPhone money app for UK university students (18 to 22, living on student loans, part-time work or money from family). Home (the "Dashboard" tab) has two jobs: (1) answer "how much can I safely spend?" and (2) get people to log what they spend, using the "Add expense" button. Most new users never log anything, and testers say Home feels like "too much going on". We are redesigning Home. I'm running several directions in separate sessions and will compare them side by side, so every direction uses the same person, the same numbers and the same states.

=== RULES EVERY FRAME MUST FOLLOW ===
1. Show only what the user needs to decide the next thing.
2. One main action: "Add expense". It is the only filled green button on Home. (The one allowed exception is the amber "Keep Pro" button on the Pro banner.)
3. Things you can tap look tappable (rows end in a chevron ›). Nothing else does. Never write "Tap to ...".
4. Plain words, no jargon. Every amount says what period it covers ("left this week", "a day until Sunday").
5. Delete before you add.
6. Never hide errors, money risks, prices, expiry dates, or what happens when something expires, just to make the screen shorter.
7. No new features. Everything shown must already exist in the app.

=== VISUAL STYLE (match the real app) ===
- Dark UI. Page background #111827. Cards #1F2937, 1px borders #374151 where a card needs an edge, corner radius 16 (the hero card 20), card padding 16 to 20, page side padding 20, 12 to 16pt between cards.
- Text colours: primary #FFFFFF, secondary #E5E7EB, muted #9CA3AF, faint #6B7280.
- Accent emerald #10B981 (lighter #34D399). Text on emerald is #04140E. Amber #FBBF24 for warnings and Pro offers. Red #EF4444 for overspent or overdrawn. Sky blue #38BDF8 for forward-looking hints.
- Font: Inter 400/500/600/700. Money amounts use tabular figures. Card titles 14 to 15pt semibold, card amounts 28pt bold, labels 12 to 13pt.
- Icons: Lucide, 1.5 to 2px stroke.
- Device: iPhone 15 (393 x 852 pt). Status bar showing 9:41, Dynamic Island.
- Header bar under the status bar: "STASH AI" wordmark on the left (bold, all caps, wide letter-spacing, white) and an emerald outline calendar icon on the right.
- Bottom tab bar on #111827: Dashboard (LayoutDashboard icon, active, emerald), Goals (Target icon), Chat (MessageSquare icon), Profile (User icon). Inactive items grey #666666. Labels under the icons.
- Safe-to-spend ring: a 210pt circle with a 12pt stroke and a gradient that drains as money is used. Healthy: #0B8C63 to #34D8A4, amount text #10B981. Warning (under 40% left): #B45309 to #FBBF24. Low (under 15% left): #7F1D1D to #EF4444. The amount sits large in the middle, with a small caption above and below it.
- Floating "Add expense" button: bottom right, 20pt from the edge, 30pt above the tab bar, a 56pt-tall pill with emerald fill, a black plus icon and the label "Add expense" (16pt bold, #04140E). The page has enough bottom padding that it never covers the last row.
- Quiet rows and tips: #1F2937, radius 16, min height 56, title 15pt white, detail 13pt muted, an emerald action written as text (not a button), and an X in the top right when it can be dismissed.

=== THE PERSON AND HER DATA (use exactly these numbers) ===
- Maya, 19, second year at the University of Leeds. Currency GBP. Bank: Monzo. Free user (no Pro). Today is Wednesday 8 October.
- Wallet (Monzo): £642.18. Savings pots: £150.00. No debt. Total including savings: £792.18.
- Monthly budget: £480.00. Weekly budget: £120.00 (weeks run Monday to Sunday).
- Goals: "Ibiza with the girls" 🏝️ £190 of £500 (38%), her top goal. "New laptop" 💻 £120 of £900 (13%).
- Logging streak: 4 days.
- Recent spending: Tesco Express −£6.40 (today), Pret A Manger −£3.50 (today), Uber −£8.90 (yesterday).
- Subscriptions: 3 active, about £27.97 a month: Spotify Premium Student £5.99, Netflix Standard £12.99, Amazon Prime Student £8.99. Next payment: Netflix £12.99 on Sunday 12 October.
- Split bills: Jess owes her £14.50. Friends: 3.
- Shopping lists: 1 active list.
- Daily tip text: "Food out is your biggest spend this week at £18. Swapping two Pret lunches for a meal deal keeps Ibiza on track."
- Pro banner (free user whose free Pro has ended): title "Your free Pro has ended", body "Your data is all still here. Atlas is back to 5 messages a day and the forecast is locked until you keep Pro.", amber filled button "Keep Pro", X to dismiss.

=== THIS SESSION: "CARD KIT" (every status and suggestion card, one consistent style) ===
Context for this session: Home is getting two rules. (1) A status spot at the top shows at most one optional item; errors and money risks always show. (2) A next-step slot shows at most ONE suggestion card, chosen by a priority list; a dismissed card leaves the slot empty until the next app open. Only "Add expense" is a filled green button, so suggestion cards use outlined buttons or text actions. Design every card so they look like one family.

Draw each card as a component, 353pt wide (the phone width minus 20pt padding each side), on the dark page background, in two labelled groups. Use real copy (below is a draft; tighten the wording if it gets clearer, but keep the facts, prices and dates).

STATUS CARDS (top of Home):
1. Data failed: "We couldn't update your numbers" / "Pull down to try again. These numbers are from 9:12 this morning." / text action "Try again". Muted red or amber edge.
2. Card alert: "Your Barclaycard payment is due tomorrow" / "Pay at least £25.00 to avoid a late fee." / text action "View card ›" / X.
3. App update: "Update available" / "A new version of Stash AI is ready in the App Store." / outlined "Update now" / X.
4. Pro, ended: "Your free Pro has ended" / "Your data is all still here. Atlas is back to 5 messages a day and the forecast is locked until you keep Pro." / filled amber "Keep Pro" (the one allowed filled button besides Add expense) / X.
5. Pro, ending soon: "Your free Pro ends in 3 days" / "After that: Atlas drops to 5 messages a day and the forecast locks." / filled amber "Keep Pro" / X.

SUGGESTION CARDS (the next-step slot, in priority order; show the priority number small in a corner of each component):
1. "Tell us how money reaches you" / "Stash assumes a monthly paycheck until you tell us. It takes 10 seconds." / outlined "Answer now" / X.
2. Plan reality check: "Your plan says £120 a week. You've been spending about £165." / "3 days in a row. The plan is what's off, not you." / outlined "Make it realistic" · text "Not now".
3. Make your money last (students or people with no income, no runway yet): "Loan just landed? Make it last until the next one" / "Tell us how much you have and when it needs to last. We'll give you a daily amount." / outlined "Start" / X.
4. Friend request: Sam Okafor's avatar, "Sam Okafor wants to be friends" / outlined "Accept" · text "Ignore".
5. Student discount: "Your student discount needs renewing" / "Verify your student email again before 30 October to keep it." / text "Verify ›".
6. Spending running hot (Pro users): "Food out is up" / "On pace to spend £40 more than usual this month." / text "Review my budget" / X.
7. Budget rebalance (Pro users), as a single row: "Rebalance your budget · 3 changes ›".
8. Reminders off: "Reminders are off" / "Turn them on in Settings so Stash can remind you to log." / text "Open Settings" / X.
9. Home Screen widget: "Put this week's number on your Home Screen" / text "Show me how" / X.
10. Layout offer: "Try a layout made for students" / "Puts your goal and your runway first. You can undo it." / text "Try it" / X.

ALSO:
- "Just logged" confirmation, shown for a few seconds after saving an expense, near the bottom above Add expense: "Saved: Pret A Manger −£3.50 · £80.70 left this week".
- Three phone frames showing the slot in place on a simplified Home (hero with "Left this week £84.20 / of £120.00", one wallet row, a "Today's tip" card, shortcut chips, Top goal card, floating Add expense, tab bar): (a) slot showing suggestion 1, (b) slot empty after dismissing (no gap), (c) status item 1 (data failed) plus suggestion 2 at the same time, to show that errors are never limited.

Make every card readable at the largest iOS text size: add one column showing cards 1, 2 and 4 of the suggestions at that size.
```
