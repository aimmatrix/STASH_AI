# SPEC — Feature I: Unified "Bills & Subscriptions" (merge obligations + subscriptions + BNPL)

> Builder = Sonnet. STRICTLY to spec; STOP+report on any path/signature/field mismatch. Branch `feat/affordability-split-receipt`; no commit/push/deploy/apply. OpenWolf RETIRED. Live-sim verify not your job (Opus does AXe). Fabric wrappers mandatory. New strings → `supplementalStrings.ts` ×7 (reuse existing; never duplicate). 

## WHY + FOUNDER DECISIONS (locked)
Tester: "merge bills & obligations with subscriptions — it's all kinda the same, don't overwhelm users." Today it's 3 tables (`subscriptions`, `obligations`, `recurring_payments`/BNPL) across 4 surfaces. Founder decisions:
- **Gating: ALL adds FREE.** Pro stays the upsell via the AI subscription audit (audit tab) — do NOT gate adding bills/subscriptions. → UNGATE obligations CREATE.
- **Dashboard: KEEP the Subscriptions carousel; REMOVE the Upcoming Bills card.** One authoritative full surface = the unified screen.

## CONFIRMED ANCHORS (Opus recon — verify before relying)
- `app/obligations.tsx` — the screen at route `/obligations`. Lists `obligations` (via a `useObligations` hook — grep it) + already has a BNPL section reading `recurring_payments WHERE is_bnpl=true`. This BECOMES the unified screen.
- `components/SubscriptionCarousel.tsx` — dashboard subscriptions widget; reads the `subscriptions` table (grep its fetch — likely a `useSubscriptions`/`subscriptionDetector` query or inline supabase). Has an add modal (just got a BNPL toggle in Feature H/fix). STAYS on the dashboard.
- `components/UpcomingBillsCard.tsx` — dashboard bills card reading `obligations` via `calculate_monthly_obligation_need` RPC. Rendered in `app/(tabs)/index.tsx` (~L1556). REMOVE its dashboard usage.
- `app/(tabs)/index.tsx` — dashboard. `<UpcomingBillsCard>` ~L1556; `<SubscriptionCarousel>` ~L1649 (KEEP).
- `lib/subscriptionMath.ts` — `monthlyTotalInDisplayCurrency(subs, currencyCode)` (subs monthly total, FX-aware, excludes store-priced rows).
- `lib/proFeatures.ts` (~L41) — obligations CREATE is Pro-gated. This is what we ungate.
- `subscriptions` cols: id,user_id,merchant,amount,category,cycle(weekly/biweekly/monthly/yearly),billing_day,next_billing_date,is_active,is_free_trial,currency_code. `obligations` cols: id,user_id,name,total_amount,currency_code,frequency(weekly/monthly/quarterly/semi_annual/yearly),next_due_date,is_active,associated_pot_id. Date field mismatch: subscriptions=`next_billing_date`(datetime), obligations=`next_due_date`(date).

## SCOPE (MVP — minimal, safe, high-value)

### I1. Unified screen — repurpose `app/obligations.tsx`
- Retitle the screen header to `translateUiString('Bills & Subscriptions')` (keep the route `/obligations` — do NOT rename the route file; just change the visible title + any in-screen heading).
- **Top summary tile:** a combined "Committed monthly" figure = `monthlyTotalInDisplayCurrency(activeSubs, currencyCode)` + obligations monthly need (reuse whatever `UpcomingBillsCard`/the obligations hook already computes — grep `calculate_monthly_obligation_need` usage; reuse it, don't re-derive). Label it `translateUiString('Committed monthly')` with a one-line subtitle. **Avoid double-count:** these are separate tables; just sum the two totals (note in a comment that a merchant appearing in both tables would double-count — acceptable for MVP, flag as a known limitation).
- **Section order (top→bottom):**
  1. `translateUiString('Subscriptions')` — list active `subscriptions` rows (name/merchant, amount, cycle, next date). Reuse the SAME data fetch the SubscriptionCarousel uses (grep it; import the same hook/query — do NOT add a divergent query). Each row tappable → reuse the existing subscription edit path if one exists (grep how the carousel edits a sub); if reuse is non-trivial, make rows non-interactive for MVP and add a small note "Manage on the dashboard" + STOP-report. Add a "+ Add subscription" button that triggers the SAME add flow the dashboard carousel uses (grep `handleOpenAddModal` / the event-bus `requestQuickSubscriptionOpen` / `/quick-subscription`) — reuse, do not build a new add form.
  2. `translateUiString('Bills')` — the EXISTING obligations list + its CRUD (now ungated — see I3). Keep all current obligations behavior.
  3. `translateUiString('Buy Now, Pay Later')` — the EXISTING BNPL section (already present). Keep.
- Keep the existing empty-states per section. Do not regress existing obligations/BNPL functionality.

### I2. Dashboard — `app/(tabs)/index.tsx`
- REMOVE the `<UpcomingBillsCard ... />` render (~L1556) and its now-unused imports. Do NOT remove `<SubscriptionCarousel>` (~L1649) — it stays.
- The unified screen stays reachable via: the existing Profile→Money tools "Manage bills and obligations" row (→ /obligations) AND add a "See all bills & subscriptions" affordance on the SubscriptionCarousel header/footer → `router.push('/obligations')` (grep the carousel for an existing "manage"/"see all" link; if none, add a small one). STOP-report where you put it.
- Leave `components/UpcomingBillsCard.tsx` file in place (just unused) — removing the file risks other importers; grep for other usages first, and only delete if it's the sole importer.

### I3. Pro gating — `lib/proFeatures.ts`
- Ungate obligations CREATE (the ~L41 gate). Make adding a bill/obligation FREE. Grep every consumer of that gate flag (e.g. `app/obligations.tsx`'s add button calling `openPaywall`/checking `viewerIsPro`) and ensure the add path no longer blocks free users. Do NOT touch the AI subscription-audit Pro gate (that stays Pro). STOP-report each gate site you changed.

### I4. i18n ×7 (`supplementalStrings.ts`)
Add (grep first; skip if present): `Bills & Subscriptions`, `Committed monthly`, `Subscriptions`, `Bills`, `See all bills & subscriptions`. (`Buy Now, Pay Later` already exists.) Genuine native translations ar/de/fr/es/it/nl/tr.

## OUT OF SCOPE (do NOT do)
- No DB schema/table merge (the 3 tables stay; this is a UI consolidation).
- No change to SubscriptionAuditCard (audit tab) — stays subscriptions-only + Pro.
- No new migration.

## GATE
`npx tsc --noEmit` (grep changed files → 0 new errors); `npx eslint` the changed files; `npx jest` full suite green. 
REPORT to Opus: files touched; how you sourced subscriptions data in the unified screen (which hook/query you reused); the dashboard diff (UpcomingBillsCard removed, carousel kept); every Pro-gate site you ungated; where you put the "see all" link; the combined-total computation; raw gate output; any STOP/deviation. Concise.
