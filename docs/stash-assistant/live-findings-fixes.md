# Live findings L1 to L11: fixes (19 Nov 2026)

Branch `fix/assistant-live-findings` from `feat/stash-assistant-product` @ f5e98d24. Source: the real-iMessage test of the demo on
gemini-3.1-flash-lite (FINDINGS L1 to L12). No dependency changes, no new flags or env vars. `guard.ts`, `replyRead.ts` and the send-money,
payee, forget-everything and goal-cancel decisions are unchanged.

| item | what a person now sees | where |
|---|---|---|
| L1 worry | "im so stressed about money" -> "That sounds really stressful, and I'm glad you said something. You've still got £189 left this week, about £31 a day. Say "what now" and I'll give you a couple of simple next steps." Over the week, the fact is the next bill already set aside. | `brain/worryTurn.ts`, `copy/worry.ts`, router 4-feel |
| L1 vague | "idk what to do" / "what now" in a conversation, or "just tell me what to do with my money" -> "Here's where I'd start." + a day amount or "essentials" + the biggest everyday kind this month. Asked again: "That's the main thing for now." + the bills line. With nothing going on, "idk what to do" still gets the menu. | same |
| L1 ack | "hmm ok", "fair enough", "makes sense" after an answer -> "Okay 👍" (after a worry reply: "Okay. I'm here whenever you want to go through it."). "ok" / "right" keep their reply. | same |
| L1 menu | never twice in a row: "That's the list. Try "how am I doing" to start, or tell me what's on your mind." | router `help` |
| L1 repeat | an open answer that repeats the last long reply behind a new first sentence is caught (`nearRepeat`) | router `openAnswer` |
| L2 | "no i meant 30", "i meant 30", "i meant £30 not £20", "no 30", "no, 30", "no sorry 30" -> the same `correct()` path as "actually it was 30", only with nothing open | `rules.ts meantCorrection`, router 1a |
| L3 | "Owed to you: Jay £43.20 across 4 splits, Lee £9 for the pizza, … and 1 more person." newest first | `splitTurn.ts owedRows`, `copy/split.ts whoOwes` |
| L4 | "when do i get paid" is the code's own before any model: soonest pay, then "After that, <income> on <day>"; none seen: says so and suggests linking the account it goes into | `askAnswers.ts payDayReply`, router 4-ask |
| L5 | "i need a birthday present for my mum, about 25 quid" -> "What sort of thing does she like? I'll look for gift ideas around £25."; "she likes gardening" -> searches "gardening gifts" up to £25 | `findTurn.ts giftQuestion` |
| L11 | "how much was this" sent with a photo waits for the photo (PHOTO_TEXT_WAIT_MS, as the split text) | `server/inbound.ts` |
| L6 | "Forward the next message and its link to Jay." | `copy/split.ts` |
| L7 | "how does that compare to last month" -> figures, no "Yes," | `openChat.ts comparisonReply` |
| L8 | "a £7.99 payment", "• A payment, £7.40", "• £7.50, a payment" for a payee the model saw as someone | `context.ts noSomeonePayee` |
| L9 | "no stress" only when over by at most a fifth of the week's amount | `copy/replies.ts overTail` |
| 8 | reply request ordered for Gemini's implicit cache (see below) | `prompt.ts` |

## L2 hunt table (MR4a/MR5a harness, 22 items × 303 texts, 6,666 cells, before f5e98d24 / after this branch)

Three items added: a spend just logged (`logged`), the same 40 minutes later (`loggedlate`), and with a question between (`loggedq`);
47 correction texts added. Data / open / started changed in 58 cells, all in those three items: `logged` changes the lunch (18), the
other two ask "Do you mean the £12 on lunch? Reply yes to make it £X, or no to leave it." (40). Before, "i meant £15" logged a NEW
"£15 on meant". No cell at any open item changed (split, owe, goal, undo, leftover, forget, bank-dup, clarify, goalconfirm, splitpaid,
use_bank, redo, pick, six set-up questions). Replies changed elsewhere only by the L6 wording. A send-money read-back probe (16 texts ×
new and saved payee) is byte-identical before and after.

## Item 8: cache order

Kept: `today` after moneyFacts; comparisons, dayByDay and todayAndWeek last in moneyFacts; the subject and inline-reply rules after
CONTEXT. Shared prefix of two requests with a spend and a message between (test fixture): 42.8% before, 59.3% after. A fuller reorder
(finished periods before running ones, OPEN_CHAT_RULES moved) shared 69% but open-answer refusals on lite went to 7-20% (0% before), so it
was dropped. About 30% of the request is what a spend really changes, so ~70% is the ceiling without leaving facts out.

Live (seeded eval person, ~5.4k input tokens): cached 2,034 of ~5,430 before and after. Gemini caches in ~2k-token steps here and the
shared part (~3.2k tokens) stays under the next step; on the demo's ~10k-token requests the shared part should reach ~6k tokens.

Facts sent with question types they rarely help (chars, eval person; not trimmed): goals twice (CONTEXT goals 313 and moneyFacts.goals
661); bills twice (bills 687 and billsByMonth 803); moneyMovedLastSevenDays 416 and bankBalancesAsLastRead 311 for spending questions;
dayByDay 1,071 for month questions; comparisons 1,505 for questions that compare nothing; allowedDates 532.
