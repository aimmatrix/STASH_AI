# I — Make the 14-day clock reach people (handoff, 2 Nov 2026)

Branch `feat/pilot-reach` (worktree `t3-461cd6ed`), off origin/main 97c0302a. Committed locally only:
nothing pushed, built, published, deployed, sent or written to prod.

## Handoff

**What was done**
1. **Next store build (2.3.6), config only.** Store build 154 shipped with the pilot off because it was cut on
   26 Oct, before `STASH_ACCESS_PILOT=1` and `STASH_BOT_ONBOARDING=1` were set in the EAS production environment.
   Both are set there now (read-only `eas env:list --environment production`, 2 Nov). `eas.json`
   `build.production` now names `"environment": "production"` explicitly, which is the same source `ota:prepare` reads.
   The flags are deliberately NOT hard-coded in eas.json, so the store build and the OTA can't drift apart.
   A test guards both points. `app.config.js` has a comment saying where the flag comes from.
2. **OTA-deliverable fixes (iOS/Android 2.3.5 runtime):**
   - The start notice now also opens when a launch lands somewhere other than Home. It only opens on calm,
     read-only screens: the Spending, Calendar, Goals list, Friends and Profile tabs, plus Runway, Net worth,
     Cashflow, Money plan, Obligations and Debts. Never on chat, scan, import, sign-up, offers or the access
     screens themselves. It waits until the route has held still for 1.5 s, the splash and vault are gone and no
     quick-add sheet is open. Home and the other screens share one opening per account per session
     (`hooks/useHomeAccessArrival.ts`, `lib/access/accessLandingRoutes.ts`, `components/access/AccessLandingArrivalHost.tsx`).
   - Neither path opens the notice while the legacy username form covers the screen, because opening the notice
     starts the 14 days. That would be a clock started out of sight (`lib/access/launchTakeoverHold.ts`).
   - Returning accounts that never finished onboarding (case 627af587) now go to Home instead of the stranger
     Welcome. "Returning" means the account is 3+ days old and this device has no plan in progress (a draft still on
     Welcome doesn't count). Someone with a draft past Welcome still resumes onboarding where they left off. Brand-new
     sign-ups are unchanged (`lib/authRoute.ts` `isReturningAccount`, wired in `context/AuthContext.tsx` and keyed
     on `user?.id`).
3. **Copy.** The "Free is ending" email source no longer says "Your 14 days start right away". This is for future
   sends only: it isn't deployed, and `TOUCH_KEY` is unchanged, so nobody who already got it gets it again.
   Drafts for the 4 stuck people are below.

**What was verified, and how**
- `__tests__/pilotReach.test.tsx` covers the returning-account rule and routes, the calm-route allow-list, and
  the off-Home opening: delay, route reset, busy, username-form hold, not armed, retry label, terminal stamp, and
  one opening shared with Home. It also checks that Home waits under the username form, plus source-level wiring
  and the eas.json and email guards.
- `authRoute`, `homeArrival`, `launchTakeovers` and `authContextTokenRefresh` pass. That last one needed
  `readPlanDraft` added to its planDraft mock.
- `npx tsc --noEmit`: exit 0. `eslint` on every changed TS/JS file: exit 0.
- Full jest run: 1159 suites pass. Remaining failures:
  - `marketingSiteContent`: 2 failures, already on origin/main since 4375508d; no marketing files are touched here.
  - `chargeMatching.stress`: a timing failure under full load; it passes when run on its own.
- **Not device-tested.** Per `docs/deploy/ota-safety.md` this needs a release-build device test before any OTA.

**What the owner must do**
1. Decide whether to ship this as an OTA (normal `npm run ota:prepare` / `ota:publish` path, device test first).
   The served manifest commit must be an ancestor of this branch's base.
2. Before cutting 2.3.6, re-run `eas env:list --environment production` and confirm both flags still read `1`.
3. After the OTA is live (not before), send the reopen message below to the 4 people. 627af587 especially needs
   the routing fix first, or they land on Welcome again.

**Open questions**
- Should Home show an un-onboarded returning account a "finish setting up" card? This change sends them to Home
  with the runway's own "start one" empty state and nothing more ("delete before you add").
- A signed-in person who reaches the onboarding Welcome still sees "Log in", which signs them out (pre-existing).

## Native build: should the first launch after a store update apply a waiting OTA?

**Recommendation: no change to expo-updates in 2.3.6.** Keep `fallbackToCacheTimeout: 0` and don't add a
JS reload.

- **The actual cause goes away.** The pilot was missing on first launch only because the binary's embedded flag was
  off. In 2.3.6 the embedded bundle is built from current main with the flag on, so the first launch already shows
  the notice. A later OTA only adds fixes on top.
- **Raising `fallbackToCacheTimeout` is a tax on every cold launch.** expo-updates has no "first launch only"
  setting. A non-zero timeout makes every cold launch wait on the update check (and the download, up to the
  timeout) behind the splash, on bad networks included. That costs everyone, every day, for a one-off gain.
- **A JS reload is the riskier option.** The safe version would run only when `Updates.isEmbeddedLaunch`, only while
  the splash still covers the screen (so nobody is mid-entry), once per runtime (no loop), capped at ~2.5 s. But:
  - a full bundle rarely finishes downloading inside a splash, so it would seldom fire;
  - `reloadAsync` on RN 0.81.5 New Architecture is unproven here (we have a known dev-reload deadlock on this RN);
  - a bad reload is a launch failure in a binary we can't OTA out of.

  If the owner wants it anyway, it should land as its own change and be device-tested on a release build first.
- **Mid-entry:** with no reload, nothing ever interrupts someone typing. The OTA still applies on the next cold
  launch, as today.

## Copy

### Corrected "Free is ending" paragraph (future sends only; already in the function source)

> To get it, update Stash from the App Store and open it. Your 14 days start when Stash shows you the screen
> that says so, with the exact day they end. If you don't see it, close Stash and open it again.

### Draft: "reopen Stash to start your 14 days" (for the 4 stuck people; NOT sent)

These are the 4 UK people on iOS 2.3.5 who opened the app once on the embedded bundle:
9b1e542f, d7d45d1e, f8a7b811, 627af587. Send only after the stream I OTA is live. Nothing starts a clock until
they see the notice in the app.

**Push** (title / body):
> Your 14 days of Pro are ready
> Open Stash to start them. You'll see the exact day they end. No card, nothing to pay.

**Email**
- Subject: Your 14 days of Stash Pro haven't started yet
- Body:
  > Hi {first name or "there"},
  >
  > You updated Stash, but your 14 free days of Stash Pro haven't started yet. They only start when Stash shows
  > you the screen that says so.
  >
  > Open Stash now. If you don't see that screen, close Stash fully and open it once more.
  >
  > Your 14 days start from that moment, not from when we sent this email. The screen shows you the exact day
  > they end. No card, nothing to pay, and nothing is charged afterwards unless you choose Pro.
  >
  > If anything looks wrong, just reply. It comes straight to me.
  >
  > {founder signature}
- Button: Open Stash
