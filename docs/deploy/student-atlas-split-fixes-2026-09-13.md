# Student verification, Atlas actions, widgets and split bills — 13 September 2026

These changes are local source changes. No migration, edge function, app release, email campaign or store pricing change has been deployed.

## Balance report

The screenshot shows a £3,139.84 wallet named Chase and a £6,289.84 combined total. The shared wiring passed the all-account total into the named wallet's “including savings & debt” row. That added other bank/card balances to the card even when savings and debt were both zero.

The card now owns its calculation: wallet balance + savings pots − tracked debt. It no longer accepts an all-account total prop, so this mismatch cannot recur at another call site. With no savings or debt, there is no second total. The separate all-account/net-worth views keep their normal aggregation. This applies to every named wallet, not a special case for Chase or £3,150.

Also removed a separate confirmed defect: opening the dashboard could overwrite a zero wallet by summing historical transactions, then subtracting pot balances. An explicit zero is a valid balance, and historical transaction totals are not an opening balance. Reads now leave the wallet unchanged. Existing saved balances and account rows were not deleted or guessed to be duplicates.

## Student verification

Apply `20260913161000_student_verification.sql`, then deploy `student-verification`. The handler verifies the JWT itself; config.toml sets verify_jwt=false for the gateway only.

Required edge secrets:

- `STUDENT_OTP_SECRET`: a random secret of at least 32 characters, used to HMAC codes bound to the user and challenge.
- `RESEND_API_KEY`: the existing transactional email provider key.
- `STUDENT_EMAIL_FROM`: a sender on a verified Resend domain, e.g. `Stash <verification@your-verified-domain>`.

Never place these in EXPO_PUBLIC variables. The service role key is provided by Supabase to the function.

The flow appears after the onboarding plan is saved and before the user continues to Home. It is optional and also reachable from the paywall at `/student-verification`. It verifies a separate email without replacing the sign-in email. Codes last 10 minutes, have five attempts, and are replaced on resend. Requests have a 60-second cooldown and a five-per-hour limit that survives successful verification. Anonymous accounts cannot request codes. A verified address can belong to only one Stash account.

Eligibility expires at 00:00 UTC on the next 1 September. A verification on 31 August therefore lasts only until 1 September; no rolling 12-month extension is used. A fresh status RPC computes expiry using database time, so expiry does not depend on a cron job or app launch. Home prompts during the 30 days before expiry and after expiry. Reverification is available through the same code flow.

The initial supported domain suffixes are `.ac.uk` and `.edu`. Add other vetted institutions to `student_email_domains` using the service role; do not let the app edit this table. For example, a university can be added with `include_subdomains=true`. An address like `user@uni.ac.uk.attacker.com` does not qualify. Email ownership verifies continued mailbox access, not enrolment; institutions that retain alumni mailboxes need a stronger eligibility provider if current enrolment must be proved.

### RevenueCat / store handoff — required before enabling discounts

`student_pricing_settings.enabled` starts false. Verification can work while billing is off. Monthly and annual student packages are filtered from offerings unless both current server eligibility and pricing activation are true. The purchase helper checks both again immediately before purchase. Packages are identified by `student` in their package or product identifier; monthly and annual analytics are distinguished.

**The app does not reprice an existing App Store / Play Store subscription.** Hiding a cheap product after September does not change its renewal price. Do not configure permanently cheaper auto-renewing student products and assume this verification gate will fix renewals.

Your RevenueCat/store setup still needs:

1. The normal monthly/yearly base subscriptions, with time-limited student discounts whose terms return to the regular price when the discount ends.
2. A server eligibility check before issuing every new student discount: `student_verifications.valid_until > now()`. Client attributes alone are insufficient.
3. The appropriate offer redemption/signing integration for the chosen store mechanism. The existing package checkout here is standard `purchasePackage`; it does **not** sign or reapply Apple promotional offers or Google subscription options. This integration must be completed for the chosen mechanism before activation.
4. A tested renewal policy at the September boundary. Honour already-paid periods; revalidation qualifies a future discounted period rather than changing the price of a year already purchased. Test both new subscribers and repeat subscribers because store offer eligibility differs.
5. Only after those checks, enable the server switch with `update public.student_pricing_settings set enabled=true where id=true;`.

This handoff deliberately leaves discount checkout disabled instead of silently allowing indefinite cheap renewals. Existing paid entitlements are not revoked by student expiry.

References: [RevenueCat subscription offers](https://www.revenuecat.com/docs/subscription-guidance/subscription-offers), [Apple promotional offers](https://developer.apple.com/documentation/storekit/implementing-promotional-offers-in-your-app).

## Atlas

Apply `20260913162000_atlas_plan_actions.sql` before releasing the app and deploy `gemini-proxy` with its shared persona instructions.

Atlas can propose a monthly budget change, a goal with name/target/optional deadline, and a pot with an optional initial deposit. It extracts the draft from the conversation, asks for missing required amounts, and shows the exact proposed values in a confirmation card. A monthly budget change proportionally rescales spending categories and preserves Savings. A zero budget is supported. Successful actions invalidate Home data.

The RPC is security-invoker and retains existing row-level security. It commits an action and its receipt atomically, keyed by authenticated user + assistant message ID. A repeated confirmation returns the previous result instead of creating another goal/pot or funding it twice. A failed funding transfer rolls back the pot and receipt. Existing client goal/pot caps still apply.

## Widgets

New/unset preferences default to private; explicit opt-outs remain respected. Only safe-to-spend/account spending values are masked. Money health, logged days, and the next bill (including merchant and amount) remain visible even with the app balance eye hidden.

A widget tap requests owner authentication. Vault and widget calls share an in-flight OS prompt, avoiding parallel prompts, and a just-completed vault authentication can satisfy the tap. Ordinary app unlocks no longer grant a reveal window. Cancellation and late authentication across sign-out cannot grant a new remembered authentication.

The Swift timeline requests reveal now and masking 10 seconds later and clamps reveal deadlines to 10 seconds. **WidgetKit owns display timing, so exact second-level re-hiding on the Home Screen cannot be guaranteed.** The settings copy states this limitation. Check on a physical device, including cold launch, an already-open app, cancelled Face ID, passcode fallback, backgrounding, and sign-out. [Apple widget update guidance](https://developer.apple.com/documentation/widgetkit/keeping-a-widget-up-to-date/).

## Split bills

- Friend selection supports search and collapse while retaining selected IDs. The hub also searches across all person balances, not only the first preview rows.
- The keyboard scroller reacts to iOS keyboard-frame changes and scroll-content layout changes, revealing the focused bank input after the spacer is laid out. It cancels pending reveal timers when the keyboard hides.
- The hub Back control has a 44-point target, no artificial press delay, and a valid Home fallback.
- Payment screenshots are supporting evidence only. `splitbill-submit-proof` validates the path, image and size, stores a pending claim, and notifies for confirmation. It never applies ledger payments or uses OCR to auto-confirm a screenshot.
- Deploy **both** `splitbill-submit-proof` and `splitbill-mark-paid`. The latter blocks debtor participants from bypassing proof submission; the bill owner and an IOU creditor can confirm. The two confirmation screens use a stable key for the same displayed claim to prevent duplicate partial payments from double taps/retries.

The attached image was a balance screenshot, not a proof-of-payment screenshot. The code path was reviewed; any separate screenshot-specific concern remains to be supplied.

## Validation

- 171 focused Jest tests passed across 13 suites, covering proposal parsing/cards, student verification UI, shared authentication, screenshot pending-only behavior, privacy, keyboard handling, paywall eligibility, and balance labels.
- An isolated PGlite/PostgreSQL run passed 38 database checks for code limits/replay, expiry, ownership restrictions, pricing activation, budget scaling, and atomic/replayed goal/pot actions. It uses a minimal schema matching the touched columns; it is not a full production-schema migration replay.
- TypeScript checking, focused ESLint checks and Swift syntax parsing passed locally. A physical-device UI/build and store sandbox renewal test are still required before release.

Re-run the database checks with `node scripts/verification/student-atlas-db.mjs /path/to/@electric-sql/pglite/dist/index.js`. The runner never connects to Supabase.
