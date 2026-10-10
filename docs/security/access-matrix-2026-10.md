# Access matrix, October 2026 (workstream S2)

Prepared 10 October 2026 from the read-only production pull of the same day (project `inilmwnucqhxdnznlidt`, files in
`stash-data-2026-10/s2-security/`, plus the follow-up pull in `s2-security/followup/`: 31 more function bodies, the default ACLs, the server
version and the Auth settings). **Nothing here has been applied.** The six migration files are for the owner to approve and the
main session to apply by name. Where the repo and production disagree, the live definition won: every changed function below is the
live body plus one guard.

## 1. The three kinds of caller

| Caller | How it arises | What it can reach |
|---|---|---|
| **anon role** | a request with only the public API key, no session | what `has_function_privilege('anon', …)` allows: 17 functions before this work, 0 after |
| **anonymous user** | `signInAnonymously()`; the JWT has `is_anonymous = true`, role `authenticated` | everything granted to `authenticated`. Used on purpose by the onboarding statement scan (`lib/plan/statementScan.ts`) and the stashai.co.uk money check |
| **signed-in account** | Apple, Google or email sign-in | the same grants, with ownership and entitlement checks inside each function |

An anonymous user passes every `authenticated` grant and every RLS policy that tests `auth.uid()`. Before this work only 8 of the 280 public functions
(228 of them SECURITY DEFINER) and 0 of 231 policies looked at `is_anonymous`. **Anonymous sign-in stays on.** The route guard
(`lib/authRoute.ts`) already keeps anonymous sessions on the onboarding and login screens, so nothing a person can reach in the app
depended on an anonymous user earning points, creating challenges or sending invites.

Guard used everywhere: `coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false)`, the expression `claim_web_audit` already uses.
Server callers (service role, cron) carry no such claim. Where the caller is a service role acting for a user (`consume_free_try`),
the guard reads `auth.users.is_anonymous` for the given user id instead.

## 2. Matrix

Legend: **allow** / **allow, quota** (intentional, bounded) / **deny**. "Live today" is production on 10 October.

### Intentional anonymous paths (kept, with their bounds)

| Capability | Entry point | anon role | Anonymous user | Signed-in | Pro only | Intended | Live today | Fix |
|---|---|---|---|---|---|---|---|---|
| Onboarding statement scan | edge `analyze-bank-statement`; `profiles.onboarding_scan_count` | no | yes | yes | after the free scan | **allow, quota** | 1 free scan per user id for life; per-user burst 6/min, 60/h, 100 per 30 days; **anonymous only: 20 per hour per hashed client IP**; refund of an empty scan bounded to 5 per 30 days | none |
| Free screenshot scan | edge `gemini-proxy` `scan_transactions`; SQL `consume_free_scan(uuid)` (service role only) | no | yes | yes | after the free scan | **allow, quota** | 1 lifetime scan per user id (`free_scan_cap()` = 1) plus a per-IP cap and the monthly refund bound (per the proxy's own comments) | none |
| Read own free allowance | `get_free_scan_allowance()`, `get_free_tries()` | no | yes | yes | no | **allow** (own row, read-only) | as intended | none |
| Website money check | `create_web_audit` (service role), `claim_web_audit(code)`, `get_my_web_audit()` | no | yes: reads its own audit; cannot claim | yes: claims | no | **allow, quota** | claim 20 per hour per user, 1000 misses per hour globally; hourly cron deletes `source = 'web_money_check'` anonymous sessions older than 30 days (`20261005101042`, production only) | none |

**Which anonymous users the purge covers.** Only anonymous users whose metadata says `source = 'web_money_check'` and that are older than
30 days. Anonymous users created by the app's onboarding scan are not purged. On 10 October there were 26 anonymous users: 25 created in
the last 30 days (so none was old enough to purge yet), 7 in the last 7 days, newest dated 6 October. None holds transactions, points,
badges, goals, friends, challenges or promo redemptions; all 26 have a profile row. This PR does not delete any of them.

**The honest weak point of the quotas.** The free-scan cap is per user id, and a new anonymous id costs one sign-in call. Read from the
dashboard on 10 October: anonymous sign-ins are **on** with a limit of **30 per hour per IP address** (about 720 identities a day from one
address, no project-wide cap). The per-IP bucket in the edge functions bounds scan spend, but quotas keyed on "a profile exists" reset about
30 times an hour per IP. The guards in this PR are what protect the value paths. **Owner decision: lower that dashboard limit** (a campus
NAT needs a handful an hour, not 30). It is not a migration.

### Value-granting capabilities

| Capability | Entry point | anon role | Anonymous user | Signed-in | Pro only | Intended | Live today | Fix |
|---|---|---|---|---|---|---|---|---|
| Daily check-in points | `points_daily_checkin()` | no | **yes** | yes | no | deny anonymous | earns 5 points (+50 on a 7-day streak); only an `auth.uid()` null check | part 1 |
| First statement import bonus | `points_first_statement_import()` | no | **yes** | yes | no | deny anonymous | earns 50 points | part 1 |
| Redeem points (Pro week, voucher) | `points_redeem(text)` | no | no | yes, verified email | no | deny anonymous | already refuses: `auth_identity_verified()` | none |
| Referral link | `redeem_referral(code)` | no | no | yes, verified email, account under 30 days | no | deny anonymous | already refuses via `auth_identity_verified()` | none |
| Referrer reward | `claim_referrer_reward()` → `try_award_referrer_reward` | no | no | yes, verified | no | deny anonymous | already refuses; `referral_reward_on_expense`, `sweep_pending_referrer_rewards`, `record_store_subscription_evidence` inherit it | none |
| Retention extension | `grant_retention_extension`, `my_retention_offer`, `retention_offer_eligibility` | no | no | yes, verified, paying subscriber | effectively | deny anonymous | already refuses via `auth_identity_verified()` | none |
| Creator promo | `redeem_creator_promo_unchecked`, `redeem_creator_promo_screened`, `release_pending_creator_promo` | no | no | yes | no | deny anonymous | already refuse (`is_anonymous` checks). `my_creator_promo()` returns only the caller's own row; `redeem_creator_promo` is an inert stub | none |
| Free Pro-action tries (nearby, audit) | `consume_free_try(uuid, text)`, service role only | no | **yes at SQL level** (edge code already sends anonymous users to the upsell for nearby; the audit try is spent through `begin_free_audit`, whose body is not in the pull) | yes | after the try | deny anonymous | needed only a profile row; all 26 anonymous users have one | part 1. `begin_free_audit` calls `consume_free_try`, so it inherits the refusal; it fails closed per the proxy comments, but its reply to a refused try is unverified (body requested) |
| Badges | RLS policy "Users can earn their own badges" on `user_badges`, client upsert | no (policy was `TO public`, no grant) | **yes, any badge** | yes, any badge | no | deny anonymous | any signed-in user can insert any badge for themselves (616 rows exist). Badges are cosmetic: no trigger grants points, Pro or rewards from them | part 1 narrows to authenticated and non-anonymous. Real users can still self-award; moving awarding into an RPC is a later change |
| Pro entitlement columns | profile column guards, `protect_*_pro_window` triggers | n/a | blocked by existing triggers | blocked | n/a | unchanged | existing | none |
| Waitlist | table `waitlist` | **insert allowed** (policy `Allow public insert`, `WITH CHECK true`) | own row | own row | no | signed-in only | a request with no JWT could insert any `(user_id, feature)` and squat a real user's slot (FK to `profiles` + unique key). 0 rows today | part 4 drops the policy and anon's table privileges |

### Social writes

| Capability | Entry point | anon role | Anonymous user | Signed-in | Pro only | Intended | Live today | Fix |
|---|---|---|---|---|---|---|---|---|
| Create a challenge | `create_challenge(...)` | no | **yes** | yes (1 active free, more with Pro) | no | deny anonymous | null check only | part 1 |
| Join a challenge | `join_challenge_by_code(code, runway)` | no | **yes** | yes | no | deny anonymous | null check only | part 1 |
| Challenge self-report, messages | `challenge_self_report`, RLS on `challenge_messages` | no | members only | members | no | members only | needs membership, which anonymous users can no longer obtain | covered by the two rows above |
| Family invite and join | `create_family_invite(role)`, `join_family(code)` | no | **yes** | yes | no | deny anonymous | null check only | part 1 |
| Other family functions | `request_family_link`, `respond_family_link`, `request_family_money`, `send_family_money`, `request_family_monitoring`, `respond_family_monitoring`, `set_family_chore_task`, `set_family_spending_limit`, `stop_family_monitoring`, `submit_family_chore_proof` | no | needs a friendship and a `family_links` row; sending and monitoring also need Pro | yes | send, monitor, limits: parent must be Pro | deny anonymous | each binds the caller to the link correctly (follow-up pull) but none refuses an anonymous session | part 6: explicit guard in each, same error shape as a missing session. Part 2's trigger on `family_links` stays as a backstop |
| Friend request, response | `send_friend_request(username)`, `respond_to_friend_request(id, accept)` | no | **yes** | yes | no | deny anonymous | null check only; no client INSERT policy on `friend_requests` | part 1 |
| Goal invite, response | `send_goal_invite`, `respond_to_goal_invite` | no | **yes** | yes (free tier: 1 shared goal) | no | deny anonymous | null check only | part 1 |
| Join a shared goal by code | `join_shared_goal(code)` | no | **yes** | yes (free tier: 1) | no | deny anonymous | **no `auth.uid()` check at all** | part 1 (null and anonymous both refused) |
| Reverse a split payment | `reverse_split_payments(participant)` | no | only the bill creator, and an anonymous identity can no longer own a bill (part 2) | creator only | no | creator only | caller must equal `split_bills.creator_id`; a NULL uid is allowed on purpose for service callers, safe only because anon has no EXECUTE | none. Do not grant anon EXECUTE on it |
| Create or finalise a split bill | edges `splitbill-*` (service role) | no | **yes** (nothing checks) | yes | no | deny anonymous | the edge functions write with the service role, so a JWT claim is invisible to the database | part 2: `BEFORE INSERT` triggers on `split_bills.creator_id` and `split_bill_participants.user_id` look the user up in `auth.users` |

### Directory, own-money and free-try functions (follow-up pull)

| Capability | Entry point | anon role | Anonymous user | Signed-in | Intended | Live today | Fix |
|---|---|---|---|---|---|---|---|
| Search or look up users | `search_users_by_prefix(prefix)`, `find_user_by_username(name)`, `get_member_profiles(ids)` | no | **yes**: id, username, full_name, is_pro, is_verified (search: up to 20 per call, so the directory can be walked by prefix) | yes (add-a-friend feature) | deny anonymous | no anonymous check; `get_member_profiles` never reads `auth.uid()` | part 6 refuses anonymous sessions. **Residual:** any signed-in account can still page the directory; `get_member_profiles` has no relationship check |
| Goal membership probe | `is_member_of_goal(goal, user)` | no | yes, for any user id | yes, for any user id | caller only | boolean for any pair; every in-repo caller passes the caller | part 6 |
| Wallet and pot money | `adjust_wallet_balance`, `log_manual_transaction`, `transfer_to_pot`, `withdraw_from_pot`, `pay_debt_from_source`, `set_manual_wallet_balance_with_adjustment`, `add_income_to_account`, `apply_transaction_to_account`, `ensure_manual_bank_connection*`, `log_siri_expense`, shared-goal add/withdraw | no | yes, on its own uid and its own rows | yes | own data only | **all 13 bind to `auth.uid()` correctly** (or to account ownership). None looks at anonymity: own money, no value created | none. `transfer_to_pot` also accepted a negative amount (pot money back into the wallet without `withdraw_from_pot`'s pot lock) and a NULL amount (blanked both balances): part 6 refuses both. `adjust_wallet_balance` takes any delta on the caller's own wallet: that is the balance-edit feature |
| Free-try ledger | `consume_free_try`, `refund_free_try`, `begin_free_audit` (service role only) | no | not reachable by clients | not reachable | server only | trust `p_user_id`; protected solely by the service-role-only grant | part 1 makes `consume_free_try` refuse anonymous ids. `begin_free_audit` then answers `used`, which the edge function already maps to 402 (no pending row is left behind). Do not grant these to `authenticated` |

### Previews, lookups and RLS helpers

| Capability | Entry point | anon role | Anonymous user | Signed-in | Intended | Live today | Fix |
|---|---|---|---|---|---|---|---|
| Split bill preview | `get_split_bill_preview(code)` | **yes, no limit** | yes | yes | signed-in, rate-limited, creator fields only for the creator | returned `creator_id`, `payee_contact_name`, `payee_bank_account_id` for any bill status (0 bills hold payee data today, so latent) | part 3 |
| Split open slots and items | `get_split_bill_open_slots`, `get_split_bill_items` | **yes, no limit** | yes | yes | signed-in, rate-limited | participant ids and typed names; line items of open bills | part 3 |
| Goal preview | `get_goal_preview_by_code(code)` | **yes, no limit** | yes | yes | signed-in, rate-limited, no internal id | returned `goal_id` and up to 4 members' first names | part 3 (`goal_id` removed; names stay, screens render them) |
| Referral code lookup | `get_user_id_by_referral_code(code)` | **yes, no limit** | yes | yes | signed-in, rate-limited | maps any code to a user uuid | part 3. **Residual:** a signed-in real user can still resolve 20 codes a minute to uuids. `app/add-friend` uses it only to compare with the viewer; a boolean replacement is a client change for later |
| Challenge and family previews | `get_challenge_preview`, `get_family_invite_preview` | no | **yes** (the family one has no auth check at all and returns the inviter's full name) | yes | signed-in real accounts, rate-limited | as stated | part 3 |
| Invite pages for people who are not signed in | edge `invite-preview` (service role, IP rate limit 30/min, fail-closed) | n/a | n/a | n/a | the public path | returns display names, goal title and percent, bill title and amount; **no ids** | none. This is the rate-limited function the previews are now consistent with |
| RLS helper predicates | `_split_bill_has_participant`, `_split_bill_is_creator`, `can_select_pis_payment`, `is_goal_member`, `is_family_chore_participant`, `is_summer_squad_member`, `has_summer_squad_row`, `is_challenge_member` | **yes** | yes | yes | signed-in only | kept for anon by the 6 September lockdown because eight policies on `split_item_claims` and `split_line_items` were `TO public` | part 4 retargets those eight policies to `authenticated`, then revokes anon. `is_challenge_member(challenge, user)` also answered for any user id, so part 1 makes it answer only for the caller |
| Other anon-executable functions | `lifecycle_messages_classify` (trigger), `student_email_key`, `student_min_graduation_year`, `waitlist_feature_count` | **yes** | yes | yes | not anon | the two student functions had a mutable `search_path` | part 4 |

### Bank connections

| Capability | Entry point | anon role | Anonymous user | Signed-in owner | Intended | Live today | Fix |
|---|---|---|---|---|---|---|---|
| Read connection rows | table `bank_connections` | table SELECT granted, no policy matches, 0 rows | own rows, all 19 columns | own rows, all 19 columns | owner reads the 14 columns the app uses; never the ciphertext | `access_token_ciphertext` and `refresh_token_ciphertext` selectable by the client; table in `supabase_realtime` with all 19 columns. 0 of 18 rows hold ciphertext today | part 5 |
| Write rows | same | none | none | none | server only | already read-only for clients (`20260827120000`) | none |

## 3. What changes, migration by migration

All six are `begin; … commit;`, apply by name with the Supabase MCP `apply_migration` after approval, never `supabase db push`. Each part of
`rollback-access-matrix-2026-10.sql` holds the pre-change live definitions, ACLs and policies for the migration with the same number.

| # | File | What it changes |
|---|---|---|
| 1 | `20261011100000_access_matrix_anonymous_guards.sql` | Adds the anonymous guard to 11 RPCs (`points_daily_checkin`, `points_first_statement_import`, `create_challenge`, `join_challenge_by_code`, `create_family_invite`, `join_family`, `send_friend_request`, `respond_to_friend_request`, `send_goal_invite`, `respond_to_goal_invite`, `join_shared_goal`) and to `consume_free_try`. Narrows the badge self-award policy to authenticated non-anonymous callers. Makes `is_challenge_member` answer only for the caller. Each function is the live body with one added block; return shapes and existing error codes are unchanged. |
| 2 | `20261011100100_access_matrix_reject_anonymous_party.sql` | One trigger function and three `BEFORE INSERT` triggers (`family_links`, `split_bills`, `split_bill_participants`) that refuse an anonymous identity. SQLSTATE 42501. Closes the family and split paths whose bodies are not in the pull, even when the service role writes. |
| 3 | `20261011100200_access_matrix_preview_functions.sql` | The seven preview and lookup functions: signed-in non-anonymous only, 30 calls per minute per user per function through `rate_limit_hit`, anon loses EXECUTE. `get_split_bill_preview` keeps its column list but fills `creator_id`, `payee_contact_name`, `payee_bank_account_id` only for the bill's creator. `get_goal_preview_by_code` drops `goal_id`. Over the limit is an error, never an empty result (join-split clears a pending invite when the server says "no such bill"). |
| 4 | `20261011100300_access_matrix_anon_helpers_and_waitlist.sql` | Retargets eight split policies to `authenticated`, revokes anon on the 12 helpers, pins `search_path` on the two student functions, drops the waitlist anonymous insert policy and anon's table privileges. |
| 5 | `20261011100400_access_matrix_bank_connections_columns.sql` | Revokes table-level SELECT from clients and grants SELECT on 14 columns; republishes the table to realtime with the same 14 columns. |
| 6 | `20261011100500_access_matrix_followup_guards.sql` | From the follow-up pull: explicit anonymous guard in the ten family functions, `search_users_by_prefix`, `find_user_by_username` and `get_member_profiles`; `is_member_of_goal` answers only for the caller; `transfer_to_pot` refuses NULL and negative amounts. 15 functions, each the live body plus the stated change. |

Two PostgreSQL facts that shaped these files:

* **A column-level `REVOKE` does nothing against a table-level grant.** The audit's suggested `REVOKE SELECT (access_token_ciphertext, …)`
  would have changed nothing; part 5 revokes the table privilege and grants columns.
* **`ALTER PUBLICATION … SET TABLE` replaces the whole publication.** Part 5 drops and re-adds the one table with a column list instead.
  A client does subscribe to `bank_connections` (`hooks/useBankConnections.ts`, filter `user_id`), so removing the table was not an option.

## 4. Verification

* `scripts/audit/access-matrix-smoke.mjs` (24 checks, PGlite, real roles, real migration files): phase A reproduces every exposure on the
  pre-change schema; phase B applies the migrations and checks each deny case, each case that must still work, the preview shapes and rate
  limits, the triggers, the column grants, the realtime column list and `verify-after-apply` statement 1; phase C runs the rollback file and
  checks the old state is back.
* `__tests__/accessMatrixMigration.test.ts` (15 tests): text guards on the migrations, a source scan that no client code reads
  `bank_connections` with `select('*')`, an argument-less `select()`, or by naming a withheld column, and that the two app callers match
  the new preview shapes.
* PGlite is not a declared dependency. Install it outside the repo and point `PGLITE_MODULE` at it (command in the test header).

What PGlite cannot prove, and the owner or main session must check after applying: that Supabase Realtime keeps delivering
`bank_connections` events with a column-list publication (open the connected-accounts screen on a device and confirm the channel stays
subscribed), and the live ACLs (the verify script).

## 5. After applying: probes

`docs/security/verify-after-apply-2026-10.sql` is read-only; run its two statements through `execute_sql`; every row must be `ok = true`.
Then one catalog probe for the default-ACL question and three HTTP probes (use the project's public key; never paste a real session token into a shared place):

0. Default ACL of a new function (see section 6). In a transaction that is rolled back:
   `begin; create function public._acl_probe() returns int language sql as 'select 1'; select proacl from pg_proc where proname = '_acl_probe'; rollback;`.
   If the result has an empty grantee (`=X/postgres`) PUBLIC can execute new functions.
1. Anon key, no session: `POST /rest/v1/rpc/get_split_bill_preview` with `{"p_code":"AAAAAA"}` → **403** `permission denied for function`.
   The same for `get_goal_preview_by_code` and `get_user_id_by_referral_code`.
2. A session from `signInAnonymously()`: `POST /rest/v1/rpc/points_daily_checkin` → `{"ok":false,"status":"verification_required"}`;
   `POST /rest/v1/rpc/join_shared_goal` → `{"error":"not_authenticated",…}`; `GET /rest/v1/bank_connections?select=access_token_ciphertext` → 403.
3. A real signed-in session: `GET /rest/v1/bank_connections?select=id,institution_name,status` → the owner's rows; `?select=*` → 403;
   `get_goal_preview_by_code` for a real code → a preview with no `goal_id`.

Re-run the Supabase security advisor: `anon_security_definer_function_executable` should fall from 14 to 0 and `function_search_path_mutable`
should fall by 2.

## 6. Not changed, and why

* **Anonymous sign-in itself, and any deletion of anonymous users.** Owner decision. The 26 users are listed above, not touched.
* **Stale backup objects, listed only (owner decides):** schema `demo_backup_20260807` (9 tables, 199 rows of the demo account's profile,
  transactions, subscriptions; RLS off), `backfill_20260922.transactions_currency_code` (592 rows, RLS off), `public.ops_dup_payday_backup_20261002`
  (a table, 4 rows, RLS on, no policies), `public.promo_aug2026_snapshot` (287 rows). None is reachable from the API today (no schema USAGE,
  no grants). The advisor's 7 "anonymous access" findings on `demo_backup_20260807` are false positives from the table name.
* **The dead owner INSERT/UPDATE/DELETE policies on `bank_connections`.** They never apply (no grants exist) and are harmless.
* **The `net` schema.** `anon` and `authenticated` hold USAGE and SELECT on pg_net's two tables, which have no RLS. It is not exposed by PostgREST by
  default; confirm `db_schemas` in the API settings.
* **MAINTAIN.** The server is PostgreSQL 17.6. 85 of 144 public tables grant MAINTAIN to `authenticated` and 82 to `anon` (the postgres
  default ACL for tables includes it). It is reachable only through SQL, which PostgREST does not expose; left alone, but the default ACL
  for new tables could drop the `m` bit.
* **Own-data writes by anonymous users** (goals, pots, transactions, profile fields). They touch only the user's own rows and carry no value.
  They are the reason a purge policy for idle anonymous users is still worth deciding.
* **Still open, no body or no clean fix:** `are_users_friends(a, b)` answers for any pair (it is called with the caller by the functions
  seen, but other callers were not in the pull); `get_member_profiles` has no relationship check; signed-in accounts can page the user
  directory by prefix. `get_bill_payment_methods` returns a creditor's payment handles to any caller who supplies an accepted or paid
  participant id for the bill; the id is an unguessable uuid, so it is low risk, and I left it alone.
* **Deliberately not changed from the follow-up:** `reverse_split_payments` (NULL uid allowed for service callers; safe while anon has no EXECUTE),
  `adjust_wallet_balance` (any delta on one's own wallet is the balance-edit feature), the other money functions (own uid, own data).
* **Default privileges.** `pg_default_acl` has, for `postgres` in `public`, `{postgres=X, service_role=X}` on functions and no global (all-schema)
  entry. A schema-level entry is added to PostgreSQL's built-in default, which includes PUBLIC, so a function created by `postgres` may
  still be executable by PUBLIC (the PGlite harness showed that for the same setup). The follow-up pull read this as "closed"; that reading
  needs the rollback-only probe in section 5. If PUBLIC does get EXECUTE, the fix is `ALTER DEFAULT PRIVILEGES FOR ROLE postgres REVOKE EXECUTE ON
  FUNCTIONS FROM PUBLIC` (a one-line migration, not included until the probe answers). Functions created by `supabase_admin` in `public` (the
  dashboard) are granted to anon and authenticated by default. Every migration in this PR that creates a function revokes explicitly.

## 7. What the owner must approve

1. **Apply the six migrations**, in order, by name (`apply_migration`; never `supabase db push`), then run the verify script. Parts 3 and 4
   are the ones that change what anon can call; part 5 changes what clients can select; part 1 changes what an anonymous session can do.
2. **Compatibility.** No migration needs an app release first. Deployed builds keep working: the split preview keeps its columns, the goal
   screens ignore the removed `goal_id`, and in-app preview screens only run for signed-in accounts. The three app edits
   (`app/join-goal/[code].tsx`, `components/JoinGoalSheet.tsx`, `app/join-split/[code].tsx`) are types and one dead assignment; they ship with the
   next OTA and publishing remains a separate decision.
3. **Lower Auth's anonymous sign-in rate limit** in the dashboard (it is 30 per hour per IP today; the real bound on minting identities).
4. **After part 5, confirm on a device** that the connected-accounts screen still updates (realtime column list).
5. **Decide later:** dropping the stale backup objects, a policy for idle anonymous users, and whether to move badge awarding and the
   referral lookup behind RPCs that do not hand out ids.
6. **Run the default-ACL probe** in section 5 and tell me the result; if PUBLIC can execute new functions I will add the one-line default-privileges migration.
