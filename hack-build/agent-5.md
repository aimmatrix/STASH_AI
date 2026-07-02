# Agent 5 — Startup time & dead-code cleanup

**Product (one line):** STASH AI — a React Native (Expo, RN 0.81) + Supabase money-coach app, live on the iOS App Store.
**Your mission:** cut JS startup cost (the single biggest controllable item: lucide-react-native initializing ~1,500 icon modules) and delete confirmed dead code. Small, surgical, zero behavior change.

## Files you OWN (create/edit only these)
- `babel.config.js`
- `app/_layout.tsx` (ONE small fix only — see Task 3)
- `app/(tabs)/_layout.tsx` (ONE small fix only — see Task 4)
- `lib/notificationService.ts`
- DELETE: `lib/gemini.ts`, `lib/test-gemini.ts`, `app/modal.tsx`, `components/EditScreenInfo.tsx`

## NEVER touch
- `package.json` / lockfiles (the needed dev dep `babel-plugin-transform-imports@^2.0.0` is ALREADY installed — do not add anything)
- Any other file in `app/`, `components/`, `lib/`, `hooks/`, `context/`, `constants/`, `supabase/**`
- Do not "clean up" imports/logs in files you don't own, however tempting.

## Tasks

### 1. lucide-react-native deep imports via babel — HIGHEST impact
143 files use named imports from `lucide-react-native`; Metro doesn't tree-shake, so ~1,500 icon modules initialize at startup. Add `babel-plugin-transform-imports` (already in devDependencies) to `babel.config.js`:
```js
plugins: [
  ['transform-imports', {
    'lucide-react-native': {
      transform: 'lucide-react-native/dist/esm/icons/{{ kebabCase member }}',
      skipDefaultConversion: true,
    },
  }],
  // ...existing plugins (order: keep reanimated LAST if present)
]
```
CRITICAL verification steps, in order:
1. First check the actual on-disk layout under `node_modules/lucide-react-native/dist/` and confirm the per-icon path pattern and casing (kebab-case vs PascalCase) — adjust `transform` to match reality, don't trust the snippet above.
2. Check whether any file does `import * as Icons` or dynamic icon lookup from the package (grep `from 'lucide-react-native'` for namespace/dynamic patterns) — `transform-imports` breaks those; if any exist, list them and either convert them to explicit imports (only if they're in files you own — otherwise STOP and report) or add `preventFullImport: false` accordingly.
3. Clear caches and boot: `npx expo start -c`, confirm the app renders with icons on several screens.
4. Note: any existing Jest transform must still resolve the rewritten paths — run the test suite; if lucide is Proxy-mocked (it is, per project law) confirm the mock still intercepts the deep paths (update the moduleNameMapper for `lucide-react-native/.*` if needed — jest config edits for THIS mapping only are within your remit).

### 2. Delete dead code
- `lib/gemini.ts` (56 lines) and `lib/test-gemini.ts` (107 lines): confirmed zero importers (everything uses `lib/gemini_v2.ts`). Re-verify with a grep for `from './gemini'` / `lib/gemini'` / `test-gemini`, then delete.
- `app/modal.tsx` + `components/EditScreenInfo.tsx`: Expo template leftovers; `modal.tsx` is a live-but-dead route. Re-verify no navigation call targets `/modal` (grep `'modal'` in `app/`, `router.push` calls), then delete both.

### 3. app/_layout.tsx — single fix
`getLastNotificationResponseAsync()` is called TWICE in the same effect (:535 and :580 — action-based + type-based cold-start pickup). Merge into one call that feeds both handlers. Touch NOTHING else in this file (it's shared with other in-flight work).

### 4. app/(tabs)/_layout.tsx — single fix
`header: () => <Header />` is inlined in `screenOptions` (:16), recreating the header element whenever TabLayout re-renders (it re-renders on unread-count/friend-request polling). Hoist to a stable component reference (module-level `const renderHeader = () => <Header />;`).

### 5. notificationService log sweep
`lib/notificationService.ts` has 33 `console.log`s. Gate them behind `__DEV__` (mirror the pattern in `hooks/useDashboardData.ts`) or remove where clearly noise. Keep `console.error` for genuine failure paths.

## Gotchas (project law)
- After the babel change you MUST restart Metro with `-c` (cache) before judging success.
- Jest: lucide is Proxy-mocked in the test setup — verify the mock covers the new deep-import paths.
- If the app is being run from a different worktree's Metro (recurring issue), verify the Metro serving :8081 has cwd = this repo: `lsof -p <metro-pid> -d cwd`.

## Definition of Done
- App cold-boots in the sim with icons rendering on Home, Profile, Spending, Chat.
- Measured: JS bundle module init count or TTI is reduced (at minimum, confirm via `npx expo export --platform ios` that the bundle graph no longer contains the full lucide icon set — spot-check bundle size before/after).
- Deleted files are gone; `npx tsc --noEmit` clean; jest suite green.
- Commits prefixed `perf(startup):` / `chore(dead-code):`.

## If you need a change to a locked/shared file
STOP and ask the human. Your `_layout.tsx` remit is exactly the two single fixes above — nothing else in those files.
