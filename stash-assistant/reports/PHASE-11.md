# Phase 11 report: split a bill
Branch and commit: feat/stash-assistant-product @ 4ecdb96e (last Phase 11 code commit; a small 11.2 follow-up may land on top, see RUN7-STATE)
Gates on 4ecdb96e (scratch copy, keys unset): typecheck exit 0; vitest exit 0, 120 files, 6,114 passed, 1 skipped; e2e exit 0, every persona 0 problems, `out/` byte-identical to the base.

## Tasks
| Task | Commits | Rounds | Verdict |
|---|---|---|---|
| 11.3 the request page | e997e9fd, b85c6d1b | 1 | PASS after rework. `/s/:token` server-rendered page, per-person view with copy buttons and reference, "I've paid" (token in body, same-origin), identical 404 for every dead link, noindex/no-store/no-referrer/CSP, per-IP limit, nothing without `SPLIT_ENABLED`. Settle rails ported from the app. Rework: a pay link fills an amount only in the rail's own currency (Monzo GBP, Cash App USD, PayPal GBP/USD/EUR); button fonts; sort codes with dashes. |
| 11.1 split maths and the chat flow | 330c55d8, 1077397a | 1 | PASS after rework. `evenShares`/`computeSplit` ported, "split £60 dinner with Jay and Priya" read-back + yes, forwardable "Dinner, £20 each. Pay me here: <link>", who owes me, part paid, cancel, undo, limits, first names only. Rework: a just-logged spend in other words is asked about, never doubled; a split survives the bank merge (`splitTxn`). |
| 11.4 did they pay | 11cabd5d, a3bb5f85, 4ecdb96e | 2 | PASS after round 2. Sure only on the reference or one exact share with an agreeing name; otherwise one queued question; a repayment is netted like a refund and never income; nudges 3/7/max 3 riding messages; "I've paid" taps asked about. Round 1: a qualified yes ("yes half of it") no longer closes a share; part payments recorded, not logged as spends. Round 2: a negative ("he hasn't paid the 20") or wrong-direction reply ("i paid 20") never marks a share paid. |
| 11.2 how to pay me | 8e6150e1, 806db1e3 | 1 | PASS after rework. Pay link (allow-listed, saved host + handle only) or bank details by rules only, never to a model, a log, an event or the guard log; the bank's own account offered first (sealed until yes); masked read-back; change/forget at any time. Rework: a spend sentence with digits is never read as bank details; names only from a cue or a clean name; full name required. |

## Acceptance checklist
All items of 11.1 to 11.4 met, proven by the tests in each task and the reviewers' probes (shares sum to the penny; sentence tables; undo exact; dead links show nothing; XSS escaped; details absent from every sink with markers; sure/unsure tables; netting once, never below zero, closed weeks untouched; flags off byte-identical).

## Not done or not verified
- TrueLayer `account_number` and Mono `account_number` / `institution.name` are written from documents, not verified.
- Monzo's link format (`?amount=&description=`) is the app's; not checked against Monzo.
- No real bank credit has been matched; all matching is on fixtures.

## Dependency changes
None.

## Questions for the owner (continuing from 137)
138. Anyone holding the group link can tap "I've paid" for any name; a claim is never money in. Keep? (11.3)
139. If the person texts STOP, should their open request pages stop working? Today they keep working until cancel, 60 days, or all paid. (11.3)
140. `SPLIT_PAGE_PER_IP` 30 a minute. Right? (11.3)
141. Should Cash App (a dollar rail) be on the allow-list for pound and naira users? (11.3)
142. The 10-person limit includes the person; friends' shares round down, the person carries up to n−1 pence; naira splits in whole naira. Right? (11.1)
143. Family words ("split £60 with mum") are never read as names, so such a split is not saved. Right? (11.1)
144. For a person with no linked bank, "Jay paid me" only marks the share paid; their spending is unchanged. Right? (11.1, 11.4)
145. "I owe Jay £20" (money the person owes) is not built. Wanted? (11.1)
146. With a linked bank, Stash waits 24 hours after "I've paid" before asking "Has it arrived?" (`SPLIT_CLAIM_WAIT_HOURS`). Right? (11.4)
147. A "came in" note waits at most 7 days for a scheduled message, then is dropped. Right? (11.4)
148. The bank's full account number is kept sealed from link time until the person says yes to using it. Acceptable? (11.2)
149. The read-back shows only "the account ending 4821", not the account name. Show the name too? (11.2)
150. After a "no" to using the bank's account, a re-link offers it again. Right? (11.2)

## Risks the next phase should know about
- The router's `route` order now has many hooks; add new ones only beside the step the brief names, and keep paused/STOP and the other-currency step first.
- Split question data sits in `Question.subjectId` as JSON (including, after a nudge, the forward text with the page link). It is not sent to a model, but the chat thread (which a model sees, masked) can hold the forward message the person was given.
