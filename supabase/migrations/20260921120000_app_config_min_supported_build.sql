-- Server-driven minimum supported build.
--
-- WHY: the OTA runtimeVersion policy is `appVersion`, so a device on an older
-- native build can NEVER receive a JS fix through expo-updates. The only way to
-- reach those users is to block the app in-app and send them to the App Store.
-- The cut-off has to be raisable without shipping a release, so it lives in a
-- row here rather than in the bundle.
--
-- Re-runnable: create-if-missing, drop-and-recreate the policy, seed on-conflict.

CREATE TABLE IF NOT EXISTS public.app_config (
    key text PRIMARY KEY,
    value jsonb NOT NULL,
    updated_at timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.app_config IS
    'Non-secret runtime config the CLIENT is allowed to read (e.g. min_supported_ios_build). '
    'Readable by anon and authenticated, writable only by the service role / SQL. '
    'Contrast with system_config_secrets, which holds service-role-only secrets and '
    'must never be exposed to a client.';

ALTER TABLE public.app_config ENABLE ROW LEVEL SECURITY;

-- SELECT for anon as well as authenticated: the update wall can show on the
-- login screen, i.e. BEFORE there is a session to read this with.
DROP POLICY IF EXISTS app_config_read ON public.app_config;
CREATE POLICY app_config_read ON public.app_config
    FOR SELECT
    TO anon, authenticated
    USING (true);

-- Deliberately no INSERT/UPDATE/DELETE policies: with RLS enabled and no write
-- policy, every client write is denied. Raising the minimum is a service-role /
-- SQL operation, which bypasses RLS.

GRANT SELECT ON public.app_config TO anon, authenticated;

-- 129 = app version 2.2.4, the first build that could receive an OTA at all.
-- Anything older than this can only ever be reached by the in-app wall, so it
-- is the correct floor. Seeded with ON CONFLICT DO NOTHING so re-running this
-- migration never stomps a value raised later in production.
INSERT INTO public.app_config (key, value)
VALUES ('min_supported_ios_build', '129'::jsonb)
ON CONFLICT (key) DO NOTHING;
