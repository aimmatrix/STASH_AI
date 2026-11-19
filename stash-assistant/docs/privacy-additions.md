# Stash Assistant: privacy policy additions (DRAFT)

Status: draft for the owner to review. Nothing here is live. The final wording is on a separate branch (`docs/privacy-assistant-additions`, `PRIVACY_POLICY.md` and `marketing-site/privacy/index.html`), not yet merged or published.
Written 14 Nov 2026 (rework round 1 after review) against the code in this worktree; gaps closed in code by run 9 task 24.1, and the provider and owner gaps closed on 15 Nov 2026 from public terms checked that day and the owner's answers (see "Provider terms" at the end). Each section says which switch it depends on; if the switch is off, that section does not apply and can be left out of the live policy until the feature goes live. Lines marked `[OWNER: ...]` are gaps the owner must still settle before this is published.

"We" means Stash. "You" means the person using Stash Assistant.

---

## 1. Photos of receipts and banking app screens
*Only when `MEDIA_ENABLED=1`. Keeping payments from a banking app screen also needs `SCREENSHOT_ENABLED=1`.*

**Every photo is sent to be read.** When you send a photo, we send it to our AI model provider, Google (the Gemini API), in one request. That request first works out what the photo is (a receipt, a banking app screen, or something else) and reads what it shows. We do not read shelf photos.

**What we keep, by kind of photo.**
- *A receipt:* we read the shop, the day, the total and the items (names, quantities and prices). We keep those in your own record. If the items add up to the total, each item's shop, name, price and day is also added to a shared price list that helps other people. Each shared row carries a coded tag, not your name or number, that we can link back to you. That is how "delete my data" takes your entries back out.
- *A banking app screen:* the same request also reads the payments and the balance on screen, so everything visible on it goes to Google. We do not keep the balance. We keep the payments only when `SCREENSHOT_ENABLED=1`, you have no linked bank, and you say yes to "Add them?". They are then saved as your own spending. Otherwise nothing from the screen is kept.
- *Anything else:* nothing is kept.

**We never keep the photo itself.** It is held in memory while it is read, then it is gone. It is never saved to our database, our message history or our logs.

**What Google keeps.** Every request we send to Google carries the Gemini API's `store: false` setting, which opts that request out of Google's request logging (a Google project made on or after 26 Oct 2026 otherwise logs requests for 55 days; ai.google.dev/api/generate-content, checked 19 Nov 2026). What Google keeps for abuse checks, and whether it may use requests to improve its products, depend on the tier our key is on: see "Outside providers: what each keeps" below. `[OWNER: confirm the key's Google project is on the paid tier, and the data processing terms that apply (ai.google.dev/gemini-api/terms), before publishing. The xAI agreement of 15 Nov does not cover Google.]`

**Our model provider.** Our AI model provider is Google (the Gemini API). Our software can also work with other model providers (xAI, OpenAI and Anthropic). We would update this policy before switching to any of them.
*(Code note, not for the live policy: the provider is chosen by which key is set, or by `LLM_PROVIDERS`; see `src/brain/llm.ts`. The Google wording is true while `GEMINI_API_KEY` is set and neither `OPENAI_API_KEY` nor `ANTHROPIC_API_KEY` is (unset `LLM_PROVIDERS` uses the first of openai, claude, gemini, xai that has a key), or while `LLM_PROVIDERS` names only `gemini`. If another key is added, this section must change first.)*

**Your messaging provider.** The photo reaches us through WhatsApp (carried by Twilio, on Meta's WhatsApp service) or iMessage (carried by LoopMessage). They keep it under their own terms, set out in section 6. We never ask them to delete it.

**Photos held for a few seconds (only when `PHOTO_WAIT_ENABLED=1`).** When you send a photo with no words, we wait a few seconds (8 by default, never more than 20) in case you add a message about it, then read the photo and your message together. During that wait the photo is held in memory only, exactly as while it is read: it is not saved anywhere. If you send STOP or "delete my data" during the wait, the photo is dropped without being read.

**If no reader is set up.** If no AI key that can read images is set, we do not read the photo and send it nowhere. You get the line "I can't read photos just now."

## 2. Searching for prices and products
*Only when `SEARCH_ENABLED=1` and a Parallel key is set.*

**What we send to Parallel.** Only the product or item words (for example "wireless headphones", or "semi skimmed milk" with a shop name), any "must have" words, new or used, a price cap you typed yourself, and the country and currency. We never send your message, your user ID, your balance or your plan.
Before anything is sent, we remove phone numbers, email addresses and account or sort-code style numbers, and we cut off who a gift is for ("a bag for Sarah" searches "bag"). Links and control characters are stripped.
We remove names where we can. A name we do not recognise as a name could still be sent.
*(Code note: numbers and emails are always removed; names only where they stand as who-it-is-for or as a leading name ("Sarah's bag", "find Sarah a bag").)*
The product pages Parallel finds are read by our AI model provider, Google (see section 1), to pick out the price. That step gets the cleaned product words and public page text, nothing else.
**What Parallel keeps.** Parallel encrypts data and stores it in data centres in the United States. It does not publish how long it keeps search requests under its standard terms. Under those standard terms, Parallel may use what we send and what it returns, not linked to any person, to train and improve its models. (It offers zero data retention only on paid Scale or Enterprise agreements, which we do not have.) Parallel works for us as a processor on its standard terms. We have not signed a separate data processing agreement with Parallel.

**What we store.** Prices found are stored for other people without anything about you:
- a price row holds the item, the main shop, the price, whether it is a loyalty-card price, the page address (no query string), the day seen and the offer's end date;
- a stored "find" holds the cleaned product words, price cap and condition, the time checked, and for each option the page title, shop, price, page address, day read and delivery cost.
No name, phone number, user ID or message is in either, and neither carries a tag that links back to you.

**How long.** A stored grocery price is reused for 7 days (`SEARCH_PRICE_FRESH_DAYS`) and deleted once it is more than 30 days old (`PRICE_ROW_DAYS`). A stored find is reused for 24 hours (`FIND_REUSE_HOURS`); older finds are deleted the next time one is saved, and in any case once they are more than 30 days old. The clean-up runs when the service starts and then once a day.

**Switch.** Off by default. Found prices and finds are stored and reused only when `SEARCH_ENABLED=1` and `SHARE_SEARCH_PRICES=1` (exactly `1`; unset, `0`, `true`, `yes` or anything else is off), because Parallel has not agreed to price reuse. Off, nothing is read from or written to the stored rows, and each search belongs only to the person who asked.

**The country you live in (only when `HOME_COUNTRY_ENABLED=1`).** We search shops in the country you live in. Until you tell us, we assume it from your linked bank (the currency of your accounts, or the country you bank in). We ask you once whether that is right. If you say yes, or tell us the country ("I live in Canada"), we keep that country and the time you told us in your own record. We use it to choose where to search and to send your messages at the right local time: once you have told us, your time zone follows that country. In a country with several time zones (the US, Canada, Australia, Brazil, Mexico) we ask once what time it is there, or you can tell us ("my time zone is Pacific"), and we keep the zone you are in (for example America/Vancouver) and when you told us, in your own record. We do not keep the time you typed or any location. It does not change your bank, your currency or your price, and it is not used for billing or analytics. The only part of it that leaves Stash is the two-letter country code sent with each search to Parallel, which is the same country field every search already carries. It is in your data export ("export my data", with the time zone you picked) and in "what data do you have", it goes with "delete my data", and you can change it at any time by telling us where you live; moving country clears the zone you picked.
*(Code note: `src/brain/homeTurn.ts`, `src/bank/markets.ts`; kept as `profile.homeCountry` and `profile.homeCountryAt`; the one question is a ledger entry `home:country` in `state.asked`; export field `livesIn`.)*

## 3. Bank details and pay links for splits
*Only when `SPLIT_ENABLED=1`.*

**What we keep.** If you tell us how to be paid back (UK sort code, account number and account name; Nigeria: bank, NUBAN and account name; or a pay link such as monzo.me), we read it back and ask you to confirm. Until you say yes, the details wait as a draft in your own record. We use them only after your yes. Your record is stored with strong encryption (AES-256-GCM) in our database. The details are not sent to an AI model, not written to our logs or analytics, and in the chat history your message is replaced by a placeholder once read.
If you have a linked bank, we may take your own account number from the bank and keep it, encrypted, so we can offer "Use your Monzo account ending 4821?". It is moved onto your split pages only after your yes. It is removed on a no, once used, or when you say "forget my bank details".

**How it travels.** You send bank details to us, and we read them back, as a WhatsApp or iMessage message. Twilio and Meta (WhatsApp) or LoopMessage (iMessage) carry and keep that message under their own terms. How long each keeps message text, which includes the bank details you typed, is set out in section 6.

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

**Notes and how you like replies.** If you say "remember that …", we keep that note in your own words (up to 10, each short), but only things about your money, like when you get paid or what you are saving for: we don't keep a note that holds account, card or other long numbers, a phone number, email, address or handle, another person's name, or anything about health, religion, politics, sexuality, ethnicity, immigration, a criminal record or union membership. If you say how you like replies, we keep only fixed choices: shorter or more detail, no emojis, the first name to call you, pence, bullet points, a casual, blunt, formal or gentle tone, or simpler words; nothing you type is kept as an instruction. Both show in "what do you remember", go into your data copy, and go with "delete my data". To shape a reply, your notes (masked like your messages, amounts left out) and your reply choices go to our AI model provider (section 1) with your message; in private mode notes are not sent and "what do you remember" is behind the check. "Forget" and the note's words deletes a note; "forget how I like replies" deletes your reply choices.

**Removing them.** "Forget Max" and a confirmed "forget everything" delete a remembered payer name from your record. Anything else you ask us to forget (a plan, a fact, a loyalty card, a usual shop) is deleted too, not hidden. "Forget everything" asks you to confirm first; after your yes it also deletes every money-owed note that is closed (paid or cancelled), with the friend's name on it. Notes still open stay until you close them, because they hold reminders you asked for. "Cancel what I owe Jay" or "paid Jay" closes a note; it stays in your record, so you can undo it, until "forget everything" or "delete my data". "Delete my data" removes your record (see section 6).
Two things are kept as bare markers after "forget", and hold nothing about you: that you lifted a "stop asking about" (so we know when), and the shop of a usual basket you asked us to forget (so we never work it out again from the same receipts; its items are deleted).

## 6. Other providers, deleting, and keeping
*Applies whenever any section above is on.*

**What "delete my data" does.** It removes your record and your entries in the shared price list. It does not reach: the coded usage events we keep for counting (they hold no name, number, text or amount, only a coded tag for you; deleted after 13 months), encrypted backups (deleted after 30 days), or the copies Twilio, Meta (WhatsApp), LoopMessage, xAI, Parallel and TrueLayer hold under their own terms (below).

**If we can't reach your bank or Stripe when you delete (hardening B9, 17 Nov 2026, draft).** When "delete my data" cannot end our access at your bank (the bank or its provider is down), your record is still deleted at once. We keep only the encrypted bank access key and the name of the provider (nothing that names you) and try to end the access again once a day until it works, for up to 90 days, after which it has lapsed at every provider we use. If you paid by card, we cancel your subscription and then delete your customer record at Stripe (your email and card details); if Stripe cannot be reached, we delete it by hand. The confirmation tells you that copies in our backups are deleted within 30 days.
**Sending money (only when `SEND_MONEY_ENABLED=1`).** To set up a payment, Plaid keeps you as a Plaid user (your name and phone number) and each person you pay as a recipient (their name, sort code and account number). "Delete my data" removes all of this from Stash and, after ending your bank link, asks Plaid to remove your Plaid user (Plaid's `/user/remove`, which deletes the user and the information tied to it). If Plaid cannot be reached, we try again once a day for up to 90 days. Plaid offers no way to delete a recipient, so the people you paid stay at Plaid as recipients (their name, sort code and account number) for as long as Plaid's own retention rules say; Plaid holds them as an independent controller (see plaid.com/legal).

**Who else handles your data, and how long they keep it.** (From each provider's public pages, checked 15 Nov 2026.)
- *Twilio* carries WhatsApp and text messages. It keeps message text and records in its storage until they are deleted. Its records show for 13 months (400 days) by default; older records are not deleted unless the account sets a shorter period. Photos and other media older than 13 months are deleted for good. After a delete request, message text can stay in Twilio's backups for up to 30 days. We have a data processing agreement with Twilio. Stash does not delete messages on Twilio's side.
- *Meta (WhatsApp)*: we use WhatsApp through Twilio. Meta's WhatsApp Cloud API keeps message data for at most 30 days, so it can resend a message. It deletes the identifiers it holds within 30 days of a message's last status update.
- *LoopMessage* carries iMessage. By default it may keep message history for up to 6 months, webhook history for up to 30 days and request logs for up to 14 days. A customer can set a shorter time (one day at least). We have a data processing agreement with LoopMessage.
- *Google (the Gemini API)* is our AI model provider. Every request we send carries `store: false`, which opts it out of Google's request logging. See the table below for what Google keeps for abuse checks and its training terms. `[OWNER: confirm the paid tier and the data processing terms for Google before publishing.]`
- *Parallel* runs shopping searches. It gets only the item words, a price range you typed, the shop and the country: not your phone number, your bank data or who you are, and we remove names from the words where we can. See section 2 for what it keeps. It works on its standard terms; we have no signed data processing agreement with it.
- *TrueLayer* is a regulated open banking provider. With your consent it reads your bank data for us. Your consent lasts up to 90 days, and you renew it. It works on its standard terms; we have no signed data processing agreement with it.
`[OWNER: transfers outside the UK. Parallel stores data in the US (its own page). The safeguard for each transfer (for example the UK addendum or IDTA) is not given here for Google, Twilio, Meta, LoopMessage, Parallel or TrueLayer. Name it, or point to each provider's terms, before publishing. Also: Parallel's Customer Terms ask customers to sign its Data Processing Addendum before sending personal data.]`
**How long the coded usage events are kept.** 13 months (`USAGE_EVENT_MONTHS`). Older ones are deleted when the service starts and then once a day.
**How long splits and money-owed notes are kept.** A split, with your friends' names and amounts, stays in your record until you say "delete my data". Ending its page (or STOP) does not delete it. A closed money-owed note stays until "forget everything" or "delete my data" (section 5).

---

## Checked against

Photos (rework items 2, 9, 11)
- Every photo is sent to one vision call that classifies it first, and reads screenshot payments and balance in the same call: `src/media/read.ts` (`readImagePrompt`, `readImage`, `parseImageRead`), called for each photo from `src/brain/receiptTurn.ts`. No shelf-photo reading anywhere in `src/media/` or `src/brain/`.
- Screenshot payments kept only after a yes, only with `SCREENSHOT_ENABLED=1`, only with no linked bank; balance only checked for currency, never kept: `src/brain/screenshotTurn.ts` (header), `src/brain/receiptTurn.ts` (lines 295 to 304: flag off gives `SCREENSHOT_NOT_YET_LINE`), `src/receipts/screenshot.ts` (`balance` used only for the currency check, line 137).
- Photo read into memory only; never written, no log: `src/media/vision.ts` (header), `src/media/fetch.ts` (header, `readCapped`), `src/server/inbound.ts` (the only log line is a count and reason words), `src/brain/receiptTurn.ts` (PRIVACY note), `src/server/routes.ts` (simulator images "never stored").
- Receipt data kept (shop, day, total, items): `src/media/read.ts` (`ReceiptSchema`), `src/brain/receiptTurn.ts`, `src/receipts/receipt.ts`.
- Item lines shared with a coded tag, removed on delete: `src/brain/receiptTurn.ts` (`sharePrices`), `src/prices/book.ts` (header lines 7 to 12: contributors are keyed hashes re-made per item by `forgetUser`), `src/brain/identity.ts` (`removeUser`).
- Photo sent as base64 `inlineData` in one request by the Gemini client, `store: false` on every request (19 Nov 2026): `src/brain/gemini.ts` (`vision`, `call`), `src/brain/llm.ts` (`build`). (Before 19 Nov: the OpenAI-compatible client serving xAI, `store` not set: `src/brain/openai.ts`.)
- Provider choice and fallback: `src/brain/llm.ts` (`DEFAULT_PROVIDER_ORDER`, `configuredProviders` lines 74 to 78, `chainLlm` lines 104 to 106: `firstAnswer` tries the next reader when one returns null).
- No image-reading key: `src/media/read.ts` (`readImage` returns the no-model line, no call), `src/media/lines.ts` (`MEDIA_NO_MODEL_LINE`), `src/brain/llm.ts` (`withMediaGate`).
- Media deleted on Twilio's side: no such call anywhere in `src/` (searched `MediaUrl`, delete).
- Google wording: ai.google.dev/api/generate-content (`store`), and the 55-day default logging for projects made on or after 26 Oct 2026, checked 19 Nov 2026 (replaces the xAI wording of 15 Nov, since the assistant moves to Gemini on 19 Nov 2026). The xAI wording of 15 Nov came from docs.x.ai/developers/faq/security.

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

Provider terms (checked 15 Nov 2026 by the orchestrator; owner answers 15 Nov 2026)
- xAI: docs.x.ai/developers/faq/security (30 days encrypted, abuse auditing, no training, then deleted).
- Twilio: help.twilio.com/articles/223181008 and /articles/4410585868443 (kept until deleted; 13 months shown by default; media over 13 months deleted; backups up to 30 days after a delete).
- Meta: developers.facebook.com/docs/whatsapp/cloud-api/overview/data-privacy-and-security (30 days maximum; identifiers within 30 days of last status).
- LoopMessage: loopmessage.com/apidocs/data-retention and /helpdesk/data-retention (6 months history, 30 days webhooks, 14 days logs; min 1 day if set).
- Parallel: Customer Terms and security page (US data centres, encrypted; Search retention not published; may train on de-linked inputs and outputs; ZDR only on Scale/Enterprise; DPA asked before personal data).
- Data processing agreements: owner, 15 Nov 2026 (xAI, Twilio, LoopMessage yes; Parallel and TrueLayer no).
- Model provider: Google Gemini from 19 Nov 2026 (xAI out of credit; `src/brain/gemini.ts` `DEFAULT_MODEL`, `src/brain/llm.ts`). Before that, xAI (owner and brief 24.1; `XAI_URL`, `DEFAULT_XAI_MODEL`).


## Run 10 additions (16 Nov 2026, draft)

**What you're talking about (only when `CONVO_TOPIC_ENABLED=1`).** When you tell us about something you're planning, such as a trip or a purchase, we keep a short note of it in your own record: what it is, your own words that started it, and the cost and time you give. It lets us understand your next short reply ("in March", "about £1000"). The note is used while we talk about it, can be picked up by name for 24 hours, and is then deleted. "Forget everything", STOP and "delete my data" delete it straight away. When a reply goes to our AI model provider, the note goes with it, with the same masking as your recent messages (numbers that look like bank details are hidden and known contacts' names replaced).

**Bank transfers read through Plaid.** When your bank is linked through Plaid, we read the name of the person or company a payment went to or came from, if your bank gives it, to tell your own transfers from spending and to match money a friend pays back. We never send these names to our AI model provider.
*(Code note: `src/brain/topicTurn.ts`, `TOPIC_KEEP_MS`; `src/bank/plaid.ts` `plaidCounterparty`; `src/brain/context.ts` `namesToRedact`; `src/brain/openChat.ts` `ownLine`; `src/server/inbound.ts` photo wait.)*

**Canadian and US banks (only when `NORTH_AMERICA_BANKS_ENABLED=1`).** If you bank in Canada or the US, you link your bank through Plaid in the same way as a UK bank, and Plaid reads your Canadian or US accounts, balances and payments for us exactly as described for UK accounts above (the same data, the same uses, the same deletion). The country you pick (Canada or the US) is kept in your own record, as the UK or Nigeria is today, and sets your currency (Canadian or US dollars). We do not set up payments from Canadian or US banks, and we do not ask for or keep pay-back bank details for them.
*(Code note: `src/bank/countries.ts` `countryList`; `src/bank/plaid.ts` `start` / `finish`; `src/features.ts` `northAmericaBanksOn`.)*

## Security run additions (draft)

*Written 16 Nov 2026 from the security run's code (branch `feat/assistant-security`). Each part names the switch it depends on; with the switch off, that part does not apply and stays out of the live policy. No security-run switch is on today.*

*Merged with run 10 (16 Nov 2026): the owner allowed sending money from the chat (owner answer 192, `SEND_MONEY_ENABLED`, the product's switch). Nothing in this policy may say Stash cannot move money or only reads your bank. What is true with the switch on or off: Stash never moves money without your approval at your bank; it sets a payment up only when you ask, and you approve it in your own bank's app. The privacy and terms lines for saved payees are still the product's to write (question 192).*

**Face ID sign-in (only when `PASSKEY_ENABLED=1`).** At a few risky moments (changing the bank details your friends use to pay you back, getting a copy of your data, removing Face ID, turning private mode off, and coming back after your number has been quiet for a long time) we ask you to confirm it's you with Face ID or your fingerprint. Your phone does the check. We never see your face or your fingerprint. We keep only a public key that your phone made for Stash, an ID for it, a counter and the day you added it, inside your encrypted record. A public key cannot be used to sign in to anything. The name your phone shows for it is "Stash"; nothing personal. Removing Face ID deletes them; "delete my data" deletes them with everything else.

**When you change payback details without Face ID (only when `PASSKEY_ENABLED=1`).** The new details wait 12 hours before your friends' request pages show them, so you can reply UNDO CHANGE if it wasn't you. We keep both sets during those 12 hours.

**Notices when something changes (only when `PASSKEY_ENABLED=1`).** When Face ID is added or removed, your payback details change, private mode is turned on or off, a copy of your data is downloaded, a second bank is added or a bank is removed (with `MULTI_BANK_ENABLED=1`), or you confirm it's you after a quiet spell, we send you one line at once. It is a reply to what you just did, not a marketing message.

**Private mode (opt-in; only when `PASSKEY_ENABLED=1`).** If you text PRIVATE MODE ON, your balance, single payments, pay, stored payback details and list of banks are shown only on a page after a Face ID check. Our daily messages then say only that an update is ready; the full message waits in your encrypted record and is sent when you next reply (within 12 hours, otherwise it is dropped). The answer behind a private link is kept in your encrypted record only until the link is used or expires (10 minutes).

**A number that went quiet (only when `DORMANT_GUARD=1`).** If we hear nothing from your number and see no bank sign-in or Face ID check for 90 days, we treat the number as possibly passed to someone else. We show nothing until you confirm it's you with Face ID or by signing in to your bank. If neither is possible and you have nothing billed with us, we can start you fresh after you reply YES: your old record is deleted.

**How long we keep your own record (only when `RECORD_RETENTION=1`).**
- The words of your messages: 30 days (`MESSAGE_TEXT_KEEP_DAYS`). After that we keep only that a message was sent, its kind and when, so features like undo keep working. A message still waiting to go out keeps its words until it is sent.
- Bank payments: 400 days (`BANK_ROW_KEEP_DAYS`). Older ones are deleted, except payments of a bill or income that comes quarterly, termly or yearly, which we keep while they are needed to work out that bill or income. If deleting an old payment would change any figure Stash gives you, we keep it.
- Lapsed accounts: 90 days (`LAPSED_DELETE_DAYS`). If your free week ended without payment, your subscription ended, or you sent STOP, and we have had no text from you for 90 days, we end your bank connection and delete your record. We never do this while you are paying, in your free week, a founder, or while a payment is going through; if we are unsure, we keep it. If you sent STOP, we keep only your coded opt-out so we never text you again.
- Until then (and for anything not listed), the rules in section 6 apply.

**Waitlist and early-access lists (only when `SEAL_SIDE_FILES=1`).** The waitlist and early-access lists (phone numbers and emails) are stored encrypted, like your record.

**What data we hold, and a copy (only when `DATA_VIEW_ENABLED=1`; the copy also needs `PASSKEY_ENABLED=1`).** Text WHAT DATA DO YOU HAVE for a short list of the kinds of data we hold and since when (counts and dates, no figures). Text EXPORT MY DATA, confirm it's you with Face ID, and you can download one file (JSON) with your record: your profile, the messages we still hold, your banks and balances, bank payments and logged spends, what you asked us to remember, goals, plan, splits, money-owed notes, receipts and payback details. It leaves out your bank sign-in, every private link and code, your Face ID data and our internal IDs. Up to 2 copies in 24 hours. The file is made when you download it and is not kept or sent anywhere else.

**Card numbers, passwords, PINs and codes typed in chat.** We never ask for them. Whatever the settings, they are hidden before anything reaches our AI model provider. With `SECRET_GUARD_ENABLED=1`, such a message is also replaced in your chat history by "[private details removed]" as soon as it is read, it is never logged, and we reply asking you not to send it. If the same message also logs a spend, the spend is still logged.

**AI providers we have checked (only when `PROVIDER_GUARD=1`).** We only send anything to model and search providers we have checked and listed (`CONFIRMED_PROVIDERS`). A provider with a key but not on the list is never used. `[OWNER: the list is expected to be gemini only from 19 Nov 2026 (it was xai); Parallel only after owner question A1.]`

### Outside providers: what each keeps

Checked 16 Nov 2026 from each provider's own public pages (search excerpts; LoopMessage and Mono pages read in full). "Not published" means we could not find it. `[OWNER: …]` marks what only you can confirm.

| Provider | What we send | May it train on it? | How long it keeps it | Data processing agreement | Source |
|---|---|---|---|---|---|
| xAI (only if its key is set and confirmed; the model we used until 19 Nov 2026) | The cleaned chat context, photos when `MEDIA_ENABLED=1` | No, not without our explicit permission | 30 days for abuse checks, then deleted | Part of the Enterprise terms. **Its DPA says personal data may only be sent through the zero-data-retention API.** `[OWNER: confirm ZDR is on for our team, or this is a breach of xAI's terms]` | docs.x.ai/developers/faq/security; x.ai/legal/data-processing-addendum |
| OpenAI (only if its key is set and confirmed) | Same | No (API data is not used for training unless we opt in) | Up to 30 days of abuse-monitoring logs | Part of the Services Agreement | developers.openai.com/api/docs/guides/your-data; openai.com/policies/services-agreement |
| Anthropic (only if its key is set and confirmed) | Same | No | Deleted within 30 days (flagged content longer) | Part of the Commercial Terms | anthropic.com/legal/commercial-terms; anthropic.com/legal/data-processing-addendum |
| Google Gemini (model, the one we use from 19 Nov 2026) | Same | Unpaid tier: yes, outside the UK/EEA/Switzerland; paid tier: no | Paid tier: 55 days for abuse checks. Every request we send carries `store: false`, which opts it out of request logging `[OWNER: confirm whether the abuse-check keeping is separate from that logging]` | Paid tier: automatic | ai.google.dev/gemini-api/terms; ai.google.dev/gemini-api/docs/usage-policies |
| Parallel (search, `SEARCH_ENABLED=1`) | Cleaned product words, a price cap you typed, shop and country | Yes, on standard terms, if not linked to a person | Not published for standard plans (Scale plan offers zero retention) | Must be signed separately; **not signed** | parallel.ai/customer-terms §4; parallel.ai/legal/dpa |
| Twilio + Meta (WhatsApp) | Message text and your number | Twilio: not stated in standard terms; Meta: no, processor only | Twilio message logs 13 months unless deleted (redaction on request); Meta Cloud API up to 30 days | Automatic for both | help.twilio.com/articles/223181008; developers.facebook.com/docs/whatsapp/cloud-api/overview/data-privacy-and-security |
| LoopMessage (iMessage) | Message text and your number | Not published | Messages up to 6 months (can be set to 1 day), API logs 14 days; US hosting | Not self-serve `[OWNER: ask for one]` | loopmessage.com/server-privacy; loopmessage.com/helpdesk/data-retention |
| Plaid (bank link) | You sign in to your bank through Plaid; it reads your accounts and payments for us. Only when `SEND_MONEY_ENABLED=1`: when you ask Stash in chat to pay someone, Plaid also gets your name and phone number, that payee's name and bank details, the amount and a payment reference, to set up the payment you then approve in your own bank's app | Its own end-user policy lists training AI systems; Plaid acts as an independent controller under your consent with it | As long as needed; deleted when the connection is removed, with exceptions | Plaid says it is a controller, not our processor `[OWNER: check the signed contract]` | plaid.com/legal |
| TrueLayer (bank link, if used) | Same as Plaid | Its end-user terms say it may use data to improve its AI models | Up to 7 years after last use (anti-fraud law) | Included in customer terms | truelayer.com/legal/enduser_tos |
| Mono (bank link, if used) | Same as Plaid | Only in anonymised form | For the contract, then blocked for the legal period | Annex to the services agreement | mono.co/legal |
| Stripe (payments) | Your email and subscription; your card goes to Stripe, never to us | Yes, for fraud models and its own AI | As needed for law, fraud and finance | Part of the Services Agreement | stripe.com/legal/dpa; stripe.com/privacy |

Per-request "do not store" controls (checked 16 Nov 2026; Gemini updated 19 Nov 2026). The code sends `store: false` on every Google Gemini request, guard or no guard (its `generateContent` request field, which overrides the project's logging setting: ai.google.dev/api/generate-content), and with `PROVIDER_GUARD=1` to OpenAI's chat completions (documented default already false). xAI's chat completions endpoint and Anthropic's Messages API document no such field, so retention there is an account setting. `[OWNER: xAI: turn on zero data retention for the team in the xAI Console; Gemini: turn off Generate Content logging in AI Studio or set the shortest keeping time; OpenAI and Anthropic: zero data retention is by agreement with each.]`

What this means for the "not used to train AI" promise: **Stash** never uses your messages or bank data to train AI, and the **AI model provider we send them to** (Google, on the Gemini API's paid tier) does not either `[OWNER: true only while the key's Google project is on the paid tier: the unpaid tier's terms let Google use requests to improve its products outside the UK, EEA and Switzerland]`. The companies that connect your bank (Plaid) and take payments (Stripe) are under their own terms with you and say they may use data to improve their own systems. The security page says this plainly.

*(Code notes: `src/lock/passkey.ts`, `src/lock/config.ts`; `src/lock/payeeChange.ts` `PAYEE_CHANGE_HOLD_MS`; `src/lock/hooks.ts`, `src/copy/security.ts` notices; `src/lock/privateMode.ts` `LOCKED_TOPICS`, `HIDDEN_REPLY_WINDOW_MS`; `src/lock/dormant.ts` `DORMANT_DAYS`; `src/store/recordRetention.ts`; `src/store/sealedFile.ts`; `src/lock/export.ts` `buildExport`, `EXPORTS_PER_DAY`; `src/brain/secretTurn.ts`, `src/brain/modelSafe.ts`; `src/features.ts` `confirmedProviders`.)*
