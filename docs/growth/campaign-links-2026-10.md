# Campaign links for the UK and Nigeria message tests (Oct 2026)

Plan §6: one product, two small market tests, a consistent campaign id per placement, the full sequence
measured. These are **proposed messages, not established positioning**:

* UK: "Make your student money last"
* Nigeria: "Know what is left until your next allowance or payday"

Read this with `docs/metrics/attribution-findings-2026-10.md` (what the app can and cannot see) and
`docs/metrics/definitions.md`. Nothing here is published or sent; these are formats and rules.

## 1. Campaign ids

`<market>_<message>_<monYY>[_<placement>]`, lowercase letters and digits, words joined by `_`, **at most 5
words, 40 characters**: `^(uk|ng|gl)_[a-z0-9]+(_[a-z0-9]+){0,4}$`. The app, PostHog and the profile column accept
nothing else (anything else is sent as `other`), so **an id outside this shape is lost**. Never put a name,
handle, email or code in an id.

| Market | Message | Campaign id | Placement variants (examples) |
|---|---|---|---|
| UK | Make your student money last | `uk_student_oct26` | `uk_student_oct26_ig`, `uk_student_oct26_tt`, `uk_student_oct26_uni` |
| Nigeria | Know what is left until payday / allowance | `ng_payday_oct26`, `ng_allowance_oct26` | `ng_payday_oct26_wa` (WhatsApp), `ng_payday_oct26_ig` |

The channel goes in `utm_source` (`tiktok`, `instagram`, `snapchat`, `whatsapp`, `youtube`, `creator`, `qr`,
`web`, `share`; anything else reads `other`). The medium goes in `utm_medium` (`creator`, `community`, `social`,
`paid_social`, `cpc`, `qr`, `referral`, `web`, `store`, `organic`). One id per placement, and keep a ledger (§6).

## 2. Link formats

### 2a. App Store (iOS)

```
https://apps.apple.com/gb/app/id6760971684?pt=<PROVIDER_TOKEN>&ct=<campaign id>&mt=8
```

Create it in App Store Connect → App Analytics → Campaign Links (it fills in `pt`); set the campaign name to the
campaign id. **The app never sees it.** Apple reports downloads per campaign, aggregated, and withholds campaigns
below its privacy threshold. It shows up in the scorecard only through the store export: put weekly
"first-time downloads" per campaign into `store_downloads.json` (`week_start`, `store: "app_store"`, `market`,
`campaign`, `downloads`) and section 1a sets it beside first opens for the same week and market.

### 2b. Google Play (Android), the one that reaches the app

```
https://play.google.com/store/apps/details?id=com.ammadd04.stashai&referrer=utm_source%3Dtiktok%26utm_medium%3Dcreator%26utm_campaign%3Dng_payday_oct26
```

(`referrer` is the URL-encoded string `utm_source=…&utm_medium=…&utm_campaign=…`.) On first launch the app reads
the Play Install Referrer, records `source`, `medium`, `campaign`, **method `play_install_referrer`,
confidence `high`** (an unlinked Play install is `google_play` / `organic`, confidence `low`), sends one
`attribution_recorded` event, sets the `acquisition_*` person properties and, after sign-up, writes
`profiles.acquisition_*`. Play Console also reports UTM acquisition in its statistics; export it into
`store_downloads.json` (`store: "play"`) the same way. **Unverified on a release device** until the owner
installs once from such a link and checks the event.

### 2c. Creator codes (both platforms; the strongest evidence)

Give the creator a code to say or write ("use code JSMCC"). When the person redeems it in the app
(`components/CreatorPromoCard.tsx`) the record becomes **source `creator`, method `creator_code`,
confidence `high`**, campaign = the public code (letters and digits, up to 24). This is the only attribution
that works identically on iOS and Android and survives a store round trip. Codes are created in the creator
promo tooling, not here. Scorecard: 1b by source and campaign.

### 2d. Web money-check hand-off

The money check on stashai.co.uk produces a code and the links `https://stashai.co.uk/audit/<CODE>` or
`stashai://web-audit/<CODE>`. Opening one in the app records **source `web_money_check`, method `web_handoff`,
confidence `high`**; a claimed hand-off is also derived for older accounts. The code is never recorded. A
"start" click or a code copy is not an install: the funnel counts it only when a first open and an account follow.

**Gap (website, not done):** the store buttons on stashai.co.uk (`marketing-site/index.html:815,849,853`,
`audit.html`, `invite-friend.html`, `join.html`) carry **no campaign parameters**, and the site has no
analytics, so a web visit that ends in a store install is unattributed. To fix: add `&ct=web_<page>` to the App Store links and
`&referrer=utm_source%3Dweb%26utm_medium%3Dweb%26utm_campaign%3Dgl_<page>` to the Play links, per page, and
register the ids in the ledger. This is a website deploy, not an app release.

### 2e. Links that open the app after install (deep links)

```
https://stashai.co.uk/join/<CODE>?utm_source=<source>&utm_medium=<medium>&utm_campaign=<campaign id>
```

Only links that **open the app** can fire `deep_link_opened`. Today those are `/join`, `/add-friend`, `/audit`
and the `stashai://` scheme. A campaign utm on one of them within **7 days of install** also feeds the source
record (method `deep_link`, confidence `medium`); `utm_source` of `email`, `push` or `lifecycle` never does (those
are re-engagement). Other site paths, including the lifecycle email CTAs, open Safari or Chrome, not the app. This
is not a way to attribute a store install: the link has to be opened after the app is installed.

## 3. How each shows up in the scorecard

| Link | In the app | Scorecard section | Reads as |
|---|---|---|---|
| App Store campaign link | nothing | 1a (store export beside first opens) | aggregate per campaign, thresholded; `unknown` per person |
| Play referrer | `attribution_recorded` | 1a source table, 1b | `play_install_referrer`, high |
| Creator code | `creator_code_redeemed` + record | 1b | `creator_code`, high |
| Web hand-off | record | 1b | `web_handoff`, high |
| Deep link utm | `deep_link_opened` + record | 1a, 1b | `deep_link`, medium |
| AppsFlyer OneLink (not set up) | conversion callback | 1a, 1b | `appsflyer`, medium; "Organic" = `unknown`, low |

Rates carry numerator, denominator, market, build or flow and the window. Aim for **30 genuine first opens per
market** before reading a campaign directionally; fewer means you learned about distribution capacity, not that
the message lost. Read first-week repetition after ≥ 50 eligible accounts and week-4 retention after ≥ 50
fully observed accounts. Run each campaign two weeks, then let the retention window mature.

## 4. Rules for every placement

* One id, one placement, one ledger line. Never reuse an id for a different message.
* Adults only while the under-18 review is open. Founder-made demonstrations use synthetic money data.
* Never tag a link with anything personal. Never paste a referral code or hand-off code into a campaign.
* Do not message community members en masse. Ask first.

## 5. Ledger (copy into the owner's sheet)

| Campaign id | Message | Channel (`utm_source`) | Placement | Start | End | App Store link | Play link | Founder hours | Cash £ |
|---|---|---|---|---|---|---|---|---|---|
| `uk_student_oct26` | Make your student money last | | | | | | | | |
| `ng_payday_oct26` | Know what is left until payday | | | | | | | | |
