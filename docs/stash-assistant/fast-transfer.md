# Fast transfer (20 Nov 2026)

Owner's demo chat: "Send Muhammad test £30 from Monzo" got `To pay Muhammad, say "send £30 to Muhammad"`. The details then took
three more texts. "Send Muhammad usman £30" at the confirm step cancelled the payment, so the payee was never saved. "My Papee's"
listed nothing.

Target: a saved payee in 2–3 texts, a new payee in 5 at most, whatever the wording.

## Text budget (what the tests in `stash-assistant/test/fastTransfer.spec.ts` hold)

| Situation | Texts to the approval link |
|---|---|
| Saved payee: "send £30 to Muhammad" -> yes | 2 |
| Saved payee, no amount: "pay Muhammad" -> "30" -> yes | 3 |
| New payee, all in one: "send £30 to Muhammad Usman 20-10-30 13426532" -> yes | 2 |
| New payee, full name in the send: "send £30 to Muhammad Usman" -> "20-10-30 13426532" -> yes | 3 |
| New payee, first name only: send -> numbers -> full name -> yes | 4 |
| No name or amount: "send £30" -> "Muhammad" -> details with name -> yes | 4 |

## What changed

- **One tolerant reader** (`src/brain/sendRead.ts` `readSendAny`). It strips lead words ("can you", "ok", "i want to") and filler
  ("test", "please", "now", "mate"). It reads "give/wire/bung" as send. It keeps "from Monzo" / "from my Barclays account" aside as
  the bank they pay from: the confirm message shows it, and the link message says "Pick Monzo when it asks for your bank". It also pulls
  out bank details typed in the same text. The result must still pass the strict `readSendSentence`, otherwise the text is read as before.
- **Saved payees match how people say them** (`matchPayees`): the saved name, the name on the account, the first name alone, or a
  one-letter typo of a first name with 5+ letters. If more than one account matches, "Which …?" lists them. The confirm message always
  shows the holder, bank and last 4 digits.
- **Ask only for what's missing.** A full name in the send ("Muhammad Usman") is used as the account name. A lower-case name with the
  numbers is read. A name sent on its own is kept, and only the numbers are asked for. Each good piece is kept.
- **Confirm step.** These all count as yes: "ok", "sure", "go ahead", "do it", "confirm", "yes please mate", "yes and save them", 👍, ✅,
  and the send said again ("Send Muhammad usman £30"). A yes said as a question ("ok?", "yes 🤔") is still asked once for a plain YES.
  Any way-out word ("ok cancel", "yes wait no") is never a yes. A new amount ("make it £40", "yes but £10", "send Muhammad £45") is read
  back again instead of cancelling. A send to someone else ends this one and starts that one. No reply says "say … to start again" any more.
- **Saving payees.** "save them" at the confirm step saves now and keeps the confirm open. "add a payee", "add Jay as a payee",
  "save Jay Smith 40-47-84 31927729" save without paying (no Plaid call until the first payment). "save them" right after a save says
  it is already saved. The NOT ME notice and the new-payee limits apply as before.
- **"send £30"** with no name asks "Who do you want to send £30 to?". The next text, if it is just a name, carries on.
- **"my papees", "my payee's", "payess"** list payees.

## Unchanged safety

- Money moves only when the person approves it in their own bank.
- Nothing is created at Plaid before the yes.
- Limits are unchanged: per payment, per day, new payee, and lookalike names.
- Details are sealed and scrubbed from the inbox, and never reach a model.
- STOP and NOT ME work as before.

## Terra live test (20 Nov 2026, 22:40 UTC, demo @e443d9f6)

25 texts over iMessage. Passed: the owner's wording in 2 texts, "pay muhammad" -> amount -> read-back, "make it £3", "ok cancel",
a typo with 👍, a new payee by first name in 4 texts (saved at the YES), "add a payee", "send £1" -> who -> "sure" in 3 texts, a switch
to another person at the read-back. Fixed after it:
- "Tester" was stripped as filler, so "Terra Tester" became "Terra" and the name was asked again. Filler never holds a word that is
  also a surname now.
- A save repeated itself ("Saved Jo Bloggs …" then "I've saved Jo Bloggs …"): the saved line is followed by "Not you? Reply NOT ME." only.
- Cancelling "add a payee" said "OK, nothing sent."; it says "OK, nothing saved." now.

## Any order, the name taken as given (owner, 20 Nov 2026, 23:17 UTC)

"I want to transfer to Ammad usman for £1" was read as a plan, and "Transfer £1 to Ammad usman" still asked for "the name on their
account". Now:
- The tolerant reader also takes the name before the amount ("transfer to Ammad usman for £1", "send to jay £5"), "make a transfer to",
  "into … account", "for me", "I'm sending", the verb last ("Ammad usman £1 transfer please"), and amounts in words ("a pound", "a fiver",
  "twenty quid"). "can i" / "i'm gonna" / "help me" lead words.
- A full name in the send is the name on the account: only "What's Ammad Usman's sort code and account number?" is asked. One word
  ("transfer £1 to ammad") still asks for the name on the account, the one case where it does not add up.
- "I want to transfer to ammad usman" (no amount) asks how much.
- The router no longer rewrites a send it can read ("Transfer £1 to Ammad Usman from Monzo" kept the full name).
- Unchanged: "uber £12 transfer", "netflix £10 payment", "I'm paying £20 for parking", "pay rent for £600", "transferred £20 to jay" are
  not sends.

## One step fewer for a saved person (owner, 2 Dec 2026; `SEND_QUICK_ENABLED=1`)

"When I select, create the payment link, don't ask again if I am sure. We just have to make sure they can see and read the name on the
payment link." With the switch on:
- One saved account under the name: "send Juju £20" is ONE text. The reply is the approval link.
- Several: "Which Juju?" lists them; the number (or bank, or last four) picked sends the link at once.
- The link names who it pays, since no read-back came first: "Tap to approve the £20 to Juju Smith (Barclays account ending 6532) in
  your bank: … Nothing is sent until you approve it there. Not the right person? Just ignore the link." The thread keeps the nickname.
- A time still ahead ("tomorrow at 11am") is booked at once; the "Booked." line names the account the same way.
- A "yes" out of habit after the link: "No need to reply. Just tap the link to approve it in your bank."
- Kept with their read-back and YES: someone new (the typed details are only checked there), a name found only by a typo ("muhamad"),
  and "Pay with Stash".
- Every limit (per payment, per day, new payee) is checked before anything is set up, as at a YES. A link that is never approved still
  counts toward the day's payments, as any link does.
- Code: `brain/sendMoneyTurn.ts` `toSaved`; tests: `stash-assistant/test/sendQuick.spec.ts`. Switch unset: exactly as before.
