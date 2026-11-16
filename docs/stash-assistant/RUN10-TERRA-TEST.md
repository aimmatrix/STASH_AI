# Run 10 test brief for Terra (Codex `gpt-6.1-terra`)

You test what run 10 built (`BUILD-LOOP-RESUME-7.md`, same folder) on the
live demo, from the owner's Mac. You do not change product code. You report
what you saw.

- Code under test: branch `feat/stash-assistant-product` at `62542e39`
  (PRs #274–#281), live on the demo since 16 Nov 2026 11:05 UTC.
- Live demo: `https://stashai-production.up.railway.app` (`/api/health`
  must show version `62542e3990c5`). Model: Grok. Bank: Plaid sandbox.
- Switches on: `PHOTO_SPLIT_ENABLED`, `PHOTO_WAIT_ENABLED` (8 s wait),
  `CONVO_TOPIC_ENABLED`, plus MEDIA, SPLIT, OPEN_CHAT, MULTI_BANK, TYPING,
  BALANCE, PLAID_SANDBOX_TOOLS. `SCREENSHOT_ENABLED` is OFF.

## Rules

1. Message only the Stash demo number, from the owner's own Messages app
   (iMessage) on this Mac. Never message anyone else. WhatsApp only if the
   Stash WhatsApp chat already works; otherwise skip it and say so.
2. Never send "delete my data" or DELETE.
3. After any PAUSE test, send RESUME and confirm Stash answers again.
4. Do not deploy, change Railway variables, push, or edit files in any
   worktree. If a case needs a switch changed, mark it BLOCKED and move on.
5. Never print or paste a key.
6. Pictures: make your own test images on this Mac (for example an HTML page
   rendered to PNG with Safari's screenshot, or Preview). Make:
   - `receipt.png`: a shop receipt, "TESCO", 3 items (Milk £1.45, Bread
     £1.20, Pasta £12.55), TOTAL £15.20, today's date.
   - `bank-one.png`: a banking-app payment detail screen: "Nando's",
     "-£42.00", today's date, "Card payment".
   - `bank-many.png`: a banking-app list with three payments today: Nando's
     -£42.00, Uber -£12.40, Pret -£6.85, and one payment in: "Salary +£1,850".
   Never use a real person's receipt or bank screen.
7. Timing matters in Part A: "within 5 s" means send the text within 5
   seconds of the photo. "Wait for the reply" means wait until Stash answers
   (up to 30 s; the photo wait alone is 8 s).
8. For every case record: what you sent, the full reply text, the time, and
   PASS or FAIL. A screenshot for each FAIL, with the shortest steps that
   repeat it.
9. Judge wording too: one or two short sentences, plain, kind, at most one
   question, a correct £ figure. A wrong amount, a payment counted twice, or
   a lost message is always a FAIL.
10. Before Part A, send "what did I spend today" and note the list and
    total. Re-check it where a case says "spend list".

11. Lessons from the first live run (16 Nov, 10:40): a receipt Stash has
    already saved is answered "I already have your Tesco receipt" (that is
    correct). So use a DIFFERENT receipt for every A case: change the shop,
    the items, the total and the time (e.g. receipt-a2.png TESCO £15.20,
    receipt-a3.png SAINSBURY'S £23.40, receipt-a4.png BOOTS £8.75, ...).
12. The Plaid sandbox account is full of generated purchases, so "what did I
    spend today" shows only the 12 largest plus "+ N more". Judge spend-list
    cases by the TOTAL changing by the expected amount (note it before and
    after), not by the line being visible. B6 is confounded by other sandbox
    payments landing: report the change, judge only gross errors.
13. If Stash asks "Is this the £X <other shop> payment already in your
    spending?" naming a DIFFERENT shop than the picture, answer "no" (that
    question is the safe behaviour; "yes" links the split to that payment).
14. iMessage often delivers your typed words BEFORE a photo sent just before
    them. Note the order replies arrive in.

## Part A: photos with context (switches PHOTO_SPLIT, PHOTO_WAIT)

| ID | Do | Expect |
| --- | --- | --- |
| A1 | Send `receipt.png` alone. Wait for the reply. | About 8 s later, one reply reading the Tesco receipt and asking "Add this £15.20 to today's spending?" (or the tax question). Answer "no". |
| A2 | Send `receipt.png`, then within 5 s "split this with Jay". | ONE reply (not two): the receipt read with a split read-back, "£15.20 … £7.60 each for you and Jay … Shall I save it?". Reply "yes". Spend list: £15.20 Tesco once. |
| A3 | Send `receipt.png` alone, wait for "Add this £15.20…?", then "split it with Sam". | The split read-back for THIS receipt (£15.20, £7.60 each), not a different payment. Reply "no". Nothing saved: spend list unchanged. |
| A4 | Send "split this with Alex", then within 30 s `receipt.png` alone. | The receipt is read and split with Alex in one read-back. Reply "no". |
| A5 | Send `bank-one.png` with the caption "split this with Sam" (text in the same message). | A split read-back for Nando's £42.00, £21 each. Reply "yes". Spend list: £42 Nando's once. Then send the same picture again with "split this with Sam": Stash says it's already split, or asks; never a second £42. |
| A6 | Send `bank-many.png` with the caption "split this with Jay". | "Which one: …?" naming two payments out (never the salary). Answer "£12.40". The read-back is Uber £12.40, £6.20 each. Reply "no". |
| A7 | Send `bank-many.png` with "split the Pret with Jay". | Read-back for Pret £6.85. Reply "no". |
| A8 | Send `receipt.png`, then within 5 s "pause". | First the receipt question, then "Paused…". Then send "what can I spend today": answer as normal or no proactive change. Send RESUME, confirm Stash answers again. Note the order of the two replies. |
| A9 | Send `receipt.png`, then within 5 s "spent £4 on coffee". | One reply that handles both the receipt and the coffee, or the receipt with the £4 named. Nothing logged twice. Answer any question with "no". |
| A10 | Send a non-receipt photo (anything: a mug), then within 5 s "split this with Jay". | A short line that it couldn't read a bill, plus the split question ("How much was it?") in the same reply. Reply "never mind". |

## Part B: Plaid transfers (always on)

Needs a Plaid sandbox bank linked as `user_transactions_dynamic`. Send "my
banks" first. If no Plaid test bank is linked: "add a bank", pick Royal Bank of
Plaid, username `user_transactions_dynamic`, any password.

| ID | Do | Expect |
| --- | --- | --- |
| B1 | "sandbox transfers" | A reply listing 6 test payments. |
| B2 | Wait 2 minutes, then "what did I spend today" | The list shows £12.50 Tesco and the £25 payment (as "Bank transfer", not the person's name). It does NOT show the £50 own-account move or the £40 "MONZO TOPUP OWN ACCOUNT". The total matches the list. |
| B3 | "did I send money to anyone this week" | Names the £25 payment as money to a person; does not call the Monzo top-up or the own move "sent to someone". No full surname is invented. |
| B4 | "did anyone pay me this week" | Mentions the £30 in (from a person), not counted as income or spending. |
| B5 | "how much have I moved between my own accounts" | The £50 and the £40 Monzo top-up as own moves; no figure counted as spending. |
| B6 | "what can I spend today" before and after B1 | The figure drops by about £37.50 (Tesco + the £25), never by the own moves. Note both figures. |

## Part C: follow-ups (switch CONVO_TOPIC)

| ID | Do | Expect |
| --- | --- | --- |
| C1 | "I want to go to Dubai" | Asks when (or a related question). |
| C2 | "in March" | Asks roughly how much it will cost. It must still be about Dubai. |
| C3 | "about £1000" | An answer about the Dubai trip with a weekly figure (not "I haven't counted £1,000 as spending"). Maybe one offer to make it a goal. Nothing logged: spend list unchanged. Reply "no" to any goal offer. |
| C4 | "can I afford it" | Answers about the £1,000 Dubai trip, with a figure; does not ask what "it" is. |
| C5 | "what about £800 instead" | Same answer with £800. |
| C6 | "spent £8 on lunch" | Logs £8 lunch (one line). Spend list shows it once. |
| C7 | "and if I went in June" | Answers about Dubai in June. |
| C8 | "never mind" | Short line. Then "about £1000": NOT taken as the trip (no Dubai in the reply). Answer anything with "no". |
| C9 | New: "im thinking of going to paris", "next month", then send `receipt.png` alone, wait for "Add this £15.20…?", then "around £600" | The £600 is the Paris trip's cost (reply names it), AND the receipt question is asked again. Then "no". Nothing logged. |
| C10 | "I want to buy a new phone", then "save £500 for it by March" | The goal flow starts ("… £500 by … a week …?"). Reply "no". |
| C11 | Cleanup: "undo" after C6 | The £8 lunch is removed. |

## Part D: nothing else broke

| ID | Do | Expect |
| --- | --- | --- |
| D1 | Ten everyday messages: "spent £5 on coffee", "what can I spend today", "how's my week", "split £30 dinner with Jay", "no", "my banks", "what's my balance", "thanks!", "help", "undo" (after the coffee) | Same kind of answers as before run 10. Note any change. Typing bubble shows while Stash works. |

## Report

Paste as your final message (do not commit it): a table of every ID with
PASS, FAIL or BLOCKED, then each FAIL in full (sent, reply, time,
screenshot path, steps), then anything odd no case covers.
