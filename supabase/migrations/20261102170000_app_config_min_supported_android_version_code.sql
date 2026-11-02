-- Android update wall: server-set minimum supported versionCode.
--
-- Mirrors `min_supported_ios_build` (20260921120000_app_config_min_supported_build.sql).
-- lib/appUpdate.ts reads this row on Android and shows the full-screen "Update
-- Stash" wall when the installed versionCode (expo-application
-- nativeBuildVersion) is below it. Fails open: no row, a read error, or any
-- value that is not a positive whole number means no wall.
--
-- NO SCHEMA CHANGE. public.app_config already exists, is readable by anon and
-- authenticated, and is writable only by the service role / SQL. This file only
-- seeds the row so it is visible and can later be raised with a one-line UPDATE.
--
-- INERT ON PURPOSE: 1 walls nobody (every real versionCode is >= 1). Raising it
-- is a separate decision for the owner, and only matters once a bundle that
-- contains the Android wall is running on a device (the next Android 2.3.5 OTA
-- from main, or the 2.3.6 native build). Android versionCodes in git: 2.3.0 =
-- 15-17, 2.3.1 = 17-19, 2.3.2 = 20, 2.3.3 = 20-22, 2.3.4 = 22-24, 2.3.5 = 24-27
-- (27 is the 2.3.5 build sent to Play; confirm in Play Console before raising).
-- See docs/ops/build-runtime-map.md and docs/ops/force-update-2026-11.md.
--
-- ON CONFLICT DO NOTHING so re-running never lowers a floor raised later.

INSERT INTO public.app_config (key, value)
VALUES ('min_supported_android_version_code', '1'::jsonb)
ON CONFLICT (key) DO NOTHING;

COMMENT ON TABLE public.app_config IS
    'Non-secret runtime config the CLIENT is allowed to read (e.g. min_supported_ios_build, '
    'min_supported_android_version_code). Readable by anon and authenticated, writable only by '
    'the service role / SQL. Contrast with system_config_secrets, which holds service-role-only '
    'secrets and must never be exposed to a client.';
