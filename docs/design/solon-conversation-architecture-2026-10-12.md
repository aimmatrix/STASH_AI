# Solon conversation: architecture note (12 October 2026)

Status: DRAFT by Agent 1 while the other four agents' work is being integrated. Sections marked **PENDING** are filled from the integrated branch and the evaluation. Nothing here is deployed.

Base: `origin/main` `5ea9200f`. Integration branch: `codex/solon-conv-a1-integration`.

## 1. The path of one Solon turn (text and voice)

1. **Client** (`app/assistant/[id].tsx` text, `app/solon-call.tsx` + `lib/solonCall.ts` + `lib/voiceTurnLogic.ts` voice) builds `history` (previous turns only, capped at 24 messages) and sends `userMessage`, `persona: 'solon'`, `voice_call` through `lib/gemini_v2.ts getAtlasResponse`.
2. **`gemini-proxy` atlas_chat** reads character and intensity from the caller's own profile (never the payload), builds an `AtlasTurnInput`.
3. **`deriveAtlasTurn`** (`_shared/atlasPrompt.ts`) classifies intent, extracts standing requests from the history it was sent, and runs `extractPurchase` + `checkPurchase` (`_shared/purchaseCheck.ts`). The result is a `CheckResult` (or null).
4. **`buildSolonSystemPrompt`** assembles: identity -> field dictionary / numeric integrity -> HOW TO ANSWER -> decision playbook -> rules -> style (`SOLON_RESPONSE_STYLE`) -> verdict field -> output schema -> mode line -> character block + intensity -> live context + PURCHASE CHECK + USER SIGNALS -> character tail -> standing requests -> language directive.
5. **`buildAtlasRequest` / `toGeminiRestBody`** give the exact request. Model `gemini-3.8-flash` (`ATLAS_GEMINI_MODEL` secret can override; not verified in production). Thinking `minimal` is raised to `low`; temperature is stripped on 3.x by `generationConfigFor`, so it is not a lever.
6. **Raw model reply** (JSON mode). Retries: balanced-voice retry for a blocked roast or a roast-floor hit (`atlasReplyRetry.ts`); a model failure with a purchase check answers from `purchaseFallbackEnvelope` (plain, English, character-agnostic).
7. **`finalizeAtlasResponse`** (`_shared/atlasResponse.ts`): validates the envelope, forces Solon's tag from code when a check exists, repairs or leaves the prose (section 4), strips address terms, clamps the tag.
8. **Client** renders `text_reply` and the verdict badge, or speaks `text_reply` through TTS (voice).

Where a reply can be replaced by stock text: only (a) model failure with a purchase check, (b) an empty `text_reply`, (c) the verdict/prose repair in section 4. Normal replies are never substituted.

## 2. Where the repeated "Skip it + same script" came from (before)

| Source | File | What it did |
|---|---|---|
| Verdict-first script taught by example | `conversationStyle.ts SOLON_RESPONSE_STYLE` | "lead with the verdict, then numbers, then ONE next move", quoted openers "Skip it." / "Go for it." |
| Computed prose as mandatory opener | `atlasPrompt.ts` numeric integrity | "open with the PURCHASE CHECK meaning line in your own words" |
| Verdict-first repeated 4-5 times | character block surface line, character tail LAST RULE, decision playbook | no room for another shape |
| Recap exception inserted twice, verdict-last | `solonCharacters.ts` | collides with answer-first everywhere else |
| Capped yes labelled go in prose, wait in code | playbook vs `solonVerdictFor` | field/prose disagreement |
| Check absent on natural phrasings | `purchaseCheck.ts extractPurchase` | model judges alone against the daily allowance and says "Skip it" |
| Window loss | `lib/voiceTurnLogic.ts` (24 messages) | preferences from the start of a long call silently stop applying |
| Permanently stern identity, no AI-honesty rule | `personaCore.ts SOLON_IDENTITY` | one voice under every costume; nothing forbids a claimed human life |

## 3. Prompt responsibility map (after)

Precedence (written once, in HOW TO ANSWER): safety / data / schema / numeric integrity / AI honesty > verified decision and what the user just said > stated preferences and distress > character and intensity > length.

| Concern | Single home |
|---|---|
| Shape of a reply, no fixed opener, condition before permission, no invented dates/caps | `buildSolonSystemPrompt` HOW TO ANSWER (A1) |
| What is decided and the numbers | `purchaseCheck.ts` (A2); the prompt carries it as reference, the "meaning" line is not a script |
| How each character sounds | `solonCharacters.ts` and Solon parts of `conversationStyle.ts` (A3) |
| What the user already said, preferences, revocation | `standingRequests.ts`, client pin in `voiceTurnLogic.ts` (A4) |
| Tag agrees with prose | `finalizeAtlasResponse` + `openerConflict` (A1) |

**PENDING:** the integrated before/after prompt sizes and counts of duplicated directives.

## 4. Verdict and prose agreement

- The tag is forced from code when a purchase check exists. `no_price` forces a null tag. Greeting/thanks and "I already bought it" carry no tag even if the model emitted one.
- `openerConflict` is a lexical backstop and only reads the first sentence of an English reply. It repairs (replaces with the plain computed sentence, labelled `verdict_prose_repair`) only a reply that plainly contradicts the tag: a bare refusal on a `go`, a bare approval on a `wait`/`skip`. It never touches questions, hedged or conditional sentences, negations ("Absolutely do not buy it"), figurative openers ("No problem") or translated replies. It will miss subtle contradictions; those still carry the correct tag.
- `withoutYesOpener` now only runs for "Yes, if..." / "Yes, but..." on a `wait`, where the condition is already in the sentence.
- Every Solon turn logs one bounded `reply_path` line (`normal | text_rewrite | verdict_prose_repair | purchase_fallback_empty | balanced_retry_blocked | balanced_retry_floor | purchase_fallback_model_failed`). No text, amounts or user ids.

## 5. Verdict policy changes vs delivery changes

**PENDING A2 integration.** Delivery changes (this branch): sections 3 and 4. Policy change under review: Solon's public tag for a small overrun of today's remainder (`yes_if / uses_future_days` within 25% of a day's allowance) becomes `go` instead of `wait`; `not_yet` stays `skip`. Public enum unchanged (`go | wait | skip | null`); old clients render the same three tags.

## 6. Evaluation, tests, what was not tested, release boundary

**PENDING.** Written examples are never mixed with sampled output. No deployment is authorised; a backend change would need a `gemini-proxy` deploy (reconciling the unmerged `feat/group-goal-plan` guard noted in the manifest), and the client pin and history window need an app build or OTA following `docs/deploy/ota-safety.md`.
