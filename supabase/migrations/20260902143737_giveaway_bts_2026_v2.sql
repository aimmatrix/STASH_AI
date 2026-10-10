-- recovered from production schema_migrations on 2026-10-10 UTC
-- project inilmwnucqhxdnznlidt; version 20260902143737; name giveaway_bts_2026_v2; statements array length 1, joined with newlines

-- ============================================================================
-- Back-to-school MacBook Neo giveaway (docs/GIVEAWAY_BTS_2026.md)
-- ============================================================================
-- ADDITIVE ONLY. Ships with giveaway_config.active = 'false' so applying this
-- migration changes nothing user-visible: the transaction trigger short-circuits
-- on the kill switch, the edge function returns {active:false}, and no client
-- role can write any of these tables.
--
-- Mechanics (all tunable in giveaway_config, no build needed):
--   entry            +2  once, when the user picks a colour (giveaway_enter)
--   daily_log        +1  per local calendar day with a user-logged transaction
--   referral_day     +1  to the referrer for each of a referred friend's first
--                        N (5) logged days, capped per referrer
--   adjustment       ±n  founder review only
-- Winner = weighted draw, one ticket per point (giveaway_pick_winner), over
-- entries that are not excluded and meet min_age. Referral points earned from
-- an EXCLUDED friend are voided at read time (giveaway_scores) — no ledger
-- surgery needed when a fake account is caught.
--
-- Scores are written ONLY by this trigger and the service-role RPCs. Clients
-- read their own ledger rows and the harmless columns of their own entry.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1. Config (kill switch + every tunable)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.giveaway_config (
    key        TEXT PRIMARY KEY,
    value      JSONB NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.giveaway_config ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.giveaway_config FROM PUBLIC, anon, authenticated;
DROP POLICY IF EXISTS giveaway_config_select ON public.giveaway_config;
-- Deny-all to every client role, and no policies at all. The client never
-- reads this table: it gets the whole config through the giveaway edge fn
-- (service role), which is also where the shape it can safely see is decided.
-- Readable config would leak the tuning knobs a farmer wants most — the exact
-- risk thresholds — and the kill switch's state before a launch.
-- Every SQL reader is either service_role or SECURITY DEFINER code owned by
-- postgres (the transaction trigger via giveaway_is_live, and the RPCs below),
-- so nothing authenticated needs a grant here.

INSERT INTO public.giveaway_config (key, value) VALUES
    ('active',                  'false'),
    ('starts_at',               '"2026-09-14T00:00:00Z"'),
    ('ends_at',                 '"2026-10-12T00:00:00Z"'),
    ('prize',                   '"MacBook Neo"'),
    ('colours',                 '["silver","blush","indigo","citrus"]'),
    ('entry_points',            '2'),
    ('daily_points',            '1'),
    ('referral_day_points',     '1'),
    ('referral_days',           '5'),
    ('referral_points_cap',     '50'),
    ('min_age',                 '16'),
    ('risk_review_threshold',   '40'),
    ('risk_exclude_threshold',  '70')
ON CONFLICT (key) DO NOTHING;

-- ---------------------------------------------------------------------------
-- 2. Entries — one row per entered user. Risk columns are server-only.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.giveaway_entries (
    user_id             UUID PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
    colour              TEXT NOT NULL CHECK (colour IN ('silver', 'blush', 'indigo', 'citrus')),
    entered_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    tos_accepted_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
    -- Timezone PINNED at first entry and never rewritten (not even on a colour
    -- change). Every day_key in this promo — the trigger's, the adjustment
    -- RPC's, and the edge fn's today_logged — reads it from here, so a user
    -- who flies to Sydney mid-promo cannot silently re-key their days and earn
    -- a second point for one calendar day (or lose one on the way back).
    timezone            TEXT,
    -- computed by the giveaway edge fn (see _shared/giveawayRisk.ts)
    risk_score          INT NOT NULL DEFAULT 0 CHECK (risk_score BETWEEN 0 AND 100),
    risk_level          TEXT NOT NULL DEFAULT 'ok' CHECK (risk_level IN ('ok', 'review', 'excluded')),
    risk_reasons        JSONB NOT NULL DEFAULT '[]'::jsonb,
    risk_computed_at    TIMESTAMPTZ,
    -- founder override; wins over risk_level when set
    review_verdict      TEXT CHECK (review_verdict IN ('clear', 'exclude')),
    reviewed_at         TIMESTAMPTZ,
    review_note         TEXT,
    guardian_consent_at TIMESTAMPTZ,
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_giveaway_entries_risk ON public.giveaway_entries (risk_level, review_verdict);

ALTER TABLE public.giveaway_entries ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.giveaway_entries FROM PUBLIC, anon, authenticated;
-- Column-level SELECT: a user may see WHICH colour they picked and when, never
-- their risk score (shadow exclusion must be invisible).
GRANT SELECT (user_id, colour, entered_at, tos_accepted_at) ON public.giveaway_entries TO authenticated;
DROP POLICY IF EXISTS giveaway_entries_select_own ON public.giveaway_entries;
CREATE POLICY giveaway_entries_select_own ON public.giveaway_entries
    FOR SELECT TO authenticated USING (user_id = auth.uid());
-- No INSERT/UPDATE policies: entry goes through giveaway_enter (service role)
-- so the edge fn can fingerprint the device/IP at the moment of entry.

-- ---------------------------------------------------------------------------
-- 3. Points ledger — append-only
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.giveaway_points_ledger (
    id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id     UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    day_key     TEXT NOT NULL CHECK (day_key ~ '^\d{4}-\d{2}-\d{2}$'),
    source      TEXT NOT NULL CHECK (source IN ('entry', 'daily_log', 'referral_day', 'adjustment')),
    ref_id      UUID,                       -- referral_day: the referred friend
    dedupe_key  TEXT NOT NULL,              -- 'entry' | 'daily:<day>' | 'ref:<friend>:<day>' | 'adj:<uuid>'
    points      INT NOT NULL,               -- negative rows are review reversals
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT giveaway_ledger_dedupe UNIQUE (user_id, dedupe_key)
);
CREATE INDEX IF NOT EXISTS idx_giveaway_ledger_user ON public.giveaway_points_ledger (user_id, source);
CREATE INDEX IF NOT EXISTS idx_giveaway_ledger_ref ON public.giveaway_points_ledger (ref_id) WHERE ref_id IS NOT NULL;

ALTER TABLE public.giveaway_points_ledger ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.giveaway_points_ledger FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.giveaway_points_ledger TO authenticated;
DROP POLICY IF EXISTS giveaway_ledger_select_own ON public.giveaway_points_ledger;
CREATE POLICY giveaway_ledger_select_own ON public.giveaway_points_ledger
    FOR SELECT TO authenticated USING (user_id = auth.uid());

CREATE OR REPLACE FUNCTION public.giveaway_ledger_block_update()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
    RAISE EXCEPTION 'giveaway_points_ledger is append-only; insert an adjustment row instead';
END;
$$;
DROP TRIGGER IF EXISTS trg_giveaway_ledger_block_update ON public.giveaway_points_ledger;
CREATE TRIGGER trg_giveaway_ledger_block_update
    BEFORE UPDATE ON public.giveaway_points_ledger
    FOR EACH ROW EXECUTE FUNCTION public.giveaway_ledger_block_update();

-- ---------------------------------------------------------------------------
-- 4. Device + IP observations — service role only (deny-all RLS)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.giveaway_devices (
    id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id      UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    device_hash  TEXT NOT NULL,             -- sha256 over the stable signals (server-side)
    install_id   TEXT,                      -- keychain-persisted UUID; survives reinstall on iOS
    vendor_id    TEXT,                      -- identifierForVendor / Android ID
    platform     TEXT,
    model        TEXT,
    os_version   TEXT,
    is_physical  BOOLEAN,                   -- false = simulator/emulator
    is_rooted    BOOLEAN,
    locale       TEXT,
    timezone     TEXT,
    app_version  TEXT,
    screen       TEXT,
    first_seen   TIMESTAMPTZ NOT NULL DEFAULT now(),
    last_seen    TIMESTAMPTZ NOT NULL DEFAULT now(),
    seen_count   INT NOT NULL DEFAULT 1,
    CONSTRAINT giveaway_devices_user_device UNIQUE (user_id, device_hash)
);
CREATE INDEX IF NOT EXISTS idx_giveaway_devices_hash ON public.giveaway_devices (device_hash);
CREATE INDEX IF NOT EXISTS idx_giveaway_devices_install ON public.giveaway_devices (install_id) WHERE install_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_giveaway_devices_vendor ON public.giveaway_devices (vendor_id) WHERE vendor_id IS NOT NULL;
ALTER TABLE public.giveaway_devices ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.giveaway_devices FROM PUBLIC, anon, authenticated;

CREATE TABLE IF NOT EXISTS public.giveaway_ips (
    user_id        UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    ip_hash        TEXT NOT NULL,           -- sha256(salt || ip); raw IP is never stored
    ip_prefix_hash TEXT NOT NULL,           -- sha256(salt || /24 or /48)
    first_seen     TIMESTAMPTZ NOT NULL DEFAULT now(),
    last_seen      TIMESTAMPTZ NOT NULL DEFAULT now(),
    seen_count     INT NOT NULL DEFAULT 1,
    PRIMARY KEY (user_id, ip_hash)
);
CREATE INDEX IF NOT EXISTS idx_giveaway_ips_hash ON public.giveaway_ips (ip_hash);
CREATE INDEX IF NOT EXISTS idx_giveaway_ips_prefix ON public.giveaway_ips (ip_prefix_hash);
ALTER TABLE public.giveaway_ips ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.giveaway_ips FROM PUBLIC, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 5. Helpers
-- ---------------------------------------------------------------------------
-- Local calendar day for a user. Falls back to Europe/London on a bad tz.
CREATE OR REPLACE FUNCTION public.giveaway_day_key(p_at TIMESTAMPTZ, p_tz TEXT)
RETURNS TEXT LANGUAGE plpgsql STABLE SET search_path = '' AS $$
BEGIN
    RETURN to_char((p_at AT TIME ZONE COALESCE(NULLIF(p_tz, ''), 'Europe/London'))::date, 'YYYY-MM-DD');
EXCEPTION WHEN OTHERS THEN
    RETURN to_char((p_at AT TIME ZONE 'Europe/London')::date, 'YYYY-MM-DD');
END;
$$;
REVOKE ALL ON FUNCTION public.giveaway_day_key(TIMESTAMPTZ, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.giveaway_day_key(TIMESTAMPTZ, TEXT) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.giveaway_cfg_int(p_key TEXT, p_default INT)
RETURNS INT LANGUAGE sql STABLE SET search_path = '' AS $$
    SELECT COALESCE((SELECT (value)::int FROM public.giveaway_config WHERE key = p_key), p_default);
$$;
REVOKE ALL ON FUNCTION public.giveaway_cfg_int(TEXT, INT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.giveaway_cfg_int(TEXT, INT) TO service_role;

-- Is the giveaway switched on AND is `p_at` inside the earning window?
CREATE OR REPLACE FUNCTION public.giveaway_is_live(p_at TIMESTAMPTZ DEFAULT now())
RETURNS BOOLEAN LANGUAGE sql STABLE SET search_path = '' AS $$
    SELECT COALESCE((SELECT value = 'true'::jsonb FROM public.giveaway_config WHERE key = 'active'), false)
       AND p_at >= COALESCE((SELECT (value #>> '{}')::timestamptz FROM public.giveaway_config WHERE key = 'starts_at'), 'infinity'::timestamptz)
       AND p_at <  COALESCE((SELECT (value #>> '{}')::timestamptz FROM public.giveaway_config WHERE key = 'ends_at'), '-infinity'::timestamptz);
$$;
-- SECURITY INVOKER on purpose, and NOT granted to authenticated: its only
-- caller is giveaway_on_transaction_insert, a SECURITY DEFINER trigger owned by
-- postgres, so the config read inside it happens as postgres. If a client path
-- ever needs this, give it SECURITY DEFINER rather than re-granting SELECT on
-- giveaway_config to authenticated.
REVOKE ALL ON FUNCTION public.giveaway_is_live(TIMESTAMPTZ) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.giveaway_is_live(TIMESTAMPTZ) TO service_role;

-- ---------------------------------------------------------------------------
-- 6. Effective scores (service role only). Voids referral credit earned from
--    excluded friends and marks entries that cannot win.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE VIEW public.giveaway_scores AS
WITH eff AS (
    SELECT e.user_id, e.colour, e.entered_at, e.risk_score,
           CASE
               WHEN e.review_verdict = 'exclude' THEN 'excluded'
               WHEN e.review_verdict = 'clear'   THEN 'ok'
               ELSE e.risk_level
           END AS effective_level
    FROM public.giveaway_entries e
),
excluded AS (
    SELECT user_id FROM eff WHERE effective_level = 'excluded'
),
led AS (
    SELECT l.user_id,
           SUM(l.points) FILTER (WHERE l.source = 'entry')        AS entry_points,
           SUM(l.points) FILTER (WHERE l.source = 'daily_log')    AS daily_points,
           SUM(l.points) FILTER (WHERE l.source = 'adjustment')   AS adjustment_points,
           SUM(l.points) FILTER (WHERE l.source = 'referral_day'
                                   AND NOT EXISTS (SELECT 1 FROM excluded x WHERE x.user_id = l.ref_id)) AS referral_points,
           SUM(l.points) FILTER (WHERE l.source = 'referral_day'
                                   AND EXISTS (SELECT 1 FROM excluded x WHERE x.user_id = l.ref_id))     AS voided_referral_points,
           COUNT(DISTINCT l.ref_id) FILTER (WHERE l.source = 'referral_day'
                                   AND NOT EXISTS (SELECT 1 FROM excluded x WHERE x.user_id = l.ref_id)) AS friends_credited
    FROM public.giveaway_points_ledger l
    GROUP BY l.user_id
)
SELECT eff.user_id,
       eff.colour,
       eff.entered_at,
       eff.effective_level,
       eff.risk_score,
       p.age,
       -- Age policy: a KNOWN age below min_age cannot win. NULL — or the 0 /
       -- negative an onboarding quirk leaves behind — is UNKNOWN, not
       -- underage: those entries stay eligible and the age is proven from the
       -- winner dossier before the prize ships. Treating unknown as underage
       -- would silently void real students; treating it as verified would put
       -- a 14-year-old in the draw, which is why the dossier check is
       -- mandatory rather than advisory.
       (eff.effective_level <> 'excluded'
        AND (p.age IS NULL OR p.age <= 0 OR p.age >= public.giveaway_cfg_int('min_age', 16))) AS eligible,
       COALESCE(led.entry_points, 0)::int        AS entry_points,
       COALESCE(led.daily_points, 0)::int        AS daily_points,
       COALESCE(led.referral_points, 0)::int     AS referral_points,
       COALESCE(led.voided_referral_points, 0)::int AS voided_referral_points,
       COALESCE(led.adjustment_points, 0)::int   AS adjustment_points,
       COALESCE(led.friends_credited, 0)::int    AS friends_credited,
       GREATEST(COALESCE(led.entry_points, 0) + COALESCE(led.daily_points, 0)
              + COALESCE(led.referral_points, 0) + COALESCE(led.adjustment_points, 0), 0)::int AS points
FROM eff
JOIN public.profiles p ON p.id = eff.user_id
LEFT JOIN led ON led.user_id = eff.user_id;

REVOKE ALL ON public.giveaway_scores FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.giveaway_scores TO service_role;

-- ---------------------------------------------------------------------------
-- 7. Daily point + referral credit, from the transaction insert itself.
--    Source-agnostic on purpose: every client logging path (quick add, sheet,
--    scan, offline replay) is one INSERT, so nothing needs wiring client-side.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.giveaway_on_transaction_insert()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = 'public', 'pg_temp' AS $$
DECLARE
    v_actor        uuid := auth.uid();
    v_tz           text;
    v_day          text;
    v_referrer     uuid;
    v_ref_granted  timestamptz;
    v_start        timestamptz;
    v_referee_days int;
    v_ref_earned   int;
BEGIN
    -- TWO independent subtransactions on purpose. A BEGIN/EXCEPTION block is a
    -- savepoint: anything that raises inside it rolls the block back. With one
    -- block, a referral-credit failure (a referrer whose row is being reviewed,
    -- a cap read that deadlocks, anything) would ALSO undo the referee's own
    -- daily point — punishing the honest user for their referrer's problem.
    -- Splitting them means the referee's point is committed before the referral
    -- is even attempted.

    -- ── Block 1: the logger's own daily point ───────────────────────────────
    BEGIN
        -- Same exclusions as the balance trigger: backfilled statements,
        -- internal transfers and goal moves are not "logging today's spend".
        IF COALESCE(NEW.source, 'manual') = 'statement_import' THEN RETURN NEW; END IF;
        IF COALESCE(NEW.type, 'expense') = 'transfer' THEN RETURN NEW; END IF;
        IF COALESCE(NEW.category, '') = 'Goal' OR COALESCE(NEW.amount, 0) = 0 THEN RETURN NEW; END IF;
        -- Only the user's own client session earns — server-side syncs
        -- (auth.uid() IS NULL) and cross-user writes never do.
        IF v_actor IS NULL OR v_actor <> NEW.user_id THEN RETURN NEW; END IF;

        IF NOT public.giveaway_is_live(now()) THEN RETURN NEW; END IF;

        -- Day key from the timezone PINNED on the entry, not the live profile:
        -- see giveaway_entries.timezone. Falls back to the profile for a row
        -- entered before the pin existed, then to Europe/London in day_key.
        SELECT ge.timezone INTO v_tz
          FROM public.giveaway_entries ge WHERE ge.user_id = NEW.user_id;
        IF NOT FOUND THEN RETURN NEW; END IF;   -- not entered
        IF COALESCE(v_tz, '') = '' THEN
            SELECT p.timezone INTO v_tz FROM public.profiles p WHERE p.id = NEW.user_id;
        END IF;
        v_day := public.giveaway_day_key(now(), v_tz);

        INSERT INTO public.giveaway_points_ledger (user_id, day_key, source, dedupe_key, points)
        VALUES (NEW.user_id, v_day, 'daily_log', 'daily:' || v_day, public.giveaway_cfg_int('daily_points', 1))
        ON CONFLICT (user_id, dedupe_key) DO NOTHING;
        IF NOT FOUND THEN RETURN NEW; END IF;   -- already earned today
    EXCEPTION WHEN OTHERS THEN
        -- Never let the giveaway break a user's transaction.
        RAISE WARNING 'giveaway daily point skipped for %: %', NEW.user_id, SQLERRM;
        RETURN NEW;
    END;

    -- ── Block 2: referral credit to the REFERRER ────────────────────────────
    BEGIN
        -- The referrer earns for each of this friend's first N logged days,
        -- only for friends referred during the giveaway.
        SELECT referred_by, referral_reward_granted_at INTO v_referrer, v_ref_granted
          FROM public.profiles WHERE id = NEW.user_id;
        IF v_referrer IS NULL OR v_ref_granted IS NULL THEN RETURN NEW; END IF;
        SELECT (value #>> '{}')::timestamptz INTO v_start FROM public.giveaway_config WHERE key = 'starts_at';
        IF v_start IS NULL OR v_ref_granted < v_start THEN RETURN NEW; END IF;
        IF NOT EXISTS (SELECT 1 FROM public.giveaway_entries WHERE user_id = v_referrer) THEN RETURN NEW; END IF;

        SELECT COUNT(*) INTO v_referee_days FROM public.giveaway_points_ledger
         WHERE user_id = NEW.user_id AND source = 'daily_log';
        IF v_referee_days > public.giveaway_cfg_int('referral_days', 5) THEN RETURN NEW; END IF;

        SELECT COALESCE(SUM(points), 0) INTO v_ref_earned FROM public.giveaway_points_ledger
         WHERE user_id = v_referrer AND source = 'referral_day';
        IF v_ref_earned >= public.giveaway_cfg_int('referral_points_cap', 50) THEN RETURN NEW; END IF;

        INSERT INTO public.giveaway_points_ledger (user_id, day_key, source, ref_id, dedupe_key, points)
        VALUES (v_referrer, v_day, 'referral_day', NEW.user_id,
                'ref:' || NEW.user_id::text || ':' || v_day,
                public.giveaway_cfg_int('referral_day_points', 1))
        ON CONFLICT (user_id, dedupe_key) DO NOTHING;
    EXCEPTION WHEN OTHERS THEN
        -- Rolls back ONLY this block; the daily point above stands.
        RAISE WARNING 'giveaway referral credit skipped for %: %', NEW.user_id, SQLERRM;
    END;

    RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.giveaway_on_transaction_insert() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_giveaway_on_transaction_insert ON public.transactions;
CREATE TRIGGER trg_giveaway_on_transaction_insert
    AFTER INSERT ON public.transactions
    FOR EACH ROW EXECUTE FUNCTION public.giveaway_on_transaction_insert();

-- ---------------------------------------------------------------------------
-- 8. Entry (service role; called by the giveaway edge fn after fingerprinting)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.giveaway_enter(p_user_id UUID, p_colour TEXT)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = 'public', 'pg_temp' AS $$
DECLARE
    v_active   boolean;
    v_colours  jsonb;
    v_new      boolean;
    v_tz       text;
    v_entry_tz text;
    v_ends     timestamptz;
    v_age      int;
    v_min_age  int;
BEGIN
    IF p_user_id IS NULL THEN RETURN jsonb_build_object('ok', false, 'status', 'unauthenticated'); END IF;
    SELECT value = 'true'::jsonb INTO v_active FROM public.giveaway_config WHERE key = 'active';
    IF NOT COALESCE(v_active, false) THEN RETURN jsonb_build_object('ok', false, 'status', 'inactive'); END IF;

    -- Entry BEFORE starts_at is deliberately allowed (that is the pre-launch
    -- teaser: pick a colour now, points accrue when the window opens). Entry
    -- AFTER ends_at is not: the draw runs on a frozen field, and a late entry
    -- would either add a ticket to a closed promo or, worse, silently take an
    -- entry fee of nothing and leave the user thinking they are in it.
    SELECT (value #>> '{}')::timestamptz INTO v_ends FROM public.giveaway_config WHERE key = 'ends_at';
    IF v_ends IS NOT NULL AND now() >= v_ends THEN
        RETURN jsonb_build_object('ok', false, 'status', 'closed');
    END IF;

    SELECT value INTO v_colours FROM public.giveaway_config WHERE key = 'colours';
    IF v_colours IS NULL OR NOT (v_colours ? p_colour) THEN
        RETURN jsonb_build_object('ok', false, 'status', 'invalid_colour');
    END IF;

    SELECT p.timezone, p.age INTO v_tz, v_age FROM public.profiles p WHERE p.id = p_user_id;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('ok', false, 'status', 'profile_pending');
    END IF;

    -- Age gate, mirroring giveaway_scores.eligible. A KNOWN age under min_age
    -- is refused at the door rather than shadow-voided later — letting a
    -- 14-year-old collect points for a prize they can never claim is the
    -- unkind version. An age of NULL or <= 0 is UNKNOWN (an onboarding quirk
    -- writes 0), so they enter and prove it from the winner dossier at claim.
    v_min_age := public.giveaway_cfg_int('min_age', 16);
    IF v_age IS NOT NULL AND v_age > 0 AND v_age < v_min_age THEN
        RETURN jsonb_build_object('ok', false, 'status', 'underage');
    END IF;

    -- timezone is written on INSERT only; the DO UPDATE deliberately leaves it
    -- alone so a colour change never re-keys the user's days (M8).
    INSERT INTO public.giveaway_entries AS ge (user_id, colour, timezone)
    VALUES (p_user_id, p_colour, v_tz)
    ON CONFLICT (user_id) DO UPDATE SET colour = EXCLUDED.colour, updated_at = now()
    RETURNING (ge.xmax = 0), ge.timezone INTO v_new, v_entry_tz;

    INSERT INTO public.giveaway_points_ledger (user_id, day_key, source, dedupe_key, points)
    VALUES (p_user_id, public.giveaway_day_key(now(), COALESCE(NULLIF(v_entry_tz, ''), v_tz)),
            'entry', 'entry', public.giveaway_cfg_int('entry_points', 2))
    ON CONFLICT (user_id, dedupe_key) DO NOTHING;

    RETURN jsonb_build_object('ok', true, 'status', CASE WHEN v_new THEN 'entered' ELSE 'updated' END, 'colour', p_colour);
END;
$$;
REVOKE ALL ON FUNCTION public.giveaway_enter(UUID, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.giveaway_enter(UUID, TEXT) TO service_role;

-- ---------------------------------------------------------------------------
-- 9. Founder review (service role; giveaway edge fn gates on ADMIN_USER_IDS)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.giveaway_review_resolve(p_user_id UUID, p_verdict TEXT, p_note TEXT DEFAULT NULL)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = 'public', 'pg_temp' AS $$
BEGIN
    IF p_verdict NOT IN ('clear', 'exclude') THEN
        RETURN jsonb_build_object('ok', false, 'status', 'invalid_verdict');
    END IF;
    UPDATE public.giveaway_entries
       SET review_verdict = p_verdict,
           reviewed_at    = now(),
           review_note    = p_note,
           updated_at     = now()
     WHERE user_id = p_user_id;
    IF NOT FOUND THEN RETURN jsonb_build_object('ok', false, 'status', 'not_entered'); END IF;
    RETURN jsonb_build_object('ok', true, 'status', p_verdict);
END;
$$;
REVOKE ALL ON FUNCTION public.giveaway_review_resolve(UUID, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.giveaway_review_resolve(UUID, TEXT, TEXT) TO service_role;

-- ---------------------------------------------------------------------------
-- 10. Weighted draw — deterministic for a published seed, so the pick can be
--     re-run by anyone with the seed and the frozen scores (auditable).
--     Every point is one ticket. Read-only: writes nothing.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.giveaway_pick_winner(p_seed TEXT)
RETURNS JSONB LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = 'public', 'pg_temp' AS $$
DECLARE
    v_total   bigint;
    v_ticket  bigint;
    v_winner  uuid;
    v_points  int;
    v_entries int;
BEGIN
    IF COALESCE(p_seed, '') = '' THEN RETURN jsonb_build_object('ok', false, 'status', 'seed_required'); END IF;

    SELECT COALESCE(SUM(points), 0), COUNT(*) INTO v_total, v_entries
      FROM public.giveaway_scores WHERE eligible AND points > 0;
    IF v_total <= 0 THEN RETURN jsonb_build_object('ok', false, 'status', 'no_tickets'); END IF;

    -- 48 bits of the seed's sha256, modulo the ticket count → 0-based ticket.
    v_ticket := (('x' || substr(encode(extensions.digest(p_seed, 'sha256'), 'hex'), 1, 12))::bit(48)::bigint) % v_total;

    SELECT user_id, points INTO v_winner, v_points
      FROM (
          SELECT user_id, points,
                 SUM(points) OVER (ORDER BY user_id) AS cum
            FROM public.giveaway_scores
           WHERE eligible AND points > 0
      ) t
     WHERE cum > v_ticket
     ORDER BY cum
     LIMIT 1;

    RETURN jsonb_build_object(
        'ok', true, 'status', 'picked',
        'seed', p_seed, 'ticket', v_ticket, 'total_tickets', v_total,
        'eligible_entries', v_entries, 'winner_user_id', v_winner, 'winner_points', v_points
    );
END;
$$;
REVOKE ALL ON FUNCTION public.giveaway_pick_winner(TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.giveaway_pick_winner(TEXT) TO service_role;

-- ---------------------------------------------------------------------------
-- 11. Risk signals for one user — ONE round trip for the whole fraud picture.
--     The edge fn (_shared/giveawayRisk.ts) does the judging; this only counts.
--     Keys are snake_case and match the RiskSignals interface exactly, except
--     that the disposable-domain list lives in TS (a list is not a query), so
--     the raw email_domain / email_local come back instead of a verdict.
--
--     Everything "shared" here counts OTHER users only, and only users who
--     have actually ENTERED — an unentered account sharing a phone is a family
--     member, not a competitor for the prize.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.giveaway_signals(p_user_id UUID)
RETURNS JSONB LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = 'public', 'pg_temp' AS $$
DECLARE
    v_start       timestamptz;
    v_created_at  timestamptz;
    v_entered_at  timestamptz;
    v_referrer    uuid;
    v_email       text;
    v_local       text;
    v_domain      text;
    v_base_local  text;
    v_plus        boolean := false;
    v_shared_dev  int := 0;
    v_dev_ref     boolean := false;
    v_ip_ref      boolean := false;
    v_ip_max      int := 0;
    v_prefix_max  int := 0;
    v_is_physical boolean;
    v_is_rooted   boolean;
    v_base_shared int := 0;
    v_first_log   timestamptz;
    v_logged_days int := 0;
    v_distinct    int := 0;
    v_max_amount  numeric;
    v_ref_total   int := 0;
    v_ref_flagged int := 0;
BEGIN
    IF p_user_id IS NULL THEN RETURN '{}'::jsonb; END IF;

    SELECT (value #>> '{}')::timestamptz INTO v_start FROM public.giveaway_config WHERE key = 'starts_at';
    SELECT created_at, referred_by INTO v_created_at, v_referrer FROM public.profiles WHERE id = p_user_id;
    SELECT entered_at INTO v_entered_at FROM public.giveaway_entries WHERE user_id = p_user_id;
    SELECT lower(email) INTO v_email FROM auth.users WHERE id = p_user_id;

    -- Email base: strip a +tag, and for Google (which ignores dots) strip dots
    -- too, so a farm of aliases collapses onto one base. Mirrors emailBase().
    IF COALESCE(v_email, '') <> '' AND position('@' in v_email) > 0 THEN
        v_local  := split_part(v_email, '@', 1);
        v_domain := split_part(v_email, '@', 2);
        v_plus   := position('+' in v_local) > 0;
        v_base_local := split_part(v_local, '+', 1);
        IF v_domain IN ('gmail.com', 'googlemail.com') THEN
            v_base_local := replace(v_base_local, '.', '');
        END IF;

        SELECT count(*) INTO v_base_shared
          FROM public.giveaway_entries ge
          JOIN auth.users u ON u.id = ge.user_id
         WHERE ge.user_id <> p_user_id
           AND COALESCE(u.email, '') <> ''
           AND (CASE WHEN split_part(lower(u.email), '@', 2) IN ('gmail.com', 'googlemail.com')
                     THEN replace(split_part(split_part(lower(u.email), '@', 1), '+', 1), '.', '')
                     ELSE split_part(split_part(lower(u.email), '@', 1), '+', 1)
                END) = v_base_local
           AND split_part(lower(u.email), '@', 2) = v_domain;
    END IF;

    -- Devices: CROSS-USER overlap is driven by install_id and vendor_id only.
    --
    -- device_hash is deliberately NOT a cross-user key on its own. The edge fn
    -- salts the hash with the user_id whenever there is no hardware id (see
    -- deviceHashOf), because the remaining inputs — platform, model, OS major,
    -- screen — are identical for every owner of a popular handset, and a bare
    -- hash match would have handed thousands of unrelated students a 45-point
    -- `shared_device` reason. The equality is kept only on the branch where an
    -- install_id exists, where the hash IS device-specific; that branch is
    -- redundant with the install_id test by construction, and stays as a belt
    -- for hashes written by an older build.
    -- install_id survives a delete+reinstall on iOS, so it is the one a farmer
    -- cannot cheaply reset.
    SELECT count(DISTINCT d2.user_id) INTO v_shared_dev
      FROM public.giveaway_devices d2
     WHERE d2.user_id <> p_user_id
       AND EXISTS (SELECT 1 FROM public.giveaway_entries x WHERE x.user_id = d2.user_id)
       AND EXISTS (
           SELECT 1 FROM public.giveaway_devices d1
            WHERE d1.user_id = p_user_id
              AND ((d1.install_id IS NOT NULL AND d1.install_id = d2.install_id)
                OR (d1.vendor_id IS NOT NULL AND d1.vendor_id = d2.vendor_id)
                OR (d1.install_id IS NOT NULL AND d1.device_hash = d2.device_hash)));

    IF v_referrer IS NOT NULL THEN
        SELECT EXISTS (
            SELECT 1
              FROM public.giveaway_devices d1
              JOIN public.giveaway_devices d2 ON d2.user_id = v_referrer
             WHERE d1.user_id = p_user_id
               AND ((d1.install_id IS NOT NULL AND d1.install_id = d2.install_id)
                 OR (d1.vendor_id IS NOT NULL AND d1.vendor_id = d2.vendor_id)
                 OR (d1.install_id IS NOT NULL AND d1.device_hash = d2.device_hash))
        ) INTO v_dev_ref;

        SELECT EXISTS (
            SELECT 1
              FROM public.giveaway_ips i1
              JOIN public.giveaway_ips i2 ON i2.ip_hash = i1.ip_hash AND i2.user_id = v_referrer
             WHERE i1.user_id = p_user_id
        ) INTO v_ip_ref;
    END IF;

    -- Worst single IP / network this user has been seen on.
    SELECT COALESCE(max(c.n), 0) INTO v_ip_max
      FROM public.giveaway_ips i1
      CROSS JOIN LATERAL (
          SELECT count(DISTINCT i2.user_id) AS n
            FROM public.giveaway_ips i2
            JOIN public.giveaway_entries x ON x.user_id = i2.user_id
           WHERE i2.ip_hash = i1.ip_hash AND i2.user_id <> p_user_id
      ) c
     WHERE i1.user_id = p_user_id;

    SELECT COALESCE(max(c.n), 0) INTO v_prefix_max
      FROM public.giveaway_ips i1
      CROSS JOIN LATERAL (
          SELECT count(DISTINCT i2.user_id) AS n
            FROM public.giveaway_ips i2
            JOIN public.giveaway_entries x ON x.user_id = i2.user_id
           WHERE i2.ip_prefix_hash = i1.ip_prefix_hash AND i2.user_id <> p_user_id
      ) c
     WHERE i1.user_id = p_user_id;

    -- Most recent device wins: a farmer who moved from a simulator to a real
    -- phone is scored on what they are using now.
    SELECT d.is_physical, d.is_rooted INTO v_is_physical, v_is_rooted
      FROM public.giveaway_devices d
     WHERE d.user_id = p_user_id
     ORDER BY d.last_seen DESC
     LIMIT 1;

    SELECT min(created_at), count(*) INTO v_first_log, v_logged_days
      FROM public.giveaway_points_ledger
     WHERE user_id = p_user_id AND source = 'daily_log';

    -- Amount shape, over the same rows the daily trigger would have counted.
    -- ALL FOUR trigger exclusions are mirrored here: miss one and the shape
    -- signal is computed over rows that never earned a point — a user whose
    -- goal transfers happen to be identical would look like a token farmer.
    SELECT count(DISTINCT round(abs(t.amount)::numeric, 2)), max(abs(t.amount))
      INTO v_distinct, v_max_amount
      FROM public.transactions t
     WHERE t.user_id = p_user_id
       AND (v_start IS NULL OR t.created_at >= v_start)
       AND COALESCE(t.source, 'manual') <> 'statement_import'
       AND COALESCE(t.type, 'expense') <> 'transfer'
       AND COALESCE(t.category, '') <> 'Goal'
       AND COALESCE(t.amount, 0) <> 0;

    -- Ring signal: this user AS A REFERRER.
    SELECT count(*) INTO v_ref_total
      FROM public.profiles p
     WHERE p.referred_by = p_user_id
       AND p.referral_reward_granted_at IS NOT NULL
       AND (v_start IS NULL OR p.referral_reward_granted_at >= v_start);

    SELECT count(*) INTO v_ref_flagged
      FROM public.profiles p
      JOIN public.giveaway_entries ge ON ge.user_id = p.id
     WHERE p.referred_by = p_user_id
       AND p.referral_reward_granted_at IS NOT NULL
       AND (v_start IS NULL OR p.referral_reward_granted_at >= v_start)
       AND (ge.risk_level IN ('review', 'excluded') OR ge.review_verdict = 'exclude');

    RETURN jsonb_build_object(
        'shared_device_users',         COALESCE(v_shared_dev, 0),
        'shared_device_with_referrer', COALESCE(v_dev_ref, false),
        'shared_ip_with_referrer',     COALESCE(v_ip_ref, false),
        'shared_ip_users_max',         COALESCE(v_ip_max, 0),
        'shared_prefix_users_max',     COALESCE(v_prefix_max, 0),
        'is_physical',                 v_is_physical,
        'is_rooted',                   v_is_rooted,
        'email_domain',                v_domain,
        'email_local',                 v_local,
        'email_plus_addressed',        COALESCE(v_plus, false),
        'email_base_shared_users',     COALESCE(v_base_shared, 0),
        'referred',                    (v_referrer IS NOT NULL),
        'minutes_signup_to_entry',
            CASE WHEN v_entered_at IS NULL OR v_created_at IS NULL THEN NULL
                 ELSE round(EXTRACT(EPOCH FROM (v_entered_at - v_created_at))::numeric / 60.0, 2) END,
        'minutes_signup_to_first_log',
            CASE WHEN v_first_log IS NULL OR v_created_at IS NULL THEN NULL
                 ELSE round(EXTRACT(EPOCH FROM (v_first_log - v_created_at))::numeric / 60.0, 2) END,
        'logged_days',                 COALESCE(v_logged_days, 0),
        'distinct_amounts',            COALESCE(v_distinct, 0),
        'max_abs_amount',              v_max_amount,
        'referees_total',              COALESCE(v_ref_total, 0),
        'referees_flagged',            COALESCE(v_ref_flagged, 0)
    );
END;
$$;
REVOKE ALL ON FUNCTION public.giveaway_signals(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.giveaway_signals(UUID) TO service_role;

-- ---------------------------------------------------------------------------
-- 12. Founder review queue. p_level filters what needs a DECISION:
--       'review' / 'excluded' → that computed level, verdict not yet given
--       'ok'                  → computed-clean entries
--       'all'                 → everything
--     `counts` is always over the EFFECTIVE level (a founder verdict wins), so
--     the header numbers match what the draw will actually do.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.giveaway_review_queue(p_level TEXT DEFAULT 'review')
RETURNS JSONB LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = 'public', 'pg_temp' AS $$
DECLARE
    v_level  text := COALESCE(p_level, 'review');
    v_items  jsonb;
    v_counts jsonb;
BEGIN
    IF v_level NOT IN ('review', 'excluded', 'ok', 'all') THEN v_level := 'review'; END IF;

    SELECT COALESCE(jsonb_agg(to_jsonb(q) ORDER BY q.risk_score DESC, q.entered_at ASC), '[]'::jsonb)
      INTO v_items
      FROM (
        SELECT e.user_id,
               p.username,
               p.full_name,
               NULLIF(split_part(lower(COALESCE(u.email, '')), '@', 2), '') AS email_domain,
               p.age,
               p.created_at,
               e.entered_at,
               e.colour,
               e.risk_score,
               e.risk_level,
               e.risk_reasons,
               e.risk_computed_at,   -- NULL = never scored, not "clean"
               e.review_verdict,
               e.reviewed_at,
               e.review_note,
               COALESCE(sc.points, 0)::int           AS points,
               COALESCE(sc.referral_points, 0)::int  AS referral_points,
               COALESCE(sc.friends_credited, 0)::int AS friends_credited,
               rp.username                           AS referred_by_username,
               (SELECT count(*)::int FROM public.giveaway_devices d WHERE d.user_id = e.user_id) AS devices,
               (SELECT count(DISTINCT d2.user_id)::int
                  FROM public.giveaway_devices d2
                 WHERE d2.user_id <> e.user_id
                   AND EXISTS (SELECT 1 FROM public.giveaway_entries x WHERE x.user_id = d2.user_id)
                   AND EXISTS (
                       -- Same guard as giveaway_signals: a device_hash with no
                       -- install_id behind it is a model fingerprint, not a
                       -- device, so it never links two accounts on its own.
                       SELECT 1 FROM public.giveaway_devices d1
                        WHERE d1.user_id = e.user_id
                          AND ((d1.install_id IS NOT NULL AND d1.install_id = d2.install_id)
                            OR (d1.vendor_id IS NOT NULL AND d1.vendor_id = d2.vendor_id)
                            OR (d1.install_id IS NOT NULL AND d1.device_hash = d2.device_hash)))
               ) AS shared_device_users,
               COALESCE((
                   SELECT max(c.n)::int
                     FROM public.giveaway_ips i1
                     CROSS JOIN LATERAL (
                         SELECT count(DISTINCT i2.user_id) AS n
                           FROM public.giveaway_ips i2
                           JOIN public.giveaway_entries x ON x.user_id = i2.user_id
                          WHERE i2.ip_hash = i1.ip_hash AND i2.user_id <> e.user_id
                     ) c
                    WHERE i1.user_id = e.user_id
               ), 0) AS shared_ip_users
          FROM public.giveaway_entries e
          JOIN public.profiles p ON p.id = e.user_id
          LEFT JOIN auth.users u ON u.id = e.user_id
          LEFT JOIN public.profiles rp ON rp.id = p.referred_by
          LEFT JOIN public.giveaway_scores sc ON sc.user_id = e.user_id
         WHERE (v_level = 'all')
            -- 'review' is "needs a human", which includes NEVER SCORED. A row
            -- with risk_computed_at IS NULL carries the table default 'ok'
            -- while nothing has actually looked at it — a quiet entrant who
            -- never reopened the app would otherwise sail into the draw
            -- unexamined, wearing a clean level it did not earn. Run the admin
            -- `recompute` sweep first; whatever is still NULL after it is a
            -- scoring failure and belongs in front of the founder.
            OR (v_level = 'review'   AND e.review_verdict IS NULL
                                     AND (e.risk_level = 'review' OR e.risk_computed_at IS NULL))
            OR (v_level = 'excluded' AND e.risk_level = 'excluded' AND e.review_verdict IS NULL)
            OR (v_level = 'ok'       AND e.risk_level = 'ok')
         ORDER BY e.risk_score DESC, e.entered_at ASC
         LIMIT 100
      ) q;

    SELECT jsonb_build_object(
               'ok',       count(*) FILTER (WHERE t.lvl = 'ok'),
               'review',   count(*) FILTER (WHERE t.lvl = 'review'),
               'excluded', count(*) FILTER (WHERE t.lvl = 'excluded'))
      INTO v_counts
      FROM (
        SELECT CASE
                   WHEN e.review_verdict = 'exclude' THEN 'excluded'
                   WHEN e.review_verdict = 'clear'   THEN 'ok'
                   ELSE e.risk_level
               END AS lvl
          FROM public.giveaway_entries e
      ) t;

    RETURN jsonb_build_object('items', v_items, 'counts', v_counts);
END;
$$;
REVOKE ALL ON FUNCTION public.giveaway_review_queue(TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.giveaway_review_queue(TEXT) TO service_role;

-- ---------------------------------------------------------------------------
-- 13. Founder adjustment (±n points). Append-only like every other ledger row,
--     with a fresh dedupe key so a deliberate second adjustment is allowed.
--
--     p_note is written to the POSTGRES LOG, not to the ledger: the ledger has
--     a table-level GRANT SELECT to authenticated, so any column added to it
--     becomes readable by the very entrant a founder note would be about —
--     which would blow the shadow-exclusion design wide open. If adjustment
--     reasons need to be queryable, they belong in a separate founder-only
--     table, not here.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.giveaway_ledger_adjust(p_user_id UUID, p_points INT, p_note TEXT DEFAULT NULL)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = 'public', 'pg_temp' AS $$
DECLARE
    v_tz  text;
    v_day text;
    v_id  bigint;
BEGIN
    IF p_user_id IS NULL THEN RETURN jsonb_build_object('ok', false, 'status', 'unauthenticated'); END IF;
    IF p_points IS NULL OR p_points = 0 THEN
        RETURN jsonb_build_object('ok', false, 'status', 'invalid_points');
    END IF;

    IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = p_user_id) THEN
        RETURN jsonb_build_object('ok', false, 'status', 'unknown_user');
    END IF;

    -- Same day_key source as the trigger: the timezone pinned on the entry,
    -- falling back to the live profile for a user who has not entered (a
    -- founder can still adjust them) or a row from before the pin (M8).
    SELECT ge.timezone INTO v_tz FROM public.giveaway_entries ge WHERE ge.user_id = p_user_id;
    IF COALESCE(v_tz, '') = '' THEN
        SELECT p.timezone INTO v_tz FROM public.profiles p WHERE p.id = p_user_id;
    END IF;
    v_day := public.giveaway_day_key(now(), v_tz);

    INSERT INTO public.giveaway_points_ledger (user_id, day_key, source, dedupe_key, points)
    VALUES (p_user_id, v_day, 'adjustment', 'adj:' || gen_random_uuid()::text, p_points)
    RETURNING id INTO v_id;

    RAISE LOG 'giveaway_ledger_adjust user=% points=% ledger_id=% note=%',
        p_user_id, p_points, v_id, COALESCE(p_note, '(none)');

    RETURN jsonb_build_object('ok', true, 'status', 'adjusted',
                              'ledger_id', v_id, 'points', p_points, 'day_key', v_day);
END;
$$;
REVOKE ALL ON FUNCTION public.giveaway_ledger_adjust(UUID, INT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.giveaway_ledger_adjust(UUID, INT, TEXT) TO service_role;

NOTIFY pgrst, 'reload schema';
