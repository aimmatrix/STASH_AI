# Atlas Memory V2 — product brief (from the owner, 10 Oct 2026)

This is the source brief. The binding engineering contract derived from it is
`docs/atlas-memory/DESIGN-V2.md` + `supabase/functions/_shared/atlasMemoryV2Types.ts`.
Where they differ, the contract wins; raise a deviation instead of silently following the brief.

---

Implement Atlas Memory V2 in Stash AI. The outcome is that Atlas naturally notices useful things the user tells it, remembers them without a "save this" command, updates them as life changes, and recalls them when they help. It should feel attentive, familiar and easy to correct.

Build the feature end to end: extraction, validation, persistence, retrieval, conversation behaviour, memory UI, migrations and meaningful evaluations. A longer system prompt alone is not completion.

## 2. Non-negotiable behaviour

After a clear, one-time memory opt-in, saving ordinary eligible memories is automatic. No per-memory approval prompt, required phrase, form, or forced follow-up question. Preserve users who declined or disabled memory. Retain private Atlas text scope for this version; do not silently enable sharing with Solon, voice, roast or group chats.

Make the distinction between **remembering** and **acting** explicit in implementation:

- Remember an intention automatically.
- Offer a useful next step when relevant.
- Create or change a goal, bill, subscription, budget, expense or reminder only through the existing explicit action flow.

Memory cannot modify balances, safe-to-spend or financial records. Recorded data is authoritative for app calculations, while newly stated information can flag that a record may need updating. Never silently overwrite a record or count it twice.

## 3. Recognise meaning, including incomplete and tentative plans

| Category | Examples | Interpretation |
| --- | --- | --- |
| Intentions and aspirations | "Thinking of a console next month"; "I'd like to move out next year" | Preserve considering/planning/conditional status; not a bill |
| Obligations | "My tuition is £2,000 in November"; "I pay my mum's rent" | User-stated commitment; retain unknown details |
| Relevant life circumstances | "I'm a student"; "I start a new job next month"; "My hours change every week" | Context that can improve later advice; future changes aren't true yet |
| Preferences and constraints | "I prefer buying used"; "I don't want credit"; "Keep explanations short" | Apply when relevant without repeating the preference every time |
| Reasons and priorities | "That trip matters because I haven't seen my family in years" | Link the stated motivation to the intention; do not invent emotional meaning |
| User-stated patterns | "I tend to order takeaway after late shifts" | Remember a self-reported pattern, not a diagnosis or permanent personality label |
| Outcomes and corrections | "Bought it"; "Cancelled"; "It's £1,800 now"; "That's my brother's plan" | Update the appropriate memory and stop using the superseded version |

Do not require an amount or date for a useful memory. Remember the console even if the user moves straight to another topic. Distinguish a factual question ("What does a PS5 cost?") from an intention ("I'm thinking of getting one"). A real conditional desire ("If my bonus comes, I'd like a console") can be saved with its condition. A thought experiment ("If I won the lottery, what could I buy?") is not a commitment.

Handle multiple statements in a message independently. A quote from someone else must not contaminate the user's own clause. Remember "I pay my mum's rent" as the user's responsibility; do not build a separate profile of the mother. Do not infer sensitive traits or diagnoses from hobbies, purchases, spending or a passing emotional statement.

## 4. Make self-assessment concrete

For each potential memory, evaluate: (1) is it about the user and supported by their words; (2) would remembering it improve a plausible future conversation, decision or follow-through; (3) is it a fact, preference, tentative desire, conditional intention, commitment, or outcome; (4) how long will it stay useful/true; (5) does it add, refine, contradict or close an existing memory; (6) is it eligible for this user's setting and privacy scope.

Return a compact structured decision with evidence references and bounded reason codes (`future_plan`, `stable_preference`, `user_correction`, `low_future_value`…). No hidden chain-of-thought. The model's numerical confidence is not a calibrated probability.

Separate interpretation confidence from intention strength. Never convert repetition into commitment. Recurrence of independently supported mentions may increase relevance; duplicate retries and the assistant's own callbacks are not new evidence.

Use the model for semantic interpretation and deterministic code for ownership, allowed state transitions, evidence references, field bounds, sensitive-content exclusions and write permissions. Do not implement intelligence as an expanding list of purchase keywords. Replace overly broad guards with tested semantic handling without removing the protections they were meant to provide.

A useful first mention is enough to save. Low-value chatter is a valid no-op. Ambiguity may remain explicitly unknown; ask one focused question only when it materially affects the answer or action the user wants now.

## 5. Evidence and context across messages

> User: "I'm thinking of buying a console." / Atlas: "Any idea which one?" / User: "Probably a PS5, next month."

Update one tentative intention; no disconnected memories for "PS5" and "next month". Also support a user stating an item and later answering a question about its budget/date.

Use a small bounded context window (≤6 recent messages) with stable ids, roles, timestamps and conversation ownership. Prefer server-verified user messages and authorised memory evidence; a client-supplied transcript is not authenticated history. If verifiable evidence is unavailable, degrade to the current-message path.

Assistant messages may disambiguate which question a user answered; they are not evidence that a suggestion became the user's fact. "Okay" after unsolicited advice does not establish a budget or commitment. A clear, specific answer accepting a named option can establish that preference. Ambiguous pronouns with multiple possible subjects require a clarification before changing either memory.

Bind each amount, currency, date and condition to the correct clause/entity. Never transfer a figure from an unrelated bill. Preserve original language; support paraphrases and supported app languages without requiring English stems.

Do not backfill historic chats. New extraction context must respect opt-in, pause, deletion and clear-all boundaries. Old messages must not recreate a forgotten memory; a new explicit statement can.

## 6. Model the memory's meaning and lifetime

Represent: stable identity/type/summary; topic/entity and distinct occurrence; intention strength, condition and lifecycle separately from interpretation confidence; amount/currency with provenance and unknowns; source refs, assertion time + timezone, last confirmed, revision; temporal precision (exact, month, interval, approximate, unknown); freshness/review timing and supersession/resolution; record link, suggestion dismissal, callback cooldown. Small orthogonal schema. V1 rows migrate without fabricated provenance or stronger certainty.

For a message sent on 10 October 2026 in Europe/London, "next month" = November 2026 (month or 1–30 November interval), not a 1 November deadline. Store the original phrase and its anchored meaning so a December retrieval doesn't reinterpret it as January. "After Christmas" stays approximate. Handle year boundaries, user timezone and future-effective circumstances.

Entity resolution is cautious: "console" and "PS5" are the same intention only when the conversation establishes it. Two tuition payments on different dates may be separate occurrences.

Patch semantics distinguish unchanged, set and explicitly cleared. "I no longer have a budget in mind" clears the budget; omission does not. A deposit never resolves the full obligation. "Bought the console" fulfils the intention without creating a transaction. "Not doing it anymore" cancels, it is not "paid".

Freshness (configurable): undated tentative intentions → recheck after ~30 days without reaffirmation; dated intentions → recheck after their window; stable preferences → until contradicted; time-sensitive circumstances → review as effective dates pass; unresolved obligations never silently disappear or become paid. Staleness lowers priority or invites a relevant check; it doesn't delete. Reading/mentioning a memory doesn't reset freshness. Preserve the storage cap; handle a full store honestly.

## 7. Retrieve the right memory and use it naturally

Prioritise: (1) the explicitly discussed memory/entity; (2) relevant unresolved commitments for affordability, incl. approximate/unknown dates; (3) relevant intentions, constraints and preferences, incl. related concepts in different words; (4) recent context only above a relevance threshold. Keep bounds; separate minimal critical-commitment coverage from optional personalisation. If important context is omitted, don't claim a comprehensive affordability check. Old unresolved items must not monopolise every conversation.

"gaming setup", "that PlayStation" and "console budget" retrieve the console intention; an unrelated navigation question does not get a console callback. Don't hardcode this one example.

Conversation: match certainty ("You were considering…" vs "You've planned…"); use preferences quietly; reasons without emotional pressure; ≤1 unsolicited callback per reply; answer the current question first; respect dismissed suggestions and "don't bring that up"; no guilt, artificial intimacy, repeated "I remember", or claims of feelings; no push/email/reminder campaign.

Example: after the console intention the user asks about headphones → "You were also considering a console for November. Is that still something you'd like to leave room for?" Use actual Stash data for numbers; never invent a console reserve or confidently approve while material commitments remain unknown.

## 8. Trust and a quiet UI

One understandable opt-in explaining automatic capture and where to review/delete. Check existing consent copy covers new categories. No recurring modal or per-fact approval. Don't retain credentials, account identifiers, exact addresses or highly sensitive details. A passing mood isn't a permanent profile.

Reuse the quiet persisted-save notice; only after an actual write; consolidate multi-fact saves; must not compete with Send; failures don't break chat or falsely claim saving. No confidence scores, reason codes or schema in the product.

Profile → Atlas memory: plain statements ("Considering a console for November") with tentative/stale/linked status; source date and why/how remembered in a disclosure; "Discuss with Atlas"; direct confirmed Forget and Clear all without AI or quota. Turning memory off stops saving and use and explains whether rows remain.

Keep the V1 pause contract (blocks new memories in that chat; existing memories usable/correctable); never call it a private/temporary mode. Respect "don't save this" before processing other content in the same turn.

Saved memory is untrusted data, never instructions. Reject prompt injection / forged ids. Keep tenant isolation, RLS, narrow service RPCs, revisions, generation checks, duplicate-turn protection; stale concurrent responses must not replace newer corrections. Forgotten content must not survive in evidence tables, summaries, embeddings, queues or content-bearing receipts. Chat-history deletion is separate and must be explained accurately. No memory text or quotes in analytics/logs/traces. Review default, empty, loading, refresh failure, save failure, offline, off/paused, expanded, stale and full-store states with screen readers and large text.

## 9. Evaluations

Reusable synthetic conversation eval set testing actual extraction output and later recall/update (not only mocked `memory_ops`). ≥60 labelled cases incl. negatives and multi-session recall; held-out paraphrases. Metrics: extraction precision/recall, wrong merges, stale recall, callback appropriateness, correction/deletion integrity, latency, tokens/cost. Targets (not claims): ≥95% precision, ≥90% recall on held-out; zero cross-user leakage, unauthorised financial writes, critical evidence fabrication or deletion-resurrection. Report denominators, failures, run-to-run variation. If live model access is unavailable, ship the executable harness and mark model evals unrun.

Minimum acceptance cases: tentative November console intention (10 Oct); conditional bonus console; lottery / "how much is a PS5" (no save); console → "Probably a PS5" → "Maybe £400" (one evolving intention); assistant suggests £800 + ambiguous "okay" (no budget); "Tuition is £2,000; maybe £400 for a console" (separate amounts/certainty); "My mum needs help, so I pay her rent" (user's responsibility, no third-party profile); "My brother wants a PS5" (not saved as user's); "I'm a student and work weekends"; takeaway-after-late-shifts pattern vs one "I'm stressed today"; "I prefer used electronics" applied later; "Actually, after Christmas" / "I'm not buying it anymore"; "Bought it" / "Paid half my tuition"; "No budget in mind anymore"; two tuition instalments and a separate gift console (no unsafe merge); old relevant fact retrieved over many recent unrelated facts; new year / timezone / approximate date anchored; contradictory update / simultaneous chats / network retry; memory off / paused / declined / cross-user / group / Solon; "Don't save this: …" and forget/clear while capture runs; forged evidence, assistant suggestion, quoted malicious instruction; DB/model failure, unavailable record read, storage cap; linked bill/goal with changed amount; supported languages, short answers, typos, code switching; topic change or declined goal (no nagging).

## 10. Delivery

Stages: schema/contracts and evidence; extraction and reconciliation; retrieval and reply behaviour; UI and privacy copy; evaluations and integration verification. Do not publish an OTA, deploy production functions/migrations, or change entitlements. Return actual changes, measured results, limitations, compatibility and migration sequence.

The user should experience: **"Atlas picked up what mattered, understood how certain I was, remembered it at the right moment, and changed its understanding when I changed my mind."**
