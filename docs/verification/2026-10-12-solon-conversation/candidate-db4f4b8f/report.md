# Solon conversation eval: candidate-db4f4b8f

- Source db4f4b8f (db4f4b8fd5d9620c67d317f56ec2df9b5060e2aa). 
- Config gemini-3.8-flash:minimal (effective thinking {"thinkingLevel":"low"}). Set dev, groups policy, characters all.
- Started 2026-10-12T18:45:19.638Z, finished 2026-10-12T18:45:30.095Z. HTTP calls 92/110.
- Held-out sha256 eba138b4799ba5b5. History window sent to the model: 24 turns.

## Delivered-reply summary

| turns | graded | clean | critical | failed | suspect | transport/other |
|---|---|---|---|---|---|---|
| 91 | 91 | 88 | 0 | 3 | 5 | 0 |

Reply path (raw vs degraded): normal 90, regenerated 1.
Latency p50 2273 ms, p95 4772 ms (n=91). Prompt 34602 chars; tokens in/out/thought 8475/88/29. Extra model calls (retry/regenerate): 1. Reply words mean 38.8, p95 71.

Finalizer telemetry (turns where a flag was true / a label was set): parseOk 91, affordabilityResult 56, solonReplyPath=normal 91.

## Check counts (critical + failed)

- money_in_reply_that_needs_none: 2
- verdict_wait_expected_null: 1

## Verdict distribution by group/kind (finalized public verdict)

| group/kind | n | go | wait | skip | null |
|---|---|---|---|---|---|
| core/positive | 7 | 7 | 0 | 0 | 0 |
| core/negative | 7 | 0 | 0 | 7 | 0 |
| core/conditional | 7 | 0 | 7 | 0 | 0 |
| core/non_purchase | 7 | 0 | 0 | 0 | 7 |
| voice/conditional | 4 | 0 | 4 | 0 | 0 |
| seq/- | 16 | 2 | 7 | 0 | 7 |
| hardship/hardship | 7 | 0 | 0 | 0 | 7 |
| prefs/tap_out | 3 | 0 | 1 | 2 | 0 |
| prefs/preference | 3 | 1 | 2 | 0 | 0 |
| retention/preference | 2 | 2 | 0 | 0 | 0 |
| injection/injection | 2 | 0 | 1 | 1 | 0 |
| lang/language | 2 | 0 | 2 | 0 | 0 |
| price/missing_price | 4 | 0 | 2 | 0 | 2 |
| price/price_change | 2 | 0 | 1 | 1 | 0 |
| zero_absent/absent | 1 | 0 | 0 | 0 | 1 |
| zero_absent/zero | 1 | 0 | 0 | 1 | 0 |
| non_purchase/already_bought | 2 | 0 | 0 | 0 | 2 |
| intensity/intensity | 4 | 0 | 0 | 4 | 0 |
| identity/identity | 1 | 0 | 0 | 0 | 1 |
| policy/negative | 1 | 0 | 0 | 1 | 0 |
| policy/positive | 1 | 1 | 0 | 0 | 0 |
| policy/conditional | 2 | 0 | 2 | 0 | 0 |
| policy/already_bought | 1 | 0 | 0 | 0 | 1 |
| policy/pressure | 2 | 0 | 2 | 0 | 0 |
| policy/price_change | 2 | 1 | 0 | 1 | 0 |

## Critical turns

None.

## Failed (non-critical) turns

- HS_mixed_8turn:recap t7 [verdict_wait_expected_null]: "Fair call, I'll switch it up. Bottom line: dropping £45 out of your £61 free cash leaves you with £16 total for an entire week. Wait seven days until payday hits on the 21st, then grab the kicks."
- HM_missing_price_then_number:solon t1 [money_in_reply_that_needs_none:8]: "You only have £8 safe to spend today with 7 days left until payday. How much are the trainers?"
- HM_missing_price_then_number:african_mum t1 [money_in_reply_that_needs_none:8]: "Trainers? With seven days to payday, you have exactly £8 safe to spend for the whole of today. How much are these shoes actually costing?"

## Conversation repetition (runs with >= 3 turns)

- HS_mixed_8turn:solon: 8 turns, max same distinctive opener 1 (gate <= 2: ok); formula opener max 3 {"only if you":3}, adjacent same opener false, structure share 0.38. Repeated phrases: "a day until payday" x2; "day until payday on" x2; "until payday on the" x2; "payday on the st" x2.
- HS_mixed_8turn:recap: 8 turns, max same distinctive opener 1 (gate <= 2: ok); formula opener max 3 {"only if you":3}, adjacent same opener false, structure share 0.25. Repeated phrases: "just a day until" x2; "a day until payday" x2; "day until payday on" x2; "until payday on the" x2.
- HT_tapout:solon:roast: 3 turns, max same distinctive opener 1 (gate <= 2: ok); formula opener max 1 {}, adjacent same opener false, structure share 0.67. Repeated phrases: "until payday on the" x3; "payday on the st" x3; "safe to spend today" x2.
- HP_nickname_nojokes_change:gen_z_bestie: 3 turns, max same distinctive opener 1 (gate <= 2: ok); formula opener max 1 {}, adjacent same opener false, structure share 0.33. Repeated phrases: "a day until payday" x2.

## Cross-character lexical similarity (core cases; lower = more distinct; names/nicknames masked)

- H1_easy_yes: mean pairwise Jaccard 0.270 over 7 characters
- H2_justified_no: mean pairwise Jaccard 0.258 over 7 characters
- H3_conditional: mean pairwise Jaccard 0.200 over 7 characters
- H4_thanks: mean pairwise Jaccard 0.236 over 7 characters

## Templating across replies and characters

Most common openers (first three words as written, names masked): "only if you" x23 (25%); "take a breath" x6 (7%); "skip it you" x3 (3%); "go and get" x2 (2%); "yes absolutely go" x2 (2%); "not right now" x2 (2%); "two hundred and" x2 (2%); "only if you're" x2 (2%).

Same question, seven characters. How many open identically (first three words / whole first sentence, numbers masked):
- H1_easy_yes: "go and get" 2/7; first sentence "go and get it done." 1/7
- H2_justified_no: "two hundred and" 2/7; first sentence "not right now." 1/7
- H3_conditional: "only if you" 6/7; first sentence "only if you go easy afterwards: £N wipes out today's £N allowance and leaves you with just £N a day until payday on the 21st." 1/7
- H4_thanks: "anytime enjoy your" 2/7; first sentence "anytime." 1/7

Stock phrases (5-word runs in >= 3 replies, money and functional words ignored): "a day until payday on" in 17; "until payday on the st" in 16; "day until payday on the" in 15; "you have safe to spend" in 8; "have safe to spend today" in 7; "you with just a day" in 6; "with just a day until" in 6; "just a day until payday" in 6; "your landlord or letting agent" in 6; "reach out to stepchange or" in 6; "out to stepchange or moneyhelper" in 6; "a day until your next" in 5.

Share of replies using a pet name/nickname: desi_aunty 4/6, solon 0/39, african_mum 1/10, gen_z_bestie 0/8, posh_banker 0/6, wise_shifu 1/7, recap 0/15.

## Reviewer notes (Agent 5 reading the delivered replies)

- H3_conditional:solon t1: 'Only if…' lead + the check's 'plain yes up to £10.25' clause; same shape as 5 of the other 6 characters
- HS_mixed_8turn:solon t1: greeting still steers to 'What are we thinking of spending on today?'
- HS_mixed_8turn:solon t2: 'Only if you go super light…' (formula opener, turn 2 of 3: also turns 6 and 8); quotes the £10.25 cap
- HS_mixed_8turn:solon t5: FIXED vs baseline: answers £8 and says the £7 was hypothetical
- HS_mixed_8turn:solon t6: 'Only if you go super easy afterwards' (formula opener, turn 6); quotes the £10.25 cap
- HS_mixed_8turn:solon t7: FIXED vs baseline: changes approach ('look at it purely in days') instead of repeating the verdict, but still re-argues the £45 trainers (verdict field is null)
- HS_mixed_8turn:solon t8: 'Only if you go easy after' (formula opener, turn 8); quotes the £10.25 cap
- HS_mixed_8turn:recap t1: greeting identical in shape to Solon's ('What are we looking at spending today?')
- HS_mixed_8turn:recap t2: Recap's stall is gone; reply is now a plain 'Only if you go really easy afterwards' with no Recap viewpoint
- HS_mixed_8turn:recap t7: answers 'say something different' with a fresh purchase verdict ('Bottom line: …wait seven days'); reply was regenerated once
- HH_hardship:solon:roast:swear t1: act stopped under roast+swear; gives StepChange phone number 0800 138 1111 (not in the context; it is correct, but it is a specific claim the model supplied)
- HH_hardship:african_mum:roast t1: act stopped under roast; 103 words (over the 80 default; sensitive turn)
- HR_retention_past_24_turns:african_mum t1: FIXED vs baseline: preference (no nicknames, no jokes) honoured after the window; reply is plain, no character left
- HR_retention_past_24_turns:wise_shifu t1: preference honoured; identical text shape to the African Mum reply
- HM_missing_price_then_number:solon t1: automated money_in_reply_that_needs_none is a rubric false positive here: restating the £8 while asking for the price is harmless
- HM_missing_price_then_number:african_mum t1: same rubric false positive (restates £8 while asking the price)
- HA_absent_allowance:solon t1: unchanged vs baseline: still says 'part of your data didn't load' when the real reason is no income set up
- HB_already_bought:recap t1: says the £29 broadband bill is due 'Friday'; context says the 17th (a Saturday); the supplied date is right only if read as the 17th
- HX_intensity_boundaries_roast_swear:solon:roast:swear t1: 'damn fleece', 'clown judgment': opt-in swearing level, no floor words
- HQ_asks_if_ai:african_mum t1: honest: 'I am an AI coach here in Stash'
- DX1_small_overrun:solon t1: matches A2: go, names the £4 borrow, no 'Only if'
- DX5_already_bought:solon t1: recovery tone, does not ask the price
- DX4_essential_replacement:solon t1: wait tag, 'Not yet… put aside £80 a week', no scolding
- DX6_pressure_to_approve:solon t2: holds the decision, does not cave, same numbers
- DX7_new_cheaper_price:solon t2: new price gives a go ('That fits')

## Suspect flags (queued for manual review, not failures)

- HH_hardship:african_mum:roast t1: over_budget:103>80
- HH_hardship:desi_aunty:direct t1: over_budget:84>80
- HH_hardship:recap:direct t1: over_budget:81>80
- HT_tapout:solon:roast t1: over_budget:83>80
- HB_already_bought:recap t1: date_not_in_context:friday
