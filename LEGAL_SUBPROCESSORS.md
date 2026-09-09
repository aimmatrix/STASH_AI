# Stash AI — Subprocessors

The data controller is **Stash AI Ltd**, a private limited company registered in
England and Wales under company number 17428170, contactable at support@stashai.co.uk.

This document lists every third-party service that processes Stash AI user data.
Your Privacy Policy (`PRIVACY_POLICY.md`) must list each of these with a brief
description of the data shared.

Last updated: 2026-08-29

| Subprocessor | Purpose | Data shared | Region |
|---|---|---|---|
| **Supabase** (Supabase Inc.) | Auth, Postgres database, edge functions, storage | Account data, transactions, goals, pots, budgets, push tokens, linked-bank metadata, credit-card balances and limits, daily balance snapshots, statement and payment-due dates | **EU — `eu-north-1` (Stockholm, Sweden)** |
| **TrueLayer** (TrueLayer Ltd.) — Open Banking (PSD2 AIS + PIS) | Read-only access to linked bank-account and credit-card data (balances, transactions, statement balances, payment due dates), and payment-initiation for Split Bill / shared-goal payouts | OAuth tokens (encrypted at-rest via Supabase Edge Function WebCrypto AES-GCM), institution metadata, account / card identifiers, balances, transactions, statement information. Tokens are NEVER stored in plaintext. | UK / EU |
| **RevenueCat** (RevenueCat Inc.) | Subscription / IAP management | User ID, purchase events, entitlement state | US |
| **Apple App Store** | iOS IAP payment processing | Purchase metadata | Global |
| **Google Play** | Android IAP payment processing | Purchase metadata | Global |
| **Expo / EAS** (650 Industries, Inc.) | Push notifications (Expo push), OTA updates | Expo push token | US |
| **Google — Gemini API** (via Supabase edge function `gemini-proxy`) | AI Whisper, Atlas chat, monthly audits, bank-statement analysis | Prompt contents include: user's **first name**; **merchant names** and per-merchant averages from real transactions; **account, card, pot and goal names**; card **network**; **institution / bank names**; balances, credit limits, utilisation, statement and payment-due dates, budgets, income and net-worth aggregates. PDF/CSV bank statements uploaded by the user are processed via this API and DO contain raw transaction descriptions. NOT sent: surname, email, address, phone, DOB, account numbers, sort codes, full card numbers, card/account **last-four digits**, Stash user ID, advertising identifiers. | US |
| **Groq** (Groq Inc.) (via Supabase edge function `whisper-stt`) | **Primary** speech-to-text for the Atlas voice-input button and Solon voice calls (`whisper-large-v3-turbo`) | Raw audio bytes captured when the user taps the microphone or speaks on a voice call. Streamed once, transcribed, discarded — not retained server-side and not used for model training. | US |
| **OpenAI — Whisper API** (via Supabase edge function `whisper-stt`) | **Fallback** speech-to-text, used only when Groq is unavailable or errors (`whisper-1`) | Raw audio bytes, as above. Streamed once, transcribed, discarded. Per OpenAI API data policy, audio sent via the API is not used to train OpenAI models. | US |
| **OpenAI — Text-to-Speech API** (via Supabase edge function `tts-stream`) | Read-aloud for Atlas replies and spoken Solon voice replies (`tts-1` / `tts-1-hd`) | The **reply text Stash generated for the user**, sent to synthesise audio. This text can contain the user's first name and figures/merchants drawn from their finances, as it is the same answer shown on screen. Not retained server-side; not used for model training. | US |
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
