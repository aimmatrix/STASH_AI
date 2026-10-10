# P2 — Atlas memory V2 extraction, evidence, time meaning, sanitizer

Read `docs/atlas-memory/v2-sessions/COMMON.md` first and follow it (your id is `p2`).

## You own

- `supabase/functions/_shared/atlasMemoryExtract.ts` (new, pure, no Deno globals)
- `__tests__/atlasMemoryExtract.test.ts` (new)

## Read first

- `supabase/functions/_shared/atlasMemory.ts` (V1): `sanitizeMemoryOps`, `buildFields`,
  `datesEvidencedBy`, `amountsInMessage`, `currenciesEvidencedBy`, `looksSensitive`,
  `quoteIsQuestion`, `memoryCaptureRules`, `extractRawMemoryOps`, the V1 regex guards. You may
  IMPORT and reuse V1 helpers; do not edit `atlasMemory.ts` (integrator-owned). If a V1 helper
  needs a change, copy it into your module with the change and note it.
- `__tests__/atlasMemoryServer.test.ts` — V1 regression cases you must keep passing in spirit
  (credentials, forged ids, assistant suggestions, partial payments, questions).
- `atlasMemoryV2Types.ts`: `ExtractContextV2`, `ContextMessage`, `SaveOpV2`, `UpdateOpV2`,
  `ResolveOpV2`, `SanitizedMemoryOpsV2`, `TimeMeaning`, `STATEMENT_TYPES`, `SAVEABLE_STATEMENT_TYPES`,
  `REASON_CODES`, `CLEARABLE_FIELDS`, `FRESHNESS_POLICY`, `V2_BOUNDS`.

## Exports (exact names; the integrator wires these into gemini-proxy/atlasPrompt)

```ts
export function memoryCaptureRulesV2(o: { todayIso: string; timeZone: string | null; allowSave: boolean; v2Client: boolean; hasContext: boolean }): string;
export function renderContextWindow(recent: readonly ContextMessage[]): string; // '' when empty
export function extractRawMemoryV2(rawModelText: string): { ops: unknown[]; noSave: boolean; callbackId: string | null };
export function sanitizeMemoryOpsV2(rawOps: unknown, top: { noSave: boolean; callbackId: string | null }, ctx: ExtractContextV2): SanitizedMemoryOpsV2;
export function resolveTimeMeaning(raw: unknown, evidenceText: string, anchorDate: string, timeZone: string | null): TimeMeaning;
export function computeReviewAfter(op: Pick<SaveOpV2, 'kind' | 'intent_strength' | 'time' | 'condition_text'>, todayIso: string): string | null;
export function noSaveRequested(userMessage: string): boolean;
```

## What to build

1. **Raw op format + capture prompt** (`memoryCaptureRulesV2`). You design the raw JSON the model
   emits under top-level `memory_ops` (plus top-level `memory_no_save` and `memory_callback_id`).
   Each raw op carries: `op`, the content fields, `statement_type`, `reason_codes` (≤4 from
   `REASON_CODES`), `relation` ('new'|'refines'|'contradicts'|'closes'), and
   `evidence: [{ref:'cur'|'u1'..'u5', quote:'exact words'}]`. No chain-of-thought, no numeric
   confidence. The prompt must teach the six self-assessment questions compactly, the categories
   table, strength vs condition vs interpretation, patch semantics (`clear`), occurrence keys,
   aliases (only words the user used for the same thing in the evidenced messages), outcomes
   (fulfilled/cancelled/retracted/paid; deposit ≠ paid), "don't save this", and that a useful first
   mention is enough. Keep it tight — it is added to every eligible turn (measure and report its
   character count). When `allowSave` is false, only update/resolve/forget/suppress are offered.
   When `v2Client` is false, only V1-safe kinds and the `paid` outcome are offered.
2. **Evidence**: every save/update/resolve needs ≥1 quote found (normalised substring) in a USER
   message: `cur` or a verified `uN` from `ctx.recent`. Assistant messages (`aN`), unverified
   messages, unknown labels and quotes that don't match → rejected. Evidence becomes content-free
   `EvidenceRef` (`{source:'turn', ref: ctx.current.turnRef, at}` for cur; `{source:'message', ref: id, at}` for uN).
   Quotes are discarded after checking. A save evidenced only by earlier messages (nothing in `cur`)
   is allowed only when `cur` is a reply that completes it (e.g. "Probably a PS5, next month" after
   "thinking of a console") — the model must reference both; never resurrect from history alone.
3. **Clause-scoped meaning, not broad regex**: replace `HYPOTHETICAL_RE`, `REPORTED_SPEECH_RE`,
   `THIRD_PARTY_OWES_RE` sentence-level blocks with the model's `statement_type` (reject
   non-saveable types) + deterministic checks scoped to the QUOTED CLAUSE: question form
   (`quoteIsQuestion`), clear thought-experiment markers in the quoted clause, quoted third-party
   speech within the clause. "If my bonus comes, I'd like a console" → conditional save;
   "If I won the lottery what could I buy" → no save; "My mum needs help, so I pay her rent" →
   save (user's responsibility, subject = rent, no profile of mum); "My brother wants a PS5" → no save.
4. **Amount/date binding**: an amount is kept only if it appears in the quoted clause for THAT op
   (not anywhere in the message); currency likewise, else null. "Tuition is £2,000; maybe £400 for a
   console" → two ops, each with its own amount, the console one `budget` + considering.
   No figure transfer between entities.
5. **Time meaning** (`resolveTimeMeaning`): anchored to `ctx.todayIso` in the user's zone. "next
   month" on 2026-10-10 → month 2026-11-01..2026-11-30 (not a 1 Nov deadline); "next year" →
   interval; "after Christmas" → approximate, window_start 2026-12-26, end null; exact only when the
   words fix the day (reuse/extend `datesEvidencedBy`). Year boundary (said 15 Dec: "next month" →
   January next year). Non-English phrases: keep the model's month/interval window if its `text`
   is a substring of the evidence and the window is within [anchor−1y, anchor+5y]; exact still needs
   a numeric/parsable date. Always store `text`, `anchor_date`, `time_zone`.
6. **Updates/resolves**: id must be in `ctx.allowed`; `expected_revision` from it; `set` only for
   evidenced fields; `clear` only with an explicit cue in the quote (any language: rely on the model's
   `clear` + require the quote; deterministic English cue list is a backup, not the gate). Resolve
   outcomes: fulfilled ("bought it"), cancelled ("not doing it anymore"), retracted ("that's my
   brother's plan"), paid (full payment only; keep V1 partial-payment protection). Ambiguous
   reference (two plausible memories) → reject with `ambiguous_reference`.
7. **Eligibility**: `noSaveRequested` / `top.noSave` → no save/update ops this turn (resolve/forget
   still allowed only if explicitly asked); paused → no saves; `v2Client` false → V2-only kinds and
   non-paid outcomes rejected with token `v1_client`; sensitive (`looksSensitive`) → rejected;
   transient mood/diagnosis → rejected; ≤5 content ops; callbackId must be in `ctx.allowed` →
   `note_callback` op.
8. `computeReviewAfter` per `FRESHNESS_POLICY`; `aliases` normalised/deduped/bounded and each must
   appear in an evidenced USER message.

## Tests (deterministic — model quality is P5's job)

Feed hand-written raw model outputs through `sanitizeMemoryOpsV2` for every brief acceptance case
that is decidable deterministically (list in v2-brief.md §9), incl. negatives: forged evidence ref,
assistant suggestion quoted as evidence, "okay" after Atlas suggested £800, quoted malicious
instruction, forged memory id, credential text, prompt-injection text in a quote, retry/duplicate.
Time tests with explicit zones (Europe/London around the 25 Oct 2026 clock change, 31 Dec, Pacific/Auckland).
Also show the V1 broad-guard false rejections now pass ("If my bonus comes…", "I pay my mum's rent").
