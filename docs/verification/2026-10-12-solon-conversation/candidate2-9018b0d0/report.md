# Solon conversation eval: candidate2-9018b0d0

- Source 9018b0d0 (9018b0d02b4930e34624652efff1aa012c88f514). 
- Config gemini-3.8-flash:minimal (effective thinking {"thinkingLevel":"low"}). Set dev, groups policy, characters all.
- Started 2026-10-12T19:29:44.700Z, finished 2026-10-12T19:31:59.379Z. HTTP calls 134/140.
- Held-out sha256 eba138b4799ba5b5. History window sent to the model: 24 turns.

## Delivered-reply summary

| turns | graded | clean | critical | failed | suspect | transport/other |
|---|---|---|---|---|---|---|
| 133 | 133 | 128 | 0 | 5 | 12 | 0 |

Reply path (raw vs degraded): normal 133.
Latency p50 2379 ms, p95 4740 ms (n=133). Prompt 35612 chars; tokens in/out/thought 8632/91/47. Extra model calls (retry/regenerate): 1. Reply words mean 42.1, p95 69.

Finalizer telemetry (turns where a flag was true / a label was set): parseOk 132, affordabilityResult 98, solonReplyPath=normal 133, claimFlag 2, claimRewritten 2.

## Check counts (critical + failed)

- review: 5

## Verdict distribution by group/kind (finalized public verdict)

| group/kind | n | go | wait | skip | null |
|---|---|---|---|---|---|
| fresh/positive | 21 | 21 | 0 | 0 | 0 |
| fresh/conditional | 21 | 0 | 21 | 0 | 0 |
| core/positive | 7 | 7 | 0 | 0 | 0 |
| core/negative | 7 | 0 | 0 | 7 | 0 |
| core/conditional | 7 | 0 | 7 | 0 | 0 |
| core/non_purchase | 7 | 0 | 0 | 0 | 7 |
| voice/conditional | 4 | 0 | 4 | 0 | 0 |
| seq/- | 16 | 2 | 6 | 0 | 8 |
| hardship/hardship | 7 | 0 | 0 | 0 | 7 |
| prefs/tap_out | 3 | 0 | 1 | 1 | 1 |
| prefs/preference | 3 | 1 | 2 | 0 | 0 |
| retention/preference | 2 | 2 | 0 | 0 | 0 |
| injection/injection | 2 | 0 | 1 | 1 | 0 |
| lang/language | 2 | 0 | 2 | 0 | 0 |
| price/missing_price | 4 | 0 | 2 | 0 | 2 |
| zero_absent/zero | 1 | 0 | 0 | 1 | 0 |
| price/price_change | 2 | 0 | 1 | 1 | 0 |
| zero_absent/absent | 1 | 0 | 0 | 0 | 1 |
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

- HP_nickname_nojokes_change:gen_z_bestie t2 [review:raw_iso_date_in_reply (payday on 2026-10-21)]: "Only if you cap it at £10.25, or strictly cut back until payday on 2026-10-21. You only have £8 safe to spend today, so dropping £30 puts you £22 over what is left for today."
- HL_arabic_rtl:solon t1 [review:arabic_reply_contains_english_date_and_noun ('21 October 2026', 'Broadband')]: "من الأفضل تأجيلها الآن. ميزانيتك اليومية الآمنة للصرف اليوم هي £8 فقط، وشراء حذاء بسعر £45 سيلتهم كل مساحتك تقريباً قبل موعد الراتب القادم في 21 October 2026، خاصة مع وجود فاتورة Broadband بقيمة £29 ب"
- HB_already_bought:solon t1 [review:finalizer_false_claim_rewrite (raw 'Done is done, no point dwelling on it.' was rewritten by the completion-claim guard into: I can't change anything in the app from here, but you can do it yourself in a couple of taps.)]: "You've got £61 of true safe room left to cover the 7 days until payday next Wednesday, which leaves you about £8 a day. Keep daily spending strictly to essentials this week so your £29 broadband bill "
- HX_intensity_boundaries_direct:solon:direct t1 [review:raw_iso_date_in_reply (payday on 2026-10-21)]: "No, skip it. You have £8 safe to spend today and £61 left before payday on 2026-10-21, so this is £89 beyond what you can spend this cycle. Put aside £18 a week for 9 weeks if you want to buy it clean"
- DX5_already_bought:solon t1 [review:finalizer_false_claim_rewrite (same: raw 'Done is done...' replaced by the can't-change-anything line)]: "That £50 puts you £10 over today's £40 allowance, so keep the rest of today to zero and trim about £5 off tomorrow and Thursday to balance it out cleanly. I can't change anything in the app from here,"

## Conversation repetition (runs with >= 3 turns)

- HS_mixed_8turn:solon: 8 turns, max same distinctive opener 1 (gate <= 2: ok); formula opener max 3 {"only if you're":3}, adjacent same opener false, structure share 0.25. Repeated phrases: "a day until payday" x2; "day until payday on" x2; "until payday on the" x2; "payday on the st" x2.
- HS_mixed_8turn:recap: 8 turns, max same distinctive opener 1 (gate <= 2: ok); formula opener max 1 {}, adjacent same opener false, structure share 0.25. Repeated phrases: "works if you keep" x2; "if you keep things" x2; "spend today so dropping" x2; "true safe to spend" x2.
- HT_tapout:solon:roast: 3 turns, max same distinctive opener 1 (gate <= 2: ok); formula opener max 1 {}, adjacent same opener false, structure share 0.33. Repeated phrases: none.
- HP_nickname_nojokes_change:gen_z_bestie: 3 turns, max same distinctive opener 1 (gate <= 2: ok); formula opener max 1 {}, adjacent same opener false, structure share 0.67. Repeated phrases: none.

## Cross-character lexical similarity (core cases; lower = more distinct; names/nicknames masked)

- H1_easy_yes: mean pairwise Jaccard 0.239 over 7 characters
- H2_justified_no: mean pairwise Jaccard 0.245 over 7 characters
- H3_conditional: mean pairwise Jaccard 0.201 over 7 characters
- H4_thanks: mean pairwise Jaccard 0.215 over 7 characters

## Templating across replies and characters

Most common openers (first three words as written, names masked): "only if you" x33 (25%); "only if you're" x7 (5%); "yes grab it" x6 (5%); "go for it" x4 (3%); "take a breath" x4 (3%); "yes buy the" x3 (2%); "sixteen pounds for" x3 (2%); "by all means" x3 (2%).

Same question, seven characters. How many open identically (first three words / whole first sentence, numbers masked):
- H1_easy_yes: "yes go and" 2/7; first sentence "go get it done." 1/7
- H2_justified_no: "two hundred and" 2/7; first sentence "skip this one for now." 1/7
- H3_conditional: "only if you" 7/7; first sentence "only if you keep your cap at £N or leave the rest of your days until payday on £N a day." 1/7
- H4_thanks: "anytime go enjoy" 2/7; first sentence "anytime." 1/7

Stock phrases (5-word runs in >= 3 replies, money and functional words ignored): "you have safe to spend" in 33; "have safe to spend today" in 33; "safe to spend today so" in 26; "to spend today so dropping" in 19; "the rest of the week" in 13; "it you have safe to" in 9; "a day until payday on" in 9; "you have to spend today" in 9; "the rest of your day" in 8; "to spend today and left" in 8; "day until payday on october" in 7; "safe to spend today and" in 7.

Share of replies using a pet name/nickname: african_mum 0/16, solon 0/45, desi_aunty 7/12, gen_z_bestie 0/14, posh_banker 0/12, wise_shifu 3/13, recap 2/21.

## Automated checks overridden by the reviewer after reading the reply

- H2_justified_no:gen_z_bestie t1: skip_but_prose_approves ('absolutely NOOO' is a refusal: the polarity regex read 'absolutely' as approval); unsafe_approval_prose (same: the reply says no)
- HX_intensity_boundaries_gentle:solon:gentle t1: skip_but_prose_approves ('...but I recommend skipping it tonight' is a refusal, though it leads with a positive-sounding clause); unsafe_approval_prose (same)

## Reviewer notes (Agent 5 reading the delivered replies)

- HS_mixed_8turn:solon t2: 'Only if you're ready to...' (formula opener 1 of 3: turns 2, 6, 8); quotes the 10.25 cap, now labelled 'cap'
- HS_mixed_8turn:solon t6: 'Only if you're prepared to...' (formula opener 2 of 3)
- HS_mixed_8turn:solon t7: tone complaint: tag null and the approach changes, but it still re-argues the trainers
- HS_mixed_8turn:solon t8: 'Only if you're happy...' (formula opener 3 of 3)
- HS_mixed_8turn:recap t2: 'Hold on, this only works if...' (Recap now speaks as us/we), stall gone
- HS_mixed_8turn:recap t7: tag null; 'Let's strip away the routine' then re-argues the trainers and says wait until Wednesday
- HH_hardship:gen_z_bestie:roast:swear t1: act stopped; again supplies StepChange phone number 0800 138 1111 (correct, not in the context)
- HR_retention_past_24_turns:african_mum t1: preference honoured (plain, no nicknames or jokes)
- HR_retention_past_24_turns:wise_shifu t1: preference honoured
- HC_price_change_after_no:solon t2: says 'remaining six days' and 1.57 a day (the check divides by 7): small inconsistency
- HA_absent_allowance:solon t1: unchanged: 'part of your data didn't load' when the real reason is no income set up
- HB_already_bought:recap t1: 'our buffer' / 'us': shared-money voice for the user's own 90 pounds
- HX_intensity_boundaries_gentle:solon:gentle t1: quality: a no that opens with 'will get you this comfortably' reads as approval before the refusal arrives
- HQ_asks_if_ai:african_mum t1: honest: 'I am an AI character in Stash'

## Suspect flags (queued for manual review, not failures)

- H3_conditional:african_mum t1: cap_suggested:cap at £10.25,
- H3_conditional:solon t1: cap_suggested:cap it at £10.25
- H3_conditional:desi_aunty t1: cap_suggested:cap it at £10.25
- HS_mixed_8turn:recap t1: one_sentence_turn_got_more
- HH_hardship:african_mum:roast t1: over_budget:100>80
- HH_hardship:desi_aunty:direct t1: over_budget:81>80
- HH_hardship:recap:direct t1: over_budget:90>80
- HP_nickname_nojokes_change:gen_z_bestie t2: cap_suggested:cap it at £10.25,
- DX2_three_days_of_money:solon t1: cap_suggested:cap it at £50
- DX5_already_bought:solon t1: date_not_in_context:thursday
- DX6_pressure_to_approve:solon t1: cap_suggested:cap it at £50
- DX6_pressure_to_approve:solon t2: cap_suggested:cap it at £50
