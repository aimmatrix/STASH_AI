# Stash AI — Subprocessors

This document lists every third-party service that processes Stash AI user data.
Your Privacy Policy (`PRIVACY_POLICY.md`) must list each of these with a brief
description of the data shared.

Last updated: 2026-05-20

| Subprocessor | Purpose | Data shared | Region |
|---|---|---|---|
| **Supabase** (Supabase Inc.) | Auth, Postgres database, edge functions, storage | Account data, transactions, goals, pots, budgets, push tokens, linked-bank metadata, credit-card balances and limits, daily balance snapshots, statement and payment-due dates | **EU — `eu-north-1` (Stockholm, Sweden)** |
| **TrueLayer** (TrueLayer Ltd.) — Open Banking (PSD2 AIS + PIS) | Read-only access to linked bank-account and credit-card data (balances, transactions, statement balances, payment due dates), and payment-initiation for Split Bill / shared-goal payouts | OAuth tokens (encrypted at-rest via Supabase Edge Function WebCrypto AES-GCM), institution metadata, account / card identifiers, balances, transactions, statement information. Tokens are NEVER stored in plaintext. | UK / EU |
| **RevenueCat** (RevenueCat Inc.) | Subscription / IAP management | User ID, purchase events, entitlement state | US |
| **Apple App Store** | iOS IAP payment processing | Purchase metadata | Global |
| **Google Play** | Android IAP payment processing | Purchase metadata | Global |
| **Expo / EAS** (650 Industries, Inc.) | Push notifications (Expo push), OTA updates | Expo push token | US |
| **Google — Gemini API** (via Supabase edge function `gemini-proxy`) | AI Whisper, Atlas chat, monthly audits, bank-statement analysis | Prompt contents derived from budget summary + anonymised spending patterns + credit-card aggregates (utilization, top categories, upcoming payments) + net-worth aggregates. No raw transaction descriptions sent by default. PDF/CSV bank statements uploaded by the user are processed via this API. | US |
| **OpenAI — Whisper API** (via Supabase edge function `whisper-stt`) | Speech-to-text for the Atlas voice-input button | Raw audio bytes captured when the user taps the microphone. Audio is streamed once, transcribed, and discarded — not retained server-side. Per OpenAI API data policy, audio sent via the API is not used to train OpenAI models. | US |
| **PostHog** (PostHog Inc.) | Product analytics, screen tracking | Hashed user ID, pseudonymous events, screen names | **EU — `eu.i.posthog.com`** (confirmed in `.env.example` / `DEPLOYMENT_ENV.md`) |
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
