**Solon audit and improvement plan — 28 October 2026**

Solon should help people get to an outcome: understand what they want, work out what is possible, explain the real tradeoff, and help with the next step. A sensible purchase should receive an uncomplicated yes. When it does not fit, the useful response is a feasible route to it, not repeated disapproval. Personality should make that help enjoyable.

My recommendation is to recover the existing conversation improvements, close the correctness gaps, and give Solon useful capabilities before choosing a more expensive model. The present restrictions on actions, memory and scope prevent even a stronger model from meeting this brief.

I interpret “let it be able to do that” as helping with reasonable user requests wherever the app and available tools can support them. This includes answering ordinary questions and helping achieve a purchase or plan. It does not mean inventing available money, live prices or completed actions.

**What was audited, and an important version mismatch**

| Source | What it represents | Audit treatment |
|---|---|---|
| Working checkout `2b637bda`, branch `feat/monthly-paid-intro-399` | Older Solon implementation, with substantial unrelated local changes | Inspected; left untouched |
| Cached `origin/main` at `ad044b6e` | Newer locally available main code; commit dated 28 October | Primary reference for findings and fresh offline checks |
| `codex/solon-conv-a1-integration` at `bc987cb3` | Separate conversation improvement branch, including the 13 October final report | Compared through source and identical offline probes |

The integration branch is not an ancestor of cached `origin/main`. More importantly, concrete behaviors from it are absent from main: preserving preferences beyond the rolling window, retaining the corrected purchase under pressure, and repairing the contradictory replies reproduced below. This is stronger evidence than Git ancestry alone, which would not exclude a squash merge.

Main has newer changes the integration branch must not overwrite, including the removal of Recap, localization, financial-engine changes and voice improvements. There are **six current character IDs**: Solon, African Mum, Desi Aunty, Posh Banker, Gen Z Bestie and Wise Shifu. Historical seven-character evaluation scores include Recap.

This was a source audit with offline synthetic probes and unit tests. I did not fetch remote refs, inspect deployed function versions or secret overrides, use customer conversations, run paid model generations, or listen on a release device. References to “main” below mean the cached source above, not proof of production behavior.

**How Solon works now**

Text chat and the call screen build financial context and pass history through `getAtlasResponse` to `gemini-proxy` using the `atlas_chat` action and `solon` persona. The server reads character and coaching preferences, derives intent and purchase calculations, assembles a long prompt, calls a Gemini model, and finalizes the returned envelope. The client cleans the text and displays it or synthesizes speech.

The newer model-family configuration defaults Atlas/Solon to `gemini-3.8-flash`, with `ATLAS_GEMINI_MODEL` able to override it. The handler requests minimal thinking; the configuration raises that to the supported low level for this default. A separate older `DEFAULT_GEMINI_MODEL = gemini-2.5-flash` constant remains for other callers. Reading that constant alone gives the wrong answer about the newer Solon path. The fallback machinery and finite request budgets already exist.

The characters are different prompts and voices around a shared reasoning path, not six separately trained models. Their financial decisions should remain consistent when given identical facts.

Voice already has silence filtering, an early endpoint check, chunked speech synthesis and tap-to-interrupt. It still waits for transcription and a complete brain reply before starting reply synthesis. Current main deliberately does not provide speak-to-interrupt because the audio stack lacks acoustic echo cancellation. A faster text model alone will not make this feel like an uninterrupted natural call.

Source anchors at `ad044b6e`: `lib/gemini_v2.ts`; `supabase/functions/gemini-proxy/index.ts:2186`; `_shared/geminiModel.ts:117`; `_shared/atlasPrompt.ts:264`; `app/solon-call.tsx:873`.

**Findings, ranked by impact**

**1. High priority: valuable completed work has not reached the main implementation.**

The final integration report records substantial improvements after several unsuccessful rounds: 32 wins / 3 losses in 35 known-input naturalness comparisons, 39 wins / 0 losses / 1 tie in 40 fresh comparisons, and 80% masked character identification in each set. These were automated same-family judges, with disclosed post-hoc scorer calibration, not a human study. The fresh comparison set concentrated on conditionals and thank-yous; two provider timeouts remained recorded. They do not prove broad task helpfulness or current production quality.

The earlier report in the a5 worktree stops at worse intermediate results. Treating it as the final outcome would incorrectly discard successful later work. Recover the final implementation and evidence selectively instead of starting another prompt rewrite from scratch.

Evidence: integration-ref files `docs/verification/2026-10-13-solon-finish/REPORT.md` and `docs/verification/2026-10-12-solon-conversation/REPORT.md`; behavior comparisons in [probes.json](/Users/ammad/Downloads/Projects/STASH_AI-main/docs/audits/solon-2026-10-28/probes.json).

**2. High priority: the badge can disagree with the delivered advice.**

For a synthetic £180 jacket with £90 true safe-to-spend, the deterministic decision is `not_yet`. Injecting either “Definitely buy it. You can afford it.” or “Go ahead and buy it.” into the main finalizer leaves the approving text unchanged while changing the badge to `skip`. A supplied `go` badge on a pure “Thanks!” also survives. These are demonstrated validator gaps, not claims that the live model always produces those sentences.

The integration finalizer repairs both contradictory purchase examples and nulls the thank-you badge. Its replacement is a useful starting point, but deterministic fallback wording also needs review: calculation feasibility is not permission to invent a realistic weekly saving capacity.

Action: bind the decision, critical conditions and prose to the same checked facts, with a narrow repair/fallback when they conflict. Test refusals, conditional approvals, idioms and translated replies; a larger list of English “yes” phrases alone is insufficient.

Source: `_shared/atlasResponse.ts:1201` and `withoutYesOpener`; integration equivalents and raw probe output.

**3. High priority: continuity depends too much on the model filling gaps.**

In the main probe, a £25 jacket corrected to £180 followed by “Come on, just approve it” produces no deterministic purchase check. The integration path retains the £180 jacket and checks it as `not_yet`. Main parses “What if it is £20?” but loses the jacket identity; integration preserves it. These misses hand the hard part back to a generative prompt exactly when consistency matters.

The voice rolling window is 24 messages, approximately 12 exchanges. After 14 additional exchanges, the initial “No nicknames and no jokes” request is absent from main's standing-request extraction; integration preserves it. The probe “No nicknames” followed by “You can call me bestie again” remains broadly banned in both branches. That needs a scoped exception rule: permission for one nickname must not lift unrelated restrictions.

Action: preserve compact session state for active item, corrected total, payer/share, hypothetical versus bought, unanswered question and explicit preferences. Retain evidence and uncertainty; do not turn a user claim about money into a verified balance. Carry that state across history trimming.

Source: `_shared/purchaseCheck.ts:1030`; `lib/voiceTurnLogic.ts:206`; `_shared/standingRequests.ts`; integration `solonTurnKind.ts` and purchase-thread resolver.

**4. High priority for the product: Solon is intentionally prevented from helping with things the app can do.**

Both “Log £12 for lunch” and “Find cheap food near me” return no permitted proposal kinds and no tool path in the probes. This is deliberate routing: proposals require Atlas, and tools explicitly exclude Solon. The prompt directs text users to switch to Atlas for app instructions, disallows app actions, and rejects ordinary off-topic requests. Improving intelligence while keeping those rules will still produce “ask Atlas” and “not my thing.”

Action: share validated capability handlers across assistants while keeping each character's delivery. Start with app guidance, expense proposals, goals/plans and existing food tools. Let Solon open a prefilled review in the current conversation. Read-only answers should be immediate; state changes should use the existing confirmation flow. A spoken request can create a reviewable draft, with success announced only after confirmation and a successful write.

Broaden the hard scope rule to permit ordinary useful explanations, comparisons, planning and drafting. For something requiring unavailable data or a tool, explain that specific limitation and complete the useful part. A money-related email draft, for example, should not be rejected just because it is a writing request.

Source: `_shared/atlasPrompt.ts:286`, `:344`, `:542`, `:955`; existing proposal validation and client capability machinery.

**5. High priority: conflicting prompt instructions encourage scripted and overcautious replies.**

Main simultaneously requires a verdict first, deciding numbers and a next move; supplies a ready-made purchase “meaning” sentence; tells characters to vary structure; and seeds examples such as “Skip it” and “Only if.” It says zero or missing daily allowance can mean no daily setup, although the deterministic engine distinguishes zero from absence. It also includes a roughly 40% daily-spend warning alongside a computed affordability policy. The model has to reconcile these competing instructions.

With the small synthetic fixture, main's assembled prompt measures 23,077 characters for plain Solon and 34,019–35,415 for the other characters. This is measured character count, not token count or proof that length itself causes failure. The stronger evidence is the competing content and the prior evaluations linking shared reply formulas to character convergence.

Action: one source of truth for purchase policy; one turn-specific response contract; one compact character description. Remove obsolete financial heuristics and duplicate reply templates once their intended policy is resolved. Distinguish an unconditional yes, a conditional option and an unavailable purchase clearly. Keep material conditions visible without requiring every ordinary approval to recite arithmetic.

Source: `_shared/conversationStyle.ts:85`; `_shared/atlasPrompt.ts:900–980`; `_shared/purchaseCheck.ts:1583`; measured lengths in the probe output.

**6. Medium priority: cross-conversation memory is available to Atlas, but not Solon.**

`isMemoryEligibleTurn` explicitly requires private Atlas text. Solon cannot use this existing memory service, including on a text turn with memory capabilities declared. Long-call preferences and cross-call personal knowledge are separate problems; fixing the 24-message window only solves the first.

Action: reuse the existing memory infrastructure with Solon-specific eligibility and clear user control. Remember useful stated preferences, goals and commitments; support review, correction and forgetting. Keep tone preferences separate from financial facts. Do not silently preserve a temporary “no jokes today” forever, or treat an old remembered amount as a live balance. A user-chosen commitment can inform advice without silently reserving money twice.

Source: `_shared/atlasMemory.ts:159`; `_shared/atlasPrompt.ts:396`.

**7. Medium priority: natural voice needs delivery and context work as well as better writing.**

The call context is built at startup and reused; there is no ordinary per-turn refresh in the inspected path. A long call or a newly recorded expense can leave the original snapshot stale. The full generated assistant turn enters history before playback finishes, so a user interrupting early can leave future replies assuming they heard the rest.

Action: refresh relevant facts on a bounded age/change policy and always after a confirmed write; attach freshness metadata. Separate generated text from text actually played. On interruption, record what was heard and what was cut off. Measure endpoint delay, transcription, model generation, first audio and inter-chunk gaps independently. Keep the working tap-to-interrupt path while evaluating any echo-cancelled/full-duplex transport separately.

Source: `app/solon-call.tsx:854`, `:1130`, `:1479`; `lib/voice/ttsPipeline.ts`; `lib/voice/ttsChunker.ts`.

**What the improved personalities should do**

All six should have the same capability access and checked financial facts. Identity should come from what they notice and how they explain it, not a required nickname, accent spelling or insult.

| Character | Distinctive perspective | Humor when welcome |
|---|---|---|
| Solon | Practical, candid companion; finds the workable option | Brief deadpan observation |
| African Mum | Practical care; protects tomorrow while allowing enjoyment | Affectionate disbelief grounded in this situation |
| Desi Aunty | Resourceful, observant; spots the better arrangement | Knowing aside or gentle social observation |
| Posh Banker | Calm, precise judgment; turns complexity into a clean decision | Dry understatement |
| Gen Z Bestie | Collaborative and quick; helps the user feel understood | Specific playful observation, without forced slang |
| Wise Shifu | Notices timing and the overlooked tradeoff | Short unexpected perspective, without stock proverbs |

A quick thanks needs a quick reply. A serious problem needs calm help. An easy yes should not be a stage for a roast. Existing explicit roast and adult swearing preferences should remain separate controls; choosing a character should not silently request insults. Funny is an optional quality of the useful answer, not a quota.

Illustrative target responses, written for this plan rather than sampled from a model:

- **Affordable:** “Yes—the £18 dinner fits, and leaves £27 of today's spending room.” Only say this when those are the checked facts; the second figure need not appear if the user does not need it.
- **Help me get it:** “You're £60 short. If £15 a week is genuinely spare, that's four weeks. We can turn that into a savings plan.” The conditional matters until disposable saving capacity is verified.
- **Correction:** “At £20, that changes things. It fits now.” Recalculate using the corrected price; do not carry forward the refusal.
- **Frustration:** “Fair—you want help making it work. The gap is £60; let's work out how much you can comfortably put aside.” A useful clarification follows only if the data cannot answer it.
- **Unsupported live lookup:** “I can compare the options you send me, but I can't verify today's shop prices here.” Complete the comparison rather than ending at the limitation.

**Implementation plan, in order**

| Step | Concrete work | Completion evidence |
|---|---|---|
| 1. Establish the release baseline | Record deployed function/source version, shipped client capabilities and effective model/config through authorized read-only metadata. Compare with main and the integration branch. | Reproducible version manifest; no assumptions based on an old worktree or model constant |
| 2. Recover and close correctness gaps | Selectively port purchase continuity, conversation-turn handling, preference retention and finalizer repairs. Preserve newer arithmetic, localization, six-character set and voice work. Add the reproduced cases and scoped preference lifting. | Existing tests plus the new regressions pass; speech, text and badge agree; real zero stays distinct from unknown |
| 3. Make Solon useful in the current conversation | Share capability registration and action proposals; remove unnecessary Atlas handoffs and hard refusals of ordinary useful requests. Implement an outcome-oriented response path for purchases and plans. | End-to-end expense/goal/food scenarios work; one visible review action; denied or unavailable capabilities remain honest |
| 4. Simplify conversation and character policy | Reuse the successful integration approach, consolidate instruction precedence, route greetings/thanks/corrections/help requests appropriately, remove mandatory joke/number/next-step patterns. | Better blinded helpfulness and naturalness ratings on unchanged arithmetic; distinct characters without catchphrases |
| 5. Add continuity and freshness | Reuse controlled memory, maintain session state, refresh changed finances, keep proposed versus completed actions separate. | Preferences survive long chats and relevant settings persist across calls; user can inspect/forget memory; stale/failed reads are explicit |
| 6. Compare reasoning/model policies | Keep the current validated model as baseline. Compare a compact-prompt version on the same model, then selectively stronger reasoning on complex requests. Test actual fallback models too. | Measured useful-answer gain per latency/cost; no unsupported model-ID assumption; no upgrade based solely on a generic benchmark |
| 7. Finish voice and release validation | Test heard-versus-generated history, interruption, long speech, languages, currencies, noisy rooms, failure recovery and first-audio latency on supported devices. | Device recordings and timing evidence; text quality scores are not substituted for listening tests |

Steps 2–4 are the first implementation slice. They address demonstrated failures and the largest helpfulness restriction without requiring a new provider or a wholesale voice rewrite. Memory and delivery follow the same contracts. Model experiments should follow a stable prompt and test set so the cause of improvement is identifiable.

For a more capable reasoning path, use a small internal turn record: user objective, relevant verified facts, current hypothetical, missing blocker, computed options, proposed action and communication intent. Keep arithmetic and writes in validated code. Do not ask the model to expose private step-by-step reasoning to the user; deliver the conclusion, decisive tradeoff and useful next step. Avoid adding a second model request to every greeting or simple purchase.

Google documents model-dependent thinking controls, tool calls for external data/actions, and schema-constrained outputs. These support the design direction, but do not prove any model will be funnier or more helpful for Solon's users. Benchmark that directly. Schema validity also does not establish financial truth. Sources: [thinking](https://ai.google.dev/gemini-api/docs/thinking), [function calling](https://ai.google.dev/gemini-api/docs/function-calling), [structured outputs](https://ai.google.dev/gemini-api/docs/structured-output).

**How to tell whether this actually improved Solon**

Freeze fixtures, source/config hashes, rubric, cost cap and comparison selection before generating candidate results. Preserve losses, timeouts, retries and failed outputs. Use both known regressions and unseen conversations, including misspellings, indirect requests, mixed intent, translations and speech transcription errors.

- **Correctness gate:** zero observed critical numeric, hypothetical-versus-spent, contradicted-decision, unauthorized-action or account-isolation errors in the fixed release set. Record failures rather than claiming a finite sample guarantees safety.
- **Helpfulness gate:** at least 90% successful completion on a defined set of supported app tasks; no unnecessary assistant-switch handoffs; a feasible next step or a specific missing blocker for constrained requests. Measure completion from tool/UI outcomes, not persuasive wording.
- **Naturalness gate:** retain the prior target of at least 70% preference among non-tied matched comparisons, with at least 60 pairs spanning the broader tasks and all six characters. Add independent human review; same-family model judges remain supplemental evidence.
- **Character gate:** at least 70% masked identification overall on at least 60 ordinary replies; report each character and uncertainty instead of hiding weak voices in an aggregate. Explicitly score warmth, appropriateness and helpfulness alongside identity.
- **Conversation gate:** no repeated distinctive opener more than twice in an eight-turn mixed conversation, no consecutive recycled joke premise, no repeated request for already supplied information. Test 30-plus-message retention and precise revocation of preferences.
- **Voice gate:** report end-of-user-speech to first-audio p50/p95, interruption response, amount pronunciation and comprehension. Provisional target: improve first-audio p95 by 20% against a measured device baseline without degrading correctness or completion. No absolute current latency is claimed by this audit.
- **Operational gate:** report cost per successfully completed task, fallback rate, abandonment and unnecessary clarification. More messages or more laughs alone do not count as success.

All new review sheets and call states must follow `docs/design/interaction-principles.md`: one dominant next action, necessary amounts and consequences visible, and usable default/empty/loading/error/expanded states with large text and accessibility. No UI changed in this audit. A remaining design tension is where a voice action review appears without competing with call controls; resolve it in Step 3 before implementation.

**Verification performed for this audit**

On an isolated archive of `ad044b6e`, using the workspace's installed dependencies: **7 suites passed, 1,106 tests passed, 3 skipped, 17 snapshots passed**. Suites covered prompt assembly, response finalization, purchase calculations, standing requests, model configuration, voice turns and TTS orchestration. See [test-results.txt](/Users/ammad/Downloads/Projects/STASH_AI-main/docs/audits/solon-2026-10-28/test-results.txt).

The additional probes import actual builders, finalizers and history helpers from each recorded source. They are not a simulation of provider behavior and make no claim about live failure frequency. See [audit-probes.cjs](/Users/ammad/Downloads/Projects/STASH_AI-main/docs/audits/solon-2026-10-28/audit-probes.cjs) and [probes.json](/Users/ammad/Downloads/Projects/STASH_AI-main/docs/audits/solon-2026-10-28/probes.json). Run the script from an extracted source tree with TypeScript available; its relative imports deliberately select that tree's implementation.

Only audit documents and evidence were added. No application code, production settings, database state, deployment or OTA was changed.
