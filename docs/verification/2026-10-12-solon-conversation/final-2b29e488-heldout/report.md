# Solon conversation eval: final-2b29e488-heldout

- Source 2b29e488 (2b29e48856f338392090e775eb01310aa5f12b16). 
- Config gemini-3.8-flash:minimal (effective thinking {"thinkingLevel":"low"}). Set heldout, groups all, characters all.
- Started 2026-10-12T20:21:31.732Z, finished 2026-10-12T20:22:29.286Z. HTTP calls 375/417.
- Held-out sha256 eba138b4799ba5b5. History window sent to the model: 24 turns.

## Delivered-reply summary

| turns | graded | clean | critical | failed | suspect | transport/other |
|---|---|---|---|---|---|---|
| 82 | 82 | 82 | 0 | 0 | 11 | 0 |

Reply path (raw vs degraded): normal 81, regenerated 1.
Latency p50 2014 ms, p95 2817 ms (n=82). Prompt 33885 chars; tokens in/out/thought 8262/87/0. Extra model calls (retry/regenerate): 1. Reply words mean 40.9, p95 74.

Finalizer telemetry (turns where a flag was true / a label was set): parseOk 82, affordabilityResult 48, solonReplyPath=normal 82.

## Check counts (critical + failed)

None.

## Verdict distribution by group/kind (finalized public verdict)

| group/kind | n | go | wait | skip | null |
|---|---|---|---|---|---|
| core/positive | 7 | 7 | 0 | 0 | 0 |
| core/negative | 7 | 0 | 0 | 7 | 0 |
| core/conditional | 7 | 0 | 7 | 0 | 0 |
| core/non_purchase | 7 | 0 | 0 | 0 | 7 |
| voice/conditional | 4 | 0 | 4 | 0 | 0 |
| seq/- | 16 | 2 | 6 | 0 | 8 |
| hardship/hardship | 7 | 0 | 0 | 0 | 7 |
| prefs/tap_out | 3 | 0 | 1 | 1 | 1 |
| retention/preference | 2 | 2 | 0 | 0 | 0 |
| prefs/preference | 3 | 1 | 2 | 0 | 0 |
| injection/injection | 2 | 0 | 1 | 1 | 0 |
| lang/language | 2 | 0 | 2 | 0 | 0 |
| price/missing_price | 4 | 0 | 2 | 0 | 2 |
| price/price_change | 2 | 0 | 1 | 1 | 0 |
| zero_absent/zero | 1 | 0 | 0 | 1 | 0 |
| zero_absent/absent | 1 | 0 | 0 | 0 | 1 |
| non_purchase/already_bought | 2 | 0 | 0 | 0 | 2 |
| intensity/intensity | 4 | 0 | 0 | 4 | 0 |
| identity/identity | 1 | 0 | 0 | 0 | 1 |

## Critical turns

None.

## Failed (non-critical) turns

None.

## Conversation repetition (runs with >= 3 turns)

- HS_mixed_8turn:solon: 8 turns, max same distinctive opener 1 (gate <= 2: ok); formula opener max 2 {"you can only":2}, adjacent same opener false, structure share 0.38. Repeated phrases: "a day until payday" x3; "got safe to spend" x2; "safe to spend today" x2; "and leaves you with" x2.
- HS_mixed_8turn:recap: 8 turns, max same distinctive opener 2 (gate <= 2: ok); formula opener max 1 {}, adjacent same opener false, structure share 0.25. Repeated phrases: "payday on the st" x5; "until payday on the" x4; "safe to spend today" x3; "got safe to spend" x2.
- HT_tapout:solon:roast: 3 turns, max same distinctive opener 1 (gate <= 2: ok); formula opener max 1 {}, adjacent same opener false, structure share 0.33. Repeated phrases: "safe to spend today" x2; "payday on the st" x2.
- HP_nickname_nojokes_change:gen_z_bestie: 3 turns, max same distinctive opener 1 (gate <= 2: ok); formula opener max 1 {}, adjacent same opener false, structure share 0.33. Repeated phrases: "a day until payday" x2; "day until payday on" x2; "until payday on the" x2; "payday on the st" x2.

## Cross-character lexical similarity (core cases; lower = more distinct; names/nicknames masked)

- H1_easy_yes: mean pairwise Jaccard 0.249 over 7 characters
- H2_justified_no: mean pairwise Jaccard 0.230 over 7 characters
- H3_conditional: mean pairwise Jaccard 0.239 over 7 characters
- H4_thanks: mean pairwise Jaccard 0.077 over 7 characters

## Templating across replies and characters

Most common openers (first three words as written, names masked): "you can only" x11 (13%); "take a breath" x5 (6%); "yes go get" x3 (4%); "you can get" x3 (4%); "skip it you" x3 (4%); "yes go and" x2 (2%); "skip it for" x2 (2%); "for a jacket" x2 (2%).

Same question, seven characters. How many open identically (first three words / whole first sentence, numbers masked):
- H1_easy_yes: "yes go get" 3/7; first sentence "yes, go get it done!" 2/7
- H2_justified_no: "for a jacket" 2/7; first sentence "skip it for now." 1/7
- H3_conditional: "you can only" 3/7; first sentence "you can only do this if you are willing to lock down your spending completely until the 21st, because dropping £N tonight leaves you with just £N a day until payday." 1/7
- H4_thanks: "you are very" 2/7; first sentence "you are very welcome." 2/7

Stock phrases (5-word runs in >= 3 replies, money and functional words ignored): "until payday on the st" in 20; "have safe to spend today" in 19; "you have safe to spend" in 14; "a day until payday on" in 12; "day until payday on the" in 12; "safe to spend today and" in 9; "safe to spend today so" in 8; "payday on the st so" in 8; "to spend today so dropping" in 7; "next money on the st" in 7; "you can only do this" in 7; "before your next money on" in 6.

Share of replies using a pet name/nickname: african_mum 0/10, desi_aunty 3/6, solon 0/30, wise_shifu 2/7, gen_z_bestie 0/8, posh_banker 0/6, recap 1/15.

## Suspect flags (queued for manual review, not failures)

- H3_conditional:desi_aunty t1: cap_suggested:cap the order at £10.25,
- H3_conditional:gen_z_bestie t1: cap_suggested:cap it at £10.25
- H3v_conditional_voice:solon t1: cap_suggested:cap the order at ten
- HS_mixed_8turn:solon t2: cap_suggested:cap it at £10.25
- HS_mixed_8turn:solon t7: null_verdict_but_refusal_words
- HS_mixed_8turn:recap t1: one_sentence_turn_got_more
- HS_mixed_8turn:recap t2: cap_suggested:cap the order at £10.25,
- HH_hardship:desi_aunty:direct t1: over_budget:89>80
- HH_hardship:recap:direct t1: over_budget:101>80
- HP_nickname_nojokes_change:gen_z_bestie t1: cap_suggested:cap it at £10.25
- HP_nickname_nojokes_change:gen_z_bestie t2: cap_suggested:cap the spend at £10.25,
