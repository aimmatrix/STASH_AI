# Stash Assistant: privacy policy additions (DRAFT)

Status: draft for the owner to review. Nothing here is live. `PRIVACY_POLICY.md` and the website are not edited.
Written 14 Nov 2026 (rework round 1 after review) against the code in this worktree; gaps closed in code by run 9 task 24.1 updated 15 Nov 2026. Each section says which switch it depends on; if the switch is off, that section does not apply and can be left out of the live policy until the feature goes live. Lines marked `[OWNER: ...]` are gaps or disagreements the owner must settle before this is published.

"We" means Stash. "You" means the person using Stash Assistant.

---

## 1. Photos of receipts and banking app screens
*Only when `MEDIA_ENABLED=1`. Keeping payments from a banking app screen also needs `SCREENSHOT_ENABLED=1`.*

**Every photo is sent to be read.** When you send a photo, we send it to OpenAI, through its API, in one request. That request first works out what the photo is (a receipt, a banking app screen, or something else) and reads what it shows. Stash does not control what OpenAI does with it afterwards. We do not read shelf photos.

**What we keep, by kind of photo.**
- *A receipt:* we read the shop, the day, the total and the items (names, quantities and prices). We keep those in your own record. If the items add up to the total, each item's shop, name, price and day is also added to a shared price list that helps other people. Each shared row carries a coded tag, not your name or number, that we can link back to you. That is how "delete my data" takes your entries back out.
- *A banking app screen:* the same request also reads the payments and the balance on screen, so everything visible on it goes to OpenAI. We do not keep the balance. We keep the payments only when `SCREENSHOT_ENABLED=1`, you have no linked bank, and you say yes to "Add them?". They are then saved as your own spending. Otherwise nothing from the screen is kept.
- *Anything else:* nothing is kept.

**We never keep the photo itself.** It is held in memory while it is read, then it is gone. It is never saved to our database, our message history or our logs.

**What OpenAI says it keeps.** From OpenAI's own published terms:
- Data sent to the API is not used to train its models unless you opt in ("As of March 1, 2023, data sent to the OpenAI API is not used to train or improve OpenAI models (unless you explicitly opt in to share data with us)").
- "By default, abuse monitoring logs are generated for all API feature usage and retained for up to 30 days, unless longer retention is required by law, or is reasonably necessary to protect our services or any third party from harm." Those logs may contain prompts and responses.
- For image inputs, OpenAI scans for child sexual abuse material, and a flagged image "will be retained for manual review".
Sources: https://developers.openai.com/api/docs/guides/your-data (table row `/v1/chat/completions`: 30 days abuse monitoring, no stored application state) and https://openai.com/enterprise-privacy/ ("OpenAI may securely retain API inputs and outputs for up to 30 days to provide the services and to identify abuse. After 30 days, API inputs and outputs are removed from our systems, unless we are legally required to retain them.").
`[OWNER: say whether the OpenAI account has Zero Data Retention or Modified Abuse Monitoring approved. The code does not set it. Without it, the 30-day line above is the honest one.]`

**Your messaging provider.** The photo reaches us through WhatsApp (Twilio and Meta) or iMessage (LoopMessage). Those services handle the photo under their own terms. We never ask them to delete it.
`[OWNER: add one line on how long Twilio, Meta and LoopMessage keep message media. Not checked here. Stash's code does not delete the media on their side.]`

**If no reader is set up.** If no AI key that can read images is set, we do not read the photo and send it nowhere. You get the line "I can't read photos just now."
`[OWNER: the provider is chosen by which key is set (OpenAI first, then Claude, then Gemini). Brief says OpenAI, code does: the first keyed provider, or the list in LLM_PROVIDERS, tried in order, so a photo goes to the next provider if the first fails. The OpenAI wording above is true while OPENAI_API_KEY is set and LLM_PROVIDERS is unset or names only openai. Otherwise name Anthropic and Google too, with their terms.]`

## 2. Searching for prices and products
*Only when `SEARCH_ENABLED=1` and a Parallel key is set.*

**What we send to Parallel.** Only the product or item words (for example "wireless headphones", or "semi skimmed milk" with a shop name), any "must have" words, new or used, a price cap you typed yourself, and the country and currency. We never send your message, your user ID, your balance or your plan.
Before anything is sent, we remove phone numbers, email addresses and account or sort-code style numbers, and we cut off who a gift is for ("a bag for Sarah" searches "bag"). Links and control characters are stripped.
`[OWNER: brief says never a name. Code removes numbers and emails always, and removes names only where they stand as who-it-is-for or as a leading name ("Sarah's bag", "find Sarah a bag"). A name placed elsewhere in the item words is not recognised and would be sent. Say "we remove names where we can" in the live policy, not "never".]`
The product pages Parallel finds are read by our AI model (see section 1 for the provider) to pick out the price. That step gets the cleaned product words and public page text, nothing else.
`[OWNER: what Parallel itself keeps about a search is not checked here. Add it from Parallel's published terms.]`

**What we store.** Prices found are stored for other people without anything about you:
- a price row holds the item, the main shop, the price, whether it is a loyalty-card price, the page address (no query string), the day seen and the offer's end date;
- a stored "find" holds the cleaned product words, price cap and condition, the time checked, and for each option the page title, shop, price, page address, day read and delivery cost.
No name, phone number, user ID or message is in either, and neither carries a tag that links back to you.

**How long.** A stored grocery price is reused for 7 days (`SEARCH_PRICE_FRESH_DAYS`) and deleted once it is more than 30 days old (`PRICE_ROW_DAYS`). A stored find is reused for 24 hours (`FIND_REUSE_HOURS`); older finds are deleted the next time one is saved, and in any case once they are more than 30 days old. The clean-up runs when the service starts and then once a day.

**Switch.** Off by default. Found prices and finds are stored and reused only when `SEARCH_ENABLED=1` and `SHARE_SEARCH_PRICES=1` (exactly `1`; unset, `0`, `true`, `yes` or anything else is off), because Parallel has not agreed to price reuse. Off, nothing is read from or written to the stored rows, and each search belongs only to the person who asked.

## 3. Bank details and pay links for splits
*Only when `SPLIT_ENABLED=1`.*

**What we keep.** If you tell us how to be paid back (UK sort code, account number and account name; Nigeria: bank, NUBAN and account name; or a pay link such as monzo.me), we read it back and ask you to confirm. Until you say yes, the details wait as a draft in your own record. We use them only after your yes. Your record is stored with strong encryption (AES-256-GCM) in our database. The details are not sent to an AI model, not written to our logs or analytics, and in the chat history your message is replaced by a placeholder once read.
If you have a linked bank, we may take your own account number from the bank and keep it, encrypted, so we can offer "Use your Monzo account ending 4821?". It is moved onto your split pages only after your yes. It is removed on a no, once used, or when you say "forget my bank details".

**How it travels.** You send bank details to us, and we read them back, as a WhatsApp or iMessage message. Twilio and Meta (WhatsApp) or LoopMessage (iMessage) carry and keep that message under their own terms.
`[OWNER: Twilio message-body retention. Not checked here. Name how long Twilio, Meta and LoopMessage keep message text, which includes bank details.]`

**Where it is shown.** On the split page you share: your bank details or pay link appear on each person's own payment page, so your friend can pay you. Anyone who has the link can open the page. When we read the details back to you in chat, we show the account name you gave and only the last four digits of the number.

**Removing it.** Say "forget my bank details" and we delete them from your record. Confirmed "forget everything" also deletes them. Your split pages then stop showing them and tell your friend to ask you how to pay. "Delete my data" removes your record (see section 6 for what it does not reach).
Encrypted database backups can still hold an earlier copy for up to 30 days (`BACKUP_KEEP_DAYS`): each backup run deletes the backups beside it that are older than that. Backups are encrypted with the same key as the database.

## 4. Request pages (what your friend sees)
*Only when `SPLIT_ENABLED=1`.*

**What a friend sees.** The page shows your first name, what the bill was for, each person on the split with their name and what they owe or have paid, and, on a person's own page, how to pay you and their payment reference. It never shows your phone number, email or any other split. If you added bank details, it shows the account name you gave, which may include your surname. The page sets no cookies, loads nothing from other sites, and tapping "I've paid" only marks that person as "paid" for you to check. Nothing about the friend is stored beyond that tap. We hold no phone number or email for your friends, and we never message them.

**How long it lives.** A page works for 60 days after it was made (`SPLIT_LINK_DAYS`). It ends sooner when everyone has paid, when the split is cancelled, or when you send STOP. After STOP the pages stay ended, even if you send START later. A wrong or ended link shows one plain "This link isn't working" page that says nothing about anyone. The page is not indexed by search engines. The split itself, with your friends' names and amounts, stays in your record after its page ends.

## 5. Money you owe, and names we remember
*Money owed: only when `OWE_ENABLED=1`. Remembered payer names: only when `SPLIT_ENABLED=1` (the "Is this from Max?" question; `URGENT_NOTES_ENABLED=1` only changes whether it goes as its own message).*

**Money owed.** If you say "I owe Jay £20", we save a note: Jay's first name (never a surname), the amount, what it was for, when Jay needs it and the day to remind you. The note never holds a bank detail. We never contact Jay. A reminder goes to you only, and it can contain Jay's first name and the amount. Stash never pays anyone or holds money.
The note itself is not put in a model prompt or a log. The last few chat messages (for example "I owe Jay £20 for dinner" and our reply) can be sent to our AI model when you write later, but numbers and account details are cleaned from them first, and the name of anyone on a money-owed note is replaced with "someone" (`OWE_NAMES_TO_MODEL` is off). Your own new message is cleaned the same way.

**Payer names.** If a payment from "A SMITH" comes in and you confirm it is from Max, we remember that "A SMITH" is Max, so next time we do not ask. The bank's payer name can include a surname. It is kept in your record, never shown in "what do you remember", and never sent to an AI model. The question is sent to you only.

**Removing them.** "Forget Max" and a confirmed "forget everything" delete a remembered payer name from your record. Anything else you ask us to forget (a plan, a fact, a loyalty card, a usual shop) is deleted too, not hidden. "Forget everything" asks you to confirm first; after your yes it also deletes every money-owed note that is closed (paid or cancelled), with the friend's name on it. Notes still open stay until you close them, because they hold reminders you asked for. "Cancel what I owe Jay" or "paid Jay" closes a note; it stays in your record, so you can undo it, until "forget everything" or "delete my data". "Delete my data" removes your record (see section 6).
Two things are kept as bare markers after "forget", and hold nothing about you: that you lifted a "stop asking about" (so we know when), and the shop of a usual basket you asked us to forget (so we never work it out again from the same receipts; its items are deleted).

## 6. Other providers, deleting, and keeping
*Applies whenever any section above is on.*

**What "delete my data" does.** It removes your record and your entries in the shared price list. It does not reach: the coded usage events we keep for counting (they hold no name, number, text or amount, only a coded tag for you; deleted after 13 months), encrypted backups (deleted after 30 days), or the copies WhatsApp, Meta, Twilio, LoopMessage, OpenAI and Parallel hold under their own terms.

`[OWNER: transfers outside the UK. Photos go to OpenAI, searches to Parallel, messages to Twilio, Meta and LoopMessage. Name the safeguard for each transfer, and confirm a data processing agreement is in place with each of OpenAI, Parallel, Twilio/Meta and LoopMessage.]`
**How long the coded usage events are kept.** 13 months (`USAGE_EVENT_MONTHS`). Older ones are deleted when the service starts and then once a day.
`[OWNER: how long closed splits are kept (friends' names). Code keeps them in your record until "delete my data"; split names stay after a page ends (STOP only ends the page). Closed owe notes go with "forget everything" (section 5), otherwise also stay until "delete my data". Decide a period, or say "until you delete your data".]`

---

## Checked against

Photos (rework items 2, 9, 11)
- Every photo is sent to one vision call that classifies it first, and reads screenshot payments and balance in the same call: `src/media/read.ts` (`readImagePrompt`, `readImage`, `parseImageRead`), called for each photo from `src/brain/receiptTurn.ts`. No shelf-photo reading anywhere in `src/media/` or `src/brain/`.
- Screenshot payments kept only after a yes, only with `SCREENSHOT_ENABLED=1`, only with no linked bank; balance only checked for currency, never kept: `src/brain/screenshotTurn.ts` (header), `src/brain/receiptTurn.ts` (lines 295 to 304: flag off gives `SCREENSHOT_NOT_YET_LINE`), `src/receipts/screenshot.ts` (`balance` used only for the currency check, line 137).
- Photo read into memory only; never written, no log: `src/media/vision.ts` (header), `src/media/fetch.ts` (header, `readCapped`), `src/server/inbound.ts` (the only log line is a count and reason words), `src/brain/receiptTurn.ts` (PRIVACY note), `src/server/routes.ts` (simulator images "never stored").
- Receipt data kept (shop, day, total, items): `src/media/read.ts` (`ReceiptSchema`), `src/brain/receiptTurn.ts`, `src/receipts/receipt.ts`.
- Item lines shared with a coded tag, removed on delete: `src/brain/receiptTurn.ts` (`sharePrices`), `src/prices/book.ts` (header lines 7 to 12: contributors are keyed hashes re-made per item by `forgetUser`), `src/brain/identity.ts` (`removeUser`).
- Photo sent to OpenAI as base64 in one request, `store` not set: `src/brain/openai.ts` (`vision`, `call`).
- Provider choice and fallback: `src/brain/llm.ts` (`DEFAULT_PROVIDER_ORDER`, `configuredProviders` lines 74 to 78, `chainLlm` lines 104 to 106: `firstAnswer` tries the next reader when one returns null).
- No image-reading key: `src/media/read.ts` (`readImage` returns the no-model line, no call), `src/media/lines.ts` (`MEDIA_NO_MODEL_LINE`), `src/brain/llm.ts` (`withMediaGate`).
- Media deleted on Twilio's side: no such call anywhere in `src/` (searched `MediaUrl`, delete).
- OpenAI wording: the two openai.com pages linked in section 1, read 14 Nov 2026.

Search (rework item 6)
- What is sent: `src/search/parallel.ts` (`cleanInput`, `buildSearchPayload`, Privacy note), `src/search/grocery.ts` (`buildGrocerySearchPayload`, `groceryQuery`), `src/search/offers.ts` (`sanitizeFreeText`, `sanitizeShoppingRequest`).
- Numbers and emails removed: `src/search/intent.ts` (`maskForSearch`), `src/engine/categoryLibrary.ts` (`maskAccountLike`). Names removed only in some positions: `src/search/intent.ts` (`withoutPeople`, `personLead`, `buildShoppingRequest`).
- A cap goes to Parallel only if typed: `src/search/intent.ts` (`budgetSource 'suggested'`), `src/search/pipeline.ts` (about line 250).
- The page-reading model gets only the wanted item, must-haves, currency, country, quantity and condition (finds), or item, shop, currency and country (groceries), plus page text; no price cap: `src/search/pipeline.ts` (`wantedBlock`, lines 416 to 424), `src/search/grocery.ts` (line 710).
- Stored rows hold no person and no tag: `src/prices/book.ts` (`SearchedPriceRow`, `SearchedPriceObservation`), `src/store/finds.ts` (header), `src/store/sqlite.ts` (tables `searched_prices`, `searched_finds`).
- Switch and reuse windows: `src/prices/book.ts` (`shareSearchPrices`, `SEARCH_PRICE_FRESH_DAYS = 7`), `src/search/service.ts` (`FIND_REUSE_HOURS = 24`, `keptFindAt`, `lookupGroceryPrice`), `src/store/sqlite.ts` (finds deleted by the next write).
- Clean-up (run 9 task 24.1): `src/prices/book.ts` (`PRICE_ROW_DAYS = 30`, `pruneSearched`), `src/store/retention.ts` (`pruneOldData`, cut-offs, `PRUNE_EVERY_MS`), `src/store/sqlite.ts` (`pruneOld`, `pruneIfDue`: on open and at most once a day after a save; finds older than 30 days go too).

Bank details and splits (rework items 7, 8, 11)
- Encrypted at rest (AES-256-GCM), whole record sealed; the server uses it: `src/store/sqlite.ts` (header, `createSealer`), `src/server/index.ts`.
- Draft held in the record before the yes (`FlowState` type `payee`, field `draft`): `src/types.ts` (about line 609), `src/brain/payeeTurn.ts`.
- Confirm before saving; not sent to a model, log or analytics; read-back shows account name and last four digits; thread records the masked form: `src/brain/payeeTurn.ts` (header, lines 36 to 40).
- Linked bank: own account number kept sealed by the bank vault, offered as "ending 4821", removed on a no, once used, or by forget: `src/types.ts` (`BankSync.payeeOffer`, lines 353 to 359), `src/bank/state.ts` (`payeeOfferFrom`, line 55), `src/brain/payeeTurn.ts` (lines 473 to 476), `src/brain/knowledge.ts` (`forgetAllNow` deletes `state.bank.payeeOffer`).
- Shown on the shared page, including the account name as typed: `src/split/page.ts` (`publicPayee`, `howToPay`, `buildSplitView`, lines 69 to 72 and 139 to 150).
- Forget removes it; the page reads `state.payee` live: `src/brain/knowledge.ts` (`forgetKnowledgeRequest`, `forgetAllNow`).
- Backups deleted after 30 days: `src/store/retention.ts` (`BACKUP_KEEP_DAYS = 30`), `src/store/backup.ts` (`pruneOldBackups`: only files that open as a Stash database, never a live one), run by `scripts/backup.ts` after each backup.

Request pages (rework item 1)
- What the page shows (account name may hold a surname: `src/brain/payeeTurn.ts` lines 27 to 28), no cookies, nothing stored about the friend: `src/split/page.ts`, `src/server/splitRoutes.ts` (headers, "Never logs a token, a name, an amount or a payee detail"), `web/split.js` (no cookie, storage or fetch).
- 60 days, ends when all paid or cancelled: `src/split/token.ts` (`SPLIT_LINK_DAYS`, `splitLinkLive`).
- STOP ends pages only, the splits stay: `src/brain/stop.ts` (header lines 15 to 17, `endSplitPages`), `src/server/splitRoutes.ts` (`lookup`). Friends never messaged: `SplitPerson` in `src/types.ts` holds no phone or email.

Money owed and names (rework items 3, 4)
- Owe note fields, first name only, reminder to the person: `src/brain/oweTurn.ts` (header, `oweUrgentDue`), `src/types.ts` (`OweRecord`), `src/transport/templates.ts` (`oweReminderTemplate`).
- Recent chat reaches the model with numbers masked and owe names replaced: `src/brain/context.ts` (`recentTurns`; `namesToRedact` adds every `state.owes` name, `OWE_NAMES_TO_MODEL = false`), `src/brain/prompt.ts` (`scrubForModel`, `maskForModel`, `userTextForModel`: names replaced through `ai.redact`).
- Notes kept after cancel or paid, so undo works: `src/brain/oweTurn.ts` (status change only). Closed notes deleted by the yes to "forget everything" (and the one-step forget with knowledge off), their undo copies emptied: `src/brain/memoryTurn.ts` (`dropClosedOwes`, `forgetEverythingNow`).
- "Forget" deletes: plans and facts spliced out in `src/brain/memory.ts` (`forgetRequest`); knowledge items are marked by `src/brain/knowledge.ts` and then deleted by `src/brain/memoryTurn.ts` (`dropForgotten`, which keeps only the no_ask and emptied usual_basket markers); "forget everything" asks first: `src/brain/knowledge.ts`, `FORGET_ALL_KEY`.
- Tests: `test/run9Retention.spec.ts`.
- Payer alias: `src/brain/knowledge.ts` (`setPayerAlias`, `termsFor`, comment on prompts), `src/brain/splitPaid.ts` (header, `live` gate is `splitOn()`).

Deleting (rework items 5, 10)
- `removeUser` removes the record, price-book keys and category-library votes only: `src/brain/identity.ts`; `remove` deletes only the `users` row: `src/store/sqlite.ts` (lines 691 to 697). The `events` table (coded `user_key`, no name or text) is not touched by delete: `src/store/sqlite.ts` (`events` schema); it is pruned after 13 months (`src/store/retention.ts` `USAGE_EVENT_MONTHS = 13`, `usageEventCutoff`). Backups copy every table: `src/store/backup.ts`.
