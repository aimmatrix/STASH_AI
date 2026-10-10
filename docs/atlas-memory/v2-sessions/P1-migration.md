# P1 — Atlas memory V2 migration + executed SQL tests

Read `docs/atlas-memory/v2-sessions/COMMON.md` first and follow it (your id is `p1`).

## You own

- `supabase/migrations/20261010170000_atlas_memory_v2.sql` (new)
- `__tests__/atlasMemoryV2Migration.test.ts` (new)

## Read first

- `supabase/migrations/20261008160000_atlas_memory.sql` and `20261008160100_atlas_plan_action_memory.sql`
  (V1, LIVE in production — do NOT edit them).
- `supabase/migrations/20261010162020_default_function_privileges_no_public.sql` (new functions get no
  public execute by default: grant explicitly, revoke from public/anon).
- Grep every later migration for any redefinition of the functions you redefine
  (`atlas_memory_set_enabled`, `atlas_memory_forget`, `atlas_memory_clear_all`): copy the LATEST
  definition verbatim and add only the V2 change.
- `__tests__/atlasMemoryMigration.test.ts` — the PGlite harness pattern (child node process, stubs for
  auth/conversations/etc., `PGLITE_MODULE`, `REQUIRE_SQL_SMOKE`). Reuse its approach.
- DESIGN-V2.md "Data model" section and `atlasMemoryV2Types.ts` (`SaveOpV2`, `UpdateOpV2`,
  `ResolveOpV2`, `ApplyTurnResultV2`, `V2_BOUNDS`, enums). The JSON your function accepts is exactly
  those op types; keys and enum strings must match character for character.

## Build

Everything in DESIGN-V2.md "Data model": new columns + checks + backfill (`entity_key` from the
normalised subject; V1 rows keep `schema_version 1`, null provenance/strength — no fabrication),
`kind` check extended, settings columns, the three redefinitions with the context-floor bump,
`atlas_memory_apply_turn_v2`, `atlas_memory_save_from_offer_v2`, `atlas_memory_suppress_callbacks`.

Key semantics to get right (each needs an executed test):

- Patch semantics: absent key = unchanged; `clear` empties; `set` overwrites only named fields.
  "No budget in mind anymore" (clear amount) must not touch time/condition.
- V1 mirror columns stay valid for V1 clients on every V2 write (interval → `approximate`;
  exact ⇔ due_date). The V1 CHECK constraints must still hold.
- Dedupe with `occurrence_key`: two tuition instalments with different occurrence keys coexist;
  a save colliding on dedupe_key patches the existing row (reported in `updated`).
- `expected_revision` mismatch → `conflicts` (stale concurrent response can't overwrite a newer
  correction). Resolve with outcome; `retracted`/`cancelled`/`fulfilled` never imply "paid".
- Context floor: `forget`, `clear_all`, enable/disable bump `context_floor_at`; a turn with
  `p_turn_started_at < context_floor_at` → `rejected:'stale'`, nothing written; evidence entries
  older than the floor are dropped; a content op with no evidence left is skipped.
- Replay: same `turn_ref` returns the stored (hydrated) result with `replayed:true`, never re-inserts —
  incl. after the memory was forgotten (fact comes back empty).
- `note_callback` sets `last_callback_at` only (no revision bump); `suppress_callbacks` sets
  `callback_suppressed_at` and returns `suppressed:[ids]`.
- Cap 200 → `full:true`, nothing silently dropped or auto-deleted.
- Ownership: every op only touches `p_user_id`'s rows; another user's memory id → conflict; forged
  conversation id → treated as none. Receipts never store fact text.
- Grants: apply_turn_v2 service_role only; the two client RPCs authenticated only; anon nothing.
- `save_from_offer_v2`: only when enabled = true; validates every field (enums, lengths, bounds,
  sensitive text via `_atlas_memory_is_sensitive`); ignores client evidence.

Include a rollback block in the header comment (drop the new functions, columns are additive and
may stay) and the apply-by-NAME note (never `supabase db push`).

## Tests

Text-level assertions for grants/RLS shape PLUS executed PGlite tests for every semantic above
(install PGlite into a scratch dir as the V1 test describes, run with `PGLITE_MODULE=... REQUIRE_SQL_SMOKE=1`,
and paste the result). If you can't get PGlite running, say so plainly in the handoff — do not claim
the SQL executed.
