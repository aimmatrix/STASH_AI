# Siri and voice expenses

The one thing to say: **“Hey Siri, Stash it.”** Stash opens already listening;
say the purchase (“£15 at Tesco”) and pause. It is saved to the manual wallet,
Stash shows what it logged, and **Undo** takes it straight back out.

## Why not “Hey Siri, I just spent £15 at Tesco”?

Siri has to pick an app before it hears the purchase, and no public API lets a
third-party app claim a free sentence:

- **App Shortcut phrases** need the app name or a registered synonym, and their
  only parameters are predefined entities or enums. A free-text amount or shop
  cannot be part of the trigger ([WWDC23 10102](https://developer.apple.com/videos/play/wwdc2023/10102/)).
- **The iOS 27 Siri** routes natural language without the app name only to intents
  that adopt an App Schema. The schema domains are audio, calendar, camera,
  clock, mail, maps, messages, notes, phone, photos, reminders and in-app
  search; none covers finance or expenses ([App schema domains](https://developer.apple.com/documentation/appintents/app-schema-domains),
  [WWDC26 240](https://developer.apple.com/videos/play/wwdc2026/240/)). Checked 2026-09-22.
- Said in one breath, “I spent £15 at Tesco” goes to Siri or the Tesco app.
  That is what the 2.2.7 (133) device test saw.

So the trigger stays as short as Apple allows, and Stash takes the purchase
itself. **Stash** is registered as an app-name synonym (`INAlternativeAppNames`).

## Ways in

| Path | What the user does |
| --- | --- |
| Siri | “Stash it”, “Tell Stash I spent”, “Log it with Stash”, “Log expense in Stash”, … (26 phrases, all on **Speak an Expense**) |
| Action button | Settings → Action Button → Shortcut → Stash AI → Speak an Expense |
| Back Tap / own phrase | A Shortcut running **Speak an Expense**, e.g. named “I just spent”: “Hey Siri, I just spent”, pause, purchase |
| In the app | **Speak an expense instead** on the empty expense form, or Profile → App & security → Siri Shortcuts |
| Automations | **Log Spoken Expense** takes text (e.g. from Dictate Text). It has no Siri phrase |

Every spoken-expense phrase goes to in-app listening. Siri's own “What did you
spend?” question was the path that answered with “which one?” and re-asked the
amount on a real iPhone. A test fails if any phrase is registered twice or
lacks the app name (`__tests__/siriNativeWiring.test.ts`).

Other actions: **Next Subscription**, **Daily Safe to Spend**, **Call Solon** (plus
the African mom/mum aliases), **Quick Expense** and **Quick Subscription** (open forms).

## What is understood

`lib/siriExpense.ts` is a deterministic English grammar, with no LLM:

- Amount first or shop first: “£15 at Tesco”, “Tesco £15”, “Tesco for fifteen pounds”, “I spent £15 in Tesco”.
- What was bought: “£4.20 on a coffee at Pret”, “£3 for parking”, “I bought lunch for £8 at Pret”, “£20 of petrol at Shell”.
- Everyday money: “15 quid”, “a fiver”, “a tenner”, “a grand”, “twelve ninety nine”, “80p”, “£15 and 50p”, “15 bucks”, “5,000 naira”.
- Filler is ignored: “Stash it, …”, “please”, “thanks”, “on my card”, “in cash”, “just now”, “this morning”.
- Refused, with a spoken reason: two amounts or a range (“20 to 25 pounds”), past dates,
  money coming in (“got paid”, “received”), owing or lending, questions and negations,
  another currency than the wallet's, more than two decimals, over 1,000,000.
- Category: the user's own history first (recent merchants, learned choices), then
  shop and item keyword rules in `lib/transactionEmoji.ts`. Never Savings.

While listening, the screen shows what it understood (“£15.00 · at Tesco · Food”).
Once the words read as a complete purchase, a 1.2 s pause finishes; otherwise
the native 3 s silence timer applies.

## Request and save lifecycle

Native code writes a random UUID and a 55-second request, `"protocol": 2`, to the
App Group mailbox and opens `/siri-action?id=…`. URLs alone never carry a
purchase or authorise the microphone. The route waits for session, onboarding
and vault gates, answers through the mailbox, and for dictation hands off to
`/voice-expense` once native has consumed the answer (a one-use
acknowledgement) and Stash is active. Requests without `protocol` come from
builds up to 2.2.8 (135), including the App Store's 2.2.6. They keep the older
handoff (request removed + app active), so this JavaScript is safe to ship to
them by OTA.

`log_siri_expense` binds to `auth.uid()`, checks the wallet currency under a row
lock, inserts the transaction and debits both wallet columns in one database
transaction. The idempotency key is `siri:<request UUID>` (one per Siri request
or recording). A refusal from the database (it carries an error code) means
nothing was saved. A lost response, gateway error or dropped connection is
reported as **unconfirmed**: check Activity before saying it again.

After a save, voice expenses trigger what a typed Quick Expense save does
(`lib/voiceExpenseEffects.ts`): recent merchants, the `transaction_logged` and
`voice_expense_logged` events, activation, the logging streak, the referral
reward, round-ups, Solon's review, and cancelling today's check-in reminder.

The dictation screen stays put through a token refresh. `AuthContext` briefly
blanks `hasCompletedOnboarding` on every `TOKEN_REFRESHED`, and that used to
cancel a live recording.

## Release

1. **Database:** done. `supabase/migrations/20260922210000_log_siri_expense_currency_code.sql`
   (stamps the wallet currency on each row, refuses a third decimal) was applied
   on 2026-09-22 and is recorded remotely as `20260922221557 log_siri_expense_currency_code`.
   A live call that was rolled back produced an NGN-stamped row with one wallet
   debit, and refused OMR 1.234. Rollback: re-run
   `20260921010000_fix_siri_expense_legacy_wallet_sync.sql`. Never `supabase db push` here.
2. **Native build:** App Intents and `modules/expense-dictation` are native. They need
   an EAS build, not an OTA. The last candidates were 2.2.7 (133) and 2.2.8 (135),
   both built from `codex/siri-voice-entry-2026-09-21`, whose TestFlight upload
   succeeded. The phrase routing above needs a build newer than 135.
3. **Device acceptance**, on the signed candidate with a test account:
   “Stash it” cold and warm, then “£15 at Tesco”: exactly one expense and one
   wallet debit, then Undo. Also: the Action button, a named Shortcut, a locked
   phone and locked vault, first-run mic/speech permission (allow and deny),
   airplane mode (unconfirmed path), Siri → Solon call handoff, VoiceOver and
   large text on the listening/saved screens.

Automated checks:

```sh
npx jest siri voiceExpense expenseAudioGuard categorySuggest
PGLITE_MODULE=<path>/@electric-sql/pglite/dist/index.js node scripts/audit/siri-expense-smoke.mjs
node scripts/audit/siri-mailbox-smoke.mjs
npx tsc --noEmit
```

Verified 2026-09-22 on main: the Siri/voice suites, the SQL smoke (including NGN
currency stamping and OMR precision), tsc, and a Release simulator build whose
generated App Intents metadata has 6 App Shortcuts, 26 phrases on Speak an
Expense, and none on Log Spoken Expense. Not verified: real Siri speech and
microphone handoff, which need a physical iPhone.

History: the 2026-09-21 stress test, deployment and voice-entry notes are on
branch `codex/siri-voice-entry-2026-09-21` under `docs/siri/` and `docs/deploy/`.
