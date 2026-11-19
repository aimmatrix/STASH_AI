# PRIVACY POLICY

Last updated November 19, 2026

This Privacy Notice for Stash AI Ltd ('we', 'us', or 'our') describes how and why we might access, collect, store, use, and/or share ('process') your personal information when you use our services ('Services'), including when you:

- Download and use our mobile application (Stash AI)
- Engage with us in other related ways, including support or feedback

**Who we are.** Stash AI Ltd is the data controller for the personal information described in this notice. We are a private limited company registered in England and Wales under company number 17428170.

**Questions or concerns?** Contact us at support@stashai.co.uk.

---

## SUMMARY OF KEY POINTS

**What personal information do we process?** We collect your email address, name, and the financial data you manually enter into the app — such as transactions, budgets, savings pots, and goals.

**Do we process sensitive personal information?** Yes — we process financial data that you voluntarily enter, plus (if you choose to link a bank account) read-only banking data we receive from your bank through TrueLayer, a UK FCA-regulated Open Banking provider. This includes balances, transactions, credit-card limits and statement information for accounts you explicitly authorise. We never see or store your online-banking credentials. All subscription payments to Stash AI are handled by RevenueCat and Apple In-App Purchases.

**Do we collect information from third parties?** Yes, with your explicit consent: if you link a bank account, we receive read-only account data from your bank via TrueLayer. We do not purchase or obtain data from marketing partners or data brokers. We receive crash and performance data via Sentry to keep the app stable.

**How do we process your information?** We use your data to provide the app's features, generate AI-powered insights, send notifications, and keep your account secure.

**Who do we share your data with?** We share data only with the essential service providers that power the app: Supabase (database and authentication), RevenueCat (subscription management), Apple (in-app purchases), Google Cloud AI / Gemini (AI insights and reading shop pages), Groq and OpenAI (voice transcription, and reading shop pages if Gemini is unavailable), ElevenLabs and OpenAI (spoken replies), Parallel (web search for product results), Sentry (crash reporting), and PostHog (analytics).

**How do we keep your data safe?** We use bank-grade encryption, biometric authentication (Face ID / Touch ID), and secure cloud infrastructure via Supabase.

**What are your rights?** Under UK GDPR, you have the right to access, correct, or delete your data at any time. Contact us at support@stashai.co.uk.

---

## TABLE OF CONTENTS

1. What Information Do We Collect?
2. How Do We Process Your Information?
3. What Legal Bases Do We Rely On?
4. When and With Whom Do We Share Your Information?
5. Do We Offer AI-Based Products?
6. How Long Do We Keep Your Information?
7. How Do We Keep Your Information Safe?
8. What Are Your Privacy Rights?
9. Children's Privacy
10. Do We Make Updates to This Notice?
11. How Can You Contact Us?
12. How Can You Review, Update, or Delete Your Data?
13. Stash Assistant (WhatsApp and iMessage)

---

## 1. WHAT INFORMATION DO WE COLLECT?

**Personal information you provide to us:**

We collect personal information that you voluntarily provide when you register for and use the app. This includes:

- Email address
- Name
- Financial data you manually enter — including transactions, spending categories, budget limits, savings pots, and financial goals
- Subscription and bill information you add or that is detected from your own transaction history
- Payday and income details you configure

**Linked Bank Account Data (optional Pro feature):**

If you choose to connect a bank account or credit card via TrueLayer (an FCA-regulated Open Banking provider), TrueLayer obtains your explicit consent through your bank's secure authentication flow, then provides Stash AI with read-only access to:

- Institution and account / card identifiers and metadata
- Current and available balances, agreed overdraft, credit limit
- Transaction history (up to 90 days on initial connect, then ongoing)
- For credit cards: statement balance, last statement date, minimum payment, payment due date

We store daily snapshots of your account balances so you can see your net worth and utilization change over time. We never receive or store your online-banking username, password, or PIN. The OAuth tokens that let our edge functions refresh your data are encrypted at rest (AES-GCM, key held only in Supabase Edge Function environment variables). You can disconnect any linked bank at any time from Profile → Connected Accounts; past transactions stay in the app for your records but no new ones will sync.

**Payment Data:**
If you subscribe to Stash AI Premium, payment is processed through Apple In-App Purchases, managed by RevenueCat. We do not store your card number or bank details. All payment data is handled by Apple in accordance with their privacy policy: https://www.apple.com/legal/privacy/.

**Device and App Permissions:**

- **Calendar access** — used to track your payday cycle and upcoming bills. You can revoke this in your device settings at any time.
- **Push notifications** — used to alert you about budget limits, upcoming bills, and payday reminders. You can turn these off in your device settings at any time.
- **Face ID / Touch ID** — used for biometric login to keep your account secure. Biometric data is processed entirely on your device and never sent to our servers.
- **Microphone (optional)** — used only when you tap the microphone button in the Atlas chat to dictate a message. Audio is streamed via our secure edge function to a speech-to-text provider, transcribed once, and discarded. We use **Groq** (Whisper large v3 Turbo) as the primary transcription provider and fall back to **OpenAI** (Whisper) if Groq is unavailable, so a given clip may be processed by either. Neither provider retains the audio after transcription or uses it to train models. You can revoke microphone access in your device settings at any time without losing any other functionality.
- **Photo library (optional)** — used only if you choose to set a profile picture. The image you pick is uploaded to our Supabase storage; the rest of your photo library is never read.

**Crash and Performance Data:**
We use Sentry to automatically collect anonymised crash reports and error logs to help us fix bugs and improve app stability. This data does not include your financial information.

---

## 2. HOW DO WE PROCESS YOUR INFORMATION?

We process your personal information for the following reasons:

- **Account management** — to create and maintain your account and keep it secure
- **App functionality** — to power your dashboard, budgets, transactions, savings pots, goals, subscription tracker, and payday calendar
- **AI insights** — to analyse your spending patterns and generate personalised financial insights via our AI assistant, Atlas
- **Notifications** — to send you relevant alerts about your finances (budget alerts, payday reminders, upcoming bills)
- **Payments** — to process your subscription via Apple In-App Purchases and RevenueCat
- **Crash reporting** — to identify and fix bugs using anonymised diagnostic data via Sentry
- **Legal compliance** — to meet our obligations under applicable law

---

## 3. WHAT LEGAL BASES DO WE RELY ON?

Under UK GDPR, we rely on the following legal bases:

- **Performance of a Contract** — processing your data is necessary to provide the app's features as agreed when you create an account
- **Consent** — for push notifications and optional features; you may withdraw consent at any time
- **Legitimate Interests** — for crash reporting and app improvement, where our interests do not override your rights
- **Legal Obligations** — where required by applicable law

---

## 4. WHEN AND WITH WHOM DO WE SHARE YOUR INFORMATION?

We do not sell your personal data. We share data only with the following essential service providers:

| Provider | Purpose | Privacy Policy |
|---|---|---|
| Supabase | Database, authentication, and secure data storage | https://supabase.com/privacy |
| TrueLayer | UK FCA-regulated Open Banking — read-only access to balances, transactions and credit-card data from accounts you explicitly link, plus payment initiation for Split Bill / shared-goal payouts | https://truelayer.com/privacy/ |
| RevenueCat | Subscription management and entitlement verification | https://www.revenuecat.com/privacy |
| Apple | In-app purchase payment processing | https://www.apple.com/legal/privacy/ |
| Google Cloud AI (Gemini) | Powers the Atlas AI assistant and spending insights, and reads retailer page text for "Find options" (sent with the item, must-have words, quantity, condition, country and currency; no price limit) | https://policies.google.com/privacy |
| Parallel Web Systems Inc. | Web search for product results when you tap "Find options" on a purchase check (only the item, must-have words, any price you gave us, condition, country and currency are sent; no name, account identifier, balance or transaction) | https://parallel.ai/privacy-policy |
| Groq (Whisper API + chat models) | Primary speech-to-text for the Atlas voice-input button and Solon voice calls (audio sent only when you speak, then discarded — never used for model training), and the fallback reader of retailer page text for "Find options" when Gemini is unavailable (the same content Gemini would receive) | https://groq.com/privacy-policy/ |
| OpenAI (Whisper API + Text-to-Speech API) | Fallback speech-to-text when Groq is unavailable, the text-to-speech voice for Atlas read-aloud, and the fallback voice for Solon calls when ElevenLabs is unavailable (the reply text Stash generates is sent to produce the audio), and the fallback reader of retailer page text for "Find options" when Gemini is unavailable (the same content Gemini would receive; no price limit) | https://openai.com/policies/privacy-policy |
| ElevenLabs (Text-to-Speech API) | The voice for Solon voice calls and character voices (the reply text Stash generates is sent to produce the audio; no account identifier is sent) | https://elevenlabs.io/privacy-policy |
| Sentry | Anonymised crash reporting and error tracking | https://sentry.io/privacy/ |
| Expo / EAS | Push notification delivery and OTA update infrastructure | https://expo.dev/privacy |
| PostHog | Product analytics and feature usage tracking | https://posthog.com/privacy |

We may also share your information if required by law or in connection with a business transfer (e.g. merger or acquisition), in which case we will notify you in advance where possible.

---

## 5. DO WE OFFER AI-BASED PRODUCTS?

Yes. Stash AI includes Atlas, an AI-powered financial assistant. Atlas uses Google Cloud AI (Gemini) to analyse your spending patterns and generate personalised insights and recommendations.

When you use Atlas, your financial data is sent to Google Cloud AI for processing. So that Atlas can answer questions about your actual money, this includes:

- your **first name**, so Atlas can address you naturally;
- **merchant names** and categories from your transactions, and your typical spend at places you visit repeatedly;
- **account, card and goal names**, the **card network** (Visa, Mastercard, Amex), and the **name of the bank or institution** holding each account;
- balances, credit limits, utilisation, statement and due dates, budgets, income and savings figures.

We deliberately do **not** send: your surname, email address, postal address, phone number, date of birth, bank account numbers, sort codes, full card numbers, or card and account **last-four digits**. We do not attach any stable Stash account/user identifier, device identifier, or advertising identifier to Gemini requests.

This is done securely and in accordance with our agreement with Google. We do not use your data to train AI models, and per our agreements with Google (Gemini), Groq and OpenAI, none of these providers uses API content to train their models. You must not input sensitive personal information unrelated to your finances (such as health or identity data) into the Atlas chat.

If you choose to use the **voice input** button in the Atlas chat, or speak to Solon on a voice call, the audio clip is streamed via our secure edge function for transcription only — to **Groq** (our primary provider), or to **OpenAI** if Groq is unavailable. We do not store the audio, and neither provider retains it after transcription.

If you speak to Solon on a voice call, or pick a character voice, the reply text that Stash has generated for you is sent to **ElevenLabs' text-to-speech API** to synthesise the spoken audio (or to **OpenAI's text-to-speech API** if ElevenLabs is unavailable). If you use **read-aloud** in the Atlas chat, the reply text is sent to **OpenAI's text-to-speech API**. That text can include your first name and figures drawn from your finances, because it is the same answer shown on screen. You can use Atlas entirely in text by typing your message and not using read-aloud — denying the microphone permission has no other effect on the app.

If you tap **Find options** under a purchase check in the Atlas chat, we search the web for products through **Parallel Web Systems Inc.** (web search). Nothing is sent until you tap. The search request contains only the item you searched for, any must-have words, any price you gave us, the condition (new, refurbished or used), and your country and currency; a price limit you did not give us is never sent. It does not contain your name, any account identifier, your balance or any transaction. Google Gemini then reads the text of retailer pages to pick out prices and delivery costs. It receives that page text together with the item, must-have words, quantity, condition, country and currency, but no price limit. If Gemini is unavailable, the same content goes to Groq or OpenAI instead. None of them receives your name, any account identifier, your balance or any transaction.

---

## 6. HOW LONG DO WE KEEP YOUR INFORMATION?

We retain your personal information for as long as your account is active. If you delete your account, we will delete or anonymise your data within 30 days, except where we are required by law to retain it longer (for example, for tax or fraud prevention purposes).

---

## 7. HOW DO WE KEEP YOUR INFORMATION SAFE?

We protect your data using:

- End-to-end encryption for data in transit (TLS)
- Encrypted data storage via Supabase
- Biometric authentication (Face ID / Touch ID) on your device
- Row-level security policies ensuring users can only access their own data
- Automated crash monitoring via Sentry to quickly identify and resolve vulnerabilities

**Where your data is stored.** Your account and financial data are stored on Supabase infrastructure in the **European Union — specifically the `eu-north-1` region (Stockholm, Sweden)**. Product analytics events are sent to PostHog's EU cloud (`eu.i.posthog.com`). TrueLayer processes Open Banking data in the UK / EU. A small number of subprocessors (Sentry crash reports, RevenueCat subscription metadata, Google Gemini, Groq, OpenAI, ElevenLabs) may process data in the United States; in each case the transfer is covered by the provider's Standard Contractual Clauses (SCCs) under UK GDPR Article 46. Parallel Web Systems Inc. is also a United States provider; in its privacy policy Parallel says it transfers personal data out of the UK and EU on the basis of adequacy decisions or appropriate safeguards such as Standard Contractual Clauses, and that it handles customer content under its Data Processing Addendum. We minimise what is sent to those US providers: no stable Stash account/user identifier or device identifier is attached to requests to Gemini, Groq or OpenAI, and no user identifier is set in Sentry. Gemini does receive your first name and the merchant, account, card and institution **names** needed to answer questions about your own money — see "Does the app use AI?" above for the full list of what is and is not sent.

No system is 100% secure. While we take every reasonable precaution, we cannot guarantee absolute security against all threats.

---

## 8. WHAT ARE YOUR PRIVACY RIGHTS?

Under UK GDPR, you have the right to:

- **Access** — request a copy of the personal data we hold about you
- **Rectification** — ask us to correct inaccurate data
- **Erasure** — ask us to delete your data ('right to be forgotten')
- **Restriction** — ask us to limit how we use your data
- **Data portability** — receive your data in a portable format
- **Object** — object to processing based on legitimate interests
- **Withdraw consent** — where processing is based on consent, you may withdraw it at any time

To exercise any of these rights, contact us at support@stashai.co.uk.

If you believe we are processing your data unlawfully, you have the right to complain to the **Information Commissioner's Office (ICO)**: https://ico.org.uk.

**Account deletion:** You can delete your account at any time from within the app settings. Upon deletion, your data will be removed from our active systems within 30 days.

---

## 9. CHILDREN'S PRIVACY

The App is not directed at, and we do not knowingly collect personal information from, children. The minimum age to create an account is **13 years old**. If you are under **18**, you may only use Stash AI with the consent of a parent or guardian.

For users in the EU/EEA, the GDPR age of digital consent varies by country (between 13 and 16). If you are below the digital-consent age in your country, a parent or guardian must consent on your behalf.

If we become aware that we have inadvertently collected personal information from a child below the applicable minimum age, we will delete that data promptly. If you believe a child has provided us with personal information, please contact us at support@stashai.co.uk and we will take steps to remove the information from our systems.

We do not knowingly process the sensitive personal information of any user, of any age, beyond the limited financial data described in this notice. Stash AI does not run advertising and does not share data with advertising networks or data brokers.

---

## 10. DO WE MAKE UPDATES TO THIS NOTICE?

Yes. We may update this Privacy Notice from time to time to reflect changes in the law or our practices. The 'Last updated' date at the top will always reflect the most recent version. We will notify you of significant changes via the app or by email.

---

## 11. HOW CAN YOU CONTACT US?

**Stash AI Ltd**
Data controller — registered in England and Wales, company number 17428170
Email: support@stashai.co.uk

---

## 12. HOW CAN YOU REVIEW, UPDATE, OR DELETE YOUR DATA?

You can review and update your account information at any time from within the app. To request full data deletion or a copy of your data, email us at support@stashai.co.uk and we will respond within 30 days in accordance with UK GDPR.

---

## 13. STASH ASSISTANT (WHATSAPP AND IMESSAGE)

Stash Assistant is our money helper that you talk to on WhatsApp or iMessage. This section explains what it collects, who helps us run it, how long things are kept and how you stay in control. Stash AI Ltd is the data controller for it, as for the app.

**What the assistant collects.**

- **Your phone number**, so we can message you.
- **The messages you send us** and our replies.
- **Your bank data, if you link a bank.** TrueLayer or Plaid, regulated open banking providers, read your balances and payments for us with your consent. Your consent lasts up to 90 days, and you renew it yourself. We also keep the last 3 or 4 digits of each account you link (never the full account number), so a move to your own account is not counted as spending.
- **Payee details, if you send money from the chat.** The name, sort code and account number of a person you pay, so the next payment to them is quicker.
- **The words of a shopping search**, if you ask us to find something or check a price.
- **The country you live in**, so we search shops there. Until you tell us, we assume it from your bank, and we ask you once to check.
- **Photos, only if you send them**, for example a photo of a receipt.
- **Things you ask us to remember**, such as a plan, money you owe a friend, or how a friend can pay you back for a split.

**Why we use it.** To reply to you, to show and explain your spending, to read the receipts you send, to find prices, to remind you of things you asked about, and to keep the service working and safe.

**Photos.** We send each photo to our AI model provider, Google (the paid Gemini API), to be read. We keep what a receipt says (the shop, the day, the total and the items) in your own record. We do not keep the balance shown on a banking app screen. We never keep the photo itself. It is held in memory while it is read, then it is gone.

**Sending money.** If you ask Stash to send money ("send £20 to Jay"), we ask for the payee's name, sort code and account number and read the payment back to you. Only after you reply YES do we pass the payee's details, the amount and a reference to Plaid, with your name and phone number, which Plaid needs to set up a payment in your name. Plaid then shows you the payment, and you approve it yourself in your bank's app or website. Stash never moves money without your approval at your bank, never holds your money, and never sees your bank login. We keep each payee's details encrypted, and show only the last 4 digits of their account in our messages. We never send them to our AI model provider. We keep a record of each payment you set up (the amount, the day and whether it went through) in your own record.

**Shopping searches.** We send Parallel only the item words, a price range you typed, the shop and your country (the country you live in, or until you tell us, the country your bank is in). We never send your phone number, your bank data or who you are. Before a search is sent, we remove phone numbers, email addresses and account numbers, and we remove names where we can.

**Our AI model provider.** Our AI model provider is Google, through its paid Gemini API. Google does not use what we send to train or improve its models. Our software can also work with other providers, but we would update this notice before switching to any of them.

**Who helps us run the assistant.**

| Provider | What they get | How long they keep it |
|---|---|---|
| Twilio (WhatsApp and text messages) | Your phone number and the messages between you and Stash, including photos you send | Until deleted. Records show for 13 months (400 days) by default; older records are not deleted unless the account sets a shorter period. Photos and other media older than 13 months are deleted for good. After a delete request, message text can stay in backups for up to 30 days. |
| Meta (WhatsApp, which we use through Twilio) | Your WhatsApp messages with Stash | Message data for at most 30 days, so a message can be resent. Identifiers are deleted within 30 days of a message's last status update. |
| LoopMessage (iMessage) | Your phone number and your iMessages with Stash, including photos you send | By default, message history up to 6 months, webhook history up to 30 days and request logs up to 14 days. A customer can set a shorter time. |
| Google (Gemini API, our AI model provider) | Your messages and recent chat, with numbers and account details removed first, and photos you send | Logged for a limited time only to detect and prevent misuse and for legal requests. Not used to train or improve Google's models. It may be processed in any country where Google has facilities. |
| Parallel Web Systems Inc. (shopping search) | Only the item words, a price range you typed, the shop and your country. Not your phone number, your bank data or who you are, and we remove names from the words where we can | Stored encrypted in data centres in the United States. Parallel does not publish how long it keeps search requests. Under its standard terms it may use searches and results, not linked to any person, to train and improve its models. |
| TrueLayer (open banking) | Read-only access to the bank accounts you link, with your consent | Under its own terms. Your consent lasts up to 90 days, and you renew it. |
| Plaid (open banking and payments) | Read-only access to the bank accounts you link, with your consent. If you send money from the chat: the payee's name, sort code and account number, the amount and reference, and your name and phone number, to set up the payment you approve at your bank | Under its own terms. Your consent to read your accounts lasts up to 90 days, and you renew it. |

We have data processing agreements with Google (for the Gemini API), Twilio and LoopMessage. Parallel, TrueLayer and Plaid work for us as processors on their standard terms; we have not signed a separate agreement with them. Some of these providers process data outside the UK. Parallel stores data in the United States.

**How long Stash keeps it.**

- **Your record** (your messages, spending, receipts and the things you asked us to remember): until you say DELETE MY DATA.
- **Things you ask us to forget:** deleted, not hidden.
- **Payee details and payment records:** in your record until DELETE MY DATA.
- **The country you live in:** in your record until you change it ("I live in Canada") or say DELETE MY DATA. We use it only to choose where to search. It does not change your bank, your currency or your price.
- **Splits and money-owed notes:** a split, with your friends' names and amounts, stays in your record until DELETE MY DATA. A split's payment page works for up to 60 days. A closed money-owed note stays until you say "forget everything" or DELETE MY DATA.
- **Prices found by a search**, if we ever store them: deleted once they are more than 30 days old.
- **Encrypted backups:** deleted after 30 days.
- **Coded usage counts:** kept for 13 months, then deleted. They hold no name, number, message or amount, only a coded tag.
- **Photos:** never kept.

**Your controls.** Send any of these as a message on its own:

- **STOP:** we stop messaging you. You get one message to confirm, then nothing more until you send START. Any split payment pages you shared stop working. If you have linked a bank, we stop reading it while you are stopped, and if you stay stopped for 30 days, we disconnect it.
- **START:** we can message you again. Split payment pages that STOP ended stay ended.
- **DELETE MY DATA:** we ask you to confirm, then reply DELETE within 10 minutes. We then remove your record and your entries in the shared price list. It does not reach encrypted backups (deleted after 30 days), the coded usage counts (deleted after 13 months), or the copies our providers keep under their own terms (see the table above).
- **REMOVE BANK:** we ask you to confirm, then reply REMOVE. We disconnect the bank at TrueLayer or Plaid and stop reading it. The payments we already stored stay in your record until DELETE MY DATA.
- **"Forget ..."** or **"forget my bank details":** we delete that item from your record.

**The shared price list.** Prices from receipts, and prices people type in, go into a shared price list that helps everyone find better prices. Each entry carries a coded tag, not your name or number, so DELETE MY DATA can take your entries back out. Prices found by a search are not shared unless we switch that on, and it is off.

**Affiliate links.** Some shop links in our search results go through Skimlinks. If you buy something through one, Stash may earn a small commission, at no extra cost to you. We say so in the chat. These links never change which results we show or their order. Amazon links are not wrapped. We do not store the wrapped links or send them to an AI model; we keep only the plain shop link.

**Questions.** Email us at support@stashai.co.uk.
