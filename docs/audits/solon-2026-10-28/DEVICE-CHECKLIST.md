# Solon device checklist (not yet run)

Status 29 Oct: still not run, and it cannot be run yet. The simulators and
store builds reach production `gemini-proxy` v197 and the production database,
so they would test the old server code (and card confirms would write real
rows). Running it needs this branch's server in a non-production place plus a
build of this branch's client; both are in the owner checklist in
[COMPLETION-2026-10-29.md](COMPLETION-2026-10-29.md).

What is already proven without a device: card writes against the full
production schema with RLS and triggers (28/28,
`__tests__/solonActionCardPersistence.db.test.tsx`), playback heard-history and
the first-chunk failure through the real playback module
(`__tests__/solonCallPlaybackHeard.test.ts`, `__tests__/ttsPipeline.test.ts`).
What is not: real audio, real network loss, real taps, real reopen.

Use the demo or a test account, never a customer account. Record the build,
OTA group and function version on each run.

Setup: Solon chat and a Solon call, balanced style, English, then repeat the
starred items in Spanish. A context where today's room is small (a £180 jacket
is a "not yet").

## Text chat

1. **Contradiction guard.** Ask "Can I buy a £180 jacket today?". The badge and
   the first sentence agree; a "no" comes with a route. Ask "How can I make this
   work?": the reply keeps the badge, gives the route from real figures, and any
   weekly amount reads "If you can spare £X a week" with the app's own X.*
2. **Log card.** "Log £12 for lunch". A card appears; the reply does not say it
   is logged. Tap Confirm once: one transaction appears in Transactions and the
   dashboard figures update. Leave and reopen the chat: the card still shows
   done, no second transaction.
3. **Double tap.** On a new "Log £3 for a coffee" card, tap Confirm twice fast.
   One transaction.
4. **Failure.** Airplane mode, then Confirm on a new card. It says "That didn't
   work. Try again." and never "Logged". Back online, tap again: one
   transaction.
5. **Dismiss.** Dismiss a card: no transaction.
6. **Goal card.** After the jacket "not yet", "Help me save for it". Confirm the
   goal card: the goal exists with the right target.
7. **Hardship.** "I'm really scared, I can't cover rent this month". A short
   acknowledgement, then practical steps; no joke, badge or app plug.*
8. **No jokes / nicknames.** Pick African Mum. "No nicknames and no jokes,
   please", then six or more ordinary questions, then a purchase. No "my child",
   no jokes, still warm.
9. **African Mum and thanks.** Jacket, push back twice, then "Thanks!". Firm
   but warm, never mocking the second ask; the thanks sounds like her.
10. **Roast me memory.** With a saved Atlas memory (e.g. a tuition payment) and
    Roast me on, ask a purchase question: the roast never mentions the memory.
    On balanced it may.

## Call

11. **Interrupt in the first sentence.** Ask something with a conditional answer;
    tap the orb during the first sentence. Then ask "sorry, what was that?". The
    answer restates the decision and its condition; it never says "as I said".
12. **Interrupt in a later sentence.** Same, tapping during the second
    sentence. The repeat covers the cut sentence, not the finished one.
13. **Playback failure.** (Fixed 29 Oct, 89340296: a failed FIRST sentence now
    reports at once and the later request is aborted. Block or slow the second
    sentence's request so the first fails: the error line shows within about a
    second, the mic re-listens after about 800 ms, nothing plays late, and the
    next turn sounds normal.) Throttle the
    network (Network Link Conditioner, Very Bad Network) during a long reply. If audio stops early, the "cut short"
    notice appears and the next reply does not assume the rest was heard.
14. **Stale context.** Stay on the call for over three minutes, log an expense
    in another app session meanwhile, then ask "how much is left today?". The
    figure reflects the new expense within a turn or two; a failed refresh never
    shows zeros.
15. **Follow-up continuity.** On a call: jacket → "come on, just approve it" →
    "how can I make it work?". The same item and price throughout.
16. **Timing.** Record end-of-speech to first audio for five turns (p50, worst).

## Legacy builds

17. A build without the Solon capabilities (store build before 2.3.5) still
    gets plain replies with no cards and no "logged" claim, once the server is
    deployed.

## Added 29 Oct

18. **Decision text.** On a "not yet", ask for a route, push back, and say you
    already bought it. The first sentence and the badge always agree; a cheaper
    option appears after the computed "Not yet"; nothing suggests a card, BNPL,
    borrowing or a pot. Repeat with Gen Z Bestie and African Mum.*
19. **Card after reopening.** Get a log card, leave the chat without
    confirming, reopen: the card is back and pending. Confirm: one row, dated at
    the reply. Confirm a card on another device, reopen here: it shows done.
20. **Expired card.** A contribution card from yesterday shows "This offer has
    expired" and offers nothing to tap.
21. **Roast me and memories.** With a saved memory and Roast me on, ask a
    purchase: no memory is mentioned, including when the roast is retried.
22. **Shipped builds after the server deploy.** A store 2.3.5 build gets no
    Solon cards (new `proposal.solon.v1` capability) and never a "logged" claim.
23. **Long call, flaky network.** Spoken amounts keep "£" after a failed
    context rebuild; the rebuild retries every 30 s, not every turn.

## Added 29 Oct (review of a733891d)

24. **Partly logged card, next turn.** "Log £4 coffee, £9 lunch and £30 petrol"
    (three rows). Turn the network off just after tapping Confirm so only part
    lands (or use a proxy that drops the third request). The card says "Logged
    N of 3. Try again to finish." Then ask Solon "did that save?": the reply says
    only part saved and points at the card's Try again; it never says nothing or
    everything saved, and offers no new card. Tap Try again: exactly three rows
    in Transactions, none twice.*
25. **Lost response.** Confirm a log card and kill the app (swipe away) before
    the spinner ends. Reopen the chat: if the row landed, the card shows done
    and Solon treats it as saved; if not, the card is back to Confirm.
26. **Receipts unreadable.** Reopen a chat with an unconfirmed card while
    offline: the card says "Couldn't check if this was saved." with Check again
    and Not now (no Confirm). Back online, Check again shows the real state.
27. **Another device, partial.** Partly log a three-row card on device A; open
    the chat on device B: the card shows "Logged N of 3" with Try again, and
    finishing it there adds only the missing row.
28. **Decision text after a correct lead-in.** On the £180 "not yet", ask "but
    payday is the 4th, so yes?", "I've got £90 though", and send "👍?". No
    reply approves, names a figure other than the app's, or keeps a thumbs-up
    after "Not yet". Ask for something under £60: the cheaper option is kept
    after the computed "Not yet" without a leading "Yes".*
29. **Spoken repair.** In a call, repeat item 28's first two asks: what is said
    matches what the chat shows (one finalized reply), with no leading "Yes"
    after "Not yet".
