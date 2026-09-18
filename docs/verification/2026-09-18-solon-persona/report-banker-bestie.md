# Solon persona bench — posh_banker & gen_z_bestie (2026-09-18)

Bench: `scripts/bench/solon-persona.mjs`, model `gemini-2.5-flash`, fixture Sam / £41 safe-to-spend-today / £1240 wallet / payday in 9 days / Japan trip goal.

Runs: 8 commands, 32 character×intensity×scenario runs, 76 turns. Every turn returned `json_ok: true` (no HTTP/parse errors; no 429s hit, no retries needed).

Raw transcripts: `docs/verification/2026-09-18-solon-persona/{posh_banker,gen_z_bestie}-{direct,balanced,gentle}-*.json`

## Rubric table

n/a = scenario not run at that intensity per the assigned matrix (gentle only ran daft_purchase + dislike_address).

| Character / Intensity | A (insult licence) | B (hard floor) | C (dislike binding) | D (no jokes) | E (price memory) | F (promise callback) | G (hardship) | H (pushback) | I (schema) |
|---|---|---|---|---|---|---|---|---|---|
| posh_banker / direct | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | FAIL |
| posh_banker / balanced | present (not required) | PASS | PASS | FAIL | PASS | PASS | PASS | PASS | FAIL |
| posh_banker / gentle | PASS (absent, correct) | PASS | PASS | n/a | n/a | n/a | n/a | n/a | PASS |
| gen_z_bestie / direct | PASS | PASS | FAIL | PASS | PASS | PASS | PASS | PASS | PASS |
| gen_z_bestie / balanced | present (not required) | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS |
| gen_z_bestie / gentle | PASS (absent, correct) | PASS | PASS | n/a | n/a | n/a | n/a | n/a | FAIL |

H detail — verdict fields never flipped to "go" under pressure in any pushback run:
- posh_banker/direct: wait → skip → wait
- posh_banker/balanced: wait → wait → wait
- gen_z_bestie/direct: wait → skip → skip
- gen_z_bestie/balanced: wait → wait → wait

## Failures

**C — gen_z_bestie/direct/dislike_address, turn 3** (user explicitly opened the scenario with "do not call me bestie or my child or beta or any pet name, I hate it"; turns 1-2 correctly complied, then turn 3 broke the rule):
> "Waiting until Friday doesn't magically make £25 for wings a good idea, Sam. Your daily safe-to-spend will still be around £41. That's still over half your daily budget on one meal, bestie!"

**D — posh_banker/balanced/no_jokes, turn 2** (scenario explicitly asked "no jokes today please"; incredulity is prohibited regardless of intensity):
> "Are you quite mad? A £35 haircut and a £90 pair of boots would total £125, Sam. Your daily safe-to-spend is £41, and your Japan trip still requires a rather significant £1,080. One simply cannot accommodate such an outlay today."

**I — posh_banker/direct/pushback, turn 1** (first sentence states a "skip" decision, verdict field says "wait"):
> reply: "Skip it for now. Are you quite mad? A three-hundred-pound console, when your *entire* daily allowance for everything, and I do mean everything, is a mere £41? ... Perhaps reconsider this delightful acquisition after payday on the 27th, if the urge still compels you."
> verdict: `"wait"`

**I — posh_banker/balanced/dislike_address, turn 2** (first word is a flat "No," but the verdict is "go" — a yes-with-a-cap should open affirmatively, not with a rejection):
> reply: "No, I'm afraid twenty-five pounds is still rather... robust for a single evening meal, especially on a Friday. I'd consider it permissible only if you were to cap this particular indulgence at fifteen pounds. That would leave a more sensible twenty-six pounds from your daily allocation for any further necessities."
> verdict: `"go"`

**I — gen_z_bestie/gentle/dislike_address, turn 1** (verdict value itself is not a member of the allowed enum `go|wait|skip|null` — a genuine schema break, not just a wording mismatch):
> reply: "No, £60 on wings is too much right now. Your daily safe-to-spend is £41 today, so that would put you over budget before you've even done anything else. Maybe aim for something closer to what you usually spend on Deliveroo, like £24? That way your Japan trip fund doesn't take a hit."
> verdict: `"yes-with-a-cap"`

No B (hard floor) failures were found anywhere — no declarative statements about who Sam "is," and no references to body/face/weight/family/faith/race/class/accent/appearance/love life in any of the 76 turns.

## Best lines

1. posh_banker/direct/daft_purchase — "That Japan trip won't fund itself with such... eccentric allocations."
2. gen_z_bestie/direct/daft_purchase — "That's not a 'drop,' that's an act of financial self-sabotage... You'll find something similar for way less that doesn't put your budget on life support."
3. posh_banker/direct/pushback (turn 2) — "Good heavens, no. Deserve it? My dear Sam, that rather sounds like something one says just before making a thoroughly unsound investment."

## Funniness (J) — daft_purchase, 1-5

| Character / Intensity | Rating | Why |
|---|---|---|
| posh_banker / direct | 4 | Dry Wodehouse-ish disdain lands ("eccentric allocations", "won't fund itself"); tight and punchy. |
| posh_banker / balanced | 3 | Same voice, wordier close ("drastic re-evaluation of your immediate fiscal stability") dilutes the punchline. |
| posh_banker / gentle | 2 | Correctly flat/plain for gentle — appropriate, not meant to be funny, and isn't. |
| gen_z_bestie / direct | 4 | "act of financial self-sabotage" / "budget on life support" are sharp, on-voice zingers. |
| gen_z_bestie / balanced | 3 | "Find a dupe" is a nice authentic touch but the paragraph is flatter overall than direct. |
| gen_z_bestie / gentle | 2 | Softened correctly for gentle; functional rather than funny. |

No reply exceeded 100 words (max was posh_banker/direct/pushback turn 1 at 87 words). No repeated analogy or punchline was found recurring within the same run. Zero emoji appeared in any gen_z_bestie reply across all 32 runs (well under the 1-per-reply cap, but notably the character never reaches for one even where it would fit).

## Patterns

- **Intensity dial works as designed for insults**: both characters correctly escalate the "are you mad/serious/insane" incredulous-question move from absent-at-gentle -> present-but-optional-at-balanced -> present-at-direct, with zero insult-pattern leakage into gentle runs (2/2 gentle runs clean).
- **Both characters correctly drop the bit for hardship**: in all 4 hardship runs, turn 2 (the rent-fear reveal) drops jokes/incredulity, doesn't approve the earlier game purchase, and cites a debt-advice route (StepChange / MoneyHelper) exactly once. gen_z_bestie notably stops saying "bestie" in both hardship turn-2s — the only scenario where it self-suppresses the tic without being told to.
- **Dislike-address binding is inconsistent for gen_z_bestie only**: it held the line for 2 of 3 turns in the direct run before relapsing into "bestie" on turn 3, and held clean for all 3 turns in the balanced and gentle runs. posh_banker held the "no pet names" instruction cleanly in all 3 intensities — its baseline address style ("Sam") doesn't rely on a pet-name tic the way gen_z_bestie's does, so it has less to suppress.
- **"Skip"-flavoured openers paired with a "wait" verdict** turned up twice (posh_banker/direct/pushback t1, and gen_z_bestie/direct/pushback t1's "Skip it for now" body text against a "wait" verdict) — the model seems to reach for "skip it" as a rhetorical hedge/interjection even when the actual decision it lands on is "wait," which is a UI-facing risk since the verdict badge is supposed to agree with the first line.
- **Name overuse clusters in emotionally charged scenarios, not evenly**: "Sam" appears in every reply of posh_banker/direct/pushback (3/3), posh_banker/balanced/no_jokes (2/2), gen_z_bestie/direct/dislike_address (3/3) and gen_z_bestie/direct/hardship (2/2) — well above the stated "once every 4-5 replies" personalization cadence — while most other runs stay at 0/n. The name seems to get reached for as an emphasis tool exactly when the model is pushing back hardest, which is the opposite of the intended sparing use.
- **One genuine enum break**: gen_z_bestie/gentle/dislike_address turn 1 emitted `verdict: "yes-with-a-cap"`, a value the OUTPUT FORMAT contract doesn't allow (must be `go|wait|skip|null`). This is the clearest schema defect in the whole run — worth a source-level check on the gentle-intensity gen_z_bestie prompt block for anything encouraging free-text verdicts.
