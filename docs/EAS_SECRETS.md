# EAS Secrets

Stash AI no longer stores API keys or tokens in `eas.json`. Before running an EAS build (`development`, `preview`, or `production`), set the following secrets on your Expo account.

Secrets are injected at build time and become available as `process.env.*` in the app bundle.

## Required secrets

| Secret | Purpose |
|--------|---------|
| `EXPO_PUBLIC_SUPABASE_URL` | Supabase project URL — auth & database |
| `EXPO_PUBLIC_SUPABASE_ANON_KEY` | Supabase anon key — auth & database |

## Optional secrets

These are recommended for production builds. The app will run without them but related features will be disabled.

| Secret | Purpose |
|--------|---------|
| `EXPO_PUBLIC_REVENUECAT_IOS_KEY` | RevenueCat iOS API key — subscriptions / Pro entitlements |
| `EXPO_PUBLIC_REVENUECAT_ANDROID_KEY` | RevenueCat Android API key — subscriptions / Pro entitlements |
| `POSTHOG_PROJECT_TOKEN` | PostHog project token — product analytics |
| `POSTHOG_HOST` | PostHog ingest host (e.g. `https://eu.i.posthog.com`) |
| `EXPO_PUBLIC_SENTRY_DSN` | Sentry DSN — crash reporting |
| `EXPO_PUBLIC_SKIMLINKS_ID` | Skimlinks publisher ID — affiliate link monetization |
| `EXPO_PUBLIC_AMAZON_ASSOC_TAG` | Amazon Associates tag — Amazon affiliate links |

## Local development

Copy `.env.example` to `.env` and fill in the same values locally. Never commit `.env`.

```bash
cp .env.example .env
```

## Setting secrets

Create each secret once per Expo account (secrets are shared across all build profiles):

```bash
eas secret:create --name EXPO_PUBLIC_SUPABASE_URL --value https://your-project.supabase.co
eas secret:create --name EXPO_PUBLIC_SUPABASE_ANON_KEY --value your-anon-key
eas secret:create --name EXPO_PUBLIC_REVENUECAT_IOS_KEY --value appl_xxxxxxxxxxxxxxxxxxxxxxxxxxxx
eas secret:create --name EXPO_PUBLIC_REVENUECAT_ANDROID_KEY --value goog_xxxxxxxxxxxxxxxxxxxxxxxxxxxx
eas secret:create --name POSTHOG_PROJECT_TOKEN --value phc_xxxxxxxxxxxxxxxxxxxxxxxxxxxx
eas secret:create --name POSTHOG_HOST --value https://eu.i.posthog.com
eas secret:create --name EXPO_PUBLIC_SENTRY_DSN --value https://xxxxx@xxxxx.ingest.sentry.io/xxxxx
eas secret:create --name EXPO_PUBLIC_SKIMLINKS_ID --value your-skimlinks-publisher-id
eas secret:create --name EXPO_PUBLIC_AMAZON_ASSOC_TAG --value your-amazon-associates-tag
```

To update an existing secret:

```bash
eas secret:delete --name EXPO_PUBLIC_SUPABASE_URL
eas secret:create --name EXPO_PUBLIC_SUPABASE_URL --value https://your-new-project.supabase.co
```

List all configured secrets:

```bash
eas secret:list
```

## Build profiles

`eas.json` only sets non-secret config (`SENTRY_DISABLE_AUTO_UPLOAD`). All sensitive values must come from EAS Secrets (cloud builds) or a local `.env` (development builds with `expo start`).

```bash
eas build --profile development --platform ios
eas build --profile preview --platform android
eas build --profile production --platform all
```

If a required secret is missing, `lib/envCheck.ts` will throw in production builds so misconfigured releases fail loudly instead of shipping with a broken backend.
