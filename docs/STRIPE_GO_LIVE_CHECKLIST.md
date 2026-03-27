# Stripe Go-Live Checklist

> Complete every item below before submitting Stash AI to the App Store / Google Play.
> All steps that touch live keys are manual — **no live credentials ever go in source code.**

---

## 1. Activate your Stripe account

- [ ] Log in to [stripe.com](https://stripe.com) and go to **Settings → Account → Activate account**
- [ ] Fill in your business details (name, address, business type)
- [ ] Add and verify your bank account for payouts
- [ ] Submit for live mode access and wait for Stripe approval (usually instant for sole traders, up to 2 business days for companies)

---

## 2. Set the live publishable key in EAS

The live publishable key (`pk_live_*`) belongs **only** in the EAS production build profile.
It must never be committed to `.env` or any source file.

**Option A — EAS Dashboard (recommended):**
1. Go to [expo.dev](https://expo.dev) → your project → **Environment Variables**
2. Add a variable named `EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY` scoped to the **production** environment
3. Paste your `pk_live_*` key as the value

**Option B — Edit `eas.json` locally (acceptable for solo dev, do not commit the live key to git):**
1. Open `eas.json`
2. Replace the placeholder in the `production.env` block:
   ```json
   "EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY": "pk_live_REPLACE_WITH_LIVE_KEY"
   ```
3. Paste your actual `pk_live_*` key
4. Add `eas.json` to `.gitignore` if you go this route, or remove the key again before committing

---

## 3. Set the live secret key as a Supabase secret

The secret key (`sk_live_*`) lives server-side only, stored as a Supabase Edge Function secret.
It is **never** set as an `EXPO_PUBLIC_*` variable.

```bash
supabase secrets set STRIPE_SECRET_KEY=sk_live_...
```

> The `stripe-create-checkout` and `stripe-webhook` Edge Functions both read
> `STRIPE_SECRET_KEY` from `Deno.env`. Updating the secret takes effect on the
> next function invocation — no redeploy needed.

---

## 4. Create live products and prices in Stripe

Test-mode products and prices do **not** carry over to live mode.

- [ ] Go to **Stripe Dashboard → Products** (make sure you are in **Live mode** — toggle top-left)
- [ ] Create the Stash Pro subscription product with the same name, price, and billing interval as your test product
- [ ] Note the new live **Price ID** (format: `price_live_...`)

---

## 5. Update the live Price ID in Supabase secrets

The Price ID is read from the `STRIPE_PRICE_ID` Supabase secret by the
`stripe-create-checkout` Edge Function — it is **not** hardcoded anywhere in
the app source code.

```bash
supabase secrets set STRIPE_PRICE_ID=price_live_REPLACE_WITH_LIVE_PRICE_ID
```

---

## 6. Configure the live webhook endpoint

- [ ] Go to **Stripe Dashboard → Developers → Webhooks → Add endpoint**
- [ ] Set the endpoint URL:
  ```
  https://inilmwnucqhxdnznlidt.supabase.co/functions/v1/stripe-webhook
  ```
- [ ] Select the following events to listen for:
  - `checkout.session.completed`
  - `customer.subscription.updated`
  - `customer.subscription.deleted`
- [ ] Click **Add endpoint**
- [ ] Copy the **Signing secret** (`whsec_*`) shown on the webhook detail page
- [ ] Add it as a Supabase secret:
  ```bash
  supabase secrets set STRIPE_WEBHOOK_SECRET=whsec_...
  ```

> You likely already have a test webhook configured. The live webhook is a
> **separate** endpoint entry — do not reuse the test signing secret.

---

## 7. End-to-end testing before launch

Complete all of the following in a **production build** (not development or preview):

- [ ] Tap "Upgrade to Pro" and complete a real purchase (use a real card — you can refund it immediately after)
- [ ] Verify the `is_pro` flag flips to `true` on your profile in Supabase
- [ ] Verify all Pro-gated features unlock in the app
- [ ] Cancel the subscription in **Stripe Dashboard → Customers → [your customer] → Subscriptions → Cancel**
- [ ] Verify the `is_pro` flag reverts to `false` after the webhook fires
- [ ] Test on both **iOS** and **Android**

---

## 8. App Store / Play Store notes

- [ ] Ensure your App Store and Google Play listings mention the subscription price and renewal terms (required by both platforms)
- [ ] iOS requires an in-app "Manage Subscription" link — the existing `stripe-customer-portal` Edge Function covers this
- [ ] Google Play requires a privacy policy URL — ensure one is linked in the Play Console

---

## Hardcoded Stripe references audit

> Scanned on 2026-03-07. Results below reflect the state of the codebase at that time.

**`price_*` IDs — none hardcoded in source.**
The subscription Price ID is stored exclusively as the Supabase secret `STRIPE_PRICE_ID`
and read at runtime by `supabase/functions/stripe-create-checkout/index.ts` via
`Deno.env.get('STRIPE_PRICE_ID')`. When you go live, update that one secret (step 5
above) and no source files need to change.

**Other Stripe env vars used by the app:**

| Variable | Where set | Used by |
|---|---|---|
| `EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY` | `.env` (test) / `eas.json` production env block (live) | `app/_layout.tsx` → `<StripeProvider>` |
| `STRIPE_SECRET_KEY` | Supabase secret | `stripe-create-checkout`, `stripe-webhook`, `stripe-customer-portal` Edge Functions |
| `STRIPE_PRICE_ID` | Supabase secret | `stripe-create-checkout` Edge Function |
| `STRIPE_WEBHOOK_SECRET` | Supabase secret | `stripe-webhook` Edge Function |
