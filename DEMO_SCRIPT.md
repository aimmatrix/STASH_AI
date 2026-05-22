# Stash AI v2 — Demo Script (10–15 min)

**Audience:** the person you're meeting with.
**Account:** signed in as Yirep / `@popular_name_77` (your test account, `ammadatu@gmail.com` / id `73d332d3-...`).
**Simulator:** iPhone 17, already running the v2 dev build.

---

## Before they arrive (~30 seconds)

1. **Pull the simulator window forward** — the v2 dev build should already be loaded with Metro running on :8081.
2. **Open the app to the Dashboard tab** — bottom-left tab bar icon.
3. **Force-quit + relaunch the app** (Cmd+Shift+H twice, swipe up on the Stash AI card, then re-open) so it starts fresh with all the seeded demo data loaded.

That seeded data (loaded into the DB just now):
- 13 fresh uncategorised transactions across 4 merchant clusters: Tesco × 3, Costa × 4, Uber × 3, Spotify × 2 + Netflix × 1.
- 3 obligations: Car Insurance £600/yr, Council Tax £180/quarter, Virgin Media £35/mo.
- 2 auto-created sinking fund pots: "Car Insurance Fund" (£0/£600) + "Council Tax Fund" (£0/£180).
- The existing 1 goal ("gfsn") stays in Goals tab.

You have £6,014 in the wallet and £30.36 daily safe-to-spend.

---

## Demo flow (open with this exact narrative)

### 1. Hook (~45 sec) — "Three v2 pillars"

> "I'll show you Stash v2 in three parts. First, **how the app turns raw bank data into useful spending knowledge** — that's the new Activity feed and the rules engine. Second, **how it stops big annual bills wrecking your budget** — that's the Obligations engine and sinking funds. Third, **the AI coaches** that sit on top of all of it."

### 2. Dashboard tour (~1 min)

You're already on the Dashboard. Point to (top → bottom):

- **Daily Safe to Spend (£30.36)** — *"This is what you can spend today without dipping into pots, goals, or upcoming bills. Calculated across YOUR payday, not the calendar month."*
- **AI Whisper card** — *"This is Atlas. He sees the whole picture and surfaces one insight at a time."*
- **Cards tile (£400/£1,000)** — *"Manual credit-card tracking. We'll add live bank linking via TrueLayer when their compliance review clears in a couple of weeks."* (be honest about the testing-mode gate)
- **TOP GOAL (gfsn, 10%)** — *"Goals can be solo or shared. Group chat + AI mentions inside each goal."*
- **Weekly Budgets** — *"Per-category limits. They roll across the pay cycle, not the calendar week."*
- **UK Tax card** — *"Estimates take-home in real time. UK-only feature."*

**Scroll down a bit** so the **Recent Activity / Cashflow / Upcoming Bills** area shows.

### 3. Activity feed + AI categorisation (~3 min) — **THE BIG NEW THING**

Tap the **"Activity"** card in the bottom grid (right side, with the trending-up icon).

The new Activity Modal opens. Point to:

- **Subtitle under the header**: *"Bank purchases sync hourly. Pot moves and added expenses appear instantly."* — *"v2 added this so users understand TrueLayer's polling delay isn't a bug."*
- **Tidy-Up banner at the top**: *"Tidy up X merchants. Pick a category once → applies to all matching transactions."* — *"Brand new in v2. Watch this."*

**Tap the Tidy-Up banner.** The sheet opens with 4 cards:
- `Tesco*` (3 transactions) — suggested Food (purple-dashed border)
- `Costa*` (4 transactions) — suggested Food
- `Uber*` (3 transactions) — suggested Transport
- `Spotify*` (2 transactions) — suggested Subscriptions

> *"Each card is a merchant cluster the app couldn't categorise on import. We suggest a category — rule-based keyword first, then AI-cached. The purple dashed border is the suggestion. Tap any chip to override."*

**Tap "Save 4 rules"**. Wait for the confirmation alert:

> *"Created 4 rules. Recategorised 12 past transactions."*

**Dismiss the alert.** The Tidy-Up banner disappears (no more clusters). The Activity list now shows the transactions WITH the right emojis (🍔 for Costa/Tesco, 🚆 for Uber, 🔁 for Spotify).

> *"From this moment, any future Tesco / Costa / Uber / Spotify transaction will auto-categorise at insert time via a Postgres trigger — no client round-trip, no extra cost."*

### 4. Categorisation Rules screen (~1 min)

**Close the Activity modal** (X top-right). Tap **Profile** tab (bottom-right). Scroll down past Username / Achievements / Regional Settings / Stash Pro / Your Income / Preferences. Find the **🏷️ Categorisation Rules** card. Tap it.

The Rules screen shows the 4 rules you just created. Point to:
- Each rule shows the pattern, category emoji + name, priority.
- The **"Tidy-Up uncategorised merchants"** banner at top (now says "0 merchants" — already swept).
- **Tap any rule** to open the editor — show the new **"Earmark to pot"** chip row (pick "Car Insurance Fund" if you want a quick demo of pot tagging).

> *"v2 gives users full ownership of how their money gets sorted. Any rule can also tag transactions to a specific pot — useful for sinking funds."*

**Back out** (← top-left).

### 5. Obligations & Sinking Funds (~2 min) — **SECOND BIG NEW THING**

You're back on Profile. Scroll up slightly. Tap **📅 Bills & Obligations**.

The Bills screen shows:
- **Summary card at top**: "Total to set aside this month: £X" (RPC-computed).
- 3 bills:
  - **Virgin Media** — Due in 14 days, monthly, £35
  - **Council Tax** — Due in ~2mo, quarterly, £180 (→ Council Tax Fund pot)
  - **Car Insurance** — Due in ~8mo, yearly, £600 (→ Car Insurance Fund pot)
- Each row shows "Set aside £X/mo" + the linked sinking fund pot.

> *"Annual bills wreck people's monthly budgets. v2 tracks each bill, calculates how much to stash monthly, AND auto-creates a Sinking Fund pot at insert time. Watch this."*

**Tap the + FAB**. Add a new bill:
- Name: `MOT Test`
- Amount: `54`
- Frequency: `Yearly`
- Due date: pick a date ~6 months out.

**Tap "Create bill"**. Alert pops:

> *"Bill added — sinking fund pot created. We created a 'MOT Test Fund' pot. Stash money there each month so you're ready when the bill arrives."*

**Dismiss**. The new bill appears in the list with `→ 🏦 MOT Test Fund`.

**Back out** to Profile, then tap **Dashboard**. Scroll down to find the **Upcoming bills** tile (between Cashflow and the bottom grid). It now shows 3-4 bills with their days-until-due + total monthly contribution.

> *"This tile is brand new in v2. Tapping it opens the full Bills screen. The total at the top is server-computed by an RPC so iOS / Android / web never drift."*

### 6. Goals & Group Chat (~2 min) — show v2 goal features

Tap **Goals** tab (bottom). Show:
- Pink piggy bank illustrations
- "gfsn" goal at 10%
- Quick Add buttons (+£10 / +£25 / +£50)
- Long-press a goal → "Convert to shared goal" → demo the 6-character invite code flow (don't actually convert; just show the menu).

> *"Goals can be solo or group. Group goals have in-thread chat. You can @atlas or @solon inside the chat and the AI replies in context — using only the goal's data, not the user's full profile."*

### 7. AI Coaches (~2 min) — Atlas + Solon

Tap **Chat** tab. Show:
- Atlas (warm financial coach) and Solon (stern impulse guard) — two distinct personas.
- The AI Whisper at the top of the chat shows free-tier rolling quota ("X of 5 messages this 24h window").

Type something like: *"Can I afford £200 on a meal tonight?"*

Atlas should respond with a personalised answer pulling in your real wallet balance + cycle spend.

> *"Two coaches, one for advice (Atlas) and one for impulse control (Solon). Both grounded in the user's actual financial data — never asks for info we already have."*

### 8. Closing (~30 sec)

> *"That's v2 — Activity feed with auto-categorisation, Obligations Engine with sinking funds, two AI coaches, group goals. On the iOS side we're ready to push to the App Store. Android is in closed testing on Google's 14-day mandatory waiting period. TrueLayer for live bank linking is pending their AISP production approval — expected this week."*

---

## Pre-meeting checklist (verify the simulator state)

Before the meeting opens the door:

- [ ] Metro is running (`lsof -i :8081` shows a node process).
- [ ] Simulator window is visible and StashAI app is open.
- [ ] You can see "Yirep" in the Profile tab.
- [ ] Dashboard shows £30.36 Daily Safe to Spend + £5,864 Total Balance.
- [ ] Activity modal opens (tap the Activity card) and shows the Tidy-Up banner saying "Tidy up 4 merchants".
- [ ] If the banner doesn't show, pull-to-refresh the Activity modal, OR force-quit the app and reopen — the cluster query runs every modal open.

## If something goes wrong mid-demo

- **App crashes** → Sentry will catch it automatically (✓ wired earlier today). Just force-quit + reopen.
- **Tidy-Up shows "Nothing to tidy"** → the rules trigger already ran on a previous demo. Either show the existing rules in Profile → Categorisation Rules, OR add 3 new uncategorised transactions via the FAB (+ button on dashboard) — Tesco × 3 with no category picked.
- **Bills don't appear** → the obligations were seeded; pull-to-refresh on Profile → Bills & Obligations.
- **Metro disconnected** → simulator shows a red error overlay. In terminal: `LANG=en_US.UTF-8 npx expo start --dev-client` (per [.wolf/cerebrum.md](.wolf/cerebrum.md) iOS dev-build playbook).

## Cleanup after the meeting (optional)

If you want to reset the demo data so you can re-seed for the next meeting:

```sql
-- Run these in Supabase SQL editor as the service role:
DELETE FROM transactions
 WHERE user_id = '73d332d3-fa1c-4d4a-a58a-245857dde35a'
   AND merchant IN ('Tesco Metro London Bridge','Tesco Express','Tesco Superstore Lewisham',
                    'Costa Coffee Liverpool St','Costa Coffee Aldgate','Costa Coffee Stratford','Costa Coffee Canary Wharf',
                    'Uber Trip Mar 18','Uber Trip Mar 14','Uber Trip Mar 11',
                    'Spotify UK Ltd','Netflix UK');
DELETE FROM obligations
 WHERE user_id = '73d332d3-fa1c-4d4a-a58a-245857dde35a'
   AND name IN ('Car Insurance','Council Tax','Virgin Media','MOT Test');
DELETE FROM pots
 WHERE user_id = '73d332d3-fa1c-4d4a-a58a-245857dde35a'
   AND name IN ('Car Insurance Fund','Council Tax Fund','MOT Test Fund');
DELETE FROM transaction_rules
 WHERE user_id = '73d332d3-fa1c-4d4a-a58a-245857dde35a';
```

Then re-run the seed queries from this session (transactions + obligations).

---

**Good luck — you've got plenty to show.**
