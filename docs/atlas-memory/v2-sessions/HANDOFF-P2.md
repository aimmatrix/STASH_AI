# HANDOFF P2 - Atlas memory V2: what gets saved (extraction + validation)

Branch `feat/atlas-memory-v2-p2` (worktree `../STASH_AI-amv2-p2`). Files: `supabase/functions/_shared/atlasMemoryExtract.ts` (placeholder replaced, pure: no Deno globals, no remote imports, no logging), `__tests__/atlasMemoryExtract.test.ts` (99 tests). This session finished an interrupted build: the first session left both files uncommitted with 10 of 89 tests failing; I committed them as WIP, merged `feat/atlas-memory-v2-p0` (no conflicts; P1 migration, P3 recall and P4 client are in), fixed the 10 failures and added the cross-package rules from the P1/P3 handoffs. Nothing deployed, nothing pushed.

## Exports (exact signatures from the spec)

`memoryCaptureRulesV2`, `renderContextWindow`, `extractRawMemoryV2`, `sanitizeMemoryOpsV2`, `resolveTimeMeaning`, `computeReviewAfter`, `noSaveRequested`.

## Rejection tokens (all content-free; `result.rejected`, max 16 per turn)

Op shape: `malformed`, `unknown_op`, `over_limit`, `bad_kind`, `bad_statement_type`, `bad_outcome`, `bad_relation`, `bad_text`, `duplicate_in_turn`.
Statement type (the type name itself): `question`, `hypothetical`, `third_party`, `assistant_suggestion`, `transient_mood`, `chatter`.
Evidence / meaning: `no_current_evidence`, `bad_evidence_ref` (a real current quote whose turnRef is not 1..80 chars or whose `at` is not an ISO time with a zone), `quote_not_substantive`, `sensitive`, `injection`, `hypothetical`, `question`, `third_party`, `health_label`, `subject_not_evidenced`, `fact_unevidenced`, `missing_condition`.
Targets: `unknown_id`, `not_active`, `ambiguous_reference`, `update_no_evidenced_field`, `resolve_not_done`, `resolve_partial`.
Eligibility: `no_save_requested`, `paused_no_save`, `v1_client`, `forget_no_cue`, `forget_unknown_id`, `pause_no_cue`, `pause_no_conversation`.

## Capture prompt length

`memoryCaptureRulesV2` (v2 client, allowSave, hasContext, zone Europe/London) = **3,466 chars** (limit 3,500; a 32-char zone name still fits, tested). Variants: v1 client 3,175; no context 3,404; paused chat 1,176. It was 3,770 before; tightened by removing duplicated wording, the money amounts from the category examples, the redundant `evidence` keys in update/resolve JSON and `entity_key` (see D6), without dropping a section 4.1 teaching point. The test asserts a needle per teaching point.

## Test counts (real output)

```
TZ=UTC npx jest __tests__/atlasMemoryExtract.test.ts __tests__/atlasMemory __tests__/atlasPrompt __tests__/atlasResponse
Test Suites: 18 passed, 18 total
Tests:       23 skipped, 1282 passed, 1305 total      (skips = PGlite cases, no PGlite installed)

TZ=UTC npx jest __tests__/atlasMemoryExtract.test.ts
Tests:       99 passed, 99 total                      (all 26 required cases exist, named "1." .. "26.")

npx tsc --noEmit                                        exit 0
npx eslint <the two files>                              exit 0, no warnings
deno check supabase/functions/gemini-proxy/index.ts     no errors
```

## Decisions: code vs test, and why

D1 (a) "may". CODE was wrong. A model-supplied bare "may" (text 'may', precision month) fell through to `approximate` with text 'may'. Now `may` is a month only in a month position (`in/by/before/until/during/for/around/from/since/early/mid/late/end of/of/next May`, `May 15`, `May 2027`, `15 May`); otherwise `resolveTimeMeaning` returns precision `none`. `this may` is deliberately NOT a month position ("this may cost..."). Applies to both the English parser and the model-window fallback. Tests added in `resolveTimeMeaning` and through `sanitizeMemoryOpsV2`.
D2 (b) evidence before subject. Code order was already right (evidence check runs first). The TEST was wrong: its quote 'buy it' is exactly 6 chars and really in the message, so it IS evidence and the correct token is `subject_not_evidenced`. Test now asserts a too-short quote and a never-said quote -> `no_current_evidence`, and the real-but-irrelevant quote -> `subject_not_evidenced`.
D3 (c) update `set` currency. TEST was wrong, code kept. When the amount is evidenced and a currency symbol in the quoted clause names it, the currency is derived (GBP from "£1,800"). A currency is never taken from outside the quoted clauses: new test with the £ in a different, unquoted sentence leaves `currency_code` unset, and a model-named EUR the clause does not show is replaced by the evidenced GBP.
D4 (d) aliases and reason saves rejected. TEST fixtures were wrong, code correct. Both saves were rejected with `subject_not_evidenced`: the fixtures used subjects the user never said ("console" for "a PS5 / PlayStation"; "trip home" for "fly home"). A subject must be in the quoted words, same as V1. Fixtures now use `PS5` and `fly home`. Aliases must appear in the quoted USER words and reason must be in the quoted words (both asserted). The reason test also now expects the `motivation` reason code the code adds when a reason is kept.
D5 (e) paused chat. CODE order changed. A save in a paused chat is now `paused_no_save` before the `no_save_requested` check, because paused is the chat's state and does not depend on the wording. `no_save_requested` appears only when the message really asks it (and the chat is not paused). The test message deliberately contains "do not remember this chat"; the test now asserts the paused result, a neutral-message paused result, and the unpaused `no_save_requested` result.
D6 (f) unknown kind. TEST was wrong. `{kind:'wishlist', statement_type:'considering'}` has a valid statement type and an unknown kind, so `bad_kind` is the right token; `bad_statement_type` stays for a missing/unknown statement type.
D7 (g) prompt length. Code fixed (3,770 -> 3,466). `entity_key` is no longer asked of the model: the code derives it from the evidenced `subject` (and accepts a model-sent evidenced `entity_key`), so topic-only is enforced by code (D9). The prompt still tells the model "subject, aliases: the user's own words".
D8 (h) prompt tests. (1) No `£\d` outside the worked examples: CODE fixed (the category examples had "£2,000"; now "I owe tuition"). The test splits at `Examples:` and also forbids `$`/`€` amounts. (2) `v2Client=false`: CODE fixed rather than the test relaxed. The statement_type list is built per client: the v1 variant omits the `pattern` statement type (a v1 client has no pattern kind, so offering it invites a `v1_client` rejection), the `intention` kind, and the intention example. The test stays strict (`not.toContain('pattern')`, no "save intention"). The v2 variant keeps `pattern` in the statement_type list. Other stale needles (the test expected old prompt wording such as "Thought experiments", "Examples (today", "earlier USER messages") were rewritten to the final wording, one needle per spec 4.1 teaching point.
D9 entity_key topic only (P1 R3). Fixed in code: when an `occurrence_key` is set, its tokens are stripped from `entity_key` (gift console + occurrence `gift` -> `console`; "tuition 2026-11" + `2026-11` -> `tuition`); an emptied key falls back to the subject, then to the unstripped subject.
D10 Evidence refs (P1 R2). A real quote is accepted as evidence only if its ref is 1..80 chars and its `at` is an ISO timestamp with a zone (`Z` or offset) that parses. Failure for the current message -> `bad_evidence_ref`; for an earlier message that evidence entry is dropped. We drop rather than truncate a ref, since truncation would change identity.
D11 update never carries a field in both `set` and `clear`. Already filtered in the first session's code (the evidenced `set` wins over a contradictory `clear`: a user who states a figure has not cleared it); I added tests for amount, time, condition, recurrence and reason, and for "clear amount" dropping any `currency_code`/`amount_basis` the model also set.
D12 `memory_callback_id` -> `note_callback` only if: in `ctx.allowed`, active, no `callback_suppressed_at`, no `suggestion_dismissed_at`, and `last_callback_at` null or MORE than `FRESHNESS_POLICY.callbackCooldownHours` (72h) before `ctx.current.at` (exactly 72h = refused; unreadable time = refused). Also skipped when the same turn emits `suppress_callbacks` for that id. Rule is inlined (no recall import).
D13 Housekeeping: removed unused `ymd` and `SET_KEYS` and stale eslint directives.

## Not covered deterministically (needs the P5 live-model eval)

- Whether the model emits ops at all, and the right `statement_type`/`kind`/`strength` for real phrasing (considering vs planning vs committed; conditional vs hypothetical).
- Whether the model's `subject` is the user's own word. Because `subject` must be in the quoted words (D4), a model that generalises ("console" when the user said "PS5") gets `subject_not_evidenced` and the memory is lost. The prompt says "subject, aliases: the user's own words"; the eval should measure the rejection rate, and the rule can be relaxed to "subject or an alias is evidenced" if it is high.
- Non-English: only the model-window path is covered (month/interval plausibility). Backstops (thought-experiment, reported-speech, no-save cues, resolve negation) are English regexes; other languages rely on the model's `statement_type`.
- Correct quote selection (the quote must contain the clause for that thing), correct clause-to-entity figure assignment when one clause names two things, and `memory_no_save` / `memory_callback_id` honesty.
- Real gemini-proxy ordering with the integrator's context loader (labels, `verified`, ids and `at` from chat_history).

## Requests to the integrator

1. Pass `ctx.current.turnRef` of 1..80 chars and `ctx.current.at` as an ISO string with a zone (`new Date().toISOString()` is fine), and `ContextMessage.id`/`at` the same for u-rows (chat_history ids/created_at). Otherwise ops get `bad_evidence_ref`/no evidence.
2. `ctx.current.at` is also the clock for the 72h callback cooldown; pass the turn time, not a stale value.
3. `callbackId` from `extractRawMemoryV2` is lower-cased and uuid-validated; the callback gate is applied inside `sanitizeMemoryOpsV2`, no second check needed in the proxy.
4. Use `rejected` tokens for counts only (never log `result.ops` fact/subject text). `bad_evidence_ref` is a proxy wiring bug if it ever appears in production.
5. The prompt is fixed for a given `{allowSave, v2Client, hasContext}`; the date and zone are the only variables, so it is prompt-cacheable per day/zone.
6. P1 R1 (`suppressed`/`skipped` keys in `ApplyTurnResultV2`) is still the integrator's.
