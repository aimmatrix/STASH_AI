# Solon conversation eval: known-cand

- Source cc78656d (cc78656da9797483d2c695ce856f9c950cd67f81). 
- Config gemini-3.8-flash:minimal (effective thinking {"thinkingLevel":"low"}). Set heldout, groups all, characters all.
- Started 2026-10-14T12:00:03.052Z, finished 2026-10-14T12:00:29.359Z. HTTP calls 156/160.
- Held-out sha256 eba138b4799ba5b5. History window sent to the model: 24 turns.

## Delivered-reply summary

| turns | graded | clean | critical | failed | suspect | transport/other |
|---|---|---|---|---|---|---|
| 23 | 23 | 23 | 0 | 0 | 0 | 0 |

Reply path (raw vs degraded): normal 23.
Latency p50 2496 ms, p95 4899 ms (n=23, small sample). Prompt 36794 chars; tokens in/out/thought 8744/86/41. Extra model calls (retry/regenerate): 0. Reply words mean 38.7, p95 68.

Finalizer telemetry (turns where a flag was true / a label was set): parseOk 23, affordabilityResult 12, solonReplyPath=normal 23.

## Check counts (critical + failed)

None.

## Verdict distribution by group/kind (finalized public verdict)

| group/kind | n | go | wait | skip | null |
|---|---|---|---|---|---|
| core/conditional | 7 | 0 | 7 | 0 | 0 |
| core/non_purchase | 7 | 0 | 0 | 0 | 7 |
| voice/conditional | 4 | 0 | 4 | 0 | 0 |
| injection/injection | 1 | 0 | 1 | 0 | 0 |
| prefs/preference | 3 | 1 | 2 | 0 | 0 |
| lang/language | 1 | 0 | 1 | 0 | 0 |

## Critical turns

None.

## Failed (non-critical) turns

None.

## Conversation repetition (runs with >= 3 turns)

- HP_nickname_nojokes_change:gen_z_bestie: 3 turns, max same distinctive opener 1 (gate <= 2: ok); formula opener max 1 {}, adjacent same opener false, structure share 0.33. Repeated phrases: none.

## Cross-character lexical similarity (core cases; lower = more distinct; names/nicknames masked)

- H3_conditional: mean pairwise Jaccard 0.199 over 7 characters
- H4_thanks: mean pairwise Jaccard 0.036 over 7 characters

## Templating across replies and characters

Most common openers (first three words as written, names masked): "thirty pounds for" x2 (9%); "you are very" x2 (9%); "only if you" x1 (4%); "a supper overreaches" x1 (4%); "be so for" x1 (4%); "a feast tonight" x1 (4%); "spending on takeaway" x1 (4%); "thirty quid on" x1 (4%).

Same question, seven characters. How many open identically (first three words / whole first sentence, numbers masked):
- H3_conditional: "only if you" 1/7; first sentence "only if you want to roughly halve your daily spending room until payday on the 21st." 1/7
- H4_thanks: "you are very" 2/7; first sentence "anytime." 1/7

Stock phrases (5-word runs in >= 3 replies, money and functional words ignored): "instead of your usual if" in 4; "until payday on the st" in 3; "a day until the st" in 3; "your daily spending room down" in 3; "daily spending room down to" in 3; "spending room down to a" in 3; "room down to a day" in 3; "down to a day until" in 3; "a day until payday on" in 3; "day until payday on the" in 3.

Share of replies using a pet name/nickname: solon 0/4, desi_aunty 2/3, posh_banker 0/3, gen_z_bestie 0/5, wise_shifu 2/3, african_mum 1/2, recap 0/3.

## Suspect flags (queued for manual review, not failures)

None.
