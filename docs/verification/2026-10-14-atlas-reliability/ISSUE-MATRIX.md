# Atlas reliability — issue-to-evidence matrix (2026-10-14)

Branch `codex/atlas-reliability`, base `origin/main` @ `3a9cca39` (PR #113 merge).
Worktree `../STASH_AI-atlas-reliability`. Orchestrator: Opus 5.5; builders/testers:
Sonnet subagents (model id `sonnet`, verified available via the Agent tool).

Status vocabulary: **open** → **implemented** (code written) → **tested** (Jest) →
**sim-verified** (iOS simulator) → **integrated** (merged to an integration branch) →
**prepared** (ota:prepare) → **deployed/live**. Nothing in this session goes past
"sim-verified"; publication and backend deploys are out of scope.

User reports are treated as reports (no video provided; not watched). Reproduction is
by code path + deterministic tests; native reproduction where noted.

| # | Report | Reproduction / code path | Cause | Owner | Acceptance | Status |
|---|---|---|---|---|---|---|
| R1 | Questions/suggestions "do nothing", response never loads | Tap a send-type starter / deep-link `?ask=` → `armAutoAsk` → fire effect (`[id].tsx` ~3649) nulls `autoAskRef` then calls `sendMessage`. `sendMessage` returns **before its try/finally** on `sending`, `!context`, `!isOnline`, or `isSendingRef` (preflight of another send, roast/find-money/check-in in flight). `queuedAsk` is never cleared and the ref is gone → pending bubble + "Preparing…" forever. | **Confirmed in code**: lost one-shot on a busy/unready refusal. | Builder B (dispatcher) + C (wire) | Every queued ask ends in sent / explicit cancel ("Keep as draft") / actionable error with Retry. Busy refusal re-queues and fires once idle. 50-cycle stress: 0 stuck, 0 duplicates. | tested (Jest); sim pending |
| R2 | Same as R1 when the previous send's `finally` clears a newer queued ask | `sendMessage` finally calls `setQueuedAsk(null)` unconditionally — clears a question armed while the earlier send was in preflight. | Confirmed in code. | C | Finally clears only its own queued text. | tested (Jest); sim pending |
| R3 | Response never loads on slow network | Context fetch (`fetchContext`) has no deadline; Supabase client has no fetch timeout; queued ask waits on `context` indefinitely with "Preparing…" and no Retry. | Confirmed in code (bounded only by OS ~60 s). | C | Context wait bounded (15 s) → "Could not load your money details" + Retry; later success still sends. | tested (Jest, fake timers); sim pending |
| R4 | Dutch: starters send/insert the wrong text | Atlas coach chips "What can I spend today…" / "Give me one money win…" have **no translations in any language** → English shown and sent in Dutch. Insight "Ask Atlas" seeds (`lib/insightActions.ts buildAtlasSeed`) are English-only; generic seed mixes English wrapper + user-language insight, truncated mid-word. Labels double as payload & analytics key (no stable id). | Confirmed in code. | Builder A | Stable intent ids for every starter; payload derived from id via the existing translation system; complete strings for all 7 non-English languages; analytics uses ids. EN/GBP, NL/EUR, NL/GBP produce identical routing. | tested (Jest, all 8 languages); Dutch needs native review |
| R5 | "Some questions do nothing" from dashboard Solon flags / impulse "Discuss" | `app/(tabs)/index.tsx` pushes `?solonFlag=`, `components/SolonImpulseModal.tsx` pushes `?solonImpulse=` (with a seed); `[id].tsx` never reads either param → empty Atlas chat. Fix existed on unmerged `origin/fix/user-feedback-batch` (6c25ed4b) / `origin/cursor/repair-solon-discuss-d1f8`. | Confirmed in code. | A (decode/seed) + C (wire) | Both entries arrive as one queued, localized question that sends once; params cleared so back/forward never re-sends. Persona routing unchanged (Atlas) — rerouting to Solon is the Solon owner's call. | tested (Jest); sim pending |
| R6 | Must create a new chat to see questions again | `showStarters` requires `messages.length <= 1`. | Confirmed in code (by design, but no way back). | C | In an existing chat with an empty composer, a quiet "Suggested questions" disclosure reveals the same list; announces expanded state; hidden while sending/queued/typing; collapses after a pick. | implemented + wiring-tested; sim pending |
| R7 | App unexpectedly returns to the main page | `SimulationCard.onActionPress` (`[id].tsx` ~4588): any model-supplied `suggested_action` other than "Create Sinking Fund" runs `router.navigate('/(tabs)')`. Persona switch uses `replace`. Other candidates checked: back button falls back to chat list; roast "Build me a budget" is an explicit tap. | Partly confirmed (model-controlled navigation). Full native repro pending. | C | Only an allow-listed action id navigates home, and only on an explicit tap whose label says so; unknown actions render no navigation. Native: 20 bg/fg + navigation cycles with 0 route resets. | partly fixed: only exact "Adjust Budget" navigates; full native repro pending |
| R8 | Laggy / jittery | Inline `data` array recreated each render with `new Date()` for the queued row; `renderItem` unmemoized; every keystroke re-renders visible rows, each re-running `safeParseGeminiResponse` + `scrubAtlasReply` ×2–3; full `fetchContext` (≈12 queries + 2 edge fns + RC sync) and a screen-wide `setContext` on **every focus**. | Suspected (code), to be measured. | B (cache + bench) + C | Before/after render-cost measurement in the same mode; tap→busy-feedback ≤100 ms p95 (JS) recorded; focus refetch throttled. | partly fixed: list data memoised, focus refetch single-flight + equal-skip; renderMessage not memoised (deps unbounded); device timing pending |
| R9 | Duplicate quota charge on retry after a client timeout | Client aborts at 30 s; server may already have consumed a free turn and answered (server refunds only its own failures). Tap-to-retry then consumes again. | Confirmed in design; backend change needed. | Handoff (backend) | Documented server idempotency design (request key → consume once / replay reply). Not deployed here. | open: backend handoff |
| R10 | Locale changes behaviour | `lib/simulationProjection.ts isHypotheticalSpendQuestion` and `lib/insightActions.ts classify` are English-keyword regexes. | Confirmed in code. | A (insight seeds) / language owner (free text) | Starters/handoffs route by id, not text. Free-typed text detection handed to language owner with exact interface. | starters/handoffs route by id; free text open (language owner) |

## Interaction contract (decided)

- **prefill** starters (Atlas "Can I afford…", Solon "Should I buy…", "Talk me out of…",
  "I just spent…"): localized half-sentence goes into the composer, keyboard opens,
  nothing sends. Shown only when the composer is empty, so a draft is never overwritten.
- **send** starters (Atlas "What can I spend today…", "Give me one money win…", Solon
  complete questions, insight/handoff seeds): a localized question appears at once as a
  queued user bubble with a status line; it sends through the normal gated path
  (quota, paywall, offline). "Keep as draft" moves it to the composer instead.
- **action** starters ("Find me money", "Roast my spending"): run their dedicated flows.
- Routing/analytics use the stable intent id, never the translated label.

## Gate results (2026-10-14, worktree, uncommitted)

- `npx jest __tests__/atlas __tests__/queuedAskFooter.test.tsx __tests__/chatSession.test.ts __tests__/insightActions.test.ts __tests__/i18n __tests__/screenOverlay.test.tsx __tests__/aiAuditCarousel*`: 59 suites passed, 2226 passed, 23 skipped (exit 0).
- After the requeue bound: `npx jest __tests__/atlas __tests__/queuedAskFooter.test.tsx`: 49 suites passed, 1997 passed (exit 0).
- `npx tsc --noEmit -p .`: 2 errors, both in `__tests__/groupChatLive.test.ts`, which is unchanged from origin/main.
- eslint on changed files: clean. `package.json`/`package-lock.json`: unchanged.

## Opus review changes
- `settle()` now counts `no_context`/`offline` requeues toward `MAX_REQUEUE_ATTEMPTS`, so a disagreement between the fire gate and `sendMessage` ends in `stuck` (Retry / Keep as draft) instead of an unbounded re-fire loop.

## Known follow-ups
- Analytics `chip` values changed from English labels to starter ids (PostHog breakdowns split at this release).
- `renderMessageBody` neighbour grouping uses the FlatList index; with a queued row prepended it is off by one (predates this work).
- `proRefresh` writes are not generation-gated.
- `CompareCard` / `MerchantNudgeCard` / `SubscriptionAuditCard` seeds remain English.
- Merge with the language session's `[id].tsx` edits (`/private/tmp/stash-language-sol`: language-change abort, opener re-localisation, roast intent on armAutoAsk) is required before integration.

## Simulator verification (2026-10-14 18:44–18:50, Atlas-QA SE3 / iPhone SE 3rd gen, iOS 26.4)

Dev client 2.3.3 (build 146) against Metro `localhost:8099` serving this worktree. Signed in (by the owner) as the
marketing demo account (synthetic data, Pro, GBP) on the PRODUCTION backend: 7 real Atlas turns were sent and now
sit in that account's chat history. Evidence = screenshots in this session + `[atlas-diag]` lines from the Metro log.

| Check | Result |
|---|---|
| Prefill starter "Can I afford…" | PASS: composer = "Can I afford ", focused, nothing sent; starters hide while a draft exists and return when it is cleared |
| Send starter in a new chat | PASS: question + "Atlas is doing the maths…" + Stop waiting visible within 1 s; one `started` |
| Send starter in an existing chat (via Suggested questions) | PASS: visible within 0.8 s; tap→feedback 38–57 ms (`ux.tap_feedback`) |
| R6 Suggested questions disclosure | PASS: shown after first reply, expands, label flips to "Hide suggested questions", collapses after a pick |
| R1 busy: second `?ask=` deep link while the first was in flight | PASS: queued, fired after the first finished; both answered in order; 0 drops |
| R5 `solonImpulse` handoff (synthetic payload with a sentinel reason) | PASS: one question "I'm thinking of buying Running trainers for £85.00. What do you reckon?"; reason/seed not leaked; not re-sent on 20 foregrounds |
| R7 20 background/foreground cycles on the Atlas chat | PASS: same conversation, no route reset, no re-send |
| Ledger across the run | 6 `ask.arm` → 6 `started` (+1 new-chat starter), 0 `ask.drop`, no duplicates |

Not verified natively: offline queue (the simulator shares the host network; no per-device toggle), the 15 s context
deadline, the large-device sim, and device performance timing.

### Dutch (NL language, GBP currency), 18:55–18:59, owner-approved temporary language switch

| Check | Result |
|---|---|
| Starter list + disclosure | PASS: every row Dutch, incl. the two formerly English-only Atlas chips; "Voorgestelde vragen" / "… verbergen" |
| Prefill "Kan ik me … veroorloven?" | PASS mechanically: composer = "Kan ik me ", nothing sent. Copy note: the user must finish with "… veroorloven?" themselves; pre-existing translation, for native review |
| Send "Wat kan ik vandaag uitgeven zonder dat er iets misgaat?" | PASS: visible with "Atlas checkt je doelen…" + "Niet meer wachten" within 1 s; Dutch reply with the same £3.21 as the English run |
| `solonFlag` handoff (synthetic, sentinel reason) | PASS: "Solon markeerde Deliveroo voor £23.50. Was dat terecht en wat moet ik de volgende keer doen?"; no reason/id/date leaked; Dutch reply |
| Language restored | `profiles.language` = `en` (read-only SQL check); Region UK / GBP unchanged |
| Final ledger | 9 `ask.arm` → 9 `started`, 0 `ask.drop`, 0 `failed` |

Dutch gaps seen (not regressions): the composer placeholder "Ask Atlas..." stays English; amounts use "£23.50" not
"£23,50"; a flagged (past) spend got an affordability card ("Ja, als je wacht tot vr 16 okt."), i.e. free-text intent
detection (R10, language/routing owner) treats it as a planned purchase.

Observed but out of scope: the affordability prose ("Yes, if you go easy after…") disagreed with its card ("Yes, if
you wait until Tue, Oct 20"); the item name keeps its capital mid-sentence ("buying Running trainers").

## OTA base (for whoever ships this)
Per the paywall-gate session (PR #117, 2026-10-14): the next iOS 2.3.3 OTA must descend from `ce0278de`
(ota/233-pro-gate, on top of live 9a0bc181) and the next Android 2.3.1 OTA from `fcdadfbc` (ota/231-android-pro-gate,
on top of live a1a092bd). Re-check the served manifest commit before any ota:prepare; this branch is based on
origin/main 3a9cca39 and has NOT been prepared or published.
