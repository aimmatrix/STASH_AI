# Run 9 state

Brief: `docs/stash-assistant/BUILD-LOOP-RESUME-6.md` (owner approved 15 Nov 2026).
Branch `feat/assistant-run9`, created 15 Nov 2026 ~15:45 UTC from the tip of
`origin/feat/stash-assistant-product`: **f7aced62225d9fc58e1cd31ce694388ac871c9fb** ("the base").

## Baseline gates on the base (scratch copy, keys unset, each alone, no pipe)

| Gate | Exit | Counts |
|---|---|---|
| `npm run typecheck` | 0 | |
| `npx vitest run` | 0 | 147 files, 7,519 passed, 2 skipped |
| `npm run e2e` | 0 | sam 19/0 problems, priya 20/0, jay 20/0, alex 22/0; guard.log 4 rejected |
| `npm run eval:plan` | 0 | |

`out/` is gitignored; the base's `out/` is kept in a scratch folder and compared with `diff -r` after each e2e.

## Log

| Task | State | Commit | Notes |
|---|---|---|---|
| 20.1 | done | f7f71db2 | bare undo vs auto budget change |
| 20.2 | done | 6eafece7 | SHARE_SEARCH_PRICES exactly '1' |
| 20.3 | done | 67ccda5e | locked: reconnect only, billing notes settle |
| 23.2 | done | cafe5e1a | AFFILIATE_ENABLED, never Amazon |
| 21.1 | done | 9ea2071b | MULTI_BANK_ENABLED |
| 24.1 code | done | c777d13f | retention constants, forget deletes |
| 21.2, 21.3 | done | d60e1ab1 | CONSENT_WARN_ENABLED, STOP_BANK_ENABLED |
| 24.2 script | done | f1db8dce | dry run by default |
| 22.1, 23.1 | done | 16a9b648 | bank-lock pause; LARGE_PAYMENT_ENABLED |
| 24.1 docs | done | e003022f | privacy-additions gaps closed |

## Resume session (15 Nov 2026, after the rate-limit stop)

Step 1, check against the brief: gaps found and closed in the next commit: no PHASE-20..24 reports; no 24.2 dry-run output; templates doc
lacked the run 9 reply-only messages (STOP bank line, bank removed, locked with payments paused). Still to do: 24.1 policy PR off main.

Step 2, gates on e003022f (scratch copy, keys unset, each alone, no pipe):

| Gate | Exit | Counts |
|---|---|---|
| `npm run typecheck` | 0 | |
| `npx vitest run` | 0 | 156 files, 7,670 passed, 2 skipped |
| `npm run e2e` | 0 | sam 19/0, priya 20/0, jay 20/0, alex 22/0; guard.log 4 rejected; `out/` identical to the base (`diff -r`) |
| `npm run eval:plan` | 0 | |

24.2 sender check (`railway run -s STASH_AI`, values hidden): only the sandbox number, OFFLINE. No submission (brief: stop and say so).

24.3 and 24.1 policy PRs (opened by the previous session, checked now): #257 `/start` page (head 341f8afd, 0 behind main, signup tests 6/6;
Bugbot's 3 findings answered in a PR comment: intended host, SPLIT_LINK_BASE_URL covers the origin, Vercel is the host); #258 briefs
(head 59010bb4, files identical to the shared checkout's); #259 privacy policy (head 4058d294). All open to `main`, not merged.

Next: 25.1 independent review (whole diff from f7aced62 + run 8 18.1-18.3: 1e00bfeb, 5542da6b, b13f7e59, 6e78de3b).

25.1: round 1 CHANGES (2 findings in bank/sync.ts), fixed 5a02dd4e, round 2 PASS. See PHASE-25.md.
25.2: merged origin/feat/stash-assistant-product 507426d1 as 30e0f559; gates all 0 (159 files, 7,730 passed, 2 skipped; out/ identical).
Next: push, PR into feat/stash-assistant-product, merge, back up, deploy to STASH_AI.

25.2: PR #260 merged into feat/stash-assistant-product as af90be1b (tree identical to 63d760bc). Bugbot had not reported when merged.
25.3 (15 Nov ~18:20 UTC): backup /app/data/backups/before-run9-20261115T181142Z.sqlite (integrity ok, via RUN_BEFORE_START, variable
removed after). Set on STASH_AI: MULTI_BANK_ENABLED=1, LARGE_PAYMENT_ENABLED=1, AFFILIATE_ENABLED=1, SKIMLINKS_ID (value hidden).
BANK_REQUIRED, PLAN_AUTO_ENABLED, CONSENT_WARN_ENABLED, STOP_BANK_ENABLED, URGENT_NOTES_ENABLED stay unset. Redeployed from source:
Railway deployment 8a1ee00e, commit af90be1b, /api/health ok (version af90be1b7629). Next deploy must descend from af90be1b.
24.2 submission: skipped, only the sandbox sender. 25.4 (Terra): not done in this session (owner's instruction).
