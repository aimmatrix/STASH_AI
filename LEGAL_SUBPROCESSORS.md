# Stash AI — Subprocessors

This document lists every third-party service that processes Stash AI user data.
Your Privacy Policy (`PRIVACY_POLICY.md`) must list each of these with a brief
description of the data shared.

Last updated: 2026-04-14

| Subprocessor | Purpose | Data shared | Region |
|---|---|---|---|
| **Supabase** (Supabase Inc.) | Auth, Postgres database, edge functions, storage | Account data, transactions, goals, pots, budgets, push tokens | EU / US (check project region) |
| **RevenueCat** (RevenueCat Inc.) | Subscription / IAP management | User ID, purchase events, entitlement state | US |
| **Apple App Store** | iOS IAP payment processing | Purchase metadata | Global |
| **Google Play** | Android IAP payment processing | Purchase metadata | Global |
| **Expo / EAS** (650 Industries, Inc.) | Push notifications (Expo push), OTA updates | Expo push token | US |
| **Google — Gemini API** (via Supabase edge function `gemini-proxy`) | AI Whisper, Atlas chat, monthly audits | Prompt contents derived from budget summary + anonymised spending patterns. No raw transaction descriptions sent by default. | US |
| **PostHog** (PostHog Inc.) | Product analytics, screen tracking | Hashed user ID, pseudonymous events, screen names | EU or US (depends on host) |
| **Sentry** (Functional Software, Inc.) | Crash reporting (production only) | Error stack traces, device model, app version, user ID | EU / US |
| **Apple Sign in with Apple** | Social auth | Apple relay email, full name (once) | Global |
| **Google OAuth** | Social auth | Google email, name, profile photo URL | Global |

## When to update this list

- Before adding a new SDK that sends any user data off-device.
- Before a store submission (reviewers may compare your Privacy Policy against
  App Privacy / Data Safety declarations).
- Whenever a subprocessor changes region / hosting.

## Related configuration

- URLs users see for the Privacy Policy and Terms are centralised in
  `constants/Legal.ts`.
- The `PRIVACY_POLICY.md` in the repo root is the source of truth for the
  user-facing document; whatever is hosted at `LEGAL_URLS.privacy` should match
  it verbatim.
