# Stash experience — STATUS (authoritative checkpoint)

## Build + end-to-end update — 25 Oct 2026 (read this first)

- Same worktree and branch. On top of the 23 Oct integration (2a4595f1): research, gap audit and build spec
  (511fa599), the wave-1 build (e5ecc9c8), review and simulator fixes (54d5767b), and a final polish commit.
  Decisions D18–D24 in DECISIONS.md: vNext is the default onboarding (env `STASH_ONBOARDING_VNEXT=0` rolls back),
  labelled Welcome example, permission asked at the start notice, region-based pre-sign-up promise, recap with the
  price 72 h out, codes win on Save, Home holds during the start.
- **Verified end to end on iOS simulators against a local Supabase stack** (prod schema dump + branch migrations):
  fresh install → vNext → email sign-up → automatic 14-day grant → notice + permission → active Home → first expense
  with the before/after number → ending soon → recap → membership → expired lock. Evidence:
  `docs/verification/stash-journey-2026-10-25/E2E.md` (+ 27 screenshots).
- Checks: tsc clean; access/onboarding/plan/home/first-use suites green; full jest only `storeBilledI18n`
  (pre-existing). No dependency changes.
- Still local only: not pushed, nothing deployed, no production migration, nobody enrolled. `accessPilot` still needs
  `STASH_ACCESS_PILOT=1` at build time and the server switches; onboarding vNext is now ON by default in this branch.
- The worktree `.env` points at the LOCAL stack (127.0.0.1): delete it before any OTA or build.

## Integration update — 23 Oct 2026 (read this first)

- Worktree `/Users/ammad/Downloads/Projects/stash-wt-integration`, branch `feat/stash-experience-onboarding`
  = `origin/main` (3edfb2c4) + `feat/onboarding-vnext` (2bcc1097) + `feat/stash-experience-7day` (15d82fde), plus the
  owner's 23 Oct changes: **14 days, started automatically on the first Home visit, no "Not now"; price only in
  the last 3 days; a "New accounts get 14 days of Stash Pro free" line on the vNext Save screen** (DECISIONS D15–D17).
- Not pushed, not deployed, no migration applied, nobody enrolled. Both flags (`onboardingVNext`, `accessPilot`)
  still default off.
- Verified locally: `tsc` clean; changed app files lint with 0 errors; DB smoke suite 31/31 on a throwaway
  PostgreSQL 17; jest (see VERIFICATION or the commit message). Not verified: simulator/device run of the merged
  flow, store sandbox, Android, native-speaker review of the new copy in 7 languages.

The sections below are the pilot branch's original checkpoint (7-day wording is historical).

Resume from here after a context loss. Packet: `docs/development/stash-experience-2026-10-23/`
(copied, untracked — see `PROVENANCE.txt`; the reference copy is in `/Users/ammad/Downloads/Projects/STASH_AI-main`).

## Ownership

- Worktree: `/Users/ammad/Downloads/Projects/stash-wt-experience` (created by this session 2026-10-23 00:47 BST)
- Branch: `feat/stash-experience-7day`, base `3edfb2c4` = `origin/main` (re-fetched 23 Oct ~11:23 BST: unchanged).
  Pushed to `origin` for a **draft PR, review only** (23 Oct). Not merged, not deployed.
- Own `node_modules` from `npm ci` against the base lockfile; `package.json` / lockfile unchanged by this work.
- Executor: claude-opus-5-5. One accountable session; one read-only review subagent for W8 (no other sessions).
- Parallel work NOT owned here: `stash-wt-onboarding-vnext` (`feat/onboarding-vnext`) — onboarding S02–S04. Not edited.
- Simulator used: `iPhone 17` (`D127E655-4C90-41A7-BD97-6E4CDE8361E0`), signed out, `__DEV__` fixture mode. The two
  booted `STASH-vnext` simulators belong to the onboarding session and were not touched.

## Commits (oldest first)

| Commit | What |
|---|---|
| `de3b7301` | Backend: 3 additive migrations, edge gate, DB harness (inert by default) |
| `0d101953` | App: S01 / S08 / S07, banner, gates, offline admissions, export, reminders, analytics events |
| `5c33c9f5` | First finding, activation milestones, widget neutral state |
| `8ae21c9a` | Translations (7 languages) |
| `eb8f62d9` | Draft terms / privacy / FAQ wording (not published) |
| `aa1d69a7` | Paying member never sent to Subscribe while a purchase syncs (edge + client) |
| `45f29b7b` | Lifecycle tests, email-hash retention check, EXPERIMENT / REQUIREMENTS / RELEASE-HANDOFF, D7–D10 |
| `ef872ed8` | Repairs for the independent review (H1–H8 + normals), D11–D14 |
| `5d046f0b` | VERIFICATION.md + this STATUS |
| (last) | Terms/privacy drafts moved out of `marketing-site/` into `LEGAL-DRAFTS.md` (held back until legal review); branch pushed for a draft PR |

## Stage

| Stage | State | Exit evidence |
|---|---|---|
| W0 Base + map | done | BASELINE.md |
| W1 Contracts | done | ACCESS-MATRIX.md, DECISIONS.md |
| W2 Access foundation | done (isolated DB) | DB suite 30/30 |
| W3 Numbers/imports | partial: F08 reserve fix + finding inputs; imports owned by onboarding-vnext | U:accessFinancialInvariants |
| W4 First session/return | partial: S01, banner, first finding; S02–S04 not in this branch | screenshots (fixture) |
| W5 Findings/Solon | done for the deterministic finding + context handoff; live model eval not run | U:accessFirstFinding |
| W6 Week + expiry | done (S07, S08, reminders, widget, export, settlement path) | screenshots, DB, unit |
| W7 Purchases/experiment/measurement | done locally; store products / sandbox blocked | EXPERIMENT.md, DB#27–28 |
| W8 Skeptical review | done; findings repaired or flagged | REQUIREMENTS §11 |
| W9 Delivery | done locally; nothing published | RELEASE-HANDOFF.md, VERIFICATION.md |

## Blockers (external)

Store products for arm B; store-sandbox purchases; release-device run; legal and native-speaker reviews; owner
decisions R1, R9, R13 — RELEASE-HANDOFF §3.

## Next action

Owner review of RELEASE-HANDOFF §3 prerequisites. No production step without separate authorization.
