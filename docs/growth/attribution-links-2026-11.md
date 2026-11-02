# Campaign links for the organic growth sprint (Nov 2026)

Stream G of `docs/strategy/organic-growth-2026-11/WORKSTREAMS.md`. Growth is organic only: the founder's videos,
friends, Reddit, X and creators paid in free Pro. Every place a link goes gets its own campaign id, so we can
tell which one brought installs.

This builds on `docs/growth/campaign-links-2026-10.md`. That doc defines the id rule, the link formats and the
ledger; read it first. **Nothing here is published.** The owner creates the App Store links and posts everything.

## 1. What each signal can tell us

| Signal | iOS | Android | Strength |
|---|---|---|---|
| App Store campaign link (`ct=`) | Only App Store Connect totals per campaign. The app never sees it, and Apple hides campaigns with fewer than 5 downloads in the period | — | Weak, aggregate |
| Play referrer (`&referrer=utm_…`) | — | The app reads it on first launch: method `play_install_referrer`, confidence high | Strong |
| Creator code typed in the app | Yes | Yes | Strongest: method `creator_code`, confidence high |
| "How did you hear about Stash?" (new, account step + first-use card) | Yes | Yes | Low, self-reported. Never replaces a link or a code |

On iOS, most installs will only ever show up as the person's own answer or a creator code. Ask creators to say
their code out loud **and** put it in the caption.

## 2. Campaign ids for November

The rule from the October doc still applies: `^(uk|ng|gl)_[a-z0-9]+(_[a-z0-9]+){0,4}$`, at most 40 characters,
and no names, handles, emails or codes. The channel goes in `utm_source`, which now also accepts `reddit`, `x`
and `friend`.

| Placement | Campaign id | utm_source | utm_medium |
|---|---|---|---|
| Founder TikTok | `uk_spend_nov26_tt` | `tiktok` | `social` |
| Founder Instagram Reels | `uk_spend_nov26_ig` | `instagram` | `social` |
| Founder YouTube Shorts | `uk_spend_nov26_yt` | `youtube` | `social` |
| Reddit posts | `uk_spend_nov26_rd` | `reddit` | `community` |
| X / Twitter | `uk_spend_nov26_x` | `x` | `social` |
| Friends' stories and group chats | `uk_spend_nov26_fr` | `friend` | `referral` |
| Creator *n* (one id per creator; the number is on the ledger, never the handle) | `uk_spend_nov26_cr1`, `_cr2`, … | `creator` | `creator` |
| Bank-linking launch week (dates from stream A) | `uk_banklink_launch` | per channel | per channel |
| Nigeria posts, if any | `ng_spend_nov26_<placement>` | per channel | per channel |

## 3. The links

**App Store (iOS):** create each one in App Store Connect → App Analytics → Campaign Links. That fills in the
provider token (`pt`), which isn't in the repo. Set the campaign name to the id above. The resulting link looks like:

`https://apps.apple.com/gb/app/id6760971684?pt=<PROVIDER_TOKEN>&ct=uk_spend_nov26_tt&mt=8`

**Google Play (Android):** these need no setup. Swap the source, medium and id for each row:

| Placement | Link |
|---|---|
| TikTok | `https://play.google.com/store/apps/details?id=com.ammadd04.stashai&referrer=utm_source%3Dtiktok%26utm_medium%3Dsocial%26utm_campaign%3Duk_spend_nov26_tt` |
| Instagram | `https://play.google.com/store/apps/details?id=com.ammadd04.stashai&referrer=utm_source%3Dinstagram%26utm_medium%3Dsocial%26utm_campaign%3Duk_spend_nov26_ig` |
| YouTube | `https://play.google.com/store/apps/details?id=com.ammadd04.stashai&referrer=utm_source%3Dyoutube%26utm_medium%3Dsocial%26utm_campaign%3Duk_spend_nov26_yt` |
| Reddit | `https://play.google.com/store/apps/details?id=com.ammadd04.stashai&referrer=utm_source%3Dreddit%26utm_medium%3Dcommunity%26utm_campaign%3Duk_spend_nov26_rd` |
| X | `https://play.google.com/store/apps/details?id=com.ammadd04.stashai&referrer=utm_source%3Dx%26utm_medium%3Dsocial%26utm_campaign%3Duk_spend_nov26_x` |
| Friends | `https://play.google.com/store/apps/details?id=com.ammadd04.stashai&referrer=utm_source%3Dfriend%26utm_medium%3Dreferral%26utm_campaign%3Duk_spend_nov26_fr` |
| Creator 1 | `https://play.google.com/store/apps/details?id=com.ammadd04.stashai&referrer=utm_source%3Dcreator%26utm_medium%3Dcreator%26utm_campaign%3Duk_spend_nov26_cr1` |

The `reddit`, `x` and `friend` sources only reach PostHog and the profile as themselves once
`feat/attribution-funnel-events` ships in an update. Until then they arrive as `other`, but the campaign id still
comes through.

**One bio link for both stores:** link-in-bio tools can't detect the device reliably. Put both store links in the
bio (iPhone / Android), or point the bio at the marketing site's download page if it already passes the campaign
through. Check that before relying on it.

**Creator codes:** two kinds exist.
- **In-app gift codes, no card, both platforms:** `JSMCC` (one month) and `HAMZIZI` (7 days).
- **App Store offer codes, card-backed 7-day trial, iPhone only:** `QUIET`, `JUJU` and `NURRY`. `JUJU` and
  `NURRY`'s in-app rows were still drafts on 10 Oct.

Check each code's status before giving it out again. New creators need a new code from the owner; steps are in
stream D's kit.

## 4. The funnel to build in PostHog (project 156279; the owner builds it, nothing is created by the app)

One funnel, conversion window 14 days, broken down by `acquisition_source` (person property) and
`app_platform`:

1. `Application Installed` (first open)
2. `onboarding_started`
3. `sign_up`. It now fires on the email path too, which was 7 of 10 before.
4. `first_value_reached` (the existing first-value event; check its definition in `lib/analyticsCatalogue.ts`).
   Use `expense_saved` as a cross-check.
5. `paywall_viewed`
6. `paywall_plan_selected` (new)
7. `purchase_started` (new)
8. `purchase_succeeded` (new)

Add a second, small insight: a count of `purchase_failed` by `error_code`, and `purchase_cancelled`, by week.
That separates "didn't want to pay" from "couldn't pay".

A self-reported answer is in `acquisition_source_answered` (`source`, `placement`) and the person property
`self_reported_source`. Report it beside, not instead of, the link and code attribution.

## 5. Weekly ledger (Mondays)

Keep one row per placement in the sprint tracker (stream C/D):
- the date it was posted;
- the campaign id;
- views;
- App Store campaign downloads (or "<5");
- Play referrer installs;
- self-reported answers;
- sign-ups;
- first money actions.

Judge a channel on installs and first money actions, not views.
