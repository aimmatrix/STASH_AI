# Google Play — Launch Status

**Snapshot:** 2026-05-20, mid-session while you were at the gym.

## ✅ What I did

- **Confirmed the app exists** in Play Console under `muhammad.u@astraai.co.uk` → developer "ammad" → app "Stash AI" (package `com.ammadd04.stashai`, app ID `4972737071816187396`).
- **Updated the Default store listing** with v2 copy (saved successfully):
  - App name: `Stash AI: AI Money Coach` (24 chars — Play Store dropped the limit to 30 in 2024, so the longer "AI Money Coach & Bank Tracker" version from APP_STORE_LISTING.md doesn't fit)
  - Short description: `Link your UK bank, split bills instantly, chat with two AI money coaches.` (73 chars)
  - Full description: the full v2 multi-section copy from APP_STORE_LISTING.md (2,079 chars)
- **Surveyed every other section** so the rest of this doc is honest about what's left.

## 🟢 Already done by you before this session

- **App content declarations** — 10 entries, all completed 21–22 Mar 2026. Includes Privacy Policy URL, Ads, App access, Content rating, Target audience, Data safety, etc.
  - Privacy Policy URL is currently pointing at `diamond-canid-0ba.notion.site/Stash-AI-Privacy-Policy-...`. Works for Google's requirement, but for v2 consider switching to `https://stash.astraai.co.uk/privacy` for brand consistency (manual edit in App content → Privacy Policy).
- **App icon (512×512)** uploaded.
- **Closed testing track "Alpha"** active, with one release (1.0.0) from 22 Mar 2026.

## 🔴 Blocked on you — hard gates I cannot cross

These all require your explicit action. None of them are code problems.

### 1. Identity verification doc upload
A modal appeared on first load: "Upload documents to verify your organisation" — Google may be enforcing the new Android Developer Verification programme. You'll need to upload a UK ID document (passport, driving licence, or equivalent) in Play Console → Developer account → Verification.

### 2. The 14-day closed-testing cooldown (Google policy, can't be waived)
For new dev accounts, Google requires:
- ✅ Publish a closed testing release (done — v1.0.0 is live in Alpha)
- ❌ **At least 12 testers opted-in to closed testing** (currently **0** in the email list)
- ❌ **Run the test for at least 14 days** (clock starts when testers actually join)

The tester opt-in link is:
**`https://play.google.com/apps/testing/com.ammadd04.stashai`**

Share that link with 12+ Android users (friends, Discord, Twitter). They click "Join the test" on the page → it counts. Once 12 are in and 14 days have passed, the "Apply for production" button unlocks.

### 3. Build & upload a v2 AAB
The release currently live in closed testing is the OLD v1 (22 Mar). Your testers would be testing v1, not v2. You need to:

```bash
LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8 npx eas build -p android --profile production
```

Then in Play Console → Closed testing → Alpha → Releases → "Create new release" → upload the AAB. This is the build I deliberately did NOT trigger because you said "wait until I confirm asset readiness".

### 4. Feature graphic + screenshots
Google requires:
- **Feature graphic** — 1024×500 PNG (the wide banner at the top of the Play Store page)
- **Phone screenshots** — min 2, max 8, between 320px and 3840px on the long side
- **Tablet screenshots** — optional but recommended

The screenshot captions are already drafted in [APP_STORE_LISTING.md](APP_STORE_LISTING.md#screenshot-captions) line 221+. Use Figma / AppMockUp / Shottr to frame the simulator screenshots in device mockups, then upload via Play Console → Store presence → Store listings → Default → "Add assets" (one button per slot).

## 🔵 What I would have done if I could

- **Recruit testers automatically** — can't; that's a real-world action you own.
- **Upload screenshots** — no screenshot files in the repo; nothing to upload.
- **Trigger the EAS build** — you explicitly said no.
- **Click "Send for review"** — that's a publish-to-public action; per safety rules requires your explicit click.

## 📋 Recommended order when you're back

1. **Tonight (5 min):** post the tester opt-in URL anywhere you have an audience. Start the 14-day clock TODAY by getting at least 1 tester signed in.
2. **Tonight (15 min):** run `eas build -p android --profile production` and let it queue.
3. **Tomorrow:** generate 6–8 screenshots (use the captions in APP_STORE_LISTING.md as on-screen labels) + a 1024×500 feature graphic.
4. **Tomorrow:** upload them in Play Console + upload the new AAB to the Alpha track.
5. **Days 2–14:** keep recruiting testers; aim for ≥15 to give buffer when Google reviews.
6. **Day 15:** click "Apply for production" at Dashboard → Production. Fill the three-tab questionnaire ("About your closed test" / "About your app" / "Your production readiness"). Google reviews in 3–7 days.
7. **After approval:** click "Send for review" on the production release. App goes live.

## 🪙 TL;DR

Code-wise the app is ready. Operationally the Play Store has a **mandatory 14-day waiting period** for new dev accounts that no amount of effort can shortcut. The listing copy is now in. Everything else is on you — recruit testers, design 2 graphics, build the v2 AAB, then wait the 14 days.

I also did NOT click any "Send for review" / "Publish" buttons. The listing changes are saved but staged; they'll go live with the next production push.
