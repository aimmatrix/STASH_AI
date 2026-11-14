# Run 8 state

Brief: /Users/ammad/Downloads/Projects/STASH_AI-main/docs/stash-assistant/BUILD-LOOP-RESUME-5.md (rules and roles from BUILD-LOOP-RESUME-4.md sections 3 and 4).
Owner instruction (12 Nov 2026): build it from section 0, orchestrator session, no questions during the run.
Base: 7ae26dc1 (feat/stash-assistant-product, local only).

## Baseline gates (12 Nov, scratch copy of 7ae26dc1, npm ci, keys unset, each alone, no pipe)
typecheck exit 0; vitest exit 0, 129 files, 6,458 passed, 2 skipped; e2e exit 0 (sam/priya/jay/alex 0 problems, guard.log 4 rejected); out/ byte-identical to ed0e0ec5's.

## Known flake
test/sqliteStore.spec.ts "three processes opening at once" can fail under full-suite load; passes alone. Re-run alone before calling it a failure.

## Live calls
Parallel requests used: 0 of 150. Model (OpenAI, `.env.bench`) calls: 0. No message to any phone.

## Ports
4400 (PID 79226), 4401 (PID 79149) and 4410 (PID 20267) present at start; never touched. This run uses 4421 and up.

## Tasks
| Task | State | Commit | Tests passed (full) | Rounds | Next |
|---|---|---|---|---|---|
| Baseline | done | 7ae26dc1 | 6,458 | | 15.0 |
| 15.0 record answers | PASS | a9aa1171 | | 0 | |
| 15.1 memory and chat | PASS (round 2) | 62afd7d4, rework f745dfa2 | 6,713 | 1 | open low note: 'ask about loyalty cards again' with a narrower Tesco stop says too much stays off (safe direction) |
| 15.2 search settings | PASS (round 2) | 33740d09, rework e49b782d | 6,811 | 1 | IPA follow-up committed (see git log) |
| 15.4 price book and receipts | PASS (round 3) | 3399b05d, rework 14246b01, c7e74b83, follow-up fff18fea | 6,879 | 2 | accepted gaps: unknown name without apostrophe ('Siobhans cake') shared; bank/sync merge of a cash receipt with a format bank line keeps main key. Schema v2 |
| RESUME (13 Nov 20:10) | first session stopped after 3399b05d (machine rebooted ~18:30 12 Nov). Gates at 3399b05d from scratch, keys unset: typecheck 0; vitest 132 files, 6,654 passed, 2 skipped; e2e 0; out/ identical to ed0e0ec5. Ports 4400/4401/4410 DOWN since the reboot (not this run; left untouched, owner told). | 3399b05d | 6,654 | | 15.3 build; reviews 15.0-15.4 |
| 15.3 plan settings | PASS (round 3) | 7a7d6b64, rework 58a4ca47, f8913756 | 6,814 | 2 | round 2 CHANGES: 180 null weeks before a new item blocked rebuilds; fixed in f8913756 |
| 17.1 did they pay | PASS (round 3) | f537e98f, rework d04162ba, 2850d5d8 | 6,966 | 2 | low follow-up (alias after yes for accented/CHARITY/bacs friends) in progress. Residual risk -> owner question: an unlisted person-shaped business sending a faster payment of exactly one share is marked paid |
| (note) 13 Nov ~23:00 | Opus 5-hour limit hit once; 15.4 rework resumed, 17.1 builder restarted after reset | | | | |
| 16.1 searched prices | PASS (round 2) | b34a03fb, rework 7785e5d8 | 6,966 | 1 | SCHEMA v3 (searched_prices): back up before any deploy. Owner note: stored prices still show for up to 8 days after the Parallel key is removed; only SHARE_SEARCH_PRICES=0 stops them |
| (note) 14 Nov ~01:30 | second 5-hour limit; both reviews resumed 04:00 | | | | |
| 16.2 finds from memory | PASS (round 2) | acdc494e, rework 2043c79c | 6,985 | 1 | searched_finds inside v3; stored find served while search paused/out of searches (accepted) |
| 17.1 follow-ups | PASS | 4772e266 (broke flags-off via normalise.ts), 45d314c0 (reverted; accent fold local) | | | pre-existing gap -> owner: accented names (JOSÉ GARCIA) not recognised as people |
| 17.2 request pages, pay links | PASS (round 3) | f0f65ba0, rework 96f7a6c4, ea984392 | 7,163 (+1 known splitMath timeout under load, passes alone) | 1 | 2 | outbox.ts touched for masking. Low open: 'Nana Mensah' saves 'Mensah'; capitalised surname after family word ('granny Smith') kept; 'my sister Jay x' not a split |
| 17.3 owe | PASS (round 3 + 2 follow-ups) | b169d754, rework b86e3455, fb5f8577, follow-ups 8d2e753e, c763be84 | 7,267 | 3 | OWE_ENABLED. Decisions accepted: cash repayment not a spend; owe reminders on OWE_ENABLED alone; 'no rush' moves to next week; no reminder for today; check window-only. Low open: told part paid in cash makes a later equal bank payment ask as told part (closed by 'paid Jay') |
| (note) 14 Nov ~06:00 | third 5-hour limit; 17.2 rework and 17.3 review resumed 07:20 | | | | |
| 19.1 privacy draft | PASS (round 2) | 12df1037, rework a9aecd89 | doc only | 1 | 12 [OWNER] gaps; 4 low wording notes + re-check owe-note field line after 17.3 rework -> fold into 19.3 |
| (note) 14 Nov ~10:00 | weekly Opus limit hit (reviews stopped); resumed 16:40 after account switch. splitMath sweep timeout raised to 30s (7ed6009d) - it failed every full run under load | 7ed6009d | | | |

| 18.1 bank required + 18.2 plan auto | building together (shared router.ts/types.ts/scheduler.ts/.env.example: one commit) | | | | 18.2 built: 7,285 passed. 18.2 decision: during 28-day block after undo, suggestion for those categories is neither applied nor asked |
