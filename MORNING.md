# Morning handoff: Stash for Business, first website slice

Overnight run, 28 October 2026. Brief: [docs/strategy/2026-10-28-stash-business-web-slice-build-brief.md](docs/strategy/2026-10-28-stash-business-web-slice-build-brief.md).

> **Full build with demo data, 28 October (afternoon).** The rest of the plan's first release (§6) is now built, and two demo businesses are filled with about three months of dummy data. See [Full build](#full-build-28-october-afternoon) below.

> **Finishing pass, 28 October (daytime).** Rebased onto origin/main `33de4f19`, then added the weekly briefing with a recorded review, editing and "mark as paid", "Compare purchase dates", and the CSV export for an accountant. Details in [Finishing pass](#finishing-pass-28-october) below. The overnight notes that follow are kept as written, with the "Not done" and "Branch" sections updated.

**All four build steps are done, plus a polish pass.** The barber demo, Overview and "Can I afford this?" work, as do money setup, the explanation, saved decisions, sign-in, business creation and the isolation test. It runs locally only. Nothing was pushed, merged, deployed or emailed. The production Supabase project was not touched.

## See it

```sh
cd /Users/ammad/Downloads/Projects/stash-wt-business-slice/business-web && npm run dev
```

Then open **http://localhost:5317/demo** for the seeded barber. **http://localhost:5317/** gives sign-in, account creation and a new business. In this mode, accounts stay in your browser.

To use real accounts on the local Supabase stack (it is still running from the night; start it again with `supabase start --workdir .` in `business-web/`), see "Run against local Supabase" in [business-web/README.md](business-web/README.md).

Try these:

- Demo → **Can the business afford this?** → £1,800 chair on any date: **Yes, £400 to spare**.
- Change the amount to £2,400: **£200 short**, with the first short day and the most you could spend.
- **Save decision**. Then go to **Money setup**, add a bill and save. The saved decision is now marked **Outdated**.
- Add "Shop rent £1,200" a second time. The Overview stops giving an answer until you pick **Same one, count it once** or **Both are real**.

## Full build (28 October, afternoon)

### See it

```sh
cd /Users/ammad/Downloads/Projects/stash-wt-business-slice/business-web && npm run dev
```

- **http://localhost:5317/demo**: Fade & Co. Barbers (sole trader). Same plan §4 figures as before, so £2,200 uncommitted.
- **http://localhost:5317/demo/studio**: Northlight Studio (limited company). The plan §4 freelancer: a £1,200 invoice is 9 days late while a £1,800 contractor bill is due, so the month is **£640 short**.
- Switch between the two from the business name at the top left.
- The dev server already running from this session is at **http://localhost:5327**.
- The demo rebuilds itself each day, so its dates stay current. Changes last until the next day, or until you clear site data.

### Demo data (all made up, labelled "Demo" on every screen)

| | Fade & Co. Barbers | Northlight Studio |
|---|---|---|
| Money records | ~120 over 92 days: daily card takings (Tue–Sat), weekly cash banked, product sales, rent, wages, supplies, energy, water, insurance, card fees, ads, clippers, owner drawings, tax-savings transfers | ~60: client payments, Figma/Adobe/Google, coworking desk, director's salary, accountant, insurance, contractor, HMRC VAT, dividends, travel, lunches, VAT-savings transfers |
| Spending review finds | Booking app £45 → £55; a £86.40 supplies charge twice in two days | Adobe £56.98 → £62.99; Google £14 → £16.80; Shutterstock twice |
| Invoices | 2 paid (one after a reminder), 1 unconfirmed wedding booking | 1 overdue with 1 reminder sent, 1 due in 14 days, 1 unconfirmed, 2 paid |
| Saved decisions | "Second barber chair" (fits, current) and "Shop sign repaint" (outdated: rent changed since) | "New laptop" (doesn't fit) |
| Weekly reviews | 3 (7, 14 and 21 days ago) | 2 (8 and 15 days ago) |
| Business details | Legal name, 5 April year end, not VAT registered, accountant | Ltd name, 31 March year end, VAT registered, accountant |
| Founding access | Illustrative dates | Illustrative dates |

### What was added (plan §6 first release)

| Plan item | What you'll see | Where | Screenshots (375 / 1280) |
|---|---|---|---|
| §6.2 Reviewed money records | **Money in and out**: three-month chart and table (customer takings, costs, what's left, owner pay), costs by category for the last 30 days, every record by month, with All/In/Out and tap to re-file or remove | `/b/<id>/records`; logic `lib/business/records.ts` | [375](morning-screenshots/full-records-375.png) · [1280](morning-screenshots/full-records-1280.png) · [studio 1280](morning-screenshots/full-studio-records-1280.png) |
| §6.2 Uploads | **Add money records** offers three ways: bank screenshot, statement file (CSV), or by hand (with a "paid in cash" tick). Every import goes through **Check before saving**: rows already recorded are unticked, unreadable lines are listed with their line numbers, categories can be changed, and the statement's closing balance can update the bank balance | `/b/<id>/records/add`; CSV reader `lib/business/statementCsv.ts` | [choose](morning-screenshots/full-add-records-1280.png) · [review 375](morning-screenshots/full-import-review-375.png) · [1280](morning-screenshots/full-import-review-1280.png) · [by hand](morning-screenshots/full-manual-375.png) |
| §6 Thin invoice register | **Invoices**: owed, overdue, and paid in the last 30 days; grouped Overdue / Waiting / Paid; next number suggested | `/b/<id>/invoices`; logic `lib/business/invoices.ts` | [375](morning-screenshots/full-invoices-375.png) · [1280](morning-screenshots/full-invoices-1280.png) |
| §4 freelancer / §3 Get paid | **One invoice**: dates and reminders; for an overdue one, **Review payment reminder** gives an editable draft (first one polite, later ones firmer), **Copy reminder**, **Open in my email** and **I've sent it**. "What it means for your cash" shows the lowest point if it arrives on a chosen date versus not at all, then **Count it on…**. **It's been paid** can also add the money to records | `/b/<id>/invoices/<id>` | [overdue](morning-screenshots/full-invoice-overdue-375.png) · [reminder 1280](morning-screenshots/full-invoice-reminder-1280.png) |
| §3 Control spending | **Spending review**: fixed prices that went up (with the yearly cost), possible double charges (**Both are real** / **Recorded twice, remove one**), and every regular cost | `/b/<id>/costs` | [375](morning-screenshots/full-costs-375.png) · [1280](morning-screenshots/full-costs-1280.png) |
| §6.1 Business details | Trading name and type (editable now), legal name, year end, VAT status and number, accountant, plus a read-only **Your access** card | `/b/<id>/details` | [375](morning-screenshots/full-details-375.png) · [1280](morning-screenshots/full-details-1280.png) |
| §6.9 PDF export | **Accountant pack**: one white printable page with details, cash position and assumptions, three months in and out, costs by category, invoices owed, bills due and saved decisions. **Print or save as PDF** uses the browser's print dialog | `/b/<id>/pack`, linked from Export | [375](morning-screenshots/full-pack-375.png) · [1280](morning-screenshots/full-pack-1280.png) |
| §6.9 CSV | New "Money in and out" CSV. The records CSV now carries invoice number, customer, dates and reminders | Export | [1280](morning-screenshots/full-export-1280.png) |
| §6.3 Owner withdrawals | A bill can be marked **This is paying myself**. It shows as owner pay, and the Overview row becomes "Bills and owner pay" | Money setup | — |
| Overview | Two link groups (Decide; Records), invoices and last-30-days lines, a business switcher, a Business details link and the access date | `/b/<id>` | [barber](morning-screenshots/full-barber-overview-1280.png) · [studio 375](morning-screenshots/full-studio-overview-375.png) · [1280](morning-screenshots/full-studio-overview-1280.png) |
| Weekly plan | When the next step is chasing an overdue invoice, the button is **Review payment reminder** and opens that invoice | `/b/<id>/plan` | [studio](morning-screenshots/full-studio-plan-1280.png) |

The engine is unchanged (`calcVersion` still `business-cash/1.0.0`). Invoices are ordinary receipts: the engine reads the expected date, and an overdue one is left out until it gets a new date.

**Screenshots honesty:** the website does not read real screenshots yet. The scanning service is an edge function, and none were deployed. In the demo a sample reader returns five rows, labelled "Demo: these are sample rows, not a reading of your picture". Signed in, the screen says screenshot reading isn't connected and points to the statement import. The CSV import is real.

**Storage:** new migration `business-web/supabase/migrations/20261028020000_records_invoices_details.sql`, applied to the **local** stack only. It adds the `money_records` table (members-only RLS, all-or-none inserts; removing a record marks it removed and keeps it for the audit trail), invoice columns on `obligations`, and business-detail columns on `businesses`. `save_business_inputs` and `export_business` were rewritten with create-or-replace and keep everything they did before.

### Checks (real exit codes, run unpiped)

| Check | Result |
|---|---|
| `npx jest` on the 4 business test files | **exit 0**, 72/72 (21 new in `__tests__/businessRecordsInvoices.test.ts`). The new file also passes with `TZ=America/Los_Angeles` |
| `npx tsc --noEmit` (root) / `cd business-web && npx tsc --noEmit` | **exit 0** / **exit 0** |
| `npx eslint lib/business __tests__/businessRecordsInvoices.test.ts` | **exit 0** |
| `cd business-web && npm run build` | **exit 0**, 360.55 kB JS (104.56 kB gzip) |
| `npm run test:isolation` (local stack) | **exit 0**, 9/9. New: a second user can't read, add, change or remove another business's money records or details, and their export doesn't carry them |
| `e2e-full.mjs` (new) at 375 and 1280 | **exit 0** at both, 35 checks. Studio shortfall → overdue invoice → second reminder → new date clears the gap; statement import with "already recorded", an unreadable line and the balance offer; sample screenshot; cash sale; new invoice numbered FC-017; price rise found but energy not flagged; double charge removed; details email check; pack; switcher; no sideways scroll at 320px on 7 new screens; no page errors |
| `e2e-records-supabase.mjs` (new), local Supabase | **exit 0**: a new account adds a cash sale, imports a statement, adds an invoice, marks it paid and saves details, then reads it all back after a reload |
| `e2e-demo.mjs` / `e2e-finish.mjs` at 375 and 1280 | **exit 0** at both, after updating 4 assertions that assumed an empty demo (it now starts with decisions, reviews and paid invoices) |
| `e2e-accounts.mjs`, local Supabase at 375 and 1280, and browser mode | **exit 0**, 17/17 each |

**Dependencies:** none added or changed (`git diff package.json business-web/package.json` is empty).

### Not done in this pass

- **Offline capture and pending sync (§6.2)** and the **installable app (PWA)**.
- **Real screenshot reading.** It needs the scanning edge function pointed at the business tables, which means deploying one.
- **Founding access management (§6.10)** is display-only, with demo dates. Payment state, activation and refunds wait on your decisions.
- **Partial payments**, branded invoice PDFs and sending reminders from Stash. These belong to the plan's next release; reminders are copy-and-send by design.
- The "Both are real" choice on a double charge is remembered in this browser only.
- No VoiceOver or keyboard-only walkthrough of the new screens, and no Safari/iOS check. Headless Chrome only, as before.

### New questions for you

1. **Screenshot reading for business:** reuse the personal app's scan function on a separate project, or wait for statement import to prove itself?
2. **Reminder wording:** the draft first and second reminders are in `lib/business/invoices.ts`. They are sent from the owner's own email. Is that right for the pilot?
3. **Founding access card:** what should it say for a real founder, and should it appear on the Overview (it's a footer line now)?

## Finishing pass (28 October)

| Added | Where | Screenshots (375 / 1280) |
|---|---|---|
| **Weekly briefing** (plan §6.8): what changed since the last review, what needs attention, one next step, and **I've done this** / **Not this week**, saved as a weekly review. Due again 7 days later. | "This week's plan" (`/b/<id>/plan`); logic in `lib/business/briefing.ts`, wording in `briefingText.ts` | [due 375](morning-screenshots/plan-briefing-375.png) · [1280](morning-screenshots/plan-briefing-1280.png) · [reviewed 375](morning-screenshots/plan-reviewed-375.png) · [1280](morning-screenshots/plan-reviewed-1280.png) |
| **Change a record in place**, and **Mark as paid / received**. A monthly item moves to next month's date instead. Paid items sit in "Paid or received" with **Undo**, and a reminder to update the balance appears. | Money setup | [change 375](morning-screenshots/setup-change-375.png) · [1280](morning-screenshots/setup-change-1280.png) · [paid 375](morning-screenshots/setup-paid-375.png) · [1280](morning-screenshots/setup-paid-1280.png) |
| **Compare purchase dates** (plan §4): the earliest date it fits, then weekly steps, each with **Use this date**. It opens by itself when something doesn't fit, and says it can't see past day 30. | "Can I afford this?"; logic in `lib/business/compareDates.ts` | [375](morning-screenshots/afford-compare-375.png) · [1280](morning-screenshots/afford-compare-1280.png) |
| **Export for your accountant** (plan §6.9): records CSV (every entry, including paid ones, saved decisions and weekly reviews, and whether Stash counted each) and a 30-day forecast CSV. Made in the browser. Text cells are protected against spreadsheet formulas. | Overview → Export (`/b/<id>/export`); logic in `lib/business/exportCsv.ts` | [375](morning-screenshots/export-375.png) · [1280](morning-screenshots/export-1280.png) |
| **Accessibility:** after each in-app move, focus goes to the new screen's heading, so screen readers announce it. The ready Overview had no `<h1>`; it now has a hidden one. Every screen checked for sideways scroll at 320px (WCAG reflow). | `App.tsx`, `Overview.tsx` | — |
| **Storage:** new `weekly_reviews` table with the same membership RLS. `export_business` now includes it. Applied to the **local** stack only. | `business-web/supabase/migrations/20261028010000_weekly_reviews.sql` | — |

No engine figure changed, so `calcVersion` stays `business-cash/1.0.0`. Every compared date is a full `forecastCash` run. The briefing only reads engine output.

### Finishing-pass checks (real exit codes, run unpiped)

| Check | Result |
|---|---|
| `npx tsc --noEmit` (root) | **exit 0** |
| `npx jest __tests__/businessCashEngine.test.ts __tests__/businessExplain.test.ts __tests__/businessBriefingExport.test.ts` | **exit 0**, 51/51 (17 new). New file also exit 0 under `TZ=Europe/London` and `TZ=America/Los_Angeles` |
| `npx eslint lib/business __tests__/businessBriefingExport.test.ts` | **exit 0** |
| `cd business-web && npx tsc --noEmit` / `npm run build` | **exit 0** / **exit 0**, 274.19 kB JS (82.02 kB gzip) |
| `npm run test:isolation` (local stack, new migration applied) | **exit 0**, 5/5, now also covering `weekly_reviews`: read, write, export and signed-out access |
| `e2e-finish.mjs` (new) at 375 and 1280 | **exit 0** at both: 19 checks covering briefing, recorded review surviving a refresh, change, mark paid, "what changed", compare dates, "Use this date", both CSV downloads with their contents checked, focus on headings, no sideways scroll at 320px, and no page errors |
| `e2e-demo.mjs` at 375 and 1280 | **exit 0** at both (11 checks, unchanged) |
| `e2e-accounts.mjs`, browser mode | **exit 0** |
| `e2e-accounts.mjs`, local Supabase mode, 375 and 1280 | **exit 0** at both: 17 checks, including the new "weekly review saved to the account and read back" |

The tests caught one bug during the pass: a fixed CSV note that contained a comma wasn't quoted. Every cell is now quoted when needed.

**Not browser-tested in Supabase mode:** editing and mark-paid. They save through the same `save_business_inputs` upsert, which already writes `status` and every field, but no browser check drives them against the local stack.

## What was built

| Screen | Status | Screenshots (375 / 1280) |
|---|---|---|
| Sign in / create account / forgot password | Built | [sign-in 375](morning-screenshots/sign-in-375.png) · [1280](morning-screenshots/sign-in-1280.png) · [error 375](morning-screenshots/sign-in-error-375.png) · [1280](morning-screenshots/sign-in-error-1280.png) |
| New business (trading name, sole trader / limited company, GBP) | Built | [375](morning-screenshots/new-business-375.png) · [1280](morning-screenshots/new-business-1280.png) |
| Overview: new business | Built | [375](morning-screenshots/overview-new-375.png) · [1280](morning-screenshots/overview-new-1280.png) |
| Overview: ready (cash, 30-day bills, reserve, buffer, uncommitted, data date, lowest point and date, chart) | Built | [375](morning-screenshots/overview-375.png) · [1280](morning-screenshots/overview-1280.png) |
| Overview: incomplete (no verdict while a duplicate is unreviewed) | Built | [375](morning-screenshots/overview-incomplete-375.png) · [1280](morning-screenshots/overview-incomplete-1280.png) |
| Money setup (dated balance, bills, money coming in confirmed/unconfirmed, reserves, buffer) | Built | [375](morning-screenshots/setup-375.png) · [1280](morning-screenshots/setup-1280.png) · [duplicate 375](morning-screenshots/setup-duplicate-375.png) · [1280](morning-screenshots/setup-duplicate-1280.png) |
| Can I afford this? (amount, date, once/monthly; headroom every day, first short day, "if customers pay 2 weeks late", assumptions) | Built | [fits 375](morning-screenshots/afford-fits-375.png) · [1280](morning-screenshots/afford-fits-1280.png) · [short 375](morning-screenshots/afford-short-375.png) · [1280](morning-screenshots/afford-short-1280.png) |
| Explanation (template, built from engine output, with the figures used) | Built | [375](morning-screenshots/explanation-375.png) · [1280](morning-screenshots/explanation-1280.png) |
| Decisions (date, calculation version, outdated marker) and decision detail | Built | [375](morning-screenshots/decisions-375.png) · [1280](morning-screenshots/decisions-1280.png) · [outdated 375](morning-screenshots/decisions-outdated-375.png) · [1280](morning-screenshots/decisions-outdated-1280.png) · [detail 375](morning-screenshots/decision-detail-375.png) · [1280](morning-screenshots/decision-detail-1280.png) |
| This week's plan (where **Review this week's plan** leads) | Built | [375](morning-screenshots/plan-375.png) · [1280](morning-screenshots/plan-1280.png) |

Where things live:

- **Cash engine:** `lib/business/` is pure TypeScript with no UI and no network. It works in integer pence, GBP only, with calendar-day keys from `utils/calendarDays.ts`. `calcVersion` is `business-cash/1.0.0`. `lib/safeToSpend.ts` is untouched.
- **Atlas explanation:** `lib/business/explain.ts` defines the `Explainer` interface and `templateExplainer` (no LLM call). `figuresNotFromEngine()` is the guard a later LLM version must pass: it flags any £ amount the engine did not produce.
- **Website:** `business-web/` is a Vite + React app with a `BusinessRepository` interface and two adapters, browser storage and Supabase.
- **Data:** `business-web/supabase/migrations/20261028000000_business_workspace.sql` adds businesses, business_members, balance_snapshots, obligations, reserves and decisions. Every row has a business id, currency, source, status and timestamps. Membership RLS controls access. There are three RPCs: `create_business`, `save_business_inputs` (one transaction, security invoker) and `export_business`.

## Step 0: frontend decision

**Decision: a small dedicated web frontend (Vite + React + TypeScript in `business-web/`), not Expo web.** It reuses the TypeScript engine in `lib/business/`.

- **Bundle size:** `expo export --platform web` of the current app gives **one 20.6 MB JS file** in single-output mode. The slice builds to **255 KB JS (77 KB gzipped)**, Supabase client included.
- **Separation:** business screens under the Expo app would run inside the personal app's root layout. That brings its auth guards, onboarding redirects, notifications, PostHog, RevenueCat and splash. Keeping them out was a hard rule ("do not change personal-app behaviour"). A separate Supabase project (plan §19.4) also needs a separate auth client.
- **Phone and desktop layout:** plain CSS: one column on phones, two at 960px and above. No horizontal scroll at 375px or 1280px on any captured screen (checked automatically).
- **Refresh and deep links:** real URLs carry the business id and the question (`/b/<id>/afford?amount=1800&date=…`). Refresh keeps the question. A signed-out deep link goes to sign-in and comes back to the same place (tested). The production preview serves every path.
- **File upload:** not in this slice. A browser `<input type="file">` covers it later with no native picker shim.
- **Cost:** some components from the app are re-styled rather than reused. The engine and date helpers are shared.

## Test and check results (real exit codes, no pipes)

| Check | Command | Result |
|---|---|---|
| Engine + explainer tests | `npx jest __tests__/businessCashEngine.test.ts __tests__/businessExplain.test.ts` | **exit 0**, 34/34 passed. Also exit 0 with `TZ=Europe/London` and `TZ=America/Los_Angeles` (engine tests) |
| Root type-check | `npx tsc --noEmit` (worktree root) | **exit 0**, 0 errors |
| Web type-check | `cd business-web && npx tsc --noEmit` | **exit 0** |
| Web production build | `cd business-web && npm run build` | **exit 0**, 255.18 kB JS / 77.05 kB gzip |
| Isolation test (local Supabase) | `cd business-web && npm run test:isolation` | **exit 0**, 5/5 pass |
| Isolation test catches a leak | Same test with RLS switched off on `obligations` (then switched back on) | **exit 1**: "obligations leaked 2 rows", plus the write test failed. Exit 0 again once RLS was back on. |
| Demo browser check | `scripts/browser-checks/e2e-demo.mjs` at 375 and 1280 | **exit 0** at both: 11 checks, no page errors |
| Accounts browser check (browser mode) | `e2e-accounts.mjs http://localhost:5317` | **exit 0**: 16 checks |
| Accounts browser check (local Supabase) | `e2e-accounts.mjs http://localhost:5319` at 375 and 1280 | **exit 0** at both: 16 checks, including the second account seeing "can't find" for the first business's link |
| Full root jest suite | `npx jest` | **exit 1**: 34,407 passed, 2 failed, 5 suites failed. **Not caused by this branch:** 4 suites (`stashPet*`, `stashBotWidgetScene`) can't find `react-native-webview`, because this worktree borrows the shared checkout's `node_modules`, which predates that package. The same 4 fail on the base commit `4040394b`. `splitNotifyRow` fails only under full-suite load; it passed 3 times out of 3 alone on this branch. |

The engine's seven required cases (brief / plan §14) are all in `__tests__/businessCashEngine.test.ts`:

1. Day-30 balance of +£2,500 hiding a −£500 shortfall on day 12.
2. Duplicate bill: no verdict until reviewed, then "same one" counts it once and "both real" counts both.
3. Internal transfer not counted as income; owner money counted as cash but not as sales.
4. Invoice paid 14 days late: fits on time, £500 short on the contractor date when late.
5. Stale balance: 8 days old gives incomplete; 7 days is fine. No balance, unknown bills, unknown reserves and an unset buffer each give incomplete; "no bills" confirmed is a real zero.
6. Reserve-funded bill deducted once; a bill bigger than the reserve takes only the excess from free cash.
7. Barber: £2,200 uncommitted; the £1,800 chair leaves £400; a further £600 creates a £200 gap.

Also covered: the clock change on 25 October, monthly repeats and short-month clamping, and a fingerprint that is stable across a database round trip.

**Dependencies:** the root `package.json` and lockfile are unchanged. `business-web/package.json` is new, with exact pins: react 19.1.0 and react-dom 19.1.0 (same as the app), @supabase/supabase-js 2.93.2 (same as the app), vite 8.3.5, @vitejs/plugin-react 6.1.2, typescript 5.9.3 and the React types. The only root config changes: `tsconfig.json` and `eslint.config.js` now skip `business-web/**`.

## Not done, and why

- ~~CSV export, editing / mark paid, compare purchase dates, weekly briefing~~: **done in the finishing pass** (above).
- **PDF export:** CSV only. There is no print-friendly page yet.
- **Uploads (plan §6.2):** no bank-screenshot or statement/CSV import. This is the biggest gap between this slice and the plan's first release. It was out of scope for the slice.
- **Business details (plan §6.1):** no reporting period, tax status or accountant contact. Trading name and entity type can't be edited after creation.
- **Owner withdrawals** have no record type of their own. Enter one as a bill, or check it with "Can I afford this?".
- **Founding access (plan §6.10), offline capture, installable app (PWA):** not built. Founding access needs your decisions first.
- **Password reset:** wired to Supabase (`resetPasswordForEmail`, then the `/reset-password` page). It was not tested end to end; on the local stack the email lands in Mailpit at http://127.0.0.1:55624. In browser mode, reset says it isn't available.
- **Accessibility:** semantic forms, labels, `aria-live` verdicts, visible focus, native `<details>` disclosures, a text table behind every chart, and the reduced-motion setting is respected. The finishing pass added focus-on-heading after navigation and a 320px reflow check. **There has still been no manual screen-reader (VoiceOver) or keyboard-only walkthrough.**
- **Browsers:** only headless Chrome was used. Safari, iOS Safari, Firefox and Edge were not checked.
- **Translations:** English only. The personal app's i18n system is not wired into `business-web/`.
- **Out of scope per the brief:** bank linking, imports, invoices, Xero, voice, offline, PWA, push, founding-membership entitlements, pricing and payments.
- **Branch base:** rebased onto origin/main `33de4f19` in the finishing pass, with no conflicts.

## Assumptions to confirm (overnight defaults)

1. **Frontend:** dedicated Vite site (see Step 0).
2. **Supabase:** built for its **own project** (plan §19.4 recommendation). The schema and migrations live in `business-web/supabase/`, not the app's `supabase/`, and were tested on a separate local stack (`stash-business-local`, ports 556xx). The same schema could sit in a separate schema on a shared project, but that has not been built.
3. **Browser-storage mode** runs when no Supabase is configured. Its "accounts" are local and not secure. That is fine for a demo, not for real customer data.
4. **Copy is draft**, plain English from the plan. Includes the line "It is not a tax calculation, and it is not permission to take money out of the business."
5. **Stale means a balance more than 7 days old.**
6. **Possible duplicates block the answer** until reviewed, rather than being counted twice. Duplicate means same direction and amount, matching names, dates within 3 days.
7. **Dated items before the balance:** bills and receipts dated on or before the balance date count as already in the balance. Bills due after the balance date but before today count as paid today. Receipts in that gap are left out until you give them a new date.
8. **"If customers pay late"** delays every confirmed customer receipt by 14 days.
9. **Uncommitted cash means the lowest headroom in the 30 days**, not the day-30 figure.
10. **Transfers between your own accounts are ignored,** because the balance is one combined figure across all business accounts.
11. **Renaming a bill does not mark saved decisions outdated.** Changes to amounts, dates, statuses, reserves, buffer or balance do.
12. **Sole trader and limited company** are recorded, but nothing calculates differently yet.
13. **Email confirmation is off** on the local stack, so new accounts sign straight in.

## Questions for you (founder decisions, not made)

1. **Supabase:** its own project for the pilot (recommended in plan §19.4), or a separate schema on an existing project? If its own project, who creates it, and in which region?
2. **What "release" means for 24 November:** who gets access and how? Where is the workspace hosted, and on which address? The existing `/business` page stays as is.
3. **Founding access, pricing and Stripe:** not touched. How should a paid founder get workspace access? Webhook, manual invite, or code?
4. **Copy:** review the draft wording, especially the verdict lines ("Yes, within your protections" / "Not yet: £200 short") and the disclaimer.
5. **Pilot entity types:** both sole traders and limited companies, or one first (plan §14 suggests restricting it until an accountant has checked synthetic cases)?
6. **Which next slice:** export, weekly briefing, editing and "mark paid", or uploads?
7. **Data retention and AI disclosure** (plan §8) need wording before any real customer records go in.
8. **Briefing wording and order:** the next-step priority is missing records, then an overdue customer payment (often the cause of a shortfall), then the shortfall itself, unpaid bills past their date, an ageing balance (5+ days), outdated decisions, and unconfirmed money. Confirm the order and the draft copy ("I've done this" / "Not this week").

## Branch and commits

Worktree `/Users/ammad/Downloads/Projects/stash-wt-business-slice`, branch **`feat/business-web-slice`**, rebased onto origin/main `33de4f19`. **Not pushed, not merged, nothing deployed.** (Hashes below the finishing-pass commits are from before the rebase; `git log origin/main..` shows the current ones.)

```
(tip)     docs(business): finishing-pass handoff
137afdd2 chore(business-web): screenshots for the finishing pass
7bb930ea feat(business-web): weekly briefing, edit and mark paid, compare dates, accountant export
3fa19e0f feat(business): compare purchase dates, weekly briefing and CSV export in the pure core
c7a40384 docs(business): overnight handoff for the web slice
e7ce1b38 chore(business-web): polish chart label and phone form layout; add browser checks and screenshots
1ff7f096 feat(business-web): sign-in, business creation and RLS isolation test
d77142a7 feat(business-web): money setup, template explanation and saved decisions
00c42a06 feat(business-web): seeded barber demo with Overview and 'Can I afford this?'
a7cb35dd feat(business): pure cash engine with dated 30-day forecast and affordability check
2a23ea4c docs(strategy): add overnight run rules to the business web-slice brief   (cherry-picked from feat/monthly-paid-intro-399)
69c63fd6 docs(strategy): add build brief for the Stash for Business website slice (cherry-picked)
752cfb41 docs(strategy): add Stash for Business CFO plan with company readiness review (cherry-picked)
```

The three docs commits were cherry-picked so the brief and plan travel with the code. The originals are on `feat/monthly-paid-intro-399` in the shared checkout, which was not edited.

## Left running and housekeeping

- **Dev servers:** the overnight servers on :5317 and :5319 started returning HTTP 500 after the rebase. They were left alone, not killed. Use the finishing-pass servers instead: **http://localhost:5327** (browser mode; demo at `/demo`) and **http://localhost:5329** (local Supabase mode). If those have stopped, stop the old ones first (`lsof -iTCP:5317 -sTCP:LISTEN`), then run `npm run dev` as at the top. `npm run dev` uses `--strictPort`, so it fails while the old :5317 process is still running.
- **Local Supabase stack `stash-business-local`** (Docker, ports 55621–55629) is still running. Stop it with `cd business-web && supabase stop --workdir .`. The other session's `stash-qa-1025` stack was not touched.
- `node_modules` in the worktree root is a symlink to the shared checkout's (`../STASH_AI-main/node_modules`). `business-web/node_modules` is its own install.
