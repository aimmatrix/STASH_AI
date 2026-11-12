# Phase 13 report: the rest worth bringing over from the app
Branch and commit: feat/stash-assistant-product @ cf29fe36 (13.1), c80a4999 (13.2 module), wired in 833ad6a9 (12.2)
Gates: as Phase 12 (e67c9a2d): typecheck 0; vitest 0, 125 files, 6,329 passed, 1 skipped; e2e 0.

Already in the assistant, so not ported: safe to spend, plan a bigger day, weekly recap, goals, bill heads-up, duplicate subscriptions, affordability.

## Tasks
| Task | Commits | Rounds | Verdict |
|---|---|---|---|
| 13.2 "this has to last until…" | 8c3b88a0, c80a4999; hook in 833ad6a9 | 1 | PASS after rework. `runwayDailyFigure` ported from the app; "I've got £120 until the 15th" / "£80 has to last till Friday" → one line with the daily amount (end day counted, rounded down so it never promises more); asks when the day is missing, past or unclear; never logs, never stores. Rework: every ask quotes a sentence the turn reads. With `CATEGORY_PLAN_ENABLED` a bare "£120 until Friday" is now answered instead of logged as a spend. |
| 13.1 bank-app screenshots | b939548b, cf29fe36 | 1 | PASS after rework. For people with no linked bank: "I read 6 payments, £84.20, Mon to Wed. Add them?"; a yes adds today's and yesterday's money-out rows as one batch with one undo; rows already counted, money in, unclear rows, bills and older days are left out and named. Rework: rows that turned into another day are named honestly; a caption spend is hidden only by an offered money-out row; "add them" / "go on" are yeses. |
| 13.3 one pattern line in the review | — | — | Skipped (optional; the brief allows it when the night is short). |

## Questions for the owner (renumbered 12 Nov 2026 to match `OWNER-QUESTIONS.md`: 181 to 183 are new; the others repeat an earlier question and carry its number, 166 to 171)
181. Runway: the end day is counted (lower daily figure). Count to the day before instead? (13.2)
168. Runway: "until the 5th" said on the 10th rolls to next month. Ask instead? (13.2)
167. Runway has no flag of its own (it runs under `CATEGORY_PLAN_ENABLED`). Separate `RUNWAY_ENABLED`? (13.2)
182. Screenshots add only today's and yesterday's rows. Allow earlier counted days of this week? (13.1)
171. Screenshot rows below 0.5 confidence (or with none) are left out as unclear. Right? (13.1)
183. A typed log of the same amount within 3 days that names no shop leaves a screenshot row out as "may already be counted" (so a real second spend can be lost unless typed). Ask instead? (13.1)
