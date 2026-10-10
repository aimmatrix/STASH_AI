# Atlas memory V2 — rules for every build session

You are one of five parallel build sessions (P1–P5) for Atlas memory V2 in the Stash AI app
(Expo Router + React Native + TypeScript + Supabase). An integrator session owns the contract and
merges your branch. You have no MCPs or production access, and you need none: this is code + tests.

## Setup (do this first)

```bash
git -C /Users/ammad/Downloads/Projects/STASH_AI-atlas-memory-v2 worktree add -b feat/atlas-memory-v2-pN /Users/ammad/Downloads/Projects/STASH_AI-amv2-pN feat/atlas-memory-v2
cd /Users/ammad/Downloads/Projects/STASH_AI-amv2-pN
ln -s ../STASH_AI-233-release/node_modules node_modules
```

(replace `pN` with your package id, e.g. `p1`). Work ONLY in that worktree. Never touch
`/Users/ammad/Downloads/Projects/STASH_AI-main` (shared, stale, other people's uncommitted work).

## Read before coding

1. `AGENTS.md`, `CLAUDE.md` in the worktree.
2. `docs/atlas-memory/v2-brief.md` — the product brief.
3. `docs/atlas-memory/DESIGN-V2.md` — the BINDING contract, incl. the package/file-ownership table.
4. `supabase/functions/_shared/atlasMemoryV2Types.ts` — shared types/enums/constants. Import from it;
   never redefine them. Do not edit it.
5. `docs/atlas-memory/DESIGN.md` — V1 contract and its "Deviations" (V1 is live in production).
6. The V1 code your package extends (named in your package file).

## Hard rules

- Edit ONLY the files your package owns (DESIGN-V2.md table). Need a contract change or a file you
  don't own? Don't edit it — write it under "Requests to integrator" in your handoff.
- No `npm install`, no dependency/package.json/lockfile changes, no tool upgrades.
- No deploy, no `supabase db push`, no migrations applied anywhere, no OTA, no EAS, no network calls
  to production, no `git push`. Commit locally on your branch only.
- Never `git add -A`; add your files by name.
- Memory text, quotes and user messages never go to console logs, telemetry or error messages
  (counts and content-free reason tokens only).
- Jest runs in UTC. Anything about local dates/timezones must set the zone explicitly in the test
  and assert the offset matters (e.g. 23:30 UTC on 31 Oct vs Europe/London).
- Remembering ≠ acting: nothing in memory creates or changes a goal, bill, expense, balance or
  safe-to-spend.
- Match the surrounding code style (comment density, naming, idioms). Keep functions pure where the
  V1 module is pure (no Deno globals or remote imports in `_shared` modules — jest imports them).

## Verify (paste real outputs into your handoff; a piped exit code is the pipe's, not jest's)

```bash
TZ=UTC npx jest <your test files>
TZ=UTC npx jest __tests__/atlasMemory
npx tsc --noEmit
git diff --name-only feat/atlas-memory-v2 | tr '\n' '\0' | xargs -0 npx eslint
```

`tsc` excludes `supabase/functions`; your `_shared` module is type-checked through the tests that
import it, so make sure a test imports every exported function.

## Finish

1. Commit on `feat/atlas-memory-v2-pN` (message ends with the Co-Authored-By line your harness gives).
2. Write `docs/atlas-memory/v2-sessions/HANDOFF-PN.md` (and commit it): what you built, exported API,
   test commands + results (counts), what is NOT done or not tested, deviations from the contract with
   reasons, requests to the integrator, open questions. Be explicit about anything unverified.
3. Reply to the user with one line: branch name, commit sha, tests passing, and the handoff path.
