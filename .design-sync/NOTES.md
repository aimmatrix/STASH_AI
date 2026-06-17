# design-sync notes — STASH AI

## What this sync is
This repo is an **Expo React Native app**, not a web design system. There is no
`dist/` of browser components and no Storybook. `/design-sync` targets web React
that renders in a browser, so we sync a **scoped subset of presentational atoms**
compiled through `react-native-web`.

- Shape: `package`. `pkg` = `stash-rnw` (synthetic), `globalName` = `StashRN`.
- The package entry is a **custom prebuilt web bundle** at `.design-sync/rnw/dist/index.js`,
  produced by `.design-sync/rnw/build.mjs` (this is `cfg.buildCmd`). The converter's
  `--entry` points at it; the converter does NOT bundle raw RN source itself.

## The RN→web harness (`.design-sync/rnw/`)
- `entry.tsx` — re-exports the scoped atoms from the app's real source.
- `build.mjs` — esbuild bundle. Aliases `react-native`→`react-native-web`,
  `lucide-react-native`→`lucide-react`; stubs `context/ProStatusContext`
  (the real one pulls Supabase/RevenueCat via `useSubscription`). React/ReactDOM
  are marked **external** (the design-sync bundle provides them from `_vendor/`).
- `build.mjs` borrows esbuild from `.ds-sync/node_modules`, so **stage `.ds-sync`
  before running the build** (see Re-sync below).
- `stubs/ProStatusContext.tsx` — no-op provider/hook.

## Scoped components (6)
Skeleton, HiddenAmount, VerifiedBadge, ProBadge, GoalCard, MonoText.
- `MonoText` lives in `components/StyledText.tsx` (the file exports `MonoText`, not
  `StyledText`) — see `componentSrcMap`.
- All confirmed to import only RN primitives + native-free utils (translationStore,
  constants/Colors, constants/Currencies). `@/*` → `./*` resolves via tsconfig.

## Known render warns (re-syncs: don't treat as new)
- `[CSS_RUNTIME] styles.css has no @imports` — EXPECTED. react-native-web injects
  styles at runtime (CSS-in-JS), so there is no static stylesheet to ship. The
  bundle is self-styling; render check passes. Do not set `cfg.cssEntry`.

## Render-check shim (do not remove)
- `entry.tsx` renames react-native-web's injected `<style id="react-native-stylesheet">`
  to `ds-rnw-stylesheet`. WITHOUT this, validate's root selector `[id^="r"]` matches
  that empty style element first and every component falsely reports `[RENDER] root empty`.

## Preview fidelity notes
- **MonoText** requests `fontFamily: 'SpaceMono'`, which is NOT shipped in the bundle
  → it falls back to the platform serif. Component is faithful; the font asset is the
  gap. To fully fix, ship SpaceMono via `cfg.extraFonts` (deferred).
- **HiddenAmount hero** symbol is intentionally muted (#374151) → low contrast on the
  dark stage. Faithful to the real component (the redaction is meant to be quiet).
- **Skeleton** previews pin `style={{opacity:1}}` because the pulse animation is frozen
  in a still screenshot; the real component animates 0.3↔0.7.
- **GoalCard** hardcodes a `$` prefix in its source (not currency-aware) — the cards
  show `$` regardless; that's the real component behaviour.

## Re-sync risks / watch-list
- **The harness tracks app source by re-export.** If a scoped component starts
  importing a native module (Skia, expo-*, bottom-sheet, gesture-handler), the web
  build will break — that component must be dropped or its new dep stubbed.
- `lucide-react` is installed into the **repo** node_modules but is NOT an app
  dependency — a fresh clone / `npm ci` may drop it. Re-install before building.
- The web bundle is a fidelity approximation: RN layout via react-native-web is
  close but not identical to on-device Fabric rendering. These cards are for the
  design agent's reference, not pixel-true device renders.
- To expand scope on a later sync: add the export to `entry.tsx` + a
  `componentSrcMap` entry, confirm it's native-free, rebuild.

## Re-sync (one command flow)
1. `cp -r <skill-base>/{package-build,package-validate,package-capture,resync}.mjs <skill-base>/lib <skill-base>/storybook .ds-sync/`
2. `(cd .ds-sync && npm i esbuild ts-morph @types/react)` (if node_modules missing)
3. Ensure `lucide-react` is installed in repo node_modules.
4. `node .design-sync/rnw/build.mjs`  (cfg.buildCmd)
5. Fetch project `_ds_sync.json` → `.design-sync/.cache/remote-sync.json`, then
   `node .ds-sync/resync.mjs --config .design-sync/config.json --node-modules ./node_modules --entry .design-sync/rnw/dist/index.js --out ./ds-bundle --remote .design-sync/.cache/remote-sync.json`
