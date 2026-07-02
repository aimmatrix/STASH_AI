# AGENTS.md

- If using XcodeBuildMCP, use the installed XcodeBuildMCP skill before calling XcodeBuildMCP tools.

## Cursor Cloud specific instructions

Stash AI is an Expo / React Native (SDK 54, React 19) mobile budgeting app; the app lives at the repo root (`app/`, `components/`, `lib/`, …). The sibling folders `marketing-site/`, `funding-tracker/`, `remotion/`, and `pitch-deck/` are separate side projects and are not needed to run the main app.

Standard dev commands (see `package.json` `scripts`):
- Lint: `npm run lint` (expo lint). Currently reports warnings only, 0 errors.
- Test: `npm test` (Jest, ~1380 unit tests, all passing). No backend/env required.
- Run (dev): `npm run web` or `npx expo start --web` serves the app on `http://localhost:8081`. Native `npm run ios` / `npm run android` need simulators/devices and are not runnable in the cloud VM — use web mode for quick verification.

Non-obvious caveats:
- Create a `.env` before running the web server (it is git-ignored). At minimum set `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY` (see `.env.example`). Placeholder values are enough for the bundle to build and the auth/onboarding UI to render — `lib/envCheck.ts` only warns (never throws) in dev, and `lib/supabase.ts` needs a syntactically valid URL/key or `createClient` throws.
- The app is a client for a **hosted** Supabase backend. Authenticated flows (sign in/up, dashboard, transactions) require real hosted Supabase credentials — placeholders only reach the client-side UI.
- Local Supabase (`supabase start`) does NOT work as-is: the base schema lives in ~23 legacy non-timestamped files in `supabase/migrations/` that the CLI skips, so the 166 timestamped migrations fail on missing tables (e.g. `transactions`). Standing it up locally would require renaming/reworking migrations, which is out of scope for env setup.
- `patch-package` runs automatically on `postinstall` and patches `@gorhom/bottom-sheet` and `react-native` (`patches/`). Always install via `npm install` so the patches apply.
