# Email to TrueLayer — Production AISP approval request

> Draft ready to send. Replace anything in `[brackets]` before hitting send.
> Update the sign-off if you'd rather use a different name or email.

---

**To:** sales@truelayer.com
**Cc:** [optional: your TL account manager if you have one assigned]
**From:** [your email — likely the address on your TL console account]
**Subject:** Production AISP approval — Stash AI (client ID `stashai-0ddf39`)

---

Hi TrueLayer team,

I'd like to request production approval / removal of the "Testing mode active" banner for our consumer finance app **Stash AI**.

Quick context so you have what you need to route this:

**App / Entity**
- App name: **Stash AI** (consumer personal-finance app for UK users)
- Operating entity: **Muhammad Tukur Musa Usman**, sole trader registered in the United Kingdom (trading as "Astra AI"). Happy to be registered as a TrueLayer AISP agent if that is the path you recommend.
- Live website: https://stash.astraai.co.uk
- iOS App Store listing: https://apps.apple.com/app/id6760971684
- Bundle ID: `com.ammadd04.stashai`
- Privacy policy: https://stash.astraai.co.uk/privacy
- Terms of service: https://stash.astraai.co.uk/terms
- Support contact: support@astraai.co.uk

**Use case**
- Account Information Services (AIS) only — we are not initiating payments at this stage.
- Read-only data we pull per linked bank: accounts, balances, last 90 days of transactions, cards. Used to populate the user's in-app dashboard, generate personalised budgets, and surface subscription detection.
- We respect the 90-day PSD2 SCA cycle — users are prompted to re-consent, and the existing `status='expired'` UI is in place.

**TrueLayer configuration on our side**
- Live client created in TL console: `stashai-0ddf39`
- Redirect URI registered: `stashai://truelayer-callback` (exact, no trailing slash)
- Scopes: `info accounts balance transactions cards offline_access`
- Mock providers / sandbox toggles: off in live builds
- `TRUELAYER_ENV=live` is set in our Supabase project secrets, and our `truelayer-auth-url` edge function is currently dispatching to `https://auth.truelayer.com`. We can confirm via curl with the probe endpoint we built — happy to share output if useful.
- AES-GCM-encrypted access + refresh tokens, HMAC-signed OAuth state, hourly cron sync with token-refresh on the per-connection cycle.

**What we'd like from you**
1. Confirm which compliance arrangement applies to us (TL agent vs. requiring our own FCA AISP authorisation).
2. Approve production access so the "Testing mode active — do not enter your bank credentials" banner is removed from the hosted consent page.
3. Let us know if you need anything else from our side (privacy policy review, recorded demo of the end-to-end consent flow, branding screenshots, pricing-tier confirmation).

We've already done one end-to-end canary against a real Monzo account on the live endpoint — the OAuth flow + consent + token exchange all work. We're holding the App Store launch of bank linking behind a feature flag until you give the green light.

Happy to jump on a short call if it helps move this along.

Thanks,
Muhammad Tukur Musa Usman
Founder, Stash AI
muhammad.u@astraai.co.uk
