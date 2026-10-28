# Wind-down plan: split bills, family, auto-save, shared goals (26 Oct 2026)

**Owner decision, 28 Oct 2026:** retire **family** and **auto-save**; **keep split bills** and
**keep shared goals**. Sections 5 and 6 below are therefore not being carried out.

**Status:** plan. Stage A for family and auto-save is **done**: on 26 Oct 2026 (owner's
go) cron jobs 26 `notify-family-limits` and 15 `payday-autosave` were unscheduled in
production (last runs 12:20 and 06:00 UTC that day; 30 jobs remain). Restore =
`cron.schedule` with the old schedule (`20 * * * *` / `0 6 * * *`) and command
`select public.cron_http_post('<name>', '<name>', 5000)`. Every other production step
below still needs the owner's go at the time it runs.

**Evidence:** read-only queries against production Supabase (`inilmwnucqhxdnznlidt`) on
26 Oct 2026. "Real" means `profiles.is_internal` false and not an anonymous session.
Aggregates only; no personal data is recorded here.

---

## 1. The short version

| Feature | Real people affected | Real records live | Money | Recommendation |
|---|---|---|---|---|
| **Family** | 0 | 0 (all 3 links, 6 chores, 5 invites are internal test rows) | none | Retire now, in one pass |
| **Auto-save** | 0 | 0 (both rules are internal) | none | Retire now, in one pass |
| **Split bills** | 2 bill owners + 2 people on internal bills | 3 open bills, 0 payments, £1.51 outstanding | records only | Retire after a 2-week notice |
| **Shared goals** | 5 real members | 2 active shared goals (both owned by internal accounts), £974 contributed by real members, last activity 11 Oct; goal chat last used 14 Oct | records only | **Owner decision.** It is the only social feature with real use in the last month |

**No real money is held or moved by any of these features.** There is no payment
provider, no custody and no bank link in production. Every amount is a record in the
app's own tables. A shared-goal contribution also writes a spending row into the
person's own transactions. Retiring a feature therefore removes records and views, never
funds, but people can still lose sight of numbers they entered, so those need care.

**Old app versions are the constraint, not the data.** Builds that do not receive the
removal OTA (2.2.3 and older have no updater; on 10 Oct 43% of 30-day actives were on
2.2.6) keep calling these tables and functions on every Home load: `InvitesBanner` reads
`family_links` and split invites, the round-up sweep reads `auto_save_rules` after each
expense, and `useGoals` reads `goal_contributors`. So the order is always:
**hide in the client → switch off server jobs → let old builds age out → drop.**
Tables are dropped last, and only through named migrations, never `supabase db push`.

---

## 2. Order across all four

| Stage | What | Who/where | Reversible? |
|---|---|---|---|
| A | Turn off the scheduled jobs that serve nobody (family limits hourly, auto-save daily) | Prod SQL, owner go | Yes (re-schedule) |
| B | Client release that removes entry points, push handlers and paywall lines | Code + OTA per `docs/deploy/ota-safety.md` (each runtime's chain head) and the 2.3.5 binary | Yes (OTA rollback) |
| C | Split-bill notice period (2 weeks) | In-app line on the split screens + one service email to the 2 owners | n/a |
| D | Make write functions refuse politely; delete internal test rows | Named migration | Yes until E |
| E | Raise the minimum supported build (or wait until <5% of actives are on builds without B), then drop functions, edge functions and tables | Named migration + function deletes, after a dated export | **No** |

Stage A can happen today. B rides the next release. E should not be earlier than four
weeks after B reaches the stores.

---

## 3. Family

**Live:** 0 real links, chores, invites or limits. `family_spending_limits` is empty.

**Server pieces**
- Cron **26 `notify-family-limits`**, hourly at :20, calling an edge function that has
  nothing to do.
- Edge functions `notify-chore`, `notify-family-limits`.
- 18 SQL functions touch `family_links` (create/join/respond/remove link, chores,
  send/request money, monitoring, limits, spending summary).
- Tables `family_links`, `family_chores`, `family_invites`, `family_spending_limits`,
  `family_limit_alerts`. Outside references: `family_chores.goal_id → goals` (child side
  only), and the auth FKs.
- Shared code: `lib/familyLimits.ts` is imported by `supabase/functions/_shared/userSignals.ts`
  and `notify-family-limits`. Remove that import from `userSignals` before deleting the
  module, then redeploy whatever uses `userSignals`, comparing with the live version first.

**Client pieces** (stage B): `app/family/**`, `FamilyHubCard`, `JoinFamilySheet`,
`AddFamilySheet`, `hooks/useFamily`, `lib/family.ts`, `familyStrings`; push handlers
`family_monitor`, `family_link`, `family_chore` in `app/_layout.tsx` (send them to Home);
the family rows in `components/InvitesBanner.tsx`; the `wsd_family_chores` slide;
`familyChores` and `familyMonitoring` in `lib/proFeatures.ts` and `lib/paywallReasons.ts`;
the `family` widget id in `useDashboardLayout`.

**Steps**
1. A: `cron.unschedule(26)`.
2. B: client removal as above.
3. D: delete the internal test rows; replace the 18 functions with versions that raise
   `feature_retired` so an old build gets a clean error instead of writing.
4. E: delete `notify-chore`, `notify-family-limits`; drop the functions, then the five tables.

**What a person sees:** nothing today (family is hidden in navigation). An old build
with a family push or banner would get a "not available" error after D.

---

## 4. Auto-save

**Live:** 2 rules, both internal. 0 real.

**Server pieces**
- Cron **15 `payday-autosave`**, daily 06:00, calling the `payday-autosave` edge function
  (it claims each due rule by updating `last_run_at`, then stashes into the pot).
- Table `auto_save_rules` (FK to `pots`). No SQL function references it.

**Client pieces** (stage B): `app/auto-save.tsx`; `lib/autoSaveRules.ts`; the automatic
round-up sweep (`lib/roundupSweep.ts`, called from `afterExpenseLogged`, `offlineQueue`,
`scanTransactions` and `RoundupToast` in `_layout`); the `open_auto_save` insight action
and its `AUTO_SAVE_RE` classifier; the two "Try Auto-Save" retention offers in
`lib/retentionOffers.ts` (cancel and delete flows); the Profile row. Keep `lib/potLock`,
`lib/roundup` maths and `MathWithdrawChallenge` (pots and goals use them).

**Steps**
1. A: `cron.unschedule(15)`.
2. B: client removal. Make the sweep a no-op first so an old build with no rules does
   nothing; it already does nothing when the table is empty.
3. D: delete the 2 internal rules.
4. E: delete the `payday-autosave` function; drop `auto_save_rules` once old builds that
   run the sweep have aged out (until then an empty table is harmless, a missing one makes
   every expense save log an error).

**What a person sees:** the retention screens stop offering "Try Auto-Save" (it opened a
feature nobody used).

---

## 5. Split bills

**Live (real people)**
- 3 bills, all `open`, from 2 people, created 22 Jul and 24 Aug.
  - One "owed to me" bill of £3.02 with £1.51 outstanding from a contact who is not an app user.
  - Two "I owe them" IOUs, £100 and £10, with no other participant.
- 2 more real people appear as participants on bills created by internal accounts.
- 0 recorded payments, 0 real reminder targets. Last real activity 10 Sep.
- `payment_handles` ("How people pay you"): 2 real people, used by split settle-up and
  `get_bill_payment_methods`.

**Server pieces**
- Cron **49 `notify-split-reminder`**, daily 10:20.
- Edge functions `splitbill-create`, `-assign`, `-finalize`, `-mark-paid`, `-respond`,
  `-reveal-methods`, `-save-handle`, `-self-claim`, `-submit-proof`, `notify-split-bill-invite`,
  `notify-split-reminder`.
- SQL functions: `apply_split_payment`, `reverse_split_payments`, `get_split_payments`,
  `get_split_bill_items`, `get_split_bill_open_slots`, `get_split_bill_preview`,
  `get_bill_payment_methods`, `can_select_pis_payment`, `generate_split_bill_invite_code`,
  `_split_bill_is_creator`, `_split_bill_has_participant`.
- Tables `split_bills` (FK to `bank_accounts` via `payee_bank_account_id`),
  `split_bill_participants`, `split_payments`, `split_line_items`, `split_item_claims`,
  `split_reminder_log`, `payment_handles`.
- Shared code: `lib/splitMath.ts` is imported by the `splitbill-assign`, `-finalize` and
  `-self-claim` functions, so delete it only with them.

**Client pieces** (stage B): 11 routes under `app/split-bill/**` and `app/join-split`;
Profile row, the Home chips and `SplitBillCard`, the create entries in Friends,
`scan-expenses`, `ActivityModal` and `QuickExpenseModal`; `InvitesBanner` split rows;
`lib/friendBalanceRoute`; six split push handlers and `PENDING_SPLIT_INVITE_KEY` in
`_layout` and Home (the dashboard handoff then has no invite kinds left); the split
invite kind in `lib/inviteLinks.ts` and `marketing-site/join.html`; "Receipt scan for
splits", "Split bills" and the `splitBills`/`scanReceipt` gate copy in the paywall lists;
`payment-methods` if nothing else needs it. Keep `lib/receiptScan` (Atlas uses it) and
`lib/splitBillConversion` (budget cards use it) or move their shared parts first.

**Steps**
1. A: `cron.unschedule(49)` once B ships (there are no real reminder targets today, so it
   can also go now).
2. C: two weeks' notice. A line on the split screens ("Split bills is closing on
   <date>. Your bills stay viewable until then.") and one service email to the 2 owners.
   **Owner choice:** offer to turn the two "I owe them" IOUs into Debts records, or just
   let them close.
3. B: client removal after the notice date.
4. D: mark the 3 real bills `closed`; make the write functions and edge functions refuse.
5. E: dated export of the split tables to an encrypted file kept outside the database
   (not a backup schema, which the 10 Oct audit flagged as a privacy risk); then delete
   the 11 edge functions, drop the SQL functions, then the seven tables.

---

## 6. Shared goals (owner decision first)

**Live**
- 6 goals flagged shared. 2 are active with members, and **both are owned by internal
  accounts**: one has 3 real members (£102 recorded, last 11 Oct), the other has 2 real
  members (£2,300 recorded, last 5 Oct).
- Real members' unwithdrawn contributions to shared goals: 6 rows, £974.
- 2 shared goals are owned by real people, with no members and no money.
- Goal chat: 144 messages in total, the last on 14 Oct; 1 of them on a goal a real person owns.
- 0 pending real invites, 0 payout requests.

**What this means:** shared goals are the only social feature real people used in the last
month, and that use is inside groups an internal account started (probably the team's own
circle). The owner should decide whether that counts as product use worth keeping before
anything is retired.

**What cannot be dropped:** `goal_contributions` also holds 16 real rows on personal
goals, and `useGoals`/`goals/[id]` read `goal_contributors`. Retiring shared goals means
switching sharing off, not dropping the goal tables.

**Server pieces:** edge functions `goal-invite`, `notify-goal-invite`,
`notify-goal-chat-message`, `notify-goal-contribution`, `notify-goal-payout`; SQL
functions `send_goal_invite`, `respond_to_goal_invite`, `list_goal_invites`,
`cancel_goal_invite`, `join_shared_goal`, `get_shared_goal_detail`,
`get_goal_preview_by_code`, `add_shared_goal_contribution`,
`record_shared_goal_contribution`, `withdraw_shared_goal_contribution`, `goal_chat_fetch`,
`save_shared_goal_commitment`, `get_shared_goal_plan`; tables `goal_invites`,
`goal_chat_messages` (+ views, dedup), `goal_payout_requests`/`_responses` (empty;
`goal_withdrawals` has an FK to requests), `goal_member_prefs`. Cron 6
`sweep_completed_goals` serves all goals, so keep it.

**Client pieces:** the Chat tab's group chats and badge (`useChatPreviews`,
`useUnreadChatGroupCount`, `useInAppChatNotifier`), `app/goal-chat`, `app/join-goal`, the
personal/shared split and invite/share UI in `goals/[id]` and `goals/index`,
`ShareGoalSheet`, `GoalInviteCard`, `lib/sharedGoalPlan/**`, the `goal_chat_message` push
handler, `PENDING_INVITE_KEY`, the `sharedGoals`/`chatHistory`/`subGoals` paywall lines.
Removing goal chat changes the Chat tab, which would then hold only Atlas.

**If retired, convert, don't delete:**
1. Notice to the 5 real members (in the goal and by email), two weeks.
2. For each shared goal, the owner keeps it as a personal goal (`is_shared = false`).
   Each real member with unwithdrawn contributions gets their own personal goal with the
   same name and their net amount, so their savings record survives. Their transactions
   already carry the contribution rows.
3. Chat becomes read-only for the notice period, then is exported with the split tables
   and dropped.
4. Then the client removal (B), function refusals (D) and drops (E) as for the others.

**If kept:** remove nothing; consider moving it out of Pro so groups can form at all
(today only Pro can create one).

---

## 7. Checks before any production step

- Read `docs/deploy/ota-safety.md` before the client release; every OTA descends from its
  runtime's current chain head (see the release notes in memory) and runs `npm run test:release`.
- Before deleting or redeploying an edge function, compare the repo source with the live
  version (`functions list`, download); proxy and function folders go stale within hours.
- Check migrations by name against `supabase_migrations`; never `supabase db push`.
- After A: confirm the jobs are gone from `cron.job` and that no `cron_http_post` rows
  appear for them the next day.
- After D: watch Sentry and `postgres_logs` for `feature_retired` from old builds; their
  volume decides when E is safe.
