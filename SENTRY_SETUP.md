# Sentry — 10-minute setup

The SDK is already wired in [app/_layout.tsx](app/_layout.tsx) (lines 183–192). It's a no-op until you give it a DSN. You just need to:

1. Create a free Sentry account.
2. Create a React Native project inside it.
3. Copy the DSN into your env.
4. Verify a test event lands.

That's the whole thing. ~10 minutes.

---

## Step 1 — Create the account (2 min)

1. Open <https://sentry.io/signup/>.
2. Sign up with your Google account (`muhammad.u@astraai.co.uk` is fine — keeps it consistent with your TL console). Free tier covers 5,000 errors / 10,000 performance events per month — plenty for launch.
3. When asked for the organisation slug, use something like `astra-ai` or `stashai`.

## Step 2 — Create the project (2 min)

1. On the welcome screen Sentry will prompt: *"What are you building?"* → pick **React Native**.
2. Project name: `stash-ai-mobile` (or whatever you like).
3. Skip the "Install the SDK" instructions — we've already done that.
4. Sentry will land you on a page showing your **DSN** — a URL that looks like:
   ```
   https://abcdef1234567890@o4505123456.ingest.sentry.io/4505999999
   ```
   Copy that.

## Step 3 — Add the DSN to your env (3 min)

### Local dev `.env`
Open `/Users/ammad/Downloads/Projects/STASH_AI-v2/.env` and add (or update — there's already a placeholder line):

```
EXPO_PUBLIC_SENTRY_DSN=<paste the DSN you copied>
```

### EAS secrets (production builds — required)
Run this once so future production builds embed the DSN:

```bash
eas secret:create --scope project --name EXPO_PUBLIC_SENTRY_DSN --value "https://abcdef@o....ingest.sentry.io/..."
```

(Already documented in [DEPLOYMENT_ENV.md](DEPLOYMENT_ENV.md) line 17.)

## Step 4 — Verify a test event lands (3 min)

Sentry's project dashboard has a built-in **"Try Sentry now"** button that fires a test event from their backend — no code change needed. Click it; you should see one event appear in *Issues* within 30 seconds.

That confirms the project + DSN are wired. ✅

### To verify the app itself reports

The code has `enabled: !__DEV__` — Sentry is intentionally OFF in dev mode so test errors don't pollute prod telemetry. To verify the real app reports:

**Option A (recommended):** wait for the next prod / TestFlight build. Force-quit + reopen, do anything that triggers an error, watch Sentry.

**Option B (faster):** flip `enabled` to `true` temporarily in [app/_layout.tsx](app/_layout.tsx) line 190, run the app locally with the DSN set, throw a test error (e.g. tap a debug-only "Throw" button — I can add one if you want), confirm Sentry receives it, then flip `enabled` back to `!__DEV__`.

---

## What you get out of this

- **Every crash** in production auto-reports with stack trace + device + OS version + breadcrumb of the last few interactions before the crash.
- **Source maps**: if your EAS build pipeline runs the Sentry source-map upload (the one we worked around in the iOS build via `SENTRY_DISABLE_AUTO_UPLOAD=true` — that was a *dev-build* expedient; the production build phase should upload source maps and Sentry will deminify stack traces back to your TypeScript source).
- **Performance traces** at 20% sample rate (the `tracesSampleRate: 0.2` in the init). Lets you spot slow screens.

## Things to also configure (optional, takes <5 min in Sentry UI)

- **Alerts** → create a rule that emails `muhammad.u@astraai.co.uk` when a new issue is seen in the production environment. So you don't have to remember to check the dashboard.
- **Release tracking** → in Sentry Settings → Releases, enable. Tag each EAS build with its commit so you can correlate crashes to a specific version.
- **Slack integration** (if you use Slack) → 2-click setup, fires alerts into a channel.

---

## TL;DR for the impatient

1. Sign up at sentry.io.
2. Pick React Native, get the DSN.
3. `eas secret:create --scope project --name EXPO_PUBLIC_SENTRY_DSN --value "<DSN>"` + paste into `.env`.
4. Tap "Try Sentry now" to confirm.
5. Done.

If you want me to add the in-app "Throw test error" debug button or set up release tagging in the EAS build hook, say the word.
