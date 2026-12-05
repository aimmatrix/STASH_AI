<!--
DRAFT for the owner (security run S7.1, 16 Nov 2026). Not published. Nothing here is live.

How this file works:
- Every line that promises something carries a code note: <!- - claim: <id> - -> (written without the spaces). test/securityClaims.spec.ts
  holds one table that maps each id to the test files that prove it. The test fails if a claim here has no guard, if a guard file is
  missing, if this page gains a claim the table does not know, or if this page uses a banned phrase.
- A claim that is true only while a switch is on is marked "switch=NAME" (or "switch=A+B" when it needs both). Before publishing, leave
  out every line whose switch is not on in production. Today NO switch from the security run is on, so only the lines with no switch
  are true right now.
- SEND_MONEY_ENABLED is the product's switch (run 10, owner answer 192), not the security run's; it is on for the demo only. Promise
  P3 changed on 16 Nov 2026 from "Stash cannot move your money" to "Stash never moves money without your approval at your bank", which
  is true with the switch on or off. The line marked switch=SEND_MONEY_ENABLED (Stash can set a payment up) goes out only while it is on.
- Never write: "end-to-end encrypted" (except to say we are not), "bank-level security", "we don't store your data", "zero risk", or
  the old P3 ("Stash cannot move your money", "can only read your bank", "read-only", "no way to move money"): send money exists, so
  the claims test refuses them.
- [OWNER: ...] marks something only the owner can fill in.
-->

# How Stash keeps your money safe

Stash reads your bank so it can tell you what you can spend. That means we hold private things about you. This page says what we keep, who else sees it, what Stash can and cannot do, and where our protection stops.

## Our four promises

- We never use your messages or bank data to train AI, and the AI service we send them to does not either. <!-- claim: not-trained switch=PROVIDER_GUARD -->
- Your balances and payments are private to you. Nobody else using Stash can see them. <!-- claim: only-you -->
- Stash never moves money without your approval at your bank. Stash itself cannot approve a payment. <!-- claim: never-without-approval -->
- Without your Face ID, someone holding your phone cannot take a copy of your data, and a change to the bank details your friends pay you back to waits 12 hours. <!-- claim: face-id switch=PASSKEY_ENABLED -->

## What we keep, and where

We keep:
- your name, phone number and email
- your messages with Stash
- the payments and balances your bank shares with us, with your consent
- what you ask Stash to remember, how you like it to reply (for example "keep it short" or "call me Sam"), your goals, your plan, and any bills you split

It is stored on our server, and it is encrypted there. Your bank sign-in is encrypted again on its own. <!-- claim: encrypted -->
`[OWNER: name the country or region the server is in, once paid hosting in the UK or EU is set up.]`

Our own records of what the service did never hold your messages, amounts, phone number or links. <!-- claim: clean-logs -->

## How long we keep it

- The words of your messages: 30 days. After that we keep only that a message was sent, and when. <!-- claim: message-words-30-days switch=RECORD_RETENTION -->
- Bank payments: 400 days. We keep a few older ones only when Stash needs them to spot a bill that comes once a year. <!-- claim: bank-payments-400-days switch=RECORD_RETENTION -->
- If you stop being a customer and don't text us for 90 days, we disconnect your bank and delete your record. We never do this while you are paying or in your free week. <!-- claim: lapsed-90-days switch=RECORD_RETENTION -->
- Backups of our database: 30 days. They are encrypted too. <!-- claim: backups-30-days -->
- Anything, any time you ask: text DELETE MY DATA. <!-- claim: delete -->

## Who else sees your data

A few companies help us run Stash: the apps that carry your messages, the company that connects your bank, our AI model provider, our search provider and our payment provider.

- **The apps that carry your messages** (Meta's WhatsApp through Twilio, or iMessage through LoopMessage) see your messages on the way. Twilio keeps message logs for up to 13 months unless we delete them; LoopMessage up to 6 months.
- **Our AI model provider** (Google, through the Gemini API) sees the parts of a conversation it needs, with your phone number, email, full name and account numbers taken out of the text first. A photo you send (a receipt or a banking app screen) goes to it as it is, so anything visible in the photo goes too. Every request we send it asks Google not to log it (the Gemini API's `store: false` setting). `[OWNER: before publishing, confirm the key's Google project is on the paid tier and how long Google keeps paid-tier requests for abuse checks; then say it here, as this line said for xAI (30 days, no training).]`
- **Our search provider** (Parallel, only when you ask Stash to find a price) sees only the product words, never anything about you.
- **The company that connects your bank** (Plaid) reads your accounts and payments for us, under your own consent with it. It is under its own privacy policy, which says it may use data to improve its own systems, including AI.
- **Our payment provider** (Stripe) handles your card. We never see your card number. Its own privacy policy says it may use payment data for fraud checks and its own AI.

The full list, with what each keeps and for how long, is in our privacy policy.

## What Stash can do, and what it cannot

Stash can read your bank, with your consent, and answer your questions about your money.

If you ask it in chat to pay someone, Stash can set the payment up and send you a link. You approve it yourself in your bank's app. <!-- claim: payment-set-up switch=SEND_MONEY_ENABLED -->

Stash cannot:
- Move money without your approval at your bank, or approve a payment for you. Linking your bank lets Stash read it, nothing more, and Stash only sets a payment up when you ask it to in chat. <!-- claim: never-without-approval -->
- Show your data to anyone else who uses Stash. <!-- claim: only-you -->
- Send your phone number, email, full name, account numbers or private links to our AI model provider. <!-- claim: least-to-ai -->
- Send a card number, password, PIN or code you type to our AI model provider. <!-- claim: secrets-not-to-ai -->
- Keep a card number, password, PIN or code you type. We remove it from your chat history and tell you not to send it. <!-- claim: secrets-not-kept switch=SECRET_GUARD_ENABLED -->
- Use a model or search company we haven't checked. We only use the ones whose terms we have read and accepted. <!-- claim: checked-providers switch=PROVIDER_GUARD -->

## Face ID, only at the risky moments

Everyday chat needs nothing from you. No code, no password. <!-- claim: everyday-no-check switch=PASSKEY_ENABLED -->

We ask for one glance at your phone (Face ID or your fingerprint) only when:
- you change the bank details your friends use to pay you back
- you ask for a copy of your data
- you remove Face ID, or turn private mode off
- your number has been quiet for a long time and comes back
<!-- claim: face-id switch=PASSKEY_ENABLED -->

We never see your face or your fingerprint. Your phone checks it, and we only keep a public key that cannot be used to sign in anywhere else. <!-- claim: face-id-public-key switch=PASSKEY_ENABLED -->

No Face ID? If you change your payback details, the new ones wait 12 hours before friends see them, and you can reply UNDO CHANGE. <!-- claim: payback-hold switch=PASSKEY_ENABLED -->

When something important changes (Face ID added or removed, payback details, private mode, a copy of your data), we tell you at once. If it wasn't you, reply HELP. <!-- claim: change-notices switch=PASSKEY_ENABLED -->

If your number texts Stash on a second app (iMessage or WhatsApp) for the first time, we tell you on the app you already use. <!-- claim: second-app-notice switch=SECOND_APP_NOTICE_ENABLED -->

If your number goes quiet for 90 days, Stash asks you to confirm it's you before it shows anything. This protects you if your number is passed to someone else. <!-- claim: quiet-number switch=DORMANT_GUARD -->

## Private mode, if you want more

Text PRIVATE MODE ON. Your balance, your payments, your pay and your bank details are then shown only after a Face ID check, and our daily messages say only that an update is ready. <!-- claim: private-mode switch=PASSKEY_ENABLED -->

## Our safety net

- If we ever suspect a break-in, we can end every bank connection in one step and change our encryption keys without losing your data. <!-- claim: emergency-stop -->
- The pages we send you links to are not saved by your browser and are hidden from search engines. <!-- claim: private-pages -->
- Our testing tools cannot be switched on next to real people's bank data. <!-- claim: no-test-tools-live -->
- The waitlist and early-access lists are encrypted too. <!-- claim: lists-encrypted switch=SEAL_SIDE_FILES -->
- If you tell Stash about a message that looks like a well-known scam, it warns you. <!-- claim: scam-warning switch=SCAM_GUARD_ENABLED -->
- After a message like that, Stash will not set up a payment to anyone new for 24 hours, and it never sets up a payment to a "safe account". People you already pay are not affected. <!-- claim: scam-hold switch=SCAM_GUARD_ENABLED -->

## Where our protection stops

We'd rather tell you plainly:
- Your chat with Stash is not end-to-end encrypted to us. The company that carries it (Twilio and Meta for WhatsApp, LoopMessage for iMessage) carries the words, our server reads them, and our AI model provider sees what we send it.
- Messages already in your chat stay on your phone. We can't hide or delete them. You can lock the chat itself: in WhatsApp, press and hold the chat and choose Lock chat.
- Our server has to open your data to work with it. If someone broke into the running server, they could read it. We keep as little as we can, and we can shut everything down fast.
- Face ID stops someone who has your phone but not its passcode. Someone who knows your phone's passcode can get past it, as with most apps.
- If someone has your phone unlocked and can also get into your bank's app, they could approve a payment set up in chat. Stash's part is that it cannot approve anything itself.
- Unless you turn private mode on, anyone who can open your chat can read the figures Stash has already sent you.

## What you can do

- Delete everything: text DELETE MY DATA, then DELETE to confirm. Your bank connection is ended too. <!-- claim: delete -->
- Disconnect a bank: text REMOVE BANK, or remove Stash in your banking app. <!-- claim: remove-bank switch=MULTI_BANK_ENABLED -->
- Stop all messages: text STOP. <!-- claim: stop -->
- See what we hold: text WHAT DATA DO YOU HAVE. <!-- claim: data-view switch=DATA_VIEW_ENABLED -->
- Get a copy: text EXPORT MY DATA. After a Face ID check you can download it, up to twice a day. <!-- claim: export switch=DATA_VIEW_ENABLED+PASSKEY_ENABLED -->
- Ask us straight: "can you move my money", "is my data safe" or "do you train AI on my data". You get a plain answer. <!-- claim: safety-answers switch=SAFETY_ANSWERS_ENABLED -->

Questions? Email support@stashai.co.uk.
