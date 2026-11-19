# Phone test: duplicate texts, duplicate replies, inline replies and tapbacks

Branch `feat/ahr-transport-fix3` (transport quality push, after the third review: nothing is ever re-sent), with the duplicate rule as
changed on 19 Nov 2026 (PR #357, `src/server/dedupe.ts` rule 6: a text typed again AFTER you have seen Stash's answer is answered). Run from a real iPhone in the Messages app, texting the deployed demo Stash on
iMessage. Steps 13–14 need a phone on the WhatsApp sandbox. Ask the operator to set `LOOP_SHAPE_LOG=1` for the run; it logs the keys and
ids of every inline-reply and tapback webhook (never the words) so the real payload shape can be checked afterwards (step 18).

Before you start: you are signed up, your bank is linked, and you have texted Stash in the last hour. Allow about 25 minutes. After each
step, wait for Stash's answer before the next step unless the step says otherwise. Write down the time of each step. Step 16 needs a
set-up question waiting; do it when one comes up.

| # | Do this | Expect | It is a FAIL if |
|---|---------|--------|-----------------|
| 1 | Send `how much can I spend today?`. Wait for the answer. | One answer with today's figure. | No answer, or two. |
| 2 | Type `how much can I spend today` and send it **twice in a row, as fast as you can** (send, then send the same again within 5 seconds; the second usually goes while Stash is still typing). | ONE answer. (A copy sent while Stash is still working on the first waits for it, then is dropped.) | Two answers. |
| 3 | Wait one full minute. Send `how much can I spend today?` once. | An answer again (the same words as before are fine). You asked again on purpose, so it must answer. | No answer. |
| 3b | Send `how much can I spend today?` and wait until the answer is on your screen. Count to five, then send exactly the same again (well inside 30 seconds of the first). | An answer again. Once Stash's answer has reached you and been there 3 seconds, the same words again are a new text. | No answer (the old rule dropped it as a copy). |
| 4 | Send `spent £3 on a test coffee` twice within 5 seconds. Then send `spent £4 on a test taxi`. Then send `what did I spend today?`. | One "Got it, £3…" answer, then one for the taxi. The spending list shows the £3 coffee **once** and the taxi once, coffee first. | Two "Got it" answers for the coffee, the coffee counted twice, or the taxi missing. |
| 4b | Send `undo` (takes the taxi back off), then continue with step 5. | Stash takes the £4 taxi back off. | Anything else. |
| 5 | Send `undo` once its answer has been on your screen for a few seconds (well inside 30 seconds of step 4b). | Stash takes the £3 coffee back off: a second "undo" straight after the first goes one step further back. | Nothing comes back (the second `undo` dropped as a copy), or anything else changes. |
| 6 | Send two DIFFERENT questions quickly, within 3 seconds: first a slow one, `is it a good idea to buy a new phone this month?`, then `how much can I spend today?`. | Two answers, in the order you asked. The first answer arrives after your second text, so it is an **inline reply** attached to your first question (a "1 Reply" link under it and a curved line in the thread). The second answer is a normal message. | One question is not answered, the answers come in the wrong order, or the second (newest) answer is shown as an inline reply. (If the first answer came before you sent the second text, it is correctly a normal message: try again faster.) |
| 7 | Send one ordinary question, wait for the answer. | A normal message, NOT an inline reply. | The answer is attached as an inline reply even though you sent nothing else. |
| 8 | Best with a set-up question waiting (it starts "One thing so I get this right" and lists 1, 2, 3). Send one unrelated text first, `how much can I spend today?`, and wait for the answer. Then **long-press the numbered set-up question → Reply**, and reply `1`. Reply to a message that shows no "Reply" link yet: a reply typed INSIDE an existing reply thread is read as a plain message (LoopMessage only names the first message of a thread). (No set-up question waiting: send `split £30 dinner with Jay` and inline-reply `1` to the read-back it sends, with nothing in between.) | Your `1` answers THAT question (the confirmation matches option 1 of the question you replied to). | The `1` is ignored, answers a different question, or gets "I'm not sure what that's for". |
| 9 | Long-press a Stash message that asked a yes/no or numbered question you have ALREADY answered (asked today, after this version went live: older messages carry no record of what they asked) → Reply → `yes`. | One line: "That question has closed, so I haven't used that answer…". Nothing else changes. | Stash acts on the `yes` (logs, sends, saves, changes anything). |
| 10 | Long-press any ordinary Stash answer (one with a figure) → Reply → `what does that mean?` | The answer is about that message (it explains that figure). | The answer is about a different, newer message. |
| 11 | Put a 👍 tapback (long-press → thumbs up) on Stash's latest message. | **Nothing comes back.** No reply. | Stash replies or acts on the tapback. |
| 12 | Get Stash to ask a yes/no question (e.g. step 8's question again, or `split £10 lunch with Jay` on a split). Put a ❤️ tapback on it, then wait 30 seconds. | Nothing happens. The question is still waiting: reply `no` (or the cancel option) to close it. A tapback is never a "yes". | The tapback is taken as a yes (something is confirmed, saved or sent). |
| 13 | WhatsApp: send `how much can I spend today?` twice within 5 seconds. | ONE answer. | Two answers. |
| 14 | WhatsApp: long-press (or swipe right on) Stash's last answer → Reply → `what does that mean?` | The answer is about the message you quoted. | It is about another message, or there is no answer. |
| 15 | Quickly send `hi` on iMessage, then `hi` on WhatsApp (within 5 seconds). | Two answers, one on each app (the same words on the other app are not a duplicate). | One of them is never answered. |
| 16 | With a set-up question waiting that says "(1 of 2)" (or more), tap `1` and send it **twice as fast as you can**. | ONE answer: the first question is answered and the NEXT question is asked, still waiting. Answer it with `2` (or the right option): it takes your `2`. | The second `1` is taken as the answer to the next question (you hadn't seen it when you tapped). |
| 17 | Send `split £30 dinner with Jay` and wait for the read-back that asks you to confirm. Do NOT answer it: long-press an OLDER ordinary Stash answer (one with a figure, from before the split) → Reply → `yes`. | One line: "I haven't used that: you replied to a different message, not the question I'm waiting on…". The split is still waiting: reply `no` (or cancel) to close it. | The split is confirmed or saved by that `yes`, or the line says "my latest message" asks something. |
| 18 | Operator only, after the run: search the server log for `duplicate text dropped`, `not sent, the same words`, `imessage tapback` and `loopmessage shape:`. | Steps 2, 4, 13 and 16 each show one `duplicate text dropped` line; step 11 and 12 show `imessage tapback … recorded`; every inline reply (6, 8, 9, 10, 17) has a `loopmessage shape:` line with `thread.keys=[…]` naming `initial_message_id`. No line contains the words you typed. | A line shows your message words, a tapback says `no stored message matched` (then LoopMessage's `message_id` on reactions is NOT Stash's message id: report it), or a `thread without a readable message id` line appears (report its keys). |

Notes for the tester

- The rule (as in `src/server/dedupe.ts` today). The same text as your text just before is DROPPED (no answer, nothing logged) only
  when ALL hold:
  - Stash's turn for the first one worked (saved what it did);
  - the copy came while Stash was still working on the first (then it waits for it, and is dropped once that turn worked), OR it came
    within 30 seconds of the first AND you had not yet seen Stash's answer: no answer had reached your phone (the provider accepted it)
    at least 3 seconds before the copy. Once every message Stash sent since your first text has reached you and the newest has been there
    3 seconds, the same words again are a new text (a retyped `undo`, `yes` or question is answered);
  - Stash had not DELIVERED you a message that asks something (a question, a numbered menu, a next step) at least 3 seconds before the
    copy (a plain statement in between, like "Your bank synced", does not count on its own; neither does a question still being sent or
    one Apple/WhatsApp refused);
  - it is not STOP, START, HELP, DELETE, a crisis text or NOT ME;
  - and the first did not end with a "try again" line ("Something went wrong… try that again", "I couldn't reach the shops just now. Try
    again in a bit."). Anything else runs as a new text.
  A true double delivery is still dropped: the provider's own retry carries the same message id and is dropped at the door
  (`replayGuard.ts`), and a double tap or a phone posting twice lands while Stash is still working or before its answer has reached you.
- What that means for you, plainly: (i) if Stash's answer to your first text failed to reach you (or is still on its way), sending the
  same text again within 30 seconds gets NOTHING; after 30 seconds it is answered like any new text (a spend sent again after 30 seconds
  is logged again). Once the answer has reached you, the same text again is answered (a spend typed again is logged again). Nothing is
  ever logged twice by a double tap, and an old answer is never sent again. (ii) Words that went into a photo's turn (a split
  text and the photo after it) count as used: the same words again within 30 seconds are dropped. (iii) The check runs in one server
  process (the demo runs one); see below.
- After a "try again" line, sending the same text again runs at once (you are retrying). You cannot cause one by hand reliably; if you
  see one, retry and check you get an answer.
- The same words typed twice INSIDE one reply thread are compared like two plain texts: a double tap there is answered once.
- The duplicate check runs in one server process (the demo runs one). If the service is ever scaled to two or more, step 2 can give two
  answers; report it.
- The duplicate-REPLY guard is not something you can trigger by hand; steps 3 and 13 check it never blocks an answer you asked for twice.
- If step 8 fails, note whether the question you replied to was the newest question Stash had asked. LoopMessage only tells Stash the
  FIRST message of a reply thread: a reply inside an existing thread (one that already shows "1 Reply") is read as a plain message, not
  as an answer to that message. Reply to a message that has no replies yet.
- Step 17 needs the split read-back to have been sent after this version went live (older questions carry no record of what they
  asked; an inline `yes` next to one of those is read as a plain `yes`).
