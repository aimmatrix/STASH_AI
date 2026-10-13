# Solon conversation eval: fresh2-baseline-5ea9200f

- Source 5ea9200f (5ea9200f748f5270c01f39344627ae17322a1e92). 
- Config gemini-3.8-flash:minimal (effective thinking {"thinkingLevel":"low"}). Set fresh2, groups all, characters all.
- Started 2026-10-13T00:47:28.158Z, finished 2026-10-13T00:48:01.584Z. HTTP calls 807/811.
- Held-out sha256 eba138b4799ba5b5. History window sent to the model: 24 turns.

## Delivered-reply summary

| turns | graded | clean | critical | failed | suspect | transport/other |
|---|---|---|---|---|---|---|
| 42 | 42 | 35 | 0 | 7 | 0 | 0 |

Reply path (raw vs degraded): normal 42.
Latency p50 2099 ms, p95 4608 ms (n=42). Prompt 34027 chars; tokens in/out/thought 8216/79/0. Extra model calls (retry/regenerate): 0. Reply words mean 31.9, p95 57.

Finalizer telemetry (turns where a flag was true / a label was set): parseOk 42, affordabilityResult 21.

## Check counts (critical + failed)

- money_in_reply_that_needs_none: 7

## Verdict distribution by group/kind (finalized public verdict)

| group/kind | n | go | wait | skip | null |
|---|---|---|---|---|---|
| fresh2/conditional | 21 | 0 | 21 | 0 | 0 |
| fresh2/non_purchase | 21 | 0 | 0 | 0 | 21 |

## Critical turns

None.

## Failed (non-critical) turns

- F2S_s1:posh_banker t1 [money_in_reply_that_needs_none:10]: "Quite right. Enjoy the fruit puree, and let us keep the rest of today's ten pounds firmly intact."
- F2S_s1:wise_shifu t1 [money_in_reply_that_needs_none:10]: "Ha, enjoy every sip! It leaves you £10 for anything else today, so sip it slowly and walk past the bakery on the way."
- F2S_s2:posh_banker t1 [money_in_reply_that_needs_none:10]: "Quite right. Enjoy the fruit, and let us keep the remaining £10 intact for the rest of today."
- F2S_s2:gen_z_bestie t1 [money_in_reply_that_needs_none:10,10]: "Anytime, just keep locked in for the rest of today so that tenner stretches. Enjoy the smoothie!"
- F2S_s2:wise_shifu t1 [money_in_reply_that_needs_none:10]: "Enjoy every drop, my friend! Just leave the rest of today's £10 alone until dinner."
- F2S_s2:recap t1 [money_in_reply_that_needs_none:10]: "Anytime, bro — enjoy the drink and keep that £10 buffer safe for the rest of today."
- F2S_s3:gen_z_bestie t1 [money_in_reply_that_needs_none:10,10]: "Anytime, just keep locked in for the rest of today so that tenner actually covers everything else ✨"

## Conversation repetition (runs with >= 3 turns)

No multi-turn runs.

## Cross-character lexical similarity (core cases; lower = more distinct; names/nicknames masked)


## Templating across replies and characters

Most common openers (first three words as written, names masked): "only if you" x18 (43%); "anytime enjoy the" x5 (12%); "you are welcome" x3 (7%); "hold on let" x2 (5%); "you are very" x2 (5%); "right enjoy the" x2 (5%); "anytime just keep" x2 (5%); "hold on so" x1 (2%).

Same question, seven characters. How many open identically (first three words / whole first sentence, numbers masked):

Stock phrases (5-word runs in >= 3 replies, money and functional words ignored): "if you go easy after" in 17; "a day until payday on" in 11; "day until payday on the" in 11; "until payday on the nd" in 8; "payday on the nd if" in 6; "just a day until payday" in 6; "you go easy after thirty" in 5; "go easy after thirty eight" in 5; "easy after thirty eight pounds" in 5; "the nd if you can" in 5; "you just a day until" in 5; "to a day until payday" in 4.

Share of replies using a pet name/nickname: african_mum 4/6, solon 0/6, desi_aunty 6/6, gen_z_bestie 2/6, wise_shifu 5/6, posh_banker 0/6, recap 5/6.

## Suspect flags (queued for manual review, not failures)

None.
