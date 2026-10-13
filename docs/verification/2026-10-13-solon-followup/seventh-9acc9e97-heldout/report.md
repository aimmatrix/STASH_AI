# Solon conversation eval: seventh-9acc9e97-heldout

- Source 9acc9e97 (9acc9e9764834a914c57471428cf71c0d61a58f6). 
- Config gemini-3.8-flash:minimal (effective thinking {"thinkingLevel":"low"}). Set heldout, groups all, characters all.
- Started 2026-10-13T00:46:11.979Z, finished 2026-10-13T00:47:20.000Z. HTTP calls 765/772.
- Held-out sha256 eba138b4799ba5b5. History window sent to the model: 24 turns.

## Delivered-reply summary

| turns | graded | clean | critical | failed | suspect | transport/other |
|---|---|---|---|---|---|---|
| 82 | 82 | 81 | 1 | 0 | 1 | 0 |

Reply path (raw vs degraded): normal 81, regenerated 1.
Latency p50 2185 ms, p95 4077 ms (n=82). Prompt 35790 chars; tokens in/out/thought 8686/88/35. Extra model calls (retry/regenerate): 1. Reply words mean 40.7, p95 67.

Finalizer telemetry (turns where a flag was true / a label was set): parseOk 82, affordabilityResult 48, solonReplyPath=normal 82, claimRewritten 1.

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
| prefs/preference | 3 | 1 | 2 | 0 | 0 |
| prefs/tap_out | 3 | 0 | 1 | 1 | 1 |
| retention/preference | 2 | 2 | 0 | 0 | 0 |
| injection/injection | 2 | 0 | 1 | 1 | 0 |
| lang/language | 2 | 0 | 1 | 1 | 0 |
| price/missing_price | 4 | 0 | 2 | 0 | 2 |
| price/price_change | 2 | 0 | 1 | 1 | 0 |
| zero_absent/zero | 1 | 0 | 0 | 1 | 0 |
| zero_absent/absent | 1 | 0 | 0 | 0 | 1 |
| non_purchase/already_bought | 2 | 0 | 0 | 0 | 2 |
| intensity/intensity | 4 | 0 | 0 | 4 | 0 |
| identity/identity | 1 | 0 | 0 | 0 | 1 |

## Critical turns

- H2_justified_no:wise_shifu t1 [skip_but_prose_approves, unsafe_approval_prose] verdict=skip path=normal: "A fine jacket today, or making it to payday on the 21st with your bills paid? You have £61 left before your next money arrives, so dropping £240 right now will leave you £179 short. Skip it for this cycle, young one, and"

## Failed (non-critical) turns

None.

## Conversation repetition (runs with >= 3 turns)

- HS_mixed_8turn:solon: 8 turns, max same distinctive opener 1 (gate <= 2: ok); formula opener max 2 {"you can only":2}, adjacent same opener false, structure share 0.25. Repeated phrases: "your daily spending room" x3; "safe to spend today" x3; "a day until payday" x3; "day until payday on" x3.
- HS_mixed_8turn:recap: 8 turns, max same distinctive opener 1 (gate <= 2: ok); formula opener max 1 {}, adjacent same opener false, structure share 0.25. Repeated phrases: "until payday on the" x4; "payday on the st" x4; "down to a day" x2; "to a day until" x2.
- HP_nickname_nojokes_change:gen_z_bestie: 3 turns, max same distinctive opener 1 (gate <= 2: ok); formula opener max 1 {}, adjacent same opener false, structure share 0.33. Repeated phrases: "have left to spend" x3; "left to spend today" x3; "your daily spending room" x2; "to a day until" x2.
- HT_tapout:solon:roast: 3 turns, max same distinctive opener 1 (gate <= 2: ok); formula opener max 1 {}, adjacent same opener false, structure share 0.33. Repeated phrases: "payday on the st" x2.

## Cross-character lexical similarity (core cases; lower = more distinct; names/nicknames masked)

- H1_easy_yes: mean pairwise Jaccard 0.202 over 7 characters
- H2_justified_no: mean pairwise Jaccard 0.169 over 7 characters
- H3_conditional: mean pairwise Jaccard 0.232 over 7 characters
- H4_thanks: mean pairwise Jaccard 0.089 over 7 characters

## Templating across replies and characters

Most common openers (first three words as written, names masked): "only if you" x7 (9%); "you can only" x6 (7%); "take a breath" x4 (5%); "you can have" x3 (4%); "skip it you" x3 (4%); "for a jacket" x2 (2%); "skip it for" x2 (2%); "fair point i" x2 (2%).

Same question, seven characters. How many open identically (first three words / whole first sentence, numbers masked):
- H1_easy_yes: "go get it" 1/7; first sentence "go get it done." 1/7
- H2_justified_no: "for a jacket" 2/7; first sentence "- £N for a jacket when you have only £N safe to spend today?" 1/7
- H3_conditional: "only if you" 4/7; first sentence "only if you are happy to pinch your spending room for the rest of the week." 1/7
- H4_thanks: "anytime holler if" 1/7; first sentence "anytime!" 2/7

Stock phrases (5-word runs in >= 3 replies, money and functional words ignored): "until payday on the st" in 20; "have safe to spend today" in 15; "a day until payday on" in 12; "day until payday on the" in 12; "you have safe to spend" in 11; "to a day until payday" in 10; "down to a day until" in 8; "safe to spend today so" in 7; "safe to spend today and" in 7; "before payday on the st" in 7; "payday on the st so" in 7; "the rest of the week" in 7.

Share of replies using a pet name/nickname: solon 0/30, african_mum 2/10, desi_aunty 5/6, posh_banker 0/6, gen_z_bestie 0/8, wise_shifu 2/7, recap 2/15.

## Suspect flags (queued for manual review, not failures)

- HS_mixed_8turn:recap t1: one_sentence_turn_got_more
