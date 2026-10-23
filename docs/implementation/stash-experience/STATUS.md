# Stash experience — STATUS (authoritative checkpoint)

Resume from here after a context loss. Packet: `docs/development/stash-experience-2026-10-23/`
(copied, untracked — see `PROVENANCE.txt`; the reference copy is in `/Users/ammad/Downloads/Projects/STASH_AI-main`).

## Ownership

- Worktree: `/Users/ammad/Downloads/Projects/stash-wt-experience` (created by this session 2026-10-23 00:47 BST)
- Branch: `feat/stash-experience-7day`, base `3edfb2c4` = `origin/main` after `git fetch` at 00:46 BST 23 Oct
  (unchanged by the fetch; PR #161 release/2.3.5-widget merge).
- Own `node_modules` from `npm ci` against the base lockfile (exit 0).
- Executor: claude-opus-5-5 (system-reported model id). Effort: the session runs at the runner's configured
  level; it cannot be verified from inside the session beyond the model id. Not changed by this task.
- Parallel work NOT owned here: `stash-wt-onboarding-vnext` (`feat/onboarding-vnext`, base `3edfb2c4`) is an
  active Claude session implementing the 23 Oct onboarding brief (Phase A done at 00:42). Do not edit it.

## Stage

| Stage | State | Exit evidence |
|---|---|---|
| W0 Base + map | in progress | BASELINE.md |
| W1 Contracts | not started | |
| W2 Access foundation | not started | |
| W3 Numbers/imports | not started | |
| W4 First session/return | not started | |
| W5 Findings/Solon | not started | |
| W6 Week + expiry | not started | |
| W7 Purchases/experiment/measurement | not started | |
| W8 Skeptical review | not started | |
| W9 Delivery | not started | |

## Checks so far

| Check | Result |
|---|---|
| Targeted baseline (18 entitlement/money/recap suites) on untouched base | 18/18 suites, 480/480 tests pass |
| Full jest on untouched base | 1035 passed, 1 skipped, 1 failed (`storeBilledI18n.test.ts`, pre-existing, same as onboarding-vnext's baseline) |

## Next action

Finish BASELINE.md from the capability inventory, then W1 contracts (ACCESS-MATRIX, DECISIONS).
