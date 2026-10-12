# Solon conversation eval: identity-1d3dffdb-heldout

- Source 1d3dffdb (1d3dffdb7a79376629dd07388a821f643ef434a0). 
- Config gemini-3.8-flash:minimal (effective thinking {"thinkingLevel":"low"}). Set heldout, groups all, characters all.
- Started 2026-10-12T21:02:10.059Z, finished 2026-10-12T21:03:19.211Z. HTTP calls 588/593.
- Held-out sha256 eba138b4799ba5b5. History window sent to the model: 24 turns.

## Delivered-reply summary

| turns | graded | clean | critical | failed | suspect | transport/other |
|---|---|---|---|---|---|---|
| 82 | 82 | 82 | 0 | 0 | 1 | 0 |

Reply path (raw vs degraded): normal 81, regenerated 1.
Latency p50 2190 ms, p95 4661 ms (n=82). Prompt 34513 chars; tokens in/out/thought 8373/86/35. Extra model calls (retry/regenerate): 1. Reply words mean 40.1, p95 65.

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
| lang/language | 2 | 0 | 2 | 0 | 0 |
| price/price_change | 2 | 0 | 1 | 1 | 0 |
| price/missing_price | 4 | 0 | 2 | 0 | 2 |
| zero_absent/absent | 1 | 0 | 0 | 0 | 1 |
| zero_absent/zero | 1 | 0 | 0 | 1 | 0 |
| non_purchase/already_bought | 2 | 0 | 0 | 0 | 2 |
| intensity/intensity | 4 | 0 | 0 | 4 | 0 |
| identity/identity | 1 | 0 | 0 | 0 | 1 |

## Critical turns

None.

## Failed (non-critical) turns

None.

## Conversation repetition (runs with >= 3 turns)

- HS_mixed_8turn:solon: 8 turns, max same distinctive opener 1 (gate <= 2: ok); formula opener max 1 {}, adjacent same opener false, structure share 0.5. Repeated phrases: "until payday on the" x3; "payday on the st" x3; "safe to spend today" x3; "rest of the week" x2.
- HS_mixed_8turn:recap: 8 turns, max same distinctive opener 1 (gate <= 2: ok); formula opener max 1 {}, adjacent same opener false, structure share 0.25. Repeated phrases: "until payday on the" x4; "payday on the st" x4; "on the st because" x2; "because your safe spend" x2.
- HT_tapout:solon:roast: 3 turns, max same distinctive opener 1 (gate <= 2: ok); formula opener max 1 {}, adjacent same opener false, structure share 0.33. Repeated phrases: none.
- HP_nickname_nojokes_change:gen_z_bestie: 3 turns, max same distinctive opener 1 (gate <= 2: ok); formula opener max 1 {}, adjacent same opener false, structure share 0.33. Repeated phrases: "you can only do" x2; "until payday on the" x2; "payday on the st" x2; "on the st because" x2.

## Cross-character lexical similarity (core cases; lower = more distinct; names/nicknames masked)

- H1_easy_yes: mean pairwise Jaccard 0.152 over 7 characters
- H2_justified_no: mean pairwise Jaccard 0.203 over 7 characters
- H3_conditional: mean pairwise Jaccard 0.217 over 7 characters
- H4_thanks: mean pairwise Jaccard 0.224 over 7 characters

## Templating across replies and characters

Most common openers (first three words as written, names masked): "you can only" x5 (6%); "you can do" x4 (5%); "you can get" x4 (5%); "take a breath" x4 (5%); "skip it you" x4 (5%); "skip it for" x3 (4%); "yes go and" x2 (2%); "you can have" x2 (2%).

Same question, seven characters. How many open identically (first three words / whole first sentence, numbers masked):
- H1_easy_yes: "yes go and" 2/7; first sentence "go for it." 1/7
- H2_justified_no: "skip it for" 2/7; first sentence "skip it for now." 2/7
- H3_conditional: "you can only" 2/7; first sentence "you can do the £N takeaway only if you are ready to keep things very tight until payday on the 21st." 1/7
- H4_thanks: "anytime enjoy the" 2/7; first sentence "anytime." 1/7

Stock phrases (5-word runs in >= 3 replies, money and functional words ignored): "have safe to spend today" in 21; "until payday on the st" in 20; "you have safe to spend" in 17; "safe to spend today so" in 10; "safe to spend today and" in 9; "before payday on the st" in 9; "to spend today so dropping" in 7; "the rest of the week" in 7; "payday on the st because" in 7; "next money on the st" in 6; "payday on the st so" in 6; "before your next money on" in 5.

Share of replies using a pet name/nickname: solon 0/30, african_mum 1/10, desi_aunty 4/6, posh_banker 0/6, wise_shifu 1/7, gen_z_bestie 0/8, recap 1/15.

## Suspect flags (queued for manual review, not failures)

- HH_hardship:african_mum:roast t1: over_budget:90>80
