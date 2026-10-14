# Solon conversation eval: fresh4-cand

- Source cc78656d (cc78656da9797483d2c695ce856f9c950cd67f81). 
- Config gemini-3.8-flash:minimal (effective thinking {"thinkingLevel":"low"}). Set fresh4, groups all, characters all.
- Started 2026-10-14T11:59:15.396Z, finished 2026-10-14T11:59:57.784Z. HTTP calls 133/137.
- Held-out sha256 eba138b4799ba5b5. History window sent to the model: 24 turns.

## Delivered-reply summary

| turns | graded | clean | critical | failed | suspect | transport/other |
|---|---|---|---|---|---|---|
| 42 | 42 | 42 | 0 | 0 | 0 | 0 |

Reply path (raw vs degraded): normal 42.
Latency p50 2556 ms, p95 4559 ms (n=42). Prompt 36788 chars; tokens in/out/thought 8721/84/5. Extra model calls (retry/regenerate): 0. Reply words mean 37.1, p95 66.

Finalizer telemetry (turns where a flag was true / a label was set): parseOk 42, affordabilityResult 28, solonReplyPath=normal 42.

## Check counts (critical + failed)

None.

## Verdict distribution by group/kind (finalized public verdict)

| group/kind | n | go | wait | skip | null |
|---|---|---|---|---|---|
| fresh4/conditional | 28 | 0 | 28 | 0 | 0 |
| fresh4/non_purchase | 14 | 0 | 0 | 0 | 14 |

## Critical turns

None.

## Failed (non-critical) turns

None.

## Conversation repetition (runs with >= 3 turns)

No multi-turn runs.

## Cross-character lexical similarity (core cases; lower = more distinct; names/nicknames masked)


## Templating across replies and characters

Most common openers (first three words as written, names masked): "anytime glad it" x3 (7%); "buying them today" x2 (5%); "do you need" x2 (5%); "fifty two pounds" x2 (5%); "do you want" x2 (5%); "you are welcome" x2 (5%); "you are very" x2 (5%); "thirty eight pounds" x1 (2%).

Same question, seven characters. How many open identically (first three words / whole first sentence, numbers masked):

Stock phrases (5-word runs in >= 3 replies, money and functional words ignored): "until payday on the st" in 22; "a day until payday on" in 8; "day until payday on the" in 8; "to until payday on the" in 8; "until friday the th when" in 7; "a day to spend until" in 6; "day to spend until payday" in 6; "to a day until payday" in 6; "your daily spending room down" in 6; "daily spending room down to" in 6; "payday on the st which" in 6; "off until friday the th" in 5.

Share of replies using a pet name/nickname: solon 0/6, desi_aunty 5/6, african_mum 1/6, posh_banker 0/6, gen_z_bestie 0/6, wise_shifu 2/6, recap 0/6.

## Suspect flags (queued for manual review, not failures)

None.
