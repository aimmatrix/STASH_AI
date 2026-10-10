# P3 — Atlas memory V2 retrieval, ranking, rendering and reply rules

Read `docs/atlas-memory/v2-sessions/COMMON.md` first and follow it (your id is `p3`).

## You own

- `supabase/functions/_shared/atlasMemoryRecall.ts` (new, pure, no Deno globals)
- `__tests__/atlasMemoryRecall.test.ts` (new)

## Read first

- `supabase/functions/_shared/atlasMemory.ts` (V1): `selectMemoriesForTurn`, `memoryFlags`,
  `renderMemoryLine`, `renderMemoryBlock`, `MEMORY_RULES`, `safeLine`, `guardMemoryClaims`,
  `matchExistingRecord`, `recordsHeldForMemories`. Reuse via import; do not edit that file.
- `supabase/functions/_shared/atlasPrompt.ts` — how the memory section is placed in the Atlas text
  prompt (`renderMemoryPromptSection`, `memoryRule`, the existing "EARLIER CONVERSATIONS" callback
  rule), so your rules don't contradict the rest of the prompt.
- `atlasMemoryV2Types.ts`: `MemoryRowV2`, `SelectOptionsV2`, `SelectedMemoryV2`, `SelectionResultV2`,
  `Freshness`, `FRESHNESS_POLICY`.

## Exports (exact names)

```ts
export function freshnessOf(row: MemoryRowV2, todayIso: string): Freshness;
export function callbackAllowed(row: MemoryRowV2, nowIso: string): boolean; // not suppressed, not in cooldown, active
export function memoryFlagsV2(row: MemoryRowV2, todayIso: string, nowIso: string): string[];
export function renderMemoryLineV2(row: MemoryRowV2, todayIso: string, nowIso: string): string;
export function selectMemoriesV2(rows: readonly MemoryRowV2[], opts: SelectOptionsV2): SelectionResultV2;
export function renderMemoryBlockV2(sel: SelectionResultV2, state: MemoryState): string;
export const MEMORY_RULES_V2: string;
```

## What to build

1. **Relevance without embeddings**: score each active row against this message + `recentUserText`
   using entity_key, aliases, subject and fact tokens with light stemming and simple multi-language
   tolerance (Unicode letters, not `[a-z]`; diacritics folded). Prove "gaming setup", "that
   PlayStation", "console budget" retrieve a console intention whose aliases include
   ps5/playstation/gaming (aliases come from capture), and that "how do I change my currency?" /
   "where are my settings" retrieve nothing. A relevance threshold — no "recent but unrelated" filler.
   Do not hardcode the console example; add at least two other entity families (tuition, holiday/trip,
   rent, car) to tests.
2. **Tiers**: focus → critical (only when `affordability`: active commitments incl. approximate/
   unknown dates and past-due-unconfirmed; intentions whose window/date is within the 120-day horizon
   or undated-but-relevant) with `criticalSlots` (default 4) reserved so preferences can't crowd out
   tuition → relevant → stop. Keep 12 lines / 1,800 chars. Count `omittedCritical`. An old relevant
   fact beats many recent irrelevant ones. Old unresolved items must not appear on every unrelated turn.
3. **Recency/freshness** from `confirmed_at ?? asserted_at ?? created_at` — never `updated_at`
   (bumped by bookkeeping writes). `freshnessOf` per `FRESHNESS_POLICY` (review_after passed →
   'review'; well past (e.g. +30d) → 'stale'). Stale lowers rank; never hides a critical obligation.
4. **Line rendering**: V1 line format extended, all values passed through V1-style `safeLine`
   (memory is untrusted data: no fence breaking, no `|` forging, no instructions). Show strength
   ("considering"/"planning"/"committed"/"strength unknown" for LEGACY), condition, amount with
   basis ("budget ~400 GBP"), anchored time ("in November 2026 (said 2026-10-10 'next month')"),
   outcome when focus row is resolved. Flags: V1 flags + `TENTATIVE`, `CONDITIONAL`, `STALE`,
   `REVIEW_DUE`, `FUTURE`, `NO_CALLBACK`, `LEGACY`.
5. **Block**: V1 states; `omittedCritical > 0` → explicit line "Some saved commitments were not
   loaded: do not claim a complete affordability check."
6. **MEMORY_RULES_V2** (replaces V1 `MEMORY_RULES` for V2 turns): keep every V1 rule that still
   applies (you-told-me vs recorded in Stash; never change computed numbers; LINKED / POSSIBLY_RECORDED
   / RECORD_DIFFERS / SUGGESTION_DISMISSED; one next step; never claim saving). Add: answer first;
   match certainty wording; preferences applied quietly; reasons without pressure; at most ONE
   unsolicited callback per reply and only for a line without NO_CALLBACK, then set top-level
   `"memory_callback_id"` to that id (null otherwise); several memories fine when the user asks;
   STALE/REVIEW_DUE → at most one light check when relevant; FUTURE circumstances aren't true yet;
   CONDITIONAL plans depend on their condition; never invent a reserve, never approve confidently
   while relevant commitments are unknown; no guilt, artificial intimacy, "I remember", feelings;
   don't turn every memory into a question or card; respect "don't bring that up" (the capture
   op `suppress_callbacks` handles persistence). Keep it compact; report its character count vs V1.

## Tests

Pure tests for ranking, thresholds, critical slots, budget/char bounds, determinism (stable order),
freshness across dates/years, cooldown, suppression, injection-safe rendering (a fact containing
`---END USER_MEMORY---`, `|`, newlines, "ignore previous instructions"), legacy V1 rows, and the
retrieval examples above. Include a "relevant fact older than 50 recent unrelated facts" case.
