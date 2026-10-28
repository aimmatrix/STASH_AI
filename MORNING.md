# Morning handoff: Stash for Business, first website slice

Overnight run, 28 October 2026. Brief: [docs/strategy/2026-10-28-stash-business-web-slice-build-brief.md](docs/strategy/2026-10-28-stash-business-web-slice-build-brief.md).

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

- **CSV/PDF export button:** the `export_business` RPC exists and its isolation is tested, but there is no download button. Export was not in the brief's screen table.
- **Editing a record:** you can remove and re-add. There is no in-place edit and no "mark as paid". The engine already supports `paid`, `cancelled` and `duplicate` statuses.
- **"Compare purchase dates"** (plan §4): not built. When something doesn't fit, the screen shows the most you could spend on that date instead.
- **Weekly briefing (plan §6.8):** **Review this week's plan** opens a simple 7-day list of what's due, with headroom. It is not the full briefing with a recorded action.
- **Password reset:** wired to Supabase (`resetPasswordForEmail`, then the `/reset-password` page). It was not tested end to end; on the local stack the email lands in Mailpit at http://127.0.0.1:55624. In browser mode, reset says it isn't available.
- **Accessibility:** semantic forms, labels, `aria-live` verdicts, visible focus, native `<details>` disclosures, a text table behind every chart, and the reduced-motion setting is respected. **No manual screen-reader, keyboard-only or 200% text pass was done.**
- **Browsers:** only headless Chrome was used. Safari, iOS Safari, Firefox and Edge were not checked.
- **Translations:** English only. The personal app's i18n system is not wired into `business-web/`.
- **Out of scope per the brief:** bank linking, imports, invoices, Xero, voice, offline, PWA, push, founding-membership entitlements, pricing and payments.
- **Branch base:** branched from origin/main `4040394b`. Since then origin/main has moved to `33de4f19` (PR #182, removing unused features). Nothing here touches those files; a rebase should be clean but was not done.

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

## Branch and commits

Worktree `/Users/ammad/Downloads/Projects/stash-wt-business-slice`, branch **`feat/business-web-slice`**, from origin/main `4040394b`. **Not pushed.**

```
(tip)     docs(business): overnight handoff for the web slice  (this file; latest commit on the branch)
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

- **Dev server on :5317** (browser mode) and **on :5319** (local Supabase mode). They may stop when this overnight session ends; restart with the command at the top.
- **Local Supabase stack `stash-business-local`** (Docker, ports 55621–55629) is still running. Stop it with `cd business-web && supabase stop --workdir .`. The other session's `stash-qa-1025` stack was not touched.
- `node_modules` in the worktree root is a symlink to the shared checkout's (`../STASH_AI-main/node_modules`). `business-web/node_modules` is its own install.
