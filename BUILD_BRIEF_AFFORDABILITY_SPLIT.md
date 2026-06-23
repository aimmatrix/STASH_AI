# BUILD BRIEF — STASH: Affordability + Product Discovery, Merchant Savings Nudge, Itemized Receipt Split

Source of truth for a 3-feature build, referenced by `/goal`. App = React Native (Expo, RN 0.81 Fabric) + Supabase (Postgres + edge functions) + Gemini (`gemini-proxy` edge fn) + RevenueCat. Atlas = text chat AI (`app/(tabs)/chat.tsx`); Solon = voice AI.

---

## 0. EXECUTION MODEL (model orchestration — follow strictly; this is also the token-saving plan)

**Roles**
- **OPUS = planner + reviewer (judgment).** Does ALL ideation, architecture, and decomposition. For each feature, opus writes a precise, unambiguous task spec for the builder: exact files to touch, function signatures, data shapes, acceptance tests. Opus reviews every diff and every test result and decides pass / move-on or issues a corrective spec. Opus specifies; it never hand-waves.
- **SONNET = builder + tester (mechanical).** Implements STRICTLY to opus's task spec — no architecture decisions, no scope changes. If the spec is ambiguous or reality differs from it, **STOP and report to opus** rather than improvise. Runs `tsc` + lint + jest and the xcodebuild-MCP simulator tests, and reports RAW results (errors, logs, screenshots) back to opus.

**Loop, per feature**
1. Opus plans the feature → emits the task spec.
2. Sonnet builds exactly to spec; runs `tsc` + lint + jest; fixes only mechanical errors that stay within spec.
3. Sonnet runs xcodebuild MCP (`build_run_sim`), drives the real user flow, captures `screenshot`/`snapshot_ui`, and reports raw results to opus.
4. Opus reviews the diff + the test results. **Pass → next feature. Fail → opus diagnoses, issues a corrective spec, return to step 2.** Do not move on until opus confirms.

**Token discipline:** opus output = specs + reviews only (no boilerplate); sonnet generates the bulk of code/text. Never re-read a file already read this session; prefer `.wolf/anatomy.md` over full reads; prefer Grep over reads.

---

## 1. GROUND RULES (read before any code)

1. **OpenWolf:** read `.wolf/anatomy.md` BEFORE opening any file; check `.wolf/cerebrum.md` Do-Not-Repeat + `.wolf/buglog.json` BEFORE coding; after each unit append to `.wolf/memory.md` and log fixes to `.wolf/buglog.json`.
2. **REUSE, don't rebuild.** Confirm exact paths via anatomy.md. Known anchors (verify):
   - Atlas context: `hooks/useChatContext.ts` `buildSystemPrompt()` already injects wallet balance, safe_to_spend, monthly_income, is_irregular_income, next_payday, stretch_horizon_days, pots, goals, category_budgets, active_subscriptions.
   - AI backend: `supabase/functions/gemini-proxy/index.ts` (actions incl. atlas_chat, ai_insights, scan_transactions; Pro-gating via PRO_ACTIONS).
   - Receipt/vision OCR path already exists (screenshot scanner `scan_transactions`) — reuse its Gemini-vision call for receipt scanning.
   - Split bill ALREADY EXISTS: `splitbill-create` edge fn + split-bill tables/participants. EXTEND it; do not rebuild.
   - Money: `lib/parseMoneyInput.ts` (locale-aware). Budget canonicalizer: `lib/budgetCategories.ts`. Subscription math: `lib/subscriptionMath.ts`. Pro: `lib/subscription.ts` / `lib/proFeatures.ts`. Notifications: `lib/notificationService.ts` + lifecycle-push/pg_cron pattern. Analytics: `lib/analytics.ts` wrapper.
   - UI: import Pressable from `components/Pressable.tsx`, TextInput from `components/TextInput.tsx` (Fabric wrappers — mandatory). New strings → supplementalStrings for all 7 non-English languages.
3. **Gotchas:** Gemini JSON calls need `thinkingConfig:{thinkingBudget:0}` + generous maxOutputTokens or output truncates. iOS camera/photo crashes natively if `Info.plist` lacks NS*UsageDescription — verify keys exist. Split-bill inserts: NOT NULL amount_owed_local / source_currency / exchange_rate. Supabase migrations have drifted from live DB — pull live `pg_get_functiondef` before any CREATE OR REPLACE; add RLS (split-member only). Respect column-level GRANTs on profiles.
4. **Branch:** confirm the active dev branch (likely `pro-tier`, not `main`) and branch a feature branch off it. Atomic commits per logical unit. Do NOT push unless asked.

**Build order:** Phase 0 (shared foundations — build + verify first; features depend on them) → Phase 1 (the 3 feature surfaces are largely independent; may run one builder per feature with clear file ownership) → Phase 2 (i18n, analytics, polish). Run the per-feature VERIFICATION GATE before moving on.

---

## 2. FEATURE A — "What can I afford?" affordability engine + product discovery in Atlas

### A1. Affordability engine — `lib/affordability.ts` (pure, unit-tested)
Answer "can I afford a £P one-off purchase?" using **payday-headroom**, NOT raw daily safe-to-spend. A big one-off is a planned drawdown — model its impact across days until payday.

Inputs (derive from existing context; do NOT double-count — inspect how existing `safe_to_spend` is computed and reconcile):
- balance, nextPayday, expectedIncome, isIrregularIncome
- committed = bills/subscriptions due before nextPayday (active_subscriptions billing dates) + known scheduled outflows
- daysUntilPayday, safetyBuffer (configurable floor, e.g. £20 / user-set)
- protectedSavings = active goal/pot contributions (default: don't raid goals)

Model (refine; keep consistent with existing safe_to_spend semantics):
- discretionaryPool ≈ safe_to_spend_daily × daysUntilPayday.
- newDailySafeToSpend(P) = max(0, (discretionaryPool − P) / daysUntilPayday).
- Verdict tiers for price P:
  - **GREEN (comfortable):** P ≤ discretionaryPool × ~0.6 AND (balance − P) ≥ committed + safetyBuffer → "Yes — you'll still have ~£X/day until [payday]."
  - **AMBER (affordable with impact):** within pool & bills safe, but above comfort → return before/after: "Your daily safe-to-spend drops from £A to £B for the next N days until [payday]." User chooses Go ahead / Maybe later. Advisory only — do NOT auto-create a transaction; optionally offer "add as planned expense" / "remind me."
  - **RED (not now):** P > discretionaryPool OR breaches committed+buffer OR needs goals/overdraft → name the specific shortfall ("you'd be short for [subscription] on [date]") and offer: (1) wait until payday (N days → £Y available), (2) a save-up plan that creates a goal/pot "Save for [item]" at £X/week ready in W weeks (reuse existing goals/pots), (3) cheaper alternatives under the GREEN ceiling (→ A2).
- Open-ended "what watch can I afford" (no P): return greenCeiling (comfort threshold) + amberCeiling (pool); feed both to product discovery.

### A2. Product discovery + monetization
- New gemini-proxy action `product_discovery`: inputs = query (e.g. "watches"), greenCeiling, amberCeiling, currency, user country/region (profiles) → returns 2–4 picks `{name, est_price (mark approximate), retailer, why_it_fits, fit_tag: green|amber}`. Structured output; thinkingBudget:0 + generous maxOutputTokens.
- Monetization layer — pluggable provider abstraction `lib/productSuggestions.ts`:
  - **AFFILIATE (default ON):** the AI-generated picks; wrap retailer links via `lib/affiliate.ts` (Skimlinks/Sovrn auto-wrap config, or Amazon Associates tag / eBay EPN). If no affiliate keys configured, return plain URLs — feature still works, no commission. Always render a one-line disclosure ("STASH may earn a small commission, at no extra cost to you").
  - **SPONSORED/THRAD (feature-flagged, default OFF):** FREE tier only; only when flag on; post-filter every item to ≤ amberCeiling; exclude any financial product (BNPL/credit/loans); clear "Sponsored" label. Build the integration point + flag; leave keys unset.
- UI: inline product cards in Atlas chat showing price, fit tag, the A1 affordability sentence, disclosure, tap → affiliate/in-app browser. Add a new Atlas response type (alongside chat/simulation) e.g. `affordability` carrying verdict + optional product cards.
- Analytics: affordability_check, product_discovery_view, product_card_tap, affiliate_link_click, save_plan_created.
- Gating default (flag for founder): affordability check + product discovery FREE; Thrad slot free-tier only.

---

## 3. FEATURE B — Merchant savings nudge (reframed to data we actually have)

We do NOT capture line items from bank data — only merchant + total + category. Compare AVERAGE BASKET / total spend per merchant within a category from the user's OWN history. Be honest, gentle, non-presumptuous (acknowledge there may be a reason).

### B1. `lib/merchantNormalize.ts`
Normalize merchant strings to a canonical brand (Tesco / TESCO / Tesco Express → "Tesco"); mapping + fuzzy rules; unit-tested.

### B2. Comparison logic (deterministic in code, not LLM — trust matters)
- Per (category, normalizedMerchant) over ~90d: avg basket, visit count, total, last date. Require ≥3 visits per merchant.
- Within a category where the user shops at ≥2 merchants: if pricier avg basket exceeds cheaper by ≥15% AND ≥£N absolute → candidate: "Your average [category] trip is £A at [pricier] vs £B at [cheaper] — shopping more at [cheaper] could save ~£S/month." Use only the user's own data (optionally augment with a known-cheaper-chain map, marked softer).
- Guards: phrase as observation + question, never a scold; dismissable; per-category opt-out; cooldown (~4 weeks); frequency cap. LLM may ONLY phrase the final sentence — the numbers come from code.
- Delivery: ai_insights-style card in the insights/audit surface AND optionally a weekly push (reuse notificationService + pg_cron / lifecycle pattern).
- Analytics: merchant_nudge_shown / clicked / dismissed.

---

## 4. FEATURE C — Itemized receipt scan → split bill with quantities (EXTEND existing split bill)

Find and extend the existing split-bill feature; do not rebuild. Honor NOT NULL amount_owed_local/source_currency/exchange_rate; add RLS (split-member only).

### C1. Receipt OCR — gemini-proxy action `scan_receipt_items`
Reuse the existing screenshot-scanner Gemini-vision call. Return `{merchant, total, currency, date, line_items:[{name, qty, unit_price, line_total}], tax, service, discount}`. thinkingBudget:0 + generous maxOutputTokens.

### C2. Reconciliation
Total is the source of truth. If Σ(items)+tax+service−discount ≠ total (e.g. £50+£25+£10+£14 = £99 vs a £100 total), compute the remainder, surface it as an editable "Unreconciled £X" line, let the user fix/add. Never silently drop money.

### C3. Data model
Add `split_line_items` (id, splitbill_id, name, quantity, unit_price, line_total, currency, kind: item|tax|service|discount) and `split_item_claims` (line_item_id, participant_id, claimed_qty, claimed_amount). Migration per the drift/RLS rules.

### C4. Quantity-claim math — `lib/splitMath.ts` (pure, unit-tested)
Item has qty Q and unit_price U (line_total = Q×U). A participant claims q ≤ remaining qty; share = q×U. Track remaining_qty = Q − Σclaims; validate Σclaimed ≤ Q. Worked example to encode: "Chicken wings" unit_price £4; participant claims 10 → owes £40; remainder stays unclaimed until taken. Modes: per-item quantity claim (above); "split evenly" for shared lines (table drinks) = line_total / numParticipants. Tax/service/discount distributed PRO-RATA to each participant's claimed item subtotal. Rounding: ensure Σ(participant totals) == bill total exactly; leftover penny → organizer. Unclaimed remainder at settlement → split evenly OR to organizer (configurable).

### C5. UI flow (Fabric wrappers, parseMoneyInput, i18n ×7)
1) Receipt capture (reuse existing image picker/camera + permission flow; verify Info.plist NS keys).
2) Item review/edit (editable list; add/remove/edit qty & price; fix reconciliation).
3) Add participants (reuse existing participant picker).
4) Per-participant claim screen: tap items, set quantity, live running totals per person + visible unassigned remainder.
5) Confirm → create split bill + claims via the extended splitbill-create; show who owes what.
- Analytics: receipt_scanned, split_items_created, split_claim_made, split_finalized.

---

## 5. VERIFICATION GATE (run after EVERY feature, before moving on — opus/sonnet split)

1. **Sonnet:** `tsc` clean, eslint clean.
2. **Sonnet:** jest — add unit tests for the pure functions: affordability tiers (green/amber/red, no double-count), quantity-split + tax pro-rata + rounding, reconciliation remainder, merchant comparison threshold. Cover edge cases.
3. **Sonnet:** xcodebuild MCP on iOS simulator: `session_show_defaults` → `build_run_sim` → drive the real flow (type "what watch can I afford?" in Atlas; scan a sample receipt and split it across 2–3 people with a partial-quantity claim; trigger a merchant nudge on seeded data) → `screenshot`/`snapshot_ui`. Report RAW results + screenshots to opus.
4. **Opus:** review the diff + the xcode test results. Pass → next feature; fail → issue corrective spec to sonnet. Log learnings/bugs to cerebrum + buglog.

---

## 6. REPORT AT END
Per feature: what shipped, tests passing, simulator screenshots, and a **FOUNDER-DECISIONS** list (sensible defaults chosen + flagged): affiliate network + keys, Thrad flag (default OFF), per-feature Pro-gating, product-discovery region/currency coverage, anything deferred.
