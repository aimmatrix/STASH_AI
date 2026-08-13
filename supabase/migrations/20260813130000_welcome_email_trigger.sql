-- ============================================================================
-- Migration: welcome email when an address is confirmed
-- ============================================================================
--
-- Welcome email fires when the address is CONFIRMED, not when a row appears. A
-- confirmed address has proven it can receive mail, which makes a welcome
-- bounce close to impossible — the point of the exercise, given 11 undeliverable
-- addresses are already sitting in auth.users.
--
-- "Confirmed" arrives by two different routes, so there are two triggers on one
-- function, mutually exclusive by construction:
--   * OAuth (Apple, Google) — the provider already verified the address, so the
--     row is INSERTed with email_confirmed_at already set. No UPDATE ever
--     follows, so an UPDATE-only trigger misses these users entirely. On this
--     project that is 93 Apple + 77 Google against 68 email/password, i.e. 71%
--     of accounts.
--   * Email/password — handled ONLY by the UPDATE trigger, when the user clicks
--     the confirmation link. The INSERT trigger deliberately ignores them even
--     when the row arrives confirmed, because email confirmation is currently
--     DISABLED on this project and "confirmed at insert" therefore proves
--     nothing about the address.
-- `once: true` on the welcome template in send-account-email is the backstop if
-- those two ever overlap.
--
-- CONSEQUENCE, and it is the intended, safe behaviour: until the owner enables
-- email confirmation in Supabase Auth, email/password signups get NO welcome
-- email at all. A welcome email is not worth a bounce on an address nobody has
-- proven they control, and the checklist already gates enabling confirmations
-- behind the signup-time domain validation that shipped in Task 3. Social
-- signups (171 of 239 accounts) are unaffected and mail immediately.
--
-- Secrets follow the house pattern established by 20260610120000 and
-- 20260702120000: a dedicated low-privilege bearer in system_config_secrets,
-- generated inside the database, with the app.settings.* GUC fallback kept.
-- Deliberately NOT vault — nothing in this schema uses vault, and a trigger on
-- auth.users is the last place to introduce an untested dependency.
--
-- Safe to re-run.
-- ============================================================================

-- Dedicated bearer for the auth.users trigger -> send-account-email hop. The
-- edge function checks it as ACCOUNT_EMAIL_SECRET, so after this migration is
-- applied the same value must be set on the function (owner checklist).
insert into system_config_secrets (name, value)
values ('account_email_secret', encode(gen_random_bytes(32), 'hex'))
on conflict (name) do nothing;

create or replace function public.notify_email_confirmed()
returns trigger
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
    v_base text;
    v_key  text;
begin
    -- Transition guard first, and deliberately before the secret lookups: this
    -- function runs on EVERY auth.users insert, and the overwhelming majority
    -- of events stop here.
    if tg_op = 'INSERT' then
        -- SOCIAL SIGNUPS ONLY. Apple/Google verified the address before it ever
        -- reached us, so mailing it immediately is safe. Checking only
        -- email_confirmed_at would not be enough: with email confirmation
        -- DISABLED in Supabase Auth (its current state — all 239 users show a
        -- confirm delta of ~0.01s, i.e. auto-confirmed at insert), an
        -- email/password row is also confirmed at INSERT, and we would mail a
        -- freshly typed, unverified address. That is the exact bounce this
        -- workstream exists to stop.
        if new.email_confirmed_at is null
           or coalesce(new.raw_app_meta_data ->> 'provider', 'email') = 'email' then
            return new;
        end if;
    elsif tg_op = 'UPDATE' then
        -- Only on the null -> non-null transition.
        if old.email_confirmed_at is not null or new.email_confirmed_at is null then
            return new;
        end if;
    else
        return new;
    end if;

    -- Resolved here rather than in DECLARE so the exception handler below
    -- definitely covers them: a block's EXCEPTION clause does not reliably
    -- catch errors raised while evaluating that same block's variable
    -- defaults. Same lookup, columns and GUC fallback as
    -- 20260702120000_referral_notify.sql.
    v_base := coalesce(
        (select value from system_config_secrets where name = 'supabase_url'),
        current_setting('app.settings.supabase_url', true)
    );
    v_key := coalesce(
        (select value from system_config_secrets where name = 'account_email_secret'),
        current_setting('app.settings.service_role_key', true)
    );

    if v_base is null or v_key is null then
        raise warning 'notify_email_confirmed: url or account_email_secret not configured; skipping welcome email for user %', new.id;
        return new;
    end if;

    perform net.http_post(
        url     := v_base || '/functions/v1/send-account-email',
        headers := jsonb_build_object(
            'Content-Type',  'application/json',
            'Authorization', 'Bearer ' || v_key
        ),
        body    := jsonb_build_object('user_id', new.id, 'template', 'welcome')
    );

    return new;
exception
    -- These triggers sit on auth.users. Any exception escaping here aborts the
    -- statement that created or confirmed the user — i.e. breaks signup or
    -- email confirmation — over a marketing email. The null checks above cover
    -- missing config ROWS, but not a dropped system_config_secrets (42P01) or a
    -- missing pg_net (42883): plpgsql resolves both at run time, not at create
    -- time, so neither is caught by this migration applying cleanly. Swallow
    -- everything. A lost welcome email is recoverable; a user who cannot sign
    -- up or confirm is not.
    when others then
        raise warning 'notify_email_confirmed: welcome email skipped (%): %', sqlstate, sqlerrm;
        return new;
end;
$$;

comment on function public.notify_email_confirmed() is
    'Fires the welcome email once an address is proven live, via pg_net to the '
    'send-account-email edge function. Bound to two triggers on auth.users: '
    'AFTER INSERT (social signups only — provider apple/google, whose address '
    'the provider already verified) and AFTER UPDATE OF email_confirmed_at on '
    'the NULL -> NOT NULL transition (email/password, i.e. the user clicked the '
    'confirmation link). Email/password rows are never mailed from the INSERT '
    'path, because with confirmations disabled they arrive auto-confirmed and '
    'that proves nothing. Never raises: an exception here would abort signup or '
    'confirmation.';

-- Social path: Apple/Google rows are confirmed at insert and never updated.
-- Sorts after on_auth_user_created, which is also AFTER INSERT on auth.users
-- and creates the profiles row (same-timing triggers fire in name order), so
-- the row send-account-email reads full_name from exists by then. Belt and
-- braces anyway: pg_net only dispatches after the transaction commits, and
-- handle_new_user inserts profiles(id) alone — full_name is NULL at signup
-- regardless, which renders as the standard "Hi there,".
drop trigger if exists trg_notify_email_confirmed_insert on auth.users;
create trigger trg_notify_email_confirmed_insert
    after insert on auth.users
    for each row
    execute function public.notify_email_confirmed();

-- Email/password path: confirmed later, by the user clicking the link.
drop trigger if exists trg_notify_email_confirmed on auth.users;
create trigger trg_notify_email_confirmed
    after update of email_confirmed_at on auth.users
    for each row
    execute function public.notify_email_confirmed();
