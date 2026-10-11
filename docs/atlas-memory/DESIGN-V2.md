# Atlas memory V2 — design contract

Status: CONTRACT for parallel build (10 Oct 2026). Base: `origin/main` @ `900bc2d4`, branch
`feat/atlas-memory-v2`. V1 contract: `docs/atlas-memory/DESIGN.md` (still binding where this file
is silent). Shared code contract: `supabase/functions/_shared/atlasMemoryV2Types.ts` — import
types from there; do not redefine them. If you must deviate, add a line under "Deviations" with
your package id and the reason.

Outcome: after a one-time opt-in, Atlas notices useful things the user tells it, saves them
without a "save this" command, keeps how certain the user was, updates/cancels them when the user
changes their mind, and brings them up only when they help.

## What does not change (V1 invariants)

- Private Atlas TEXT chat only (never Solon, voice, roast, group chat). One-time opt-in; declined
  or disabled users stay off. Paused chat = no NEW saves; existing memories still used/corrected.
- Remembering ≠ acting. Memory never changes balances, safe-to-spend, records or computed numbers.
  Goals/bills/etc. are created only through the existing explicit action-proposal flow.
- No extra model call: capture rides on the `atlas_chat` reply. Retrieval = bounded SQL read +
  deterministic ranking (no embeddings; ≤200 rows per user).
- Fail open for chat, closed for claims. Memory text never reaches logs, PostHog, Sentry or
  `ai_calls.meta` (counts and content-free codes only).
- Tenant isolation, RLS (clients SELECT own rows only), service-only capture RPC with the user id
  from the verified JWT, receipts/idempotency, generation checks, 200-active cap.

## Split of responsibilities (semantic vs deterministic)

The MODEL interprets meaning: is it about the user, statement type, strength, condition, which
clause an amount/date belongs to, whether a short answer refers to an existing memory, aliases.
CODE decides: ownership, evidence (quote must be in a verified USER message), allowed state
transitions, field bounds, sensitive-content exclusion, time anchoring arithmetic, eligibility
(memory setting, pause, v1 client), write permission. Broad English regex guards from V1
(`HYPOTHETICAL_RE`, `THIRD_PARTY_OWES_RE`, `REPORTED_SPEECH_RE` on the whole sentence) are
replaced by model `statement_type` + clause-scoped deterministic checks; their protections stay
covered by tests.

## Data model — migration `supabase/migrations/20261010170000_atlas_memory_v2.sql` (package P1)

Additive only. V1 rows get `schema_version = 1` and NO fabricated provenance/strength.

`atlas_memories` new columns (all nullable or defaulted so V1 RPCs keep working):

| column | type / check | notes |
| --- | --- | --- |
| schema_version | smallint not null default 1, in (1,2) | V2 writes 2 |
| entity_key | text not null (backfill = normalised subject), 1..60 | topic/entity |
| aliases | text[] not null default '{}', ≤8 items, each 2..30 | retrieval words |
| occurrence_key | text null, 1..40 | distinct event of one entity |
| intent_strength | text null in (considering, planning, committed) | |
| condition_text | text null 3..120 | "if my bonus comes" |
| reason_text | text null 3..160 | stated motivation only |
| amount_basis | text null in (stated, approximate, budget) | |
| time_precision | text null in (exact, month, interval, approximate, none) | null on V1 rows → use due_precision |
| window_start, window_end | date null; end ≥ start | month/interval/approx lower bound |
| time_anchor_date | date null | user's local day when said |
| time_zone | text null ≤64 | |
| outcome | text null in (paid, fulfilled, cancelled, retracted); null unless status='resolved' | |
| asserted_at | timestamptz null | V1 rows: null (unknown) |
| confirmed_at | timestamptz null | last EXPLICIT reaffirmation |
| review_after | date null | freshness |
| evidence | jsonb not null default '[]', array ≤8 of {source,ref,at} | content-free |
| reason_codes | text[] not null default '{}', ≤4 | content-free |
| callback_suppressed_at | timestamptz null | "don't bring that up" |
| last_callback_at | timestamptz null | unsolicited-callback cooldown |

- `kind` check extended with `intention`, `pattern`.
- V1 mirror columns kept consistent on every V2 write: `due_date/due_text/due_precision` —
  `time_precision` exact→exact, month→month, interval→approximate, approximate→approximate,
  none→none (V1 check: exact ⇔ due_date not null). `certainty` = tentative when strength is
  considering or a condition exists, else stated.
- Dedupe for V2 rows: `dedupe_key = _atlas_memory_dedupe_key(kind, entity_key || coalesce('#' || occurrence_key, ''))`;
  the unique active index is unchanged. Two tuition instalments / own vs gift console differ by
  `occurrence_key` or entity, never merge on subject similarity alone.

`atlas_memory_settings` new columns: `context_floor_at timestamptz null`, `enabled_at timestamptz null`.
`context_floor_at` = now() whenever memory is enabled, disabled, cleared, or ONE memory is
forgotten. Earlier chat messages (and turns that STARTED before the floor) can never be evidence,
so old visible chat history cannot resurrect a forgotten memory. A NEW explicit statement can.

Functions (SECURITY DEFINER, `set search_path = public`, explicit grants — 20261010162020 made the
default "no public execute"; revoke from public/anon):

- Redefine (copy the LATEST definition verbatim, add the floor bump only): `atlas_memory_set_enabled`
  (also set enabled_at when turning on), `atlas_memory_forget`, `atlas_memory_clear_all`.
- NEW service-only `atlas_memory_apply_turn_v2(p_user_id uuid, p_turn_ref text, p_generation int,
  p_conversation_id uuid, p_ops jsonb, p_turn_started_at timestamptz) returns jsonb`
  (`ApplyTurnResultV2`):
  - same settings-row lock, receipt replay (hydrated, `replayed:true`), conversation ownership,
    disabled → `rejected:'disabled'`; generation mismatch OR `context_floor_at > p_turn_started_at`
    → `rejected:'stale'` (no writes). Paused conversation drops `save` + `pause_conversation`.
  - ≤6 ops, ≤5 non-`note_callback`. Each evidence entry must have `at >= context_floor_at`
    (else dropped); a save/update/resolve left with no evidence is skipped (counted in
    `skipped`, not an error).
  - `save`: active row with the same dedupe_key → patch it (only fields present & non-null;
    evidence appended, dedupe by ref, keep newest 8; revision+1; reported in `updated`); else
    insert (cap 200 → `full:true`). Writes all V2 + mirror columns, `asserted_at = now()`,
    `schema_version = 2`.
  - `update`: own active row + `expected_revision` match, else `conflicts`. Applies `set`; each
    `clear` field empties: amount → amount, currency_code, amount_basis; time → every time column
    + mirror (`due_precision 'none'`); condition_text; reason_text; recurrence. `reaffirm` →
    `confirmed_at = now()`. Upgrading a V1 row via update sets `schema_version = 2`.
  - `resolve`: revision match, `status 'resolved'`, `resolved_at`, `outcome`.
  - `suppress_callbacks`: sets `callback_suppressed_at`; result `suppressed:[ids]` (no notice).
  - `note_callback`: sets `last_callback_at` ONLY (no revision bump). Recency/freshness must NOT
    come from `updated_at` (the trigger bumps it); use `confirmed_at ?? asserted_at ?? created_at`.
  - Result never contains text in the receipt (`_atlas_memory_strip`), as V1.
- NEW client `atlas_memory_save_from_offer_v2(p_turn_ref text, p_candidate jsonb, p_conversation_id uuid)`
  for the opt-in card when the candidate is V2-shaped: validates every field in SQL, ignores any
  client-supplied evidence and writes `[{source:'turn', ref:p_turn_ref, at:now()}]`.
- NEW client `atlas_memory_suppress_callbacks(p_memory_id uuid, p_suppressed boolean)`.

## Context window (proxy, integrator)

For an eligible turn with an owned `conversation_id`, the proxy reads up to 6 `chat_history`
rows (`user_id` = JWT user, that conversation, `created_at > context_floor_at`, newest first,
excluding the current message text) → `ContextMessage[]` labelled u1..u5 / a1..a5. Rows are
user-inserted, so only USER rows are evidence (they are the user's own words); assistant rows
only disambiguate. The client-sent `history` is never evidence. No rows / read failure →
current-message path. No historic backfill.

## Model output (additive envelope fields)

- `memory_ops`: array (raw V2 op format is owned by P2 and documented in its prompt text).
  Each op carries `statement_type`, `reason_codes`, and `evidence: [{ref:'cur'|'uN', quote}]`.
  Quotes are checked then DISCARDED (never stored).
- `memory_no_save`: true when the user asked not to save this message (also caught
  deterministically for common phrasings).
- `memory_callback_id`: id of the ONE memory the reply brought up unsolicited, else null
  (proxy turns it into `note_callback`).

## Retrieval and reply (package P3)

Tiers: focus → critical (affordability turn: unresolved commitments incl. approximate/unknown
dates, plus intentions whose window is within the horizon; `criticalSlots` reserved) → relevant
(entity/alias/stem overlap with this message + verified recent user text, threshold) → nothing
else. Recent-but-irrelevant memories are NOT added. Bounds stay 12 lines / 1,800 chars.
`omittedCritical > 0` → the block says the check is incomplete. Flags add `TENTATIVE`,
`CONDITIONAL`, `STALE`, `REVIEW_DUE`, `FUTURE` (circumstance not yet in effect),
`NO_CALLBACK` (suppressed or in cooldown), `LEGACY` (V1 row, strength unknown).

Reply rules: answer the question first; match certainty ("You were considering…" vs "You've
planned…"); apply preferences quietly; ≤1 unsolicited callback per reply; no guilt, no
artificial intimacy, no "I remember"; never invent a reserve or approve confidently while
material commitments are unknown; never turn a memory into a card unless relevant.

## Freshness policy (product choice, `FRESHNESS_POLICY`)

Undated tentative intention → review 30 days after last explicit statement. Dated
intention/commitment → review the day after its date/window ends (no assumed completion).
Preferences/patterns → no review date. Future-effective circumstance → reviewed when it takes
effect. Unresolved obligations never resolve or vanish with time. Staleness lowers rank / invites
one relevant check; it never deletes. Mentioning a memory never refreshes it.

## Client (package P4)

Declares cap `memory.v2` (alongside `memory.v1`). Parses V2 kinds/fields/outcomes, tolerates
unknown values. Profile → Atlas memory shows plain statements ("Considering a console · November
2026"), tentative/conditional/stale/linked/cancelled/fulfilled status, a disclosure with source
date and "From an Atlas chat on …"; a "Don't bring this up" toggle; Forget / Clear all unchanged.
Notices: one consolidated quiet notice per reply, only after a real write; `full:true` →
"Atlas memory is full" with a link to Profile. No confidence, reason codes or schema in the UI.
Opt-in copy reviewed for the broader categories (plans, preferences, habits you mention).

## Compatibility

- Server runs V2 for every memory-eligible turn. `memory.v1`-only client: V2-only kinds
  (`intention`, `pattern`) and outcomes other than `paid` are refused (rejected token `v1_client`),
  the envelope keeps V1 shape. V1 RPCs stay. New client + old server: V1 behaviour (no V2 fields).
- Deploy order: migration → gemini-proxy → app OTA. Nothing published by the build packages.

## Packages (exclusive file ownership)

The full build prompts are in `docs/atlas-memory/v2-sessions/PASTE-PROMPTS.md`. P2 and P3 start from placeholder files that already hold the final export signatures.

| id | owner | files |
| --- | --- | --- |
| P0 | integrator | this doc, `_shared/atlasMemoryV2Types.ts`, `_shared/atlasMemory.ts` (loader/capture glue), `_shared/atlasPrompt.ts`, `_shared/clientCaps.ts`, `gemini-proxy/index.ts`, `docs/atlas-memory/DESIGN.md` |
| P1 | session 1 | `supabase/migrations/20261010170000_atlas_memory_v2.sql`, `__tests__/atlasMemoryV2Migration.test.ts` |
| P2 | session 2 | `supabase/functions/_shared/atlasMemoryExtract.ts`, `__tests__/atlasMemoryExtract.test.ts` |
| P3 | session 3 | `supabase/functions/_shared/atlasMemoryRecall.ts`, `__tests__/atlasMemoryRecall.test.ts` |
| P4 | session 4 | `lib/atlasMemory.ts`, `lib/atlasMemoryParse.ts`, `lib/atlasMemoryPrompt.ts`, `hooks/useAtlasMemoryPrompt.ts`, `lib/gemini_v2.ts` (caps line only), `app/profile/atlas-memory.tsx`, `components/chat/AtlasMemory*.tsx`, `constants/i18n/atlasMemoryStrings.ts`, client `__tests__/atlasMemory{Client,ClientPayload,ChatCards,Screen,I18n,Prompt,PromptWiring}*`, `__tests__/geminiClientCaps.test.ts` |
| P5 | session 5 | `scripts/ai-eval/memory/**`, `__tests__/atlasMemoryEvalHarness.test.ts` |

## Deviations
- [integrator] Additions beyond the original packages, all covered by tests: model-added `related` words (search-only, up to 4, merged into `aliases` after evidenced ones; an alias the user never said is kept the same way); `asksAboutMemory` list-all recall tier; V2 branch of `atlasResponseSchema`; `STASH_RECORD:` flag for linked memories; callback ids validated against `callbackAllowed` before `note_callback`; a message containing an override instruction ("ignore your rules") writes nothing; subject anchoring accepts a quoted alias, a shared content word or a one/two-letter typo; update/resolve with an unknown `statement_type` default to correction/outcome; `pattern` rejected when the quote has a mood word and no habit cue.
- [integrator] Capture prompt budget is 4,200 characters (was 3,500 in the spec): related words, explicit evidence on every op, dated month windows, language, two examples. Measured results: `docs/atlas-memory/v2-eval-report-2026-10-10.md`.
