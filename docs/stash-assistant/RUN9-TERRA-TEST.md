# Run 9 test brief for Terra (Codex `gpt-6.1-terra`)

You test what run 9 built (`BUILD-LOOP-RESUME-6.md`, same folder), on the
owner's Mac. You do not change product code. You report what you saw.

- Code under test: branch `feat/stash-assistant-product` at commit
  `<filled in by the builder after 25.3>`.
- Live demo: `https://stashai-production.up.railway.app` (Railway project
  `illustrious-wonder`, service `STASH_AI`). Model: Grok. Bank: TrueLayer
  sandbox. WhatsApp: Twilio sandbox.

## Rules

1. Message only the Stash demo numbers, from the owner's own Messages and
   WhatsApp on this Mac. Never message anyone else.
2. Never send "delete my data" or DELETE to the live demo. That test is local
   only.
3. After any live STOP test, send START and confirm Stash answers again
   before moving on.
4. Do not deploy, change Railway variables, push, or edit files in a
   worktree. If a test needs a switch changed, say so and stop that test.
5. Never print or paste a key. Bank sandbox logins are the provider's public
   test ones.
6. Local runs: scratch copy of the commit, port 4431 or higher, `SIMULATOR=1`,
   virtual clock (`CLOCK_MODE` unset), no model key. Never touch ports 4400,
   4401.
7. For every case record: what you sent, the full reply text, the time, and
   PASS or FAIL. A screenshot for each FAIL. For a FAIL give the shortest
   steps that repeat it.
8. Judge wording too: one or two short sentences, plain, kind, at most one
   question, a correct £ figure. A wrong amount is always a FAIL.

9. The owner allows you to open the Twilio console in Safari (already signed
   in) to look at WhatsApp senders and template status. Look only: change
   nothing there.

## Part A: live, on the phone apps (WhatsApp and iMessage)

Run each on WhatsApp. Repeat A1, A4, A7 and A9 on iMessage.

| ID | Do | Expect |
| --- | --- | --- |
| A1 | "my banks" | One line per linked bank with its state. |
| A2 | "link another bank", finish the page with a different sandbox bank | A second bank is added; "my banks" shows two; today's figure still makes sense. |
| A3 | "link another bank", pick the SAME bank as one already linked | It replaces that bank, no third entry, no payments doubled (ask "list everything I spent this week" before and after: same list). |
| A4 | "remove bank" with two linked | Stash asks which one. Name one: it asks "Are you sure? Reply REMOVE...". |
| A5 | After A4's question, reply "actually no" | Nothing removed; "my banks" still shows two. |
| A6 | Repeat A4, reply REMOVE | One confirmation; "my banks" shows one; past spending from that bank is still listed. |
| A7 | STOP | One confirmation only, and it says the bank is still connected, is not read while stopped, and how to disconnect or delete. |
| A8 | While stopped: "what can I spend today" | No reply. |
| A9 | START | One line, nothing replayed. Then "what can I spend today" answers. |
| A10 | "find me a kettle under £30" | Results as before, same order as a search without the switch would give; links open the right shop; the reply ends with the commission line once. |
| A11 | A second shopping search the same day | Links still work; the commission line is not repeated. |
| A12 | Open one wrapped link in a browser | Lands on the product at that shop, not a search page or an error. |
| A13 | "tell me about payments over £250" then "stop telling me about big payments" | Each gets a one-line confirmation. |
| A14 | Typing bubble and reactions still work ("thanks!", a normal question) | As before run 9. |
| A16 | In Safari, open the Twilio console's WhatsApp templates list | The run 9 templates are listed as submitted or approved, in both languages. Note any rejected, with Meta's reason. |
| A15 | Ten everyday messages from before run 9 (spend log, "what can I spend today", a split, a goal question, "undo" after a spend) | Same behaviour as before. Note any change. |

## Part B: local simulator with the virtual clock

Switches for this part: `BANK_REQUIRED=1`, `MULTI_BANK_ENABLED=1`,
`CATEGORY_PLAN_ENABLED=1`, `PLAN_AUTO_ENABLED=1`, `LARGE_PAYMENT_ENABLED=1`,
`URGENT_NOTES_ENABLED=1`, and the fake billing provider the tests use.

| ID | Do | Expect |
| --- | --- | --- |
| B1 | Reach a Sunday review that makes an automatic budget change. Send "undo" straight away | The budget goes back. |
| B2 | Same Sunday change. Send "going out for drinks on friday", then "undo" | The budget does NOT change. The reply is about the last thing, or asks. |
| B3 | Same change. Three days later "what can I spend today", then "undo" | The budget does NOT change. |
| B3b | Same change, day 5: "undo the budget change" | The budget goes back. |
| B4 | Link the TrueLayer sandbox (script `scripts/run-sandbox.sh`), then read the stored bank record | It holds a consent end date. Say whether it came from TrueLayer or is the 90-day estimate. |
| B5 | Move the clock to 7 days before that date | One warning, once. With an estimated date the wording says "around". |
| B6 | Break the bank link (consent ended). Day 1 to 7 | Answers still come, figures marked "as of" the last read; reconnect message sent. |
| B7 | Day 8 | Locked: only the reconnect message. No free-week or billing message. The message says payments are paused. The fake provider shows exactly one pause call. |
| B8 | Reconnect on day 10 | Unlocked; one resume call; one "linked again" message. |
| B9 | Two banks, break one, wait past day 7, then remove the broken one | Lock lifts without reconnecting. |
| B10 | Two banks, both with "TESCO £12.40" on the same day | Both counted: £24.80 of spending. |
| B11 | £200 sent from bank 1 to bank 2 | Not spending and not income; or Stash asks. Never counted as £200 spent. |
| B12 | A £240 card payment arrives in a sync | One note: amount, merchant, today's figure. The figure matches "what can I spend today". |
| B13 | A £900 move to own savings arrives | No note. |
| B14 | Three payments over £100 in one sync | One note naming the largest, "and 2 more". |
| B15 | Link a bank whose history has big payments | No note for history. |
| B16 | A big payment arrives at 22:30 local | Nothing until after 08:00. |
| B17 | STOP, wait 31 days, START | Asked to link again; the fake bank shows the old link was revoked once. |
| B18 | "delete my data", DELETE, with two banks | Both banks revoked; the person is gone. |
| B19 | All run 9 switches off: replay the four demo personas (`npm run e2e`) | 0 problems; `out/` identical to before. |

## Report

One file: `stash-assistant/reports/RUN9-TERRA.md` content, pasted as your
final message (do not commit it). A table of every ID with PASS or FAIL, then
each FAIL in full, then anything odd you noticed that no case covers.
