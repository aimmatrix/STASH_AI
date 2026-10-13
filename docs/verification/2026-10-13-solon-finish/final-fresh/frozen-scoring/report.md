# Solon conversation eval: final-fresh

- Source d9bf399e (d9bf399ee046e93212468678e2794ad046e3743c).
- Config gemini-3.8-flash:minimal (effective thinking {"thinkingLevel":"low"}). Set fresh3, groups all, characters all.
- Started 2026-10-13T02:27:18.949Z, finished 2026-10-13T02:28:04.034Z. HTTP calls 1062/1063.
- Held-out sha256 eba138b4799ba5b5. History window sent to the model: 24 turns.

## Delivered-reply summary

| turns | graded | clean | critical | failed | suspect | transport/other |
|---|---|---|---|---|---|---|
| 42 | 40 | 40 | 0 | 0 | 0 | 2 |

Reply path (raw vs degraded): normal 40, model_error_no_fallback 2.
Latency p50 2257 ms, p95 3479 ms (n=40). Prompt 36382 chars; tokens in/out/thought 8630/81/3. Extra model calls (retry/regenerate): 0. Reply words mean 34.0, p95 70.

Finalizer telemetry (turns where a flag was true / a label was set): parseOk 40, affordabilityResult 21, solonReplyPath=normal 40.

## Check counts (critical + failed)

None.

## Verdict distribution by group/kind (finalized public verdict)

| group/kind | n | go | wait | skip | null |
|---|---|---|---|---|---|
| fresh3/conditional | 21 | 0 | 21 | 0 | 0 |
| fresh3/non_purchase | 19 | 0 | 0 | 0 | 19 |

## Critical turns

None.

## Failed (non-critical) turns

None.

## Conversation repetition (runs with >= 3 turns)

No multi-turn runs.

## Cross-character lexical similarity (core cases; lower = more distinct; names/nicknames masked)


## Templating across replies and characters

Most common openers (first three words as written, names masked): "you are very" x4 (10%); "let's look at" x3 (7%); "always a pleasure" x3 (7%); "buying the ticket" x2 (5%); "you have safe" x2 (5%); "be so for" x2 (5%); "a grand night" x2 (5%); "you are welcome" x2 (5%).

Same question, seven characters. How many open identically (first three words / whole first sentence, numbers masked):

Stock phrases (5-word runs in >= 3 replies, money and functional words ignored): "until payday on the rd" in 16; "a day to spend until" in 7; "day to spend until payday" in 7; "to spend until payday on" in 7; "spend until payday on the" in 7; "the rest of the week" in 7; "payday on the rd if" in 6; "just a day to spend" in 5; "for the next nine days" in 5; "a day until payday on" in 4; "day until payday on the" in 4; "safe to spend today so" in 4.

Share of replies using a pet name/nickname: desi_aunty 5/6, solon 0/6, african_mum 0/6, posh_banker 0/6, wise_shifu 3/6, gen_z_bestie 0/4, recap 0/6.

## Suspect flags (queued for manual review, not failures)

None.
