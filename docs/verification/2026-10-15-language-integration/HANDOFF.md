# Language repair — integration and release handoff (15 Oct 2026)

State: **integrated, backend DEPLOYED (gemini-proxy v194), iOS OTA PREPARED AND SEALED but NOT PUBLISHED.** The release-device gate in
`docs/deploy/ota-safety.md` is not satisfied, so nothing was published.

## Integration
- Branch `integrate/language-repair-2026-10-15` = `origin/main` c61b6dae + the language branch commits 2–10 (cherry-picked; commit 1 `f3614c79`
  is already on main as `be360b5c`) + two reconcile commits. Integrated code HEAD at preparation: `ac3e7c02`.
- Owner decision honoured: **no per-turn "reply in English" override** (44fc20a8 "keep the live English lock and profile-language replies").
  The branch's override helpers were dropped; the server's deterministic fallback copy follows the PROFILE language only.
  The "one-turn explicit English" check in the original brief therefore does not apply.
- Reconciled: Atlas context guards (main's single-flight generation + the branch's language/account request guard, incl. reset of main's
  commit-skip cache on language change), simulator (main's redesigned screen + localized money/dates; main's needs-balance guard and bill
  horizon kept; Hermes-safe `Intl.NumberFormat().format` instead of `formatToParts`), five sources owned by the simulator / atlas-starter modules
  removed from `languageRepairStrings` (one owner per source), proxy `replyLanguage` plumbing.
- Fixed gates: `tsc` is now fully clean (the two `groupChatLive` baseline errors are typed), lint 0 errors / 40 warnings on changed files.

## Checks (on the integrated tree)
- Full Jest: 1002 suites; the only failures were 2 suites that read `node_modules` patches (my install skipped `patch-package`; rerun after
  `npx patch-package`: both pass). `npm run test:release`: 3 suites / 25 tests pass.
- Deno 2.9.6: `deno check` of the whole proxy graph exits 0; runtime smoke: en/unset/unknown → English unchanged, nl/de/ar localized with identical
  amounts and currency.

## Backend (Supabase project `inilmwnucqhxdnznlidt`)
- Only `gemini-proxy` imports the changed shared modules. Deployed **v194** (was v193, ezbr `d34b42a5…`). Source + diff + sums:
  `~/Downloads/Projects/proxy-deploys/2026-10-15-gemini-proxy-v194-language-candidate/`. Built as live v193 source + 3-way merge (the repo proxy is
  NOT the live source). The four root catalogs ship at `constants/i18n/` next to `supabase/`.
- Verified: OPTIONS 200, unauthenticated POST 401, boot 69 ms, no log errors, live files byte-identical to the candidate (63/64; `languages.ts` is
  type-only and not uploaded by the CLI walker — see that README).
- Guard suites on a full overlay: v193 74 failed / v194 74 failed, **0 new** (the 74 are pre-existing repo-vs-live drift).
- Not tested: an authenticated Atlas/Solon turn against v194 (no synthetic account available; accounts cannot be created by the agent).

## iOS OTA (prepared, not published)
- App `@astraiai/…` project `5c01fc7b-8dd4-4ca5-8a23-75d5762ec940`, channel `production`, runtime `2.3.3` (policy appVersion), platform `ios`.
- App Store live version 2.3.3 (iTunes GB/US, released 10 Oct). Served iOS group at preparation: `e4386e99-2177-4e47-903b-947ef176d1dc` @ `287dc5bb`
  (an ancestor of this branch). Native diff store-build f981086b → HEAD: only AppsFlyer removed (JS/config), no native additions.
- Export: `dist/ota-nlZB8N` (gitignored; keep with its source maps). Hermes bundle sha256 `78d40436…`, Sentry debug id
  `82111898-d2f2-4652-94f8-4842f4c422a5`, source maps uploaded. Publish command printed by preparation:
  `npm run ota:publish -- '<worktree>/dist/ota-nlZB8N' '<release message>'` — run from THIS worktree only.
- Android: NOT covered. Android runtime is 2.3.1 on its own safe-subset line (served `32affb4f…`, previously `f70e9392` @ `e6c5d14f`); the language
  work was not ported to it.

## Blockers to publishing
1. Release device: no physical iPhone is connected (three listed, all unavailable) and only development-client simulators are available.
   Need: cold launch, background/foreground, sign-in, language change + persistence, Dutch Atlas reply, simulator forecast, on the store/TestFlight build
   with the sealed export applied.
2. Dutch fluency/intelligibility, live Solon/STT, full Arabic RTL, Android: still unverified (see `../2026-10-14-language-sol/HANDOFF.md`).

## Rollback targets
- Backend: redeploy `proxy-deploys/2026-10-15-gemini-proxy-v193-candidate` (its README has the exact CLI commands; it is a verified copy of v193).
- iOS: nothing to roll back yet. If this OTA is published later, the known-good served group is `e4386e99-2177-4e47-903b-947ef176d1dc`
  (republish it with `eas update:republish`, check the flags with `--help`), and before that `cd555db7`.
- Client/backend pairing: the new client works with v193 and v194; v194 works with every shipped client (language reads the profile, optional
  fields ignored). Older clients still read a legacy language override (storage downgrade limitation noted in the language handoff).
