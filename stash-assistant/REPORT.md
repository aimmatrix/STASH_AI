# Stash Assistant: report

Current continuation: run 8, 14 November 2026, local only. Phases 15–17 have recorded review verdicts; phase 18's final reviews and the whole-build final review remain pending. Implementation and offline acceptance work continue before that review. See `reports/RUN8-STATE.md` and `reports/PHASE-19.md` for current evidence. The earlier phase-8 material below is historical where superseded by `PLAN.md` section 15.10. No deployment or template submission has been made in this continuation.

Live search used the authorized 150/150 Parallel requests: eight checked prices from nine attempted cap-on finds, nine from 20 grocery items, no Clubcard prices and one checked cap-off find. This is partial validation: no full comparison, extra-site trial, live reuse proof or token/cost accounting. No more live calls are authorized in run 8.

## Earlier phase-8 state

Branch `feat/stash-assistant-product` (local only, not pushed), at the commit that adds this text (the code was last changed by task 8.6's final patch, on top of `245ca465`). Gates, run from `stash-assistant/` with
the model keys unset, each on its own: see `reports/PHASE-8.md` for the latest full run.

| Gate | Result |
|---|---|
| `npm run typecheck` | see `reports/PHASE-8.md` |
| `npx vitest run` | see `reports/PHASE-8.md` |
| `npm run e2e` | see `reports/PHASE-8.md` |

The one skipped test is date-gated to the demo day
(`test/fixtures.spec.ts`, Sam's 8-week spending mix).

What the prototype became (one line per phase; details in the phase reports):
- **Phase 0, one codebase:** four separate branches (WhatsApp prototype, iMessage, bank linking, memory) merged into one, with one shared model prompt.
- **Phase 1, real time:** a real clock and a one-minute ticker, a time zone per person, the one-message-a-day rule in one place, no backlog after downtime.
- **Phase 2, live bank data:** daily and on-demand sync of TrueLayer (UK) and Mono (Nigeria), sealed credentials, de-duplication, own moves, cards, refunds, income edge cases, naira, a safer shared category library.
- **Phase 3, lock-down:** admin routes off unless `SIMULATOR=1` and an admin secret, signed webhooks with a replay guard, random ids and expiring tokens, "texted first" trust, masked logs.
- **Phase 4, understanding people:** what counts as a spend, undo and corrections, the number guard rewritten, memory that saves only real plans.
- **Phase 5, billing and stopping:** STOP, START and "delete my data"; Stripe subscriptions, access rules, CANCEL and BILLING; the price per country.
- **Phase 6, ready to run:** an encrypted SQLite store with backup and migration, analytics events and two metrics, structured logs, a health route, WhatsApp template texts (not submitted), a shorter first chat.
- **Phase 7, the plan:** `PLAN.md` rewritten as the description of the code as it is.
- **Phase 8, the owner's gaps (run 5):** the WhatsApp 24-hour window and templates (34 texts, none submitted); a public sign-up (`POST /api/signup`), an open allow-list (`*`) and a beta gate for founders; founders, `LAUNCH_DATE`, the ₦6,000 Nigerian price, cancel on delete and on refund, a Stripe timeout and one payment-provider interface; a smaller, masked context for the AI service; an important-only morning reminder; spend sentences read by meaning; small fixes (Node 22.5, the clock mode in `/api/health`, the panel's Pause); waitlist holding mode (one welcome, one holding reply, then silence).
- **The owner's decisions of 11 Nov 2026:** in waitlist holding mode the public sign-up makes no accounts and "delete my data" is actioned; a founder with a live subscription has its collection paused for the founder period; the founders list refreshes itself from Stripe; a founder's first message no longer says "7 days free". Ten owner questions settled (`PLAN.md` 14.5), seven new ones (111 to 117).

**Historical provider status:** the phase-8 tests used mocks. Run 8 has since made live Parallel/OpenAI price-extraction calls; Twilio, LoopMessage, TrueLayer, Mono, Stripe and Plaid remain unproven by this continuation. The
list of provider behaviours written from documents is `PLAN.md` section 14.2; Phase 8 adds three: Twilio's Content API
as built, Stripe's subscription cancel (and NGN checkout), and LoopMessage's "init conversations"; the decisions of 11 Nov add Stripe's pause of collection. **Not done:** no template
has been submitted (a WhatsApp message outside the 24-hour window is recorded `no_template` and stays owed until its SID is set),
and nothing posts to `POST /api/signup` yet (the marketing form is not in this folder). Both are in `PLAN.md` section 14.3.

## Known limits now

These are the limits the reviewers accepted, plus the ones found while writing `PLAN.md`. Each names the report it came
from. Where a limit from an earlier report was fixed by later work it is not repeated; Phase 8 fixed the WhatsApp 24-hour
window, cancel on delete and refund, the missing Stripe timeouts and most spend-sentence limits (listed under "Fixed in Phase 8"
below), and the ones left were run again on this commit. "Unsafe direction" means the limit can leave money wrongly counted or a wrong answer
applied, not only cost an extra question; they are rare, and the reviewers judged them acceptable for this build.

**Reading what people type** (Phase 2 run 4, Phase 4, Phase 8 task 8.6)
- A bare figure with no sign still logs whole: "spent 250000" logs 250,000 in the person's currency, and "£5 thou" logs £5 (`thou` is not a scale word). "yday" and "last nite" are not read as yesterday, so those spends log under today. *(Unsafe direction.)*
- Deposits, "into savings" and invoices still log as spends: "deposited £50", "paid £50 into savings", "invoice £200". *(Unsafe direction.)*
- An amount glued to an ampersand logs the first one: "spent £20&£10 on lunch" logs £20 (`GLUED_AMPERSAND_RULE`, `PLAN.md` question 99).
- A sort code written with dots is not masked before a model sees the message.
- "₦150 000 a week" is read as ₦150 a week as an answer to a pay question (`weeklyAmountFrom`, `src/engine/answers.ts:44`). "N500" is not read as naira.
- NIP rows with a generic name ("NIP/GTB/TRANSFER/ADA OBI") share one remembered answer, for equal amounts only. "O-PAY" and "OPAY TECHNOLOGY LTD" credits still count as pay. *(Unsafe direction, rare.)*
- The demo control panel's scenario buttons send £ over-budget alerts to a naira person. The real scheduler and router use the person's own currency.

**Bank feeds and pay** (Phase 2)
- A month word after a bank's name is read as a month ("TO CHASE APRIL" shares the answer of "TO CHASE"). The same bare bank wording at the same amount shares one remembered answer, even for a different person. *(Unsafe direction, rare.)* The list of generic bank words cannot be complete.
- An 8- or 6-digit dated reference after a bank's name ("NATIONWIDE 20260703") reads as an account number and is asked about every month.
- "INTERNET BANKING …", "INTERNET TRANSFER …", "FPS", "ONLINE TXFR" and "MOBILE PYMT" count as spending without a question (over-counts).
- Closest-first card pairing can leave one fully credited payment counted when credits land 8 or more days after weekly payments.
- A payment still pending when a person re-links can count twice until the next daily sync (up to 7 days if the bank lists no pending payments).
- Unusual employers are held with one question where an earlier version counted them ("NUTMEG TREE NURSERY", "WISE INVESTMENTS LTD", "VANGUARD MANAGEMENT LTD"). A few are counted with no question: "THE VANGUARD GROUP INC", "JOHN SMITH WISE LTD", "HARGREAVES LANSDOWN FUND MANAGERS LTD", "PAYPAL *ACME LTD", a company paying through a firm. *(Unsafe direction, rare.)* "ACME LTD PAYROLL EXPENSES" counts (SALARY or PAYROLL beats EXPENSES).
- Bank and card-brand employers with no SALARY wording wait for an answer. Scotland and Northern Ireland bank holidays are not in the calendar. A yearly bill seen once stays ignored.
- The `own_or_spend` question can never appear in a demo (it applies only to live-bank ids).
- A person-shaped card payment ("JOHN SMITH", "POS ADA OBI") can be shared in the category library if the model calls it a merchant (`AI_PERSON_SHAPED_CARD_EXEMPTION`). One-word, four-word and prefixed names ("TOLU", "USSD ADA OBI") are not caught by the name check. *(Unsafe direction, rare.)*
- Two different people with the same name (two "J SMITH"s) share one remembered answer: nothing in the key tells them apart (Phase 2, question P2a 10). *(Unsafe direction, rare.)*
- Answers saved under the older bank-wording keys (before task 2.2 changed them) are asked once more; the payment counts as spending meanwhile (Phase 2, task 2.2).
- A shared category-library file written by the first version of task 2.5 (`cc2c1d35`) could hold a person-shaped entry. That version was never run in production and no such file exists (Phase 2, task 2.5).
- A subscription the person confirmed stays set aside even if it later stops. A single payment from a person answered "income" is spread as weekly income. Over alerts can fire for tiny amounts, like £1.11: there is no minimum.

**Messages and time** (Phase 1)
- The day-before free-week notice is not re-sent if it cannot go at all that day (the last-day link still goes). A pay link that cannot fit on its day falls back to the next day's late-link message.
- A crash between saving a slot key and sending loses that one message (at most once, by design).
- When two owed event lines ride together they each offer their own one-off stretch figure from the same week numbers, which can read as contradictory ("up to £84" next to "up to £75").
- `test/dailycap.spec.ts:226` ("the real clock says exactly what the simulator says, row for row") reads results recorded by earlier tests in the file, so it fails under some shuffle seeds (44, 55). The plain gate is not affected.
- The real clock was proved with fake timers, injected wall time and process probes, not by running for real days.

**Security and privacy** (Phase 3)
- A restart between claiming a held welcome and sending it loses that welcome (never sent twice, by design).
- Held sign-up messages go out when the person first texts, even in quiet hours (a reply to their own text).
- Old accounts keep phone-built ids; logs mask them, but the store and the admin views show them.
- `delivery.error` (store, admin panel) can hold provider error text; `state.guardLog` keeps rejected model replies (in the store, not in logs).
- An old Twilio delivery can be replayed after the replay memory forgets it (7 days, or 5,000 newer ids): Twilio signatures carry no timestamp. Rate limits and the replay memory are per process and reset on restart.
- The admin cookie is fixed by the secret: a stolen cookie works until the secret is changed. The panel's "Welcome" replay deletes before it validates (admin only).
- A new payee's raw bank text can still go to the labelling call when it is a company, a direct debit or a proven card payment (a person-shaped card payment goes as its cleaned name); payments to or from a person and anything with an account number never go. The last 8 messages go with an open question (4 or 2 for others), with emails, phones and account-like numbers masked (`PLAN.md` 1.3, question 68).

**Understanding people** (Phase 4)
- Undo does not take back a vote in the shared category library. A pending bank row that settles drops a "not spending" correction (it counts as spending again). A bank row that arrives with no Stash message does not count as "something happened", so "undo" still acts on the earlier cash log (and names it).
- The number guard lets through a right value attached to the wrong thing when both come from the engine ("Payday is 2026-11-13" when 13 Nov is the night out); scope swaps ("£32 left this week" when £32 is today's); "today" and "tonight" always; day phrases without a date ("this weekend"); and rare foreign currency words ("230 livres").
- Memory: a lower-case name ("jo is going out saturday") is still saved as the person's own plan, and "Jo cancelled drinks friday" cancels the person's own plan.

**Billing, stopping, data** (Phase 5, Phase 8 tasks 8.3 and 8.9, `PLAN.md` sections 9 and 10)
- Stopped people's bank feeds still sync (data kept, nothing sent). STOP clears an owed re-link text, so after START a person whose bank needs re-linking is not told.
- A "past due" update in the same second as a later paid invoice can send one wrong "didn't go through" note (access is kept). An `active` subscription whose cancel or delete event is lost keeps access (an event that cannot be placed never cuts a payer).
- A person never seen by a tick while their country had no price (a sign-up, then an outage of 7 or more days starting within a minute) is not restarted when a price is set; they get the link on their next text. If a Nigerian price is removed and restored after a priced trial ended unpaid, the person gets a fresh end and a second first link.
- A Stripe 404 on a cancel counts as already cancelled, and a cancel that fails (no payments set up, an error, a time-out) leaves the subscription live until the owner cancels it by hand from the one operator log line, which carries the Stripe subscription id (`PLAN.md` 9.6, 10.3; questions 81 and 84). A founder who has a live subscription is not charged during the founder period: collection on it is paused at Stripe, once, and a failed pause is retried every 6 hours with one operator line (`PLAN.md` 9.8; not verified against real Stripe, and nothing is said to the person: questions 111 and 112).
- A founder who joins so late that their own free week ends after the founder end is told "free founder months end tomorrow" about their own free week (question 83). A founder's first message has its own line and never says "7 days free" (`PLAN.md` 5.2; its words are question 117).
- A sub-second race can remain where the reviewer judged it unrealistic; every webhook, link, re-link, slot, return page and refund path checks that the record is still there before saving.

**Messages, sending and sign-up** (Phase 8 tasks 8.1, 8.2, 8.5, 8.9)
- With no SID for a template, a `no_template` copy of the message is recorded at each slot that tries it, and what it carried stays owed (a held over-alert or pay-landed text is dropped after two days).
- Inside the WhatsApp window, a held over-alert two or more days old goes on its own as an extra message, outside the one-a-day rule (over alerts are not counted by it).
- Two held pay-landed texts in one message can contradict each other.
- A plain morning reminder plus a promised message can make two messages on predictable days (Sundays, free-period steps): looser than the owner's assumption E (question 95). A pay-landed text that cannot go waits for the next morning's reminder (question 96).
- An important morning reminder outside the window goes only as `stash_daily_morning_why`, a whole-sentence variable that Meta may refuse; until it is approved nothing goes (question 97).
- A template send that times out uses the day's template and the day's message, though it may not have gone (question 79).
- With `*` in the allow-list, the "one sign-up line a day per number" and "500 lines a day" counters are in memory and reset on restart (`DOOR_LINE_PER_PHONE`, `DOOR_LINES_PER_DAY`).
- A squatter's name stays on a never-texted number if the number's real owner never signs up themselves; a second, different sign-up clears it only on an account with nothing at stake (`CLEAR_DISPUTED_SIGN_UP`, question 87).
- Waitlist holding mode: `npm run waitlist:welcome` needs the server stopped (one database lock); START gets no reply; the ledger key is an unsalted SHA-256 of the number (questions 101, 103, 107). Since 11 Nov 2026 the public sign-up makes no accounts in that mode and "delete my data" is actioned there; what is left: a number whose ledger entry is already only its opt-out gets no confirmation, a refused confirmation is not retried, and a delete outside holding mode leaves the ledger entry (questions 115 and 116).
- The founders list is refreshed from Stripe every ten minutes, so a new buyer can wait about that long; an empty answer from Stripe never replaces a list that has buyers (question 113).
- Run 10 task 26.3 (`PHOTO_WAIT_ENABLED=1`): a photo with no words is held in memory for `PHOTO_WAIT_MS` (8 s) in case words follow. If the server crashes during that wait the photo is lost and never answered (it was never recorded); a clean shutdown handles every held photo at once.

**Fixed in Phase 8** (no longer limits; listed so nobody looks for them)
- WhatsApp's 24-hour window: outside it only an approved template goes, one a day, and a refused send leaves the day free (`PLAN.md` 3.7, 4.1).
- "Delete my data" and a full refund cancel the Stripe subscription at once; the delete confirmation no longer points to BILLING; every Stripe call has an 8-second timeout (`STRIPE_TIMEOUT_MS`).
- Spend sentences (`PLAN.md` 8.2): two spent amounts offer the sum first and the amount the spending verb owns second ("£50 jacket, paid £30 in the sale" offers £80 or £30); a not-spend reason never drops a text that also has a spend signal ("won £5 but spent £10 on tickets" logs £10, "got £20 from mum, lunch £8" logs £8: it logs or asks, never "haven't counted"); money coming in or held is never added into a spend; a word beside an amount is not a spend signal when money in follows within two words ("£12 uber refund", "£500 christmas bonus" and "there's £80 in my account" keep their money-in or balance reading and are not logged; "£30 lunch money" on its own still logs); "same as", "like" or "cheaper than yesterday" stays on today while "since", "from" or "more than yesterday" asks. Also: "£1 500", "£5 000", "₦5 thousand", "₦2 billion" and "£1.5 m" are the full amount or ask; ranges ask; two amounts, unit prices and counts offer a total or ask; "I saved £50", "put £20 aside", "returned the jacket, £50 back", "took out £50 cash", "my balance is £340", "tickets are £40 each", "sold my bike for £100", "won £50" and "found £10" are not spends; "yesterday" and "last night" are dated yesterday when the week allows it, otherwise nothing is logged (`PLAN.md` 8.2).
- No public sign-up and no way to open the allow-list (now `POST /api/signup` and `*`, `PLAN.md` 4.6 and 5.1).

**Storage** (Phase 6)
- A crash inside the plain-to-keyed database upgrade leaves plaintext in the main file until the next keyed start finishes the clean-up. Changes nobody called save for are written by the 60-second flush or at close and are lost on a kill (they were never acknowledged). Older sealed copies of a deleted record stay in the write-ahead log until a checkpoint. `remove` then saving a stale object restores a person (the guards are at the call sites). `review_sent` counts a review that later fails at Twilio.
- No key rotation for `STORE_KEY` or `ANALYTICS_KEY`. The shared category library and `waitlist.json` are separate unencrypted files, outside the backup. No power-cut test. Not run on a production-sized database.
- Skipping the merged "your pay changes a lot" question skips every pay in it (they stay counted at their quieter-week estimates).
- `npm audit` reported 3 moderate advisories in `glob` and `minimatch` through `@fastify/static` on 8 Nov (local only; the fix is a newer release once it is two weeks old). Not re-checked in this phase.

**Run 7: photos, search, baskets, splitting, a budget by category** (12 Nov 2026; `PLAN.md` section 15; phase reports `reports/PHASE-9.md` to `PHASE-11.md`, and later ones as they are written). Every feature is behind a flag that is off by default, so none of these applies until the flag is on. Phases 12 and 13 passed (`reports/PHASE-12.md`, `PHASE-13.md`; 13.3, the optional pattern line in the review, was skipped); their limits and five end-to-end defects found and fixed after them are listed below.
*The 10.5 live check* (Parallel only, no model key, 60 of 150 requests): pages were found and read for 3 of 12 product finds (the other 9 hit the 10 s read limit) and 15 of 20 grocery items (2 skipped at the request cap); no price was extracted, so the price and Clubcard checks are proven only on fixture pages (`PLAN.md` 14.2 item 22, question 136, 137).
- Nothing has met a real provider: Twilio's media host, LoopMessage's attachments, the three vision request shapes, TrueLayer and Mono account numbers and Monzo's link format are written from documents (`PLAN.md` 14.2 items 17 to 23).
- Price book (9.2): Tesco Express and Extra share one shop key; two different Clubcard prices for one receipt item show the higher; personal words in a typed label are allowed (phones, emails, links, account numbers and postcodes are not); a typed price is shared only after two people type it (questions 118 to 120).
- Knowledge (9.3): there is no "you can ask about Tesco again"; "forget everything" also removes saved bank details; ignores count across a question's family for good; "I have a clubcard but it's my mum's" saves has-Clubcard (121 to 124).
- Photos (9.4): a photo that cannot be read, sent with words, gets only the words answered (128).
- Search (9.5, 10.1): comparison prices only from `trolley.co.uk`; grocery prices UK only; a suggested cap ("around £50") is applied to results and never sent; a bare first name with no cue can still reach Parallel; adult items are blocked but weapons, vapes, alcohol and gambling are searched (125 to 127, 129, 130). Page reads time out at about 10 s, which lost most product-find pages in the live check (136).
- Basket question and receipts (10.2 to 10.4): a basket question lives for the visit day and the next; a receipt short of its total by a tax-shaped gap is refused; typed prices show "(you said)"; at most 6 items are searched per basket (131 to 135).
- Splitting (11.1 to 11.4): anyone holding the group link can tap "I've paid" for any name (a claim is never money in); request pages keep working after STOP; family words are not names; a person with no linked bank who says "Jay paid me" only marks the share paid; "I owe Jay £20" is not built; a "has it arrived?" question waits 24 hours with a linked bank and a "came in" note is dropped after 7 days; the bank's account number stays sealed until the person says yes; the read-back shows only the last four digits (138 to 150).
- Split question data sits in `Question.subjectId`, including, after a nudge, the forward message with the page link. It is not sent to a model, and the page link and reference are masked in the thread a model sees (item 12 below; this was a gap in `reports/PHASE-11.md`).
- Late replies (find results, priced baskets) are sent outside the person's turn and re-read state first; `spendPerson` writes `searchUse` to the store directly, so a caller must re-read state after a search (`reports/PHASE-9.md`, `PHASE-10.md`).
- Category plan (12.1 to 12.3; questions 169 to 180): the plan is at parity with the plain long-run average over 20 weeks (median ratio 1.00, range 0.85 to 1.13 across 50 draws) and clearly better only for a lumpy shopper over 4 weeks and for a one-off spike; every figure is on synthetic personas and fixture histories, none on live data. A plan needs 4 full weeks of history. With no plan saved, "how's food" is answered as before. The Sunday review can show a week-scaled target and the saved weekly target in one message ("weekly target" wording added).
- Suggestions (12.3): the rebuild reason reads the weekly figure, because a saved plan keeps no income or bills, so a new goal also triggers it and a gig worker whose figure swings gets it most fortnights (177, 180); an ignored suggestion is not snoozed and comes back each Sunday (179); the floor is £5 / ₦10,000 and 5% of the week (178); the prompt order holds only when a suggestion is due (166).
- Runway (13.2): the end day is counted, so the daily figure is the lower one (181); "until the 5th" said on the 10th means next month (168); a bare "£120 until Wednesday" said on a Wednesday asks which Wednesday instead of logging a spend (176); it has no flag of its own and runs under `CATEGORY_PLAN_ENABLED` (167).
- Screenshots (13.1): only today's and yesterday's rows are added (182); rows below 0.5 confidence or with none are left out as unclear (171); a typed log of the same amount within 3 days that names no shop leaves a row out as "may already be counted", so a real second spend can be lost unless typed (183).
- **End-to-end defects found after Phase 13 and fixed** (commits `6b7ce138`, `e7b30e82`, `526d3d89`, `e7b2b72a`, `ee5ab596` and `fcf1a65a`; tests `test/run7Defects12.spec.ts`, `test/run7Defects345.spec.ts` and `test/run7-e2e.spec.ts`):
  1. A payer shaped like a business ("BLUE JAY CAFE", "JAY BEE REFUNDS LTD") could mark a split share paid because its name held the share's first name. Now a business-shaped payer never matches by name or amount; only the share's own reference can (`payerShape`, `src/engine/splitMatch.ts`). Tightened further by defect 6.
  2. A credit that might be a share's money was not asked about while a nudge or "Has it arrived?" for the same share was waiting. Now the credit's own question replaces a waiting one, so the credit is asked once and the nudge never goes later (`supersede`, `src/brain/splitPaid.ts`). Refined by defect 7.
  3. Saving a split that logged its bill still asked "Was the £1,200 … a one-off?" about it. Now no such question is asked and a waiting one is closed (`skipOneOffAsk`, `src/brain/router.ts`).
  4. A message with a sort code and account number, or a NUBAN, could reach a model through the classifier, the reply, the thread or a spend label. Now such a message is `[bank details]` or not sent at all, the thread is scrubbed, and a spend label never keeps the digits (`hasBankDetails`, `scrubForModel`, `src/brain/prompt.ts`; `PLAN.md` 1.3).
  5. "stop asking about Tesco" sent while a question waited was read as that question's answer and not confirmed. Now it is saved, closes the question it covers and is said back (`src/brain/memoryTurn.ts`).
  6. (N3) A person-shaped payer with the exact amount of one open share still marked it paid on the name alone, though a small business ("JAY PLUMBING") can look like a person. Now a repayment is sure only when its text carries the share's reference (`STASH-XXXX`) with the exact amount; a name with the exact amount asks once ("£20 came in from JAY OKAFOR. Is that Jay's £20 for dinner?"); business-shaped payers still never match (`matchCredit`; commit `e7b2b72a`).
  7. (N2) A credit's question closed a nudge or "Has it arrived?" the person could already see, so their "yes" got only the help line and nothing was recorded. Now only a queued (not yet asked) one is replaced; an asked one stays open and holds the credit (only when the payer points at that person: defect 11); a "yes" settles the share against the one held credit that is exactly what was left (netted once), and a "not yet" releases it to get its own question (`SplitAsk.h`, `heldFit`, `src/brain/splitPaid.ts`; commit `e7b2b72a`). **Still open, gated** (`RUN7_OPEN_DEFECTS` in `test/run7-e2e.spec.ts`): a bare "yes" or "1" sent more than 30 minutes after the nudge still gets the help line, with or without a credit, because only a question asked in the last `OPEN_QUESTION_MS` (30 minutes) can take a bare answer. That is the router's fail-safe against an old question capturing a stray number (owner question 8), so it is left to the owner; the nudge stays open and a reply in words is still read for it.
  8. (N1) "stop asking about Tesco and Aldi" (a list with and, or, commas) saved nothing and was not confirmed. Now each known shop, scheme or topic in the list is saved and it says "Okay, I won't ask about Tesco or Aldi again."; a word Stash does not know in the list is ignored (`noAskList`, `src/brain/knowledge.ts`; commit `526d3d89`).
  9. An affordability question whose "item" was only card or bank words ("my card ends 4821", "sort code") named that as an item and offered a search for it. Now it names no item and offers none; the reply is about the amount alone (`detailsNotItem`, `src/brain/rules.ts`; commit `526d3d89`).
  10. (final review 1) While a basket question waited, a typed spend that was part of the shopping but did not name the shop ("spent 5 on coffee") was asked about without being counted, so it could be lost or counted twice. Now it is counted at once and the same reply asks "Is that part of the £15.20 at Tesco?" (`ASK_PART_OF_ANY_SMALLER_SPEND` = `true`); a yes takes exactly that spend back out and a no leaves it. The visit's own amount is asked about, not logged (never double counted), a priced list is kept as the answer, and anything over the visit at another place is logged as usual (`basketSpendPlan`, `src/brain/basketAsk.ts`; commit `fcf1a65a`).
  11. (final review 2) A credit was held on an asked "Has Jay paid?" whatever its payer, so a yes could net a stranger's money. Now a credit is held only when its payer points at that person (their reference, or a person-shaped name starting with the first name or its initial); any other credit gets its own question and a yes marks the share paid without netting it (`payerAgrees`, `src/engine/splitMatch.ts`; commit `ee5ab596`).
  12. (final review 3) A split page link (the token opens a page showing bank details) and a `STASH-XXXX` reference could reach a model in the thread or the context. Now they are `[split link]` and `[reference]` in everything sent to a model, and the known gap about the forward message in the thread is closed (`maskSplitLinks`, `src/brain/prompt.ts`; commit `fcf1a65a`).
  13. (final review 4) A picture was downloaded even when the brain would ignore it. Now it is not fetched for a paused person, an ended free week with a price to restart with, a stopped person, or a STOP, START or "delete my data" text (`photosRead`, `src/server/inbound.ts`; commit `fcf1a65a`).
- `test/sqliteStore.spec.ts` "three processes opening at once" fails now and then under full-suite load and passes alone (seen in run 7, at tasks 9.1 and 9.2).

## Open decisions and what's next

**Open decisions.** 164 questions for the owner are listed once, de-duplicated, in `PLAN.md` section 14.1 (numbers 1 to 183; run 7 added 118 to 183, 12 Nov 2026, and the list is also in `reports/OWNER-QUESTIONS.md`; the ones the owner has settled are left unused and listed in section 14.5, ten of them on 11 Nov 2026: 69, 70, 71, 72, 82, 85, 86, 105, 106 and 109; 111 to 117 are what building those decisions left open). Each has a built default, so nothing is
blocked on them. The ones that change what people see first: the daily-cap defaults (1), reply length (7), the WhatsApp template choices (75 to 79, 97), whether to email waitlist buyers an invite (74), whether to tell a founder their subscription is paused (111),
the words of the new lines (114, 115, 117), and what is sent to a model (68).

**Before real users** (`PLAN.md` section 14.3 has the full list):
1. Accounts and keys: a paid Twilio account and WhatsApp sender, a paid LoopMessage sender (with "init conversations" if the iMessage welcome is wanted), live TrueLayer and Mono, Stripe (a live key that may cancel and update subscriptions and read Payment Links, Checkout Sessions and Charges, the webhook with every event, the customer portal, NGN charging), and `STORE_KEY`, `BANK_TOKEN_KEY` and `ANALYTICS_KEY` generated and backed up.
2. Hosting with `CLOCK_MODE=real`, `PUBLIC_BASE_URL`, `TRUST_PROXY`, Node 22.5 or newer, a persistent disk, one process.
3. WhatsApp: submit the 34 templates in `docs/whatsapp-templates.md` (68 submissions, including `waitlist_welcome`, `stash_daily_morning_why` and the founder templates) and set each SID. Until then a WhatsApp message outside the 24-hour window is not sent (recorded `no_template`, kept owed).
4. The marketing site's sign-up form posting to `POST /api/signup`, the allow-lists set to `*`, `SIGNUP_ALLOWED_ORIGINS`, `SIGNUP_PAGE_URL` and `WAITLIST_PAGE_URL`, and `LAUNCH_DATE` set on the day. The founders' buyers CSV needs no step: with `STRIPE_SECRET_KEY` the server writes it from Stripe at start and every ten minutes.
5. A sandbox check of every provider behaviour in `PLAN.md` section 14.2 before real banks and real billing are switched on.
6. Moving the live server on port 4400 (old code) to this code. Nothing in the build touches it.

**Next.** Try one real flow with a handful of people on the sandbox accounts, measuring whether they link a bank, get a first budget, and still reply in week 2: `npm run metrics` prints those two numbers (`PLAN.md` section 13).

## Your 5-minute walkthrough

1. `cd stash-assistant`. Create `.env` with `SIMULATOR=1` and `ADMIN_SECRET=` a value of at least 16 characters (for example `openssl rand -hex 24`); nothing else is needed. Then `npm ci && npm run dev`. The start-up lines are JSON; one says `Stash Assistant on http://localhost:4400 (WhatsApp: off, iMessage: off, LLM: off)`.
2. Open http://localhost:4400 and enter the admin secret once. Enter any name and a test number like `07700 900001`, tick the box, tap **Link your bank**, pick **Sam**, tap **Start**.
3. The chat shows the welcome and the first question. Tap a quick reply or **Answer questions for me**.
4. Click **Go over today**, then **End of day**, **Daily reminders on**, **Morning**, **Set a goal** (then tap "1 Yes, start it") and **End of week**. Under the hood shows why each number is what it is. **Pause** texts "pause" (a quiet pause, not STOP); **Resume** texts RESUME to turn it back on.
5. Try typing: "what can I spend today?", "spent £12 on lunch", "undo", "why".

To use real WhatsApp: a paid (upgraded) Twilio account, your number in `ALLOWED_WHATSAPP_NUMBERS`, then `npm run tunnel` and the printed URL + `/webhooks/twilio` in the sandbox's "When a message comes in" field. Set `PUBLIC_BASE_URL` to that URL (every Twilio webhook is refused without it), restart, sign up with your own number, and text "Hi Stash" first: Stash sends nothing to a number until it has texted. Details: `README.md` and `PLAN.md` sections 4 and 12.

---

# History: the prototype build of 8 Nov 2026

Everything below is the first report, kept as written. It describes the prototype before Phases 0 to 6, so some of it
is out of date; where that matters a note in italics says so.

Built 8 Nov 2026 on branch `feat/stash-assistant-prototype` (worktree
`.claude/worktrees/stash-assistant`, from `origin/main` @ 33eef132). Nothing
outside this folder changed except the two root exclusions. No production
systems were touched.

## History: where it stood on 8 Nov

**Works, and proven by running it:**

| What | How it was proved |
|---|---|
| Typecheck, 1,524 tests (33 files), scripted-week demo | `npm ci && npm run typecheck && npm test && npm run e2e`: every exit code 0 (1 test deliberately skipped: an 8-week spending-mix check pinned to the demo date only) |
| Sam's welcome is exactly the plan's: £230 a week, about £32 a day, £239 set aside | `test/copy.spec.ts`, `test/budget.spec.ts`, `test/golden/welcome-sam.md` |
| Every persona ambiguity becomes a question and isn't silently counted | `test/questions.spec.ts`, `test/e2e.spec.ts` ("every expected question kind is asked") |
| The number guard throws out invented figures | `test/guard.spec.ts` (incl. 18 adversarial formats from the fresh review), `out/guard.log` from `npm run e2e` shows 4 rejected replies |
| Anti-spam: no messages 21:30-08:00, one unprompted message a day (plus opt-in daily texts and over alerts), one question per message | `test/e2e.spec.ts`, `npm run e2e` prints "0 problems" for all four people |
| Sign-up page, chat simulator and control panel in a real browser | Signed up "Jay" through the form at 375px wide, then clicked every scenario button across Jay and Priya (two runs, nine virtual weeks) |
| App build unaffected | `git diff --stat origin/main -- . ':!stash-assistant'` = only `tsconfig.json` + `eslint.config.js`; root `jest --listTests` and root `tsc --listFilesOnly` include 0 prototype files; root `package.json`/lockfile unchanged |
| No secrets in git | `git grep` for Twilio SID/token patterns, `AIza`, and the owner's actual number, token and SID: none in `stash-assistant/` |

*Since then: the welcome became two sentences (Phase 6; Sam's is now "you've got £230 to spend this week, about £32 a day" plus one line), and the current gate numbers are in "Where it stands now".*

**Not verified (on 8 Nov):**

- **Real WhatsApp: not working yet. Blocked on the Twilio account.** The sends
  reach Twilio and are refused with error **21654 "ContentSid Required"**. That
  happens because the account is a **trial**: trial accounts deliver only
  Twilio's own messages (your sandbox join reply at 02:34 UTC was delivered and
  read), and refuse free-form messages. Our code isn't the cause: a plain `curl`
  with the same sender gets the same refusal.
  **Fix (your action, about 5 minutes):** upgrade the Twilio account (add a
  card). Then sign up with your number and the welcome goes to your WhatsApp.
  `TWILIO_WHATSAPP_FROM` in `.env` is your account's UK sandbox number, which
  is right; leave it.
  *Still the case: see "Before real users" above. A paid account only lifts the trial limit; outside the 24-hour window Twilio still needs approved templates.*
- **The live LLM path: not verified.** The `GEMINI_API_KEY` in the repo root
  `.env` returns **402 "prepayment credits are depleted"**. Stash falls back to
  its templates, as designed, so nothing breaks. **Worth checking whether the app's
  own Gemini project is on the same billing.** If it is, Atlas and other AI
  features in production may be failing too.
  *Still not verified: no model has been called since (`PLAN.md` section 14.2).*

## History: what it was on 8 Nov

Stash as an assistant you text. Synthetic bank data for four people (Sam,
salaried; Priya, student; Jay, gig worker; Alex, paid four-weekly with a
mortgage). Stash reads 12 months, works out money in, bills already spoken
for and usual spending, asks about anything it isn't sure of, then texts a
weekly budget, a daily amount, over-budget heads-ups, an end-of-day rebalance,
an optional 08:30 reminder, goals and a Sunday review.

- `src/engine/`: pure maths (detection, questions, budget, day, week, goals).
  This is the part that would port into the app or Supabase.
- `src/brain/`: understands replies (rules first, Gemini only when unsure),
  the number guard, onboarding and reactions to new transactions.
- `src/scheduler/`: the virtual clock and every timed message, plus the 26
  control-panel scenarios.
- `src/transport/`, `src/server/`, `web/`: Twilio, the HTTP API, live updates
  and the two pages.

How it was built: Wave 1 (fixtures, detection, budget maths, copy), Wave 2
(questions, brain, server, web) and Wave 3 (scheduler, scenarios, e2e) were
built by Sonnet agents in parallel. I checked and committed each wave, then a
fresh Opus reviewer read `engine/` and the guard without seeing my conclusions.
I fixed its 7 defects myself and added regression tests (`test/review-fixes.spec.ts`).

## History: bugs found and fixed after the agents finished

From the fresh review:
- An answer about money **from** a person also stopped setting aside money
  **to** them (a £650 payment dropped out). Rules now carry a direction.
- "Yes, a one-off" for one £900 Amazon order removed **every** Amazon purchase
  from usual spending. It now removes only that order.
- People whose names contain a shop name ("LEON SMITH", "R COSTA") were treated
  as shops, so their money was counted without a question.
- Two month-end paydays were read as four-weekly (×13), overstating income by 8%.
- The guard let through "fifty pounds", `_250_`, `GBP300`, Arabic-Indic digits,
  "1 000", "7 pounds", "32%" and more. It now rejects any digit it can't match.

From reading the transcripts and clicking through:
- After Jay said "yes, plan on £194 a week", the figure silently drifted to
  £146 a week. Agreed amounts are now pinned.
- An unanswered question blocked every new question forever, so New
  subscription, Price rise and Mystery money looked dead. A question unanswered
  for a day is now skipped and never asked again. When a button rightly
  produces nothing, the panel says why.
- Once the week was blown, Stash sent an over alert **and** an evening message
  every day. After the "you've gone past this week" alert it now stays quiet
  until Sunday, unless daily texts are on.
- Goals never grew ("£0 of £400 saved" weeks later). Each Sunday review now
  credits the week's set-aside amount.
- Copy: "£50 left" next to "move the £49" (rounding), "less than the £349 I
  planned on" when the plan was £194, "from Wages from …", "Got it. Got it.",
  and "£8 on haircut".
- "Answer questions for me" answered an unscripted £75 as income, adding £16 a
  week. It now picks the answer that never adds money.

## History: sample, Sam's scripted week (from `out/demo-sam.md` on 8 Nov)

```
Mon 09:00 welcome    You've got £230 to spend this week. That's about £32 a day.
Mon 09:00 question   You get about £200 from J SMITH most months. What is it? 1/2/3
Tue 12:00 over_alert Heads up: today's £48 is £15 over your £33 for today. No stress.
                     You've got £153 left for the week, about £30 a day from tomorrow.
Wed 08:30 goal       £400 by 1 Mar is £25 a week. Your week goes from £230 to £205.
Sun 18:00 review     Your week: £158 of £205 🎉 £47 left. ... Move the £47 into Holiday?
```

Arithmetic, checked by hand: Sam's £2,140 monthly salary is £493.85 a week.
Take away £238.84 set aside for bills and the £24.69 buffer, and £230.32 is
left, rounded down to **£230**. On Tuesday: £48 spent against £33 is £15
over, and £153 left over 5 days is £30.60, so **£30** a day.

*The current `out/demo-sam.md` has the shorter two-sentence welcome; the arithmetic still holds.*

## History: screenshots (8 Nov)

These were in `out/screens/` (gitignored, local only):

- `00-signup-375.png`, `01-pick-persona-375.png`, `02-welcome-375.png`: the sign-up page and the first chat at phone width.
- `03-jay-answers-desktop.png`, `04-jay-goal-chip-desktop.png`, `05-priya-after-9-weeks-desktop.png`: the three-column panel.

I didn't screenshot after every single button. Headless Chrome can't capture a
page with a live event stream open. The browser tool can, but each capture is
heavy, so I screenshotted after groups of buttons and logged every button's
result in the session.

## History: the open decisions of 8 Nov (replaced by the sections at the top)

- **Twilio:** upgrade, or move to a WhatsApp Business sender with approved
  utility templates. Production needs templates anyway for the Sunday review and
  morning texts, which start outside the 24-hour window.
- **LLM keys:** add `ANTHROPIC_API_KEY` and/or `OPENAI_API_KEY`. Which model answers is now described in `PLAN.md` section 1.3.
- **Known limits (8 Nov):** a single payment from a person answered "income" is spread as weekly income; a subscription confirmed once stays set aside even if it later stops; over alerts can fire for tiny amounts; `npm audit` showed 3 moderate advisories. All of these still hold and are in "Known limits now".
- **Next (8 Nov):** pick one persona flow to try with 5-10 real people on the sandbox, measuring whether they answer the first question and still reply in week 2. The current version of this is in "What's next" above.
