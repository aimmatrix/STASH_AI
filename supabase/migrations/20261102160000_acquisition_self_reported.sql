-- ═══════════════════════════════════════════════════════════════════════════
-- profiles.acquisition_*: accept the person's own answer ('self_reported')
-- 2026-11-02 (organic-growth stream G)
--
-- APPLIED to production 2026-11-02 (version 20261102174137). Apply BY NAME
-- through MCP apply_migration (name: acquisition_self_reported), never
-- `supabase db push` (local migrations without a remote row). Depends on
-- 20261010152745_profiles_acquisition_attribution (applied 2026-10-10).
--
-- Why: 17 of 288 profiles carry any acquisition record, and iOS can never see
-- an App Store campaign link (lib/installAttribution.ts header). The account
-- step and the first-use card now ask "How did you hear about Stash?" with
-- closed chips (lib/plan/firstUseSource.ts). The app turns an answer into a
-- touch with method 'self_reported', confidence 'low' (lib/installAttribution.ts
-- touchFromSelfReport). Before this was applied record_acquisition() answered
-- 'invalid' for it; the client kept the record and retries on a later launch
-- (lib/installAttributionCapture.ts syncAttributionToProfile), so nothing was lost.
--
-- Rank: low (1) * 10 + 4 = 14. It beats only 'unknown' (0) and a store-organic
-- Play referrer (low + 3 = 13); any tagged link (deep link 21, Play campaign
-- 33) or redeemed code (34) still wins, and a self-report never replaces one.
-- MIRRORS lib/installAttribution.ts touchRank(); __tests__/installAttributionMigration.test.ts
-- fails when the two drift.
--
-- Privacy: unchanged. The source is one closed word from the app's list, no
-- medium, no campaign, no free text.
--
-- Rollback (rows already written with 'self_reported' must go first):
--   update public.profiles set acquisition_source = null, acquisition_medium = null,
--     acquisition_campaign = null, acquisition_method = null, acquisition_confidence = null,
--     acquisition_captured_at = null, acquisition_recorded_at = null
--     where acquisition_method = 'self_reported';
--   then re-run the constraint and both functions from 20261010152745_profiles_acquisition_attribution.sql.
-- ═══════════════════════════════════════════════════════════════════════════

begin;

comment on column public.profiles.acquisition_method is
    'How we know: creator_code | referral_code | web_handoff | play_install_referrer | appsflyer | deep_link | self_reported | unknown.';

alter table public.profiles drop constraint if exists profiles_acquisition_method_check;
alter table public.profiles add constraint profiles_acquisition_method_check check (
    acquisition_method is null or acquisition_method in
        ('play_install_referrer', 'appsflyer', 'deep_link', 'web_handoff', 'creator_code', 'referral_code', 'self_reported', 'unknown'));

create or replace function public.acquisition_rank(p_method text, p_confidence text)
 returns int
 language sql
 immutable
 set search_path to ''
as $function$
    select case
        when p_method = 'unknown' or p_confidence = 'unknown' then 0
        else (case p_confidence when 'high' then 3 when 'medium' then 2 when 'low' then 1 else 0 end) * 10
           + (case p_method
                when 'creator_code' then 4 when 'referral_code' then 4 when 'web_handoff' then 4
                when 'self_reported' then 4
                when 'play_install_referrer' then 3 when 'appsflyer' then 2 when 'deep_link' then 1
                else 0 end)
    end
$function$;

revoke all on function public.acquisition_rank(text, text) from public, anon, authenticated;
grant execute on function public.acquisition_rank(text, text) to service_role;

create or replace function public.record_acquisition(
    p_source text,
    p_medium text,
    p_campaign text,
    p_method text,
    p_confidence text,
    p_captured_at timestamptz default null
)
 returns jsonb
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
    v_uid uuid := auth.uid();
    v_old_method text;
    v_old_confidence text;
    v_old_source text;
    v_new_rank int;
    v_old_rank int;
begin
    if v_uid is null then
        return jsonb_build_object('applied', false, 'reason', 'no_session');
    end if;
    if coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) then
        return jsonb_build_object('applied', false, 'reason', 'anonymous');
    end if;

    if p_method is null or p_method not in
           ('play_install_referrer', 'appsflyer', 'deep_link', 'web_handoff', 'creator_code', 'referral_code', 'self_reported', 'unknown')
       or p_confidence is null or p_confidence not in ('high', 'medium', 'low', 'unknown')
       or p_source is null or p_source !~ '^[a-z0-9_]{1,32}$'
       or (p_medium is not null and p_medium !~ '^[a-z0-9_]{1,32}$')
       or (p_campaign is not null and p_campaign !~ '^[A-Za-z0-9_:]{1,40}$') then
        return jsonb_build_object('applied', false, 'reason', 'invalid');
    end if;

    select acquisition_method, acquisition_confidence, acquisition_source
      into v_old_method, v_old_confidence, v_old_source
      from public.profiles where id = v_uid for update;
    if not found then
        return jsonb_build_object('applied', false, 'reason', 'no_profile');
    end if;

    v_new_rank := public.acquisition_rank(p_method, p_confidence);
    v_old_rank := case when v_old_source is null then -1
                       else public.acquisition_rank(v_old_method, v_old_confidence) end;
    if v_new_rank <= v_old_rank then
        return jsonb_build_object('applied', false, 'reason', 'not_stronger');
    end if;

    update public.profiles set
        acquisition_source      = p_source,
        acquisition_medium      = p_medium,
        acquisition_campaign    = p_campaign,
        acquisition_method      = p_method,
        acquisition_confidence  = p_confidence,
        acquisition_captured_at = least(coalesce(p_captured_at, now()), now()),
        acquisition_recorded_at = now()
    where id = v_uid;
    return jsonb_build_object('applied', true, 'reason', 'recorded');
end;
$function$;

revoke all on function public.record_acquisition(text, text, text, text, text, timestamptz) from public, anon;
grant execute on function public.record_acquisition(text, text, text, text, text, timestamptz) to authenticated;

commit;

notify pgrst, 'reload schema';
