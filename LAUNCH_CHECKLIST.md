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
