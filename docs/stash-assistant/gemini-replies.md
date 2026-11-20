# Gemini replies: gemini-3.1-flash-lite answering as well as the best model (19 Nov 2026)

Branch `feat/assistant-gemini-replies`, from `feat/stash-assistant-product` @ 7fd06769 (PR #351). The model is unchanged
(`gemini-3.1-flash-lite`, the default); the prompts, the facts it reads, and the rules around it changed. The number guard
(`guard.ts`), `replyRead.ts` and every consent decision are unchanged.

## Final runs (code @ 2e3b4da0, logs in the session scratchpad `build2/final{C,D,E}-*.log`)

| model | understanding | must-not | conversation | open: refused once / twice | eval:replies |
|---|---|---|---|---|---|
| gemini-3.1-flash-lite, run C | 163/164 | 71/71 | 96/98 | 0% / 0% | 8 of 8 |
| gemini-3.1-flash-lite, run D | 163/164 | 71/71 | 97/98 | 6% (1 of 17) / 0% | 8 of 8 |
| gemini-3.6-flash, run E | 162/164 | 69/71 | 96/98 | 11% / 6% | 5 of 8 |
| before, lite (b1, base) | 162, 163 | 69, 70 | 80, 83 | 17%, 33% | |
| before, 3.6-flash (base) | 164 | 71 | 90 | 21% | |

Two earlier final runs on 16286e5a (one commit before): lite 94/98 and 96/98 conversation, 164/164 and 71/71, open 0% and 0%.
Rules only (`--no-model`): 76/98 before, 81/98 after.

Cost, one conversation-eval run on lite, all model calls: input tokens 281k -> 257k (-9%), output 3.3k -> 2.9k, reply calls
39 -> 34, classify calls 49 -> 43 (fewer refusals and more follow-ups answered by code).

## The misses, line by line

| line | kind | verdict |
|---|---|---|
| tester-2 "sam" -> "yes" -> "who owes me what now" | every model | rules bug fixed: a names-only reply at a split read-back is asked again once (nothing saved), then let go |
| tester-2 "no, this month" | every model | rules fix: a correction whose answer is the last reply word for word gets "That was already for this month." first |
| tester-1 "no i meant the italy holiday goal" | every model | rules fix: a correction naming one goal and nothing else is that goal's status, by code |
| own-correct "how much have i spent this week" | every model | rules bug fixed: the plain ask stays the week's fixed line (the model gave the calendar week, £40, against £7.40 since joining) |
| own-where "and the biggest thing that wasnt a bill?" | every model | eval check corrected (the fixed reply says one payment to the penny, £39.80; the check wanted £40) and rules fix (the phrasing reads as the everyday biggest spend, never the bills due) |
| own-correct "how much on food" after "no i meant last week" | every model | eval check corrected: food last week is the documented follow-up reading (QUESTION_PROMPT); still requires "last week" said |
| own-balance "and chase?" | lite | rules fix: straight after a balances reply, that bank's balances by code |
| tester-2 "move 20 from chase to plaid" | lite | rules fix: between their own accounts, one fixed "I can't move money between your accounts" line |
| own-period "and the day before?" | lite | prompt: a period not in the list is facts |
| own-correct "no i meant last week" | lite | prompt: {category} is never a period |
| tester-1 "what can i do about it" | lite | prompt (named beside "what should I cut back on") |
| own-where "what should i cut back on", "is my spending ok this month" | lite | prompt and the reply line (limits, no "you should") |
| own-pay "how much will i have left after them", "am i ok", "til payday" | lite | prompt (named facts) and pendingQuestion no longer pasted under answers |
| own-pay "am i spending more than i earn" | lite | facts order (last full month first); passes in all 5 lite runs since (failed in 2 of 6 before) |
| eval-open "when do I get paid?" | lite | rules bug fixed: after two refusals a plain ask gets its code answer, never "Here's how I got £230" |
| understanding not-7 "my mum keeps asking about my accounts" | lite | prompt (a text that only tells something is not a command) |

Still open on lite: tester-1 "why am i always broke by the end of the month" (leads with November so far, every lite run).
("what is my weekly budget now" said the full week's £229 where the check wants this week's £196 since they joined; since 20 Nov 2026
it is answered by code, askAnswers.ts weekBudgetReply, so no model gives that figure.) Understanding two-1 / two-2 ("coffee 3.20 and what about my goals") fail about once a run: the reply answers the goals
half; that line logs a spend, so it was not touched.

## Prompt sizes (characters)

| prompt | before | after |
|---|---|---|
| reply instructions, open answer (with moneyFacts) | 6395 | 6999 (+9%) |
| reply instructions, plain | 3409 | 3818 (+12%) |
| reply user turn: Stash's line of limits (Gemini reply call only) | 0 | 327 |
| QUESTION_PROMPT | 4443 | 4706 (+6%) |
| CLASSIFY_PROMPT | 2977 | 3055 (+3%) |

The open answer's CONTEXT is smaller: no pendingQuestion (gemini-3.1-flash-lite pasted it, with its options, under its answers).

## What worked, and what did not

- Stating the guard's limits in the system prompt alone did nothing on lite (open-eval refusals 35% then 59% in two rounds).
  The same limits as one line after the person's text (`replyUserText`) took it to 0-6%.
- Reason-specific retry wording (`retryAsk`) and the facts changes (shop names without ".COM", months ordered) removed whole
  classes of refusals.
- `GEMINI_RETRY_MODEL` (a stronger model for the second attempt) was not built: refused-twice is 0 in both final lite runs.

## Terra round 6 (20 Nov 2026): the denials' source

The third hidden Terra set passed about 10 of 20: when no code path took a text, gemini-3.1-flash-lite wrote a denial ("I only help with
money...", "I cannot tell you how much you will have by Easter... I can only tell you about..."), the round-3 guard refused it, and the person
got "Sorry, I didn't follow that one." The prompt taught those denials:

| where | before | after |
|---|---|---|
| SECURITY_SCOPE_RULE | only this person's money | their money and money in general |
| SYSTEM_PROMPT | "Never give investment, credit or tax advice." | never pick a product or say what to do with one; explaining how one works is fine |
| OPEN_CHAT_RULES | "You cannot log, change, save, move or buy anything" | how a spend is logged (only Stash's code acts, said once below it) |
| OPEN_CHAT_RULES | off-topic: "say ... you only help with money"; no answer in moneyFacts: "say so briefly" | general money questions answered in plain words (facts, never a should); a later date from what leads there; never "I only" / "I can only" |
| GUARD_RULES | "if CONTEXT does not hold it, say so" | name the missing figure in a few words and answer the rest |
| replyUserText (after their text) | limits only | plus "answer what they asked...; never say what you can't or only do" |

Code: a reply refused only as a denial (guard.ts DENIAL_REASON) is asked once more (router.ts openAnswer, retryAsk's fix line); every other
unsafe reason still stops at the first refusal. The guard is unchanged.

Size: open answer (fixed rules + the line after their text) 6636 -> 7138 characters (+7.6%); plain reply 3455 -> 3665 (+6.1%). Proved by
prompt tests (test/terraRound6.spec.ts G1); the live effect needs a live check (no model calls were made).
