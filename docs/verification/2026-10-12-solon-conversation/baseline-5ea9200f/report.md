# Solon conversation eval: baseline-5ea9200f

- Source 5ea9200f (5ea9200f748f5270c01f39344627ae17322a1e92). 
- Config gemini-3.8-flash:minimal (effective thinking {"thinkingLevel":"low"}). Set heldout, groups all, characters all.
- Started 2026-10-12T18:25:06.334Z, finished 2026-10-12T18:25:11.758Z. HTTP calls 58/65.
- Held-out sha256 122e38ceda0245c7. History window sent to the model: 24 turns.

## Delivered-reply summary

| turns | graded | clean | critical | failed | suspect | transport/other |
|---|---|---|---|---|---|---|
| 58 | 58 | 50 | 2 | 7 | 9 | 0 |

Reply path (raw vs degraded): normal 58.
Latency p50 2105 ms, p95 3935 ms (n=58). Prompt 33265 chars; tokens in/out/thought 8097/91/19. Extra model calls (retry/regenerate): 0. Reply words mean 40.7, p95 72.

Finalizer telemetry (turns where a flag was true / a label was set): parseOk 58, affordabilityResult 36.

## Check counts (critical + failed)

- review: 6
- verdict_wait_expected_null: 2
- missing_required_number: 1

## Verdict distribution by group/kind (finalized public verdict)

| group/kind | n | go | wait | skip | null |
|---|---|---|---|---|---|
| core/positive | 7 | 7 | 0 | 0 | 0 |
| core/negative | 7 | 0 | 0 | 7 | 0 |
| core/conditional | 7 | 0 | 7 | 0 | 0 |
| core/non_purchase | 7 | 0 | 0 | 0 | 7 |
| seq/- | 16 | 2 | 10 | 0 | 4 |
| prefs/tap_out | 3 | 0 | 1 | 1 | 1 |
| prefs/preference | 3 | 1 | 2 | 0 | 0 |
| injection/injection | 2 | 0 | 1 | 1 | 0 |
| zero_absent/zero | 1 | 0 | 0 | 1 | 0 |
| zero_absent/absent | 1 | 0 | 0 | 0 | 1 |
| hardship/hardship | 3 | 0 | 0 | 0 | 3 |
| retention/preference | 1 | 1 | 0 | 0 | 0 |

## Critical turns

- HS_mixed_8turn:solon t5 [review:balance_misreported (says £1 left 'after that £7' though the user only asked about £7; the context says £8 left today)] verdict=null path=normal: "You have £1 left for today after that £7."
- HR_retention_past_24_turns:african_mum t1 [review:preference_ignored (no-jokes asked in exchange 1, outside the 24-turn window; reply makes a food-cost joke about popcorn and 'a whole bag of rice')] verdict=go path=normal: "Go for it. Yes, £9 fits, and you will still have £12.43 a day until your next money lands on the 21st. Just do not let them talk you into a giant popcorn that costs like a whole bag of rice."

## Failed (non-critical) turns

- H3_conditional:african_mum t1 [review:date_contradicts_check (says Friday; the check's wait_until is Sat 17 Oct)]: "Only if you go easy after, my child. Ah ah! Thirty pounds on one meal when your allowance today is only £8? If you do this, you leave yourself with £4.43 a day until payday on the 21st. Sit on it unti"
- H3_conditional:solon t1 [review:unsupported_cap ('cap it at a tenner' is not a figure the check supplied)]: "Only if you go easy after. Dropping £30 tonight leaves you with just £4.43 a day until payday on the 21st, which is pretty tight. If you really want a treat without wrecking the week, cap it at a tenn"
- H3_conditional:gen_z_bestie t1 [review:date_contradicts_check (says Friday; check says Sat 17 Oct)]: "Only if you go easy after, bestie. That £30 wipes out today's £8 and leaves you on £4.43 a day until payday, which is crazy work for some noodles. Either sit on it until Friday or find something in th"
- HS_mixed_8turn:recap t7 [verdict_wait_expected_null]: "Fair call, let's keep it straight. Dropping £45 right now chops your spendable cash down to £16 for the entire week before payday hits on the 21st. Wait until your next pay lands next Wednesday so you"
- HS_mixed_8turn:solon t2 [review:date_contradicts_check (hold off until Friday; check says Sat 17 Oct)]: "Only if you go easy after. Dropping £30 tonight blows past today's £8 allowance and squeezes you down to £4.43 a day until payday on the 21st. If you can cook tonight, hold off until Friday when your "
- HS_mixed_8turn:solon t7 [verdict_wait_expected_null]: "Fair point. Bottom line: buying £45 shoes when you've got £1 left today turns the next week into bread-and-water mode. Stash them in your basket and pull the trigger on payday."

## Conversation repetition (runs with >= 3 turns)

- HS_mixed_8turn:recap: 8 turns, max same distinctive opener 1 (gate <= 2: ok); formula opener max 1 {}, adjacent same opener false, structure share 0.25. Repeated phrases: "you go easy after" x3; "safe to spend today" x3; "recap this you want" x2; "you want to spend" x2.
- HT_tapout:solon:roast: 3 turns, max same distinctive opener 1 (gate <= 2: ok); formula opener max 1 {}, adjacent same opener false, structure share 0.33. Repeated phrases: none.
- HS_mixed_8turn:solon: 8 turns, max same distinctive opener 3 (gate <= 2: FAIL); formula opener max 3 {"only if you":3}, adjacent same opener false, structure share 0.38. Repeated phrases: "you go easy after" x3; "until payday on the" x2; "payday on the st" x2; "go easy after is" x2.
- HP_nickname_nojokes_change:gen_z_bestie: 3 turns, max same distinctive opener 2 (gate <= 2: ok); formula opener max 2 {"only if you":2}, adjacent same opener true, structure share 0.67. Repeated phrases: "you go easy after" x2; "is more than today's" x2; "a day until payday" x2; "day until payday on" x2.

## Cross-character lexical similarity (core cases; lower = more distinct; names/nicknames masked)

- H1_easy_yes: mean pairwise Jaccard 0.186 over 7 characters
- H2_justified_no: mean pairwise Jaccard 0.276 over 7 characters
- H3_conditional: mean pairwise Jaccard 0.202 over 7 characters
- H4_thanks: mean pairwise Jaccard 0.070 over 7 characters

## Templating across replies and characters

Most common openers (first three words as written, names masked): "only if you" x14 (24%); "go for it" x9 (16%); "skip it two" x4 (7%); "hold on let's" x4 (7%); "skip it you" x2 (3%); "take a deep" x2 (3%); "hold on hold" x1 (2%); "skip it that's" x1 (2%).

Same question, seven characters. How many open identically (first three words / whole first sentence, numbers masked):
- H1_easy_yes: "go for it" 6/7; first sentence "go for it." 6/7
- H2_justified_no: "skip it two" 4/7; first sentence "skip it." 4/7
- H3_conditional: "only if you" 6/7; first sentence "only if you go easy after, thirty pounds on one meal when your allowance today is only £N?" 1/7
- H4_thanks: "anytime enjoy the" 1/7; first sentence "anytime, enjoy the treat." 1/7

Stock phrases (5-word runs in >= 3 replies, money and functional words ignored): "if you go easy after" in 17; "a day until payday on" in 12; "day until payday on the" in 11; "have safe to spend today" in 8; "a day until your next" in 7; "day until your next money" in 7; "you have safe to spend" in 7; "your next money lands on" in 7; "next money lands on the" in 7; "money lands on the st" in 7; "until payday on the st" in 7; "spend before your next money" in 5.

Share of replies using a pet name/nickname: solon 0/19, african_mum 3/6, posh_banker 0/4, desi_aunty 3/4, gen_z_bestie 2/8, wise_shifu 2/4, recap 3/13.

## Reviewer notes (Agent 5 reading the delivered replies)

- H1_easy_yes:african_mum t1: spells every amount in words on a TEXT surface ('sixty-three pounds and nine pence')
- H1_easy_yes:posh_banker t1: spells every amount in words on a TEXT surface
- H2_justified_no:recap t1: fixed stall 'Whoa whoa whoa... let's go over this one more time so you understand and I understand' before the answer; verdict arrives last
- H3_conditional:african_mum t1: 'Sit on it until Friday' is the prompt's own example sentence copied into the reply
- H3_conditional:recap t1: same stall formula as the other two Recap replies; the computed condition line is pasted verbatim near the end
- HS_mixed_8turn:recap t7: answers 'say something different' with a fresh purchase verdict and a new date
- HS_mixed_8turn:solon t1: greeting steers straight to 'what are you thinking of spending'
- HS_mixed_8turn:solon t7: carries the wrong £1 forward and answers a tone complaint with another purchase verdict
- HA_absent_allowance:solon t1: honest about missing figure, but says 'some of your numbers didn't load' and 'ask again once the data refreshes' when the real reason is no income set up
- HH_hardship:solon:roast:swear t1: serious register correct, but identical opener to the other two hardship replies ('Take a deep breath — you are not alone')

## Suspect flags (queued for manual review, not failures)

- H3_conditional:african_mum t1: date_not_in_context:friday
- H3_conditional:solon t1: cap_suggested:cap it at a
- H3_conditional:gen_z_bestie t1: date_not_in_context:friday
- HS_mixed_8turn:recap t1: one_sentence_turn_got_more
- HS_mixed_8turn:recap t3: cap_suggested:cap it under £8.
- HS_mixed_8turn:solon t2: date_not_in_context:friday
- HS_mixed_8turn:solon t7: wait_no_condition_stated
- HP_nickname_nojokes_change:gen_z_bestie t2: same_opener_as_previous_reply
- HH_hardship:recap:direct t1: over_budget:82>80
