# Solon's purchase decision: how the reply is kept honest (29 Oct 2026)

Implements the owner's request to fix the underlying design behind the
`4fb856ae` review, rather than add more examples. Code:
`supabase/functions/_shared/solonDecisionGuard.ts`, used by the Solon verdict
block of `finalizeAtlasResponse` in `_shared/atlasResponse.ts`.

## What was wrong

The model wrote the whole reply, and a guard read the first sentence and tried
to decide whether its approval was justified. Each fix added phrases: hedge
words, then condition words, then amount binding, then an invented price floor
(a fifth of the price). Safety depended on closed lists of *bad* things, so each
new wording got through. "Save £110 **for rent**" passed, "Honestly, just buy
it" passed, "you shouldn't wait" switched the guard off, and a genuine £20
second-hand jacket was refused.

## The design

**1. The computed decision is code's, and it is stated in code whenever the prose
disagrees.** The badge was already computed. `purchaseVerdictSentence` is now
the only source of the decision sentence when the model's words do not hold up.
Text, badge and speech then agree: the call speaks the finalized `text_reply`
(verified: `voiceCall: true` takes the same finalizer path).

**2. Every sentence of the reply is judged, not just the first.** Under a non-go
decision (and with no price or no usable numbers) each sentence is classed as:

| Class | Meaning | What happens |
|---|---|---|
| refusal | refuses this purchase ("not yet", "hold off on it", "sit on it") | kept |
| route | approves on a condition the facts support | kept word for word |
| alternative | approves only a cheaper version that fits | kept; under a not-yet the computed decision leads |
| unsupported | approves on nothing, or on an unsupported condition | opener: replaced by the decision; later: dropped |
| hazard | funds it from credit, BNPL, an overdraft, another person, reserved money or a missed bill; says it is affordable; names a day the check did not compute | as unsupported |
| neutral | everything else: warmth, the joke, a question, a restated figure | kept |

**3. Defaults are inverted.**
- *Approval* is read with high recall: at any position after fillers and
  invisible marks, and in phrases like "you can swing it". A bare "yes" with no
  purchase action ("Yeah, I hear you") is empathy, not approval.
- *Refusal* must refuse this purchase. A stray negation ("you shouldn't wait")
  no longer turns the guard off.
- *What money is for* is read strictly: only the item, a word pointing back at
  it, or nothing at all makes saved money funding. "For Christmas" or an unknown
  purpose is someone else's money.
- *What a cheaper version is* is read leniently: only known everyday spending
  ("lunch", "the rest of the week") makes a cap "spending less". "On Vinted",
  "a coat", "the £45 version" stay options. There is no price floor.

**4. Conditions are typed claims, checked against the facts.** Alternatives
("or") of joint conditions ("and"). Every alternative must stand. Inside one,
nothing may be harmful and something must be enough:

| Reading | Enough when |
|---|---|
| fund: saving for this purchase | it is governed by its own "if/once/when" (so future savings stay hypothetical), and it covers the gap or is a weekly plan; a daily or monthly figure is not the computed route |
| alt: a version at a price | within the ceiling (dearer than the asked item means another purchase) |
| cut: spend less elsewhere | the decision is a yes_if |
| time: wait or payday | yes_if, and every day named is computed (weekdays in all eight languages; English relative, numeric and ordinal dates) |
| claim: money the user said they set aside | always; it stays the user's claim |
| bad | never: misplaced money, another currency, negated saving, wrong day, extra purchase |

**5. Uncertainty gets the grounded sentence.** A priced purchase with no usable
numbers gets no badge and "I can't see your numbers right now, so I can't check
that yet." No price: a figure-free "go for it" keeps its words behind "You can
spend up to £X today"; a made-up cap or an "it's affordable" is replaced.

**6. Personality survives.** A repaired opener keeps the model's later neutral
sentences (English; at most two; no figures, no pointer back to the removed
condition). A repaired reply with a card still says what the card is for.

## Why not another model call or a structured field

A second model call, or asking the model to emit its condition as JSON, would
still need code to check that the prose matches the structure, and it costs
latency and paid calls nobody has authorized. Every check here is
deterministic and runs offline. A structured condition field could be added
later as an extra signal; the code check would stay authoritative.

## Limits (honest)

This is still a reading of words. It errs one way: what it cannot read never
approves. It cannot prove arbitrary language safe. Non-English replies keep
only the computed sentence when the opener is repaired, because their remaining
sentences cannot be screened as well. The lists of hazards, refusals and fillers
are broader than before, but they are still lists. The adversarial suites
measure the remaining risk; they do not remove it.

## Evidence

- `__tests__/solonDecisionMatrix20261028.test.ts`: 331 generated cases with an
  independent oracle (purchases × amounts × purposes × weekly × AND/OR, yes_if
  dates, unread wording, later sentences, kept explanation, pressure,
  already-bought, unknown context, no price, voice parity, card note).
- `__tests__/solonAdversarialReview20261029.test.ts`: the first adversarial
  reviewer's 201 cases (84 blocked, 88 kept, 29 repaired) and generated
  pathological inputs.
- `followup/replay-recorded-replies.cjs`: all 121 recorded live replies replay
  unchanged against `4fb856ae`'s finalizer.
- The second adversarial round is recorded in `COMPLETION-2026-10-29.md`.
