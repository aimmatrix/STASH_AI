# Stash, the money pet: how it is built (2026-10-16)

Design brief: `stash-pet-spec-2026-10-16.md` (STASH_AI-main checkout) and the Claude Design canvas
"Stash Pet Concepts". This note covers what was built on branch `feat/stash-pet-app`.

## What people see

- **Profile → Your pet → Stash** opens `app/stash.tsx`. Where Stash lives on Home is not decided yet
  (placement options: canvas "Stash Bot Home Placement").
- Stash in 3D on top (drag to spin, tap to play), with only the points over it. Below: growth bar, then
  **Today / Wear / Colour / Face / Light**. Today starts with one line about today and the battery.
  Messages appear just above the button, never on Stash, and a workout's result shows once it ends.
- One button at the bottom, which changes with the state: *Log today's spending*, *Dress up Stash*,
  *Buy {item} for N points* (or a greyed *You need N more points*) while Stash tries something on,
  and *Give up N points to reboot* after a shut-down.
- Tapping an item puts it on Stash at once. Free and owned things save straight away; a paid item stays
  a try-on until it is bought, and is dropped when you leave.
- 13 shell colours (Black is new, 150 points), 8 lights, 16 faces (10 new), 33 wearables in 8 slots.
  The Halloween costumes are gone.

## Where things live

| Piece | File |
|---|---|
| 3D scene source (shared by the app and the playground) | `stash-pet/scene.js` |
| Scene build (three.js bundled in, offline) | `scripts/build-stash-pet-scene.mjs` → `lib/stashPet/sceneHtml.generated.ts`, `marketing-site/pet/scene.js` |
| WebView host, OTA-safe 2D fallback | `components/stashPet/StashScene.tsx`, `StashFlat.tsx` |
| Catalogue, battery rules, looks | `lib/stashPet/catalog.ts` |
| Server calls | `lib/stashPet/api.ts` (+ dev-only `demoServer.ts`) |
| Screen state | `hooks/useStashPet.ts` |
| Server (points ledger, battery clock, shop, reboot) | `supabase/migrations/20261016120000_stash_pet.sql` |
| Copy in 8 languages | `constants/i18n/stashPetStrings.ts` |
| Analytics (8 canonical events, §A.3b) | `lib/analyticsCatalogue.ts`, `docs/metrics/behaviour/design/final_design.md` |

## Rules that hold

- **Points are server truth.** Clients can only SELECT their own rows; every change goes through
  `stash_pet_sync / buy / set_look / reboot` (SECURITY DEFINER, `auth.uid()`). Earn rows are unique per
  (user, reason, day or week), so nothing pays twice. `scripts/audit/stash-pet-smoke.mjs` checks 32 rules
  on PGlite (welcome, daily, goal, week, double pay, stage gates, ownership, client writes denied,
  battery, a 7-day gap between two logs, reboot).
- **The three item lists agree**: the app catalogue, the scene and the SQL seed
  (`__tests__/stashPetCatalog.test.ts`). Prices can be tuned live in `stash_pet_catalog`.
- **The scene is rebuilt** whenever `stash-pet/scene.js` changes (`__tests__/stashPetScene.test.ts`
  checks the source hash). Build: `npm i --no-save --ignore-scripts three@0.160.0 esbuild@0.24.0`
  then `node scripts/build-stash-pet-scene.mjs`.
- **No clipping.** `StashScene.debug.clipReport()` samples every vertex of the worn items against
  Stash's head, body and ear pods. Held items, wings, jetpack, bow tie and watches report zero across
  all stages, moods and battery states. Hats and straps are meant to touch the head. On the playground,
  `?debug=clip` exposes `window.stashClip()`.

## Shipping

- **3D needs a new native build** (react-native-webview 13.15.0 is new). An OTA to an older build is
  safe: the screen draws the flat Stash instead (`canShowStash3D()`).
- **The migration is not applied.** Apply by name with MCP `apply_migration` (name `stash_pet`), never
  `supabase db push`. Until it is live, the screen says "Stash is almost here".
- Dev demo without the database: start Metro with `EXPO_PUBLIC_STASH_PET_DEMO=1` (or `baby`, `low`,
  `glitch`, `critical`, `dead`, `new`). Release builds ignore it (`__DEV__` gate).

## Not done yet

- The day 4 and day 6 push nudges (spec §Screens 5).
- "Worried" mood from real budget data (the scene supports it; the screen uses happy and cheer).
- Home placement, Pro-only items, the free-reboot-at-zero question (it is free at zero today).
