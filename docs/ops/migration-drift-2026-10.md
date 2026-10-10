# Migration and edge-function drift: production vs the repo (2026-10)

Reconciliation of Supabase project `inilmwnucqhxdnznlidt` against `origin/main` @ `6b7f9c0a`,
from the read-only pull in `stash-data-2026-10/s8-drift/` (captured 2026-10-10 about 14:45 UTC).
Nothing was applied, deployed or pushed to production by this work. **Never `supabase db push`
here**: hundreds of repo migrations have no production row and a push would try to re-run them.

Tooling: `scripts/ops/drift-check.ts` (how to run it is at the end).

## Before and after

| | before (origin/main) | after (this PR) |
|---|---|---|
| Deployed edge functions with source in the repo | 91 of 100 | **100 of 100** (4 Finexer are best-known, not verified) |
| Deployed functions declared in `supabase/config.toml` | 90 | **100** (10 added, live `verify_jwt` values) |
| Migration files | 338 | **372** (+34 recovered) |
| Production versions with a repo file of that exact version | 70 of 349 | **104 of 349** |
| Production versions with no repo file of that version | 279 | 245 (all have a same-name file under another timestamp; see section 3) |
| Repo files with no production row of that version | 268 | 268 (unchanged: classified below, none renamed or deleted) |

## 1. Edge functions recovered

Source is the deployed source with one comment line prepended (`recovered from production
2026-10-10, version N`). The bodies were diffed against the pull; `invite`, `goal-invite` and
`truelayer-auth` are byte-identical below the header, and the others were copied the same way.

| function | live version | verify_jwt | source | notes |
|---|---|---|---|---|
| `ebay-product-search` | 27 | true | deployed v27 plus `_shared/ebay{Marketplace,Item,SearchCache}.ts` | Identical to the tip of `origin/feat/wishlist-real-products` (`f3b792bd`), never merged. The deployed bundle also carries an **old copy of `_shared/auth.ts`**, which is *not* committed: the repo's current `auth.ts` still exports everything this function imports, so a redeploy from the repo would run on newer auth code than production does. |
| `truelayer-auth` | 56 | true | deployed v56 | Deleted from main in `5bc04101` (2026-04-16) but still ACTIVE. Differs from the last pre-deletion version by 31 lines. `deno check` reports 2 `string \| undefined` errors (`client_id`, `redirect_uri` after a manual missing-env guard); left as deployed so the file stays byte-identical to production. |
| `goal-invite` | 38 | false | deployed v38 + its `deno.json` | Serves HTML; still shows the old `support@astraai.co.uk` address. |
| `invite` | 39 | false | deployed v39 + its `deno.json` | 302-redirects to `aimmatrix.github.io/stashai-invite/`. |
| `retry-friend-request-emails-20260910` | 14 | false | deployed v14 | Neutered one-shot: returns 410 `retired`. |
| `finexer-connect`, `-callback`, `-sync`, `-disconnect` | 5 | true | **best-known, NOT verified** | `get_edge_function` failed for all four (MCP error -32603, three tries each), so the deployed bundle was not recovered. Committed from `feat/finexer-sandbox` @ `4e1ba9dc` (made about a minute after the 2026-09-28T15:38:46Z deploy), with `_shared/finexer{Accounts,Client,Mapping}.ts`, each with a header saying so. **Diff against the live function before any redeploy.** |

Type-check: the repo has no `deno check` convention (`tsc` excludes `supabase/functions/**`, and
Deno is not installed). `deno check --no-lock` (Deno 2.9.6, run from a scratch install) passes for
all nine except the two `truelayer-auth` errors above. The existing function `invite-preview` was
checked the same way as a control and passes.

**`winback-adhoc-7d`** (already in the repo) was found by the new drift check: live `verify_jwt=false`
but never declared in `config.toml`, so a plain deploy would have reset it to true. It is now declared.

### Production code that the repo does not hold

- **`gemini-proxy` v182** was deployed 2026-10-09T23:34Z from the unmerged branch `feat/group-goal-plan`
  @ `a9f92e57`, one minute after migration `20261009233341_shared_goal_commitments`. `origin/main`'s last
  change to that directory is 2026-10-08 22:45 +0100. This PR does not touch it. **Deploying `gemini-proxy`
  from main would roll back group-goal-plan code.** Merging that branch is a separate decision.
- The four Finexer functions (above) and the `ebay-product-search` auth copy.

### Candidates to undeploy (owner decision, nothing done)

`truelayer-auth` (deleted from main in April), `ebay-product-search` (feature never merged), `goal-invite`
(old support address) and `retry-friend-request-emails-20260910` (returns 410). The audit counts 60 of 100
functions with no invocation in eight days; these four are just the ones whose source was missing.

## 2. Migrations recovered (34)

Committed as `supabase/migrations/<exact live version>_<name>.sql` with the two-line recovery header
kept. None collides with an existing version (checked), and the pull verified every file's length against
`length(statements)`. **Do not apply these from the repo**: production already ran them.

Eight of the recovered files are content twins of repo files that were applied under another version and
name (similarity of comparable SQL, comments removed). Both copies now exist; the production-version one is
the record, the older-looking one stays so nothing is renamed:

| recovered (production version) | existing repo file | content |
|---|---|---|
| `20260611013838_sec_waitlist_restrict_select` | `20260611120600_sec_waitlist_restrict_select_SHIP_WITH_CLIENT` | 0.86 (repo copy has extra text) |
| `20260611013840_sec_atlas_revoke_client_writes` | `20260611120700_sec_atlas_revoke_client_writes_SHIP_WITH_CLIENT` | identical |
| `20260619174615_add_notify_streak_reminder` | `20260619000001_notify_streak_reminder` | identical |
| `20260621013053_split_line_items_and_claims` | `20260621000000_split_line_items` | identical |
| `20260622184932_financial_personality_phase1` | `20260622000001_financial_personality` | 0.99 or higher |
| `20260622193145_personality_drift_phase2` | `20260622000003_personality_drift` | 0.94 |
| `20260706004348_restore_activity_feed_security_invoker_and_pin_search_path` | `20260706090000_restore_activity_feed_security_invoker` | identical |
| `20260902143737_giveaway_bts_2026_v2` | `20260903100000_giveaway_bts_2026` | identical (27.9k chars) |

The other 26 have no full repo counterpart: they were applied straight to production. A few overlap part of a
repo file without being the same change (`tips_email_oneshot_reschedule_today` follows `tips_email_oneshot`,
`student_institutions_seed_batch1` shares text with `student_verification_hardening`, and
`summer_high_fixes_invited_by` and `revoke_anon_update_hourly_pay_columns` each cover part of a repo file).
Worth reading before
anything else touches those areas: `referral_pro_window_protection`, `referral_pro_window_protect_search_path`,
`referral_three_friend_tiered_cap` (the live `redeem_referral` rewrites), `points_rewards_system` plus its two
lockdown fixes, `creator_program_report`, `get_shared_goal_withdrawals`, `shared_goal_commitments`,
`finexer_provider` (the repo's branch calls it `20260928140000`; production is `20260928153810`),
`web_money_check_session_purge` (deletes from `auth.users` hourly; its own comment pointed at a repo file that
did not exist until now), `creator_promos_launch_gate_and_play_matching` (says it brings the live DB in line with
a checked-in file that was hardened after it was applied) and `cost_hygiene_prune_cron_history_and_drop_dup_index`.

## 3. The 268 repo files with no production row of the same version

Evidence limits: production's migration *names* and the 34 recovered statements are the only migration
content pulled. Production's current policies (`s2-security/policies.tsv`), functions
(`security-definer-functions.tsv`, SECURITY DEFINER only), realtime publication list and cron jobs
(`s4-ops/cron-jobs.tsv`) were used as live-state evidence. Nothing here was checked against the live
database by this session; the section 3.4 queries close the open items.

| class | files | evidence | meaning |
|---|---|---|---|
| **A. Applied under another version** | 240 | A production row with the same name (production names that carry a timestamp prefix compared without it). Full list in the appendix. | Normal: the MCP `apply_migration` stamps the apply time, not the filename. 185 of the 234 versioned files were applied within a day of their filename date. |
| **B. Applied under another name** | 7 | Content twin among the recovered migrations (table in section 2). | Applied, renamed on the way in. Nothing to do. |
| **C. Probably applied out of band** | 19 | Live objects exist; no migration row. | Predate migration tracking, or were run by hand. State matches the file. |
| **D. Never applied, or since replaced** | 2 | Live state contradicts the file. | Needs a decision, see 3.3. |

### 3.1 Class A notes

- **Ambiguous names.** Seven production names are recorded more than once, so "applied under another
  version" cannot say which row was which file: `goal_priority` (x3), `goals_visibility_and_shared_goal_reliability`,
  `solon_flags`, `income_mode`, `runways`, `goal_events`, `profiles_solon_character` (x2 each).
- **Applied much later than the filename.** `20260527000000_obligation_monthly_by_frequency` and
  `20260527010000_obligation_reminders` reached production on 2026-08-13 (78 days after the filename date);
  `20260309000000_rls_audit` on 2026-04-16. Anything shipped against those in the meantime ran on a database
  without them.
- Six unversioned legacy files are also class A (for example `create_waitlist` and `fix_balance_and_safe_to_spend`,
  which exist twice in the repo with and without a prefix).

### 3.2 Classes B and C by file

B (all content-verified, section 2): `sec_waitlist_restrict_select_SHIP_WITH_CLIENT`,
`sec_atlas_revoke_client_writes_SHIP_WITH_CLIENT`, `notify_streak_reminder`, `split_line_items`,
`financial_personality`, `personality_drift`, `restore_activity_feed_security_invoker`.

C (no migration row of any name; each has live evidence, so most likely applied by hand):

| file | live evidence |
|---|---|
| `20260514000000_shared_goal_payouts` | `goal_payout_requests` and `goal_payout_responses` have their policies live and are in the realtime publication. Several of its RPCs (`initiate_goal_payout` and others) are not in the SECURITY DEFINER list, so part of it was replaced later (production `shared_goal_withdraw`). |
| `20260622000002_personality_engine_cron` | cron job `personality-engine` (`15 3 * * *`) is live. The file's own header says to clone the job by hand, which is what happened. |
| `20260907120000_friend_requests_realtime` | `friend_requests` is in the live `supabase_realtime` publication. |
| `add_bank_analysis_tables` | `recurring_payments` live with 4 policies. |
| `add_conversations` | `conversations` live with 4 policies. |
| `add_profiles_chat_history_rls` | `profiles` and `chat_history` policies live (one of its seven, "Users can update own chat history", is not). |
| `add_stripe_subscription_columns` | `stripe_customers` policy live. |
| `create_achievement_system`, `seed_v1_badges_and_policy` | `badges`, `user_badges` and their policies live; `check_savings_milestones` live. |
| `create_category_budgets` | `category_budgets` live with 4 policies. |
| `create_obligations_engine` | `obligations` live with 4 policies. |
| `create_transaction_rules_engine` | `categories`, `transaction_rules`, `apply_transaction_rules` live. |
| `upgrade_pots_advanced_goals` | `check_savings_milestones` live. |
| `add_manual_wallet_balance`, `add_missing_profile_columns`, `add_one_off_column`, `add_payday_day_of_month`, `add_profile_details`, `add_wallet_balance_column` | Column additions with no policy or function to check; the app reads these columns, so they are almost certainly live. **Unverified** (query below). |

The audit's other finding sits next to these: `profiles`, `transactions`, `goals`, `pots`, `subscriptions`,
`chat_history` and `promo_announce_log` are not created by any migration at all, so the repo cannot rebuild
the database whatever happens to the lists above.

### 3.3 Class D: needs a decision

- **`20260530150000_obligations_insert_pro_only`**: the live insert policy on `obligations` is
  "Users can insert their own obligations" (free). The Pro-only policy this file creates does not exist.
  The file says it must ship together with a client build, so it was probably held back. It is currently
  **not applied**: free users can still add obligations at the database level.
- **`create_roadmap_voting`**: no `roadmap_features` or `feature_votes` policy exists in production and the
  app does not reference those tables, so the feature looks never applied (or later dropped). Treat the file
  as dead unless the owner wants the feature.

### 3.4 Open checks for the main session (read-only)

```sql
-- obligations: which insert policy is live?
select policyname from pg_policies where schemaname='public' and tablename='obligations' and cmd='INSERT';
-- roadmap tables present?
select to_regclass('public.roadmap_features') as roadmap_features, to_regclass('public.feature_votes') as feature_votes;
-- legacy column additions
select table_name, column_name from information_schema.columns
 where table_schema='public' and column_name in ('wallet_balance','one_off','payday_day_of_month','manual_wallet_balance');
-- payout RPCs that shared_goal_payouts created
select proname from pg_proc where pronamespace='public'::regnamespace
 and proname in ('initiate_goal_payout','respond_to_goal_payout','cancel_goal_payout','remove_goal_contributor','withdraw_shared_contribution');
```

## 4. Other repo-side hazards found

- **Local versions are not unique**: eight versions are shared by two or three files
  (`20260510000000`, `20260513000000`, `20260514000000`, `20260516000000` x3, `20260518000000`, `20260525000000`,
  `20260614000000`, `20260823120000` x3). A tool that applies by version would run only one of each. The drift
  check keys repo files by file name for that reason.
- **Three names exist twice locally**: `fix_balance_and_safe_to_spend`, `create_transaction_search`, `create_waitlist`.
- Production has 15 migration names that begin with a 14-digit timestamp (a filename was passed as the name).

## 5. Appendix A: class A, same name under another version (240)

| local file | production version(s) with the same name |
|---|---|
| `20260307010000_fix_rls_gaps.sql` | 20260306184811 |
| `20260307020000_fix_rls_gaps_2.sql` | 20260306185123 |
| `20260309000000_rls_audit.sql` | 20260416105314 |
| `20260323000000_add_truelayer_tokens.sql` | 20260324044445 |
| `20260328000000_add_yapily_tokens.sql` | 20260328173254 |
| `20260409000000_shared_goals.sql` | 20260409190335 |
| `20260409000001_shared_goals_detail_rpc.sql` | 20260409190602 |
| `20260409000002_increment_atlas_count_rpc.sql` | 20260409190605 |
| `20260414000000_account_delete_hardening.sql` | 20260416105333 |
| `20260414000100_subscriptions_rls.sql` | 20260416105339 |
| `20260416000000_remove_retired_open_banking_tables.sql` | 20260416105345 |
| `20260416010000_goals_visibility_and_shared_goal_reliability.sql` | 20260415235306, 20260416105405 |
| `20260417000000_fix_goals_rls_recursion.sql` | 20260416105418 |
| `20260417010000_shared_goal_notification_and_privacy_fixes.sql` | 20260416235229 |
| `20260417020000_fix_delete_user_account_goal_cleanup.sql` | 20260416235245 |
| `20260421000001_subscriptions_pro_dedup_and_unique.sql` | 20260501030138 |
| `20260423000001_goal_preview_by_code_rpc.sql` | 20260501030157 |
| `20260423000002_reset_stale_atlas_windows.sql` | 20260501030215 |
| `20260423000003_normalize_subscription_cycle.sql` | 20260501030228 |
| `20260423000004_reset_expired_atlas_windows.sql` | 20260501030242 |
| `20260430000000_expand_pay_frequency_check.sql` | 20260501030311 |
| `20260501000000_subscriptions_free_trial.sql` | 20260501030323 |
| `20260501000001_subscriptions_user_writes_rls.sql` | 20260501030345 |
| `20260504000000_goal_withdrawals_and_payouts.sql` | 20260510154139 |
| `20260506000000_profiles_stretch_horizon.sql` | 20260506154316 |
| `20260507100000_solon_flags.sql` | 20260507133129, 20260510153945 |
| `20260510000000_bank_connections.sql` | 20260510154020 |
| `20260510000000_feature_nudges.sql` | 20260510154052 |
| `20260511000000_bank_accounts_credit_cards.sql` | 20260511144020 |
| `20260512000000_credit_card_due_prefs.sql` | 20260511144047 |
| `20260512000001_notify_card_payments_cron.sql` | 20260511150103 |
| `20260513000000_bank_account_balance_snapshots.sql` | 20260511144115 |
| `20260513000000_split_bills.sql` | 20260510154211 |
| `20260514000000_smart_card_alerts.sql` | 20260511144137 |
| `20260514000001_notify_card_alerts_cron.sql` | 20260511150118 |
| `20260515000000_pis_payments.sql` | 20260510154254 |
| `20260516000000_realtime_publication_add_tables.sql` | 20260516034503 |
| `20260516000000_sub_goals_schema.sql` | 20260516035338 |
| `20260516000000_truelayer_cron_schedule.sql` | 20260511150039 |
| `20260516000001_goal_contribution_earmarks.sql` | 20260516035358 |
| `20260516000002_goal_chat_messages.sql` | 20260516035429 |
| `20260516000003_chat_notification_dedup.sql` | 20260516040940 |
| `20260516000006_chat_notification_trailing_summary.sql` | 20260516040959 |
| `20260516000007_sub_goal_rpcs.sql` | 20260516041035 |
| `20260516000008_contribution_sub_goal_followup.sql` | 20260516044702 |
| `20260516000009_goal_retention.sql` | 20260516121850 |
| `20260516000010_nickname.sql` | 20260516125818 |
| `20260516000011_set_avatar_url.sql` | 20260516133855 |
| `20260516000012_list_friends_overview_with_avatar.sql` | 20260516133916 |
| `20260516100000_large_txn_notification_prefs.sql` | 20260510154327 |
| `20260517000000_profiles_region.sql` | 20260512004822 |
| `20260518000000_pots_debt_strategy.sql` | 20260512150611 |
| `20260518000000_split_bills_rls_recursion_fix.sql` | 20260513125338 |
| `20260518000001_manual_credit_cards.sql` | 20260512150630 |
| `20260518000002_shared_goal_withdraw.sql` | 20260512150659 |
| `20260518000003_transaction_account_balance_rpc.sql` | 20260512161727 |
| `20260518010000_split_bill_participants_creator_mutations.sql` | 20260513132203 |
| `20260518020000_split_bills_direction.sql` | 20260513135544 |
| `20260518030000_split_bills_payee_self.sql` | 20260513141535 |
| `20260518040000_split_bill_join_preview.sql` | 20260513152025 |
| `20260518050000_chat_read_state.sql` | 20260517233940 |
| `20260518060000_chat_read_state_realtime.sql` | 20260518000956 |
| `20260518070000_goal_chat_views_member_select.sql` | 20260518001623 |
| `20260519000000_manual_bank_accounts.sql` | 20260512161722 |
| `20260520000000_bank_accounts_card_color.sql` | 20260512165350 |
| `20260521000000_pay_debt_rpc.sql` | 20260512172745 |
| `20260522000000_split_bill_participant_local_currency.sql` | 20260515205202 |
| `20260524000000_import_source_bank_account.sql` | 20260514000004 |
| `20260525000000_goal_chat_reply_threads.sql` | 20260525003119 |
| `20260525000000_username_foundation.sql` | 20260514014751 |
| `20260525010000_lock_username_columns.sql` | 20260514023529 |
| `20260525020000_friends.sql` | 20260514024832 |
| `20260525030000_search_users_by_prefix.sql` | 20260514030554 |
| `20260525040000_goal_invites.sql` | 20260514035817 |
| `20260526000000_lockdown_system_dedup_tables_rls.sql` | 20260519003052 |
| `20260527000000_obligation_monthly_by_frequency.sql` | 20260813013514 |
| `20260527010000_obligation_reminders.sql` | 20260813013524 |
| `20260530120000_search_users_by_prefix_nickname.sql` | 20260530144245 |
| `20260530140000_list_friends_overview_with_pro.sql` | 20260530180040 |
| `20260530140100_get_member_profiles_with_pro.sql` | 20260530180051 |
| `20260530140200_search_users_by_prefix_with_pro.sql` | 20260530180107 |
| `20260530140300_find_user_by_username_with_pro.sql` | 20260530180122 |
| `20260530140400_get_shared_goal_detail_with_pro.sql` | 20260530180142 |
| `20260602000000_exit_surveys.sql` | 20260602180809 |
| `20260604000000_goal_chat_attachments.sql` | 20260604010944 |
| `20260604120000_goal_journal_attachments.sql` | 20260604020332 |
| `20260604175047_fix_add_personal_goal_savings_currency_cols.sql` | 20260604165421 |
| `20260605000000_add_is_verified_to_profiles.sql` | 20260604233132 |
| `20260605000001_rpcs_return_is_verified.sql` | 20260604233257 |
| `20260605000002_search_users_include_avatar_url.sql` | 20260605000051 |
| `20260605010000_reserve_brand_usernames.sql` | 20260605010456 |
| `20260605020000_goal_chat_ai_persona_add_simulator.sql` | 20260605062146 |
| `20260610000000_secure_subscription_columns.sql` | 20260610100518 |
| `20260610000001_enforce_pro_for_shared_goals.sql` | 20260610102219 |
| `20260610000002_stale_pro_rpc_guards.sql` | 20260610104252 |
| `20260610100000_add_income_to_account_rpc.sql` | 20260610164021 |
| `20260610110000_subscription_currency_code.sql` | 20260610175651 |
| `20260610120000_chat_notify_secret_wiring.sql` | 20260610180835 |
| `20260611120000_sec_web_waitlist_no_anon_read.sql` | 20260611011406 |
| `20260611120100_sec_get_member_profiles_drop_pii.sql` | 20260611011411 |
| `20260611120200_sec_goal_contributors_join_rpc_only.sql` | 20260611011419 |
| `20260611120300_sec_pot_rpc_owner_check.sql` | 20260611011429 |
| `20260611120400_sec_waitlist_count_rpc.sql` | 20260611011439 |
| `20260611120500_sec_atlas_consume_rpc.sql` | 20260611011445 |
| `20260611130000_sec_atlas_consume_server_side.sql` | 20260611014530 |
| `20260614000000_referrals.sql` | 20260615005334 |
| `20260614000000_solon_free_call.sql` | 20260614221531 |
| `20260615000000_lifecycle_push.sql` | 20260615011546 |
| `20260617000000_add_id_to_user_activity_feed.sql` | 20260617203409 |
| `20260619000000_dashboard_layout_column.sql` | 20260619150059 |
| `20260621000001_merchant_nudge_push.sql` | 20260621041211 |
| `20260621000002_self_claim_split.sql` | 20260621100259 |
| `20260621000003_split_participant_amount_owed_zero.sql` | 20260621102002 |
| `20260622000000_inactivity_winback_push.sql` | 20260622174933 |
| `20260623000000_complaint_assistant.sql` | 20260622195726 |
| `20260623000001_auto_save_and_pot_lock.sql` | 20260623002835 |
| `20260623000002_bnpl_tracking.sql` | 20260623113229 |
| `20260623000003_bnpl_installments.sql` | 20260623161658 |
| `20260624000000_invite_preview_rate_limit.sql` | 20260624104013 |
| `20260629000000_pmf_survey_responses.sql` | 20260629171531 |
| `20260629000001_sample_data_flag.sql` | 20260629181955 |
| `20260630000001_payment_handles.sql` | 20260630214126 |
| `20260630000002_split_participant_settle_fields.sql` | 20260630214139 |
| `20260630000003_split_bill_proofs_bucket.sql` | 20260630214151 |
| `20260630000004_get_bill_payment_methods.sql` | 20260630214209 |
| `20260630000005_revoke_anon_reveal_rpc.sql` | 20260630214426 |
| `20260701000000_splitbill_finalized_at.sql` | 20260702011357 |
| `20260701000001_voice_usage.sql` | 20260702011409 |
| `20260701000002_lifecycle_cohort_dormancy_guard.sql` | 20260702011432 |
| `20260701000003_merchant_nudge_opt_out_column.sql` | 20260702011443 |
| `20260702120000_referral_notify.sql` | 20260702220601 |
| `20260702130000_relax_cron_schedules.sql` | 20260702213237 |
| `20260705100000_free_action_quotas.sql` | 20260705155311 |
| `20260706091000_add_adjust_wallet_balance_rpc.sql` | 20260706075831 |
| `20260706120000_referral_lifetime_and_avatar_policy.sql` | 20260706125807 |
| `20260706121000_pay_debt_omr_scale.sql` | 20260706125832 |
| `20260712000000_enablebanking_provider.sql` | 20260712213907 |
| `20260717000000_drop_calculate_safe_to_spend.sql` | 20260717152159 |
| `20260718000000_goal_section_hardening.sql` | 20260718233120 |
| `20260718010000_money_form_score.sql` | 20260719131437 |
| `20260721100000_push_tickets.sql` | 20260721191531 |
| `20260728120000_income_mode.sql` | 20260728000744, 20260728005940 |
| `20260728123000_goal_priority.sql` | 20260728000743, 20260728000803, 20260728005952 |
| `20260728140000_runways.sql` | 20260728000823, 20260728010001 |
| `20260728150000_goal_events.sql` | 20260728003801, 20260731022101 |
| `20260728160000_challenges.sql` | 20260729101115 |
| `20260728170000_profile_timezone.sql` | 20260729100946 |
| `20260729120000_goal_chat_places_data.sql` | 20260729000118 |
| `20260729130000_challenges_lock_anon.sql` | 20260729101250 |
| `20260731100000_promo_all_pro_aug2026.sql` | 20260731001946 |
| `20260731101500_promo_fix_open_ended_pros.sql` | 20260731002203 |
| `20260731120000_promo_signup_instant_grant.sql` | 20260731014313 |
| `20260731121000_promo_signup_grant_tier_fix.sql` | 20260731014410 |
| `20260731150000_promo_end_reconcile_tracking.sql` | 20260731015152 |
| `20260731151000_promo_snapshot_profiles_fk.sql` | 20260731015402 |
| `20260806120000_dietary_halal_column.sql` | 20260806150507 |
| `20260806150000_family_chores.sql` | 20260806165041 |
| `20260807120000_promo_extend_all_pro_to_aug31.sql` | 20260807001636 |
| `20260808120000_split_partial_payments.sql` | 20260808184438 |
| `20260810100000_transactions_statement_import_source.sql` | 20260810001955 |
| `20260810120000_goal_preview_social_proof.sql` | 20260810023738 |
| `20260811200000_allow_transfer_transaction_type.sql` | 20260811215151 |
| `20260812001500_avatars_select_policy_upload_returning.sql` | 20260811230343 |
| `20260815120000_summer_challenge_m1.sql` | 20260815015050 |
| `20260815143000_summer_m2_meta_award_rpc.sql` | 20260815020212 |
| `20260815200000_summer_m4_squad_days.sql` | 20260815025112 |
| `20260815230000_summer_m6_referral_bonus.sql` | 20260815033030 |
| `20260816100000_summer_m7_review_rpc.sql` | 20260815035834 |
| `20260816140000_summer_critical_fixes.sql` | 20260815155541 |
| `20260816150000_summer_high_fixes.sql` | 20260815232140 |
| `20260816160000_atlas_checkins.sql` | 20260817005534 |
| `20260816170000_family_monitoring.sql` | 20260816231659 |
| `20260816170001_family_monitoring_cron.sql` | 20260816231713 |
| `20260818120000_atomic_voice_usage_reservations.sql` | 20260818213513 |
| `20260818130000_record_activity_insertion_time.sql` | 20260821023626 |
| `20260821120000_hourly_pay_confirmation.sql` | 20260821023648 |
| `20260821140000_revoke_anon_hourly_profile_updates.sql` | 20260821064021 |
| `20260823120000_family_summary_member_read_foreign.sql` | 20260823002223 |
| `20260823120000_log_manual_transaction_rpc.sql` | 20260827142417 |
| `20260823120000_promo_extend_all_pro_to_sep30.sql` | 20260823163223 |
| `20260824210000_exclude_from_budget.sql` | 20260825061935 |
| `20260827000000_wallet_display_name.sql` | 20260827075017 |
| `20260827120000_bank_connections_readonly_client.sql` | 20260827105052 |
| `20260828120000_retention_grant.sql` | 20260828172504 |
| `20260831120000_saltedge_provider.sql` | 20260831135837 |
| `20260901120000_add_australia_currency.sql` | 20260903032239 |
| `20260902120000_ai_telemetry_and_refund.sql` | 20260902100524 |
| `20260903090000_add_gambia_currency.sql` | 20260903042917 |
| `20260903100000_giveaway_bts_2026.sql` | 20260902143443 |
| `20260903120000_profiles_coach_intensity.sql` | 20260903184654 |
| `20260904100000_giveaway_quests_streaks_retention.sql` | 20260903120334 |
| `20260904110000_giveaway_window_september_5_october_1.sql` | 20260904004526 |
| `20260904120000_giveaway_launch_hardening.sql` | 20260904004612 |
| `20260905120000_planned_cashflows.sql` | 20260906161938 |
| `20260906120000_lockdown_anon_rpc_grants.sql` | 20260906204158 |
| `20260906130000_per_function_cron_bearers.sql` | 20260906214826 |
| `20260906140000_restore_service_only_rpc_grants.sql` | 20260906223647 |
| `20260907150000_winback_monthly_and_friend_email.sql` | 20260907033910 |
| `20260909190000_creator_promos.sql` | 20260910033651 |
| `20260911120000_creator_promo_reserve_placeholder.sql` | 20260911222507 |
| `20260912010000_transactions_source_statement_scan.sql` | 20260912011838 |
| `20260913160000_username_allow_periods.sql` | 20260913174512 |
| `20260913161000_student_verification.sql` | 20260913174532 |
| `20260913162000_atlas_plan_actions.sql` | 20260913174549 |
| `20260913170000_fix_username_matches_format_grant.sql` | 20260913210335 |
| `20260914010000_creator_promo_risk_gate.sql` | 20260914002130 |
| `20260914020000_log_siri_expense.sql` | 20260914183937 |
| `20260914030000_review_ask_cohort.sql` | 20260914181804 |
| `20260914120000_profiles_solon_character.sql` | 20260914183946, 20260914191758 |
| `20260914200000_student_verification_hardening.sql` | 20260914185457 |
| `20260920000000_spending_baseline_forecasts.sql` | 20260925194756 |
| `20260921120000_app_config_min_supported_build.sql` | 20260922125755 |
| `20260922210000_log_siri_expense_currency_code.sql` | 20260922221557 |
| `20260923100000_free_scan_allowance.sql` | 20260924094414 |
| `20260923100100_profiles_notification_state.sql` | 20260924094422 |
| `20260923100200_profiles_is_internal.sql` | 20260924094448 |
| `20260923100400_lifecycle_messages_email_class.sql` | 20260927232315 |
| `20260923100450_lifecycle_activation_real_expense.sql` | 20260929122236 |
| `20260923100500_no_expense_backlog_cohort.sql` | 20260929122312 |
| `20260928150000_account_balance_rpcs_allow_hidden.sql` | 20260928143953 |
| `20260928170000_manual_card_sentinel_connection.sql` | 20260928154540 |
| `20260929120000_free_audit_try.sql` | 20260930000500 |
| `20260929180000_profiles_last_credited_payday.sql` | 20260930000517 |
| `20260930150000_web_audits.sql` | 20261005104634 |
| `20261001120000_spend_plans.sql` | 20261005101926 |
| `20261005150000_statement_analysis_cache.sql` | 20261005131214 |
| `20261006180000_profiles_solon_swearing.sql` | 20261006160951 |
| `20261007120000_creator_gift_days.sql` | 20261007122021 |
| `20261007190000_first_scan_free_cohort.sql` | 20261007183537 |
| `20261007235900_creator_trial_days.sql` | 20261007231236 |
| `20261008090000_adhoc_push_cohorts.sql` | 20261007000607 |
| `20261008150000_free_access_hardening.sql` | 20261008020237 |
| `20261008160000_atlas_memory.sql` | 20261008123744 |
| `20261008160100_atlas_plan_action_memory.sql` | 20261008123815 |
| `create_transaction_search.sql` | 20260224170000 |
| `create_waitlist.sql` | 20260226120000 |
| `fix_balance_and_safe_to_spend.sql` | 20260224120000 |
| `fix_shared_goal_withdraw_negative_contribution_insert.sql` | 20260604135116 |
| `revoke_overexposed_securitydefiner_rpcs.sql` | 20260810152118 |
| `shared_goal_detail_prefer_nickname.sql` | 20260604154342 |

## 6. Keeping it matched: `drift-check`

`scripts/ops/drift-check.ts` compares a saved snapshot of production with the repo and exits non-zero on
drift the committed baseline (`scripts/ops/drift-baseline.json`) does not accept. It never connects to
Supabase. It checks, by name **and** version:

- production migration with no repo file of that version; repo file with no production row of that version;
  same version with a different name;
- a deployed function the baseline has not seen, redeployed since the baseline (version moved), without
  `supabase/functions/<slug>/index.ts`, or not ACTIVE; source that is not deployed;
- live `verify_jwt` that disagrees with, or is missing from, `supabase/config.toml`.

It cannot compare function *code* (the pull has a bundle hash, not a repo-comparable one). A version
bump is the signal that someone deployed; a human then diffs the source. The baseline's
`known_divergence` lists the cases where code is known to differ and prints them on every run without failing.

**Run book** (main session, from the repo root, Node 22.18 or newer):

1. Run `scripts/ops/sql/drift-inputs.sql` against production (a single SELECT of version and name only).
   Save the one `inputs` value to a file, then add the `list_edge_functions` result as a `functions` array
   (`slug`, `version`, `status`, `verify_jwt`) to the same file.
2. `node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON scripts/ops/drift-check.ts --input <file>`
   Exit 0: nothing new. Exit 1: new drift, listed. Exit 2: bad, empty, truncated or older-than-24h snapshot
   (use `--max-age-hours=N` to change).
3. After a migration PR is merged but before it is applied, add `--allow-pending` so the new file is a note, not a failure.
4. When a drift item is resolved properly (file committed, source reconciled), re-baseline with
   `--write-baseline` and review the diff: every changed line is drift being accepted. Notes and
   `known_divergence` survive a re-baseline.

The pure logic is in `scripts/ops/driftCheckLib.ts`; `__tests__/driftCheck.test.ts` covers it on fixtures
(including the CLI on a temp repo). The committed baseline was generated from the 2026-10-10 pull.
