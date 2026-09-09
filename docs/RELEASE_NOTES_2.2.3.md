# Stash 2.2.3 — release notes (build 127 from main @ 711d4798, 2026-09-09)

## What's New (App Store, ≤4000 chars — paste as-is)
Make it yours. Pick the colour of your daily safe-to-spend — the hero number, your account rings and the home-screen widget all follow it. Tap the hero in edit mode to choose.

Log a spend in seconds. The quick-expense sheet opens on the amount with the number pad already up, suggests merchants you actually use, remembers what you last spent at each, and categorises typed names for you.

Shake to log, properly. Shake-to-log now works reliably across devices instead of only some of the time.

A clearer balance card. With one account linked, Stash shows that account on its own instead of an identical "All accounts" page beside it.

Better answers about the last 3 months. Ask Atlas to break down three months of spending and you get a real three-month report — categories, shares and merchants for the period you asked about, not the last 30 days.

Mention anyone in a shared goal. Type @ in a goal chat to tag the people you're saving with, not just Atlas and Solon — including members who haven't posted yet.

Pots stays put in your navigation, and our support address is now support@stashai.co.uk.

## Reviewer notes (App Review "Notes" field)
- Demo account: use the one on file. Pro features are free for all users until 30 Sept 2026 (in-app promo); a countdown banner appears from 24 Sept.
- No new permissions and no new entitlements. This build adds expo-updates (JS-only over-the-air fixes) and updates the widget extension to follow the user's chosen colour.
- Support address changed from support@astraai.co.uk to support@stashai.co.uk across the app, website and in-app assistant.

## Ship checklist
- [x] Gate green — tsc 0, lint 0, jest 6135/6135 (338 suites)
- [x] All work committed and pushed to main (@63030a63)
- [x] gemini-proxy deployed and byte-verified (new support address live)
- [x] No pending migrations (verified against live, not the ledger)
- [x] Hero colour fix: default swatch renders emerald on account pages (TestFlight 126 caught it)
- [x] EAS build 2.2.3 (127) finished and uploaded to App Store Connect (processingState VALID)
- [x] ASC: 2.2.3 version created, What's New + reviewer notes saved
- [x] ASC: build 127 attached (Build section reads 127 / 2.2.3, no 126)
- [x] ASC: App Store Version Release = **Automatically release this version** (verified after reload)
- [x] ASC: Submitted for Review 2026-09-09 ~04:00 — "1 Item Submitted", version state **Waiting for Review**
- [ ] Verify live via iTunes lookup

## Superseded
Build 126 (@63030a63) went to TestFlight and exposed the hero colour bug: with one bank
account the ring stayed the account-type blue whatever swatch was ticked. Do not attach it.

Build 125 (@7151ec84) was built and uploaded to ASC earlier tonight, then parked: it predates the
quick-expense, shake, hero-colour and expo-updates work, and — lacking expo-updates — could never
receive an OTA fix. Do not attach it.
