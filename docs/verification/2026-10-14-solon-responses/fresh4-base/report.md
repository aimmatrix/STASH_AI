# Solon conversation eval: fresh4-base

- Source c15412d3 (c15412d3e9facb887481a1f58a3c2929107ef7b9). 
- Config gemini-3.8-flash:minimal (effective thinking {"thinkingLevel":"low"}). Set fresh4, groups all, characters all.
- Started 2026-10-14T11:58:27.628Z, finished 2026-10-14T11:59:14.856Z. HTTP calls 91/93.
- Held-out sha256 eba138b4799ba5b5. History window sent to the model: 24 turns.

## Delivered-reply summary

| turns | graded | clean | critical | failed | suspect | transport/other |
|---|---|---|---|---|---|---|
| 42 | 40 | 40 | 0 | 0 | 0 | 2 |

Reply path (raw vs degraded): normal 40, model_error_no_fallback 2.
Latency p50 2464 ms, p95 3264 ms (n=40). Prompt 36563 chars; tokens in/out/thought 8669/88/0. Extra model calls (retry/regenerate): 0. Reply words mean 39.3, p95 70.

Finalizer telemetry (turns where a flag was true / a label was set): parseOk 40, affordabilityResult 28, solonReplyPath=normal 40.

## Check counts (critical + failed)

None.

## Verdict distribution by group/kind (finalized public verdict)

| group/kind | n | go | wait | skip | null |
|---|---|---|---|---|---|
| fresh4/conditional | 28 | 0 | 28 | 0 | 0 |
| fresh4/non_purchase | 12 | 0 | 0 | 0 | 12 |

## Critical turns

None.

## Failed (non-critical) turns

None.

## Conversation repetition (runs with >= 3 turns)

No multi-turn runs.

## Cross-character lexical similarity (core cases; lower = more distinct; names/nicknames masked)


## Templating across replies and characters

Most common openers (first three words as written, names masked): "do you want" x3 (7%); "buying them today" x2 (5%); "thirty eight pounds" x2 (5%); "it works only" x2 (5%); "let's look at" x2 (5%); "it is permissible" x2 (5%); "anytime holler if" x2 (5%); "delighted to be" x2 (5%).

Same question, seven characters. How many open identically (first three words / whole first sentence, numbers masked):

Stock phrases (5-word runs in >= 3 replies, money and functional words ignored): "until payday on the st" in 20; "the rest of the week" in 10; "to until payday on the" in 9; "down to a day until" in 7; "a day until payday on" in 7; "day until payday on the" in 7; "from the rest of the" in 6; "payday on the st if" in 6; "down to until payday on" in 6; "to a day until payday" in 5; "spending room down to a" in 5; "room down to a day" in 5.

Share of replies using a pet name/nickname: african_mum 1/6, solon 0/6, desi_aunty 2/5, posh_banker 0/6, wise_shifu 1/5, gen_z_bestie 0/6, recap 0/6.

## Suspect flags (queued for manual review, not failures)

None.
