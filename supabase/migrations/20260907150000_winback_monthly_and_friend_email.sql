-- Monthly dormant win-back email + the friend-request email fallback.
--
-- Two independent asks, one migration because they share the email gate:
--
--  1. WIN-BACK: on the 1st of each month, email users who have not opened the
--     app in 30+ days. The email asks ONE question — why did you stop? — and
--     pays for the answer with a month of Pro, granted automatically the moment
--     they submit. Capped at 3 sends per dormancy episode.
--
--  2. FRIEND REQUEST: no schema needed; the edge function reuses this gate.
--
-- Why referral_pro_until is the grant hook: protect_referral_pro_window() is a
-- BEFORE trigger that already derives is_pro / subscription_status /
-- subscription_current_period_end from it, and promo-end-reconcile already
-- knows to preserve it. Setting that ONE column is the whole grant, and it
-- keeps comped users out of the payer count (only a recurring_payments row
-- with source='stash_pro' marks a payer — see the promo segmentation trap).

-- ─── Feedback ledger ────────────────────────────────────────────────────────

create table if not exists public.winback_feedback (
    id            uuid primary key default gen_random_uuid(),
    user_id       uuid not null references auth.users(id) on delete cascade,
    reason        text not null,
    -- Which of the three sends they answered. Tells us whether the ask needs
    -- one nudge or three before anyone replies.
    touch_key     text,
    -- NULL when the answer arrived but no grant was due (already comped inside
    -- the 90-day window). Distinguishes "we owed nothing" from "we failed".
    granted_until timestamptz,
    created_at    timestamptz not null default now()
);

create index if not exists idx_winback_feedback_user on public.winback_feedback(user_id, created_at desc);

alter table public.winback_feedback enable row level security;
-- No policies on purpose: only the service role (which bypasses RLS) writes
-- here, via submit_winback_feedback below. Nothing client-side reads it.

-- ─── Cohort ─────────────────────────────────────────────────────────────────
-- Mirrors get_lifecycle_cohort's shape and consent handling. Differences are
-- deliberate: keyed on dormancy with NO account-age ceiling (the lifecycle
-- ladder stops at 120 days; this one is the long tail), and payers are excluded
-- because "have a free month of Pro" is not an offer you make to a subscriber.

create or replace function public.get_winback_cohort(p_now timestamptz)
returns table(
    user_id       uuid,
    email         text,
    language      text,
    full_name     text,
    nickname      text,
    days_inactive double precision,
    sends_so_far  integer
)
language sql
stable
security definer
set search_path to ''
as $function$
    select
        p.id as user_id,
        u.email::text as email,
        p.language,
        p.full_name,
        p.nickname,
        extract(epoch from (p_now - p.last_active_at)) / 86400.0 as days_inactive,
        (
            select count(*)::int
            from public.lifecycle_messages lm
            where lm.user_id = p.id
              and lm.channel = 'email'
              and lm.touch_key like 'winback\_monthly:%'
        ) as sends_so_far
    from public.profiles p
    join auth.users u on u.id = p.id
    left join public.user_notification_prefs np on np.user_id = p.id
    where p.has_completed_onboarding = true
      and u.email is not null
      -- Marketing consent. The email gate re-checks this; checking here too
      -- keeps the payload small and the intent visible in one place.
      and coalesce(np.notify_lifecycle_email, true) = true
      -- Dormancy requires a REAL signal. NULL last_active_at is an unknown,
      -- not an absence, and must never be read as "they left".
      and p.last_active_at is not null
      and p.last_active_at < p_now - interval '30 days'
      -- Never win-back a paying subscriber.
      and not exists (
          select 1 from public.recurring_payments rp
          where rp.user_id = p.id and rp.source = 'stash_pro'
      )
      -- Never mail a suppressed address; the gate would refuse anyway, but
      -- filtering here keeps the run's counters honest.
      and not exists (
          select 1 from public.email_suppressions es
          where es.email = lower(u.email)
      )
      -- Cap: 3 per dormancy episode. Claims are cleared when they return, so a
      -- later lapse re-arms the ladder from send 1.
      and (
          select count(*)
          from public.lifecycle_messages lm
          where lm.user_id = p.id
            and lm.channel = 'email'
            and lm.touch_key like 'winback\_monthly:%'
      ) < 3;
$function$;

revoke all on function public.get_winback_cohort(timestamptz) from public;

-- ─── Grant ──────────────────────────────────────────────────────────────────

create or replace function public.submit_winback_feedback(
    p_user_id   uuid,
    p_reason    text,
    p_touch_key text default null
)
returns timestamptz
language plpgsql
security definer
set search_path to ''
as $function$
declare
    v_recent_grant timestamptz;
    v_granted_until timestamptz;
begin
    if p_reason is null or length(btrim(p_reason)) = 0 then
        raise exception 'reason required';
    end if;

    -- Re-grant guard. The feedback link is signed but not single-use (a mail
    -- client prefetch, a forward, or a second thought must all be safe), so
    -- the ledger — not the link — decides whether a grant is owed.
    select wf.granted_until into v_recent_grant
    from public.winback_feedback wf
    where wf.user_id = p_user_id
      and wf.granted_until is not null
      and wf.created_at > now() - interval '90 days'
    order by wf.created_at desc
    limit 1;

    if v_recent_grant is null then
        -- greatest() so this can only ever EXTEND access, never cut short a
        -- longer grant the user already holds (referral, promo, paid period).
        update public.profiles
        set referral_pro_until = greatest(coalesce(referral_pro_until, now()), now() + interval '30 days')
        where id = p_user_id
        returning referral_pro_until into v_granted_until;
    end if;

    insert into public.winback_feedback (user_id, reason, touch_key, granted_until)
    values (p_user_id, btrim(p_reason), p_touch_key, v_granted_until);

    return v_granted_until;
end;
$function$;

revoke all on function public.submit_winback_feedback(uuid, text, text) from public;

-- ─── Re-arm on return ───────────────────────────────────────────────────────
-- Extends the existing inactivity-claim sweeper to the win-back ladder, so the
-- cap is per DORMANCY EPISODE rather than per lifetime. Same trigger, one more
-- predicate — replacing the function rather than adding a second trigger keeps
-- the "what gets cleared when a user returns" answer in one place.

create or replace function public.clear_inactivity_claims_on_active()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
begin
    if new.last_active_at is distinct from old.last_active_at then
        delete from public.lifecycle_messages
        where user_id = new.id
          and (
              (channel = 'push'  and touch_key like 'inactive\_%')
              or (channel = 'email' and touch_key like 'winback\_monthly:%')
          );
    end if;
    return null;
end;
$function$;

-- ─── Schedule ───────────────────────────────────────────────────────────────
-- 10:00 UTC on the 1st. Deliberately AFTER promo-end-reconcile-aug2026, which
-- runs 00:05–03:55 on 1 Oct: until that job flips the promo cohort off, every
-- profile is is_pro and "a free month of Pro" would be an offer of something
-- the recipient already has.
--
-- Bearer is the per-function derived value, not the master (see cronAuth.ts).

select cron.unschedule('winback-monthly')
where exists (select 1 from cron.job where jobname = 'winback-monthly');

select cron.schedule(
    'winback-monthly',
    '0 10 1 * *',
    $cron$
    select net.http_post(
        url := 'https://inilmwnucqhxdnznlidt.supabase.co/functions/v1/winback-monthly',
        headers := jsonb_build_object(
            'Content-Type', 'application/json',
            -- cron_bearer() already returns the 'Bearer ' prefix. Concatenating
            -- another one sends `Bearer Bearer <hex>` and every run 401s —
            -- caught here by a dry run, which is the only way to see it: cron
            -- reports 'succeeded' regardless, because net.http_post only queues.
            'Authorization', public.cron_bearer('winback-monthly')
        ),
        body := jsonb_build_object('job','winback-monthly','scheduled_at', now())
    ) as request_id;
    $cron$
);

-- Both new functions are called through PostgREST (supabase.rpc) by the edge
-- functions. Without this the schema cache still has no idea they exist and
-- every call fails PGRST202 until something else happens to reload it.
notify pgrst, 'reload schema';
