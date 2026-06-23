# SPEC — Feature H (Phase 5): Research gaps — Sub value-action · BNPL tracking · Debt-advice pointer

> Builder = Sonnet. STRICTLY to spec; STOP+report on any path/signature mismatch. Branch `feat/affordability-split-receipt`; no switch/commit/push/deploy/APPLY. OpenWolf RETIRED. Live-sim verification BLOCKED → gates + code only; NO deep-links. Fabric wrappers mandatory. New strings → `supplementalStrings.ts` ×7 (ar/de/fr/es/it/nl/tr) via `translateUiString` (reuse existing keys; never duplicate). Analytics via `lib/analytics.ts`.
> Three INDEPENDENT sub-features H-A, H-B, H-C. Build in order; each has its own gate. If one blocks, STOP-report it but still deliver the others.

## CONFIRMED ANCHORS (Opus recon)
- Subscriptions: `components/SubscriptionAuditCard.tsx` (~L27–127) renders items from `generateSubscriptionAudit()` (`lib/gemini_v2.ts`); item shape `SubscriptionAuditItem { merchant; amount; advice; suggestion: 'downgrade'|'cancel'|'keep'|null }`. `subscriptions` table: `id, merchant, amount, category, cycle, currency_code, is_active, user_id`.
- Recurring payments / BNPL: `recurring_payments` table cols (incl. `cycle`, `next_billing_date`); manual add screen `app/quick-subscription.tsx`; detector `lib/subscriptionDetector.ts`. The obligations list screen route is `/obligations`.
- Distress: `lib/safeToSpend.ts` `deriveSafeToSpend(inputs) -> { safeToSpend, dailyAllowance, ... }`; used in `app/(tabs)/index.tsx` + audit. Wallet balance available there.
- Region: `profiles.region`; UK-detection + region-rights precedent in `lib/complaints.ts` (`isUKRegion`-style). Reuse that approach (copy the matcher or import if exported).
- Phase-3 action dispatch (JUST BUILT): `lib/insightActions.ts` `resolveInsightAction`/`InsightAction`; `hooks/useInsightAction.ts` `useInsightAction()` → dispatch (routes to `/assistant/atlas?ask=`, `/complaints/new`, etc.). REUSE this for tappable actions.
- Profile entry rows + `/compare` registration pattern: see `app/(tabs)/profile.tsx` Money Tools rows + `app/_layout.tsx` `<Stack.Screen name="..."/>`.

---

## H-A. Subscription value-action (§3 inertia / bill-switching) — make audit items tappable
Goal: every `SubscriptionAuditCard` item gets a one-tap action — no dead-end advice.
- In `components/SubscriptionAuditCard.tsx`, wrap each rendered item (or add an action row) in a `Pressable` (from `components/Pressable.tsx`). On press, dispatch via `useInsightAction()`:
  - `suggestion === 'cancel'` → an `ask_atlas` action seeded `Help me cancel my {merchant} subscription and check if I'm owed a refund.` (Atlas can then route to the Complaint Assistant.)
  - `suggestion === 'downgrade'` or `'keep'`/null → `ask_atlas` seeded `Find me a cheaper alternative to {merchant} and tell me if it's still worth it.`
  - Build the `InsightAction` directly: `{ type:'ask_atlas', label: translateUiString('Find a cheaper option'), askSeed: <above> }` and call dispatch(action, 'subscription_audit'). (No need to route through resolveInsightAction.)
- Visual: a small tappable "→ {label}" row under each item using existing card tokens + a chevron. Analytics: dispatch already fires `insight_action_tapped`; ALSO add `Analytics.subAuditActionTapped({ suggestion })` (new method).
- No new files. Gate: tsc (0 new on the card), eslint that file, full jest suite green.

## H-B. BNPL / DPC tracking (§9) — manual, no bank-sync
Migration FILE only (do NOT apply):
- `supabase/migrations/20260623000002_bnpl_tracking.sql`: `ALTER TABLE public.recurring_payments ADD COLUMN IF NOT EXISTS is_bnpl boolean NOT NULL DEFAULT false; ADD COLUMN IF NOT EXISTS bnpl_provider text;` Pull the LIVE table to confirm column names first via the Supabase MCP read (project `inilmwnucqhxdnznlidt`) — if `recurring_payments` lacks the assumed cols, STOP-report. Respect existing RLS (additive columns inherit it; if `recurring_payments` uses column-level grants like `profiles`, add the matching `GRANT (col)` — check and report).
Client:
- `app/quick-subscription.tsx`: add a "Buy Now, Pay Later" toggle (Pressable switch); when on, set `is_bnpl=true` (+ optional provider text input: Klarna/Clearpay/etc. free text). Keep existing add flow intact when off.
- Surface BNPL rows: in the obligations/subscriptions list (the screen at `/obligations` — grep its list item renderer), show a small "BNPL" badge + `Due {next_billing_date}` for rows where `is_bnpl`. If the list query selects `*` it already has the new cols; if it selects explicit columns, add `is_bnpl, bnpl_provider`.
- `lib/bnpl.ts` (NEW, pure, tested): `isBnplDueSoon(nextBillingISO, nowISO, days=7): boolean` + `formatBnplBadge(provider?: string|null): string` (e.g. "BNPL · Klarna" / "BNPL"). Tests `__tests__/bnpl.test.ts` (≥5).
- Analytics: `Analytics.bnplMarked({ provider })`.
- Gate: tsc(0 new), jest bnpl + full suite, eslint new files + the migration written.

## H-C. Debt-advice pointer (§9 advice gap) — region-aware, deterministic, non-judgmental
Trust rule (like `lib/complaints.ts`): resources come from CODE, never invented by an LLM.
- `lib/debtAdvice.ts` (NEW, pure, tested):
```ts
export interface DebtResource { name: string; what: string; }   // free services only
export interface DebtAdviceInfo { intro: string; resources: DebtResource[]; region: string|null; }
export function getDebtAdvice(region: string): DebtAdviceInfo;
export function shouldShowDebtAdvice(p: { safeToSpend: number; walletBalance: number }): boolean;
```
  - UK region (reuse complaints.ts UK matcher): resources = **StepChange Debt Charity** ("Free, confidential debt advice"), **National Debtline** ("Free debt advice over the phone and online"), **MoneyHelper** ("Free government-backed money guidance"), **Citizens Advice** ("Free local advice on debt and benefits"). intro = a gentle, non-judgmental line.
  - Non-UK: `resources=[]`, region=null, intro = "Free debt advice is available — look for a registered non-profit debt-advice service or your country's financial regulator/ombudsman. Avoid services that charge up-front fees." (Do NOT name foreign orgs we can't verify.)
  - `shouldShowDebtAdvice`: true when `safeToSpend <= 0 || walletBalance < 0`.
  - Tests `__tests__/debtAdvice.test.ts` (≥6): UK has the 4 named free services + non-empty intro; non-UK empty resources + generic intro; shouldShow true at/below 0, false above; resources all framed as FREE.
- `components/DebtAdviceCard.tsx` (NEW): gentle amber/supportive (NOT alarming) card — title `translateUiString('Free support is available')`, intro, the resource list (name + what), and a footer disclosure `Not financial advice. These are free, independent services.` Use `components/Pressable.tsx` only if a resource is tappable (keep static/no external links this pass — names only, to avoid link-safety issues). All copy via `translateUiString`.
- Surface (discoverability — BOTH):
  1. **Contextual:** in `app/(tabs)/audit.tsx`, when `shouldShowDebtAdvice({safeToSpend, walletBalance})` (source these from the same hook the audit/dashboard already uses — grep; if not readily available there, source from `deriveSafeToSpend`), render `<DebtAdviceCard region={profileRegion}/>` near the top of the audit content.
  2. **Always-reachable:** add a Profile → Money Tools row "Free money support" → a new `app/debt-help.tsx` screen rendering `<DebtAdviceCard region={region}/>` (register `/debt-help` in `app/_layout.tsx` mirroring `/compare`). STOP-report where you placed the row.
- Analytics: `Analytics.debtAdviceShown({ context })` (on card mount, context 'audit'|'debt_help'), `Analytics.debtAdviceOpened()` (Profile row tap).
- Gate: tsc(0 new), jest debtAdvice + full suite, eslint new files.

## H-FINAL REPORT (to Opus)
Per sub-feature (A/B/C): files touched; for B paste the migration + the live-table confirmation; for C paste `lib/debtAdvice.ts` (getDebtAdvice + shouldShow); where the Profile rows + screens were registered; raw gate output (tsc grep changed = 0 new; jest new tests + full-suite tail; eslint); any STOP/deviation. Concise; let code + raw output speak.
