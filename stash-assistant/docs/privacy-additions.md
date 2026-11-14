# Stash Assistant: privacy policy additions (DRAFT)

Status: draft for the owner to review. Nothing here is live. `PRIVACY_POLICY.md` and the website are not edited.
Written 14 Nov 2026 against the code in this worktree. Each section says which switch it depends on; if the switch is off, that section does not apply and can be left out of the live policy until the feature goes live. Lines marked `[OWNER: ...]` are gaps or disagreements the owner must settle before this is published.

"We" means Stash. "You" means the person using Stash Assistant.

---

## 1. Photos of receipts and shelves
*Only when `MEDIA_ENABLED=1`.*

**What we read.** If you send a photo of a receipt, we read the shop, the day, the total and the items (names, quantities and prices). If the photo is something else, we do not use it.

**What we keep.** We do not keep the photo. It is held in memory while it is read, then it is gone. It is never saved to our database, our message history or our logs. We keep what we read: the shop, the day, the total and the items, in your own record. If the items add up to the total, each item's shop, name, price and day are also added to a shared price list that helps other people. That list holds no name, phone number or account number. Deleting your data takes your entries back out of it.

**Who else sees the photo.** To read it, we send the photo to OpenAI, through its API. We send it only to be read. Stash does not control what OpenAI does with it afterwards. OpenAI's own published terms say:
- Data sent to the API is not used to train its models unless you opt in ("As of March 1, 2023, data sent to the OpenAI API is not used to train or improve OpenAI models (unless you explicitly opt in to share data with us)").
- "By default, abuse monitoring logs are generated for all API feature usage and retained for up to 30 days, unless longer retention is required by law, or is reasonably necessary to protect our services or any third party from harm." Those logs may contain prompts and responses.
- For image inputs, OpenAI scans for child sexual abuse material, and a flagged image "will be retained for manual review".
Sources: https://developers.openai.com/api/docs/guides/your-data (table row `/v1/chat/completions`: 30 days abuse monitoring, no stored application state) and https://openai.com/enterprise-privacy/ ("OpenAI may securely retain API inputs and outputs for up to 30 days to provide the services and to identify abuse. After 30 days, API inputs and outputs are removed from our systems, unless we are legally required to retain them.").
`[OWNER: say whether the OpenAI account has Zero Data Retention or Modified Abuse Monitoring approved. The code does not set it. Without it, the 30-day line above is the honest one.]`

**Your messaging provider.** The photo reaches us through WhatsApp (Twilio) or iMessage (LoopMessage). Those services handle the photo under their own terms. We never ask them to delete it.
`[OWNER: add one line on how long Twilio and LoopMessage keep message media. Not checked here. Stash's code does not delete the media on their side.]`

**If no reader is set up.** If no AI key that can read images is set, we do not read the photo and send it nowhere. You get the line "I can't read photos just now."
`[OWNER: the provider is chosen by which key is set (OpenAI first, then Claude, then Gemini; LLM_PROVIDERS can list several). Brief says OpenAI, code does: whichever keyed provider comes first. The OpenAI wording above is true only while no other image-reading key is set on Railway, or LLM_PROVIDERS names only openai.]`

## 2. Searching for prices and products
*Only when `SEARCH_ENABLED=1` and a Parallel key is set.*

**What we send to Parallel.** Only the product or item words (for example "wireless headphones", or "semi skimmed milk" with a shop name), any "must have" words, new or used, a price cap you typed yourself, and the country and currency. We never send your message, your name, your user ID, your balance or your plan.
Before anything is sent, we remove phone numbers, email addresses and account or sort-code style numbers, and we cut off who a gift is for ("a bag for Sarah" searches "bag"). Links and control characters are stripped.
`[OWNER: brief says never a name. Code removes numbers and emails always, and removes names only where they stand as who-it-is-for or as a leading name ("Sarah's bag", "find Sarah a bag"). A name placed elsewhere in the item words is not recognised and would be sent. Say "we remove names where we can" in the live policy, not "never".]`
The product pages Parallel finds are read by our AI model (see section 1 for the provider) to pick out the price. That step gets the same cleaned product words (and your typed price cap, if any) plus public page text, nothing else.
`[OWNER: what Parallel itself keeps about a search is not checked here. Add it from Parallel's published terms.]`

**What we store.** Prices found are stored for other people without anything about you:
- a price row holds the item, the main shop, the price, whether it is a loyalty-card price, the page address (no query string), the day seen and the offer's end date;
- a stored "find" holds the cleaned product words, price cap and condition, the time checked, and for each option the page title, shop, price, page address, day read and delivery cost.
No name, phone number, user ID or message is in either.

**How long.** A stored grocery price is reused for 7 days (`SEARCH_PRICE_FRESH_DAYS`). A stored find is reused for 24 hours (`FIND_REUSE_HOURS`), and older finds are deleted the next time one is saved. Older grocery price rows are not reused but are not deleted on a timer either; they are replaced when the same item is searched again.
`[OWNER: decide whether to add a clean-up for old searched price rows. Today they stay in the table, unused, until replaced.]`

**Switch.** `SHARE_SEARCH_PRICES=0` (also `false`, `off`, `no`) stops both storing and reusing found prices and finds. Each search then belongs only to the person who asked.

## 3. Bank details and pay links for splits
*Only when `SPLIT_ENABLED=1`.*

**What we keep.** If you tell us how to be paid back (UK sort code, account number and account name; Nigeria: bank, NUBAN and account name; or a pay link such as monzo.me), we ask you to confirm it first. We keep it only after you say yes. It is stored inside your own record, which is encrypted in our database (AES-256-GCM). It is not sent to an AI model, not written to our logs or analytics, and your own message is replaced in the chat history by a placeholder once read.

**Where it is shown.** On the split page you share: your bank details or pay link appear on each person's own payment page, so your friend can pay you. Anyone who has the link can open the page. When we write the details back to you in chat, we show only the last four digits.

**Removing it.** Say "forget my bank details" and we delete them from your record. "Forget everything" also deletes them. Your split pages then stop showing them and tell your friend to ask you how to pay. "Delete my data" removes your whole record.
`[OWNER: encrypted database backups made with the backup command (store/backup.ts) can still hold earlier copies. Backups are encrypted with the same key. Decide how long backups are kept and say so.]`

## 4. Request pages (what your friend sees)
*Only when `SPLIT_ENABLED=1`.*

**What a friend sees.** The page shows your first name, what the bill was for, each person on the split with their name and what they owe or have paid, and, on a person's own page, how to pay you and their payment reference. It never shows your phone, email, surname or any other split. It sets no cookies, loads nothing from other sites, and tapping "I've paid" only marks that person as "paid" for you to check. Nothing about the friend is stored beyond that tap. We hold no phone number or email for your friends, and we never message them.

**How long it lives.** A page works for 60 days after it was made (`SPLIT_LINK_DAYS`). It ends sooner when everyone has paid, when the split is cancelled, or when you send STOP. After STOP the pages stay ended, even if you send START later. A wrong or ended link shows one plain "This link isn't working" page that says nothing about anyone. The page is not indexed by search engines.

## 5. Money you owe, and names we remember
*Money owed: only when `OWE_ENABLED=1`. Remembered payer names: only when `SPLIT_ENABLED=1` (the "Is this from Max?" question; `URGENT_NOTES_ENABLED=1` only changes whether it goes as its own message).*

**Money owed.** If you say "I owe Jay £20", we save a note: Jay's first name (never a surname), the amount, what it was for, when Jay needs it and the day to remind you. It never holds a bank detail and is never put in a message to an AI model or a log. We never contact Jay. A reminder goes to you only, and it can contain Jay's first name and the amount. Stash never pays anyone or holds money.

**Payer names.** If a payment from "A SMITH" comes in and you confirm it is from Max, we remember that "A SMITH" is Max, so next time we do not ask. The bank's payer name can include a surname. It is kept in your encrypted record, never shown in "what do you remember", and never sent to an AI model. The question is sent to you only.

**Removing them.** "Forget Max" removes that remembered payer name. "Forget everything" removes every remembered item. "Delete my data" removes everything, including money-owed notes and split names.
`[OWNER: the brief says money-owed notes can be removed. Code: "cancel what I owe Jay" or "paid Jay" closes a note but keeps it, with Jay's first name, in your record until "delete my data". "Forget everything" does not touch money-owed notes. Remembered items marked forgotten also stay in the record, hidden and unused, until "delete my data". Either change the code to delete them, or word the live policy as "closed and hidden", not "deleted".]`

---

## Checked against

Photos
- Photo read into memory only; never written, no log: `src/media/vision.ts` (header), `src/media/fetch.ts` (header, `readCapped`), `src/server/inbound.ts` (lines 23 to 26, 201: the only log line is a count and reason words), `src/brain/receiptTurn.ts` (PRIVACY note), `src/server/routes.ts` (simulator images "never stored").
- What is read and kept (shop, day, total, items): `src/media/read.ts` (`ReceiptSchema`, `readImagePrompt`), `src/brain/receiptTurn.ts`, `src/receipts/receipt.ts`.
- Item lines to shared price list without a name, removed on delete: `src/brain/receiptTurn.ts` (`sharePrices`), `src/prices/book.ts` (header: contributors are keyed hashes, `forgetUser`), `src/brain/identity.ts` (`removeUser`).
- Photo sent to OpenAI as base64 in one request: `src/brain/openai.ts` (`vision`, `call`). Provider choice: `src/brain/llm.ts` (`DEFAULT_PROVIDER_ORDER`, `createLlm`). `store` is not set in the request body: `src/brain/openai.ts`.
- No image-reading key: `src/media/read.ts` (`readImage` returns the no-model line, no call), `src/media/lines.ts` (`MEDIA_NO_MODEL_LINE`), `src/brain/llm.ts` (`withMediaGate`).
- Media deleted on Twilio's side: no such call anywhere in `src/` (searched `MediaUrl`, delete).
- OpenAI wording: the two openai.com pages linked in section 1, read 14 Nov 2026.

Search
- What is sent: `src/search/parallel.ts` (`cleanInput`, `buildSearchPayload`, Privacy note), `src/search/grocery.ts` (`buildGrocerySearchPayload`, `groceryQuery`), `src/search/offers.ts` (`sanitizeFreeText`, `sanitizeShoppingRequest`).
- Numbers, emails removed: `src/search/intent.ts` (`maskForSearch`), `src/engine/categoryLibrary.ts` (`maskAccountLike`). Names removed only in some positions: `src/search/intent.ts` (`withoutPeople`, `personLead`, `buildShoppingRequest`).
- A cap goes only if typed: `src/search/intent.ts` (`budgetSource 'suggested'`), `src/search/pipeline.ts` (around line 250).
- Stored rows hold no person: `src/prices/book.ts` (`SearchedPriceRow`, `SearchedPriceObservation`), `src/store/finds.ts` (header), `src/store/sqlite.ts` (tables `searched_prices`, `searched_finds`).
- Switch and reuse windows: `src/prices/book.ts` (`shareSearchPrices`, `SEARCH_PRICE_FRESH_DAYS = 7`), `src/search/service.ts` (`FIND_REUSE_HOURS = 24`, `keptFindAt`, `lookupGroceryPrice`), `src/store/sqlite.ts` (line 301: finds deleted by the next write).

Bank details and splits
- Encrypted at rest: `src/store/sqlite.ts` (header, `createSealer`, AES-256-GCM; the server uses it: `src/server/index.ts`).
- Confirm before saving, not sent to a model or log, last four digits only: `src/brain/payeeTurn.ts` (header).
- Shown on the shared page: `src/split/page.ts` (`publicPayee`, `howToPay`, `buildSplitView`).
- Forget removes it: `src/brain/knowledge.ts` (`forgetKnowledgeRequest`, `forgetAllNow`; the page reads `state.payee` live).

Request pages
- What the page shows, no cookies, nothing stored about the friend: `src/split/page.ts`, `src/server/splitRoutes.ts` (headers, "Never logs a token, a name, an amount or a payee detail"), `web/split.js` (no cookie, storage or fetch).
- 60 days, ends when all paid or cancelled: `src/split/token.ts` (`SPLIT_LINK_DAYS`, `splitLinkLive`).
- STOP ends pages for good: `src/brain/stop.ts` (`endSplitPages`), `src/server/splitRoutes.ts` (`lookup`). Friends never messaged: `SplitPerson` in `src/types.ts` holds no phone or email.

Money owed and names
- Owe note fields, first name only, reminder to the person: `src/brain/oweTurn.ts` (header, `oweUrgentDue`), `src/types.ts` (`OweRecord`), `src/transport/templates.ts` (`oweReminderTemplate`).
- Notes kept after cancel or paid: `src/brain/oweTurn.ts` (status change only), `src/brain/knowledge.ts` (`forgetAllNow` does not touch `state.owes`).
- Payer alias: `src/brain/knowledge.ts` (`setPayerAlias`, `termsFor`, comment on prompts), `src/brain/splitPaid.ts` (header, `live` gate is `splitOn()`).
- Delete my data removes everything: `src/brain/identity.ts` (`removeUser`), `src/brain/stop.ts`.
