# stash.astraai.co.uk marketing site

Static landing page + Universal Link verification files for `stash.astraai.co.uk`.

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

`app.json` declares `applinks:stash.astraai.co.uk` (iOS) and an `autoVerify` intent
filter for `/join` (Android). Neither platform will actually open the app
for `https://stash.astraai.co.uk/join/<CODE>` links until the two `.well-known`
files below are live at the right URLs with the right MIME type. Until
then we fall back to the legacy `stashai://join-{split,goal}/<CODE>`
custom scheme — works in-app, but link previews and pasted links degrade.

## Required: fill in two placeholders before deploying

### 1. `<APPLE_TEAM_ID>` in `.well-known/apple-app-site-association`

Find it in App Store Connect:
- Sign in at https://appstoreconnect.apple.com
- Click your name (top-right) → **Edit Profile** (or **App Store Connect**
  → **Users and Access** → **Integrations** → **API Keys** also shows it)
- The 10-character alphanumeric ID under your account name is the Team ID.

Or via Apple Developer:
- https://developer.apple.com/account → **Membership details** → **Team ID**

Replace `<APPLE_TEAM_ID>` in the file. Bundle ID stays `com.ammadd04.stashai`.

### 2. `<SHA_256_FINGERPRINT>` in `.well-known/assetlinks.json`

This is the **app signing key** SHA-256 (the one Google ultimately uses,
NOT your upload key). Two ways to get it:

**a) From Play Console (after first upload):**
- Play Console → **Setup** → **App integrity** → **App signing**
- Copy **SHA-256 certificate fingerprint** (already colon-separated UPPER hex).

**b) From EAS (interactive — needs a TTY):**
```bash
eas credentials --platform android
# → select your build profile → "App signing key" → SHA-256 Fingerprint
```

Paste the fingerprint into the `sha256_cert_fingerprints` array.
Format: colon-separated UPPERCASE hex (e.g. `AB:CD:12:34:...`).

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
`stash.astraai.co.uk`**.

### Netlify

```bash
cd marketing-site
npx netlify-cli deploy --prod
```

Or connect this folder via Git → Netlify dashboard → **Domain settings**
→ point `stash.astraai.co.uk` at the deploy.

### Cloudflare Pages

Push `marketing-site/` to a GitHub repo, then:
- Cloudflare dashboard → **Workers & Pages** → **Create application**
  → **Pages** → **Connect to Git**
- Build settings: framework preset **None**, build command empty,
  publish directory **`/`** (root of the connected folder).
- Add custom domain `stash.astraai.co.uk`.

## Verify after deploy

After DNS is pointed at the host:

```bash
# AASA must return 200, Content-Type: application/json, no redirect
curl -I https://stash.astraai.co.uk/.well-known/apple-app-site-association
curl    https://stash.astraai.co.uk/.well-known/apple-app-site-association

# assetlinks.json
curl -I https://stash.astraai.co.uk/.well-known/assetlinks.json
curl    https://stash.astraai.co.uk/.well-known/assetlinks.json
```

Both should show `Content-Type: application/json` and return the file
contents (not a redirect to the index page).

Then use Apple's and Google's validators:

- Apple: https://search.developer.apple.com/appsearch-validation-tool/
  (enter `stash.astraai.co.uk`)
- Google: https://developers.google.com/digital-asset-links/tools/generator
  (enter `stash.astraai.co.uk`, `com.ammadd04.stashai`, the SHA-256)

## End-to-end test (after deploy)

1. **iOS Safari long-press**: copy a link like `https://stash.astraai.co.uk/join/ABC123?k=split`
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

Add a CNAME for `stash.astraai.co.uk` pointing at the host
(Vercel: `cname.vercel-dns.com`). Vercel/Netlify both autoprovision
SSL via Let's Encrypt — wait ~5 minutes after the DNS change before
re-testing.

## App Store / Play Store URLs

The two `index.html` / `join.html` files have placeholder `idAPPLE_APP_ID`
in the App Store URL. After the app is approved:
- App Store Connect → your app → **App Information** → **Apple ID**
  (a 10-digit number, NOT the bundle ID). Replace `idAPPLE_APP_ID` with
  `id<that number>`.
- The Google Play URL is already correct (`?id=com.ammadd04.stashai`)
  and will work as soon as the app is published.
