# Build brief: Stash for Business, first website slice

28 October 2026. Source plan: [Stash for Business CFO plan](2026-10-28-stash-business-cfo-plan.md). This brief covers **one slice only** (plan §23 items 3–4). The rest of the plan is context, not scope.

## Read first

1. `AGENTS.md` and `~/.claude/stash-ai-workflow.md`.
2. `docs/design/PRINCIPLES.md` and `docs/design/interaction-principles.md`: one primary action per state, a child could use it.
3. Plan §5 (reusable code), §6 (first release), §7 (financial engine rules), §8 (AI and technical design), §9 (UX states), §14 (launch checks) and §19 point 4 (isolation).

## What to build

A responsive website, usable on a phone and a desktop browser, where a business owner can:

**Sign in → create a business workspace → confirm a dated balance → add dated bills, an expected receipt and a protected reserve → set an operating buffer → see a 30-day cash forecast → ask “Can the business afford this?” → read an explanation from the same figures → save the decision.**

The screens:

| Screen | Must show | Primary action |
|---|---|---|
| Sign in / sign up | Email sign-in, clear errors, recovery | Sign in |
| New business | Trading name, entity type (sole trader or limited company), GBP only | Create business |
| Money setup | Dated opening balance; dated bills; expected receipts marked confirmed or unconfirmed; reserve; buffer | Save |
| Overview | Cash, 30-day commitments, reserve, buffer, uncommitted cash, data date, lowest point and its date | Review this week's plan |
| Can I afford this? | Amount, date, one-off or monthly; result with headroom on every day, first shortfall date, assumptions | Save decision |
| Explanation | Plain-language answer built from the calculation output, with the figures it used | (none; back to overview) |
| Decisions | Saved decisions with date and calculation version; marked outdated if inputs changed | (none) |

## The cash engine (most important part)

- A **pure TypeScript module with no UI or network**, unit-tested with jest. Put it under `lib/business/` so it stays apart from personal-app logic. Do not relabel `lib/safeToSpend.ts`.
- Integer pence, explicit `GBP`, calendar-day dates (see `utils/calendarDays.ts`; the clocks changed on 25 October).
- `closing = opening + receipts − payments` per day; `headroom = closing − remaining reserve − buffer`. Evaluate every day, not only the last.
- Unconfirmed receipts are shown separately and excluded from the base verdict.
- **Unknown, stale and confirmed zero are three different states.** Missing bills never become “no bills due”. If inputs are missing or stale, return an incomplete result with what is missing, not a verdict.
- A bill paid from the reserve reduces the reserve once, not twice.
- Version the engine (`calcVersion`) and store it with every saved decision.

Tests must cover, at minimum (plan §14):

1. A positive balance at day 30 hiding a shortfall on day 12.
2. The same bill entered twice (duplicate) and how the owner resolves it.
3. An internal transfer that must not count as income.
4. An invoice paid two weeks late (base vs delayed).
5. Stale balance (older than 7 days) giving an incomplete state.
6. A reserve consumed by a payment, not double-deducted.
7. The plan's barber example (§4): £8,000 cash, £2,000 reserve, £2,800 bills, £1,000 buffer gives £2,200 uncommitted; an £1,800 chair leaves £400; a further £600 creates a £200 gap.

## Explanation (Atlas)

Behind an interface. The first version **builds the text from the calculation output with templates**, with no LLM call needed. An LLM version can sit behind the same interface later. It may only rephrase figures the engine produced, never invent them.

## Data and isolation

- Proposed tables: businesses, business_members, balance_snapshots, obligations (bills and receipts), reserves, decisions. Every row has the business id, currency, source, status and timestamps.
- RLS so a user only sees businesses they are a member of. Write a test that a second user cannot read, write or export another business's rows.
- **Work against a local Supabase (`supabase start`) or a new non-production project only.** Whether the pilot gets its own Supabase project is a founder decision (plan §19.4); build so either works.

## Step 0: frontend spike (half a day at most)

Decide between Expo web (reusing existing components) and a small dedicated web frontend. Judge it on phone and desktop layout, file upload, refresh and deep links, and bundle size. Write the decision and the reason in the handoff, then build on it.

## Out of scope for this slice

Bank linking, screenshot and CSV import, invoice PDFs, Xero, voice and Solon, offline sync, installable web app (PWA), push, the founding-membership webhook or entitlements, the members' bonus websites, pricing and any payment flow.

## Hard rules

- Work in your own git worktree off `origin/main`. Do not edit the shared `STASH_AI-main` checkout.
- **Never touch the production Supabase project `inilmwnucqhxdnznlidt`.** Never run `supabase db push`. Never deploy edge functions.
- No deployments, no OTA, no store builds, no live Stripe changes, no emails or outreach.
- Do not change personal-app behaviour, screens or entitlements.
- After any subagent work, run `git diff package.json`: no unrequested dependency bumps.
- Do not make founder decisions: release definition, prices, Stripe or page copy, the Supabase project choice. List them as questions instead.

## Overnight run: nobody is awake to answer

This runs unattended. The founder needs something to see in the morning.

**Never stop to ask.** Where the brief leaves a choice to the founder, take the default below, keep going, and record it under "Assumptions to confirm" in `MORNING.md`.

| Open question | Overnight default |
|---|---|
| Frontend choice | Whatever the spike picks; decide within half a day |
| Supabase project | Local Supabase if `supabase start` works. If Docker or the local stack is unavailable, use an in-browser storage adapter behind the same repository interface, so the UI still runs and can switch to Supabase later |
| Copy and wording | Plain English from the plan; mark it draft |
| Release, prices, Stripe | Not touched; listed as questions |

**Build in this order, committing after each step** so a crash or a stall still leaves something to show:

1. Cash engine and its seven tests: commit.
2. A seeded demo business with the plan's barber figures, plus the Overview and "Can I afford this?" screens running on it: commit. **This is the minimum morning demo.**
3. The money-setup forms, the explanation and saved decisions: commit.
4. Sign-in, business creation and the isolation test: commit.
5. Polish only after all four are done.

**When stuck,** spend at most 45 minutes on one problem. Then write it down, take the simplest working route, and move on.

**Shared machine.** Other Claude sessions and Metro may be running. Use a free port (not 8081). Do not kill other processes, do not press `r` in Metro, and do not touch other worktrees or simulators.

### What must exist in the morning

`MORNING.md` at the worktree root, containing:

- One command to run the demo, and the URL.
- Screenshots of every built screen at 375px and 1280px wide, saved in `morning-screenshots/` and linked from the file.
- What is done, what is not, and why.
- The real test and type-check results with their exit codes.
- Assumptions to confirm, and open founder questions.
- Branch name and commit list.

## Done means

- The slice runs locally; checked at 375px and desktop widths.
- `npx tsc --noEmit` and the new jest tests pass. Report the real exit codes, not a piped one.
- The isolation test passes.
- A handoff note in the worktree covering what was built, the spike decision, what was not built, and the open founder questions.
- Committed on its own branch. Not pushed or merged without the founder's go-ahead.
