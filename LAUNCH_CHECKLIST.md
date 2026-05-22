# Launch checklist

Code-side fixes from the pre-launch review are committed. The two items below
cannot be automated and must be done by you (or a contractor) before shipping.

## 9. QA pass on a real device

Install a preview build (`eas build --profile preview`) on real hardware —
**not** a simulator — for both iOS and Android, and walk through:

- [ ] Sign up → email confirmation → onboarding → dashboard (no hangs)
- [ ] Accept ToS checkbox blocks signup when unchecked
- [ ] Log in, log out, log back in (session persists; no double-loading)
- [ ] Profile → Delete Account → type DELETE → account is gone, data purged,
      signed out, cannot log back in
- [ ] Profile → toggle Shake-to-Log off → shake does nothing. Toggle on →
      shake opens Quick Expense (Pro users only)
- [ ] Weekly Recap modal opens from the AI Whisper card and from the weekly
      summary notification tap. Numbers reconcile with the transactions tab.
- [ ] Cold start: force-close app, turn airplane mode on, open. Banner
      appears, "Retry" works when airplane mode is toggled off.
- [ ] Pro paywall: as a free user, trying to use AI chat/bank analysis/CSV
      import returns a clear "upgrade" error — not a silent failure.
- [ ] RevenueCat sandbox purchase → entitlement flips live; cancel →
      entitlement revokes on the next renewal cycle.
- [ ] Push notifications: pre-prompt appears, OS prompt fires on "Turn on",
      weekly summary and quick-expense notifications both fire and both
      route to the correct modal.
- [ ] Deep link: `stashai://join-goal/ABC123` opens the join flow from cold
      start and from a running app.
- [ ] Offline: kill network mid-use, log an expense → offline queue banner
      appears, expense syncs when network returns.
- [ ] Sentry: deliberately throw in a debug menu (or a dev-only button);
      confirm the event arrives in Sentry within ~1 minute.
- [ ] PostHog: confirm test events arrive in the live feed.

Track issues in a shared sheet and resolve before `eas submit`.

## 10. Legal review

Before submitting to the App Store / Play Store, a lawyer or at minimum a
founder who has read the actual published policies must confirm:

- [ ] `constants/Legal.ts` URLs (`terms`, `privacy`, `support`) all return
      live documents that match how the app actually works (data collected,
      third-party processors listed in `LEGAL_SUBPROCESSORS.md`, user rights).
- [ ] Privacy policy covers every item in `LEGAL_SUBPROCESSORS.md` by name.
      If the policy doesn't mention e.g. PostHog or Gemini, update the
      policy first — don't ship with a mismatch.
- [ ] Apple App Privacy questionnaire (App Store Connect → App Privacy)
      reflects reality: Contact Info (email), Financial Info (transactions),
      Identifiers (user ID), Usage Data (PostHog), Diagnostics (Sentry).
- [ ] GDPR: confirm Supabase region and RevenueCat / Sentry / PostHog
      regions are compatible with your data-residency claims.
- [ ] Account deletion flow is accessible from inside the app (Profile →
      Delete Account) — Apple guideline 5.1.1(v). ✅ Implemented; must stay
      reachable in any future redesign.
- [ ] Children's privacy: app requires 13+ (US) / 16+ (EU) unless you
      intend to comply with COPPA/UK CAP Code. State this in the privacy
      policy and the App Store age rating.

---

# v2 launch blockers — Universal Links for invite sharing

Added 2026-05-11 while wiring Issue #1 (Split Bill Create & Share). The app
now generates share links like `https://stashai.app/join/<CODE>?k=split`, but
those links will only open inside the app when the marketing site publishes
the verification files below. Until then, recipients fall back to manually
typing the 6-character invite code.

The legacy `stashai://join-split/<CODE>` scheme still works for in-app
hand-off, so this isn't blocking — but it's a noticeably worse first-time
share experience and should land before the v2 public launch.

**Status (2026-05-15):** the `marketing-site/` folder in this repo now has
a deployable static bundle — both `.well-known` files, a root landing
page, the `/join/<CODE>` invite landing page, and host configs for Vercel
/ Netlify / Cloudflare Pages. See `marketing-site/README.md`. Two
placeholders still need real values before deploy:

- [x] ~~`<APPLE_TEAM_ID>` in `marketing-site/.well-known/apple-app-site-association`~~ (filled 2026-05-15: `3SMVT3F46H`)
- [x] ~~`<SHA_256_FINGERPRINT>` in `marketing-site/.well-known/assetlinks.json`~~ (filled 2026-05-15 with upload-key SHA-256 extracted from latest EAS AAB; **after first Play Store upload**, verify against Play Console → Setup → App integrity → App signing key SHA-256 and add Google's fingerprint to the array if it differs)
- [x] ~~Pick a host, deploy~~ (Vercel, 2026-05-15 — preview alias: `marketing-site-smoky-three.vercel.app`, project `marketing-site` under scope `muhammads-projects-6598a55c`)
- [x] ~~Add custom domain `stash.astraai.co.uk` in Vercel~~ (added via `vercel domains add`, project `marketing-site`)
- [x] ~~Add CNAME `stash.astraai.co.uk → cname.vercel-dns.com.`~~ (Squarespace Domains, DNS Settings → Custom records, 2026-05-15. SSL cert provisioned via `vercel certs issue`.)
- [x] ~~Run the curl verifications~~ — all green on `https://stash.astraai.co.uk` as of 2026-05-15: AASA 200 `application/json` with Team ID `3SMVT3F46H.com.ammadd04.stashai`; assetlinks.json 200 with SHA-256 `F2:5A:…:6C`; `/join/CODE` rewrite 200 serves invite landing.
- [x] ~~Re-verify the well-known endpoints~~ — re-checked 2026-05-19: AASA 200 `application/json`, body matches expected JSON exactly (Team ID `3SMVT3F46H`, bundle `com.ammadd04.stashai`, paths `["/join/*","/join"]`); assetlinks.json 200 `application/json; charset=utf-8` with SHA-256 `F2:5A:85:F5:65:2B:02:CD:9A:8C:D5:6F:79:D4:5E:F0:BC:7A:6E:9F:B1:47:54:6E:64:3D:60:37:D7:62:34:6C`; `/join/ABC123?k=split` rewrite 200 `text/html` with localStorage code-stash + App Store link `apps.apple.com/app/id6760971684`.
- [ ] **Rebuild iOS + Android via EAS** with the new `associatedDomains` (app.json updated to `applinks:stash.astraai.co.uk`). Universal Links only kick in after the new build is installed. Latest builds before this push were #74 iOS (2026-05-17), predating the app.json change. Preview builds queued 2026-05-19: iOS `c540fd21-b32e-48cc-a386-44e2c5fe857e` (https://expo.dev/accounts/astraiai/projects/stash-ai/builds/c540fd21-b32e-48cc-a386-44e2c5fe857e), Android `bc37534e-bbd3-4067-a9b8-85277c0a019d` (https://expo.dev/accounts/astraiai/projects/stash-ai/builds/bc37534e-bbd3-4067-a9b8-85277c0a019d). Mark this row done once both finish and install OK on hardware.
- [x] ~~Apple AASA validation~~ — **2026-05-20: Apple's `appsearch-validation-tool` has been retired** (URL silently 302s to developer.apple.com homepage even when signed in). Validated instead via Branch's AASA Validator (https://branch.io/resources/aasa-validator/), which reads from Apple's swcd CDN cache (`app-site-association.cdn-apple.com/a/v1/stash.astraai.co.uk`). All six checks green: valid DNS, served over HTTPS, no >400 errors, `content-type: application/json`, JSON validated, **bundle + Team prefix match** (`3SMVT3F46H` + `com.ammadd04.stashai`). Apple's CDN body is byte-identical to origin — iOS devices will read the cached file. The on-device long-press test is the final remaining proof.
- [x] ~~Google statement list tester~~ — verified 2026-05-19 via `digitalassetlinks.googleapis.com/v1/statements:list?source.web.site=https://stash.astraai.co.uk&relation=delegate_permission/common.handle_all_urls`. One statement returned for `com.ammadd04.stashai`, SHA-256 matches, no `errorCode`/`warning` fields, `maxAge ≈ 3600s`. Statement-list tool UI was deprecated 2024 in favor of the API; the API response IS the canonical verification.
- [ ] On-device test: long-press a `https://stash.astraai.co.uk/join/ABC123?k=split` link in iMessage; expect "Open in Stash AI" as the top action. Blocked on the EAS rebuild above.
- [ ] Google Play store listing — `marketing-site/join.html` line 136 still has `Google Play · soon` placeholder. Replace with the live Play Store URL once Android submission lands.

## iOS — Apple App Site Association

Host at the exact URL `https://stashai.app/.well-known/apple-app-site-association`
(no extension, served as `application/json`):

```json
{
  "applinks": {
    "apps": [],
    "details": [
      {
        "appID": "<APPLE_TEAM_ID>.com.ammadd04.stashai",
        "paths": ["/join/*", "/join"]
      }
    ]
  }
}
```

- [ ] Look up `<APPLE_TEAM_ID>` in App Store Connect → Membership → Team ID
      (10-char alphanumeric).
- [ ] File must be served over HTTPS, **no redirect**, content-type
      `application/json`. No `.json` suffix on the path.
- [ ] Verify with: `curl -I https://stashai.app/.well-known/apple-app-site-association`

## Android — Asset Links

Host at `https://stashai.app/.well-known/assetlinks.json`:

```json
[{
  "relation": ["delegate_permission/common.handle_all_urls"],
  "target": {
    "namespace": "android_app",
    "package_name": "com.ammadd04.stashai",
    "sha256_cert_fingerprints": ["<SHA-256 OF SIGNING CERT>"]
  }
}]
```

- [ ] Pull the SHA-256 from EAS:
      `eas credentials --platform android` → "App signing key" →
      "SHA-256 Fingerprint". Hex, colon-separated, UPPERCASE.
- [ ] Verify with Google's Statement List Tester:
      https://developers.google.com/digital-asset-links/tools/generator

## Marketing site — /join/<code> landing page

When a recipient without the app installed taps the link, they land on
`stashai.app/join/<CODE>`. The page must:

- [ ] Show "You've been invited to split a bill on Stash AI"
- [ ] Show App Store + Google Play buttons (deep-link to the listings)
- [ ] Stash the invite code so it survives the install → first open
      (deferred deep link). Options:
      - Branch / AppsFlyer / Adjust SDK (paid but bullet-proof)
      - Lightweight self-host: write code to localStorage + a server-side
        cookie keyed by IP+UA, expose `GET /api/pending-invite` that the
        app calls on first launch
- [ ] Render the same page server-side so social-card previews work in
      iMessage / WhatsApp / Telegram link previews

## App.json reminder

`app.json` already has `ios.associatedDomains: ["applinks:stashai.app", ...]`
and the Android `autoVerify` intent filter for `/join` paths. These will
not actually verify until both `.well-known` files are live — `eas build`
will succeed regardless, but the OS will silently fall back to the browser.

## Verification before submission

- [ ] On iOS Safari, long-press a share link from a test message → menu
      shows **"Open in Stash AI"** as the first option.
- [ ] On Android Chrome, tap the link → opens the app directly, no
      disambiguation dialog ("Open with...").
- [ ] Cold-launch: kill the app, tap the link → app opens and lands on
      the join-split screen with the right code, not the dashboard.

## Owner

Marketing-site work — not in this codebase. Hand off to whoever runs
`stashai.app`. The two JSON snippets above are copy-paste ready once the
Team ID and SHA-256 are filled in.
