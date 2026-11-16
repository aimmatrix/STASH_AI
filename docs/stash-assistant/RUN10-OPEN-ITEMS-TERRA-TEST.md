# Run 10 open items: live test brief for Terra (Codex `gpt-6.1-terra`)

You test the run 10 open-item fixes (PRs #282 and #283) on the live demo, from the owner's Mac. You do not change product code. You
report what you saw.

- Code under test: branch `feat/stash-assistant-product` at `a08b518f`. `https://stashai-production.up.railway.app/api/health` must show
  version `a08b518fb4de`; if it does not, stop and report BLOCKED.
- Model: Grok. Bank: Plaid sandbox. Switches on: MEDIA, SPLIT, OPEN_CHAT, MULTI_BANK, TYPING, BALANCE, PLAID_SANDBOX_TOOLS, PHOTO_SPLIT,
  PHOTO_WAIT (8 s), CONVO_TOPIC, ACCOUNT_MASK. SCREENSHOT is off. SPLITS_PER_DAY is 20 for this test only.

## Rules

Follow rules 1 to 14 of `docs/stash-assistant/RUN10-TERRA-TEST.md` in `/Users/ammad/Downloads/Projects/STASH_AI-main` (iMessage chat
"Stash Ai Sandbox" only, never "delete my data", RESUME after any pause, no deploys or Railway changes or file edits in any worktree, no
keys printed, your own made-up images, a NEW receipt for every case, judge totals by the change, answer "no" to a question naming a
different shop). If Messages reports `cgWindowNotFound`, run `osascript -e 'tell application "Messages" to activate'` and retry.

Make these images (all made up, today's date, a different shop and total each):
- `receipt-noname2.png`: a receipt with NO shop name anywhere (no logo, no header): 3 items (Eggs £2.40, Rice £5.20, Cheese £6.20), TOTAL £13.80.
- `bank-olive.png`: a banking-app payment detail screen: "Olive Grove", "-£37.40", today, "Card payment".
- `receipt-lidl.png`: LIDL, 3 items, TOTAL £9.30.
- `receipt-coop.png`: CO-OP, 2 items, TOTAL £11.40.
- `receipt-boots.png`: BOOTS, 2 items, TOTAL £8.75.

Before starting, send "what did I spend today" and note the TOTAL. For every case record what you sent, the full reply, the time, PASS or
FAIL; a screenshot for each FAIL.

## Cases

| ID | Do | Expect |
| --- | --- | --- |
| O1 | Send `receipt-noname2.png` with the caption "split this with Jay". Reply "yes". | The read-back has NO shop name, never "Shop" and never "Unknown": "Got your receipt, 3 items. Split £13.80: £6.90 each for you and Jay. Shall I save it?". After "yes": "Got it, £13.80 on shopping…" and the pay message starts "£6.90." TOTAL up by £13.80 once. (Retest: the first run said "Unknown", fixed in #285.) |
| O2 | Send `bank-olive.png` with "split this with Jay". Reply "yes". Then send `bank-olive.png` again with "split this with Jay". | First: "Split £37.40 for Olive Grove: £18.70 each…"; yes saves it. Second: straight away "That one's already split. Say "who owes me" to see it." No question, nothing saved, TOTAL up by £37.40 once only. |
| O3 | ALREADY PASSED (16 Nov 15:25): skip. Send `receipt-lidl.png` with the caption "spent £4 on coffee" (one message). Reply "no". | ONE reply: "Got it, £4 on coffee. … Also got your Lidl receipt, 3 items. Add this £9.30 to today's spending?". After "no", the TOTAL is up by exactly £4 (the coffee), not £13.30. |
| O4 | "spent £3 on tea". Wait 70 s. Send "split this with Jay" and wait for its read-back (about 8 s later: "Split £3 for tea…"). Within 20 s of that read-back, send `receipt-coop.png` alone. Reply "no". | The photo's reply starts "Not the £3 tea, then." and then reads the Co-op receipt with "Split £11.40 for Co-op: £5.70 each for you and Jay. Shall I save it?". Nothing saved. |
| O5 | Send `receipt-boots.png` with "split this with Sam". Reply "no". Then (no photo) "split this with Alex". Then "never mind". Then "split the £8.75 with Alex". Reply "no". | After the "no": "split this with Alex" does NOT offer Boots or £8.75 (it asks how much, or which payment). "split the £8.75 with Alex" DOES give "Split £8.75 for Boots: … Alex…". Nothing saved. |
| O6 | "I want to go to Rome", then "never mind", then "save £500 for it by March". Reply "cancel" to whatever follows. | The goal is NOT named after Rome: Stash asks what it's for. |
| O7 | "I want to go to Dubai", then "June" (Stash asks roughly how much it will cost), then "£20 lunch". Then "undo". | "£20 lunch" is logged as lunch ("Got it, £20 on lunch…"), not a £20 Dubai trip. "undo" removes it. TOTAL back to before. |
| O8 | "split £60 dinner with Jay tonight". Reply "no". | "Split £60 for dinner: £30 each for you and Jay. Shall I save it?". Nothing logged (TOTAL unchanged; never "£60 on split dinner jay"). |
| O9 | WhatsApp (open item C3): only if a WhatsApp chat with Stash already works on this Mac (WhatsApp desktop). Send "what can I spend today", then a NEW made-up receipt photo alone. | A normal answer, then the receipt read and "Add this £X…?" (reply "no"). If no WhatsApp chat with Stash exists: BLOCKED, say why. |
| D1 | Regression: "spent £5 on coffee", "what can I spend today", "how's my week", "split £30 dinner with Jay", "no", "my banks", "what's my balance", "thanks!", "help", "undo" (removes the coffee). | Same kind of answers as before; typing bubble shows while Stash works. |

## Report

Your final message: a table of every ID with PASS, FAIL or BLOCKED; each FAIL in full (sent, reply, time, screenshot path, shortest
steps to repeat); then anything odd no case covers. Do not commit anything.
