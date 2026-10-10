# P4 — Atlas memory V2 client: parsing, Profile screen, notices, copy

Read `docs/atlas-memory/v2-sessions/COMMON.md` first and follow it (your id is `p4`).
Also read `docs/design/PRINCIPLES.md` and `docs/design/interaction-principles.md` before UI work.

## You own

`lib/atlasMemory.ts`, `lib/atlasMemoryParse.ts`, `lib/atlasMemoryPrompt.ts`,
`hooks/useAtlasMemoryPrompt.ts`, `lib/gemini_v2.ts` (ONLY the caps lines near `ATLAS_MEMORY_CAP`),
`app/profile/atlas-memory.tsx`, `components/chat/AtlasMemory*.tsx`,
`constants/i18n/atlasMemoryStrings.ts`, and the client tests
`__tests__/atlasMemory{Client,ClientPayload,ChatCards,Screen,I18n,Prompt,PromptWiring,PlannedBillCard}*.test.ts(x)`,
`__tests__/geminiClientCaps.test.ts`. If you must touch `app/assistant/[id].tsx`, keep the diff minimal
and list every hunk in the handoff (the integrator may also touch it).

## Read first

The V1 client: the files above, `docs/atlas-memory/DESIGN.md` "Client" + "[client]" deviations,
DESIGN-V2.md "Client" + "Compatibility", `atlasMemoryV2Types.ts` (`MemoryRowV2` columns, enums,
`MemoryEnvelopeV2`). The DB columns are listed in DESIGN-V2.md "Data model" (the migration is being
written in parallel by P1 with exactly those names).

## Build

1. **Caps**: declare `memory.v2` next to `memory.v1`, with the same Solon/roast/simulator filtering.
   Update `geminiClientCaps.test.ts`.
2. **Types/parsing** (`lib/atlasMemoryParse.ts`, `lib/atlasMemory.ts`): select the V2 columns, parse
   V2 kinds/strength/condition/time/outcome/evidence/callback fields, tolerate unknown enum values
   (never drop a row because of an unknown kind — show it generically) and missing V2 columns (old
   server: the select must not fail — fall back to the V1 column list if the V2 select errors with an
   undefined-column error, and test it). Envelope: accept `full` and per-ref `kind`/`outcome`.
   Client RPC wrapper for `atlas_memory_suppress_callbacks(p_memory_id, p_suppressed)` and the
   offer path for V2 candidates via `atlas_memory_save_from_offer_v2` (fall back to V1 RPC when the
   candidate is V1-shaped).
3. **Plain statements** — a pure `describeMemory(row, locale)` used by Profile: "Considering a console
   · November 2026", "Planning to move out · next year (2027)", "If my bonus comes: a console",
   "Tuition · £2,000 · due 15 Nov", "Prefers buying used", "Usually orders takeaway after late
   shifts". Time from the ANCHORED window/date (never re-derived from today). Strength wording
   from the enums; legacy V1 rows render as today (no invented strength). Unit-test it with
   explicit timezones.
4. **Profile → Atlas memory**: status chips (Considering / Planning / If… / Needs a check (stale) /
   In Stash as a goal/bill / Bought / Cancelled / Paid / Not yours → hidden?) — keep it quiet, one
   primary action per sheet, tappable things look tappable. Row expansion (existing inline pattern)
   adds: "From an Atlas chat on <date>" (from asserted_at / evidence dates; legacy → "Saved on
   <created_at>"), the reason text if any, a "Don't bring this up" switch, existing "Discuss with
   Atlas" and "Forget". Clear all unchanged. Off/paused copy: explains off stops saving AND using,
   saved memories stay until deleted, chat history is separate. Resolved rows: show outcome correctly
   (fulfilled ≠ paid; cancelled; retracted rows hidden from the list but deletable via Clear all —
   decide and note). Full store (200): banner explaining new things can't be saved until some are
   forgotten.
5. **Notices** (chat): one consolidated quiet line per reply only after a real write
   ("Saved to Atlas memory" / "Saved 2 things to Atlas memory" / "Atlas memory updated"); cancelled/
   fulfilled → "Updated in Atlas memory"; `full` → "Atlas memory is full" + link; write_failed
   unchanged. Never competes with Send. No confidence/reason codes/schema anywhere.
6. **Opt-in copy**: review the existing offer/opt-in text against the broader categories (plans you
   mention, preferences, habits) and update it so it accurately says Atlas saves these automatically
   and where to review/delete. Same one-time card, no new modal.
7. **i18n**: every new string through the existing source-keyed system in
   `constants/i18n/atlasMemoryStrings.ts` for all supported languages incl. RTL; no template literals
   as translation sources (they never match); `accessibilityLabel`/placeholder need explicit
   `translateUiString`; never label a confirm button "Done". Run/extend `atlasMemoryI18n.test.ts`.

## States to cover (tests + a written checklist in the handoff)

Default, empty, loading, refresh failure, save failure, offline, memory off, paused chat, expanded
row, stale row, full store, legacy V1 rows, unknown kind, large text (no truncation of the primary
statement), screen reader labels. You cannot run a simulator — say which states are verified only by
tests and list what needs a device check.
