# Deployment environment variables

This document is the source of truth for which secrets must be set before a
production build. The app runs `runEnvCheck()` at cold start and will throw
in a release build if any **required** variable is missing.

## Setting EAS secrets

Secrets live in EAS, not in the repo. Set them with:

```bash
# Required
eas secret:create --scope project --name EXPO_PUBLIC_SUPABASE_URL       --value "https://<ref>.supabase.co"
eas secret:create --scope project --name EXPO_PUBLIC_SUPABASE_ANON_KEY  --value "..."

# Highly recommended
eas secret:create --scope project --name EXPO_PUBLIC_SENTRY_DSN         --value "https://...@sentry.io/..."
eas secret:create --scope project --name EXPO_PUBLIC_REVENUECAT_IOS_KEY     --value "appl_..."
eas secret:create --scope project --name EXPO_PUBLIC_REVENUECAT_ANDROID_KEY --value "goog_..."

# PostHog — defined via app.config.js "extra"
eas secret:create --scope project --name POSTHOG_PROJECT_TOKEN --value "phc_..."
eas secret:create --scope project --name POSTHOG_HOST          --value "https://eu.i.posthog.com"
```

Verify with:

```bash
eas secret:list --scope project
```

Then kick off a build:

```bash
eas build --profile production --platform all
```

## What the env check enforces

- **Required (throws in prod if missing):**
  - `EXPO_PUBLIC_SUPABASE_URL`
  - `EXPO_PUBLIC_SUPABASE_ANON_KEY`

- **Optional (warns in prod if missing):**
  - `EXPO_PUBLIC_SENTRY_DSN`
  - `EXPO_PUBLIC_REVENUECAT_IOS_KEY`
  - `EXPO_PUBLIC_REVENUECAT_ANDROID_KEY`
  - `POSTHOG_PROJECT_TOKEN`

## Submission checklist

Before `eas submit`:

1. `eas secret:list` — every name above must be present.
2. Run a **preview** build (`eas build --profile preview`) and install on a
   device. Watch the JS console for `[envCheck]` warnings — there should be
   none.
3. Confirm Sentry is receiving events from the preview build by triggering
   a deliberate error.
4. Confirm PostHog is receiving events (watch the live feed for a test user).
5. Verify RevenueCat by running a sandbox purchase end-to-end.
