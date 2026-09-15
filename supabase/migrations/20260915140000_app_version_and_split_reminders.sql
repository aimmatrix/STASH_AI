-- Two unrelated-looking columns sets that share one motive: knowing enough about
-- a user's install and their unsettled splits to nudge either one.
--
-- NOTE ON GRANTS: both tables touched here use COLUMN-LEVEL grants, not blanket
-- table grants. A client write — or even a `select *` — against a new column
-- fails with "permission denied for table ..." unless the column is granted
-- explicitly. Every ADD COLUMN below is therefore paired with its GRANT.

-- ── 1. profiles: which build is this user actually running ──────────────────
-- Recorded nowhere today (only giveaway_devices.app_version, which covers the
-- pulled giveaway cohort and nothing else). Without it we cannot tell who is
-- stranded below the current App Store version — and since runtimeVersion
-- policy is `appVersion`, those users receive no OTA updates at all.
-- Written by touchLastActive() in lib/lastActive.ts, running as `authenticated`.
ALTER TABLE public.profiles
    ADD COLUMN IF NOT EXISTS app_version text,
    ADD COLUMN IF NOT EXISTS platform    text;

COMMENT ON COLUMN public.profiles.app_version IS
    'Installed app version (CFBundleShortVersionString), e.g. "2.2.5". Written on app open by lib/lastActive.ts.';
COMMENT ON COLUMN public.profiles.platform IS
    'Device platform for the last recorded open: ios | android.';

-- SELECT is required as well as UPDATE: the client reads profiles with
-- select('*'), which expands to every column and would start failing for every
-- user the moment an ungranted column exists.
GRANT SELECT (app_version, platform) ON public.profiles TO authenticated;
GRANT UPDATE (app_version, platform) ON public.profiles TO authenticated;

-- ── 2. split_bill_participants: reminder bookkeeping ────────────────────────
-- Backs the creator-side "Send reminder" affordance (lib/splitReminders.ts).
-- Deliberately columns on the existing row rather than a new table: the data
-- belongs to the participant, and the existing creator UPDATE policy
-- (_split_bill_is_creator) already authorises exactly the right person, so no
-- new RLS policy is needed.
ALTER TABLE public.split_bill_participants
    ADD COLUMN IF NOT EXISTS last_reminded_at timestamptz,
    ADD COLUMN IF NOT EXISTS reminder_count   integer NOT NULL DEFAULT 0;

COMMENT ON COLUMN public.split_bill_participants.last_reminded_at IS
    'When the creator last sent this participant a settle-up reminder. NULL = never.';
COMMENT ON COLUMN public.split_bill_participants.reminder_count IS
    'How many reminders the creator has sent. The UI stops flagging as overdue at 3; the manual button stays available.';

GRANT SELECT (last_reminded_at, reminder_count) ON public.split_bill_participants TO anon, authenticated;
GRANT UPDATE (last_reminded_at, reminder_count) ON public.split_bill_participants TO authenticated;
