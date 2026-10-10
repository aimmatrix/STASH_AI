-- ═══════════════════════════════════════════════════════════════════════════
-- Where each account came from: profiles.acquisition_* + record_acquisition()
-- 2026-10-10 (S3 measurement, plan §6/§8)
--
-- APPLIED to production 2026-10-10. Apply BY NAME through MCP apply_migration
-- (name: profiles_acquisition_attribution), never `supabase db push` (local
-- migrations without a remote row). Apply this BEFORE
-- 20261010152821_analytics_canonical_views.sql (its views read these columns).
-- The app tolerates it missing: record_acquisition() errors, the client keeps
-- the record on the device and retries on the next launch.
--
-- Why: 0 of 147 installs and 36 sign_ups since 1 Sep carry any source, and
-- profiles has no source column, so no channel, creator or campaign can be
-- compared. The app now keeps ONE record per install (lib/installAttribution.ts):
-- a source, a method (how we know) and a confidence, with 'unknown' kept as an
-- honest answer. This stores it on the account.
--
-- Method (how we know), strongest first (rank in acquisition_rank()):
--   creator_code | referral_code | web_handoff   the person's own action
--   play_install_referrer                        Android Play Install Referrer
--   appsflyer                                    AppsFlyer conversion data (iOS)
--   deep_link                                    a campaign utm on a link that opened the app
--   unknown                                      nothing observed
-- Confidence: high | medium | low | unknown. 'unknown' rows are written on
-- purpose: NULL = this account predates capture, 'unknown' = capture ran and
-- saw nothing. iOS App Store campaign links are invisible to the app (Apple
-- reports them per campaign in App Store Connect only), so most iOS accounts
-- will honestly read 'unknown'.
--
-- Writes go ONLY through record_acquisition(): SECURITY DEFINER, own row
-- (auth.uid()), anonymous sessions refused, every value checked against the
-- shapes below, and a new record replaces the stored one only when its rank is
-- STRICTLY higher (first touch of equal strength wins). There is deliberately NO
-- `grant update (acquisition_*)`: a client cannot set its own source directly.
--
-- Privacy: states only. No URL, referrer string, click id, handoff or referral
-- code, email, amount or merchant ever reaches these columns (the client sends a
-- source from a static list, a campaign id such as 'ng_payday_oct26' or a public
-- creator code, and nothing else).
--
-- Rollback (nothing else depends on these until the views are applied):
--   drop function if exists public.record_acquisition(text, text, text, text, text, timestamptz);
--   drop function if exists public.acquisition_rank(text, text);
--   alter table public.profiles
--     drop column if exists acquisition_source, drop column if exists acquisition_medium,
--     drop column if exists acquisition_campaign, drop column if exists acquisition_method,
--     drop column if exists acquisition_confidence, drop column if exists acquisition_captured_at,
--     drop column if exists acquisition_recorded_at;
-- ═══════════════════════════════════════════════════════════════════════════

begin;

alter table public.profiles
    add column if not exists acquisition_source       text,
    add column if not exists acquisition_medium       text,
    add column if not exists acquisition_campaign     text,
    add column if not exists acquisition_method       text,
    add column if not exists acquisition_confidence   text,
    -- When the device recorded this touch (client clock) and when the server accepted it.
    add column if not exists acquisition_captured_at  timestamptz,
    add column if not exists acquisition_recorded_at  timestamptz;

comment on column public.profiles.acquisition_source is
    'Channel from a static list (tiktok, creator, referral, web_money_check, google_play, ...) or unknown/other. NULL = captured before this existed.';
comment on column public.profiles.acquisition_method is
    'How we know: creator_code | referral_code | web_handoff | play_install_referrer | appsflyer | deep_link | unknown.';
comment on column public.profiles.acquisition_confidence is
    'high | medium | low | unknown. low = a store-organic or AppsFlyer-organic signal, i.e. no tagged touch seen (NOT proof the install was organic).';

alter table public.profiles drop constraint if exists profiles_acquisition_method_check;
alter table public.profiles add constraint profiles_acquisition_method_check check (
    acquisition_method is null or acquisition_method in
        ('play_install_referrer', 'appsflyer', 'deep_link', 'web_handoff', 'creator_code', 'referral_code', 'unknown'));

alter table public.profiles drop constraint if exists profiles_acquisition_confidence_check;
alter table public.profiles add constraint profiles_acquisition_confidence_check check (
    acquisition_confidence is null or acquisition_confidence in ('high', 'medium', 'low', 'unknown'));

alter table public.profiles drop constraint if exists profiles_acquisition_shape_check;
alter table public.profiles add constraint profiles_acquisition_shape_check check (
    (acquisition_source is null or acquisition_source ~ '^[a-z0-9_]{1,32}$')
    and (acquisition_medium is null or acquisition_medium ~ '^[a-z0-9_]{1,32}$')
    -- marketing id (ng_payday_oct26), public creator code (JSMCC), or a touch key (email_d3_trial, friend_request:x)
    and (acquisition_campaign is null or acquisition_campaign ~ '^[A-Za-z0-9_:]{1,40}$')
    -- all or none of source / method / confidence
    and ((acquisition_source is null) = (acquisition_method is null))
    and ((acquisition_source is null) = (acquisition_confidence is null)));

-- ── Evidence strength: confidence first, then how direct the method is. ────
-- MIRRORS lib/installAttribution.ts touchRank(); __tests__/installAttributionMigration.test.ts
-- fails when the two drift.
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
                when 'play_install_referrer' then 3 when 'appsflyer' then 2 when 'deep_link' then 1
                else 0 end)
    end
$function$;

revoke all on function public.acquisition_rank(text, text) from public, anon, authenticated;
grant execute on function public.acquisition_rank(text, text) to service_role;

-- ── The only write path. ──────────────────────────────────────────────────
-- Returns { applied, reason }. Rejected input and "not stronger" are normal
-- answers, not errors, so the client does not retry them forever; only
-- 'no_profile' (the sign-up trigger has not made the row yet) is worth a retry.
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
    -- An anonymous session (web money check, onboarding scan) is not an account:
    -- its id is left behind at sign-up.
    if coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) then
        return jsonb_build_object('applied', false, 'reason', 'anonymous');
    end if;

    if p_method is null or p_method not in
           ('play_install_referrer', 'appsflyer', 'deep_link', 'web_handoff', 'creator_code', 'referral_code', 'unknown')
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
    -- No stored record: any answer, even 'unknown', is written once.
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
        -- A device clock is a hint, never a date in the future.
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
