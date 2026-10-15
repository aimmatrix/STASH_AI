# Solon currency correctness and understandable money answers: plan and evidence matrix

> **Final status (15 Oct 2026): shipped.** Client half is live in the combined session09 OTAs (iOS `287dc5bb`,
> Android `77f6963d`). Server half is live in `gemini-proxy` (first as v191, then carried by v192/v193; the live
> function was v196 with `verify_jwt` off when last read on 15 Oct). The server source, tests and this evidence
> reached main in PR #125. The "Handoff" and "Server deploy" sections below were written on 14 Oct and the deploy
> section is corrected: v191 was a mistake that later deploys repaired. Worktrees and branches named below are deleted.

Session: Solon currency/units workstream (14 Oct 2026). Worktree `../STASH_AI-solon-currency`,
branch `codex/solon-currency-units`, base `origin/main` @ `3a9cca39` (fetched 14 Oct 2026).
`node_modules` is a symlink to `../STASH_AI-scan-discovery/node_modules`: identical `package-lock.json`,
so no dependency changes. Disk had about 6.6 GB free at the start.

Orchestration: Opus 5.5 (`claude-opus-5-5`) orchestrates and reviews. Sonnet subagents
(`model: sonnet`) investigate, build and test. Two Sonnet read-only traces (client and server)
produced the code map summarised below.

## Ownership boundaries

| Owns (this session) | Does not own |
|---|---|
| Amount provenance, ISO currency, major/minor units and spoken precision in Solon | Language resolution, linguistic quality, the English lock (Sol language session) |
| The money rule in the Solon voice prompt (one appended block plus a parameterised spoken-rule example) | Persona/character wording (`solonCharacters.ts`, the solon-conv-a* and solon-responses-v2 branches) |
| `lib/voice/speakableText.ts` amount expansion | TTS provider routing, ElevenLabs language pinning |
| Currency resolution in `lib/atlasContext.ts` and the subscription currency label in `lib/gemini_v2.ts` | Free scans, Klarna/BNPL, theme, support tickets (deferred or other sessions) |

Concurrent branches that touch the same files are `fix/solon-responses-v2` and `codex/solon-conv-a1-integration`
(`atlasPrompt.ts`, `personaCore.ts`, `solonCharacters.ts`, `gemini-proxy/index.ts`). Our edits to
`atlasPrompt.ts`/`personaCore.ts` stay small and self-contained so the Session 09 integration can merge them.

## Request-context contract (money)

The client request already carries `currency_code` and `currencySymbol`. The server resolves
payload first, then profile. This workstream keeps that contract and adds:

- `currency_code` is a supported ISO code or omitted. It is never a `USD` placeholder for "unknown".
  `currencySymbol` is derived from the code via `constants/Currencies.ts`, never defaulted on its own.
- Every context amount carries its own currency marker (the symbol of the row's currency).
  A row in a different currency also carries `currency: "<ISO>"` and is never relabelled.
- The server tells the voice model the ISO code, its spoken unit names and its precision,
  independent of reply language. Language stays with the Sol language contract (`language.ts`).

## Issue → evidence matrix

| # | Report / criterion | Reproduction | Code path | Cause | Owner | Acceptance | Status |
|---|---|---|---|---|---|---|---|
| 1 | Solon says "dollars/cents" for a EUR/GBP user | Prompt inspection: the voice Solon prompt contains no currency instruction. Unit test to assert it. | `_shared/atlasPrompt.ts` `buildSolonSystemPrompt`; `_shared/personaCore.ts:70` `spokenReplyRule` | **Confirmed.** `currencySymbol` is passed into `personaCore` and never used. The voice MODE line names no currency. The only spoken example is "twelve pounds fifty". The model falls back to its priors (dollars) or the example (pounds). | Builder A (server) | The voice prompt names the ISO code, major/minor unit words and precision for GBP/EUR/USD/OMR/NGN/etc. The example uses the user's currency. "Unknown currency" means no currency word and say so. Tests cover GBP, EUR, USD, OMR, unknown, and Dutch+GBP / English+EUR independence. | fixed + unit tests + live A/B |
| 2 | Whole call in dollars after a profile/read failure | Unit: `buildAtlasContext` with a null profile currency yields `$`/`USD` | `lib/atlasContext.ts:102-103,187-188,390-391` | **Confirmed.** `$`/`USD` defaults, applied independently per column. Built once per call and never refreshed. | Builder C (client context) | No `$`/`USD` placeholder. Code and symbol are resolved as a consistent pair from the registry. Unknown leaves the code empty so the server resolves the profile or states it is unknown. Tests cover null/partial/mismatched profile columns. | fixed + unit tests |
| 3 | TTS reads amounts in the wrong unit or unclearly | Unit: `makeSpeakable('EUR 5.99')`, `'5,99 €'`, `'OMR 1.250'`, `'E£20'`, `'12.50 euros'` are not expanded. `'$5'` for a EUR user is read as dollars. | `lib/voice/speakableText.ts` | **Confirmed.** Expansion is by symbol only. ISO-code, trailing-symbol and word forms are unexpanded. EGP/GMD are missing. `fixMinorUnitWords` rewrites euro "cents" to "pence" for a GBP user even when the sentence is about euros. | Builder B (speech) | Code-aware expansion of prefix/suffix symbols, ISO codes, currency words, comma decimals, negatives, zero, large values and 3-dp OMR, in en and nl at minimum. A sentence that names another cent-currency keeps "cents". Matrix test: GBP/EUR/USD × 0.01/0.86/1.00/5.99/1234.56 × en/nl. | fixed + 600+ matrix tests |
| 4 | Unexplained "5.99" | Code: Stash Pro `subscriptions` row has the store price and `currency_code=storefront`. The context mapping drops `currency_code`, and `active_subscriptions` relabels it with the home symbol. | `lib/subscription.ts:1020-1100`, `lib/atlasContext.ts:828-832`, `lib/gemini_v2.ts:1762` | **Confirmed (data lineage).** The store price is shown in the wrong currency with no "what it is" label. Not provable that the screenshot's 5.99 was this row (no video, no user data inspected). | Builder C | Subscription rows keep their own currency (symbol plus `currency` when foreign). The Pro row is labelled as the Stash AI Pro store subscription, billed by the store in its own currency. Never summed with home-currency rows. | fixed (row keeps its own currency, Pro labelled) + unit tests |
| 5 | Unexplained "0.86" | Code: `detectCurrencyQuery` on a voice transcript → `LIVE_EXCHANGE_RATE: … rate: 1 EUR = 0.86 GBP`. Model may quote the bare rate. | `lib/gemini_v2.ts:946-959`, `_shared/atlasPrompt.ts` FX handling | **Suspected.** Plausible source; also possible per-day figures or minor-unit amounts. 0.86 of a currency is correctly spoken "86 pence/cents" after #3. | Builder A | Prompt: never quote a bare rate or a figure without what it is and its period. A conversion states both amounts with currencies, uses only the provided rate, and states the result currency. | prompt rule + live A/B (5/5 state both amounts, no bare rate) |
| 6 | Answers unclear (no "what is this amount") | Prompt inspection | Solon prompt | **Confirmed gap.** No rule ties each figure to its field/period. | Builder A | Money rule: answer the question first, name what each figure is and its period, one next step, missing data means ask or state the limit. Kept short and persona-neutral. | prompt rule + live A/B |
| 7 | STT mishears localized amounts | Whisper vocab is Nigeria-centric (`whisper-stt` VOCAB_PREFIX). The client hint has merchants only. | `app/solon-call.tsx:117` `buildMerchantVocabulary` | **Suspected.** | Builder C | Append the user's currency unit words (from the code) to the client vocabulary hint. No server deploy needed. | fixed (unit words in Whisper hint) |
| 8 | Fallbacks / opening utterances | Audit | `voiceStrings.ts`, `solonCall.ts:465`, `atlasResponse.ts` purchase fallback | Greeting, fillers and errors carry no amounts. The purchase fallback uses `formatMoney` with a symbol, which goes through `makeSpeakable`. | A + B | The fallback sentence is spoken with correct units (test via makeSpeakable). | covered by makeSpeakable |
| 9 | Recap parity | Audit | `app/solon-call.tsx` | There is no end-of-call recap. Captions/transcript use the same speakable text that is spoken. | — | Captions equal the spoken text (existing behaviour, re-verified). | unchanged, verified by code read |
| 10 | Spoken audio proof | Provider synthesis | `tts-stream` (prod) | Needs the provider. See the verification log for what was possible. | Opus | Saved transcript plus audio for representative cases, or the exact gap reported. | NOT DONE: spoken text only (spoken-transcript.md); no audio synthesised |

## Out of scope / not changed

- Subscription prices, store products, balances: untouched. No OTA, no function deploy, no migration.
- `moneyFormat.normalizeCode` defaults a missing code to GBP for server-rendered blocks. This is only
  reachable when neither payload nor profile has a code. It is documented as a follow-up, not changed,
  because it is shared by every action.

## Handoff (14 Oct 2026, written before shipping; superseded by the final status above)

State: implemented and tested, **not committed, not deployed, no OTA**. Worktree `../STASH_AI-solon-currency`, branch `codex/solon-currency-units` off `origin/main` 3a9cca39.

Verification:
- Full jest: 929/934 suites pass; the 5 failures differ between runs (load from parallel sessions) and every one passes in isolation (`auditScreen`, `analyticsContext`, `siteBundles` [fixed, see below], `planSwipeFlow`, `splitNotifyRow`, `aiWhisperRefreshPaywall`, `revenueCatLogoutOrdering`, `standingRequests`).
- `npm run test:release`: 3/3 suites, 25/25 tests.
- `tsc --noEmit`: only the 2 pre-existing errors in `__tests__/groupChatLive.test.ts` (unchanged from main).
- `atlasPrompt` snapshots updated deliberately (4 voice cases: new MONEY ON THIS CALL block and SPOKEN REPLY wording; text-chat snapshots unchanged).
- `resolveCurrencyPair` lives in `lib/currencyPair.ts`, not `constants/Currencies.ts`, because that file is bundled into the marketing site (`siteBundles` freshness test).
- Live A/B on gemini-3.8-flash: see live-eval.md.

Not done:
- Simulator/device check and real audio synthesis. Voice calls need live mic input and the production `tts-stream`; spoken output is evidenced as the exact text sent to TTS (spoken-transcript.md).

Shipping needs both halves:
- `gemini-proxy` deploy for the prompt (server). Compare with the deployed function first; the current prod proxy carries other unmerged work (see memory: atlas memory v2 / group-goal-plan).
- Client OTA for `speakableText` / `atlasContext` / `gemini_v2` (descend from the currently served iOS 2.3.3 and Android 2.3.1 OTA commits).
- The prompt tells the model to write symbols + digits and relies on the client to speak them as words. Older clients without this OTA still have the previous `makeSpeakable`, which already expands £/€/$ symbol amounts, so deploying the server first is safe.

Follow-ups (not changed):
- `supabase/functions/_shared/moneyFormat.ts` `normalizeCode` defaults a missing code to GBP.
- `lib/gemini_v2.ts` `generateSubscriptionAudit` sums subscription rows across currencies.
- Fallback `'GBP'` in `lib/atlasContext.ts` (safe-to-spend home currency) and `lib/gemini_v2.ts` (overdraft display code).

## Server deploy history (14-15 Oct 2026)

What was deployed, and the mistake in it:

- The bundle was the LIVE source at the time of download (v189 = `fix/solon-responses-v2` @6ba4de79 + the
  deployed-only group-plan guard in `index.ts`/`groupPlanReply.ts`), not main, plus `spokenMoney.ts` and the
  `atlasPrompt.ts` / `personaCore.ts` edits (3-way merge; two conflicts resolved to the live wording plus the money rule).
- Pre-deploy, prompt tests on that exact bundle: 549 passed, 3 skipped; only the 4 voice snapshots changed.
- The owner deployed it at 17:58 UTC and the dashboard showed **v191**. After the deploy, the live source matched the
  bundle file for file, and no errors appeared in the function logs.

**What went wrong (found afterwards):**

1. **v191 overwrote a deploy made eight minutes earlier.** The three-free-scans session deployed v190 at 17:50 UTC.
   The bundle for v191 came from a v189 download taken before that, and the live source was not re-downloaded
   immediately before deploying, so v191 dropped the three-scans server change. An earlier version of this section
   called v190 "a CLI artefact"; that was wrong, it was another session's deploy.
2. **v191 turned the login-token check back on.** The deploy command had no `--no-verify-jwt`, so `verify_jwt` became
   true. `supabase/config.toml` says false (the function authenticates itself). The logs checked at the time showed no
   rejected traffic, but that was not established beyond a quick look.

**Repair:** a bundle of v190 plus the three currency files (v192 candidate) was prepared, then superseded by later
deploys from the integration session (v192 session09 bundle, v193 on 15 Oct). The v193 deploy record in
`proxy-deploys/` contains both `spokenMoney.ts` and `freeScanRequest.ts`. On 15 Oct the live function was v196 with
`verify_jwt` false, read from the Supabase API.

**Client half:** shipped inside the session09 combined OTAs. Two OTAs prepared separately from this work were built on
older commits (they would have rolled back later OTAs), were never published, and were deleted.

**Lessons for the next `gemini-proxy` deploy (from any session):**

- Download the live source immediately before building the bundle, and re-compare it with the live source again right
  before deploying.
- Always pass `--no-verify-jwt` and the import map for this function.
- Start from the live source, not from main: production carries work that main may not have yet.
