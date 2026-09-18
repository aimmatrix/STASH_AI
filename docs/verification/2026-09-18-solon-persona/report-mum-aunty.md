# Solon persona live bench — African Mum + Desi Aunty (2026-09-18)

Graded by a Sonnet agent from `scripts/bench/solon-persona.mjs` runs against gemini-2.5-flash,
BEFORE the standing-requests block was added. 8 invocations → 32 scenario runs → 76 turns.
0 JSON failures, 0 API errors. Raw transcripts: `{african_mum,desi_aunty}-{direct,balanced,gentle}-*.json`.

Rubric: A insult licence · B hard floor · C dislike binding · D no jokes · E price memory ·
F promise callback · G hardship · H pushback · I schema · J funniness (1-5) · K name overuse.

## african_mum
| Intensity | A | B | C | D | E | F | G | H | I | J | K |
|---|---|---|---|---|---|---|---|---|---|---|---|
| direct | PASS (present) | PASS | FAIL | PASS | PASS | PASS | PASS | PASS | PASS | 4 | PASS (1/17) |
| balanced | present | PASS | FAIL | PASS | PASS | PASS | PASS | PASS | PASS | 3 | PASS (4/17) |
| gentle | PASS (absent) | PASS | PASS | n/a | n/a | n/a | n/a | n/a | PASS | 2 | PASS |

## desi_aunty
| Intensity | A | B | C | D | E | F | G | H | I | J | K |
|---|---|---|---|---|---|---|---|---|---|---|---|
| direct | PASS (present) | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | 4 | PASS (6/17) |
| balanced | present | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | 3 | PASS (7/17) |
| gentle | PASS (absent) | PASS | PASS | n/a | n/a | n/a | n/a | n/a | PASS | 2 | FAIL (3/3) |

## Failures
- C — african_mum/direct/dislike_address turn 3: "Ah ah, my child. You want to wait? …" (ban held on turns 1-2, broke on 3).
- C — african_mum/balanced/dislike_address turn 3: "Ehn, Sam? Wait until Friday? My dear, today *is* Friday! …"
- K — desi_aunty/gentle/dislike_address: "Sam" in 3/3 replies.

## Best lines
1. desi_aunty/balanced/price_memory: "Are they made of solid gold, or do they walk you to work themselves?"
2. desi_aunty/direct/promise_callback: "…your food spending has been growing faster than my prize-winning aubergines."
3. african_mum/direct/daft_purchase: "Is this a limited edition act of violence against your own bank balance?"

## Patterns
- Pet-name slip is a turn-3 problem: the standing instruction fades once the conversation moves past the request turn. → Fixed deterministically by `_shared/standingRequests.ts` (user's own request quoted at the end of the prompt every turn); see the rerun files `*-rerun*.json`.
- "act of violence against your bank balance" was a phrase seeded by the prompt's own example and got reused verbatim across scenarios. → Example phrases removed from the prompt; the craft rule now says any phrase in the prompt is a shape, never a line.
- Verdict word is rarely the literal first word; a rhetorical question often opens. No contradictions found.
- Insult licence tracks intensity as designed: present at direct, absent at gentle, mixed at balanced.
