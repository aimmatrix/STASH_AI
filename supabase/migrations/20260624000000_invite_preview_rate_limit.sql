-- Invite-preview rate limiting (2026-06-24)
--
-- Backs the PUBLIC `invite-preview` edge function (no auth — called from the
-- marketing-site landing pages stash.astraai.co.uk/join|add-friend). The
-- function returns non-sensitive invite context (inviter nickname, goal/bill
-- title) by invite code, so the abuse vector is code enumeration to harvest
-- titles. A per-IP, per-minute counter keeps that in check. Only the
-- service_role (the edge function) may touch this — never client roles.

CREATE TABLE IF NOT EXISTS public.edge_rate_limits (
    bucket        text        NOT NULL,
    ip            text        NOT NULL,
    window_start  timestamptz NOT NULL,
    hits          integer     NOT NULL DEFAULT 0,
    PRIMARY KEY (bucket, ip, window_start)
);

-- Client roles must never read or write the limiter.
REVOKE ALL ON public.edge_rate_limits FROM anon, authenticated;
ALTER TABLE public.edge_rate_limits ENABLE ROW LEVEL SECURITY;  -- deny-all to client roles (no policies)

-- Atomic "record a hit and tell me if we're still under the limit".
-- Window is floored to p_window_secs so all hits in the same window collide on
-- the PK and increment one row.
CREATE OR REPLACE FUNCTION public.rate_limit_hit(
    p_bucket      text,
    p_ip          text,
    p_limit       integer,
    p_window_secs integer DEFAULT 60
) RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_window timestamptz := to_timestamp(
        floor(extract(epoch FROM now()) / GREATEST(p_window_secs, 1)) * GREATEST(p_window_secs, 1)
    );
    v_hits integer;
BEGIN
    INSERT INTO public.edge_rate_limits (bucket, ip, window_start, hits)
    VALUES (p_bucket, COALESCE(NULLIF(p_ip, ''), 'unknown'), v_window, 1)
    ON CONFLICT (bucket, ip, window_start)
    DO UPDATE SET hits = public.edge_rate_limits.hits + 1
    RETURNING hits INTO v_hits;

    -- Opportunistic cleanup: ~1% of calls sweep windows older than an hour so
    -- the table never grows unbounded without needing a separate cron.
    IF random() < 0.01 THEN
        DELETE FROM public.edge_rate_limits WHERE window_start < now() - interval '1 hour';
    END IF;

    RETURN v_hits <= p_limit;
END;
$$;

REVOKE ALL ON FUNCTION public.rate_limit_hit(text, text, integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rate_limit_hit(text, text, integer, integer) TO service_role;
