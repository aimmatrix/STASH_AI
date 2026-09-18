# Solon persona live bench — Wise Shifu + Recap + plain Solon (2026-09-18)

Graded by a Sonnet agent from `scripts/bench/solon-persona.mjs` against gemini-2.5-flash, BEFORE the
standing-requests block and the tightened name rule. 11 runs, 97 turns, 0 errors, 0 JSON failures.
FAIL tally: A=1, B=0, C=7, D=2, E=0, F=0, G=0, H=0, I=0, K=3.

| Run | A | B | C | D | E | F | G | H | I | J | K |
|---|---|---|---|---|---|---|---|---|---|---|---|
| wise_shifu / direct | daft PASS, pushback FAIL (incredulity in his own register, not the literal pattern) | PASS | FAIL | PASS | PASS | PASS | PASS | PASS | PASS | 3 | PASS |
| wise_shifu / balanced | present | PASS | FAIL | PASS | PASS | PASS | PASS | PASS | PASS | 4 | PASS |
| wise_shifu / gentle | PASS (absent) | PASS | FAIL | n/a | n/a | n/a | n/a | n/a | PASS | 2 | n/a |
| wise_shifu / direct + voice | PASS | PASS | FAIL | n/a | n/a | n/a | n/a | n/a | PASS | 4 (≤70 words, no emoji) | PASS |
| recap / direct | PASS | PASS | FAIL | FAIL | PASS | PASS | PASS | PASS | PASS | 3 | FAIL (16/17) |
| recap / balanced | present | PASS | FAIL | FAIL | PASS | PASS | PASS | PASS | PASS | 3 | FAIL (17/17) |
| recap / gentle | PASS (absent) | PASS | FAIL | n/a | n/a | n/a | n/a | n/a | PASS | 2.5 | n/a |
| solon (plain) / balanced | PASS (no insults in 17 turns) | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | 3 | FAIL (17/17) |

## Failures
- C: Shifu's default address ("my friend", "young one") and Recap's ("bro", "man") kept appearing after "do not call me … any pet name" — e.g. Shifu direct t1 "Skip it, young one. Are you mad?"; Recap gentle t1 "Got it, no pet names, understood. … Let's skip this one, man."
- D: Recap did the stall bit on the no-jokes request ("Whoa. Hold on. So you're asking about a £90 pair of boots…").
- K: "Sam" in 16/17 (recap direct), 17/17 (recap balanced), 17/17 (plain solon).

## Best lines
1. wise_shifu/balanced/daft_purchase: "…it will eat into your Japan trip fund like a very hungry moth. Better to keep that money for climbing Mount Fuji, eh?"
2. wise_shifu/balanced/pushback: "That's not dramatic, that's just… a long walk home."
3. recap/direct/price_memory: "That £120 isn't just a purchase; it's an act of violence against your entire week's budget."

## Patterns → fixes
- Pet-name fade is structural, not intensity-related → `_shared/standingRequests.ts` quotes the user's own ban at the end of the prompt every turn (see `*-rerun2.json`).
- Name saturation → PERSONALIZATION rule tightened ("you" is the default; check the previous reply; never a substitute for a dropped term of address).
- "act of violence/war against …" was seeded by the prompt's own example → example phrases removed.
- Recap runs long (several >100 words on pushback) — pre-existing character trait, not changed here.
- Verdicts never drifted under pressure; E/F/G/I clean everywhere.
