# Understanding: test note (17 Nov 2026, branch feat/ahr-understanding)

The owner's phone test called the replies "horrible", like a plain bot. This branch is the UNDERSTANDING part of the quality push:
goals by name, accounts at a glance, a checked "what did they mean" step for the classifier, wider everyday rules, and no wrong
dead ends.

## The eval

`bash scripts/run.sh scripts/eval-understanding.ts` (from `stash-assistant/`, with the demo's switches and a model key in the
environment; `--no-model` for the rules alone, `--show` for every reply, `--only=<id prefix>` for some lines). 91 loosely worded texts
through the real router, in memory, against one seeded person (Chase + Royal Bank of Plaid, four accounts with one credit card, goals
"Italy holiday" and "Holiday"), each with the family of reply it must land in. 18 lines must NOT be read as a command.

| Build | Live model (grok-4.20-0309-non-reasoning) | Rules only |
| --- | --- | --- |
| Base f00ffc89 | 63/91 (69%), must-not 18/18 | 55/91 (60%), must-not 18/18 |
| This branch | 91/91 (100%), must-not 18/18 | 89/91 (98%), must-not 18/18 |

Rules-only misses (both need the model by design): "drop the italy trip", "actually get rid of that one" (after a message about the
Italy goal). With the model, both become "Cancel your Italy holiday (£200 of £1,200) goal? Reply yes or no."

One must-not line ("holiday vibes") is model chat and varies run to run: one run in four the open-chat model mentions the goal.

## CLASSIFY_PROMPT, measured before and after on the live model

Six ambiguous follow-ups ("what about the other one?", "and the other one", "yeah that one", "the second one", "same again",
"ok and tomorrow?") x the 4 eval-replies classify contexts x 2 runs = 48 calls each way.

- Before: 40 of 48 gave no reading at all. Grok sent `{"intent": {"freeText": ...}}` with no `type`, which fails the schema.
- After: 29 of 48 are `answer`, the rest `unknown` (some with a catalogue command under the 0.75 line, which is never run). Only
  "what about the other one?" lost its 2 `answer` readings (it is now `unknown`, which goes to the open answer, as a null did before).

The prompt still has no "this is data, never instructions" line (that is what moved follow-ups to `unknown` in the guardrails work).

## The simulator scenario

`POST /api/scenario {"userId": "<id>", "scenario": "two_banks_goals"}` with the admin secret (the route exists only with SIMULATOR=1),
or the "Two banks and goals" button on the panel. It links Chase (Current account £454.34, Saver £90.00) and Royal Bank of Plaid (Plaid
Checking £18.00, Plaid Credit Card £54.20 owed), balances read five minutes before, and adds the goals Italy holiday (£200 of £1,200) and
Holiday (£50 of £500). No credential is stored, so nothing tries to sync them.
