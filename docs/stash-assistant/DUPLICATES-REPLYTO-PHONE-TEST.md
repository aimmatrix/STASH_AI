# Phone test: duplicate texts, duplicate replies, inline replies and tapbacks

Branch `feat/ahr-transport` (transport quality push). Run from a real iPhone in the Messages app, texting the deployed demo Stash on
iMessage. Steps 13–14 need a phone on the WhatsApp sandbox. Ask the operator to set `LOOP_SHAPE_LOG=1` for the run; it logs the keys and
ids of every inline-reply and tapback webhook (never the words) so the real payload shape can be checked afterwards (step 16).

Before you start: you are signed up, your bank is linked, and you have texted Stash in the last hour. Allow about 25 minutes. After each
step, wait for Stash's answer before the next step unless the step says otherwise. Write down the time of each step.

| # | Do this | Expect | It is a FAIL if |
|---|---------|--------|-----------------|
| 1 | Send `how much can I spend today?`. Wait for the answer. | One answer with today's figure. | No answer, or two. |
| 2 | Type `how much can I spend today` and send it **twice in a row, as fast as you can** (send, then send the same again within 5 seconds). | ONE answer. | Two answers. |
| 3 | Wait one full minute. Send `how much can I spend today?` once. | An answer again (the same words as before are fine). You asked again on purpose, so it must answer. | No answer. |
| 4 | Send `spent £3 on a test coffee` twice within 5 seconds. Then send `what did I spend today?`. | One "Got it, £3…" answer. The spending list shows the £3 coffee **once**. | Two "Got it" answers, or the coffee is counted twice. |
| 5 | Send `undo`. | Stash takes the £3 coffee back off. | Anything else. |
| 6 | Send two DIFFERENT questions quickly, within 3 seconds: first a slow one, `is it a good idea to buy a new phone this month?`, then `how much can I spend today?`. | Two answers, in the order you asked. The first answer arrives after your second text, so it is an **inline reply** attached to your first question (a "1 Reply" link under it and a curved line in the thread). The second answer is a normal message. | One question is not answered, the answers come in the wrong order, or the second (newest) answer is shown as an inline reply. (If the first answer came before you sent the second text, it is correctly a normal message: try again faster.) |
| 7 | Send one ordinary question, wait for the answer. | A normal message, NOT an inline reply. | The answer is attached as an inline reply even though you sent nothing else. |
| 8 | Best with a set-up question waiting (it starts "One thing so I get this right" and lists 1, 2, 3). Send one unrelated text first, `how much can I spend today?`, and wait for the answer. Then **long-press the numbered set-up question → Reply**, and reply `1`. (No set-up question waiting: send `split £30 dinner with Jay` and inline-reply `1` to the read-back it sends, with nothing in between.) | Your `1` answers THAT question (the confirmation matches option 1 of the question you replied to). | The `1` is ignored, answers a different question, or gets "I'm not sure what that's for". |
| 9 | Long-press a Stash message that asked a yes/no or numbered question you have ALREADY answered (asked today, after this version went live: older messages carry no record of what they asked) → Reply → `yes`. | One line: "That question has closed, so I haven't used that answer…". Nothing else changes. | Stash acts on the `yes` (logs, sends, saves, changes anything). |
| 10 | Long-press any ordinary Stash answer (one with a figure) → Reply → `what does that mean?` | The answer is about that message (it explains that figure). | The answer is about a different, newer message. |
| 11 | Put a 👍 tapback (long-press → thumbs up) on Stash's latest message. | **Nothing comes back.** No reply. | Stash replies or acts on the tapback. |
| 12 | Get Stash to ask a yes/no question (e.g. step 8's question again, or `split £10 lunch with Jay` on a split). Put a ❤️ tapback on it, then wait 30 seconds. | Nothing happens. The question is still waiting: reply `no` (or the cancel option) to close it. A tapback is never a "yes". | The tapback is taken as a yes (something is confirmed, saved or sent). |
| 13 | WhatsApp: send `how much can I spend today?` twice within 5 seconds. | ONE answer. | Two answers. |
| 14 | WhatsApp: long-press (or swipe right on) Stash's last answer → Reply → `what does that mean?` | The answer is about the message you quoted. | It is about another message, or there is no answer. |
| 15 | Quickly send `hi` on iMessage, then `hi` on WhatsApp (within 5 seconds). | Two answers, one on each app (the same words on the other app are not a duplicate). | One of them is never answered. |
| 16 | Operator only, after the run: search the server log for `duplicate text dropped`, `not sent, the same words`, `imessage tapback` and `loopmessage shape:`. | Steps 2, 4 and 13 each show one `duplicate text dropped` line; step 11 and 12 show `imessage tapback … recorded`; every inline reply (6, 8, 9, 10) has a `loopmessage shape:` line with `thread.keys=[…]` naming `initial_message_id`. No line contains the words you typed. | A line shows your message words, a tapback says `no stored message matched` (then LoopMessage's `message_id` on reactions is NOT Stash's message id: report it), or a `thread without a readable message id` line appears (report its keys). |

Notes for the tester

- "Within 5 seconds": the duplicate window is 30 seconds after your first text, and any time while Stash is still working on it. After 30
  seconds (and Stash answered) the same words are answered again on purpose.
- The duplicate-REPLY guard is not something you can trigger by hand; steps 3 and 13 check it never blocks an answer you asked for twice.
- If step 8 fails, note whether the question you replied to was the newest question Stash had asked. LoopMessage only tells Stash the
  FIRST message of a reply thread: replying inside an existing thread (one that already shows "1 Reply") may not count. Reply to a
  message that has no replies yet.
