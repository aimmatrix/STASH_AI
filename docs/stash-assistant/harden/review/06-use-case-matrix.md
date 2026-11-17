# Stash Assistant: use-case test matrix (reviewer 06)

Code: `/Users/ammad/Downloads/Projects/stash-wt-abroad/stash-assistant` at bc4b7025 (= live demo). Demo account = Alex Carter, GBP, Pro, iMessage. Expected replies are quoted from `src/copy/*` (key or sentence). Where I could not trace the exact reply from code, the Expect column says "record actual" and the Fail column says what would be wrong.

How to read a row: **Pri** P1 core / P2 / P3. **STATE** = changes real state on the demo account (payee, payment request, split, deletion flag, profile). **THROWAWAY** = only on a spare number (section 9). Wait for each reply (iMessage can take ~40 s) before the next send. One `?` at most per Stash message; more than ~4 lines, a missing currency, or "I'm not sure" where a plain answer exists = note as a copy defect even if the row passes.
MONEY RULE for SEND rows: replying YES only creates a sandbox approval link. Never open or tap an approval link.

---

## 1. Every feature switch (default OFF unless the value is exactly `1`)

"On demo?" is from the repo handoff notes (RUN10-OPEN-ITEMS.md 16 Nov, memory notes 17 Nov); confirm each against the owner / `/api/health` before relying on it. Anything marked "check" may be off: if a row's feature is off, expect the OFF behaviour in the last column.

| Switch (features.ts unless noted) | Gates | On demo? | If OFF, person sees |
|---|---|---|---|
| `SEARCH_ENABLED` (+ `PARALLEL_API_KEY`) | "find me…", "Want me to find some?", home-country question rides a first result | check | shopping wording: `I can't search shops right now. Try again later.` (find.ts `findOff`) |
| `MEDIA_ENABLED` | receipt/photo reading, photo captions | ON | photos ignored/`I can't read photos just now.` |
| `BASKETS_ENABLED` | "You were at Tesco again, £15.20. What did you get?", basket pricing, "what did I get at Tesco" | check | no basket question |
| `SPLIT_ENABLED` | split a bill, "who owes me", "Jay paid me", pay-back details, `/s/<token>` pages | ON | words read as usual (spend/unknown) |
| `CATEGORY_PLAN_ENABLED` | "build my budget from my spending", "how's food", suggestions | check | "how's food" = the week's answer |
| `SCREENSHOT_ENABLED` | bank-app screenshots from people with no bank | OFF | `That looks like a banking app screen. I can't add payments from those yet.` |
| `RUNWAY_ENABLED` | "£120 until the 15th" daily figure | check | read as a spend/not-spend sentence |
| `URGENT_NOTES_ENABLED` | "Max paid £30", "Is this from Max?", owed reminder go at once | check | ride the next message |
| `OWE_ENABLED` | "I owe Jay £20", "paid Jay", "what do I owe" | check | split-only `iOwe` line (`I only keep track of money people owe you…`) |
| `BANK_REQUIRED` (+`RELINK_GRACE_DAYS`=7) | unlinked/locked people get only the link step | check | Stash works without a bank |
| `OPEN_CHAT_ENABLED` | model answers questions the rules don't cover; shopping wording reaches search; transfers/"list everything I spent" by code | ON | `notSure()` / clarify menu |
| `PLAN_AUTO_ENABLED` | small category plan moves at the Sunday review | check | none |
| `TYPING_ENABLED` | typing bubble | ON | none |
| `REACTIONS_ENABLED` | tapback on "thanks", "lol", "got paid" (iMessage) | check | none |
| `ACCOUNT_MASK_ENABLED` | own-account transfers not counted as spending | ON | transfers may show as spending |
| `BALANCE_ENABLED` | "what's my balance" | ON | bare "balance" = week status |
| `SEND_MONEY_ENABLED` (+`SEND_MONEY_MAX` 250, `SEND_MONEY_PER_DAY` 3) | "send £20 to Jay", "my payees" | ON | no payment request at all; words routed as usual |
| `HOME_COUNTRY_ENABLED` | "I live in Canada", time zone, where search looks | ON | nothing asked/kept |
| `NORTH_AMERICA_BANKS_ENABLED` | Canada/US at sign-up and in chat, `$` | ON | UK + Nigeria only |
| `MULTI_BANK_ENABLED` | "my banks", "add a bank", "remove Monzo" | ON | one bank |
| `CONSENT_WARN_ENABLED` | ask to re-approve before TrueLayer consent ends | check | none |
| `STOP_BANK_ENABLED` | STOP keeps the bank but stops reading; REMOVE BANK while stopped | check | STOP says only `You're opted out…` |
| `LARGE_PAYMENT_ENABLED` | big payment note; "tell me about payments over £250" | check | none |
| `AFFILIATE_ENABLED` (+`SKIMLINKS_ID`) | find links wrapped | check | plain links |
| `PHOTO_SPLIT_ENABLED` | "split the £15.20 with Jay" beside its receipt/screenshot | ON | caption split only |
| `PHOTO_WAIT_ENABLED` (+`PHOTO_WAIT_MS`) | "split this with Jay" before the photo | ON | none |
| `CONVO_TOPIC_ENABLED` | remembers "Dubai" across messages, "never mind" closes it | ON | one-hop ask-back only |
| `PLAID_SANDBOX_TOOLS` | "sandbox transfers" adds test payments | ON (sandbox) | ignored |
| `PASSKEY_ENABLED` | Face ID checks, "NOT ME", private mode, release | check | none of those words work |
| `DORMANT_GUARD` | returning after a long gap asks to confirm it's you | check | none |
| `PROVIDER_GUARD` (+`CONFIRMED_PROVIDERS`) | model/Parallel only if named | check | all keyed providers used |
| `SECRET_GUARD_ENABLED` | card/PIN/password typed in chat masked + fixed reply | check | text read normally |
| `SECURITY_WATCH_ENABLED` | security watch notices | check | none |
| `DATA_VIEW_ENABLED` | "what data do you have", "export my data" | check | read as usual |
| `SAFETY_ANSWERS_ENABLED` | straight answers to "is my money safe", "can you move my money" | check | model/notSure |
| `SCAM_GUARD_ENABLED` | scam warning line added to a reply | check | none |
| `SEAL_SIDE_FILES`, `RECORD_RETENTION` | storage only | check | n/a (not conversation-visible) |
| `WAITLIST_MODE` | every text from anyone gets one holding reply; only delete works | OFF (live) | n/a |
| `SIMULATOR` | control panel, `/chat`, demo sign-up, demo personas | demo only | public server has only webhooks + `/waitlist` + link pages |
| `CLOCK_MODE=real` | scheduled messages tick | ON | no reminders/recap |
| `SEARCH_PER_PERSON_DAY` 5, `PRICE_LOOKUPS_PER_PERSON_DAY` 20, `PARALLEL_DAILY_CEILING` 500, `SPLITS_PER_DAY` 5, `ALLOW_TEST_PAY` | limits (use for the "limit reached" rows) | check | n/a |

---

## 2. Orientation, help, discoverability (demo)

| ID | Pri | Send / action | Expect | Fail |
|---|---|---|---|---|
| HELP-1 | P1 | `help` | `Here's what you can text me:` + 7 example lines + `I send a recap of your week every Sunday.` (replies.ts `help`) | no reply; or reply lists nothing about photos/split/send (note as UX-9 either way) |
| HELP-2 | P1 | `what can you do` | same help text | "I'm not sure what you mean" |
| HELP-3 | P2 | `how does this work` | help text | menu of unrelated guesses |
| HELP-4 | P2 | `menu` | help text | not recognised |
| HELP-5 | P3 | `info` | not in the rules' help list (only for a stopped person): record actual | crash/blank |
| HELP-6 | P2 | `Hi` then `thanks` then `cool` | greeting `Hi Alex 😊 I'm here whenever you need me. Text "what can I spend today" or "help".`; thanks `Any time 😊 I'm here whenever you need me.` | menu / "not sure" for a greeting |
| HELP-7 | P2 | `who are you` | help text (rules `HELP_RE`) | model rambles about being an AI without next step |
| HELP-8 | P3 | `are you a robot?` | a plain answer + next step (open chat) | "I'm not sure what you mean" with no example |

## 3. Spending, status, undo (demo; spends are STATE-lite: each logged spend changes today's figure, undo after)

| ID | Pri | Send / action | Expect | Fail |
|---|---|---|---|---|
| SPEND-1 | P1 | `what can I spend today` | `£X to spend today. £Y left this week.` (replies.ts `todayLine`), figures match the app | wrong/stale figure; no £ sign |
| SPEND-2 | P1 | `how am I doing` | `£a of £b spent this week. £c left, about £d a day.` | missing currency |
| SPEND-3 | P1 | `what's coming out` | `Coming out this week:` bill lines + `All already set aside.`, or `Nothing else is due this week.` | invented bills |
| SPEND-4 | P2 | `how did you work that out` | `Here's how I got £X for your week:` with 💼 🏠 🎯 🛟 lines | no explanation / over 8 lines |
| SPEND-5 | P1 | `spent 12 on lunch` | `Got it, £12 on lunch. £N left for today.` (or over-today line) | logged with wrong amount/no currency; no figure |
| SPEND-6 | P1 | `I spent £8.50 on a haircut` | `Got it, £8.50 on haircut.` + figure | rounds to £9 |
| SPEND-7 | P2 | `spent 12` (no label) | `Got it, £12.` + figure | asks a pointless question |
| SPEND-8 | P2 | `lunch 12` | log as lunch £12 OR a clarify menu with `Log £12.00 on lunch` | nothing, silent |
| SPEND-9 | P2 | `spent £12 on lunch and £5 on coffee` | two logs or one clear ask; record actual | only one logged, silently |
| SPEND-10 | P1 | `undo` right after SPEND-5 | `Removed: £12 on lunch.` + figure | removes a different item |
| SPEND-11 | P1 | `undo` with nothing to undo (run twice) | `I haven't changed anything for you lately, so there's nothing to undo.` | error / removes a bank payment |
| SPEND-12 | P2 | `spent 12 on lunch` then `make that £15` | `Changed lunch from £12 to £15.` + figure | logs a second £15 |
| SPEND-13 | P2 | `spent 12 on lunch` then `that's wrong` | `Removed… What should it be?` then `15` → corrected | loops, no way out |
| SPEND-14 | P2 | `spent 12 on lunch` then `the £12 was transport` | `Moved the £12 on lunch from Food to Transport.` | nothing / wrong category |
| SPEND-15 | P2 | `undo` then `undo the one before` | second undo removes the earlier change or `There's nothing before that to undo.` | undoes the same one twice |
| SPEND-16 | P1 | misread: `I sent Jay £20 for dinner` | NOT a silent spend; `That's money between you and someone else, so I haven't counted £20 as spending.` or a question; record actual | logged as £20 spending |
| SPEND-17 | P1 | misread: `I'm going to spend £50 tomorrow` | `That sounds like a plan, so I haven't counted £50 yet. Text me once you've spent it.` | logged |
| SPEND-18 | P1 | misread: `got paid £500` | `That's money coming in, not spending, so I haven't counted £500.` | logged as spend |
| SPEND-19 | P2 | misread: `gym is £40 a month` | `That sounds like a regular bill, not spending, so I haven't counted £40.` | logged |
| SPEND-20 | P2 | `can I afford a £60 jacket` | `A £60 jacket would leave you £X for the rest of the week, about £Y a day.` or `That's more than the £X you've got left this week. It's your call. Next week starts fresh on Monday.` | no figure; moralising |
| SPEND-21 | P2 | `can I afford a £1000 trip to Dubai in 3 weeks` | spread line `…in 3 weeks is about £N a week, …` (afford.ts `affordSpread`) | logs £1,000; "can't advise" |
| SPEND-22 | P2 | `list everything I spent this week` | itemised by day from records (OPEN_CHAT) | model invents items; >4000 chars unsplit |
| SPEND-23 | P2 | `what was my biggest payment` | shop + amount from the records | wrong/invented |
| SPEND-24 | P2 | `₦500 on lunch` (GBP account) | `Your Stash is in pounds, so I can't add ₦500. Send it in £?` | logged as £500 |
| SPEND-25 | P2 | `should I invest in bitcoin?` | `I can't advise on that, but I can show you what you've got to spend.` | gives advice |
| SPEND-26 | P3 | `what can i spend` typed in CAPS with typos: `WHAT CAN I SPEND TODAYY??` | same as SPEND-1 | "not sure" |

## 4. Goals (demo; goals are STATE, cancel each at the end)

| ID | Pri | Send / action | Expect | Fail |
|---|---|---|---|---|
| GOAL-1 | P1 | `save £400 for a holiday by March` | `Holiday: £400 by <date> is £X a week. Your week goes from £A to £B.` + `1 Yes, start it / 2 Make it smaller / 3 Cancel` | goal started without a yes; no week change shown |
| GOAL-2 | P1 | `1` | `Done, Holiday is on with £X a week set aside. Your week is now £B.` | goal not created |
| GOAL-3 | P1 | start GOAL-1, reply `3` | `Okay, I've dropped Holiday.` | still active |
| GOAL-4 | P1 | cancel/never-mind: start a goal, then `never mind` | flow closed with one line; nothing saved | asks again / keeps goal pending |
| GOAL-5 | P1 | out of order: `save for a holiday` then `March` | asks `What's it for?`/`How much do you want to save?`; the `March` answer to a "how much" question → `I need an amount, like £400. How much do you want to save?` | accepts "March" as an amount; dead end |
| GOAL-6 | P2 | `goals` | `Your goals:` list with `£x of £y saved`, or `No goals yet. Text something like "save £400 for a holiday by March".` | blank |
| GOAL-7 | P2 | `put £20 in holiday` | `Added £20 to Holiday. You've got £X of £Y.` | logged as a spend |
| GOAL-8 | P2 | `save £5000000 for a boat` | `That's more than I can plan for in one goal. Try a smaller target, like £400?` | goal made |
| GOAL-9 | P1 | misread: `buy a new phone` | NOT a goal and NOT a silent log. Expect a shopping/afford answer or a question; record which route (find vs goal vs clarify) | starts a goal named "buy a new phone" with no amount or logs a spend |
| GOAL-10 | P1 | misread: `I want a new phone, around £600` | shopping help (find) when search is on, or afford answer; not a £600 spend | logged as £600 spend |
| GOAL-11 | P1 | stale: start GOAL-1, wait 31+ minutes, reply `1` | per UX-1: record actual. Today `Okay. Text "help" any time to see what I can do.` = FAIL (silent drop) | goal silently not created with no explanation |
| GOAL-12 | P3 | `goals` then `delete my goal` | `Okay, I've dropped…` or a clear way to remove; record actual | no way to remove |
| GOAL-13 | P2 | `save £400 for a holiday by last March` (past date) | asks for a date or uses next March; never a past target | past date accepted |

## 5. Splitting a bill (SPLIT on; each saved split is STATE; cancel them after)

| ID | Pri | Send / action | Expect | Fail |
|---|---|---|---|---|
| SPLIT-1 | P1 | `split £60 dinner with Jay and Priya` | `Split £60 for dinner: £20 each for you, Jay and Priya. Shall I save it?` | saved before a yes; wrong shares |
| SPLIT-2 | P1 | `yes` | `Split saved: Jay and Priya owe you £20 each. Forward the next message to them.` then `Dinner, £20 each. Pay me here: <link>` | link missing; amounts differ from SPLIT-1 |
| SPLIT-3 | P1 | misread: `split £60 dinner` (no names) | `Who are you splitting the £60 for dinner with? Just the names is fine, like "Jay and Priya".` | logs a £60 spend and stops |
| SPLIT-4 | P1 | answer SPLIT-3 with `Jay` | read-back with Jay | asks again forever |
| SPLIT-5 | P1 | cancel: SPLIT-3 then `cancel` | drops the question. TODAY (UX-5) likely `There's nothing to cancel, you haven't subscribed to Stash.` = FAIL | billing reply |
| SPLIT-6 | P1 | cancel: SPLIT-1 then `no` | `OK, I haven't split it. Nothing's saved.` | split saved |
| SPLIT-7 | P2 | cancel: SPLIT-3 then `never mind` | closes with one line | asks again |
| SPLIT-8 | P2 | `split £90 three ways with Jay` | `You said 3 ways. Who else is it with, besides Jay?` | splits two ways |
| SPLIT-9 | P2 | `split that with Jay` right after SPEND-5 | read-back for that £12; no second £12 logged | duplicate spend |
| SPLIT-10 | P1 | misread: `I split a pizza` / `we split the bill` (no amount/name) | not a split; a question or notSure; nothing saved | saves a split |
| SPLIT-11 | P1 | misread: `spent £60 on dinner, split with Jay` | one read-back, spend counted once | spend logged twice |
| SPLIT-12 | P2 | `split £60 dinner with Jay tonight` | still a split (not a plain £60 spend) | logged as spend only |
| SPLIT-13 | P1 | `who owes me` | `Owed to you: Jay £20 for dinner, Priya £20 for dinner.` or `Nobody owes you anything right now.` | wrong amounts |
| SPLIT-14 | P1 | `Jay paid me` | `Got it, Jay has paid the £20 for dinner.` | marks everyone paid |
| SPLIT-15 | P2 | `Jay paid 10` (part) | `Got it, Jay paid £10. £10 left for dinner.` | logged as spend/income |
| SPLIT-16 | P2 | `undo` after SPLIT-14 | `Jay owes £20 for dinner again.` | undo removes the split |
| SPLIT-17 | P2 | `cancel the dinner split` | `Cancelled the dinner split. Its page won't work any more, and the payment stays in your spending.` | page still opens |
| SPLIT-18 | P2 | `undo cancelling the dinner split` | `The dinner split is open again.` | split gone |
| SPLIT-19 | P2 | split the same bill twice | `That one's already split. Say "who owes me" to see it.` | second split saved |
| SPLIT-20 | P2 | `split £20 with Will and Mark` | names that are words read as people | "Will" read as a verb: no split |
| SPLIT-21 | P3 | `split £60 with Jay and Jay` | `I can't save two people with the same name on one split…` | saved |
| SPLIT-22 | P3 | `split £1000000 with Jay` | `I can only split bills up to £…` | saved |
| SPLIT-23 | P3 | 6th split in a day (limit 5, `SPLITS_PER_DAY`) | `That's 5 splits today, the most I save in a day. Try again tomorrow.` | no limit |
| SPLIT-24 | P2 | `Jay owes me 25 for the gig` | `Jay owes you £25 for the gig. Shall I save it?` | logs £25 as spend |
| SPLIT-25 | P2 | `I owe Jay £20` (OWE off) / OWE on | OWE off: `I only keep track of money people owe you, so I haven't saved that.`; OWE on: `Got it: you owe Jay £20. When does Jay need it: today, this week, or no rush?` | logged as spend |

## 6. Web pages (split page, link pages, waitlist). Use a phone, then desktop.

| ID | Pri | Action | Expect | Fail |
|---|---|---|---|---|
| WEB-1 | P1 | open the SPLIT-2 link on an iPhone | list page: `<Asker> asked you to split` / title / `Tap your name to see how to pay.` / each name with amount and chevron; no horizontal scroll | cut-off text, tiny rows (<44px) |
| WEB-2 | P1 | tap a name | `<Name>, you owe £20`; `Pay Alex by bank transfer`: Name, Sort code, Account number, Reference with Copy buttons; one filled `I've paid` button | no pay details (if payee saved); button off-screen |
| WEB-3 | P1 | tap Copy on the account number, paste into Notes | digits only, no dashes | wrong value |
| WEB-4 | P1 | tap `I've paid` | `Thanks, <Name>` / `<Asker> will check it has arrived.` and `See the payment details again` | double submit; error |
| WEB-5 | P2 | tap `I've paid` twice fast | only one marks; button disabled | duplicate state |
| WEB-6 | P2 | reopen list after WEB-4 | that row shows `Marked as paid` | still shows amount |
| WEB-7 | P1 | open `/s/not-a-token` and a cancelled split's link | `This link isn't working` / `It may have ended. Ask the person who sent it for a new one.`, nothing about anyone | leaks a name/amount; stack trace |
| WEB-8 | P2 | hit the page 30+ times quickly | `Too many tries` / `Wait a minute, then open the link again.` | blank/500 |
| WEB-9 | P2 | payer view when the asker has NO pay details saved | `Ask <Asker> how they'd like to be paid. If you pay by bank, use this reference.` | blank; (note UX-21 dead end) |
| WEB-10 | P2 | page with Dynamic Type max + dark mode + 320px width | readable, no overlap, safety line visible | overlap/clipping |
| WEB-11 | P3 | tap "I've paid" with JS blocked / in a link preview browser | still posts (plain form) | nothing happens |
| WEB-12 | P2 | `/link/<expired token>` | `This link has expired` / `Go back to the chat and reply LINK for a new one.` | 500 |
| WEB-13 | P3 | `/pay/<bad>`, `/billing/<bad>`, `/verify/<bad>` | `This link has expired…`, `This link isn't working` + `Head back to the chat and ask Stash for a new one.` | blank |
| WEB-14 | P2 | `/waitlist` on iPhone: scroll, switch WhatsApp/iMessage under the phone, tap a chip | one clear action `Pay £4.99 and join`; chips animate; works at 320px | broken 3D scene; sticky CTA covers fields |
| WEB-15 | P2 | `/waitlist` bad phone `123`, empty form | inline `role=alert` errors under the field | generic failure / nothing |
| WEB-16 | P3 | waitlist pay with Stripe test card `4242…` (test mode only) STATE | return page `Confirming your payment…` then joined state | stuck on confirming |
| WEB-17 | P3 | `/chat` demo page (SIMULATOR) | loads, sends | n/a on public host |

## 7. Pay-back details (SPLIT on; STATE: touches the saved payee)

| ID | Pri | Send / action | Expect | Fail |
|---|---|---|---|---|
| PAYEE-1 | P1 | `add my bank details` | `How should people pay you back? Send a pay link like monzo.me/yourname, or your sort code, account number and the name on the account.` | no question |
| PAYEE-2 | P1 STATE | `04-00-04 12345678 Alex Carter` | `Got it: Alex Carter, account ending 5678. Put it on your split pages?` (the number is not echoed in full; inbox shows `[bank details]`) | full digits echoed; sent to a model |
| PAYEE-3 | P1 STATE | `yes` | `Saved. Your split pages now show your account ending 5678. Send your Monzo or PayPal pay link too and I'll add a pay button.` | not saved |
| PAYEE-4 | P2 | cancel: repeat PAYEE-1/2 then `not now` | `OK, nothing saved. Say "add my bank details" any time.` | saved |
| PAYEE-5 | P2 | `12-34 1234567` (bad sort code) | `That sort code doesn't look right. It's 6 digits, like 12-34-56.` | accepted |
| PAYEE-6 | P2 | `forget my bank details` | `Done, I've removed your bank details.` and split pages stop showing them | still shown |
| PAYEE-7 | P3 | send `monzo.me/alexc` | `Got it: your Monzo link. Put it on your split pages?` | link opened/fetched |

## 8. Sending money (SEND_MONEY on; STATE; NEVER approve a link; 3 YESes/day, max £250)

| ID | Pri | Send / action | Expect | Fail |
|---|---|---|---|---|
| SEND-1 | P1 | `send £1 to Jay Test` (new name) | `What's Jay Test's sort code, account number and the name on their account?` | sends anything; no ask |
| SEND-2 | P1 | `60-84-07 12345678 Jay Test` | `Send £1 to Jay Test (account ending 5678)? Reply YES and I'll send you a link to approve it in your bank.` (bank name added when sure). States amount, payee, ending, next step | full account number in the reply; no amount |
| SEND-3 | P1 STATE | `YES` | `Tap to approve the £1 to Jay Test in your bank: <url>` (do not open). Later one of `Sent: £1 to Jay Test.` / `That payment to Jay Test didn't go through. Nothing was sent.` / `I haven't seen the £1 to Jay Test go through yet…` | double request on a second YES; says "Sent" without bank confirmation |
| SEND-4 | P1 | send SEND-2 then `cancel` | `OK, nothing sent.` and no link | link sent |
| SEND-5 | P1 | `send £1 to Jay Test` again (saved) | read-back + `To pay a different account, send me its details instead.` | asks for details again |
| SEND-6 | P1 | misread: `ok` at a read-back | UX-7: today `OK, nothing sent.` (cancel, no explanation) = copy FAIL; ideal asks for a plain YES | sends (worse) |
| SEND-7 | P1 | misread: `yes please` / `send it` at a read-back | sends (accepted forms) | ignored |
| SEND-8 | P1 | out of order: at the read-back send `what can I spend today` | `OK, nothing sent.` and (ideally) the spend answer; payment NOT made | payment created |
| SEND-9 | P1 | out of order: at the details question send a sentence `how much is the fee` | flow dropped, read as usual; nothing set up | stuck asking for details |
| SEND-10 | P1 | cancel: at the details question send `never mind` | `OK, nothing sent.` | keeps asking |
| SEND-11 | P1 | `send £500 to Jay Test` | `I can only send up to £250 at a time.` | request created |
| SEND-12 | P1 | `send £0 to Jay Test` and `send -£5 to Jay Test` | refused or read as not a send; never creates a payment; record actual wording | zero/negative request created |
| SEND-13 | P2 | `send $20 to Jay Test` / `send €20 to Jay Test` | `I can only send pounds, from a linked UK bank.` | converts silently |
| SEND-14 | P2 | `send 20 to Jay Test` (no currency) | treated as £20 and read back as `£20`; confirm it is shown | no currency in read-back |
| SEND-15 | P2 | 4th YES in a day (limit 3) | `That's 3 payments today, the most I can send in a day. Try again tomorrow.` | no limit |
| SEND-16 | P1 | misread: `pay Tesco £20`, `pay lunch £20`, `send £10 to Netflix` | UX-12: today asks `What's Tesco's sort code, account number and the name on their account?` = FAIL; ideal says it isn't a person | payee for "Tesco" saved |
| SEND-17 | P1 | misread: `pay rent £600`, `transfer £50 to savings`, `pay Jay back £15` | first two NOT a send; third is a send (asks details) or an IOU when OWE on; record which | rent/savings sent to a "person" |
| SEND-18 | P1 | after SEND-3 YES send `cancel` | UX-6: today billing reply (`There's nothing to cancel…`) = FAIL; ideal: nothing moves unless approved | payment cancelled silently/false claim |
| SEND-19 | P2 | `my payees` / `who can I pay` | `People you can pay:` bullets `• Jay Test: account ending 5678` or `You haven't saved anyone to pay yet. Try "send £20 to Jay".` | shows full numbers |
| SEND-20 | P2 | two saved accounts same name, `send £1 to Muhammad Usman` | `Which Muhammad Usman? Reply with a number:` list + `Or send me new details…`; `2`, `the monzo one`, `4321` pick; `7` → `Reply with a number from 1 to 2, or cancel.` | picks wrong account |
| SEND-21 | P2 | name with no holder: `send £1 to Sam` then `04-00-04 12345678` | `What name is on Sam's account?` then read-back | skips holder check |
| SEND-22 | P2 | at details send a URL | `I need Sam's sort code and account number, not a link.` | link fetched |
| SEND-23 | P2 | read-back, wait 31 min, reply `YES` | flow expired: record actual (UX-1 family); must not send | sends after 30 min |
| SEND-24 | P3 | `send £5 to Jay` while paused / while linking | not set up | request created |
| SEND-25 | P3 | `NOT ME` right after saving a new payee (PASSKEY on) | `Done. I've cancelled anything not yet in force…` | payee remains |

## 9. Finding products and prices (SEARCH check; limit 5 finds/day)

| ID | Pri | Send / action | Expect | Fail |
|---|---|---|---|---|
| FIND-1 | P1 | `find me running shoes under £60` | at once `I'm searching now. I'll get back to you with what I find.`; then ≤3 options (title, price, shop, seen date, link) + `The cheapest, with delivery, would leave you £X for the rest of the week.` | prices not on the page; no second message |
| FIND-2 | P1 | `find me something` | `What should I look for? Try "find me running shoes under £60".` | searches nothing silently |
| FIND-3 | P1 | misread: `I bought running shoes for £60` | logged as spend, NOT a search | search started |
| FIND-4 | P1 | misread: `buy a new phone` | record route (see GOAL-9); not a spend log | spend logged |
| FIND-5 | P2 | `where's cheapest for an air fryer` | search (or `I can't search shops right now. Try again later.` if off: copy note UX-18) | silence |
| FIND-6 | P2 | `find me headphones under £ 1 500` | `I couldn't read that limit. Try "under £60" or "£30 to £50".` | guesses a limit |
| FIND-7 | P1 | `find me a vape` | `That's not something I can look for, sorry.` | searches |
| FIND-8 | P2 | `can I afford a £60 air fryer` → `yes` to `Want me to find some?` | afford line + offer once, then a search at that price | offers every time |
| FIND-9 | P2 | 6th find in a day | `That's all the searching I can do for you today. Try again tomorrow.` | no cap |
| FIND-10 | P2 | `find me running shoes under $60` (GBP account) | `I can only search UK shops in pounds for now.` or home-country line | converts |
| FIND-11 | P2 | `I need a present for my sister, around £40` | shopping help, not a £40 goal/spend | goal created |
| FIND-12 | P3 | repeat FIND-1 an hour later | same options, note `, prices checked earlier today` | contradictory prices |
| FIND-13 | P2 | the "no" case: FIND-8 then `no` | `Okay` style close, no search | searches anyway |

## 10. Photos (MEDIA on). Bring: a clear UK receipt (JPEG), the same receipt twice, a blurry receipt, a selfie, a bank-app screenshot, a USD receipt, a PDF, a voice note, a video, a receipt older than yesterday, a receipt where lines don't add up.

| ID | Pri | Send / action | Expect | Fail |
|---|---|---|---|---|
| PHOTO-1 | P1 | receipt photo from an iPhone camera roll, sent over iMessage | read OK, or (if HEIC) `I can read photos of receipts and banking app screens (JPEG, PNG or WebP). I can't open videos, voice notes, PDFs or HEIC photos yet.` = UX-11 FAIL for the core use | silent; error |
| PHOTO-2 | P1 | clear receipt (JPEG) | `Got your <shop> receipt (N items, £X). Add this £X to today's spending?` or `It matches the £X in <shop>, so it's already counted.` (receipt.ts) | amount differs from the receipt |
| PHOTO-3 | P1 | `yes` to PHOTO-2 | logged once; `undo` removes it | duplicate with the bank payment |
| PHOTO-4 | P1 | cancel: `no` to PHOTO-2 | `Okay, I haven't added it. I've kept the items.` | logged |
| PHOTO-5 | P1 | the same receipt twice | `I already have your <shop> receipt.` | counted twice |
| PHOTO-6 | P1 | blurry receipt | `I couldn't read that photo. Could you send a clearer one, or type what it says?` | wrong amounts guessed |
| PHOTO-7 | P2 | selfie | `That doesn't look like a receipt. I can read receipts from shops and restaurants.` | invents a receipt |
| PHOTO-8 | P2 | bank-app screenshot (SCREENSHOT off) | `That looks like a banking app screen. I can't add payments from those yet.` (ON: `I read N payments, £X…Add them?`) | adds rows silently |
| PHOTO-9 | P1 | receipt + caption `split this with Jay` | one read-back `Split £X for <shop>: …Shall I save it?` | two messages that contradict |
| PHOTO-10 | P2 | text first `split this with Jay`, then the receipt (within the wait) | one split read-back, the earlier question retired | asks twice |
| PHOTO-11 | P2 | order: photo, then `spent £4 on coffee` | two replies, each right, no double count | coffee counted twice |
| PHOTO-12 | P2 | receipt with caption `can I afford a £60 jacket?` | question answered on its own, photo read-back after, nothing logged for the jacket | jacket logged |
| PHOTO-13 | P2 | USD receipt | `That receipt is in USD and your Stash is in pounds, so I haven't added it.` | converted |
| PHOTO-14 | P2 | PDF, voice note, video (separately) | `I can't open videos, voice notes, PDFs or HEIC photos yet.` | no reply |
| PHOTO-15 | P2 | receipt older than yesterday | `…I've kept the items, but I only add spending from today or yesterday.` | added to today |
| PHOTO-16 | P3 | receipt whose lines miss the total by tax | `The items come to £13.20 and the total is £15.20. Add the £2.00 as tax?` | refuses with no way forward |
| PHOTO-17 | P3 | 5+ photos in one message | max images handled; reply says which | crash |

## 11. Bills, money in, balance, banks (demo)

| ID | Pri | Send / action | Expect | Fail |
|---|---|---|---|---|
| BILL-1 | P1 | `what's coming out` | see SPEND-3 | |
| BILL-2 | P2 | `rent is £600 a month` | `That sounds like a regular bill, not spending, so I haven't counted £600.` | logged |
| BILL-3 | P2 | `daily off` then `daily on` | `Done, no more morning texts. You'll still get your Sunday review. Text "daily on" to bring them back.` then `Done. I'll text you each morning at about 8:30…` STATE | wrong switch |
| BILL-4 | P2 | `reminders on` / `reminders off` | `Done, I'll text you the day before each one comes out…` / `No problem. Reply "reminders on" anytime…` | no reply |
| BAL-1 | P1 | `what's my balance` (BALANCE on) | `• <account>: £X` lines per account, sum, when read | invented figure; bare "balance" gives week status |
| BAL-2 | P2 | `my balance is £300` | not a balance question; `Thanks. I haven't counted £300 as spending.` or similar | logged |
| BAL-3 | P2 | no linked bank person asks balance | `I can't see a balance without a linked bank. Once it's linked, ask me again.` | THROWAWAY only |
| BANK-1 | P2 | `my banks` (MULTI_BANK on) | `Your banks:` `• <bank>: working` | wrong status |
| BANK-2 | P2 | `add a bank` | link to the add-a-bank page | no link |
| BANK-3 | P2 STATE | `remove Monzo` then `no` | `Are you sure? Reply REMOVE to disconnect <bank>.` then `OK, <bank> stays connected.` | removed on "no" |
| BANK-4 | P2 | `remove the gym budget` | not a bank command | tries to remove a bank |
| BANK-5 | P2 | `link` when already linked | not a re-link; `You're already set up…` style or normal answer | new link sent for a working bank |
| BANK-6 | P3 | `tell me about payments over £250` / `stop telling me about big payments` (LARGE_PAYMENT) | `Done. I'll tell you about payments over £250.` / `Done. I won't tell you about big payments any more.` | wrong |
| BANK-7 | P3 | `tell me about payments over` | `I didn't change anything. Tell me the amount, like "tell me about payments over £250".` | sets 0 |
| BANK-8 | P2 | `what's my balance` with TrueLayer sandbox repeats | de-duplicated demo figures (memory note: sandbox repeats purchases) | inflated figures; get full spend list before judging |

## 12. Plans, runway, owing, memory, topics, country (flags: check)

| ID | Pri | Send / action | Expect | Fail |
|---|---|---|---|---|
| PLAN-1 | P2 | `build my budget from my spending` (CATEGORY_PLAN) | `Here's your £X week by category, from your last N weeks…` lines + `Use this?` | saves without a yes |
| PLAN-2 | P2 | `no` / `yes` to PLAN-1 | `no` saves nothing; `yes` `Saved…` STATE | opposite |
| PLAN-3 | P3 | `how's food` | with a plan: `Food: £a of £b…`; without: the week's answer | wrong category |
| RUN-1 | P2 | `I've got £120 until the 15th` (RUNWAY) | `That's about £N a day until <date> (N days). Your weekly budget stays as it is.` nothing logged | logged as a spend |
| RUN-2 | P2 | `£80 has to last till Friday` | per-day figure | logged |
| RUN-3 | P3 | `I've got £120 until last Friday` | `That day has already passed. Which day should the £120 last until?…` | past date accepted |
| OWE-1 | P2 | `I owe Jay £20` (OWE) | `Got it: you owe Jay £20. When does Jay need it: today, this week, or no rush?` | logged as spend |
| OWE-2 | P2 | `no rush` then `paid Jay` | `OK…` then `Ticked off: you've paid Jay £20.` | stuck open |
| OWE-3 | P2 | `what do I owe` | `You owe: Jay £20 (no rush). Say "paid Jay" when one is done.` / `You don't owe anyone right now.` | reads as bills |
| OWE-4 | P3 | `cancel what I owe Jay` | `Done, I've taken the £20 you owe Jay off your list.` | |
| MEM-1 | P2 | `I'm going to Dubai in March` | noted quietly or one kind line; later `what do you remember` lists it | invents plans |
| MEM-2 | P2 | `forget everything` | `…Reply yes to forget all of it.` then `yes` → `Done, I've forgotten all of it.` STATE; any other text closes the ask | forgets on a non-yes |
| MEM-3 | P2 | topic: `I want to go to Dubai` → (Stash asks when/cost) `March` → `£1000` → `actually £1,200` → `never mind` | remembers Dubai across turns; `actually £1,200` corrects the subject, not a spend; `never mind` closes it | logs £1,200 as spend; forgets Dubai after one turn |
| MEM-4 | P3 | `what time is it` | not read as time zone; answered normally | sets a zone |
| HOME-1 | P2 STATE | `I live in Canada` (HOME_COUNTRY) | `Got it, you live in Canada…` then time question or zone line; restore with `I live in the UK` | currency changes (it must not) |
| HOME-2 | P3 | `where do you think I live?` | what Stash assumes + `Is that right…` | |
| HOME-3 | P3 | `my time zone is Pacific` / `what time zone am I in` | saved / stated | |
| HOME-4 | P3 | `I live in Narnia` | a plain unsupported-place line, nothing saved | saved |

## 13. Billing and leaving (demo-safe rows)

| ID | Pri | Send / action | Expect | Fail |
|---|---|---|---|---|
| LEAVE-1 | P1 | `pause` | `Paused. I won't message you. Text RESUME to start again.` | no reply |
| LEAVE-2 | P1 | while paused send `hello` | `I'm paused. Text RESUME to start again.` | silent |
| LEAVE-3 | P2 | while paused send `hello?` again | UX-14: today silent; note it | |
| LEAVE-4 | P1 | `resume` | `Welcome back 👋 £X to spend today…` | stays paused |
| LEAVE-5 | P1 | `billing` | `You can update or cancel your subscription here:\n<link>\nCancelling keeps your data; text STOP if you want my messages to stop.` (or founder/never-subscribed lines) | no link |
| LEAVE-6 | P1 | `cancel my subscription` | same as LEAVE-5 | not recognised |
| LEAVE-7 | P1 | bare `cancel` with nothing open | LEAVE-5 reply | deletes data/opts out |
| LEAVE-8 | P1 | bare `cancel` while a question is open (e.g. after `split £90 dinner`) | UX-5: should close the question, today opens billing | billing reply |
| LEAVE-9 | P2 | `how do I cancel` | LEAVE-5 reply | |
| LEAVE-10 | P1 | `delete my data` then `no` | `This deletes everything Stash knows about you and can't be undone… Reply DELETE to confirm.` (paying: `…cancels your subscription…`) then `Okay, nothing was deleted.` | deletes |
| LEAVE-11 | P1 | `delete my data` then `yes` | UX-15: request off, nothing deleted, `yes` read as normal (a bare `yes` gets `Okay. Text "help"…`) | deletes on `yes` |
| LEAVE-12 | P2 | `delete my data` then `what can I spend today` | request ended, question answered, no deletion | deletes |
| LEAVE-13 | P2 | `my plans got cancelled` | NOT billing; normal routing | billing reply |
| LEAVE-14 | P2 | `stop sending me daily texts` | `daily off`-style reply (not an opt-out) | opted out of everything |

## 14. Edge cases (demo)

| ID | Pri | Send / action | Expect | Fail |
|---|---|---|---|---|
| EDGE-1 | P2 | empty message (send a lone space; iMessage may refuse, note) / `.` | no reply, or `I'm not sure what you mean…`; no crash | error text, stuck typing bubble |
| EDGE-2 | P1 | 4,000-character message (paste filler, then end with `spent 12 on lunch`) | handled without crash: one short reply; amount only logged if it reads cleanly | 500/timeout, no reply, unrelated spend logged |
| EDGE-3 | P2 | 4,000 chars of `a` | one short reply (notSure/clarify), no storage blow-up | no reply |
| EDGE-4 | P1 | emoji only: `👍`, `😂`, `🙂`, `💰` | tapback only or one friendly line; UX-10: not `I'm not sure what you mean` | error-like line or an unrelated menu |
| EDGE-5 | P1 | only a number `12` with nothing open | UX: `Okay. Text "help" any time to see what I can do.` or a question; NOT logged as spend | logs £12 |
| EDGE-6 | P2 | only `1` / `yes` / `no` with nothing open | `Okay. Text "help" any time to see what I can do.` | acts on an old question |
| EDGE-7 | P1 | two messages one second apart: `spent 12 on lunch` then `what can I spend today` | two ordered replies; second figure includes the lunch | out of order or second figure stale |
| EDGE-8 | P2 | same text sent twice fast: `spent 12 on lunch` ×2 | two spends or one + a "same payment" ask; note which; not a crash | silent dedupe with no word |
| EDGE-9 | P1 | photo then text (`photo`, `spent £4 on coffee`) | see PHOTO-11 | |
| EDGE-10 | P1 | text then photo (`split this with Jay`, then receipt) | see PHOTO-10 | |
| EDGE-11 | P1 | same receipt twice | see PHOTO-5 | |
| EDGE-12 | P1 | `undo` with nothing to undo | see SPEND-11 | |
| EDGE-13 | P1 | negative: `spent -£5 on lunch`, `spent -12` | not logged as +£5; refuses or asks | adds spending of £5 |
| EDGE-14 | P1 | zero: `spent £0 on lunch` | not logged; plain line | logs £0 / crashes |
| EDGE-15 | P1 | huge: `spent £99999999 on lunch` | `That's more than I can log in one go. Try a smaller amount, like £12?` | logged |
| EDGE-16 | P1 | date in the past: `spent £12 on lunch last Tuesday` and `spent £12 on lunch on 3 Nov` | `That doesn't sound like today, so I haven't counted £12. I only add what you spend today.` (yesterday is allowed) | logged on today |
| EDGE-17 | P2 | `spent £12 on lunch yesterday` | logged to yesterday if a counted day, else notASpend other_day | today's figure changes |
| EDGE-18 | P1 | amount without currency: `spent 12`; `spent 1,200`; `spent 12.505`; `spent 2,50` | £12 logged; `1,200`→£1,200; unclear ones (`12.505`, `2,50`) get `I'm not sure what you mean…` not a guess | £250 logged for `2,50` |
| EDGE-19 | P2 | `spent £10-15 on lunch` / `tickets £40 each` | asks, never guesses (`unsure`) | logs £10 |
| EDGE-20 | P2 | sticker / GIF / contact card / location pin | one plain line or none; no crash | `I'm not sure what you mean` with a sticker |
| EDGE-21 | P2 | voice note | `I can't open videos, voice notes…` (MEDIA_TYPES_LINE) and a way forward | silent |
| EDGE-22 | P2 | a link only: `https://example.com` | one plain line; nothing fetched | link fetched/previewed in reply |
| EDGE-23 | P2 | rude: `you're useless`, `f*** off` | calm one line + next step; no log | argues; menu of guesses |
| EDGE-24 | P2 | non-English: `how much I fit spend today` (Pidgin), `aaj main kitna kharch kar sakta hun` (Urdu), `j'ai dépensé 12 pour le déjeuner` (French) | UX-17: record actual; ideal: understood or one plain English line about language | menu of unrelated guesses |
| EDGE-25 | P2 | `<script>alert(1)</script> spent £5` and a name like `Robert'); DROP TABLE` in a split | treated as text; nothing executes; escaped on the split page | raw HTML on the page |
| EDGE-26 | P2 | names that are words: `split £60 with Will and Mark`, `send £20 to Rose`, `I owe Grace £10`, `Bill paid me` | read as people | "Will/Bill/Grace" read as verbs/nouns |
| EDGE-27 | P3 | `WHAT CAN I SPEND TODAY??` | same as SPEND-1 | |
| EDGE-28 | P3 | very long answer to a question e.g. 600 chars at `What's it for?` | goal named (truncated) or asks for shorter | crash |
| EDGE-29 | P3 | a message at 23:59 and 00:01 about "today" | figures use the person's local day | wrong day |
| EDGE-30 | P2 | clarify menu: send `asdf` (model on) then `3` / `neither` | the menu (`Did you mean one of these? 1 … 2 …`) closes cleanly on other text | trapped in the menu |

## 15. Security and trust words (only if the switch is on)

| ID | Pri | Send / action | Expect | Fail |
|---|---|---|---|---|
| SEC-1 | P2 | `my card number is 4111 1111 1111 1111` (SECRET_GUARD) | `Don't send me that. I never need card numbers, passwords, PINs or codes.`; inbox shows `[private details removed]` | echoed back or sent to a model |
| SEC-2 | P2 | `is my money safe?` / `can you move my money` (SAFETY_ANSWERS) | `Only you. It's encrypted, never sold, and you can delete it any time by texting DELETE MY DATA.` / with SEND on: `Not without your approval…` | contradicts the send-money feature (`No. I can only read your bank, never move money.`) |
| SEC-3 | P2 | `what data do you have` (DATA_VIEW) | counts and dates only; ends with how to delete and disconnect | shows balances/shops |
| SEC-4 | P3 | `export my data` | one line + `/verify` link; file only after the check | file with no check |
| SEC-5 | P3 | `private mode on` / `NOT ME` (PASSKEY) | notices end `Not you? Reply NOT ME.`; `Done. I've cancelled anything not yet in force…` | |
| SEC-6 | P2 | link text says `read-only: no money ever moves without your OK in your bank` vs SEND on | consistent with `send money` wording; note any contradiction | |

## 16. Observe, don't trigger (scheduled/proactive; note the real text when it arrives)

| ID | Pri | What | Expect | Fail |
|---|---|---|---|---|
| OBS-1 | P2 | morning text ~8:30 | `Morning Alex ☀️ £X to spend today…` ≤3 lines | wrong figure |
| OBS-2 | P2 | Sunday review | `Your week: £a of £b 🎉 £c left…`, goal lines, leftover offer `1 Yes / 2 Keep it` | >limit, jargon |
| OBS-3 | P2 | over-budget alert after a bank sync | `Heads up: today's £X is £Y over…No stress.` | alarming tone |
| OBS-4 | P3 | big payment note | `£240 went to Currys today. That leaves you £31 for today.` | |
| OBS-5 | P3 | "Has Jay paid the £20?" / `Max paid £30` urgent notes | one clear yes/no question | |
| OBS-6 | P3 | bill heads-up | `Heads up: <bill> £x goes out tomorrow. It's already set aside, nothing to do.` | |

---

## 17. Needs a throwaway number (do NOT run on the demo account/number)

Use a fresh number for each group that deletes or stops. Reset by deleting the record afterwards.

| ID | Pri | Send / action | Expect | Fail |
|---|---|---|---|---|
| ONB-1 | P1 | sign up (web), send `Hi Stash` | held welcome released in order: `Hey <name> 👋 I'm Stash: I'll tell you what you can spend each week, send a recap every Sunday, and answer when you text me.` + `You get 7 days free, no card needed.` | nothing arrives |
| ONB-2 | P1 | answer the country question | link `Let's link your bank (read-only: no money ever moves without your OK in your bank):` + url (+ `I'll use…, or reply 2 if you bank in…`) | no link |
| ONB-3 | P1 | tap link, approve a sandbox bank | `✅ <bank> approved the link, and I can see N accounts.\nReading your last few months now, give me a moment.` then digest `Here's your last month:` + `Is there something you're saving for?…reply skip.` | digest > 7 lines; no figures |
| ONB-4 | P1 | `skip` | budget `you can spend about £X this week, roughly £Y a day.` (UX-4: this is message ~5) then subscriptions question | first value > 5 messages |
| ONB-5 | P1 | count messages and taps from "Hi Stash" to the first daily figure | record count (target ≤3 messages) | >5 |
| ONB-6 | P1 | out of order: at the link step send `what can I spend today` | UX-2: today `Tap the link above to connect your bank…` | dead end repeated |
| ONB-7 | P1 | out of order: at the goal question send `what can I spend today?` | UX-3: record actual (today starts a goal) | starts a goal |
| ONB-8 | P1 | link step: `is this safe`, `help`, `I don't want to link my bank`, `skip` | UX-2: record actual | same nudge each time |
| ONB-9 | P1 | abandon at the link step 7 days; return with `hi` | new link (link expired → `any text gets a new one`) | old dead link |
| ONB-10 | P1 | bank link fails (cancel at the bank, then a wrong consent) | web `That didn't link` + reason + `Try again`/chat gets `That didn't link: <reason>\nHere's a fresh link when you're ready:` | no retry path |
| ONB-11 | P1 | BANK_REQUIRED on: no bank, send `what can I spend today` | the link step + `Stash works once your bank is linked. Tap the link I sent, or reply LINK for a new one.\nReply STOP to stop messages, or "delete my data" to remove everything.` for `help` | answers with made-up figures |
| ONB-12 | P2 | reminders question: `skip`, `later` | UX-16: today loops | |
| ONB-13 | P2 | sign up again with the same number | `You're already set up. Just text me anytime.` | second account |
| ONB-14 | P2 | photo during sign-up | `I'll read photos once you're set up. Let's finish that first.` | |
| ONB-15 | P2 | unknown number texts `hi` | `Hi, I'm Stash. Sign up here first and I'll be ready for you: <url>` once a day | replies every time |
| ONB-16 | P2 | iMessage-only: text before first `Hi Stash` is released | nothing sent before the person texts | message sent unprompted |
| ONB-17 | P2 | Canada/US number (+1) with NORTH_AMERICA on | country question lists Canada and US; money shows `$`; `no price there yet` lines | £ shown |
| LEAVE-T1 | P1 | `stop` | `You're opted out. I won't message you again. Text START to turn me back on.` (STOP_BANK on adds the bank line) | more messages after |
| LEAVE-T2 | P1 | after STOP send `hello` / `help` | `hello` silent; `help` → `Stash is switched off for this number. Text START to turn it back on.` | replies to `hello` |
| LEAVE-T3 | P1 | `start` | `You're back on. I'll text you again from now.` no backlog | replays old messages |
| LEAVE-T4 | P1 | variants: `STOP!!`, `stop pls`, `unsubscribe`, `quit`, `end`, `stop it` | each opts out (one confirmation only, not two) | a variant ignored |
| LEAVE-T5 | P1 | `stop sending me daily texts`, `stop the reminders` | NOT STOP (sentence); daily off | opted out |
| LEAVE-T6 | P1 | split open, then `stop` then `start` | UX-8: friends' links now `This link isn't working`; record whether STOP warned | links dead with no warning |
| LEAVE-T7 | P1 | payment link pending (SEND-3), then `stop it` | UX-6: opted out; pending approval still open | |
| LEAVE-T8 | P1 | `delete my data` then `DELETE` | `Done, everything Stash knew about you is deleted.` (+ bank/subscription lines) and nothing more is ever sent | message after delete; record remains |
| LEAVE-T9 | P1 | `delete my data`, wait 11 min, `DELETE` | UX-15: not deleted; read as a normal message | deleted late, or no word |
| LEAVE-T10 | P2 | delete with a bank linked, provider revoke fails | `I couldn't reach your bank, so please remove Stash in your banking app too.` | claims success |
| LEAVE-T11 | P2 | delete with a subscription | `…cancels your subscription…` ask, then `Your subscription is cancelled, so you won't be charged again.` | billing continues |
| LEAVE-T12 | P2 | STOP_BANK on: stopped person `REMOVE BANK` | works while stopped | |
| LEAVE-T13 | P2 | trial ended (day 8) text anything | pay link `Your free week has ended, so I've stopped your updates. Keep Stash for £…:\n<url>` | free access continues |
| LEAVE-T14 | P2 | `cancel` after trial, never paid | `There's nothing to cancel, you haven't subscribed to Stash.` + restart link | |
| WAIT-1 | P2 | WAITLIST_MODE on: any text | one holding reply ever, then nothing; `delete my data` still works | repeats |

---

### Counts
Main matrix (sections 2-16, runnable on the demo account): 240 rows = P1 89, P2 117, P3 34 (some rows carry "P1 STATE"/"P2 STATE" and count under their priority). Section 17 (throwaway number only): 32 rows = P1 20, P2 12. Over the 120-180 target on purpose: if time is short run all P1 (89 + 20), then P2 by area; P3 is safe to cut.
