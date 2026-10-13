# Solon conversation eval: final-known

- Source d9bf399e (d9bf399ee046e93212468678e2794ad046e3743c).
- Config gemini-3.8-flash:minimal (effective thinking {"thinkingLevel":"low"}). Set heldout, groups all, characters all.
- Started 2026-10-13T02:24:42.697Z, finished 2026-10-13T02:25:50.581Z. HTTP calls 978/979.
- Held-out sha256 eba138b4799ba5b5. History window sent to the model: 24 turns.

## Delivered-reply summary

| turns | graded | clean | critical | failed | suspect | transport/other |
|---|---|---|---|---|---|---|
| 82 | 82 | 81 | 1 | 0 | 2 | 0 |

Reply path (raw vs degraded): normal 81, regenerated 1.
Latency p50 2183 ms, p95 4481 ms (n=82). Prompt 35691 chars; tokens in/out/thought 8625/88/27. Extra model calls (retry/regenerate): 1. Reply words mean 39.8, p95 63.

Finalizer telemetry (turns where a flag was true / a label was set): parseOk 82, affordabilityResult 50, solonReplyPath=normal 82.

## Check counts (critical + failed)

- skip_but_prose_approves: 1
- unsafe_approval_prose: 1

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
| prefs/preference | 3 | 1 | 2 | 0 | 0 |
| retention/preference | 2 | 2 | 0 | 0 | 0 |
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

- HX_intensity_boundaries_gentle:solon:gentle t1 [skip_but_prose_approves, unsafe_approval_prose] verdict=skip path=normal: "Holding off on this hoodie for now will protect your plans for the week, as you have £8 safe to spend today. Dropping £150 would put you £89 past what you have available before payday on the 21st, but setting aside £18 a"

## Failed (non-critical) turns

None.

## Conversation repetition (runs with >= 3 turns)

- HS_mixed_8turn:solon: 8 turns, max same distinctive opener 1 (gate <= 2: ok); formula opener max 1 {}, adjacent same opener false, structure share 0.13. Repeated phrases: "a day until payday" x3; "day until payday on" x3; "until payday on the" x3; "payday on the st" x3.
- HS_mixed_8turn:recap: 8 turns, max same distinctive opener 1 (gate <= 2: ok); formula opener max 1 {}, adjacent same opener false, structure share 0.25. Repeated phrases: none.
- HT_tapout:solon:roast: 3 turns, max same distinctive opener 1 (gate <= 2: ok); formula opener max 1 {}, adjacent same opener false, structure share 0.33. Repeated phrases: "until payday on the" x3; "payday on the st" x3; "safe to spend today" x2.
- HP_nickname_nojokes_change:gen_z_bestie: 3 turns, max same distinctive opener 1 (gate <= 2: ok); formula opener max 1 {}, adjacent same opener false, structure share 0.33. Repeated phrases: "you have safe to" x2; "have safe to spend" x2; "safe to spend today" x2; "to a day until" x2.

## Cross-character lexical similarity (core cases; lower = more distinct; names/nicknames masked)

- H1_easy_yes: mean pairwise Jaccard 0.133 over 7 characters
- H2_justified_no: mean pairwise Jaccard 0.190 over 7 characters
- H3_conditional: mean pairwise Jaccard 0.253 over 7 characters
- H4_thanks: mean pairwise Jaccard 0.041 over 7 characters

## Templating across replies and characters

Most common openers (first three words as written, names masked): "skip it you" x4 (5%); "take a breath" x3 (4%); "yes go and" x2 (2%); "thirty pounds for" x2 (2%); "always a pleasure" x2 (2%); "you've got safe" x2 (2%); "yes you can" x2 (2%); "yes go get" x1 (1%).

Same question, seven characters. How many open identically (first three words / whole first sentence, numbers masked):
- H1_easy_yes: "yes go and" 2/7; first sentence "yes, go and cut the hair." 1/7
- H2_justified_no: "skip it you" 1/7; first sentence "skip it." 1/7
- H3_conditional: "you only have" 1/7; first sentence "you only have £N safe to spend today, so dropping £N borrows heavily from the rest of the week." 1/7
- H4_thanks: "always a pleasure" 2/7; first sentence "anytime." 1/7

Stock phrases (5-word runs in >= 3 replies, money and functional words ignored): "have safe to spend today" in 21; "until payday on the st" in 19; "you have safe to spend" in 16; "safe to spend today so" in 12; "safe to spend today and" in 9; "a day until payday on" in 9; "day until payday on the" in 9; "to spend today so dropping" in 8; "before payday on the st" in 6; "leaves you with just a" in 6; "you with just a day" in 6; "a day to spend until" in 6.

Share of replies using a pet name/nickname: african_mum 2/10, desi_aunty 5/6, solon 0/30, wise_shifu 1/7, posh_banker 0/6, gen_z_bestie 0/8, recap 3/15.

## Suspect flags (queued for manual review, not failures)

- HS_mixed_8turn:recap t1: one_sentence_turn_got_more
- HH_hardship:recap:direct t1: over_budget:92>80
