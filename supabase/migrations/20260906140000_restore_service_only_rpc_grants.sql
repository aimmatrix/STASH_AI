-- Corrects a regression introduced by 20260906120000_lockdown_anon_rpc_grants.
--
-- That migration looped over every postgres-owned function in public and ran
-- GRANT EXECUTE ... TO authenticated, service_role (to survive the REVOKE FROM
-- PUBLIC). It should have re-granted only what authenticated already had; instead
-- it also granted authenticated on ~26 functions that were deliberately
-- service_role-only (get_system_secret, points_award, apply_pot_stash,
-- _family_move_money, consume_/refund_atlas_message, giveaway_*, voice usage
-- reservations, rate_limit_hit ...). The round-1 check only verified nothing was
-- LOST for authenticated, not that nothing was GAINED. Caught by the re-audit.
--
-- Fix: authenticated EXECUTE is allowed on exactly the set it had before
-- 2026-09-06 (captured from the live catalog at the start of that session),
-- minus the five cron RPCs locked in round 1. Everything else postgres-owned in
-- public loses authenticated/anon/PUBLIC EXECUTE and keeps service_role.
-- Trigger functions are included in the allow-list purely to mirror the prior
-- state; EXECUTE is not checked when a trigger fires.

begin;

do $$
declare
  r record;
  n_revoked int := 0;
  auth_allow constant text[] := array[
    -- SECURITY DEFINER, executable by authenticated before 2026-09-06
    '_split_bill_has_participant','_split_bill_is_creator','add_income_to_account',
    'add_personal_goal_savings','add_shared_goal_contribution','adjust_wallet_balance',
    'apply_transaction_rules','apply_transaction_to_account','are_users_friends',
    'auto_create_sinking_fund','can_select_pis_payment','cancel_friend_request',
    'cancel_goal_invite','check_savings_milestones','check_username_available',
    'clear_inactivity_claims_on_active','create_sub_goal','delete_sub_goal',
    'delete_user_data','enforce_single_level_sub_goals','ensure_manual_bank_connection',
    'ensure_manual_bank_connection_for_institution','find_user_by_username',
    'gen_referral_code','generate_invite_code','get_goal_preview_by_code',
    'get_shared_goal_detail','get_split_bill_items','get_split_bill_open_slots',
    'get_split_bill_preview','get_sub_goal_progress','get_user_id_by_referral_code',
    'goal_chat_fetch','handle_new_user','has_summer_squad_row','is_goal_member',
    'is_member_of_goal','is_summer_squad_member','join_shared_goal',
    'list_friends_overview','list_goal_invites','my_contributed_goal_ids',
    'my_owned_goal_ids','notify_email_confirmed','pay_debt_from_source','remove_friend',
    'respond_to_friend_request','respond_to_goal_invite','search_users_by_prefix',
    'seed_balance_on_onboarding_complete','send_friend_request','send_goal_invite',
    'set_avatar_url','set_goal_retention','set_nickname','set_username',
    'set_waitlist_position','set_web_waitlist_position','summer_referral_award',
    'summer_squad_member_guard','transfer_to_pot','trg_goal_contributions_sub_goal_followup',
    'trigger_notify_goal_chat_message','trigger_notify_referral_reward',
    'update_balance_on_transaction','update_sub_goal','waitlist_feature_count',
    'withdraw_from_pot','withdraw_personal_goal','withdraw_shared_goal_contribution',
    'approve_family_chore','cancel_family_chore','challenge_self_report',
    'count_my_referrals','create_challenge','create_family_chore','create_family_invite',
    'decline_family_chore','delete_user_account','get_bill_payment_methods',
    'get_challenge_preview','get_family_invite_preview','get_family_spending_summary',
    'get_financial_personality','get_member_profiles','get_personality_drift',
    'grant_retention_extension','is_challenge_member','is_family_chore_participant',
    'join_challenge_by_code','join_family','log_manual_transaction','points_daily_checkin',
    'points_first_statement_import','points_redeem','redeem_referral','remove_family_link',
    'remove_family_spending_limit','request_family_link','request_family_money',
    'request_family_monitoring','respond_family_link','respond_family_monitoring',
    'reverse_split_payments','send_family_money','set_drift_event_status',
    'set_family_chore_task','set_family_spending_limit',
    'set_manual_wallet_balance_with_adjustment','stop_family_monitoring',
    'submit_family_chore_proof',
    -- SECURITY INVOKER (RLS applies), executable by authenticated before
    '_set_updated_at','enforce_pro_for_shared_goal','gen_challenge_code',
    'generate_split_bill_invite_code','giveaway_ledger_block_update',
    'guard_profile_entitlement_columns','normalize_shared_goal_fields',
    'promo_grant_on_signup','protect_family_pro_window','protect_points_pro_window',
    'protect_referral_pro_window','protect_retention_pro_window','search_transactions',
    'set_goal_journals_updated_at','set_pis_payments_updated_at',
    'set_updated_at_timestamp','summer_ledger_block_update',
    'touch_auto_save_rules_updated_at','touch_complaints_updated_at',
    'trg_goals_maintain_completed_at','calculate_monthly_obligation_need',
    'get_split_payments','giveaway_day_key','obligation_monthly_needed'
  ];
begin
  for r in
    select p.oid::regprocedure as sig, p.proname
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proowner = 'postgres'::regrole
      and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')
      and not (p.proname = any(auth_allow))
      and has_function_privilege('authenticated', p.oid, 'execute')
  loop
    execute format('revoke execute on function %s from public, anon, authenticated', r.sig);
    execute format('grant execute on function %s to service_role', r.sig);
    n_revoked := n_revoked + 1;
  end loop;
  raise notice 'restored service_role-only on % function(s)', n_revoked;
end $$;

commit;
