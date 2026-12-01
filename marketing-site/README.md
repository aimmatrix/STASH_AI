# stashai.co.uk marketing site

Static landing page + Universal Link verification files for `stashai.co.uk`.

## What's here

```
marketing-site/
├── index.html                              # Root landing
├── join.html                               # Served at /join/<CODE>
├── .well-known/
│   ├── apple-app-site-association          # iOS Universal Link proof
│   └── assetlinks.json                     # Android App Links proof
├── vercel.json                             # Vercel rewrites + JSON MIME
├── netlify.toml                            # Netlify alt
├── _headers                                # Cloudflare Pages / Netlify alt
└── _redirects                              # Netlify rewrite alt
```

## Why this exists

`app.json` declares `applinks:stashai.co.uk` (iOS) and an `autoVerify` intent
filter for `/join` (Android). Neither platform will actually open the app
for `https://stashai.co.uk/join/<CODE>` links until the two `.well-known`
files below are live at the right URLs with the right MIME type. Until
then we fall back to the legacy `stashai://join-{split,goal}/<CODE>`
custom scheme — works in-app, but link previews and pasted links degrade.

## App-link identity values

The checked-in association files already contain the production identities:

- Apple app ID: `3SMVT3F46H.com.ammadd04.stashai`
- Android package: `com.ammadd04.stashai`
- Android Play app-signing SHA-256 and upload-key SHA-256: stored in
  `.well-known/assetlinks.json`. Play installs use the app-signing fingerprint;
  the upload-key fingerprint also supports directly installed test builds.

If either signing identity changes, update the corresponding association file
before releasing that build.

## Security headers

Every page is sent with a Content-Security-Policy and the usual browser
protections (no framing, no MIME sniffing, no camera/mic/location). They live in
the `headers` list of `vercel.json`, which is generated:

```bash
node scripts/site/build-security-headers.js
```

Run it again, and commit the result, after you:

- edit an inline `<script>` in `reset-password.html` or `audit.html` (those two
  pages only run scripts whose hash is in the policy, so an edited script is
  blocked on the live site until you regenerate);
- add, rename or remove a `<script src>` on `audit.html` (that page may only load
  the script files named in its policy; they are allowed on stashai.co.uk and
  www only, so /audit's script files are blocked on preview addresses);
- make any page load from, or send to, a new outside host (add the host in the
  script first, or the browser blocks it).

`__tests__/siteSecurityHeaders.test.ts` fails if you forget. Run it before a deploy.

## Deploy

Pick one. All three serve the same files; pick whichever you already use.

### Vercel (recommended — cleanest AASA MIME handling)

```bash
cd marketing-site
npx vercel
# follow the prompts; for production:
npx vercel --prod
```

Then in the Vercel dashboard: **Project → Settings → Domains → Add
`stashai.co.uk`**.

### Netlify

```bash
cd marketing-site
npx netlify-cli deploy --prod
```

Or connect this folder via Git → Netlify dashboard → **Domain settings**
→ point `stashai.co.uk` at the deploy.

### Cloudflare Pages

Push `marketing-site/` to a GitHub repo, then:
- Cloudflare dashboard → **Workers & Pages** → **Create application**
  → **Pages** → **Connect to Git**
- Build settings: framework preset **None**, build command empty,
  publish directory **`/`** (root of the connected folder).
- Add custom domain `stashai.co.uk`.

## Verify after deploy

After DNS is pointed at the host:

```bash
# AASA must return 200, Content-Type: application/json, no redirect
curl -I https://stashai.co.uk/.well-known/apple-app-site-association
curl    https://stashai.co.uk/.well-known/apple-app-site-association

# assetlinks.json
curl -I https://stashai.co.uk/.well-known/assetlinks.json
curl    https://stashai.co.uk/.well-known/assetlinks.json
```

Both should show `Content-Type: application/json` and return the file
contents (not a redirect to the index page).

Then use Apple's and Google's validators:

- Apple: https://search.developer.apple.com/appsearch-validation-tool/
  (enter `stashai.co.uk`)
- Google: https://developers.google.com/digital-asset-links/tools/generator
  (enter `stashai.co.uk`, `com.ammadd04.stashai`, the SHA-256)

## End-to-end test (after deploy)

1. **iOS Safari long-press**: copy a link like `https://stashai.co.uk/join/ABC123?k=split`
   into iMessage. Long-press the bubble. The first action should read
   **"Open in Stash AI"**, not "Open in Safari".
2. **Android Chrome tap**: tap the same link. The app should open
   directly with no disambiguation dialog.
3. **Cold launch**: kill the app, tap the link. The app should open and
   land on the join screen with the right code (not the dashboard).
4. **App not installed**: tap the link on a fresh device. You should land
   on `join.html`, see the code displayed prominently, and have App Store
   + Google Play buttons.

## DNS

The domain is attached to the Vercel `marketing-site` project. When DNS is
managed outside Vercel, configure the provider with Vercel's current values:

- Apex (`@`) A record: `76.76.21.21`
- `www` CNAME: `cname.vercel-dns-0.com`

Remove conflicting Squarespace web A/CNAME records, but preserve unrelated
TXT/MX records. Vercel provisions TLS automatically after DNS validates.

Customer support intentionally remains at `support@stashai.co.uk`, whose mail
routing is managed separately from the Stash AI website domain.

## App Store / Play Store URLs

The marketing pages use the production Apple app ID `6760971684`. The Google
Play URL uses `com.ammadd04.stashai` and will work when that listing is public.

**Branch `site/google-play-live-v2`** (= `site/web-audit-live` plus the Play
change) live-links the Play Store badges/CTAs across every page (index, join,
invite-friend, invite-goal, reset-password, audit) in place of the previous
"coming soon" placeholders. On the invite pages and the money check, an
Android visitor who doesn't have the app is sent to the Play listing (as iOS is
sent to the App Store); desktop visitors are never bounced. It supersedes
`site/google-play-live`, which was cut from an older base and would wipe the
money-check page and the invite-page fixes if it were ever deployed. The Play
listing is not public yet, so its store page 404s until Google approves it, and
this branch must NOT be deployed until
`https://play.google.com/store/apps/details?id=com.ammadd04.stashai` returns
200. Verify that before merging/deploying.

## Stash pet playground (`/pet`)

`pet/index.html` is the 3D Stash pet tester page (copy of
`docs/design/stash-pet-playground/index.html` plus analytics). It is
`noindex` and not linked from the landing page; share it as
`https://stashai.co.uk/pet?ref=<cohort>`.

PostHog (project 156279, EU) with the app's public token. No autocapture, no
recordings, no person profiles. Every event carries `is_tester: true`,
`traffic_type: 'tester'`, `app_surface: 'pet_playground'` and `tester_ref`
(the `?ref=` value), so filter on `app_surface = 'pet_playground'`.

Events: `pet_opened {returning, screen}`, `pet_ready {ms}`,
`pet_load_failed {reason}`, `pet_tab_opened {tab}`, `pet_life_played`,
`pet_life_stage_viewed {stage, source}`, `pet_life_finished`, `pet_rebooted`,
`pet_charged {from}`, `pet_item_worn {slot, item, price, stage}`,
`pet_costume_worn {costume, price, source}`,
`pet_colour_changed {colour, price, source}`, `pet_face_changed {face, price, source}`,
`pet_light_changed {light, price, source}`, `pet_tapped {part, stage}`,
`pet_surprise_me {tab, result}`, `pet_daily_check_shown`,
`pet_daily_check_answered {answer: yes|maybe|no}` (asked once per device after
a full life playback).

If the playground source changes, copy it over again and re-apply the
`track(...)` calls (search for `track(` in `pet/index.html`).
