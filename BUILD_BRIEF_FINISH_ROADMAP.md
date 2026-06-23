# BUILD BRIEF — Finish the "Beat the Competitors" Roadmap (autonomous, overnight)

Source of truth for `/goal`. App = React Native (Expo, RN 0.81 Fabric) + Supabase (Postgres + edge fns) + Gemini (`gemini-proxy`) + RevenueCat. Atlas = text chat AI (`app/assistant/[id].tsx`); Solon = voice AI. Branch: `feat/affordability-split-receipt`.

**Mission (one sentence):** Finish building, fully wire (with real in-app navigation — never deep-link-only), and click-through-verify every feature in the roadmap derived from `MARKET_RESEARCH.md`, looping until a research-coverage audit confirms we address everything in that file that doesn't require bank-sync.

Read these first and treat as authoritative context:
- `MARKET_RESEARCH.md` (repo root) — the 9-section market research this whole effort serves. The definition of done is measured against THIS file.
- `.build-specs/feature-D-complaint-assistant.md` — Phase 1 spec (built).
- `.build-specs/feature-E-roundups-payday-potlock.md` — Phase 2 spec (built).
- Memory: `project_competitor_roadmap_2026-06-23` (roadmap state).

---

## 0. EXECUTION MODEL (follow strictly — this is also the token-saving plan)

**Roles**
- **OPUS = architect + reviewer (judgment).** Does ALL ideation, architecture, decomposition. For each unit, writes a precise, unambiguous task spec for the builder: exact files, signatures, data shapes, acceptance criteria, and the EXACT user click-path to verify it. Reviews every diff, every gate result, every verification screenshot, and decides pass / corrective-spec. When a verification fails, OPUS diagnoses the root cause from the screenshots/logs and writes Sonnet a specific fix spec. Opus specifies; it never hand-waves.
- **SONNET = builder + tester (mechanical).** Implements STRICTLY to Opus's spec — no architecture decisions, no scope changes. If the spec is ambiguous or reality differs, STOP and report to Opus rather than improvise. Runs `tsc` + lint + jest, AND drives the iOS simulator via the **xcodebuild MCP as a real customer** (taps, scrolls, types — see §4), capturing `screenshot`/`snapshot_ui`, and reports RAW results back to Opus.

**The loop, per unit (feature or fix):**
1. OPUS plans → emits task spec (incl. the click-path to verify).
2. SONNET builds exactly to spec; runs `tsc` + lint + jest; fixes only mechanical errors within spec.
3. SONNET runs the **xcodebuild MCP click-through** (§4): build+launch, then navigate AS A USER from app launch to the feature, exercise it, capture screenshots/snapshots. Reports raw results + screenshots.
4. OPUS reviews the diff + gate + the click-through evidence. **Pass → next unit. Fail → OPUS diagnoses and issues a corrective spec → return to step 2.** Do not move on until OPUS confirms the feature both builds AND is reachable+working by tapping.

**Token discipline:** Opus output = specs + reviews only. Sonnet generates the bulk of code/text and runs the tools. Prefer Grep over full reads; never re-read a file already read this session. Use the existing specs/anchors instead of re-investigating.

**You are allowed to PIVOT.** If a planned approach is wrong, a feature doesn't fit, or the research implies a better solution, Opus may re-architect — just record the pivot and why.

---

## 1. CURRENT STATE (do not rebuild — verify, wire, and extend)

**Phase 1 — AI Complaint Assistant: BUILT.** Files: `lib/complaints.ts` (+tests), `lib/complaintService.ts`, `app/complaints/{index,new}.tsx`, `components/ComplaintCard.tsx`, migration `20260623000000_complaint_assistant.sql` (APPLIED to prod), gemini-proxy `complaint_draft` action (DEPLOYED). Gating: Pro + 1 free draft (`FEATURE_FLAGS.complaintAssistant`). Entry point added to Profile → Money Tools. Atlas `complaint` response type wired in `gemini_v2.ts` + `app/assistant/[id].tsx`.
  - **TODO this run:** verify BOTH entry paths work by tapping (Profile→Money Tools→Complaint Assistant, AND Atlas chat detecting "I was charged twice by X" → ComplaintCard → composer). Confirm the analytics/i18n wiring is present and the screen is fully reachable.

**Phase 2 — Roundups + Payday auto-save + Pot locking: BUILT.** Files: `lib/roundup.ts` (+tests), `lib/autoSaveRules.ts`, `lib/potLock.ts`, `app/auto-save.tsx`, `components/QuickExpenseModal.tsx` (roundup hook), `lib/wallet.ts` (lock guard), `app/(tabs)/spending.tsx` (locked-withdraw confirm), migration `20260623000001_auto_save_and_pot_lock.sql` (APPLIED), `supabase/functions/payday-autosave` (DEPLOYED cron). Gating: FREE. Entry point added to Profile → Money Tools ("Auto-save & Round-ups").
  - **TODO this run:** verify by tapping: Profile→Money Tools→Auto-save & Round-ups (toggle, choose nearest-£, set destination pot, save). Pot-lock: Spending tab → ensure a pot exists (create one via UI if none) → lock it → attempt withdraw → confirm the friction dialog appears. Roundup: add an expense via the quick-expense flow → confirm a round-up transfer into the pot (and that internal/transfer categories are NOT rounded).

**Known wiring caveat:** the shared-file wiring (`lib/analytics.ts` events, `constants/i18n/supplementalStrings.ts` ×7, the Profile entry rows in `app/(tabs)/profile.tsx`, Atlas type in `gemini_v2.ts`/`gemini-proxy`) is present in the working tree but co-mingled with OTHER in-flight features (personality/drift/affordability). It is LIVE when the app runs from Metro. Verify it's intact; if any wiring is missing, add it.

---

## 2. RESEARCH-COVERAGE WORK LIST (the bar for "done" — re-verify each against the live codebase before building)

For EACH item: Opus first checks whether STASH already does it (grep/read). If yes → mark covered + verify by tapping. If no and it's buildable without bank-sync → build it. If it requires bank-sync/credit-bureau data → mark **DEFERRED (out of scope: needs bank-sync)** with a one-line reason. Nothing in `MARKET_RESEARCH.md` may be left unaddressed (built, covered, or explicitly deferred-with-reason).

**Build queue (in order):**

### Phase 1 & 2 — FINISH (verify + wire)
Per §1 TODOs. These are the highest priority because they're built but unverified end-to-end via tapping.

### Phase 3 — Aggregation-to-action (§7 gap #4: "apps provide data but lack in-app execution")
Make EVERY insight/recommendation card carry a one-tap action that performs or routes to the fix — no dead-end advice.
- Opus: inventory every card that currently shows advice without an action — Strategic Audit insight cards (`components/AIAuditCarousel.tsx` / `app/(tabs)/audit.tsx`), the merchant "smart swap" nudge, the financial-personality overspend triggers, weekly recap, daily insight. For each, define the natural action (e.g. "Create a Save Plan", "Set a budget for {category}", "Draft a complaint", "Open the subscription", "Start a round-up rule", "Lock a pot").
- Build a shared `InsightAction` pattern (a typed action descriptor + a single handler/router) so any card can render a consistent action button that deep-routes INSIDE the app to the right screen with the right prefill. Wire it into each card surface.
- Acceptance: from the Audit tab, tapping a card's action lands the user on the correct screen/flow with context prefilled — verified by tapping.

### Phase 4 — Positioning (§4, §5, §9)
- **"How STASH compares" card:** a transparent comparison surface (in the paywall and/or Profile) showing STASH price + features vs the rivals' paywalled tiers (YNAB/Monarch ~£14.99/mo, Emma "Ultimate", etc., from §4). Data hard-coded from the research (cite figures). Reachable via a real entry point.
- **Trust messaging (§5):** a clear "STASH is read-only / we never move or hold your money" trust statement where it builds confidence (onboarding and/or paywall and/or Profile). Digital-bank trust is only 21% — lean into transparency.
- **Student / Gen-Z acquisition angle (§9):** surface the existing referral loop with a student-friendly framing/entry (no new backend if the referral system already covers it — just messaging + an entry point). If it needs backend, Opus decides build-vs-defer.

### Phase 5 — Research gaps (decide build-vs-defer, then build the buildable ones)
- **Automated bill/subscription switching (§3 inertia, Plum):** STASH has a subscription audit. Add a "find a cheaper alternative / is this still worth it?" nudge on tracked subscriptions (AI-suggested cheaper options or a cancel/renegotiate prompt — reuse the affordability/product-discovery + complaint patterns where useful). If true "switching" needs provider APIs/bank-sync → build the *nudge* and DEFER the auto-switch with reason.
- **BNPL / DPC tracking (§9, 20% use it):** let users see/track Buy-Now-Pay-Later obligations (e.g. a category/flag on recurring payments or a manual BNPL entry) and surface upcoming BNPL due-dates. If it strictly needs bank-sync → DEFER with reason, but prefer a manual-entry path so it's buildable.
- **Debt-advice gap (§9, only 22% sought advice):** when Atlas/Audit detects financial distress (e.g. persistent negative safe-to-spend, overdraft reliance), surface a non-judgmental "get free debt advice" pointer (region-aware, deterministic like the complaint rights — e.g. UK→StepChange/National Debtline/MoneyHelper; generic elsewhere). Trust rule: the resources/eligibility come from code, not invented by the LLM.

---

## 3. THE CLICK-THROUGH VERIFICATION PROTOCOL (xcodebuild MCP — as a REAL customer)

**HARD REQUIREMENT — discoverability:** every feature MUST be reachable by a normal user tapping from app launch through the app's own navigation (tab bar, Profile menu, a card, an Atlas reply, a paywall). A feature reachable ONLY by a deep-link/URL is NOT done. Verification MUST reach each feature by tapping — **deep links / `simctl openurl` are FORBIDDEN as a verification method** (they prove the route exists, not that a user can find it). If a feature has no tappable path, that's a bug → add the entry point.

**Per-feature verification flow (Sonnet drives, Opus reviews the screenshots):**
1. `session_show_defaults` → confirm sim/scheme set (sim = booted iPhone; UDID via `list_sims`). Build+launch the app: `build_run_sim` (or install+launch the dev client). If JS-only changes, a reload is fine, but at least one full `build_run_sim` per session.
2. From the app's HOME screen, use `snapshot_ui` to read the hierarchy, then `tap`/`swipe`/`type` to NAVIGATE like a user to the feature's entry point. Capture `screenshot` at each meaningful step.
3. Exercise the feature end-to-end (fill inputs, toggle, save) and capture the result state.
4. Report RAW: the tap path taken, screenshots at each step, any redbox/console error, and whether the end state is correct.

**Concrete click-paths to verify (Opus: refine against the real UI):**
- **Complaint Assistant (A):** launch → Profile tab → Money Tools → "Complaint Assistant" → New complaint → pick issue, type merchant + "what happened" → "Draft my complaint" → review (letter + "Your rights") → Save & track → confirm it appears in the tracker with a status pill.
- **Complaint Assistant (B):** launch → Atlas/chat → type "I was charged twice by Netflix for £12" → a ComplaintCard appears in the reply → tap "Draft my complaint" → lands in the composer prefilled.
- **Auto-save & Round-ups:** launch → Profile → Money Tools → "Auto-save & Round-ups" → enable round-ups, pick nearest £1, choose a destination pot, Save; enable payday auto-save, Save.
- **Round-up behaviour:** launch → add an expense via the quick-expense flow → verify a round-up moved the spare change into the chosen pot (and an internal/"Manual Stash"/"Goal" category did NOT trigger a round-up).
- **Pot lock:** Spending tab → create/lock a pot with a lock-until date → attempt to withdraw → verify the lock-confirmation friction appears.
- **Aggregation-to-action (Phase 3):** Audit tab → tap an insight card's action → verify it routes to the correct screen with prefill.
- **Positioning (Phase 4):** open the paywall (and/or Profile) → verify the "How STASH compares" card and trust messaging are visible and reachable.
- **Phase 5 items:** verify each new nudge/surfacing appears in its real location and its action works.

**Demo-account + PROD caveats (from memory):**
- The simulator's logged-in account is the **marketing demo (Alex Carter, Pro)** and **writes to the PROD database.** Be careful: clean up any test artifacts you create (delete test complaints/pots/auto-save rules you added) so the demo's curated state isn't disturbed; or use obviously-labelled test data and remove it.
- Because the demo is **Pro**, the complaint "1 free draft then paywall" free path can't be exercised by tapping. Verify the Pro path end-to-end via tapping; verify the free-gating via the `consume_complaint_draft` RPC logic + unit tests + the 402→`openPaywall` code path (Opus reviews the code, not a live free account).
- Screenshot gotchas: scroll to reveal content; watch for redboxes; relaunch after StyleSheet changes (Fast Refresh leaves styles stale).

---

## 4. GATES (run after EVERY unit, before moving on)
1. **Sonnet:** `npx tsc --noEmit` — grep the changed files; they must add **0 new errors** (project has ~52 pre-existing unrelated errors — ignore those).
2. **Sonnet:** `npx eslint <changed files>` clean.
3. **Sonnet:** `npx jest <new/affected tests>` green; add unit tests for every new pure function (round-up-style math, region/rights-style deterministic logic, action descriptors). Then the **full suite** must stay green.
4. **Sonnet:** the xcodebuild MCP click-through (§3) — real taps from launch, screenshots captured.
5. **Opus:** review diff + gate + screenshots → pass or corrective spec.

---

## 5. PROJECT GOTCHAS (MANDATORY — these break overnight runs)
- **Fabric wrappers:** import `Pressable` from `components/Pressable.tsx` and `TextInput` from `components/TextInput.tsx` — NEVER from 'react-native'.
- **i18n ×7:** every new user-facing English string → `constants/i18n/supplementalStrings.ts` for ar/de/fr/es/it/nl/tr (genuine native translations; keep `{...}` placeholders verbatim), rendered via `translateUiString`.
- **Gemini JSON calls:** `...({ thinkingConfig: { thinkingBudget: 0 } } as any)` + `responseMimeType:'application/json'` + generous `maxOutputTokens`, or output truncates. Slice first `{`..last `}` to repair.
- **Migrations:** local migrations have DRIFTED from prod — before any `CREATE OR REPLACE`, pull the LIVE `pg_get_functiondef` (Supabase MCP, project `inilmwnucqhxdnznlidt`). New tables: owner RLS + GRANT to `authenticated`. `profiles` has COLUMN-LEVEL grants — a new client-writable profiles column needs `GRANT UPDATE (col)`. Entitlement columns must be added to the `guard_profile_entitlement_columns()` trigger. **Do NOT apply migrations or deploy edge fns blindly — Opus reviews, then applies/deploys deliberately.**
- **transactions:** inserts MUST set `type` ('expense'/'income') or balance won't move; exclude internal/'Manual Stash'/'Goal'/'Adjustment' rows from spend logic (see `lib/transactionFilters.ts`).
- **goal_contributions:** CHECK(amount>0) + NOT NULL source_amount/source_currency/exchange_rate; withdrawals via `goal_withdrawals`/`withdrawn_amount`, never negative rows. Reuse `transfer_to_pot`/`moveMoneyToPot`.
- **Pro 402:** Pro-gated edge fns 402 for free users; classify via `lib/functionsErrorInfo.ts` `isProRequiredError` → `openPaywall`, never console.error.
- **OpenWolf is RETIRED** — do NOT read/write `.wolf/*`.

---

## 6. COMMIT POLICY (protect the work overnight)
- Commit each VERIFIED unit as an atomic commit on `feat/affordability-split-receipt` (the work is otherwise untracked and vulnerable to `git clean`). Conventional messages (`feat(...)`, `fix(...)`), end with `Co-Authored-By: Claude Opus 4.8 <noreply@anthropic.com>`.
- Shared files (`lib/analytics.ts`, `supplementalStrings.ts`, `app/(tabs)/profile.tsx`, `gemini_v2.ts`, `gemini-proxy`) are co-mingled with other features — when committing them, scan the staged diff for unrelated-feature markers and prefer committing the new/clean files separately; a single consolidated "wire-up" commit for the shared integration at the end is acceptable. **Do NOT push** unless explicitly asked.
- If the git index/HEAD looks shuffled (this branch was reset externally before), STOP and report rather than guessing — verify with `git cat-file -e HEAD:<file>` before any history operation. Never force-push or hard-reset.

---

## 7. DEFINITION OF DONE (loop until ALL true)
1. Every Phase (1–5) feature is **built, wired with a real in-app entry point, and click-through-verified** from app launch (no deep-link verification). Opus has signed off on each from screenshots.
2. `tsc` (0 new), eslint clean, jest full-suite green.
3. **Research-coverage audit:** Opus walks `MARKET_RESEARCH.md` section by section (and the Top-15 insights) and produces a final matrix: each item = COVERED (already in STASH, verified) / BUILT (this run, verified) / DEFERRED (out of scope: needs bank-sync — with reason). NOTHING unaddressed. If the audit finds an uncovered buildable item, spec it → build → verify → re-run the audit. Keep looping.
4. All verified work committed (not pushed).

## 8. FINAL REPORT (to the founder, in the morning)
- Per feature: what shipped, the click-path verified, key screenshots, tests passing.
- The full research-coverage matrix (§7.3).
- A FOUNDER-DECISIONS list: gating choices made, anything deferred (with reason — especially bank-sync-dependent items), pivots taken, the EAS-build reminder (client is dormant until an `eas build` ships it; no EAS Update configured), and any migration/edge-fn deploys performed.
