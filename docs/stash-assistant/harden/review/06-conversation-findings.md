# Stash Assistant: conversation and product-experience findings (reviewer 06)

Checkout reviewed: `/Users/ammad/Downloads/Projects/stash-wt-abroad/stash-assistant` (bc4b7025). Read-only review. Scope: `src/copy/`, the router and `*Turn.ts` files, the commands people can type, and `web/` plus the HTML in `src/split/page.ts`, `src/server/linkRoutes.ts`.
Paths are relative to `stash-assistant/`. "Confirmed in code" = I read the lines and traced the path; I did not run the server.

Deliberate owner choices I did NOT report as bugs: bare-YES-only to send money (sendMoneyTurn.ts:431), STOP as the carrier-standard full opt-out with CANCEL kept for billing (stop.ts:52), 30-minute life of a bare "1/yes" (router.ts:163, "OWNER QUESTION"), refusing a spend sentence that might not be a spend, no model for money/bank details, UK-only send money, search off/limits, BANK_REQUIRED making Stash bank-only.

Severity count: 6 high, 11 medium, 6 low (23 findings).

---

## HIGH

### UX-1 A "yes" or "1" after 30 minutes gets "Okay. Text help…" and the thing it answered is silently gone
- File: `src/brain/router.ts:163` (OPEN_QUESTION_MS), `:644` (flowSuperseded drops the flow), `:1505-1510` (answerOrStray), `src/copy/afford.ts` `noted()`.
- Wrong: a goal proposal ("1 Yes, start it / 2 Make it smaller / 3 Cancel"), a split read-back ("Shall I save it?"), a leftover offer ("Move the £12 you didn't spend into Italy? 1 Yes 2 Keep it") or a "Is that the £12 Pret from your bank?" question is dropped after 30 minutes with no word. The person who comes back at lunch and replies "yes" gets a generic line and believes it was done.
- Message: goal read-back, wait 31 minutes, send `1` or `yes`.
- Today: `Okay. Text "help" any time to see what I can do.` Nothing saved, nothing says so.
- Fix: when a bare yes/no/number arrives with nothing open AND Stash's last message (or last flow) was a question, reply `That question timed out, so I haven't saved anything. Want me to ask it again?` and, if cheap, re-send the original read-back. Keep 30 minutes (owner decision); only the silence is the defect.
- Confidence: confirmed in code.

### UX-2 During sign-up the link step swallows every message: no help, no "is this safe", no way to say "no bank"
- File: `src/brain/linking.ts:276-293` (`case 'link'`, `case 'reading'`), `src/copy/linking.ts` `linkNudge()`, `readingNudge()`; router.ts:301-303 sends every text to `linkingReply` first.
- Wrong: at the `link` step the only things recognised are a country pick and `LINK`/`again`. Everything else, including "help", "is this safe?", "what is this", "I don't want to link my bank", gets the same nudge, every time. At `reading` every text gets "I'm still reading your transactions" with no timeout and no escape. A photo while linking: "I'll read photos once you're set up. Let's finish that first." (router.ts:299). With `BANK_REQUIRED` off there is still no path to continue without a bank here, and `SCREENSHOT_ENABLED` (made for people with no bank) can never be reached from this step. Only `BANK_REQUIRED` mode adds a help line that mentions STOP and "delete my data" (`bankRequiredHelp`).
- Message: `is this safe` / `can I skip this` / `help`.
- Today: `Tap the link above to connect your bank. If it has stopped working, reply LINK and I'll send a new one.`
- Fix: answer help/safety words at this step (one line each: read-only, you approve at your bank, STOP removes it any time), accept "no bank"/"skip" with the owner's chosen outcome (screenshot route, or an honest "Stash needs a bank to work; reply STOP to leave"), and add a timeout to `reading` ("This is taking longer than usual. I'll text you when it's done; reply LINK if you need a new link").
- Confidence: confirmed in code.

### UX-3 The goal question at sign-up turns any answer that is not "skip" into a goal
- File: `src/brain/linking.ts:299-318` (`case 'goal'`), `SKIP` regex at `:251`.
- Wrong: the step matches only `skip|no|nope|nah|not now|none|later|n…`. Anything else (including "hi", "what can I spend today?", "help", "stop asking me this", a week later after abandoning) sets `step='goal_flow'` and starts a goal named from the text. Because `linkingReply` runs before `route()` (router.ts:301-303), the SIDE_REQUESTS escape in `handleFlow` (router.ts:1781) never gets a chance.
- Message: abandon sign-up at "Is there something you're saving for?", return a week later, text `what can I spend today?`.
- Today (traced): a goal flow starts, so the person is asked something like `How much do you want to save?` for a goal named after their question. The budget they asked for is not shown until they finish or cancel.
- Fix: treat the text as a goal only when `parseRules` says `set_goal`, or it has an amount, or it is a short noun phrase with no question word; otherwise answer it normally and ask the goal question again afterwards ("Still want to set a goal? Reply with something like '£400 for a holiday', or skip"). Also accept "skip it", "stop asking".
- Confidence: confirmed in code (the exact goal name depends on `cleanGoalName`).

### UX-4 The first number a person wants ("what can I spend") arrives only after they answer an optional question, then two more questions follow
- File: `src/brain/linking.ts:344-361` (`continueAfterGoal`), `:367-390` (`finishOnboarding`), `src/copy/linking.ts` `digest()`.
- Wrong: order today after the bank approves: "✅ <bank> approved…" → digest ("Here's your last month…") ending `Is there something you're saving for? …reply skip.` → (their reply) → budget message (the first "you can spend about £X this week") → subscriptions message with `Want a reminder the day before each one? Reply yes or no.` → (reply) → `One thing so I get this right (1 of N):`. First value is the third message after linking and sits behind an optional question. Against `docs/design/PRINCIPLES.md` (one primary action, delete before you add).
- Fix: send the budget in the same turn as the digest (or first), then the goal question last, then at most one more question a day later. Count today: hello → link → (approve) → skip → yes/no → answer ≈ 5 person messages and a web hop before the onboarding is quiet.
- Confidence: confirmed in code.

### UX-5 A bare "cancel" while a question or split ask is open opens the billing flow
- File: `src/brain/router.ts:264` (`billingReply` runs before every flow/question), `src/brain/billingText.ts` (`isBillingText`, `BARE_CANCEL_RE`; `flowOpen` is only `state.flow !== undefined`).
- Wrong: "cancel" is billing unless `state.flow` exists. A "Who are you splitting the £90 with?" question lives in `splitAsk` (router.ts:260), a payee question, "Is that the £12 Pret?", a "What is this £30 payment?" question and the owe "When does Jay need it?" question are not `state.flow`. So "cancel" there is read as "cancel my subscription".
- Message: `split £90 dinner` → (Stash asks who) → `cancel`.
- Today: a person who never paid gets `There's nothing to cancel, you haven't subscribed to Stash.`; a subscriber gets `You can update or cancel your subscription here: <portal link>`. The split question is left open.
- Fix: count an open question or `splitAsk` as `flowOpen`; with an open thing, "cancel" closes it ("OK, dropped that."). Keep the portal only for "cancel my subscription" / "billing".
- Confidence: confirmed in code.

### UX-6 After you say YES to a payment there is no way to say "cancel", and "cancel" or "stop" does the wrong thing
- File: `src/brain/sendMoneyTurn.ts:431-433` (flow cleared before Plaid; the background poll runs), router.ts:264 (billing first), stop.ts:52.
- Wrong: after `YES` the flow is gone and the approval link is out. "cancel" → billing ("nothing to cancel, you haven't subscribed", or the subscription portal). "stop it" → full opt-out (`STOP_TAIL` allows "it"). The person has no reply that tells them the truth: nothing moves unless they approve in their bank, so ignoring the link is the cancel.
- Message: `send £20 to Jay` → `YES` → `cancel` (or `don't send it`).
- Today: `There's nothing to cancel, you haven't subscribed to Stash.` (or the billing link). For `stop it`: `You're opted out. I won't message you again. Text START to turn me back on.`
- Fix: while a send is pending (record exists, status not final), a cancel-ish reply gets `I can't pull the link back, but nothing leaves your account unless you approve it in your bank. Just don't tap it.` Do the same for `don't send it`. Warn on opt-out that a pending approval stays open.
- Confidence: confirmed in code (no pending-send check in billingText.ts or router.ts).

---

## MEDIUM

### UX-7 "ok", "sure", "yes pls", "go ahead" at the payment read-back cancel it with no explanation
- File: `src/brain/sendMoneyTurn.ts:343,431-433`; `src/copy/sendMoney.ts` `CANCELLED`.
- Wrong: only a bare `yes|y|yeah|yea|yep|yup|yes please|yes send it|send it` sends. Anything else ends the flow with `OK, nothing sent.` A person who typed "ok" or "sure" meant yes; they now believe the payment is sent or are confused. The strictness is deliberate; the silence about why is not.
- Fix: for near-yes words ("ok", "sure", "go ahead", "confirm", "do it") keep the flow and reply `To send it I need a plain YES. Reply YES to send £20 to Jay (account ending 7729), or CANCEL.` Everything else (a question, "no") still cancels, but say `Okay, nothing sent. I read that as a no; say "send £20 to Jay" to start again.`
- Confidence: confirmed in code.

### UX-8 STOP kills every split link for good and the confirmation does not say so
- File: `src/brain/stop.ts:73-80` (`endSplitPages`, owner question 139), `src/copy/replies.ts` `optedOut()`; split page `renderSplitGone` (`src/split/page.ts`).
- Wrong: someone owed money texts "stop" meaning "stop the daily texts"; every request page they sent their friends now reads "This link isn't working. It may have ended. Ask the person who sent it for a new one." and START does not bring them back. The only line they got: `You're opted out. I won't message you again. Text START to turn me back on.`
- Fix (keep the decision, add the warning): when open splits exist, `You're opted out. Heads up: your open split links stop working and START won't bring them back. Say "pause" instead if you only want quiet.` Consider asking which they meant when the text is a bare "stop" and splits are open.
- Confidence: confirmed in code.

### UX-9 "help" is a short fixed list that ignores everything built since run 4
- File: `src/copy/replies.ts` `help()`; `src/brain/router.ts:1448` (`case 'help'`).
- Wrong: help lists today's amount, week status, bills, "how did you work that out", log cash, save a goal, daily on/pause, the Sunday recap. It never mentions: linking or adding a bank, balance, splitting a bill, sending money, receipt photos, finding a product, "I owe", "my payees", "undo", "delete my data", BILLING/cancel. A new person is told they can do eight things; the product does about twenty. It is also not flag-aware (it will not mention a feature that is off, which is right, but it also never gains the ones that are on).
- Message: `what can you do` / `help` / `menu`.
- Fix: build help from the switches that are on, grouped, max ~8 lines, with one example each (`send a photo of a receipt`, `split £60 dinner with Jay`, `find me running shoes under £60`, `send £20 to Jay`), and a last line `STOP to stop, "delete my data" to erase, BILLING to manage your plan.`
- Confidence: confirmed in code.

### UX-10 Emoji-only, gibberish and rude messages get a menu of unrelated guesses or an error-sounding line
- File: `src/brain/rules.ts:1083` (empty after `normaliseText` → unknown), `router.ts:1196-1200`, `:1352-1368` (`clarify`), `src/copy/replies.ts` `notSure()`, `didYouMean()`.
- Wrong: `👍`, `😂`-style messages reduce to empty text. With REACTIONS on the person gets a tapback AND the brain answers anyway (reaction.ts says "the brain still answers as normal"): with no model, `I'm not sure what you mean. Try "I spent £12 on lunch" or "what can I spend today".`; with a model, `Did you mean one of these? 1 What you can spend today 2 How your week is going`. For "asdf" or an insult the same menu appears. The menu has no "neither" option; any other text silently drops it (`handleFlow` clarify case).
- Fix: emoji-only/laugh/sticker → no text reply (tapback only) or one friendly line; abuse ("you're useless") → `Sorry I got that wrong. Tell me what you were after, or text help.`; make the clarify menu say `or reply 3 if neither`.
- Confidence: confirmed in code.

### UX-11 HEIC (the default iPhone photo) is refused, with a line that offers no way forward
- File: `src/media/lines.ts` `MEDIA_TYPES_LINE`; `src/server/inbound.ts:509-575`.
- Wrong: `I can read photos of receipts and banking app screens (JPEG, PNG or WebP). I can't open videos, voice notes, PDFs or HEIC photos yet.` iMessage photos from an iPhone are often HEIC; if LoopMessage passes them through, the headline use case (receipt photo) fails for iMessage users. The line tells them what it cannot do, not what to do (the other photo lines at least say "type what it says").
- Fix: confirm what LoopMessage actually delivers (see PHOTO-1 in the matrix); if HEIC arrives, convert it; if not, change the line to `I can't open that kind of file. Try a screenshot of it, or type what it says.`
- Confidence: suspected (depends on the provider); copy gap is confirmed.

### UX-12 "pay Tesco £20" and "send £15 to Uber" are treated as a person and ask for a sort code
- File: `src/brain/sendMoneyTurn.ts:120-126` (`NOT_A_PERSON`), `:142-155` (`readSendSentence`), `src/copy/sendMoney.ts` `askDetails()`.
- Wrong: the not-a-person list holds banks, "rent", "bills", "savings", pronouns, but no shops, utilities, subscriptions or food words. `pay Tesco £20`, `pay lunch £20`, `send £10 to Netflix`, `pay Uber £12` are a payment to a person called Tesco.
- Today: `What's Tesco's sort code, account number and the name on their account?`
- Fix: before asking for details, check the name against the person's bank merchants, known brands and `guessCategory` words; if it looks like a shop say `Tesco isn't someone I can pay. If you spent £20 there, say "spent £20 at Tesco".` Also when both OWE and SEND are on, "pay Jay back £15" goes to SEND (asks for details) while "I need to pay Jay back £15" is an IOU; say which was understood.
- Confidence: confirmed in code.

### UX-13 Payment messages never say where the money comes from, that nothing moves until approval, or that the link expires
- File: `src/copy/sendMoney.ts` `readBack`, `approve`, `notSeen`.
- Today: `Send £20 to Jay Smith (account ending 7729) for dinner? Reply YES and I'll send you a link to approve it in your bank.` then `Tap to approve the £20 to Jay in your bank: <url>`. Good: amount, payee, account ending, next step are all stated. Missing: which of the person's accounts it comes out of, what happens if they do not tap ("nothing is sent"), how long the link lives, and (for a new payee) that Stash will save them for next time.
- Fix: `Tap to approve £20 to Jay Smith in your bank: <url>\nNothing is sent until you approve it. The link works for about N minutes.` and for a new payee add `I'll save Jay for next time.`
- Confidence: confirmed in code (wording); link life unknown.

### UX-14 While paused, only the first text gets an answer
- File: `src/brain/router.ts:646-658`.
- Wrong: the first message after "pause" gets `I'm paused. Text RESUME to start again.`; every later one gets nothing (`pausedNoticeSent`). Someone who texts "help" or "hello?" twice sees a dead phone. Resume works, but a person who forgot the word has no prompt.
- Fix: answer at most once a day (or each time after 6 hours) and include what pause does (`Your Sunday review and reminders are off too`).
- Confidence: confirmed in code.

### UX-15 "delete my data" needs a bare DELETE within 10 minutes; the ask never says so and a late DELETE is read as a normal message
- File: `src/brain/stop.ts:40,225-232`, `src/copy/replies.ts` `deleteAsk()`.
- Today: `This deletes everything Stash knows about you and can't be undone. Reply DELETE to confirm.` After 10 minutes, or if any other text arrives first, `DELETE` falls through to normal routing (clarify menu or "not sure"). The person believes they have asked for deletion; nothing happened and nothing says so.
- Fix: add `(within 10 minutes)` and, when `DELETE` arrives late, `That request timed out. Say "delete my data" again to restart it.`
- Confidence: confirmed in code.

### UX-16 The reminders question at sign-up does not accept "skip" or "later"
- File: `src/brain/linking.ts:253,332-343` (`YES`/`NO` regexes; the goal step accepts skip, this step does not).
- Today: `skip` → `Just reply yes or no: want a reminder the day before each subscription?` repeated until they say yes or no.
- Fix: accept `skip|later|not now|stop asking` as no.
- Confidence: confirmed in code.

### UX-17 Non-English messages (Pidgin, Urdu, French) fall through to an English "not sure" line
- File: `src/brain/rules.ts` (English-only patterns), `router.ts:1190-1200`, `src/copy/replies.ts` `notSure()`.
- Wrong: "how much I fit spend today", "aaj main kitna kharch kar sakta hun", "j'ai dépensé 12 pour le déjeuner" do not match; without a model, `I'm not sure what you mean. Try "I spent £12 on lunch" or "what can I spend today".` Stash has a Nigerian market (Mono, naira), so Pidgin is a likely first language mix. With a model the classifier may recover some; there is no stated language policy.
- Fix: decide and state the policy. Minimum: reply once in plain English that says `I only understand English for now` plus the two examples; add a handful of Pidgin phrases ("how much I fit spend", "I don spend 2000 on food") to the rules if the NG launch is near.
- Confidence: suspected for the model path; confirmed for the rules path.

---

## LOW

### UX-18 `findOff()` says "Try again later" when search is simply not on
- File: `src/copy/find.ts:103-105`. `I can't search shops right now. Try again later.` Same line for "switched off", "no key" and "paused after a provider error". Suggest `I can't search shops yet.` when the switch is off, keep "try later" only for real errors.
- Confidence: confirmed in code.

### UX-19 Same thing, several names
- Examples: "this week's amount", "your week", "weekly budget" (web/onboard.html), "money you can spend", internal "allowance"; payee: "pay-back details" (payee.ts NOT_HERE), "payback details" (security.ts), "bank details", "pay link", "split pages", "request page". Pick one name for each (suggest "weekly amount", "pay-back details", "pay link") and use it in copy/ and web/.
- Confidence: confirmed in code.

### UX-20 "No stress" appears in five copy places
- Files: `src/copy/messages.ts` (over alert ×2, daily reminder, weekly review), `src/copy/replies.ts` (`weekStatus`). Fine once; repeated across a bad week it reads as scripted. Vary or drop it after the first use that week.
- Confidence: confirmed in code.

### UX-21 Split page: "I've paid" cannot be taken back, and a page with no pay details is a dead end for the payer
- File: `src/split/page.ts` (`renderSplitPerson`, `fallbackBlock`). After one tap the view says `Thanks, <name>` with no "wrong person / tapped by mistake". If the asker has not saved pay details the payer sees only `Ask <asker> how they'd like to be paid.` and has no way to reach them from the page. Add `Not you? Back to everyone` and, for the no-details case, a line telling the payer the asker has been asked (or let the asker be nudged).
- Confidence: confirmed in code.

### UX-22 Page details
- Copy buttons are 2.5rem (40px) tall (`web/split.css:153`), under the 44px target used elsewhere. Link/billing result pages say "Head back to iMessage" but have no button that opens the chat. `web/onboard.html` (simulator-only) labels step 1's button "Link your bank" but step 2 is "pick a demo person", and carries "Prototype: bank data is made up." The consent checkbox text "Send my messages on WhatsApp" is only right until the channel radio changes it (check `web/onboard.js`).
- Confidence: confirmed in code (css/html); the onboard label behaviour is suspected.

### UX-23 Messages longer than ~4 lines
- `src/copy/linking.ts` `digest()` (up to 6 lines + the question), weekly review (`LIMITS.weekly_review`), `goalConfirm` with the "too tight" options (5 lines), `whichAccount` list, find results (3 options × name/price/shop/date/link). Not wrong, but the digest is the heaviest first message a new person gets. See UX-4.
- Confidence: confirmed in code.

---

## Checked and fine (so the owner knows what not to worry about)
- Confirmation wording for a new payee and a saved payee states amount, name, account ending and the next step (sendMoney.ts `readBack`).
- Failures at the bank are honest: `That payment to Jay didn't go through. Nothing was sent.`, and an unknown outcome is never "sent" or "nothing sent" (`notSeen`).
- STOP, START, pause/RESUME, CANCEL/BILLING, "delete my data" are each one message, work from every state, and are reversible except delete (which is confirmed). STOP and delete are answered before the trial and bank gate.
- Split pages: one filled button, 44px+ rows, expired/wrong/busy states all exist and say nothing about anyone (`renderSplitGone`, `renderSplitBusy`, `renderSplitRefused`); link pages have expired, not-ready, too-many-banks, "already linked", and retry states (`linkRoutes.ts`).
- Over-budget and decline tone is kind and gives a next step (`overAlert`, `afford`: "It's your call").
