# HANDOFF-P1 — Atlas memory V2 database migration

Branch `feat/atlas-memory-v2-p1` (worktree `../STASH_AI-amv2-p1`, off `feat/atlas-memory-v2` @ 9c94a881).
Status: **implemented, tested in PGlite, committed. NOT applied anywhere, NOT pushed.**

## What I built

Two files, as assigned:

- `supabase/migrations/20261010170000_atlas_memory_v2.sql` — sections 3a–3f of the brief.
- `__tests__/atlasMemoryV2Migration.test.ts` — text guards, a contract-drift guard against `atlasMemoryV2Types.ts` / `MEMORY_COLUMNS_V2`, and 20 executed PGlite cases.

Migration contents:

- `atlas_memories`: all 21 new columns with named CHECKs (`atlas_memories_v2_*`), `entity_key` backfilled then `not null`, `kind` check replaced (found by `pg_constraint`, not by name). The backfill runs with the `updated_at` trigger disabled, so V1 memories keep their order.
- `atlas_memory_settings`: `context_floor_at`, `enabled_at`.
- Redefined `atlas_memory_set_enabled` / `atlas_memory_forget` / `atlas_memory_clear_all` (V1 bodies were the latest: no later migration touches them), plus the floor.
- New `atlas_memory_apply_turn_v2` (service_role only), `atlas_memory_save_from_offer_v2` and `atlas_memory_suppress_callbacks` (authenticated only).
- Internal helpers, all revoked from public/anon/authenticated: `_atlas_memory_v2_save` (the ONE insert/patch path shared by capture and the offer), `_atlas_memory_v2_check_fields` (the one field validator), `_atlas_memory_v2_evidence`, `_atlas_memory_v2_merge_evidence`, `_atlas_memory_entity_key`, `_atlas_memory_try_{date,uuid,timestamptz}`, `_atlas_memory_v2_str_ok`.
- A BEFORE INSERT/UPDATE trigger `trg_atlas_memories_v2_guard` (see Decisions 1–2).

Header has "STAGED, NOT APPLIED. Apply BY NAME (atlas_memory_v2) through the MCP apply_migration", the deploy order and a rollback block.

## Verification (real output)

```
TZ=UTC npx jest __tests__/atlasMemoryV2Migration.test.ts __tests__/atlasMemory      (no PGlite)
  Test Suites: 13 passed, 13 total
  Tests:       23 skipped, 747 passed, 770 total          (the skips are PGlite cases)

PGLITE_MODULE=/tmp/amv2-pglite/node_modules/@electric-sql/pglite/dist/index.js REQUIRE_SQL_SMOKE=1 TZ=UTC \
  npx jest __tests__/atlasMemoryV2Migration.test.ts __tests__/atlasMemoryMigration.test.ts
  PASS atlas memory V2 migration smoke - 194 checks
  Test Suites: 2 passed, 2 total
  Tests:       51 passed, 51 total                         (36 V2 + 15 V1)

npx tsc --noEmit        exit 0
npx eslint __tests__/atlasMemoryV2Migration.test.ts   exit 0
```

V2 test file = 36 tests: 10 text guards, 4 contract-drift tests, and 22 PGlite tests (20 executed cases + "PGlite available" + "finished cleanly"). Cases 1–18 are the 18 from the brief in order; case 19 = grants matrix; case 20 = every column in `MEMORY_COLUMNS_V2` plus the settings read selects.

PGlite was installed to `/tmp/amv2-pglite` (never in the repo). `SMOKE_VERBOSE=1` prints the child's `ok -` lines.

I also mutation-checked the suite (reverted afterwards, file byte-identical): removing the stale-floor check, the update revision check, the evidence floor, the interval→approximate mirror, the per-user scoping of update, or making `note_callback` bump the revision each fails the matching case.

## UNRUN / untested

- Nothing was run against Supabase/real Postgres: PGlite only. `has_function_privilege` is checked for anon/authenticated/service_role, but Supabase's `alter default privileges` for functions (20261010162020) is not reproduced in the stub; I revoke explicitly so it does not depend on it.
- No concurrency test (two simultaneous turns for one user). Serialisation is the settings-row `for update`, as V1.
- The migration was never run against a copy of production data. It is additive, but the `entity_key` backfill touches every row and the `kind` check is dropped and re-added, so apply it by name and check `select count(*) from atlas_memories where entity_key is null` is 0 afterwards.
- One failing PGlite case aborts the child script, so every later case also shows as failed. Read the first failing case.

## Decisions (privacy / money correctness first)

1. **`entity_key` trigger.** The V1 functions insert without `entity_key`; with the new `not null` they would break. A BEFORE INSERT trigger fills it from the subject. V1 rows stay `schema_version 1`.
2. **V1 writers cannot desync a V2 row.** A V1 patch of a V2 row (same `kind:subject` key) changes only the `due_*` mirror. When the transaction-local setting `atlas.v2_write` is not `on` and `time_precision` is set, the trigger re-derives `time_precision` from `due_precision` and drops windows/anchor/zone. The V2 functions set `atlas.v2_write = on`.
3. **Bad ops are skipped, not raised.** apply_turn_v2 validates every field again (`_atlas_memory_v2_check_fields`). An invalid, sensitive or evidence-less op is counted in `skipped`; raising would roll back the turn's other valid ops. Only the call-level limits raise (user, turn_ref, ops array, 6/5 limits, turn start).
4. **`skipped` is an integer count.** Suppress/note_callback/update-not-found rules: update/resolve on a missing, foreign or stale row → `conflicts`; suppress/note_callback on a missing/foreign row (or note on a resolved row) → `skipped`. `note_callback` still bumps `updated_at` through the existing V1 trigger (unavoidable), so recency must not read `updated_at`, as DESIGN-V2 says.
5. **Set + clear of the same field in one update op = skipped** (e.g. `set.amount` with `clear:["amount"]`; `set.time` with `clear:["time"]`). Ambiguous money data is not guessed.
6. **`update.set.aliases` replaces; a save-patch unions.** `update.set.time` replaces all time columns (even with precision `none`); a save-patch with no time or precision `none` keeps the stored time. `null` in `set` means unchanged (clearing is only via `clear`).
7. **`occurrence_key` change in an update re-keys `dedupe_key`** (the contract only names `kind`). A collision with another active row is a conflict.
8. **Patch never moves identity fields** (`subject`, `entity_key`, `occurrence_key`, `kind`). A save-patch only overwrites present, non-null values; `reason_codes` overwrite only when non-empty.
9. **`dedupe_key` is the contract formula literally.** `_atlas_memory_dedupe_key` collapses punctuation, so `#` becomes a space: `tuition`+occurrence `2026-11` and an entity_key literally `tuition 2026 11` with no occurrence produce the same key and would merge. Hence request R3.
10. **Certainty rule.** `tentative` if `intent_strength = considering` or a condition exists; otherwise the op's certainty. On a patch with no certainty given, an existing derived-tentative row becomes `stated` once the strength/condition no longer justify it; otherwise the stored certainty stays (a V1 tentative row is never silently upgraded).
11. **Floor bumps.** `set_enabled` bumps only when `enabled` actually changes; `forget` only when a row was deleted; `clear_all` always. `enabled_at` is set when turning on from not-on. The floor is never cleared.
12. **Evidence.** `at` must be an ISO timestamp WITH a zone (`Z` or offset), else dropped. It is re-serialised as `YYYY-MM-DDTHH:MI:SS.MSZ` (UTC) so ordering is textual. Deduped by `ref` (newest wins), newest 8 kept, oldest first.
13. **Text rules.** Aliases are lower-cased, trimmed, deduped, ≤8; entity_key is normalised by `_atlas_memory_entity_key`. `reason_codes` are filtered to `^[a-z_]{2,40}$` and cut to 4 (SQL does not copy the TS enum, to avoid a second list to keep in sync; the drift test checks every `REASON_CODES` value passes the filter).
14. **Fact must not embed an amount/date** (V1's four regexes) only on the client offer path, where the client is untrusted. The service path does not reject on it (P2 owns that rule).
15. **save_from_offer_v2** requires `v = 2`, stores `reason_codes = '{}'` and `evidence = [{turn, turn_ref, now}]`, validates before the receipt/enabled check (same order as V1), and ignores any foreign conversation id. A second offer for the same entity patches.
16. **Resolve** sets `schema_version 2` and merges evidence. V1 rows resolved before V2 keep `outcome null` (not fabricated). Suppress works on resolved rows; the client RPC returns whether the state changed.
17. **Paused conversation** also still applies suppress/note_callback, as it does updates/resolves.

## Requests to integrator

- **R1** `ApplyTurnResultV2` in `atlasMemoryV2Types.ts` lacks two keys the RPC returns: `suppressed: string[]` (ids) and `skipped: number`. Add them (and use `suppressed` for the "I won't bring that up" notice).
- **R2** The proxy must send evidence `at` as an ISO string with a zone, `source` ∈ `turn|message`, `ref` 1..80 chars, and `p_turn_started_at` from the moment the request began (an evidence `at` can be up to 1 minute in the future, no more). An op whose evidence all fails these checks is skipped silently.
- **R3** P2 (`atlasMemoryExtract.ts`) must not put the occurrence into `entity_key` (Decision 9); `entity_key` should be the topic only.
- **R4** The client/recall parser should read a resolved row with `outcome null` as a V1 "paid" (V1 had no other outcome).
- **R5** `atlas_memory_save_from_offer_v2` raises `'Invalid memory'` / `'Memory is off'` / `'Authentication required'` (no content in messages). Map them like V1.
- **R6** Apply by name `atlas_memory_v2` (MCP), then deploy gemini-proxy, then the OTA. After applying, verify: `entity_key` has no nulls; `atlas_memories_kind_check` lists the six kinds; the three redefined functions are present; `has_function_privilege('anon', 'public.atlas_memory_apply_turn_v2(uuid,text,int,uuid,jsonb,timestamptz)', 'execute')` is false.
