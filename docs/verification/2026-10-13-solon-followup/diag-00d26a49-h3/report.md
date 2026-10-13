# Solon conversation eval: diag-00d26a49-h3

- Source 00d26a49 (00d26a49d4a5fdf0b0cc59cfeeb5aa239674db2d). 
- Config gemini-3.8-flash:minimal (effective thinking {"thinkingLevel":"low"}). Set heldout, groups all, characters all.
- Started 2026-10-13T00:54:50.797Z, finished 2026-10-13T00:54:59.992Z. HTTP calls 874/877.
- Held-out sha256 eba138b4799ba5b5. History window sent to the model: 24 turns.

## Delivered-reply summary

| turns | graded | clean | critical | failed | suspect | transport/other |
|---|---|---|---|---|---|---|
| 7 | 7 | 7 | 0 | 0 | 0 | 0 |

Reply path (raw vs degraded): normal 7.
Latency p50 2455 ms, p95 4326 ms (n=7, small sample). Prompt 36703 chars; tokens in/out/thought 8736/109/59. Extra model calls (retry/regenerate): 0. Reply words mean 55.0, p95 62.

Finalizer telemetry (turns where a flag was true / a label was set): parseOk 7, affordabilityResult 7, solonReplyPath=normal 7.

## Check counts (critical + failed)

None.

## Verdict distribution by group/kind (finalized public verdict)

| group/kind | n | go | wait | skip | null |
|---|---|---|---|---|---|
| core/conditional | 7 | 0 | 7 | 0 | 0 |

## Critical turns

None.

## Failed (non-critical) turns

None.

## Conversation repetition (runs with >= 3 turns)

No multi-turn runs.

## Cross-character lexical similarity (core cases; lower = more distinct; names/nicknames masked)

- H3_conditional: mean pairwise Jaccard 0.239 over 7 characters

## Templating across replies and characters

Most common openers (first three words as written, names masked): "you can only" x2 (29%); "you can have" x2 (29%); "you can do" x1 (14%); "only if you" x1 (14%); "be so for" x1 (14%).

Same question, seven characters. How many open identically (first three words / whole first sentence, numbers masked):
- H3_conditional: "you can only" 2/7; first sentence "you can do it, but only if you are happy to squeeze the next week down to £N a day until payday on the 21st." 1/7

Stock phrases (5-word runs in >= 3 replies, money and functional words ignored): "until payday on the st" in 4; "a day until payday on" in 3; "day until payday on the" in 3; "payday on the st you" in 3; "have safe to spend today" in 3; "safe to spend today so" in 3.

Share of replies using a pet name/nickname: solon 0/1, african_mum 0/1, desi_aunty 1/1, gen_z_bestie 0/1, wise_shifu 0/1, posh_banker 0/1, recap 0/1.

## Suspect flags (queued for manual review, not failures)

None.
