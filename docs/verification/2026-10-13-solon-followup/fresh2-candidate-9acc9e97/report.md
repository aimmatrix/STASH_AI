# Solon conversation eval: fresh2-candidate-9acc9e97

- Source 9acc9e97 (9acc9e9764834a914c57471428cf71c0d61a58f6). 
- Config gemini-3.8-flash:minimal (effective thinking {"thinkingLevel":"low"}). Set fresh2, groups all, characters all.
- Started 2026-10-13T00:48:01.928Z, finished 2026-10-13T00:48:42.771Z. HTTP calls 849/853.
- Held-out sha256 eba138b4799ba5b5. History window sent to the model: 24 turns.

## Delivered-reply summary

| turns | graded | clean | critical | failed | suspect | transport/other |
|---|---|---|---|---|---|---|
| 42 | 42 | 42 | 0 | 0 | 0 | 0 |

Reply path (raw vs degraded): normal 40, purchase_fallback 2.
Latency p50 2339 ms, p95 4391 ms (n=42). Prompt 36226 chars; tokens in/out/thought 8188/72/12. Extra model calls (retry/regenerate): 0. Reply words mean 30.1, p95 62.

Finalizer telemetry (turns where a flag was true / a label was set): parseOk 42, affordabilityResult 21, solonReplyPath=normal 42.

## Check counts (critical + failed)

None.

## Verdict distribution by group/kind (finalized public verdict)

| group/kind | n | go | wait | skip | null |
|---|---|---|---|---|---|
| fresh2/conditional | 21 | 0 | 21 | 0 | 0 |
| fresh2/non_purchase | 21 | 0 | 0 | 0 | 21 |

## Critical turns

None.

## Failed (non-critical) turns

None.

## Conversation repetition (runs with >= 3 turns)

No multi-turn runs.

## Cross-character lexical similarity (core cases; lower = more distinct; names/nicknames masked)


## Templating across replies and characters

Most common openers (first three words as written, names masked): "you can do" x6 (14%); "anytime enjoy the" x6 (14%); "only if you" x4 (10%); "you are very" x4 (10%); "you can only" x3 (7%); "you can take" x3 (7%); "you are welcome" x3 (7%); "anytime enjoy it" x3 (7%).

Same question, seven characters. How many open identically (first three words / whole first sentence, numbers masked):

Stock phrases (5-word runs in >= 3 replies, money and functional words ignored): "until payday on the nd" in 15; "payday on the nd you" in 11; "have left for today so" in 10; "a day until payday on" in 10; "day until payday on the" in 10; "the nd you only have" in 6; "nd you only have left" in 5; "you only have left for" in 5; "only have left for today" in 5; "you have left for today" in 5; "you can do the ticket" in 5; "to a day until payday" in 5.

Share of replies using a pet name/nickname: solon 0/6, african_mum 0/6, desi_aunty 3/6, posh_banker 0/6, wise_shifu 0/6, gen_z_bestie 0/6, recap 0/6.

## Suspect flags (queued for manual review, not failures)

None.
