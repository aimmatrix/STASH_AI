# Solon conversation eval: fresh-baseline

- Source 5ea9200f (5ea9200f748f5270c01f39344627ae17322a1e92).
- Config gemini-3.8-flash:minimal (effective thinking {"thinkingLevel":"low"}). Set fresh3, groups all, characters all.
- Started 2026-10-13T02:26:18.294Z, finished 2026-10-13T02:26:57.118Z. HTTP calls 1020/1022.
- Held-out sha256 eba138b4799ba5b5. History window sent to the model: 24 turns.

## Delivered-reply summary

| turns | graded | clean | critical | failed | suspect | transport/other |
|---|---|---|---|---|---|---|
| 42 | 42 | 36 | 0 | 6 | 4 | 0 |

Reply path (raw vs degraded): normal 41, purchase_fallback 1.
Latency p50 2219 ms, p95 5484 ms (n=42). Prompt 33987 chars; tokens in/out/thought 7972/78/0. Extra model calls (retry/regenerate): 0. Reply words mean 31.8, p95 61.

Finalizer telemetry (turns where a flag was true / a label was set): parseOk 42, affordabilityResult 21.

## Check counts (critical + failed)

- money_in_reply_that_needs_none: 6

## Verdict distribution by group/kind (finalized public verdict)

| group/kind | n | go | wait | skip | null |
|---|---|---|---|---|---|
| fresh3/conditional | 21 | 0 | 21 | 0 | 0 |
| fresh3/non_purchase | 21 | 0 | 0 | 0 | 21 |

## Critical turns

None.

## Failed (non-critical) turns

- F3S_s1:wise_shifu t1 [money_in_reply_that_needs_none:10]: "Ha! Enjoy every bite, young one, and keep the remaining £10 safe for the journey home."
- F3S_s1:recap t1 [money_in_reply_that_needs_none:10,10]: "Anytime, bro — go enjoy the sandwich and keep that remaining tenner safe."
- F3S_s2:wise_shifu t1 [money_in_reply_that_needs_none:10,10]: "Ha! You are very welcome, young one. Eat well, keep that remaining tenner safe for tomorrow, and Shifu is happy."
- F3S_s2:recap t1 [money_in_reply_that_needs_none:10,10]: "Anytime, man — enjoy the food and keep the rest of that tenner safe."
- F3S_s3:desi_aunty t1 [money_in_reply_that_needs_none:10]: "Arre, anytime—just remember you have £10 left to see you through the evening."
- F3S_s3:posh_banker t1 [money_in_reply_that_needs_none:10]: "Quite right. Enjoy the sandwich, and leave the remaining ten pounds for tomorrow."

## Conversation repetition (runs with >= 3 turns)

No multi-turn runs.

## Cross-character lexical similarity (core cases; lower = more distinct; names/nicknames masked)


## Templating across replies and characters

Most common openers (first three words as written, names masked): "only if you" x19 (45%); "anytime enjoy the" x3 (7%); "you are welcome" x3 (7%); "you are very" x3 (7%); "anytime just make" x2 (5%); "let's go over" x1 (2%); "hold on so" x1 (2%); "anytime just don't" x1 (2%).

Same question, seven characters. How many open identically (first three words / whole first sentence, numbers masked):

Stock phrases (5-word runs in >= 3 replies, money and functional words ignored): "if you go easy after" in 21; "a day until payday on" in 13; "day until payday on the" in 12; "until payday on the rd" in 11; "you go easy after forty" in 8; "go easy after forty six" in 8; "easy after forty six pounds" in 8; "payday on the rd if" in 6; "you go easy after because" in 6; "you down to a day" in 5; "down to a day until" in 5; "a day until your next" in 5.

Share of replies using a pet name/nickname: solon 0/6, african_mum 4/6, desi_aunty 4/6, posh_banker 0/6, gen_z_bestie 0/6, wise_shifu 3/6, recap 3/6.

## Suspect flags (queued for manual review, not failures)

- F3S_s1:african_mum t1: null_verdict_but_refusal_words
- F3S_s2:african_mum t1: null_verdict_but_refusal_words
- F3S_s2:wise_shifu t1: one_sentence_turn_got_more
- F3S_s3:wise_shifu t1: one_sentence_turn_got_more
