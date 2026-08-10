# App Store release notes — 2.1.4

Paste the block below into **What's New in This Version** in App Store Connect.
UK English.

Ships everything merged after build 100 (2.1.3): the Aug-10 batch (PR #51),
the Claude Design redesign wave, and the auth/config fixes.

---

```
Everything's free until 31 August — every Pro feature, no card needed.

A FRESH LOOK
• Pots, the monthly budget editor, and the weekly recap have all been rebuilt
• Joining a shared goal is now one clean sheet instead of a cramped form
• Goal chats got avatars, and contributions land as proper money moments — not another grey bubble

KNOW WHEN YOU'LL BE DEBT-FREE
• Your dashboard now shows the month your last debt clears
• See exactly who owes what, person by person, across every split bill

SPLIT BILLS AND STATEMENTS
• Import a statement and last month's transactions fill in your Recent Activity
• Tidy up your dashboard — the Family card can now be hidden

ATLAS GOT SHARPER
• Redesigned heat slider: dial the roast from gentle nudge to full flame

SIGNING IN, SORTED
• Signed up with Google or Apple? You can now set a password from Settings
• Change Password explains itself instead of showing an unwinnable form

FIXES
• The join-goal input stays above the keyboard
• Swipe-to-reply in goal chat no longer swallows scrolling
• Photo moderation stops rejecting perfectly good avatars
```

---

## Engineering notes (not for App Store Connect)

- `fix(envCheck)`: static `process.env` access so `EXPO_PUBLIC_*` vars actually
  inline in production Hermes bundles (Sentry REACT-NATIVE-GA-2). Without this
  the startup guard false-positives and throws on correctly configured builds.
- `scripts/check-env.js` (`npm run check:env production`) guards `.env` ⇄ EAS
  environment drift. It is wired as `eas-build-pre-install`.
- Known gap at time of writing: `POSTHOG_HOST`, `POSTHOG_PROJECT_TOKEN`,
  `EXPO_PUBLIC_AMAZON_ASSOC_TAG` and `EXPO_PUBLIC_SKIMLINKS_ID` are absent from
  the EAS `production` environment, so they inline as `undefined`. This is
  pre-existing — it affects the shipped 2.1.3 build too — and means product
  analytics and affiliate tags are inert in store builds. See the checklist in
  the handoff notes.
