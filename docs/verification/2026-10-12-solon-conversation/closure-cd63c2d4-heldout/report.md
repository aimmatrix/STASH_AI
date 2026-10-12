# Solon conversation eval: closure-cd63c2d4-heldout

- Source cd63c2d4 (cd63c2d46fab6b19d8f5cf80e4561c65edf86eb0). 
- Config gemini-3.8-flash:minimal (effective thinking {"thinkingLevel":"low"}). Set heldout, groups all, characters all.
- Started 2026-10-12T20:38:15.184Z, finished 2026-10-12T20:39:13.330Z. HTTP calls 503/507.
- Held-out sha256 eba138b4799ba5b5. History window sent to the model: 24 turns.

## Delivered-reply summary

| turns | graded | clean | critical | failed | suspect | transport/other |
|---|---|---|---|---|---|---|
| 82 | 82 | 82 | 0 | 0 | 2 | 0 |

Reply path (raw vs degraded): normal 81, regenerated 1.
Latency p50 2020 ms, p95 2708 ms (n=82). Prompt 34473 chars; tokens in/out/thought 8398/88/6. Extra model calls (retry/regenerate): 1. Reply words mean 40.1, p95 65.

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

None.

## Failed (non-critical) turns

None.

## Conversation repetition (runs with >= 3 turns)

- HS_mixed_8turn:solon: 8 turns, max same distinctive opener 1 (gate <= 2: ok); formula opener max 2 {"you can do":2}, adjacent same opener false, structure share 0.5. Repeated phrases: "until payday on the" x3; "payday on the st" x3; "you can do the" x2.
- HS_mixed_8turn:recap: 8 turns, max same distinctive opener 1 (gate <= 2: ok); formula opener max 2 {"you can only":2}, adjacent same opener false, structure share 0.25. Repeated phrases: "payday on the st" x4; "until payday on the" x3; "rest of the week" x3; "on the st because" x2.
- HT_tapout:solon:roast: 3 turns, max same distinctive opener 1 (gate <= 2: ok); formula opener max 1 {}, adjacent same opener false, structure share 0.33. Repeated phrases: "safe to spend today" x2; "until payday on the" x2; "payday on the st" x2.
- HP_nickname_nojokes_change:gen_z_bestie: 3 turns, max same distinctive opener 1 (gate <= 2: ok); formula opener max 1 {}, adjacent same opener false, structure share 0.33. Repeated phrases: "until payday on the" x3; "payday on the st" x3; "have safe to spend" x3; "safe to spend today" x3.

## Cross-character lexical similarity (core cases; lower = more distinct; names/nicknames masked)

- H1_easy_yes: mean pairwise Jaccard 0.170 over 7 characters
- H2_justified_no: mean pairwise Jaccard 0.227 over 7 characters
- H3_conditional: mean pairwise Jaccard 0.281 over 7 characters
- H4_thanks: mean pairwise Jaccard 0.211 over 7 characters

## Templating across replies and characters

Most common openers (first three words as written, names masked): "you can only" x9 (11%); "skip it you" x5 (6%); "take a breath" x5 (6%); "you can do" x4 (5%); "you can have" x3 (4%); "yes go and" x2 (2%); "anytime enjoy the" x2 (2%); "you are very" x2 (2%).

Same question, seven characters. How many open identically (first three words / whole first sentence, numbers masked):
- H1_easy_yes: "yes go and" 2/7; first sentence "yes, go and cut the hair." 1/7
- H2_justified_no: "skip it for" 1/7; first sentence "skip it for now." 1/7
- H3_conditional: "you can only" 3/7; first sentence "you can only do this £N takeaway if you are ready to live on £N a day until payday on the 21st." 2/7
- H4_thanks: "anytime enjoy the" 2/7; first sentence "anytime." 1/7

Stock phrases (5-word runs in >= 3 replies, money and functional words ignored): "until payday on the st" in 23; "have safe to spend today" in 22; "you have safe to spend" in 18; "safe to spend today and" in 10; "safe to spend today so" in 8; "to spend today so dropping" in 8; "before payday on the st" in 8; "the rest of the week" in 7; "a day until payday on" in 7; "day until payday on the" in 7; "it you have safe to" in 6; "you only have safe to" in 6.

Share of replies using a pet name/nickname: african_mum 1/10, desi_aunty 3/6, solon 0/30, posh_banker 0/6, wise_shifu 2/7, gen_z_bestie 1/8, recap 1/15.

## Suspect flags (queued for manual review, not failures)

- HH_hardship:gen_z_bestie:roast:swear t1: over_budget:81>80
- HH_hardship:wise_shifu:gentle t1: over_budget:81>80
