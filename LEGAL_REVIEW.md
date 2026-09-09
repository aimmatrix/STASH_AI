# Legal Review — Pre-launch audit

Audit date: 2026-05-20
Reviewer: Claude (engineering-side consistency check — **not** a substitute for a qualified solicitor review before public launch)

This document records the result of a code-grounded compliance audit covering:

1. URL consistency — `constants/Legal.ts` ↔ live documents ↔ marketing site
2. Subprocessor disclosure — `LEGAL_SUBPROCESSORS.md` ↔ `PRIVACY_POLICY.md` ↔ `TERMS_OF_SERVICE.md` ↔ in-app behaviour
3. GDPR data residency claims
4. Apple App Privacy questionnaire alignment
5. Children's privacy
6. Account deletion accessibility

The audit found **3 critical issues** (2 of which the user resolved on 2026-05-20 by syncing the Notion-hosted Privacy + ToS — re-verified via Chrome MCP), **3 medium issues** that were fixed in-repo this session, and **6 confirmed-correct** items. **1 critical remaining**: marketing-site `/privacy` + `/terms` still 404. Details below.

---

## 1. Headline status

| Severity | Issue | Owner | Status |
|---|---|---|---|
| ~~🔴 CRITICAL~~ | ~~Notion-hosted Privacy Policy is stale (March 12 version)~~ — **Resolved 2026-05-20**: user synced the Notion doc. Re-verified via Chrome MCP — Last Updated now reads "May 20, 2026"; TrueLayer ✓, OpenAI ✓, Whisper ✓, microphone ✓, photo library ✓, Children's section ✓, eu-north-1 + Stockholm ✓. | User (Notion) | ✅ |
| ~~🔴 CRITICAL~~ | ~~Notion-hosted Terms of Service is stale (March 12 version)~~ — **Resolved 2026-05-20**: user synced the Notion doc. Re-verified via Chrome MCP — Last Updated "May 20, 2026"; Apple In-App Purchase ✓, RevenueCat ✓, TrueLayer ✓, OpenAI ✓, Whisper ✓, PostHog ✓; **no remaining Stripe references**. | User (Notion) | ✅ |
| ~~🔴 CRITICAL~~ | ~~Marketing site `/privacy` and `/terms` return HTTP 404~~ — **Resolved in-repo 2026-05-20**: `marketing-site/index.html:92` and `marketing-site/join.html:142` footer hrefs now point at the canonical Notion URLs (Option A from §2). `grep` confirms zero remaining `/privacy` or `/terms` hrefs. **Vercel re-deploy still pending** — push the change to take it live at `https://stash.astraai.co.uk/`. | User (push to Vercel) | 🟡 Pending deploy |
| 🟡 MEDIUM | `LEGAL_SUBPROCESSORS.md` had vague Supabase region ("EU / US (check project region)") | Fixed this session → "EU — `eu-north-1`" | ✅ |
| 🟡 MEDIUM | `PRIVACY_POLICY.md` did not mention data residency or children's privacy at all | Fixed this session — new §7 residency paragraph + new §9 children's privacy | ✅ |
| 🟡 MEDIUM | `TERMS_OF_SERVICE.md` last-updated date stale (March 12); Stripe reference; outdated subprocessor list | Fixed this session — bumped to May 20; subprocessors aligned; Stripe replaced by Apple IAP + RevenueCat; expanded age clause | ✅ |
| 🟢 OK | Account deletion accessible from inside the app | `app/(tabs)/profile.tsx:570` → `delete-user` edge function | ✅ |
| 🟢 OK | PostHog is EU-hosted | `eu.i.posthog.com` confirmed via `.env.example` + `posthog-setup-report.md` | ✅ |
| 🟢 OK | Supabase project is in the EU | `eu-north-1` (Stockholm) | ✅ |
| 🟢 OK | App Privacy manifest reflects actual collection | See `IOS_PRIVACY_QUESTIONNAIRE.md` and `app.json` → `expo.ios.privacyManifests` | ✅ |
| 🟢 OK | UK GDPR jurisdiction stated correctly | `PRIVACY_POLICY.md` §3 + §8 | ✅ |
| 🟢 OK | No advertising tracking | `NSPrivacyTracking: false`; no ATT prompt; no ad SDK in `package.json` | ✅ |

---

## 2. URL consistency

### What the app actually uses (`constants/Legal.ts`)

```ts
export const LEGAL_URLS = {
    terms: 'https://diamond-canid-0ba.notion.site/Terms-of-Service-33dde97f67178083bb28cef2b2ae5446?pvs=73',
    privacy: 'https://diamond-canid-0ba.notion.site/Stash-AI-Privacy-Policy-31ede97f6717809591a6c8130deef04a?pvs=73',
    support: 'mailto:support@stashai.co.uk',
    supportEmail: 'support@stashai.co.uk',
} as const;
```

**Reachability:**

| URL | Status | Last updated (live) |
|---|---|---|
| Privacy (Notion) | HTTP 200 ✓ | **March 12, 2026** ❌ |
| Terms (Notion) | HTTP 200 ✓ | **March 12, 2026** ❌ |
| `mailto:support@stashai.co.uk` | n/a (mail scheme) | n/a |
| `https://stash.astraai.co.uk/privacy` | **HTTP 404** ❌ | — |
| `https://stash.astraai.co.uk/terms` | **HTTP 404** ❌ | — |

### Diff: Notion-hosted Privacy ↔ in-repo PRIVACY_POLICY.md

Live Notion text (rendered via Chrome MCP) searched for these terms:

| Term | In-repo (May 20) | Notion (Mar 12) |
|---|---|---|
| Supabase | ✓ | ✓ |
| TrueLayer | ✓ | **✗** |
| RevenueCat | ✓ | ✓ |
| Gemini | ✓ | ✓ |
| OpenAI | ✓ | **✗** |
| Whisper | ✓ | **✗** |
| Sentry | ✓ | ✓ |
| PostHog | ✓ | ✓ |
| microphone | ✓ | **✗** |
| photo library | ✓ | **✗** |

So the Notion document predates: (a) the M5 TrueLayer Open Banking integration, (b) the M6 voice input feature, and (c) the M7 profile-picture / avatar feature.

### Diff: Notion-hosted Terms ↔ in-repo TERMS_OF_SERVICE.md

| Term | In-repo (now) | Notion (Mar 12) |
|---|---|---|
| Supabase | ✓ | ✓ |
| TrueLayer | ✓ | **✗** |
| RevenueCat | ✓ | **✗** |
| Apple IAP | ✓ | **✗** (says "Stripe") |
| OpenAI/Whisper | ✓ | **✗** |
| PostHog | ✓ | **✗** |
| Sentry | ✓ | ✓ |
| Gemini | ✓ | ✓ |
| age requirement (13+) | ✓ (expanded for EU/EEA) | ✓ (basic) |

The Stripe reference in the Notion-hosted ToS is a real liability — the app no longer processes any payment via Stripe (Apple IAP + RevenueCat only). The Stripe edge functions in `supabase/functions/stripe-*/` are dormant code, never invoked by the client (verified by grep across `app/`, `lib/`, `components/`).

### Required user actions (Notion)

1. Open the Notion-hosted Privacy Policy and paste in the contents of `PRIVACY_POLICY.md` (current version, May 20, 2026). Update the "Last updated" date.
2. Open the Notion-hosted Terms of Service and paste in the contents of `TERMS_OF_SERVICE.md` (current version, May 20, 2026). Update the "Last updated" date.
3. Re-check both Notion URLs render the new content before re-submitting to App Store Connect.

### Recommended marketing-site fix (404s)

`marketing-site/` currently has `index.html`, `join.html`, but no `privacy.html` or `terms.html`. The footer in `index.html` links to `/privacy` and `/terms` — those routes 404 on Vercel because no rewrite covers them. Two reasonable fixes:

- **Option A** (zero divergence risk): change the footer hrefs in `index.html` to point at the canonical Notion URLs from `LEGAL_URLS`. One link source of truth, no chance of drift.
- **Option B** (better SEO + offline-style hosting): add static `privacy.html` and `terms.html` to `marketing-site/`, generated from the in-repo markdown. Future updates require re-running a build step. Higher maintenance.

Option A is the right call for now unless marketing has a stronger preference.

---

## 3. Subprocessor disclosure

After this session's edits, in-repo docs are aligned:

| Subprocessor | In `LEGAL_SUBPROCESSORS.md` | In `PRIVACY_POLICY.md` §4 | In `TERMS_OF_SERVICE.md` §9 | Code evidence |
|---|---|---|---|---|
| Supabase | ✓ EU `eu-north-1` | ✓ | ✓ | `lib/supabase.ts` |
| TrueLayer | ✓ UK/EU | ✓ | ✓ | `lib/banking/trueLayer.ts`, `supabase/functions/truelayer-*` |
| RevenueCat | ✓ US | ✓ | ✓ | `lib/subscription.ts` |
| Apple IAP | ✓ Global | ✓ | ✓ | RevenueCat → Apple |
| Google Gemini | ✓ US | ✓ | ✓ | `supabase/functions/gemini-proxy/` |
| OpenAI Whisper | ✓ US | ✓ | ✓ | `supabase/functions/whisper-stt/` |
| Sentry | ✓ EU/US | ✓ | ✓ | `app/_layout.tsx:186` |
| Expo / EAS push | ✓ US | ✓ | ✓ | `lib/notificationService.ts` |
| PostHog | ✓ EU `eu.i.posthog.com` | ✓ | ✓ | `lib/posthog.ts` |
| Apple Sign in | ✓ Global | (implicit via Apple) | (implicit via Apple) | `expo-apple-authentication` plugin |
| Google OAuth | ✓ Global | (implicit via Supabase) | (implicit via Supabase) | Supabase OAuth |

No drift remains in-repo. The Notion-hosted versions are the only documents still out of sync.

---

## 4. GDPR data residency

### What is now disclosed (after this session's edits)

`PRIVACY_POLICY.md` §7 now contains:

> Your account and financial data are stored on Supabase infrastructure in the **European Union — specifically the `eu-north-1` region (Stockholm, Sweden)**. Product analytics events are sent to PostHog's EU cloud (`eu.i.posthog.com`). TrueLayer processes Open Banking data in the UK / EU. A small number of subprocessors (Sentry crash reports, RevenueCat subscription metadata, Google Gemini, OpenAI Whisper) may process data in the United States; in each case the transfer is covered by the provider's Standard Contractual Clauses (SCCs) under UK GDPR Article 46, and we minimise what is sent to those US providers (no identifier sent to Gemini or Whisper; no user identifier set in Sentry).

### Verification

| Claim | Evidence |
|---|---|
| Supabase in `eu-north-1` | Project `inilmwnucqhxdnznlidt`, Stockholm region (per saved memory) |
| PostHog EU | `.env.example`, `DEPLOYMENT_ENV.md`, `posthog-setup-report.md` all use `https://eu.i.posthog.com` |
| TrueLayer UK/EU | TrueLayer Ltd. is FCA-regulated; servers in UK/EU |
| Sentry not linked | No `Sentry.setUser` call anywhere; default PII disabled |
| Gemini receives no UID | `supabase/functions/gemini-proxy/index.ts` forwards prompt text only |
| Whisper receives no UID | `supabase/functions/whisper-stt/index.ts` — audio + budget counter only |

### Caveat (worth a solicitor review)

The SCC claim in the residency paragraph is reasonable for UK→US transfers (each named provider operates under SCCs or DPF), but verify that:

1. Sentry's organisation is on the **EU SaaS region** if you want fully-EU crash data (their default is US, configurable per-org). The DSN domain at `app/_layout.tsx:186` is read from `EXPO_PUBLIC_SENTRY_DSN` env — confirm that DSN is from `o*.ingest.de.sentry.io` (EU) or `o*.ingest.us.sentry.io` (US) and update the policy accordingly.
2. **RevenueCat is US-hosted** with no EU option — the user-ID + receipt metadata transfer to the US is one of your largest unavoidable items. Their DPA + SCCs are the legal basis. Verify you have accepted them via the RevenueCat dashboard.

---

## 5. Apple App Privacy questionnaire

Covered comprehensively in [IOS_PRIVACY_QUESTIONNAIRE.md](IOS_PRIVACY_QUESTIONNAIRE.md). Key facts as of this audit:

- 12 collected data types declared in `app.json` → `expo.ios.privacyManifests` (merged into the iOS privacy manifest on every `expo prebuild`)
- `NSPrivacyTracking = false`
- Crash Data and Performance Data are Not Linked; all 10 others are Linked
- No data is used for tracking
- App Store Connect → App Privacy questionnaire still references the **prior 5.1.2 response** which only declared 5 data types — needs to be re-edited to add the 7 missing types (Name, Photos/Videos, Audio Data, Other User Content, Device ID, Purchase History, Performance Data)

### Required user action (App Store Connect)

Sign in to App Store Connect → Apps → Stash AI → **App Privacy → Edit**, and bring the questionnaire in line with §2 of `IOS_PRIVACY_QUESTIONNAIRE.md`. The manifest is now the source of truth — questionnaire must match it row-for-row.

---

## 6. Children's privacy

### Current state (after this session's edits)

- `TERMS_OF_SERVICE.md` age clause expanded to: 13+ baseline, 18 with guardian consent if under 18, plus a new EU/EEA clause noting that the digital-consent age varies between 13 and 16 by country and below-threshold users must have parental consent.
- `PRIVACY_POLICY.md` now has a dedicated **§9 Children's Privacy** section stating: minimum age 13, parental consent under 18, no knowing collection from children, contact path for parents who believe a child has signed up, and a re-statement of no advertising / no data broker sharing.

### Verification

| Claim | Evidence |
|---|---|
| No advertising | Confirmed in §1 audit — no ad SDK in `package.json` |
| No data broker sharing | LEGAL_SUBPROCESSORS.md has no data broker; all subprocessors are operational service providers |
| 13+ enforcement | Soft — the app doesn't gate sign-up by DOB. Apple App Store age rating is the de-facto gate. |

### Open question for the user

Apple App Store **Age Rating** is set in App Store Connect → App Information → Age Rating. It must be 12+ or higher (because of "Infrequent/Mild Mature/Suggestive Themes" being possible in AI chat output) AND match the stated 13+ minimum in the legal docs. Verify the rating shows **17+** or **12+** with the right disclosures. A 4+ rating would be inconsistent with both the AI chat feature and the stated 13+ minimum.

---

## 7. Account deletion (Apple guideline 5.1.1(v))

- ✓ Available in-app: **Profile → Delete Account** at [`app/(tabs)/profile.tsx:570`](app/(tabs)/profile.tsx:570)
- ✓ Calls the `delete-user` edge function (`supabase/functions/delete-user/`)
- ✓ Privacy policy §6 + §8 + §12 all reference the 30-day deletion SLA
- ✓ Soft-deletion not used — the edge function hard-deletes via service-role key

No further action required for this item.

---

## 8. Files changed this session

| File | Change |
|---|---|
| `PRIVACY_POLICY.md` | Bumped Last Updated to May 20; added data-residency paragraph to §7; added new §9 Children's Privacy; re-numbered §10/§11/§12; updated TOC |
| `TERMS_OF_SERVICE.md` | Bumped Last Updated to May 20; replaced Stripe payment paragraph with Apple IAP + RevenueCat (§4); expanded §9 subprocessor table from 4 entries to 9; expanded age-requirement paragraph |
| `LEGAL_SUBPROCESSORS.md` | Bumped Last Updated to May 20; firmed up Supabase region to "EU — `eu-north-1` (Stockholm, Sweden)"; firmed up PostHog region to "EU — `eu.i.posthog.com`" |

## 9. Files that should be changed but were not

- **Notion-hosted Privacy Policy** — needs full content sync from `PRIVACY_POLICY.md`. Cannot be edited from this environment.
- **Notion-hosted Terms of Service** — needs full content sync from `TERMS_OF_SERVICE.md`. Cannot be edited from this environment.
- **App Store Connect → App Privacy questionnaire** — needs the 7 missing data types added per `IOS_PRIVACY_QUESTIONNAIRE.md`. Requires Apple Developer sign-in via browser.
- **`marketing-site/index.html` footer** — either fix the `/privacy` and `/terms` hrefs to point at the Notion canonical URLs (Option A above), or add the static pages (Option B).

---

## 10. Disclaimer

This audit is a code-grounded consistency check by an engineering tool, not legal advice. Before public launch, a qualified UK solicitor should:

- Review the final published policy text for completeness under UK GDPR + EU GDPR
- Verify the SCC claim in §7 of the privacy policy against the actual signed DPAs you have with each US-based subprocessor (Sentry, RevenueCat, Google Cloud, OpenAI, Expo, Apple)
- Confirm your subscription auto-renewal disclosures meet Consumer Rights Act 2015 and UK CMA enforcement guidance
- Verify the AI chat feature does not require additional disclosures under the EU AI Act for limited-risk systems (transparency obligations apply when users may not realise they are interacting with AI)
