# 04 - Money engine review (every number the person is told)

Checkout: `/Users/ammad/Downloads/Projects/stash-wt-abroad/stash-assistant` (bc4b7025). Read-only. Proof scripts are in `/private/tmp/claude-501/-Users-ammad-Downloads-Projects-STASH-AI-main/e32722d0-b4ad-4db0-9be1-beca3f2f10f5/scratchpad/review/tmp-money/` (p1..p14, run with `npx tsx` from the repo). All paths below are relative to `stash-assistant/`.

## (a) The spend-today formula as built

1. **Weekly income** (`engine/budget.ts:190`): sum of `weeklyEstimate` of every *counted* income stream. A monthly pay is `round(perMonth*12/52)` (`engine/income.ts:112`); weekly pay uses the 25th percentile x 52/52; one unconfirmed pay (`needs_answer`) is NOT counted, so income = 0.
2. **Weekly bills** = sum of `weeklyEquivalent` of counted obligations = `round(amount * perYear / 52)` (`engine/recurring.ts:170`). A bill is smoothed over the week, never "due today".
3. `buffer = round(5% of income)`. `goals` = sum of active goals' `weeklyContribution`.
4. `budget = max(0, floorToWholeUnit(income - bills - goals - buffer))`; if `bills + goals > income` then `budget = 0` (`shortfall`).
5. `plan.available` = `budget`, or in the join week `floor(budget * daysFromJoin / 7)` (`engine/budget.ts:223`). The plan is cached in `state.plan` and only rebuilt when the Monday changes or something calls `recomputePlan` (`brain/context.ts:39`). Weeks run Mon-Sun for everyone.
6. **Spent so far** (`engine/day.ts:12`): per day, sum of `spendEffect`: + for money out that is not an obligation payment, not `transfer_own`, not category Savings; - for a *matched* refund (`refundOf` set) on the day it lands. The running total is clamped at 0 after every day.
7. `daysLeft = max(1, weekEnd - today + 1)` (calendar-day strings, so clock changes cannot move it).
8. **`allowanceToday = max(0, floorToWholeUnit((available - spentBeforeToday) / daysLeft))`** (`engine/day.ts:38`). `left today = allowance - spentToday` (can go negative -> "over today"). `remainingWeek = available - spent` (can go negative).
9. Shown through `money()` = `formatMoney` (`money.ts:110`): whole units from 10.00 up, **rounded half-up**, pence below 10.00.
10. **Not inputs:** the bank balance (`BALANCE_ENABLED` stores it but `dayState` never reads it; `engine/owe.ts:6` says "Stash holds no bank balance"), the date of the next pay, last week's over/under-spend, upcoming-this-week bills (they are smoothed), a credit card's limit.
11. Safe cases proven by script (p3/p4): no income -> `0`, never negative/NaN; bills > income -> `0`; last day of week -> `daysLeft=1` (no divide by zero); monthly pay on last working day and weekly pay are detected and counted; bill paid 6 days early or 8 days late is inside `obligationTxnIds` and is not double counted.

## (b) Findings

### MON-1 (high) "4 quid 50", "£12 50", "12 pounds 50", "£4 and 50p" log the pounds only (undercount, silent)
- `money.ts:308` / pattern 3 at `money.ts:192` and the fail-safe list at `money.ts:312` (only 3-digit leftovers are flagged, `CUT_AFTER`). The module's own rule (`money.ts:148`) says an amount that cannot be read whole must never be read smaller. `brain/guard.ts:159` knows "12 pounds 50" is two numbers, but only for validating replies, not for reading what the person typed.
- Proved (p12, p13): `parseRules("spent 4 quid 50 on coffee")` -> `log_spend amount 400`, confidence 0.9. Same for "spent £12 50 on lunch" -> 1200, "spent 12 pounds 50 on lunch" -> 1200, "coffee £4 and 50p" -> 400 (label becomes "coffee 50p"), "spent 3 pound fifty" -> 300. `hasUnclearMoney` is false for all of them.
- Worked example: lunch really cost £12.50, Stash logs £12 and says "Got it, £12 on lunch." Every such spend is 1-99p light; "4 quid 50" is very common UK speech.
- Fix: in `scanMoney`, after a pound sign/word amount with no decimals, if the text continues `^\s*(?:and\s+)?\d{1,2}(?:p)?\b` (or "fifty", "50p") either read it as pence (`£12 50` -> 1250, `4 quid 50` -> 450, `and 50p` -> +50) or set `unclear = true` so the rules ask. Also read bare "50p"/"75p" as an amount (see MON-17).
- Tester text: `spent 4 quid 50 on coffee`. PASS: reply says £4.50 (or asks "was that £4.50?"). FAIL: "Got it, £4 on coffee." Also try `spent £12 50 on lunch`.
- Confidence: proved by script (full `parseRules` path).

### MON-2 (high) A split repayment (or any matched refund) is lost when it lands before that week's spending
- `engine/day.ts:23` (`total = Math.max(0, total + dayEffect)` day by day) with `brain/splitPaid.ts:384-410` turning a friend's repayment into a `refund` credit `refundOf` the dinner.
- Proved (p5): dinner £30 on Sat 14 Nov, Jay pays £20 back Tue 17 Nov. Week 9-15 Nov shows £30 spent (full bill, not the person's £10 share). Week 16-22 Nov: refund £20 then a £30 shop on Fri -> spent **£30** (the £20 credit was clamped away on the empty Tuesday); the same £30 shop on the same day as the refund -> **£10**. Coffee £5 on the Monday before the refund -> £0; coffee £5 on Friday after -> £5. So the answer depends on the order of the day, and the repayment usually helps nothing.
- Worked example: person fronts a £30 dinner on Saturday, is told they are £30 down that week; Jay's £20 arrives Tuesday and the new week's allowance does not move.
- Fix: net a split repayment against the week (or day) of the spend it repays (it is the same money, `refundOf` points at it), or carry an unabsorbed credit forward within the week instead of clamping each day. For ordinary refunds keep the current rule but at least carry forward inside the same week.
- Tester text: needs a bank credit, so not testable on the sandbox by text alone. Unit test: `spentBetween([dinner,back,shop])` as in p5. If the sandbox lets the tester inject a credit: `split £30 with Jay` then a £20 credit with Jay's reference, then ask `what can I spend today` before and after; PASS: today's figure rises by the repayment (or this week's spent drops by £20). FAIL: no change.
- Confidence: proved by script.

### MON-3 (high) A typed spend and its bank row are both counted unless the two amounts match to the penny
- `bank/sync.ts:275` (`fits`: `c.amount === n.amount`) and `lookalikeFor` (`bank/sync.ts:~318`) require equal amounts. People type round amounts ("spent 4 on coffee"), the bank row is £4.20 / £3.95 / £6.33.
- Proved (p6): `mergeFetched([cash -£4.00], [bank -£4.20])` -> 2 rows, merged 0. `mergeFetched([cash -£4.00],[bank -£4.00])` -> 1 row.
- Worked example: "spent 4 on coffee" (£4 logged), the card row for £4.20 arrives at 13:00 -> the week shows £8.20 spent for one coffee, and no "is this the same payment?" question is asked.
- Fix: add a tolerant second pass: same day (+/-1), one candidate, `|diff| <= max(50p, 10%)`, then ASK ("Is the £4.20 Pret payment your £4 coffee?") instead of merging silently; or ask on every unmatched cash log that has a same-day card row of similar size.
- Tester text (sandbox bank with rows): type a round figure for a purchase the sandbox bank already shows with odd pence, e.g. `I spent 6 on Uber` when the bank shows Uber at 6.33 (use whatever merchant/amount the demo bank lists), then `what did I spend today`. PASS: one Uber line or a same-payment question. FAIL: both £6 and £6.33 counted.
- Confidence: proved by script.

### MON-4 (high) "What can I spend today" and "can I pay Jay £20 today" ignore the actual balance
- `engine/day.ts:27-49`, `engine/owe.ts:6`. Nothing reads `bank.accounts[].balance` (`bank/balances.ts`) when computing the figure.
- Worked example: monthly pay £2,500, rent £900, the person spent early and has £70 left 4 days before pay day. Plan says £340/week; on Thursday with nothing spent that week Stash says "£85 to spend today. £340 left this week." The account cannot cover it. Same blind spot lets the owe/send flows say "You can pay Jay £20 today and still have £41 for the week".
- Fix: when a balance is known (BALANCE_ENABLED), cap `remainingWeek` and `allowanceToday` at `balance_of_current_accounts - bills_due_before_next_pay` (never lift it), and say so ("your account only has £70, so I'd keep it to £x"). Without a balance keep today's behaviour.
- Tester text: `what can I spend today` then `what's my balance`. PASS: the daily figure is never more than the balance (when the balance is small). FAIL: allowance larger than the balance.
- Confidence: confirmed in code (the balance is never an input). Whether a person ever hits it depends on data; not provable from a sandbox with a large fake balance.

### MON-5 (medium) US/Canada dates are read day-first
- `brain/runwayTurn.ts:202-209` ("28/11 ... day first: the UK and Nigerian way"). No country/currency is passed to `readRunwayDay`, although CAD/USD people now exist.
- Proved (p7), today = 17 Nov: "12/05" -> past (12 May) -> Stash asks; "11/12" -> 11 Dec (a US reader meant 12 Nov, in the past); "1/2" -> 1 Feb 2027 (US: 2 Jan). For a USD/CAD person "I have $300 until 1/2" gives a 76-day figure instead of 46 days, silently.
- Fix: pass the person's country to `readRunwayDay`; for US/CA read `m/d`, and when both parts are <= 12 and the country is US/CA also treat as ambiguous only if the two readings differ by more than a week (or ask).
- Tester text (on a Canada/US sandbox profile): `I have $300 until 12/05`. PASS: reads 5 Dec (19 days, about $15 a day) or asks which. FAIL: says that date has passed / uses 12 May.
- Confidence: proved by script.

### MON-6 (medium) Dollar people default to Toronto / New York; and a CAD/USD profile with no `country` falls to London
- `bank/countries.ts:20-21` (single zone per country), `:68` and `:71` (`COUNTRY_LIST` is only GB/NG, so a dollar currency or a stored zone like `America/Vancouver` is ignored). With HOME_COUNTRY_ENABLED on, a several-zone country keeps the default until the zone question is answered (`bank/markets.ts:172`); with it off the question is never asked.
- Proved (p14): `timeZoneFor({currency:'CAD'})` -> `Europe/London`; with `country:'CA'` -> `America/Toronto`; stored tz Vancouver without country -> London.
- Worked example: a Vancouver person gets "today" and "this week" cut at Toronto midnight (spend at 9:30pm PT counts for tomorrow) and the 08:00 text arrives at 05:00 PT, the 20:30 text at 17:30 PT. If `country` is ever unset on a dollar profile (re-derived by `syncTimeZone`), they get London time: 08:00 at 00:00-03:00 their time, quiet hours inverted.
- Fix: in `timeZoneFor` look up `Object.values(COUNTRIES)` (as `countryFor` already does) and honour a stored `tz` that Intl accepts; ask the zone question for CA/US even when `HOME_COUNTRY_ENABLED` is off.
- Tester: set a +1 profile; text `what time is it for you` is not a feature. Check via the control panel: profile tz and the scheduled times. PASS: a zone the person picked; FAIL: Toronto for a Vancouver person.
- Confidence: proved by script for the London fallback; the Vancouver effect is confirmed in code. Reach of the London fallback (profile without `country`) is suspected.

### MON-7 (medium) Goal sentences with absurd or self-defeating numbers
- `engine/goals.ts:33-36` (no cap on `weeks` when no date is given) and `copy/messages.ts:274` ("about N weeks", no separators or years); `engine/goals.ts:540-566` (a near date can make the weekly cost the whole target).
- Proved (p9): target £10,000, no income known -> "Holiday: £10,000 at £1 a week takes about 10000 weeks. Your week goes from £0 to £0." Target £100,000 with £548 weekly budget -> "takes about 1819 weeks." Target £5,000 by tomorrow -> "£5,000 a week. Your week goes from £548 to £0." with option "1 Yes, start it". Already saved £6,000 of a £5,000 goal -> "is £0 a week" and the goal is created active.
- Fix: cap/translate `weeks` (over 104 -> "about N years", or refuse and ask for a date); if `budgetAfter == 0` or weekly > weekly budget, don't offer "Yes, start it"; if `saved >= target` mark done at creation.
- Tester text: `save £100000 for a house` (no date) and `save £5000 for a car by tomorrow`. PASS: sensible years / a refusal / no "£0 week" yes-button. FAIL: "about 1819 weeks", "£5,000 a week ... to £0".
- Confidence: proved by script (engine + copy).

### MON-8 (medium) A £0 plan is described as "You've used all of this week's amount"
- `copy/replies.ts:17-19` (`remainingWeek === 0`): a person whose income is not yet counted (or bills > income) has `available = 0`.
- Proved (p11): "£0 to spend today. You've used all of this week's amount. Next week starts fresh on Monday." for `available = 0`, `spent = 0`. Reach depends on the router asking the income question first (it did for `few_sightings` in p4); not traced for every state.
- Fix: when `plan.available === 0 && spent === 0`, say why ("I can't work out a weekly amount yet: I haven't counted your pay / your bills are more than your income") instead of "used all".
- Tester text: new demo profile with no pay seen, `what can I spend today`. PASS: explains there is no amount yet. FAIL: "You've used all of this week's amount."
- Confidence: proved by script at copy level; end-to-end reach suspected.

### MON-9 (medium) A typed cash spend can swallow a different bank purchase
- `bank/sync.ts:275-286`: a cash log and a new bank row of the same amount within 3 days merge silently when there is exactly one candidate.
- Proved (p6): cash £4 on Sat, genuinely separate card coffee £4 on Mon -> 1 row (merged). If the Saturday coffee was in fact cash, one real £4 is dropped from spending. The 3-day window is wide for small round amounts.
- Fix: for amounts under about £30 narrow to same day (+/-1) or, when the cash log is not on the bank row's day, ask instead of merging.
- Tester text: `spent 4 on coffee yesterday` then sync a £4 row dated two days later. PASS: asks. FAIL: silent merge.
- Confidence: proved by script.

### MON-10 (low) "Left" figures are rounded half-up, so they overstate
- `money.ts:114` (`Math.round(abs/100)`), used for `left = allowance - spentToday` and `remainingWeek` in `copy/replies.ts:24-28`, and for bills of £20+ via `billAmount` (`copy/format.ts:13`).
- Proved (p11): allowance £48, spent £3.50 -> "£45 left to spend today" (true £44.50); spent £4.50 -> "£44" (true £43.50); week left £340.50 -> "£341". Bill £925.50 shows "£926", and a bill of £1,049.99 is shown as £1,050.
- Fix: a `formatLeft()` that floors for "left/remaining/allowance" and rounds up for "spent/over", or show pence whenever the figure is not whole.
- Tester text: `spent 3.50 on coffee` (after the daily figure is a whole number) then read "left to spend today". PASS: £x.50 or rounded down. FAIL: rounded up.
- Confidence: proved by script.

### MON-11 (low) A card in credit is described as "owed"; sign convention per provider unverified
- `copy/balance.ts:20` (`l.card` -> any non-zero amount is "X owed" using `Math.abs`).
- A card with a refund-created credit balance would read "£12 owed". Not verified against each provider's sign (Plaid reports owed as positive, TrueLayer cards differ).
- Fix: carry the sign from the adapter; say "in credit" for the opposite sign.
- Tester text: `what's my balance` with a Plaid sandbox credit card. PASS: owed matches the bank app. FAIL: sign wrong.
- Confidence: suspected (provider signs not checked).

### MON-12 (low) Sandbox de-duplication removes genuine identical purchases
- `bank/sandboxCopies.ts:21-37` (`dropSandboxCopies`: key = day|amount|merchant across ALL accounts, so two identical purchases in ONE account also collapse) and `bank/truelayer.ts:199` (this part keeps same-account duplicates).
- Only when `TRUELAYER_ENV` is not `live` and a TrueLayer bank is linked. If a real person were ever linked while that env var is unset/sandbox, two £3.50 coffees on one day become one. Demo-only today.
- Fix: in `dropSandboxCopies` apply the same same-account exception as `oneCopyAcrossAccounts` (key on `account` too).
- Tester: n/a on the demo (sandbox rows are fixed). Check config only.
- Confidence: confirmed in code.

### MON-13 (low) "50p", "a tenner", bare "3.5" are not read as amounts
- Proved (p13): `spent 50p on a bag` -> `unknown` 0.3; `bought a coffee for 3.5` -> `unknown` 0.15; `spent a fiver` -> null. Fail-safe (nothing logged) but a pence-only spend is never recorded, and what the person is told then was not checked here.
- Fix: read `\d{1,2}p` as pence (after fixing MON-1), `a fiver/tenner` as 500/1000, and a bare one-decimal number after "for/spent" as money.
- Tester text: `spent 50p on a bag`, `bought a coffee for 3.5`. PASS: logs 50p / £3.50 or asks. FAIL: ignored or a generic help line.
- Confidence: proved by script.

### MON-14 (low) Euro and other currency signs are ignored with no warning
- `money.ts:222` (`CURRENCY_OF` has no EUR; `SIGN_DIGIT` has no `€`). Proved (p2/p12): `spent €20 on lunch` -> no amount, `unclear` false, so the "wrong currency" line (`foreignMoney`) never fires. `engine` has no EUR at all (`CurrencyCode`), though `bank/markets.ts` knows EUR countries.
- Fix: treat `€` and `euros?` like another currency (foreign line) rather than silence.
- Tester text: `spent €20 on lunch`. PASS: "I only work in pounds, did you mean...". FAIL: nothing logged and a generic reply.
- Confidence: proved by script (parser); the reply text not traced.

### MON-15 (low) Split sentences with tips or percentages are not understood
- `brain/rules.ts:1840` refuses any sentence with `each`, `per person`, `half`, `%`. Safe, but "split £60 with Jay, plus 10% tip" and "split 60/40" return null and no tip/service option exists (`engine/split.ts` has `computeSplit` with tax/service ported but "Item-by-item splitting is not offered in the chat").
- Tester text: `split £60 with Jay and Sam plus 10% tip`. PASS: asks for the total with tip. FAIL: treats it as a spend.
- Confidence: proved by script (p10: null).

## Checked and fine
- **Split maths:** `evenShares`/`splitEvenly` property test (p10): 0 sum mismatches for GBP/NGN/USD, totals 1-3000, 1-9 friends. £10 over 3 -> 333/333/334 (odd penny stays with the person); ₦100 over 3 -> ₦33/₦33/₦34 (naira step). A repeated name ("Jay and Jay") is refused (`sameName`), too-small shares refused, max 10 people / £2,000.
- **Web split page** only offers "I've paid" (once); it cannot change anyone's amount (`server/splitRoutes.ts:126`). Page amounts are shown in the split's own currency with pence.
- **Day boundaries and clock changes:** all calendar maths is on `YYYY-MM-DD` strings (`clock.ts:93`, `Math.round` over exact UTC days); `localAt` iterates to a fixed point; no `Math.ceil` on millisecond day counts in the engine. Lagos/London/Toronto "today" convert correctly (p7). Last day of week gives `daysLeft=1`, never 0.
- **Scheduler:** every slot key is stored before sending (no double send on restart); a missed slot is dropped after 45 minutes and never replayed, no stale burst after a day of downtime; quiet hours 21:30-08:00 local; STOP sets `paused` and the transport refuses everything but opt-out; daily cap and WhatsApp template fallback are in `scheduler/proactive.ts`.
- **Pending -> booked:** matched by the provider reference (Plaid `pending_transaction_id`), not by guesswork; a stored pending row the bank no longer lists is dropped; a booked row keeps the spend day; relink content-dedupe counts one for one (p6).
- **Refund matching:** same merchant, 90-day look-back, partial refunds use the purchase up; an unmatched refund is neither income nor spending.
- **Money parser fail-safes:** `1.200,50` -> nothing; `£-5` -> nothing; `£1e12`/99,999,999,999 -> nothing; ranges, `£1.200`, `£12.50p`, `£12.505`, `£1'500` flagged unclear; `4.5k` = £4,500; `₦5,000`, `5k naira`, `1.5k` for a naira user correct; caps enforced in `brain/router.ts:1441`.
- **Pay-day edges:** pay on the 31st/last working day, weekly pay, a rent paid 6 days early or 8 days late, an amount that rises, a first-time bill (counted as spending until detected) all behave (p4, p8). Bills larger than income give 0, not negative.
- **Runway:** end day counts, floors to a whole unit, never promises more than `amount/days`.

## Not verified
- Nothing was run against live services or a real iMessage; the "tester text" lines assume the sandbox demo bank (rows depend on its data).
- The reach of MON-6 (profile without `country`) and MON-8 (router intercept before `todayLine`) were not traced fully.
- Provider sign conventions for card balances (MON-11), Mono/TrueLayer pending behaviour, and WhatsApp template content were not checked.
