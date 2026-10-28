# Solon device checklist (not yet run)

Status 28 Oct late: still not run. Simulators reach production gemini-proxy
v197 and the production database, so they cannot exercise this branch's server
code. That needs a non-production deploy, or an authorized one. Card writes are
now proven against the real SQL in a throwaway database
(`__tests__/solonActionCardPersistence.db.test.tsx`), not on a device.

Everything here was checked only offline (unit, integration and source tests).
Run it on a compatible release device before any OTA, with the server changes
deployed to a non-production function or after a deploy is authorized. Use the
demo or a test account, never a customer account. Note the build, OTA group and
function version on each run.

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
13. **Playback failure.** (Known, 28 Oct late: if the FIRST sentence fails while
    the second is still synthesizing, the call stays silent until that request
    returns, up to 30 s, before the error and re-listen. Time it.) Throttle the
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
