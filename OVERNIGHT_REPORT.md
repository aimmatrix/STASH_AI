# Overnight Report — 2026-07-14

Brief: "audit the app, decide what's next, build it — orchestrate with sonnet executors." No pushes/deploys/store actions taken (all queued below for approval).

## Task 1 — Verify + commit the in-flight July 12 session ✅ DONE
The working tree held ~3,100 uncommitted lines from 2026-07-12 (never verified or committed).
Ran the full gate on it: **tsc 0 errors / lint 0 errors (65 pre-existing warnings) / jest 1741/1741 green**, then committed in 13 atomic, dependency-ordered commits (`0cdcb9c..3b597a5`):

- `0cdcb9c` fix(security): fail-closed quota/auth checks across edge functions
- `286962f` feat(edge): dedicated per-function cron secrets via shared cronAuth
- `c2e1f7f` feat(edge): zod request validation + tightened voice endpoint auth
- `d8cf6d9` fix(money): exclude foreign-currency linked txns from home-currency totals
- `5407303` feat(offline): event-driven offline queue/banner sync + probe hardening
- `0c7d73f` feat(errors): user-facing error normalization for fail-closed responses
- `6d8a295` feat(voice): in-call recovery panel + fail-closed voice UX
- `b53eaa2` feat(loading): chat/friends skeletons + reduce-motion base primitive
- `a24522c` feat(calendar): accessible header/day controls + loading skeleton
- `2180737` fix(upgrade): paywall loading fallback state + accessibility
- `d1553d8` feat(dashboard): offline-aware dashboard with tile retry + modal sequencing
- `5d7b5c3` chore(secrets): strip hardcoded keys from eas.json → EAS env secrets
- `3b597a5` chore(test): jest coverage scaffold (thresholds 0) + lockfile refresh

**Deliberately left uncommitted:** `.claude/launch.json` (contains launch configs for unrelated side projects — batcraft, hero-rumble; decide if that belongs here), `.claude/HANDOFF.md`, `MARKETING_PLAN_ORGANIC_2026-07-06.md`, `WALLET_CUSTODY_ALTERNATIVES_2026-07-06.md`, `STASH_AI_ONE_PAGER_2026-07-06.pdf` (docs/deliverables — commit if wanted).

## Task 2 — Audit: what's next ✅ DONE
- Slack bug pipeline (#bugs / #proj-agents / #needs-attention): **empty, nothing queued**.
- Settle-up push, EAS build, 14 edge-fn redeploys, TestFlight smoke: all outward-facing → approval queue below.
- Enable Banking (committed 2026-07-14): banking/money = hands-on-only area, not touched unattended.
- **Chosen build: i18n sweep** — the standing deferred item, mechanical, deploy-free, deterministic done-check.

## Task 3 — i18n gap-fill sweep ✅ DONE (all 7 languages)
- **Found + fixed a real bug in the repo's i18n tooling** (`6d932b5`): both gap finders silently dropped any translation table containing `//` comments (swallowed JSON.parse error), inflating the missing count ~4× (604 reported vs 149 real). This also means past "coverage" numbers were understated.
- True gap after fix: **149 UI + 27 dialog strings**; per-language holes 175–191 across ar/de/fr/es/it/nl/tr (~1,270 translations).
- `c546b6f` **i18n: gap-fill 321 strings (ar 157, es 164)** — merged into `supplementalStrings.ts`, gate re-run green (tsc 0 / jest 1741/1741 / lint 0 errors). Repo-wide missing now **15**, all deliberate skips (brand names, @handles, `stashai://`, route tokens).
- First round of de/fr/it/nl/tr translators died at ~04:05 on the Claude session limit; relaunched after reset and completed.
- `8c39587` **i18n: gap-fill 843 strings (de 167, fr 168, it 174, nl 170, tr 164)** — all 7 languages now full. Final state: **15 UI / 0 dialog missing repo-wide, all deliberate skips**; per-language residuals 12–19 are those same skips + dead raw-entity bulk keys (see below). Gate green (tsc 0 / lint 0 errors / jest 1741/1741).
- **Second tooling finding:** JSX decodes HTML entities (`&apos;`, `&amp;`) at compile time, so translation-table keys carrying raw entities can never match at runtime — bulkStrings has 63 such legacy lines (their decoded twins are covered, so no user impact; they're dead weight + metric noise). New entries were entity-decoded on merge; 1 dead key pruned.
- Total sweep: **1,164 translations added** across 7 languages (ar 157, es 164, de 167, fr 168, it 174, nl 170, tr 164), each translator matched the language's established register (du/tu-vous-split/sen/je) and domain terminology from the existing tables.

### Flagged for human review (translated conservatively, worth a native/compliance glance)
- "Free, independent services if money feels tight. Not financial advice." (financial-advice disclaimer, all languages)
- "🔒 Read-only access via Enable Banking (PSD2). We never see your bank password." (regulatory framing)
- "APR:" → ar "الفائدة السنوية:" (finance-literate check)
- Ordinal suffixes st/nd/rd/th → empty string in es (+ round-2 languages); ar round-1 left them null so Arabic shows "1st"-style in the rare standalone-ordinal spots — unify later if it bothers.

## Morning approval queue (nothing fired overnight)
1. **Push to origin/main** — local is now well ahead (Enable Banking + tonight's 14+ commits).
2. **Edge-fn redeploys** — tonight's commits change server code that is NOT live until deployed: `_shared/auth.ts`, `_shared/voiceUsage.ts`, `_shared/cronAuth.ts`, `_shared/validation.ts`, gemini-proxy, whisper-stt, tts-stream, invite-preview, all 7 cron fns. Plus the 14 settle-up redeploys already queued from 2026-07-08. Remember: pull live defs first (drift gotcha).
3. **Cron secrets rollout** — new per-function secrets per `docs/CRON_SECRETS.md` (falls back to TRUELAYER_CRON_SECRET until set).
4. **EAS secrets rollout** — `eas.json` no longer carries keys; set EAS env secrets per `docs/EAS_SECRETS.md` **before the next build or it will fail/misconfigure**.
5. **EAS build** — client changes (offline UX, skeletons, dashboard, i18n) reach users only via a new build.
6. **TestFlight smoke of v2.1.0/91** — still pending before App Store review submission.

## ⚠️ Foreign WIP found in the worktree (NOT mine, NOT committed)
`app/(tabs)/index.tsx` (+248/−45) and `lib/featureNudges.ts` (+4) were modified at ~03:58 **by something other than this session** — a coherent, half-shipped feature: live in-place dashboard edit mode (remove badges + Done pill, Customize button repurposed, reanimated transitions, reduce-motion aware) plus a one-shot "edit your dashboard" nudge (`dashboardEditHint`, U1/U2 task labels). Likely a parallel session or one of the scheduled desktop agents (which are supposed to work branch+PR only — worth checking). It typechecks and passes jest as it sits, but I left it **uncommitted**: not my work, provenance unclear, and it may be mid-flight. Decide in the morning: commit it, hand it back to its owner, or stash it.

## Follow-ups discovered (not acted on)
- `identifyUser()` in lib/analytics.ts still dead code forwarding arbitrary props (pre-existing note).
- 65 lint warnings repo-wide (pre-existing baseline; a few in new skeleton files, e.g. unused `SURFACE` in GoalDetailSkeleton).
- Simulator smoke test of the July-12 UI work not run (jest/tsc only) — worth a quick sim pass before the next build.
- jest coverage thresholds are scaffolded at 0 — raise once a baseline is agreed.
