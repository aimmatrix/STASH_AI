# Stash for Business founding membership: build handoff

Date: 17 October 2026. Brief: `stash-for-business-founders-membership-build-brief.md`.
Status: **deployed to production 17 October 2026**. First version was `dpl_A6key5KxRkaSgyATsr36uRJ7A99y`. The redesigned layout (homepage styling, illustrative preview, sticky join button on phones) is `dpl_7YHYh5iVifd3jq5CkvRvkPGy91b6`, aliased to stashai.co.uk. Deployed from a scratch copy that also carried the live-only `pet/index.html` and `/pet` rules in `vercel.json`, which this checkout lacks. Not committed. No Stripe settings changed.

## What changed

| File | Change |
| --- | --- |
| `marketing-site/business.html` | Free email waitlist replaced by the £15 founding membership page. Waitlist form, anon key and endpoint call removed. |
| `marketing-site/terms/index.html` | One paragraph in §4 saying those subscription terms cover the personal app and pointing to `/business#terms` for the membership. |
| `marketing-site/privacy/index.html` | Stripe added: a paragraph under Payment Data and a row in the providers table. |
| `marketing-site/_redirects`, `netlify.toml` | Route comment renamed from "waitlist" to "founding membership". The `/business` routes themselves are unchanged. |
| `.claude/launch.json` | Added a "Business page preview" static server on port 8779. |

Untouched on purpose: `supabase/functions/business-waitlist/` and its `config.toml` entry. The page no longer calls it. Existing `web_waitlist` rows (`feature = 'business'`) are leads, not members. They aren't proof of payment.

**2 November 2026:** the function's source was dropped from git when this page was recorded on main. It is still deployed on production (version 1, `verify_jwt = false`) and `web_waitlist` has 0 business rows. Delete the deployed function once you're sure nothing links to it; its last source is in commit `71a3b68a` on branch `save/finexer-lab-and-business-page`.

## Page structure

1. Brand, "In development" label, the promise, primary CTA and reassurance line.
2. Who it's for, and four problems it aims to solve, labelled as planned features.
3. Offer card: £15 paid once, three benefits, CTA, and "not a free trial, no future charges".
4. Website bonus with domain and hosting costs stated next to it.
5. How joining works (Stripe, receipt, access email).
6. Nine FAQs as native `<details>` disclosures.
7. Membership terms, collapsed under `#terms`.
8. Closing CTA. Footer with company number, registered office, privacy, terms and support.

The only filled button on the page is **Become a founding member — £15 once**. It appears three times (hero, offer card, close), and every copy links to the live payment link. Everything else is a text link or a disclosure.

## Payment and attribution

- The CTA goes straight to `https://buy.stripe.com/bJe5kE5qCgNv2V0e9gfnO00`. No backend, webhook or migration was added.
- `?src=barbers` on `/business` becomes `client_reference_id=biz_barbers` on the Stripe link. The value is lowercased, limited to `[a-z0-9_-]` and capped at 32 characters. It shows on the Checkout Session in the Stripe dashboard. No PII goes into URLs or analytics.
- Limits: attribution only works if the person clicks through from a page opened with `?src=`. Someone who opens the bare link, or the link from a QR code, has no source. A CTA click isn't a conversion; only a paid Stripe payment is.
- Return states: the page shows a "we're checking your payment" notice for `?checkout=success`, a pending notice for `?checkout=pending` and a cancelled notice for `?checkout=cancelled`. It never announces membership. **None of this is connected yet.** The payment link currently ends on Stripe's hosted confirmation message. To use these notices, set the link's after-payment behaviour to redirect to `https://stashai.co.uk/business?checkout=success`. That is a live Stripe change and needs your go-ahead.

## Manual fulfilment (until a verified backend exists)

1. In Stripe → Payments, filter by the payment link or the product `prod_VSGWHqtyxIg3xi`. Check £15.00 GBP and **Succeeded**.
2. Record the email, name, business name, payment ID, date and `client_reference_id` in a private sheet. Don't put purchaser details on any public page.
3. Send onboarding when early access opens. Track activation (start of the three months) separately from payment.
4. Process refunds in the Stripe dashboard yourself; Stripe sends the refund email. Mark refunds and disputes separately from paid.
5. Never grant Stash AI Pro for the personal app instead of business access.

If you later want automatic records: a Supabase edge function receiving `checkout.session.completed`, `checkout.session.async_payment_succeeded`/`failed`, `charge.refunded` and `charge.dispute.created`. It should verify the signature against the raw body and check account, payment link, amount, currency and `payment_status`. It should be idempotent on the event and session IDs and write to a service-role-only table with separate paid, refunded, disputed and activated fields. Env vars: `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `SUPABASE_SERVICE_ROLE_KEY`. Not built.

## Offer decisions

Founder update on 17 October 2026: release is set for **24 November 2026** (the page states this date as fact, not as a target). A full refund of the £15 joining payment is available on request **any time before release**, including throughout a delay. This replaces the earlier proposed three-month refund window. The page FAQ, membership terms and build brief have been updated locally. Refund requests use `support@stashai.co.uk`. Nothing has been deployed or changed in Stripe for this copy update.

All "TO CONFIRM" markers were removed on 17 October 2026 at the founder's request ("just build the site"). Claude chose these defaults. Change any of them in `marketing-site/business.html` (FAQ and `#terms`):

- **Activation:** the three months start the day the account is switched on, with an email that day.
- **After three months:** members are emailed the price before the period ends and opt in. If they don't, access ends with no charge.
- **Website:** a simple business website. Content and timing are agreed before work starts, expected domain and hosting costs are given before the member pays for them, and the member keeps the finished site.
- **Refunds:** on request any time before the 24 November 2026 release, including during a delay. Paid back through Stripe, usually within 5 to 10 working days. A delivered website is kept after a refund.
- **Places:** no cap is mentioned.

Still worth doing before going live: get the membership terms reviewed for consumer-law cancellation rights, because some buyers will be sole traders.

## Other flags

- **Stripe reply-to email** still uses the old Astra account address, not `support@stashai.co.uk`. It hasn't been changed. Update it in Stripe → Settings → Public details if you want replies to reach support.
- The "Last updated 29 August 2026" dates on `/privacy` and `/terms` weren't changed. Update them when these edits are published.
- The page keeps `noindex` from the waitlist version. Remove it when you want search engines to list the page.
- Hierarchy: the CTA repeats three times on a long page, as the brief allows. There are no competing filled actions, newsletter forms or waitlist forms.

## Checks run

- Local preview at `http://localhost:8779/business.html`, desktop and 375 px mobile. No horizontal scroll and no console errors.
- All three CTAs link to the live payment link. `?src=Barbers!` produced `client_reference_id=biz_barbers`.
- The `?checkout=success` notice renders. A link to `#terms` opens the terms disclosure.
- No waitlist wording is left on the page. `/`, `/privacy/`, `/terms/`, `/no-job.html` and `/join.html` still return 200. `vercel.json` parses.
- No real or test purchase was made.
