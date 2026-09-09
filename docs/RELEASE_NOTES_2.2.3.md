# Stash 2.2.3 — release notes (build from main @ 7151ec84, 2026-09-09)

## What's New (App Store, ≤4000 chars — paste as-is)
A clearer balance card. With one account linked, Stash now shows that account on its own instead of an identical "All accounts" page beside it.

Pots, always where you left them. Pots stays in your navigation regardless of which other features you have switched on.

Better answers about the last 3 months. Ask Atlas to break down your spending over three months and you get a real three-month report — categories, shares and merchants for the period you actually asked about, not the last 30 days.

Mention anyone in a shared goal. Type @ in a goal chat to tag the people you're saving with, not just Atlas and Solon — including members who haven't posted yet.

## Reviewer notes (App Review "Notes" field)
- Demo account: use the one on file. Pro features are free for all users until 30 Sept 2026 (in-app promo); a countdown banner appears from 24 Sept.
- No new permissions, no new capabilities, no native changes since 2.2.2.

## Ship checklist
- [x] Gate green — tsc 0, lint 0, jest 5957/5957
- [x] Commits pushed to main (4 fixes + 2 release)
- [x] gemini-proxy deployed and byte-verified against repo
- [x] No pending migrations (verified against live, not the ledger)
- [x] EAS build 2.2.3 (125), uploaded to App Store Connect
- [ ] ASC: What's New pasted, build 125 attached
- [ ] ASC: App Store Version Release = **Automatically release this version**
- [ ] ASC: Submit for Review (Add for Review only creates a draft)
- [ ] Verify live via iTunes lookup
