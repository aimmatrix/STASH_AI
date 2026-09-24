-- ============================================================================
-- lifecycle_messages: email class, provider message id, opens and clicks
-- (UK activation build, W10; STAGED — apply by name through MCP apply_migration,
-- never `supabase db push`)
-- ============================================================================
-- Additive only. Apply this FIRST (BUILD_SPEC §7 step 3), then deploy
-- lifecycle-push, lifecycle-unsubscribe and resend-webhook, then 100450.
--
-- • email_class: 'marketing' | 'transactional' for channel = 'email' rows.
--   _shared/email.ts's 7-day marketing cap counts rows WHERE
--   email_class = 'marketing'. The class is set by the BEFORE INSERT trigger
--   below from the touch key, so rows written by functions that have not been
--   redeployed yet are classified too, and existing rows are backfilled on
--   the first apply only (a re-run skips the backfill, see below).
--   After this, an email row with a NULL class is a lifecycle-push claim that
--   was kept although nothing was sent (suppressed, opted out, unconfirmed):
--   lifecycle-push clears the class so the cap and the metrics skip it.
-- • provider_message_id: Resend's email id, written by _shared/email.ts after a
--   send; resend-webhook matches email.opened / email.clicked events on it.
-- • opened_at / clicked_at: first open / first click (resend-webhook).
--
-- public.lifecycle_message_email_class() MUST return 'transactional' for exactly
-- the keys and prefixes in supabase/functions/_shared/emailPolicy.ts
-- (TRANSACTIONAL_TOUCH_KEYS / TRANSACTIONAL_TOUCH_PREFIXES). The jest suite
-- __tests__/emailPolicy.test.ts fails if one is missing here.
--
-- Live state pulled read-only 2026-09-23 (the rollback reference):
--   columns: id uuid PK default gen_random_uuid(), user_id uuid NOT NULL
--            (FK auth.users ON DELETE CASCADE), touch_key text NOT NULL,
--            channel text NOT NULL CHECK (channel IN ('push','email')),
--            sent_at timestamptz NOT NULL default now()
--   indexes: lifecycle_messages_pkey (id),
--            lifecycle_messages_user_id_touch_key_channel_key UNIQUE (user_id, touch_key, channel),
--            idx_lifecycle_messages_user (user_id)
--   triggers: none. RLS enabled, no policies.
--   email touch keys in use: adhoc_winback_7d:2026-09, adhoc:crash_apology:2026-09,
--     adhoc:update_ios:2026-09, email_d1_setup, email_d14_winback, email_d7_invite,
--     email_welcome, email:subscription_cancelled, email:welcome,
--     finish_signup:2026-09, friend_request:<id>, promo:sep2026_giveaway_teaser,
--     review_ask:app_store_v1, split_bill_invite:<bill>:<participant>,
--     tips:sep2026_three_things
--
-- ROLLBACK:
--   drop trigger if exists trg_lifecycle_messages_classify on public.lifecycle_messages;
--   drop function if exists public.lifecycle_messages_classify();
--   drop function if exists public.lifecycle_message_email_class(text);
--   drop index if exists public.idx_lifecycle_messages_user_channel_sent;
--   drop index if exists public.idx_lifecycle_messages_provider_message_id;
--   alter table public.lifecycle_messages
--     drop constraint if exists lifecycle_messages_email_class_check,
--     drop column if exists email_class, drop column if exists provider_message_id,
--     drop column if exists opened_at, drop column if exists clicked_at;
--   (Redeployed functions keep working without provider_message_id: the gate
--    retries its send log without it. The cap query needs email_class, so a
--    rollback must also roll the email gate back.)
-- ============================================================================

BEGIN;

-- ─── Columns ────────────────────────────────────────────────────────────────
ALTER TABLE public.lifecycle_messages
    ADD COLUMN IF NOT EXISTS email_class text,
    ADD COLUMN IF NOT EXISTS provider_message_id text,
    ADD COLUMN IF NOT EXISTS opened_at timestamptz,
    ADD COLUMN IF NOT EXISTS clicked_at timestamptz;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conrelid = 'public.lifecycle_messages'::regclass
          AND conname = 'lifecycle_messages_email_class_check'
    ) THEN
        ALTER TABLE public.lifecycle_messages
            ADD CONSTRAINT lifecycle_messages_email_class_check
            CHECK (email_class IS NULL OR email_class IN ('marketing', 'transactional'));
    END IF;
END
$$;

-- ─── Classifier (mirror of _shared/emailPolicy.ts) ──────────────────────────
-- starts_with, not LIKE: '_' in a LIKE pattern is a wildcard.
CREATE OR REPLACE FUNCTION public.lifecycle_message_email_class(p_touch_key text)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
    SELECT CASE
        WHEN p_touch_key IN (
                'email:password_changed',
                'email:pro_thanks',
                'email:subscription_cancelled',
                'email:account_deleted'
             )
          OR starts_with(p_touch_key, 'friend_request:')
          OR starts_with(p_touch_key, 'split_bill_invite:')
          OR starts_with(p_touch_key, 'iou_mirror:')
          OR starts_with(p_touch_key, 'adhoc:crash_apology:')
        THEN 'transactional'
        ELSE 'marketing'
    END
$$;

REVOKE ALL ON FUNCTION public.lifecycle_message_email_class(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.lifecycle_message_email_class(text) TO authenticated, service_role;

-- ─── Trigger: classify every new email row that does not carry a class ─────
CREATE OR REPLACE FUNCTION public.lifecycle_messages_classify()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
    IF NEW.channel = 'email' AND NEW.email_class IS NULL THEN
        NEW.email_class := public.lifecycle_message_email_class(NEW.touch_key);
    END IF;
    RETURN NEW;
END
$$;

-- ─── Backfill existing email rows: the FIRST apply only ─────────────────────
-- Runs only while the trigger below does not exist yet. Once the new
-- lifecycle-push is live, a NULL class means "claim kept, nothing sent", and
-- the cap and the effect metric rely on it, so a re-run of this file must
-- never turn those rows back into 'marketing'.
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_trigger
        WHERE tgrelid = 'public.lifecycle_messages'::regclass
          AND tgname = 'trg_lifecycle_messages_classify'
    ) THEN
        UPDATE public.lifecycle_messages
        SET email_class = public.lifecycle_message_email_class(touch_key)
        WHERE channel = 'email'
          AND email_class IS NULL;
    END IF;
END
$$;

DROP TRIGGER IF EXISTS trg_lifecycle_messages_classify ON public.lifecycle_messages;
CREATE TRIGGER trg_lifecycle_messages_classify
    BEFORE INSERT ON public.lifecycle_messages
    FOR EACH ROW
    EXECUTE FUNCTION public.lifecycle_messages_classify();

-- ─── Indexes ────────────────────────────────────────────────────────────────
-- The cap query: user + channel + recent sent_at.
CREATE INDEX IF NOT EXISTS idx_lifecycle_messages_user_channel_sent
    ON public.lifecycle_messages (user_id, channel, sent_at DESC);
-- resend-webhook's open/click lookup.
CREATE INDEX IF NOT EXISTS idx_lifecycle_messages_provider_message_id
    ON public.lifecycle_messages (provider_message_id)
    WHERE provider_message_id IS NOT NULL;

COMMIT;

-- Verify (read-only):
--   select channel, email_class, count(*) from public.lifecycle_messages group by 1, 2 order by 1, 2;
--   -- On 2026-09-23 the same classification, run read-only over the live rows,
--   -- gave email/marketing 764, email/transactional 12 (6 crash_apology,
--   -- 1 subscription_cancelled, 2 friend_request, 3 split_bill_invite) and
--   -- push/NULL 113. Expect those plus whatever was sent since.
