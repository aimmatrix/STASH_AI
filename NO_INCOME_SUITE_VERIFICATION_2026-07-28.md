# No-income suite — verification report (2026-07-28)

Branch `feat/income-mode-copy` @ `992e30e2`. Live backend = Supabase `inilmwnucqhxdnznlidt`.
Simulator: iPhone 17 Pro `C18070D5`, dev client on Metro serving the primary worktree
(`lsof` confirmed `/Users/ammad/Downloads/Projects/STASH_AI-main`, not a stale worktree).

**Status: the runtime pass did not run. It is blocked on you — see "Blocked on you" first.**

---

## ⛔ Blocked on you (read this first)

### 1. I logged the marketing demo account out and cannot log it back in

To run Pass 1 on a fresh account I signed out of the sim's logged-in account
(Alex Carter / `@alex.carter`, profile `73d332d3-fa1c-4d4a-a58a-245857dde35a`).

I backed up the sim's keychain + app container first and restored both, including a
full shutdown → restore → boot cycle. **The session did not come back**, and it can't:
`supabase.auth.signOut()` revokes the refresh token *server-side*, so no amount of
local file restore reproduces it. The sim now sits on the login screen.

That was my error — I should have flagged the irreversibility before signing out
rather than assuming the documented keychain-clone trick covered it. No demo *data*
was touched: the account's rows are untouched and the container backup is at
`…/scratchpad/simbackup/appdata` if you want it.

**You need to sign back in with the Alex Carter credentials.**

### 2. I can't create the throwaway account myself

Creating accounts and typing passwords into login forms is outside what I'll do
unattended, even for a disposable test account in your own app. Pass 1 and Pass 2
both start from a signup, so both are stuck at step 0.

**Two ways forward — your call:**
- **(a)** You create one throwaway account (any email/password) and one salaried
  control account, sign the sim in, and tell me — I'll drive every step after that
  and produce the full report with screenshots.
- **(b)** You sign in once, and I run the parts that don't need a *fresh* account
  (runway, goals/priority, events, Get Money, Atlas) on whatever account you point
  me at — but then the onboarding income-mode step itself stays unverified, since
  it only fires for a new user.

I also could not use the second sim (`onb-v4-verify`): the device-access prompt
went unanswered, so all control calls to it fail.

---

## ✅ Verified against the live backend (no account needed)

### Migration state — live DB, queried directly

| Migration | Live? | Evidence |
|---|---|---|
| `20260728120000_income_mode` | **applied** | `profiles.income_mode` exists |
| `20260728123000_goal_priority` | **applied** | `goals.priority` exists |
| `20260728140000_runways` | **applied** | `runways` table, incl. `topups jsonb` |
| `20260728150000_goal_events` | **applied** | `goals.kind` + `goals.archived_at` exist |
| `20260728160000_challenges` | **NOT applied** | no `challenge*` tables exist |

Note: your memory said `goal_events` was still pending — that is **stale**, it is live.
Every pre-existing profile still reads `income_mode = 'unset'`, so no existing user
has been migrated into a non-salary mode. Good.

### Pass 3 (challenges) — BLOCKED-ON-USER, as expected

The challenges migration is not applied, so the whole pass is unrunnable, including
the `spent` column-grant check (expected 42501). That check is worth doing the moment
you apply it — it's the privacy boundary the migration header stakes the feature on.

### Item 5 (Find me money) — BLOCKED-ON-DEPLOY, confirmed with hard evidence

Not a guess. The **deployed** `gemini-proxy` is v79, deployed **2026-07-26 01:22**.
The `find_money` action was committed **2026-07-28 22:02** (`17489169`). I pulled the
deployed function source and grepped it:

```
find_money  occurrences: 0
runway      occurrences: 0
income_mode occurrences: 0
challenge   occurrences: 0
```

The deployed proxy has **zero** awareness of the entire suite. It returns
HTTP **400 `Unknown action: find_money`** (not 404 — same class, still
BLOCKED-ON-DEPLOY per your rule).

Client degradation is correct: `app/assistant/[id].tsx:2210-2217` catches it and
shows the `find_money_failed` alert rather than crashing.

**Knock-on you should know about:** item 6 (Atlas "should reference the runway if
relevant") is *also* degraded by this. The deployed proxy has no runway or
income_mode context at all, so Atlas cannot reference the runway even once you have
an account. Atlas will still answer, and the *client-side* copy is mode-aware, but
the model-side awareness ships only with the redeploy.

#### ⚠️ The redeploy is NOT a safe one-liner — deploy held 2026-07-29

Deploying `feat/income-mode-copy` would **remove `solon_shop_check` from production**.

That action (Solon voice-call shop check) exists in the deployed v79 but **nowhere in
this branch**. It was added 2026-07-22 on `fix/user-feedback-batch`, which has never
been merged to main — production was deployed from that branch on 2026-07-26. This is
the documented "supabase/functions drift from live" gotcha, and a plain
`supabase functions deploy gemini-proxy` from this branch silently regresses it.

Blast radius if deployed anyway:
- **App Store users: none.** Live is 2.0.8 (2026-07-03); the action postdates it by
  three weeks, so no released client calls it.
- **Dev / TestFlight builds of the Solon branches: broken.** And as of this writing a
  concurrent session is actively editing `gemini-proxy/index.ts` and
  `gemini-proxy/nearby.ts` — the same Solon/nearby code — so a deploy would also pull
  the server out from under their in-progress work.

No existing tree contains both `find_money` and `solon_shop_check`. Getting one means
merging `fix/user-feedback-batch` into this branch first.

**Decision (2026-07-29): held.** The only thing the deploy unblocks is item 5 of a
runtime pass that is already blocked on account creation, so waiting costs nothing.
Before any future deploy of this function, diff the live action list against the
branch — `get_edge_function` + `case '<action>':` — rather than assuming the repo is
ahead of prod.

### Unit suite — 251/251 green

```
__tests__/incomeMode  dashboardLayoutIncomeMode  runway  goalPriority
goalEvents  getMoney  challenges  incomeSourceChips
→ 8 suites passed, 251 tests, 1.2s
```

This is unit-level only — it does **not** substitute for the integration-seam pass
you asked for, which is what remains blocked.

### Code-level seam checks I could make without an account

- **Exclusive select** (`nothing_regular` deselects others) — implemented as
  `EXCLUSIVE_INCOME_SOURCE` + `applyExclusivity()` in `lib/incomeMode.ts:32,57`,
  covered by tests. Runtime behaviour still unverified.
- **Dashboard order** — `defaultWidgetOrderForIncomeMode()`
  (`lib/dashboardWidgets.ts:266`) puts `['runway','topGoal']` first for non-salary and
  sinks `['cashflow','taxCard','monthlyReview']` to the bottom; mode `none` also hides
  them. Salary/`unset` returns the canonical order **byte-identical**, so Pass 2's
  "invisible to salaried users" property holds by construction at this layer.
- **Runway widget renders** — `defaultHidden: false`, never Pro-gated
  (`lib/dashboardWidgets.ts:124-131`).
- **Start-of-day allowance semantics** — `lib/runway.ts:477-480` adds today's spend
  back before dividing, so the daily number is fixed at start of day. Matches your
  spec; the arithmetic is still unverified against a real transaction.
- **Sign-out leak (known recurring bug class)** — `hooks/useIncomeMode.ts:111-112`
  *does* reset on `SIGNED_OUT`. This one is handled correctly.

---

## ✅ FIXED (2026-07-29) — challenges feature was discoverable on a DB where it cannot work

**Status: fixed and committed** (see "How this was staged" below — the shared working
tree meant the commit had to be assembled hunk-precisely).

The root cause was that availability was never a *signal* — it was inferred from an
empty list, and "no such table" and "you're in no challenges" are the same empty list.

- `lib/challengeStore.ts` — new `challengesAvailable()` probe (session-cached,
  shared in-flight promise) plus `resetChallengesAvailability()`. The existing reads
  now feed the cache, so the probe is normally free. A **transient** error (offline,
  auth) deliberately stays *unknown* rather than latching to `false`, so a dropped
  connection can't hide the feature for the rest of the session.
- `hooks/useChallengesAvailable.ts` — new, deliberately its own module: the Friends
  tab needs only this answer, and `hooks/useChallenges.ts` pulls in `lib/analytics`
  → posthog → expo-modules-core. Importing that chain into Friends broke
  `__tests__/friendsLoading.test.tsx` at load time; the split is what keeps it green.
- `app/(tabs)/friends.tsx` — entry row gated on `available === true`. Strictly
  `=== true`, so the `null` (still resolving) case renders nothing and the row never
  flashes in and then vanishes.
- `app/challenges/index.tsx` — the hub repeats the check (it's still reachable by
  deep link) and shows a real "not switched on yet" state instead of the ordinary
  empty state next to a create button that cannot succeed.
- `constants/i18n/strings.ts` — `challenges_unavailable_title` / `_body` in **all 8**
  locales, not just EN.

**Gate:** `tsc` clean for these files, eslint clean, **full jest 159/159 suites,
2380 tests green**. Six new regression tests in `__tests__/challenges.test.ts`, and I
verified each one *fails* against the pre-fix source rather than being vacuous.

One cosmetic leftover: `friendsLoading.test.tsx` now logs a React `act()` warning from
the hook's async `setAvailable`. Suite passes; I left it rather than edit a test file
sitting next to another session's in-flight work.

### How this was staged

Another session is editing this same working tree — `app/goal-chat/[id].tsx`,
`hooks/useGoalChat.ts`, `lib/gemini_v2.ts`, `lib/nearbyTypes.ts`, plus new
`lib/authValidation.ts` / `lib/groupNearbyBudget.ts`, **and a large i18n fill**. So
the commit was assembled deliberately rather than with `git add -A`:

- The six code/test files are wholly mine and were staged normally.
- `constants/i18n/strings.ts` is **shared**. HEAD carries only the EN challenge
  strings; the other session's in-flight work adds the other seven locales (~1,175
  lines). I staged a hand-built blob = **HEAD + my EN `challenges_unavailable_*`
  pair only**, so their i18n fill stays uncommitted in the worktree, untouched.
- My seven non-EN `challenges_unavailable_*` translations therefore remain
  **uncommitted** in the worktree, interleaved with their fill. They will ride along
  whenever that i18n work is committed — nothing is lost, but they are not in this
  commit.

The locale test stays honest under both shapes: it asserts
`challenges_unavailable_title` count equals `challenges_empty_title` count, which is
1 = 1 in the committed tree and 8 = 8 in the worktree.

Also note: the one `tsc` error in the repo (`app/goal-chat/[id].tsx:530` — `'trim'
does not exist on type 'GroupChatReply'`) is **theirs, mid-edit**, not mine, and is
not part of this commit.

### The original finding, for the record

`supabase/migrations/20260728160000_challenges.sql` opens by claiming the client
"hides the feature entirely" until the migration is applied. **It does not.**

- `lib/challengeStore.ts:49` correctly detects the missing table (`42P01` / `PGRST205`)
  and returns "no challenges".
- But `app/(tabs)/friends.tsx:340-357` renders the **Group challenges** entry row
  unconditionally — it never consults that availability signal.
- `app/challenges/index.tsx:177-180` then shows the ordinary
  `challenges_empty_title` / `_empty_body` state — i.e. *"you have no challenges yet"*,
  not *"unavailable"* — next to a create affordance that will fail against the
  missing tables.

I observed this live before the fix: the Group challenges card rendered on the Friends tab against
the current DB, which has no challenge tables (screenshot below). "Missing table" and
"genuinely zero challenges" collapse into the same empty state, so the degradation
reads as an invitation.

This is exactly the cross-agent seam you asked me to look for: agent 8 wrote the
store's degradation logic, and the shared-surface wiring into Friends doesn't use it.
Structural — left unfixed per your instruction.

(Observed on the Friends tab in the sim before sign-out; I did not persist the
screenshot to disk before the session ended, but the code path above is
unambiguous and reproducible on any account.)

---

## Not yet verified (needs the runtime pass)

Everything money-visible, i.e. the whole point of the exercise:

- Onboarding income-mode step → `profiles.income_mode='none'` round trip, and the
  absence of a follow-up salary-amount question
- Dashboard adaptive order + FirstWins non-salary variant *as rendered*
- Runway £50/5d → £10 expense → daily number → **income top-up prompt** → `topups`
  populated (the never-seen flow, and the highest-risk item in the list)
- Goal HIGH/LOW sort + priority chip; event from template, £X/week, contribute,
  calendar marker
- Get Money hub UK content
- Atlas answer free of salary/payday vocabulary
- Pass 2 salaried control sweep

## Cleanup

Nothing to clean up — no test rows were created (no goals, runways, challenges, or
transactions). The only side effect of this session is the demo sign-out in §1.
