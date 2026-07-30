# Targets: goals + events unified, priority-driven safe-to-spend, wishlist
**Date:** 2026-07-29 · **Base branch:** `feat/income-mode-copy`

This plan covers five pieces of work. Phase 0 is a bug fix that ships on its own.
Phases 1–4 are the feature. Phase 5 is deferred pending research.

---

## What the codebase already gives us (verified, not assumed)

These findings change the shape of the work — read before writing any prompt.

| Fact | Where | Consequence |
|---|---|---|
| **Goals and events are ALREADY one table.** `20260728150000_goal_events.sql` adds `goals.kind ('goal'\|'event')` + `goals.archived_at`. No events table. Events reuse `goals.target_date`. | `supabase/migrations/20260728150000_goal_events.sql` | The "merge" is a **client UI consolidation only**. No schema migration needed. Far smaller than it looks. |
| **The only real fork is the create flow.** `app/(tabs)/goals/new.tsx` vs `app/(tabs)/goals/new-event.tsx` (604 lines) are two separate forms. List (`goals/index.tsx`) and detail (`goals/[id].tsx`) are already shared. | `app/(tabs)/goals/` | Phase 1 = collapse two screens into one. |
| **`goals.priority` already exists** — `'high'\|'medium'\|'low'`, plus `GoalPriorityChip`/`GoalPrioritySelector` and a per-viewer override for shared goals in `goal_member_prefs`. | `20260728123000_goal_priority.sql`, `lib/goalPriority.ts` | Priority is shipped. Phase 2 is wiring it to money, not modelling it. |
| **Priority has ZERO effect on safe-to-spend today.** `grep goal lib/safeToSpend.ts` → no matches. Goals only affect the number passively, once money is physically transferred. | `lib/safeToSpend.ts:456` | This is the actual gap the user is describing. |
| **Safe-to-spend is computed TWICE, line-for-line.** Client `deriveSafeToSpend()` and server `safeToSpendPerDayMinor` in the `cashflow-summary` edge function. | `lib/safeToSpend.ts:456`, `supabase/functions/cashflow-summary/index.ts:~837` | **Any formula change must land in both, in the same PR.** Drift here = wrong money on screen. |
| **Atlas accepts a pre-seeded question via deep link.** `/assistant/atlas?ask=<urlencoded>`; also a structured-JSON precedent (`?solonFlag=`). | `app/assistant/[id].tsx:507`, `:2135` | Every "discuss with Atlas" button in this plan uses this. No new plumbing. |

### ⚠️ Blocking gate
`20260728150000_goal_events.sql` is **not yet applied to the live DB** (pending user action). `lib/goalEvents.ts` currently tolerates the missing columns (`areEventColumnsUnavailable`). **Phase 1 cannot be verified end-to-end until this migration is applied.** Apply it before starting Phase 1.

---

## Phase 0 — Fix the three dead buttons *(ships alone, first)*

**Root cause (verified):** `app/challenges/new.tsx` is a modal nested inside the challenges stack (`app/challenges/_layout.tsx:12`, `presentation: 'modal'`). All three symptoms are navigation out of that one modal failing:

- "Set up a runway" → `router.push('/runway')` at `new.tsx:333` targets a **root** stack route from inside a nested modal → the screen pushes behind the modal, invisible.
- "Create challenge" → the RPC, analytics and `notify-challenge-invite` push all succeed (hence the notification and the created row), then `router.replace(\`/challenges/${id}\`)` at `new.tsx:195` fails to dismiss the modal.
- "Back" → `router.back()` at `new.tsx:229` no-ops once the stack is in that state.

**Fix direction:** dismiss the modal explicitly before navigating (`router.dismiss()` / `dismissTo`), rather than `push`/`replace` from inside it. Sequence matters: dismiss, *then* navigate on the parent.

---

## Phase 1 — One "Target", with a date toggle

Collapse `new.tsx` + `new-event.tsx` into a single create flow: **name, amount, priority, and an optional "it has a date" toggle**. Turning the date on is what an Event is today (countdown, weekly gap, recap card). Existing events keep working — they're already the same rows.

## Phase 2 — Priority actually moves the daily number + the create notification

When a target is created, tell the user what it costs them per day and let them argue with it. Priority becomes a real allocation weight inside safe-to-spend. If the target is not reachable, flag it and hand off to Atlas.

## Phase 3 — Wishlist ("I want a £500 watch")

An item, a price, a deadline, and an honest answer about whether it's reachable. If it isn't, suggest the realistic price band and open an Atlas conversation. **v1 has no product catalogue** — see Phase 5.

## Phase 4 — Dashboard: expand the safe-to-spend card

Tap the number → it stretches → shows which targets are eating into it → "use this as my daily safe to spend" confirm.

## Phase 5 — Real product suggestions *(research complete — see verdict)*

**Student discounts: kill this idea as an API integration.** UNiDAYS and Student Beans (now Pion) are both *merchant-side* products — they exist so a retailer can issue and verify discounts for its own store. Neither exposes a readable catalogue of "what offers exist right now". Pion's public SBiD Status API only answers "is this person a verified student", not "what deals can they get". There is no partnership path that gives a small app an offers feed, so **if we want student discounts, they're a manually curated list of known UK deals — content, not engineering.**

**Real products, however, are more reachable than expected.** The **eBay Browse API + eBay Partner Network** is self-serve, free (5,000 calls/day), needs no sales history, has real UK listings and prices, and is usable within about a day. That's a genuine option — it means "AI Suggest returns actual buyable watches in your band" is achievable without a partnership.

Ranked:
- **Ship first:** eBay Browse API for real UK prices/products. Gemini is used *only* to turn "£500 watch" into good search queries and category framing — never to produce the price or the link.
- **Ship second:** Awin product feeds (free, self-serve signup, but a manual compliance review that wants a live app pointed at it) for broader UK retailer coverage — Currys, Argos, John Lewis — beyond eBay's marketplace mix.
- **Never:** Amazon PA-API (closed to new entrants in 2026, and even existing accounts need 10 qualifying orders/30 days to retain access), raw scraping, Skimlinks' API (walled off below their paid tier), and UNiDAYS/Student Beans as data sources.

**Why v1 still ships without it:** Phase 3's AI Suggest gives price-band and category guidance with no external dependency, so the feature works on day one. Phase 5 upgrades those suggestions to real, buyable products once eBay credentials exist. Keeping them separate means a rejected or delayed API application can't block the feature.

---

# AGENT PROMPTS

Copy each block verbatim. They are written to be self-contained.

---

## PROMPT 1 — Fix the challenge-modal navigation bugs

```
Repo: /Users/ammad/Downloads/Projects/STASH_AI-main (React Native 0.81 + Expo Router + Supabase).
Branch off feat/income-mode-copy as fix/challenge-modal-nav. Do not touch main.

THREE USER-REPORTED BUGS, ALL ON ONE SCREEN:
1. In the create-challenge form, tapping "Set up a runway" does nothing.
2. Tapping the create/submit button appears to do nothing — but the challenge IS
   created and an invite push notification arrives on the device.
3. Tapping the back arrow on that screen does nothing.

ROOT CAUSE (already diagnosed — verify it, don't re-investigate from scratch):
app/challenges/_layout.tsx:12 declares <Stack.Screen name="new"
options={{ presentation: 'modal' }} />. So app/challenges/new.tsx is a modal
nested inside the challenges stack. Every failing tap is an attempt to navigate
OUT of that modal:
  - new.tsx:333  router.push('/runway')  -> '/runway' is a ROOT stack route
    (registered app/_layout.tsx:782). Pushed from inside a nested modal it lands
    behind the modal.
  - new.tsx:195  router.replace(`/challenges/${challenge.id}`) after a successful
    create. The RPC, Analytics.challengeCreated and notifyChallengeInvite all
    succeed first, which is exactly why the row and the push exist.
  - new.tsx:229  router.back() in the custom header.

YOUR JOB:
Make all three navigations work. The correct shape is: explicitly dismiss the
modal, THEN navigate on the parent stack. Use router.dismiss() / router.dismissTo()
rather than push/replace from inside the modal. Await the dismissal before
navigating where the API requires it.

Specifically:
- "Set up a runway": dismiss the modal, then go to /runway. Decide and state in
  your PR body whether the user should return to a prefilled create form
  afterwards; if yes, preserve the draft (there is already a `draft` value in the
  submit callback deps at new.tsx:196-199 — check how it persists).
- Submit success: dismiss the modal, then land on /challenges/<id>. The existing
  comment at new.tsx:193-194 explains the intent ("backing out of a challenge you
  just made should land on the hub, not on a create form with stale values") —
  preserve that intent.
- Back arrow: must reliably dismiss the modal from any state, including after a
  failed submit.

ALSO CHECK (do not assume, verify by reading):
- Whether any other screen in the app pushes a root route from inside a nested
  modal — same bug class. grep for `presentation: 'modal'` across app/**/_layout.tsx,
  then check every router.push/replace inside those screens. Fix any you find and
  list them separately in the PR body.
- new.tsx:404 disables the submit Pressable while `submitting`. Confirm
  `setSubmitting(false)` runs on EVERY exit path including thrown errors — if
  notifyChallengeInvite (new.tsx:188, awaited) can reject, the button stays dead
  forever. lib/challengeStore.ts:453-466 is said to try/catch internally; verify
  that claim rather than trusting it. If there is any gap, wrap in try/finally.

DONE BAR (all required, in this order):
1. npx tsc --noEmit  — clean
2. npm run lint      — clean
3. npx jest          — green
4. iOS simulator verification via the xcodebuild MCP. Cold-relaunch the app
   (Fast Refresh produces phantom errors after import edits). Then actually walk
   the flow: open create-challenge -> tap "Set up a runway" -> confirm /runway
   renders -> go back -> create a challenge -> confirm you land on the challenge
   detail screen -> confirm the back arrow works. Screenshot the before/after of
   each of the three fixed taps.

CONSTRAINTS:
- Import Pressable from components/Pressable.tsx, never from react-native.
- Every pushed screen renders its OWN back button (project rule) — don't remove one.
- Commit atomically, push the branch, open a PR. Do NOT push to main.
- If tests fail or you skip a step, say so plainly in the PR body with the output.
  Do not round up to "done".
```

---

## PROMPT 2 — Merge goals and events into one "Target" create flow

```
Repo: /Users/ammad/Downloads/Projects/STASH_AI-main (React Native + Expo Router + Supabase).
Branch off feat/income-mode-copy as feat/unified-targets.

CONTEXT YOU MUST NOT RE-DERIVE:
Goals and events are ALREADY the same database table. Migration
supabase/migrations/20260728150000_goal_events.sql adds goals.kind
('goal' | 'event', default 'goal') and goals.archived_at directly onto
public.goals. There is NO events table. Events reuse goals.target_date for their
date. The migration comment says so explicitly. Therefore THIS IS A CLIENT UI
CONSOLIDATION. Do not write a migration. Do not create a table.

PRECONDITION: verify 20260728150000_goal_events.sql has been applied to the live
DB before you verify anything (lib/goalEvents.ts has
areEventColumnsUnavailable()/isMissingEventColumn() fallbacks for the un-applied
state). If it is NOT applied, STOP and report that — do not apply it yourself.

THE PROBLEM: users are confused by having both "goals" and "events". The list
screen (app/(tabs)/goals/index.tsx) and detail screen (app/(tabs)/goals/[id].tsx)
are already shared. The ONLY fork is creation:
  - app/(tabs)/goals/new.tsx        (plain goal)
  - app/(tabs)/goals/new-event.tsx  (604 lines, event templates)

WHAT TO BUILD:
ONE create flow. The user enters: name, target amount, priority. Then a single
toggle — "This has a date" — which reveals the date picker and turns the row into
what an event is today (kind='event', target_date set, countdown, weekly gap,
EventRecapCard afterwards). Toggle off = kind='goal'.

- Collapse new-event.tsx into new.tsx. Keep new-event.tsx as a thin redirect route
  so existing deep links and any router.push('/goals/new-event') call sites don't
  break — grep for every call site first and list them in the PR body.
- Preserve the event-specific intelligence that already exists in lib/goalEvents.ts:
  the templates (festival/holiday/birthday/christmas/uni_move_in/custom),
  countdown copy, and defaultPriorityForEvent() (HIGH if <=8 weeks out, else
  MEDIUM). When the date toggle is ON, offer the templates as optional quick-pick
  chips and apply the priority default — do not delete this logic.
- Language: stop saying "goal" and "event" as two things in user-facing copy. Use
  ONE word. Add the new strings to constants/i18n/strings.ts. There are 7 locales
  in this repo — add every new key to ALL of them (see the i18n-sweep pattern);
  do not ship English-only keys.
- Audit every place that filters on kind === 'goal' and decide, per site, whether
  it should now include events. List each decision in the PR body. Known files
  that branch on kind: lib/goalEvents.ts, components/EventRecapCard.tsx,
  app/(tabs)/goals/index.tsx, app/(tabs)/goals/[id].tsx, lib/aiGoalsFetch.ts,
  lib/atlasContext.ts:26.
- The list screen should render both kinds in one list, sorted sensibly (dated
  targets by urgency, undated by priority). Do not add a segmented control that
  re-splits them — that would defeat the point.

DO NOT: change money rails, add a second deadline column, or touch
goal_contributions. Note the existing constraints: goal_contributions has
CHECK(amount > 0) (withdrawals use withdrawn_amount + the goal_withdrawals
ledger), and source_amount/source_currency/exchange_rate are NOT NULL.

DONE BAR: npx tsc --noEmit clean, npm run lint clean, npx jest green, then iOS
simulator verification via the xcodebuild MCP with a COLD relaunch. Create one
undated target and one dated target, confirm both appear in the single list,
confirm the countdown renders on the dated one, screenshot both. Commit
atomically, push the branch, open a PR, do not push to main.
```

---

## PROMPT 3 — Priority drives safe-to-spend + the create-time notification

```
Repo: /Users/ammad/Downloads/Projects/STASH_AI-main.
Branch off feat/unified-targets (or feat/income-mode-copy if that isn't merged)
as feat/priority-safe-to-spend.

THIS TOUCHES MONEY MATH. Read every constraint before writing code.

CURRENT STATE (verified — do not re-derive):
- goals.priority already exists: 'high' | 'medium' | 'low', from
  supabase/migrations/20260728123000_goal_priority.sql. For SHARED goals priority
  is per-viewer and lives in goal_member_prefs, NOT on the goal row — always read
  it through resolveGoalPriority() in lib/goalPriority.ts, never off the row.
- Priority currently has ZERO effect on the daily number. `grep -n "goal"
  lib/safeToSpend.ts` returns nothing. Goals only reduce spendable money passively,
  after money is physically moved into them.
- Safe-to-spend is implemented TWICE: client deriveSafeToSpend() at
  lib/safeToSpend.ts:456, and a deliberate line-for-line server mirror
  (safeToSpendPerDayMinor) in supabase/functions/cashflow-summary/index.ts
  (see the comment at ~line 561). The dashboard calls the edge function.

WHAT TO BUILD:

(A) Priority-weighted target reservation inside safe-to-spend.
For each active target with a target_date, compute the daily contribution needed
to hit it on time. Weight by priority — high targets reserve their full required
daily amount, medium and low reserve progressively less (pick the weights, justify
them in the PR body, and put them in ONE named constant, not scattered magic
numbers). Subtract the total reservation from the daily spendable number.
Undated targets reserve nothing automatically.

  HARD REQUIREMENT: implement this in lib/safeToSpend.ts AND in
  supabase/functions/cashflow-summary/index.ts in the SAME PR, producing
  identical numbers. These two are a known drift hazard. Add a jest test that
  runs the same fixture through the client formula and asserts the expected
  value, so drift is caught.

  GUARDRAILS: the number must never go negative in a way that renders as a
  nonsense value; reservations must never exceed a sane fraction of available
  money (cap it, and surface the cap rather than silently clamping); and money
  already transferred into a goal must NOT be double-counted — cashflow-summary
  already treats the wallet as NET of pot/goal money (see its comments at ~lines
  60 and 515). Getting this wrong charges the user twice. Write the test that
  proves it doesn't.

(B) The create-time notification.
When a user creates a target, show a clear message: that the daily safe-to-spend
is being adjusted to hit this target, by how much per day, and why (its priority).
Give it two actions: accept, or "talk to Atlas about it".

(C) The flag path.
If the target is NOT reachable — the required daily reservation exceeds what the
user can realistically spare — do not silently accept it. Say so plainly, show the
gap in real numbers (e.g. "you'd need £X/day, you realistically have £Y/day"), and
offer a button that opens Atlas pre-seeded to discuss it.

  Deep link pattern, already in use across the app:
  router.push(`/assistant/atlas?ask=${encodeURIComponent(seed)}`)
  Read by app/assistant/[id].tsx:507, seeded and auto-sent at :2135-2148. For
  richer structured context there is a JSON-payload precedent (?solonFlag=,
  built at app/(tabs)/index.tsx:1615) — use that if a plain sentence isn't enough.
  Write the seed text so Atlas has the numbers it needs to actually help.

I18N: every new user-facing string goes in constants/i18n/strings.ts and must be
filled for ALL 7 locales, not English-only.

DONE BAR: npx tsc --noEmit clean, npm run lint clean, npx jest green INCLUDING
the new client/server parity test and the double-count test, then iOS simulator
verification via xcodebuild MCP with a cold relaunch: create a high-priority
dated target, screenshot the notification, screenshot the dashboard number before
and after, and create a deliberately impossible target to screenshot the flag +
Atlas handoff. Commit atomically, push the branch, open a PR, do not push to main.
Money math that isn't verified in the simulator is not done — say so if you
couldn't verify it.
```

---

## PROMPT 4 — Wishlist: "I want a £500 watch"

```
Repo: /Users/ammad/Downloads/Projects/STASH_AI-main.
Branch off feat/priority-safe-to-spend as feat/wishlist-targets.

THE FEATURE:
A user says what they want (a watch), what it costs (£500), and when they want it
(2 months). The app answers honestly: can you actually get there? If not, what CAN
you get by then? Then let them argue with Atlas about it.

BUILD ON THE EXISTING MODEL — DO NOT INVENT A NEW TABLE:
A wishlist item IS a target. goals already has kind ('goal' | 'event'),
priority, target_amount, target_date and archived_at (migration
20260728150000_goal_events.sql). Extend the existing kind concept rather than
adding a parallel system. If you genuinely need a new column (e.g. an item
description or an image), write ONE migration adding nullable columns to goals.
Do not create a wishlist table.

  IF you add a client-writable column to a table, remember this project's rule:
  new client-writable columns need an explicit column GRANT
  (e.g. `GRANT UPDATE (col) ON goals TO authenticated`) — RLS alone is not enough.
  Do NOT apply the migration yourself; write it, and flag it for the user to apply.

WHAT TO BUILD:

(1) Add-a-want flow: item name, price, target date, priority. Reuses the unified
    target create flow from feat/unified-targets — extend it, don't fork it.

(2) The reality check. Using the priority-weighted reservation logic already added
    to lib/safeToSpend.ts, compute what the user can REALISTICALLY save by their
    date given everything else they're committed to. Then:
      - reachable  -> confirm it, show the per-day cost
      - not reachable -> state the honest number: "by <date> you can realistically
        reach £3,000, not £4,000". Never hide the gap.

(3) The "AI Suggest" button at the bottom of the item.
    V1 SCOPE — READ CAREFULLY: this returns REALISTIC PRICE-BAND AND PRODUCT-TYPE
    guidance, not live buyable links. There is no product API integrated. It
    answers "what kind of watch is realistic at £3,000 by September" — categories,
    model families, what to look for, what to compromise on.

    ABSOLUTE RULE: DO NOT let the model emit product URLs or specific prices as
    fact. This codebase has a documented, repeatedly-hit failure: Gemini's
    googleSearch tool gives the model NO real hrefs, so any URL it types is
    hallucinated. Only groundingChunks[].web.uri values are real. If you use
    grounding at all, render ONLY resolved groundingChunks URIs and never a
    model-typed link. If you can't guarantee that, ship with no links at all —
    that is the correct outcome for v1, not a failure.

    Route the call through the existing gemini-proxy edge function, matching how
    other AI features in this repo call it. For any JSON-returning gemini-2.5-flash
    call set thinkingConfig: { thinkingBudget: 0 } and a generous maxOutputTokens —
    this is a known repo-wide gotcha.

(4) "Discuss with Atlas" on every wishlist item, pre-seeded with the item, the
    price, the date, and the realistic number, using
    router.push(`/assistant/atlas?ask=${encodeURIComponent(seed)}`)
    (app/assistant/[id].tsx:507, :2135-2148).

(5) Pro gating: check lib/proFeatures.ts — that file is the source of truth for
    tier gating. Decide whether AI Suggest is Pro-only, state your reasoning in
    the PR body, and if you gate it, remember server-side gating changes must
    deploy WITH the client.

I18N: all new strings into constants/i18n/strings.ts, all 7 locales.

DONE BAR: npx tsc --noEmit clean, npm run lint clean, npx jest green, then iOS
simulator verification via xcodebuild MCP with a cold relaunch. Add a £500/2-month
want on an account that can't afford it and screenshot the honest gap message, the
AI Suggest output, and the Atlas handoff. If you wrote a migration, do NOT apply
it — list it in the PR body as pending user action. Push the branch, open a PR,
do not push to main.
```

---

## PROMPT 5 — Dashboard: expandable safe-to-spend card

```
Repo: /Users/ammad/Downloads/Projects/STASH_AI-main.
Branch off feat/priority-safe-to-spend as feat/dashboard-sts-expand.

WHAT TO BUILD:
On the dashboard, make the safe-to-spend number tappable. Tapping stretches the
card open to reveal WHY the number is what it is — which targets are reserving
money and how much each takes per day. Inside the expanded state, offer a confirm:
"use this as my daily safe to spend".

WHERE:
- Dashboard hero: app/(tabs)/index.tsx:2250-2263 renders
  <BalanceHeader safeToSpend={heroSafeToSpend} ... />. heroSafeToSpend is derived
  at app/(tabs)/index.tsx:1619-1621 from data.safeToSpendPages /
  data.safeToSpendDisplayTotal / data.safeToSpend.
- The number itself comes from the cashflow-summary edge function
  (invoked at app/(tabs)/index.tsx:1302, cached under 'cashflow-summary').
- The per-target reservation breakdown you need to display is produced by the
  work in feat/priority-safe-to-spend — consume it, don't recompute it.

CRITICAL RENDERING CONSTRAINTS (this dashboard has a documented history of freezes
and layout bugs — violating these will regress real, previously-fixed bugs):
- BalanceHeader uses Animated.Text with adjustsFontSizeToFit. There is a known
  RN 0.81 Fabric bug: a fixed lineHeight on auto-fitting Text over-shrinks past
  minimumFontScale when content changes IN PLACE and never recovers. Hold height
  on the wrapper and key the Text by its content. Do not introduce new in-place
  text swaps in that component without this.
- "Can't scroll" bugs on this screen have historically been full-screen overlays,
  not render cost. Your expanded state must NOT mount a transparent full-screen
  view that swallows touches. If you use a modal/popup, verify the dashboard is
  still scrollable and tappable behind/after it.
- This dashboard has a renderStorm tripwire and memoized widgets. Keep new state
  local to the card; do not lift state that forces the whole dashboard to re-render
  on expand/collapse.
- Import Pressable from components/Pressable.tsx, never from react-native.

INTERACTION: expand/collapse should be animated and feel native. Respect
reduce-motion. The confirm action must be explicit — never change the user's
safe-to-spend basis from a tap alone.

I18N: all new strings into constants/i18n/strings.ts, all 7 locales.

DONE BAR: npx tsc --noEmit clean, npm run lint clean, npx jest green, then iOS
simulator verification via xcodebuild MCP with a COLD relaunch (Fast Refresh gives
phantom errors after import edits). Screenshot collapsed, expanded, and post-confirm
states. Then explicitly verify the dashboard still scrolls and that other dashboard
buttons still respond after expanding and collapsing — this is the regression that
matters. Push the branch, open a PR, do not push to main.
```

---

## PROMPT 6 — Real product suggestions via eBay *(only after eBay credentials exist)*

```
Repo: /Users/ammad/Downloads/Projects/STASH_AI-main.
Branch off feat/wishlist-targets as feat/wishlist-real-products.

PRECONDITION: this work requires eBay Browse API credentials (eBay developer
account + eBay Partner Network affiliate campaign id). If those are not present in
the environment, STOP and report that — do not stub them, do not scrape, do not
substitute another provider.

WHAT TO BUILD:
Upgrade the "AI Suggest" button built in feat/wishlist-targets so it returns REAL,
BUYABLE UK products within the user's realistic price band, instead of category
guidance.

ARCHITECTURE — non-negotiable division of labour:
- Gemini's ONLY job is to turn the user's want ("a £500 watch") into good SEARCH
  QUERIES and category framing. It must never produce a price, a product name
  presented as available, or a URL.
- eBay Browse API is the ONLY source of product titles, prices, images and links.
  Every price and every link shown to the user comes from an eBay API response
  field, full stop.
This split exists because this codebase has repeatedly been burned by models
emitting hallucinated URLs — Gemini's googleSearch tool gives the model no real
hrefs, and it will confidently invent them. Enforce the split in code, not by
prompting: the render path must be structurally incapable of displaying a
model-generated URL or price.

IMPLEMENTATION:
- Call eBay server-side from a new Supabase edge function — never from the client.
  Credentials must not reach the device. Follow the auth/secrets pattern of the
  existing edge functions in supabase/functions/.
- Filter results to the affordable band computed in feat/wishlist-targets (the
  realistic-by-target-date number, not the user's aspirational price).
- Constrain to UK listings and the user's currency. This app is multi-currency —
  do not assume GBP. Check how other features resolve the user's currency and
  match it; if eBay can't serve the user's market, degrade to the Phase 3
  category-guidance behaviour rather than showing foreign-currency prices.
- Respect eBay Partner Network terms: outbound links must carry affiliate
  attribution, and prices must be treated as point-in-time. Show when the price
  was fetched; do not cache prices long enough to display a stale number as
  current.
- Rate limit: 5,000 calls/day. Cache per query, not per user, and make sure a
  single user hammering AI Suggest can't exhaust the quota. State your caching
  strategy in the PR body.
- Handle the empty case honestly: if nothing exists in the band, say so — do not
  widen the band silently to fill the screen. The whole point of the feature is
  telling the user the truth about what they can afford.

DO NOT build any student-discount integration. Research concluded UNiDAYS and
Student Beans/Pion are merchant-side products with no readable offers feed and no
partnership path for an app this size. If student discounts are wanted they will
be a manually curated content list — out of scope here.

I18N: all new strings into constants/i18n/strings.ts, all 7 locales.

DONE BAR: npx tsc --noEmit clean, npm run lint clean, npx jest green (include a
test asserting the render path rejects/ignores any model-supplied URL field),
then iOS simulator verification via xcodebuild MCP with a cold relaunch.
Screenshot real results in-band, and screenshot the empty-band case. If you wrote
an edge function, do NOT deploy it — list it in the PR body as pending user
action. Push the branch, open a PR, do not push to main.
```

---

## Sequencing

```
Phase 0 (fix/challenge-modal-nav) ──> ships in the next build, independent
Phase 1 (feat/unified-targets)    ──> BLOCKED until 20260728150000 is applied
        └─> Phase 2 (feat/priority-safe-to-spend)   [money math — highest risk]
                ├─> Phase 3 (feat/wishlist-targets)
                └─> Phase 4 (feat/dashboard-sts-expand)   [parallel with 3]
```

Phases 3 and 4 both depend on Phase 2 but not on each other — run those two agents concurrently.

## Model assignment

- **Phase 0** — Sonnet. Mechanical, root cause already found.
- **Phase 1** — Sonnet. UI consolidation, heavy but low-judgment.
- **Phase 2** — **Opus. Never downgrade this one** — it's money math with a known client/server drift hazard and a double-count trap.
- **Phase 3** — Opus for the affordability logic and the URL-hallucination guard; Sonnet is acceptable for the form UI.
- **Phase 4** — Sonnet, but the dashboard regression constraints are non-negotiable.
