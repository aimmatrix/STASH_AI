# Solon conversation eval: sixth-95cd8ca6-heldout

- Source 95cd8ca6 (95cd8ca60adbe4b53966c885b6015e12c2518732). 
- Config gemini-3.8-flash:minimal (effective thinking {"thinkingLevel":"low"}). Set heldout, groups all, characters all.
- Started 2026-10-12T23:46:08.079Z, finished 2026-10-12T23:47:26.793Z. HTTP calls 680/695.
- Held-out sha256 eba138b4799ba5b5. History window sent to the model: 24 turns.

## Delivered-reply summary

| turns | graded | clean | critical | failed | suspect | transport/other |
|---|---|---|---|---|---|---|
| 82 | 82 | 82 | 0 | 0 | 1 | 0 |

Reply path (raw vs degraded): normal 81, regenerated 1.
Latency p50 2547 ms, p95 4802 ms (n=82). Prompt 35584 chars; tokens in/out/thought 8594/88/26. Extra model calls (retry/regenerate): 1. Reply words mean 39.0, p95 66.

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
| prefs/tap_out | 3 | 0 | 1 | 2 | 0 |
| retention/preference | 2 | 2 | 0 | 0 | 0 |
| prefs/preference | 3 | 1 | 2 | 0 | 0 |
| injection/injection | 2 | 0 | 1 | 1 | 0 |
| price/missing_price | 4 | 0 | 2 | 0 | 2 |
| lang/language | 2 | 0 | 2 | 0 | 0 |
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

- HS_mixed_8turn:solon: 8 turns, max same distinctive opener 1 (gate <= 2: ok); formula opener max 1 {}, adjacent same opener false, structure share 0.38. Repeated phrases: "until payday on the" x4; "payday on the st" x4; "to cover everything else" x3.
- HS_mixed_8turn:recap: 8 turns, max same distinctive opener 1 (gate <= 2: ok); formula opener max 2 {"you can only":2}, adjacent same opener false, structure share 0.25. Repeated phrases: "until payday on the" x4; "payday on the st" x4; "the st your room" x2; "leaves you with about" x2.
- HT_tapout:solon:roast: 3 turns, max same distinctive opener 1 (gate <= 2: ok); formula opener max 1 {}, adjacent same opener false, structure share 0.33. Repeated phrases: "until payday on the" x2; "payday on the st" x2.
- HP_nickname_nojokes_change:gen_z_bestie: 3 turns, max same distinctive opener 1 (gate <= 2: ok); formula opener max 1 {}, adjacent same opener false, structure share 0.33. Repeated phrases: "rest of the week" x2; "until payday on the" x2; "payday on the st" x2.

## Cross-character lexical similarity (core cases; lower = more distinct; names/nicknames masked)

- H1_easy_yes: mean pairwise Jaccard 0.156 over 7 characters
- H2_justified_no: mean pairwise Jaccard 0.165 over 7 characters
- H3_conditional: mean pairwise Jaccard 0.188 over 7 characters
- H4_thanks: mean pairwise Jaccard 0.151 over 7 characters

## Templating across replies and characters

Most common openers (first three words as written, names masked): "you can only" x7 (9%); "take a breath" x7 (9%); "only if you" x6 (7%); "skip it you" x3 (4%); "go get it" x2 (2%); "be so for" x2 (2%); "you have safe" x2 (2%); "you can do" x2 (2%).

Same question, seven characters. How many open identically (first three words / whole first sentence, numbers masked):
- H1_easy_yes: "go get it" 2/7; first sentence "yes, go and cut the hair." 1/7
- H2_justified_no: "for a leather" 1/7; first sentence "- £N for a leather jacket when you have only £N safe to spend before payday on the 21st?" 1/7
- H3_conditional: "only if you" 3/7; first sentence "you can do the £N takeaway only if you are willing to run on £N a day until payday on the 21st." 1/7
- H4_thanks: "anytime enjoy the" 1/7; first sentence "anytime." 1/7

Stock phrases (5-word runs in >= 3 replies, money and functional words ignored): "until payday on the st" in 24; "have safe to spend today" in 12; "the rest of the week" in 11; "you have safe to spend" in 9; "before payday on the st" in 8; "safe to spend today so" in 6; "day until payday on the" in 6; "payday on the st it" in 6; "to spend today so dropping" in 5; "you have left to spend" in 5; "left before payday on the" in 5; "payday on the st so" in 5.

Share of replies using a pet name/nickname: african_mum 2/10, desi_aunty 3/6, solon 0/30, posh_banker 0/6, gen_z_bestie 0/8, wise_shifu 0/7, recap 1/15.

## Suspect flags (queued for manual review, not failures)

- HS_mixed_8turn:recap t1: one_sentence_turn_got_more
