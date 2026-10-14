# Scan transactions vs Analyse statement (2026-10-14)

Design canvas: https://claude.ai/artifact/EgKvC6gDzxmV125ns7c3FD (entry-point map, Home
shortcuts, scanner landing, scanner locked, statement landing).

## Why

Two users who meant to add recent bank-app transactions went to Scan Statement. We do not
know their screens, versions or entitlement, so this is a lead, not a measured rate. Source
inspection found a likely contributor: on binaries 2.3.3+ (Focused Home, spec
`home-focused-build-spec-2026-10-08.md`), the Home shortcut row showed **only** "Scan
statement". The transaction scanner was reachable from Home only through Add expense →
"Scan bank app". On older binaries the two pills were "Daily Scan" and "Scan Statement".

## What changed (client only)

| Where | Before | After |
| --- | --- | --- |
| Home pills, both variants | "Daily Scan" (classic only), "Scan Statement" / "Scan statement" | **Scan transactions**, **Analyse statement** (Focused Home gains Scan transactions) |
| Add expense sheet card | Scan bank app | Scan transactions |
| `/scan-expenses` pick step | "Catch up in one scan", "at the end of the day", 3-tip card, "Or photograph a paper statement", statement card | One sentence: choose screenshots → check → save; fine print (6 screenshots, up to a year back, discarded); free-scan line + "After that, scanning needs Stash Pro."; **Choose screenshots**; "Take a photo instead"; **Add an expense by hand**; quiet "Want a budget from a statement? Analyse statement" |
| `/scan-expenses` lock card | Pro gate only | Pro gate + "Add an expense by hand · Free, and works offline." |
| Statement screen | "Get your real numbers / Two minutes…" | "Analyse a statement / See where your money goes, get a budget and find your bills." + "Just adding transactions? **Scan transactions**" |
| Statement free note | "First scans are free" | "Your first scan is free" (server allows 1) |

Navigation rules:
- Dashboard sheet → scanner: sheet closes first; the push runs on iOS `onDismiss` (700 ms
  timer fallback; Android runs at once). No native modal stacking.
- Scanner → "Analyse statement": `dismissTo('/(tabs)')`, then Home's own statement sheet
  opens (`requestImportHistoryOpen`, after the pop). Pushing the `/import` tab route from a
  stack screen mounted a second tab layout whose Back landed on a duplicate Home
  (seen on the simulator 14 Oct). With nothing underneath (cold link), dismissTo replaces.
- Statement route (`/(tabs)/import`) → "Scan transactions": always pushes
  `/scan-expenses?from=statement`, whose "Analyse statement" goes back to it. (A
  `from=scan` back() was removed: the tab route replaces the scanner, so back() went Home.)
- Scanner back arrow and Close: back when there is a screen underneath, else Home (a bare
  back() from a cold link did nothing: "GO_BACK was not handled").
- Leaving the statement screen with files/photos added asks "Leave this statement? / The
  files you added won't be kept." (Stay here / Leave). Nothing added: leaves at once.
- "Add an expense by hand" goes back (or to Home on a cold deep link) and opens the
  expense sheet, the same path as the existing "log today" hand-off. Pickers never reopen
  on their own.

Not changed: scan/save backends, duplicate detection, retry/insertedIds, subscription
reconcile, account attribution, balance match, statement budget-replace confirm,
balance-neutral backfill, prices, quotas, server enforcement.

## Pick step redesign (design C, 14 Oct)

Owner picked direction C from https://claude.ai/artifact/4gycYGiC6aVBfs8P5jMAtj: one big
dashed tile that is the main action ("Choose screenshots", up to 6 · up to a year back ·
never stored), then three equal tiles: Take a photo, Type it in, Analyse a statement. The
green text links are gone. The whole scanner moved onto the navy ramp of
`constants/designTokens` (`#0b1220` / `#121b2c`), review and done steps included (colours
only). Trade-off accepted: C gives "Analyse a statement" equal weight with the other two;
if usability shows people still drift into it, demote that tile to a quiet row.

## Review step redesign (C style, 14 Oct)

"Check what we found" heading with "{count} found. Tap anything to fix it."; "Pay
everything from" is one row showing the shared account (or "Different accounts") that
opens the account list, where a pick sets every row; each amount reads as one value ("−£4.50", the sign still
taps to flip in/out); dates read Today / Yesterday / "Sat 10 Oct" (`reviewDayLabel`,
calendar-day maths, DST-tested); already-logged rows get a dashed amber card and an
inline note; a ticked flagged row says "it will be added again" instead of "excluded";
footer "{n} of {m} selected" + total; button "Add 1 transaction" / "Add {n}
transactions", or an outlined "Nothing ticked yet" with a reason when everything is a
duplicate. These lines were template literals before (never translated); now they are
translated templates. Saving, duplicates, accounts and totals are unchanged.

## Access rules (read from the live DB / function source, 14 Oct)

- Transaction scan: Pro, or `free_scan_cap()` = **1 lifetime** free scan per auth user
  (`free_action_usage` `scan_free_lifetime`, spent by `consume_free_scan` in gemini-proxy,
  refunded when nothing is found). Anonymous users: 0.
- Statement analysis: Pro, or **1** free (`FREE_STATEMENT_SCANS = 1`,
  `profiles.onboarding_scan_count`, CAS increment in analyze-bank-statement; RPC
  `get_free_tries`). An in-code comment still says "3 free analyses"; the live number is 1.
- Scanned dates: today back to one year; future or older dates fall back to today
  (`lib/scanParsing.ts sanitizeDate`). Up to 6 screenshots per scan.

## Analytics

Existing coverage kept (no duplicates): Home pill taps via autocapture `ph-label`
(`home.scan-today`, `home.scan-statement` unchanged), scanner journey with entry point
`home_daily_scan`, picker/camera cancellation (`cancel_point`), Pro gate stage
`gate_pro` + `pro_gate_viewed`, save result. Expense sheet card: `logSheetScanTapped` +
journey hand-off.

Added (additive enum values, `lib/analyticsCatalogue.ts`, catalogue.json regenerated):
- entry point `statement_switch`: a scanner journey opened from the statement screen's link.
- `switched_to: 'manual_entry'`: the scanner's "Add an expense by hand".
New ph-labels: `scan.manual`, `scan.locked-manual`, `statement.scan-transactions-instead`.
`ANALYTICS_SCHEMA` stays 2: owner decision 2026-10-14 (the two values are additive; old
values keep their meaning).

Baseline: no PostHog numbers were read in this session. Scanner journeys by entry point and
`statement_import` switches exist since schema 2 (12 Oct); there is no event for "statement
screen opened" beyond the pill autocapture. No improvement figure is claimed.

## Shared-file notes (`app/(tabs)/index.tsx`, also touched by the budget session)

Only: `Platform` added to the react-native import; `afterImportCloseRef` /
`runAfterImportClose` / `handleImportScanTransactions` after `handleOpenImportSheet`;
the Daily Scan / Scan Statement pills in the "Your money" row; `onDismiss` and
`onScanTransactions` on the Bank Import modal. No budget code touched.

## Remaining hierarchy conflicts

- Focused Home spec removed the Daily Scan pill; this restores it as Scan transactions.
  Owner decision 2026-10-14: keep four pills (Add income, Scan transactions, Analyse
  statement, Debt).
- Scanner pick step has three quiet links under the primary (photo, by hand, statement).
- Camera overlay still says "Statement" (`openCamera({ subject: 'Statement' })`).
- `BankImportScreen` copy outside the landing ("Money Scan", "Scan a new statement") is unchanged.

## Verification

- Jest full suite: 26,631 pass; only `splitNotifyRow` fails, identically on the unmodified
  base under load (passes alone). New: `scanRouteNavigation`, `scanRouteI18n`, statement
  link tests in `bankImportBatchUpload`, landing/locked/link tests in `scanExpensesAccess`,
  manual-entry journey in `scanExpensesJourney`.
- `tsc`: no new errors (2 pre-existing in `groupChatLive.test.ts`). ESLint: 0 errors.
- Simulator (iPhone 17 Pro, iOS 26.4, dev build of this branch, demo account, 14 Oct):
  walked Home → Scan transactions → Analyse statement → sheet → Scan transactions → Back;
  Home → Analyse statement → Scan transactions; statement route → Scan transactions →
  Analyse statement (goes back); Add expense sheet card; cold-link Back. The walk found
  the three navigation bugs above; all fixed and re-walked. Journey map with the real
  screenshots: the "Journey" artboard on the design canvas.
- Still owed: free-user states on a device (demo account is Pro), large text, Arabic RTL,
  VoiceOver, and the leave-with-files prompt on a real upload.

## Uncoached usability script (founder, with the two users)

1. Open the candidate build on Home. Hand them a phone with a few recent bank-app screenshots.
2. Say only: "Add these recent transactions from your bank app to Stash." Do not name any button.
3. Note the first tap. Do not help. If they stall for 30 s, ask "What are you looking for?"
4. Note whether they reach review, whether they understand the account/total shown, and save.
5. Afterwards: "What would you expect Analyse statement to do?" (checks the label, not the flow).
Record: first tap, time to save, any wrong turn and where they recovered.

## Evidence needed before any limited free scanning allowance

Not implemented. To judge one: Gemini cost per scan (tokens per screenshot × screenshots per
scan, from gemini-proxy logs); scans per active scanner per week; free→Pro conversion of
users who used their free scan vs. those who did not (RevenueCat, not DB flags); scan-gate
views and what follows them (manual log, paywall, exit); retention of scanners vs. manual
loggers. Then compare allowance cost with the conversion it buys.
