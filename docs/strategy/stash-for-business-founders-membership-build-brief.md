# Stash for Business — Founding Membership build brief

Date: 17 October 2026  
Purpose: A self-contained handoff for Claude to build the paid founding membership page and signup flow at `https://stashai.co.uk/business`.

## Instruction to Claude

Read this entire brief, the repository's applicable instructions, and `docs/design/interaction-principles.md` before implementing. Inspect the existing marketing site and reuse its layout, assets and hosting conventions. Build and verify the result locally, then provide a reviewable handoff. Deployment and changes to live Stripe settings require separate authorization; this document is an implementation brief, not an instruction to publish.

The working tree already contains substantial unrelated changes, including the current business page, its endpoint and routing files. Preserve that work. Do not reset, overwrite or commit unrelated changes.

The deliverable is the founding membership acquisition experience. The full business finance app, a website builder and an internal CRM are separate projects.

## 1. Product and audience

Stash for Business is being developed for small businesses, sole traders, freelancers and people starting a business who lack financial experience. The purpose is to help them understand their money, manage the finance side and make useful business decisions at an affordable price.

The first real-world discovery conversation is with a local barber. Make the page understandable to local service businesses as well as freelancers. A barber-only product or a freelancer-only launch has not been agreed.

Suggested core promise:

> Understand your business money and know what to do next.

Supporting direction:

> We're building Stash for Business to help small business owners track money coming in and going out, understand what they're earning, and plan ahead—even if they've never managed business finances before.

Use future-tense or clearly labelled planned-product language. The business platform is not already available to the public. Existing Stash personal-finance features do not establish that equivalent business features are shipped.

## 2. Confirmed offer — source of truth

The previous free email waitlist is being replaced by **paid founding membership**. There is one membership signup route. Do not add a free waitlist, free membership tier or competing email-only signup.

| Item | Agreed direction |
| --- | --- |
| Name | Stash for Business Founding Membership |
| Joining price | £15, paid once |
| Billing | A one-time membership purchase, not a recurring waitlist subscription |
| Early access | Access to the business app/platform before public launch |
| Included platform use | Three months included; the Stripe description currently says from activation |
| Input | Opportunities to give feedback and influence the platform before launch |
| Website bonus | A business website build included at no additional build charge |
| Website running costs | Customer pays domain and hosting separately |
| Release date | 24 November 2026 (founder decision, 17 October 2026). Founders receive access before public launch. |
| Refund policy | Full refund of the £15 joining payment available on request any time before release. If release is delayed, this option remains available until release. Full refund if the project does not proceed. This supersedes the earlier proposed three-month refund window. |

Lead with the financial product and founding membership benefits. Introduce the website as an added bonus later on the page, after explaining the product and membership. In person the founder plans to mention it after someone shows willingness to join. On the website, still disclose the complete offer and separate costs before payment.

Do not describe £15 as a deposit credited to a future month: that was an assistant suggestion, superseded by the user's one-time membership decision. Do not promise lifetime access, equity, shares, guaranteed feature requests, a lifetime price lock, guaranteed business growth or a fixed number of places.

There is no automatic recurring subscription attached to the existing payment link. Do not introduce one as part of this build.

## 3. Stripe — already created and checked

Live payment link:

**https://buy.stripe.com/bJe5kE5qCgNv2V0e9gfnO00**

| Stripe item | Current value |
| --- | --- |
| Product | Stash for Business Founding Membership |
| Amount | £15.00 GBP, one-off, quantity 1 |
| Price tax behaviour | Tax included in price |
| Automatic tax | Enabled on the payment link; do not infer VAT registration from this |
| Quantity adjustable | No |
| Customer information | Email, full name and business name collected at checkout |
| Saved payment details for future use | Not enabled by the payment-link configuration |
| Payment receipts | Enabled |
| Refund confirmation emails | Enabled |
| Customer-facing business name | Stash AI LTD |
| Statement descriptor | STASH AI LTD; shortened descriptor STASH AI |
| Confirmation page | Custom membership welcome message |
| Final account status observed | No active tasks; payments and payouts active |

Identifiers for integration and reconciliation; these are identifiers, not credentials:

- Account: `acct_1T4vjkIXYuUkG9yn`
- Payment link: `plink_1URLziIXYuUkG9ynIxMFYjyW`
- Product: `prod_VSGWHqtyxIg3xi`
- Price ID: not recorded; retrieve from Stripe if an integration actually needs it.

Current product description:

> One-time founding membership for Stash for Business. Includes early app access before public launch, three months of platform access from activation, and opportunities to give feedback and help shape the platform. Bonus: business website build included; domain and hosting costs are paid separately.

Current post-payment message:

> Welcome to Stash for Business founding membership! Your one-time payment reserves your founder spot. Membership includes early app access before public launch, three months of platform access from activation, and opportunities to help shape the platform. Your bonus business website build is included; domain and hosting costs are separate. There is no recurring subscription from this payment. Keep your payment confirmation for your records.

The payment link collects the joining fee. It does **not** automatically provision app access, start or enforce the three-month entitlement, deliver a website, automate the refund guarantee or create a membership record in Supabase.

The Stripe company information was submitted with the user's approval. Business ownership and director verification succeeded. No further identity changes are needed for this page build. Do not copy the account representative's residential address, date of birth, identity details or personal contact details into public pages or application source.

## 4. Public company details

- Legal company name: **STASH AI LTD**.
- Registered in England and Wales, company number **17428170**.
- Incorporated **29 August 2026** (supplied by founder).
- Registered office: **167-169 Great Portland Street, 5th Floor, London, W1W 5PF, United Kingdom**.
- This is a registered/service address, not a customer-facing shop or operating premises.
- Website: **https://stashai.co.uk**.
- Public support email used by the marketing site: **support@stashai.co.uk**.
- Existing privacy page: **https://stashai.co.uk/privacy**.
- Existing terms page: **https://stashai.co.uk/terms**.

Stripe's current email-reply fallback still uses the existing Astra account email. It has not been changed to the public support mailbox in this session. Flag this for the founder rather than silently changing live email settings.

## 5. Existing implementation to inspect

| Path | What exists |
| --- | --- |
| `marketing-site/business.html` | Static `/business` page with dark/emerald Stash styling, email-only form and free-waitlist success state |
| `marketing-site/index.html` | Main marketing site; reuse appropriate brand assets and conventions |
| `marketing-site/README.md` | Site setup and hosting notes; documents `support@stashai.co.uk` |
| `marketing-site/vercel.json` | `/business` rewrite to `/business.html` |
| `marketing-site/netlify.toml` | Equivalent route and hosting configuration |
| `marketing-site/_redirects` | Equivalent `/business` route |
| `marketing-site/privacy/index.html` | Current public privacy notice |
| `marketing-site/terms/index.html` | Current public terms; refund wording conflicts with this new offer |
| `supabase/functions/business-waitlist/index.ts` | Existing anonymous email-interest endpoint |
| `supabase/config.toml` | Existing business-waitlist function registration |
| `docs/design/interaction-principles.md` | Required action hierarchy and accessibility principles |

The existing endpoint writes to `public.web_waitlist` with `feature = 'business'`. It deduplicates on email/feature, accepts a sanitised source tag and has email validation, a honeypot and rate limiting. Inspect it before modifying anything.

**An existing `web_waitlist` record is not evidence of payment or paid membership.** Preserve historical leads without silently granting membership. Do not treat the current email-submit success response as a completed purchase.

Other historical Stripe-related migrations exist in this repository. Audit actual deployed functions and schema before reusing them; do not assume a working founder-membership webhook exists because a migration mentions Stripe.

## 6. Page and content requirements

Recommended page sequence:

1. Stash branding, product promise and clear statement that Stash for Business is in development.
2. Short explanation of who it helps and practical financial problems it aims to solve.
3. Founding membership offer with **£15 once** clearly visible.
4. Included benefits: early access, three months of use and prelaunch feedback opportunities.
5. Website bonus, with domain/hosting costs disclosed alongside it.
6. How joining works: pay securely through Stripe, receive confirmation, receive access/onboarding details when available.
7. Concise FAQs and membership-specific terms/refund information.
8. Public company details and privacy, terms and support links.

Primary CTA:

> **Become a founding member — £15 once**

Use the same action and destination wherever repeated naturally on a longer page. Maintain one dominant action per viewport/task. Navigation, FAQs and support should be visually secondary. Avoid another equally prominent action, a newsletter signup or a free waitlist form.

Show the amount, one-time nature, included period, development status and separate website running costs before the customer commits. Clearly distinguish the three months of included software from the £15 joining fee: this is not an entirely free trial.

Suggested reassurance near the CTA:

> One-time joining payment. Includes three months of platform access from activation. No recurring subscription is started by this payment.

This wording does not settle the future paid price. Do not invent one.

FAQ topics: what exists today; when early access begins; what the £15 covers; when the three months begin; what happens afterwards; website scope and running costs; refunds; feedback; how to contact support.

Avoid invented testimonials, customer totals, countdowns, accreditation, artificial scarcity, unverified savings or mock figures presented as actual member results. Label any app previews or example financial insights as illustrative.

## 7. Decisions still needed before taking the page live

Implement the layout and payment-link integration with the facts above. Make these unresolved items explicit in the handoff; do not turn assistant suggestions into agreed promises. Do not publish unresolved placeholders as final terms.

- Clarify the exact release event that ends the pre-release refund window (founder early access versus public release). Confirmed release date: 24 November 2026. Refunds remain available on request throughout any delay.
- What counts as activation, and how members will know their included three months have started. The waiting period must not silently consume that included access.
- Subscription price and choice to continue after the included period; no automatic billing has been agreed.
- Refund processing timeframe. The confirmed window is any time before release, including delays; it is no longer a three-month money-back guarantee. Requests can use the existing public support email, `support@stashai.co.uk`.
- Operational handling if the platform is cancelled or never launches. Refund the full joining payment if cancelled; customers may request a full refund while awaiting release. Do not invent an automatic deadline for cancellation.
- Website scope, template/customisation limits, delivery timing, revisions, ownership, future maintenance and what happens to a delivered website if membership is refunded.
- Domain/hosting provider, expected costs and payment responsibility. Do not advertise a made-up hosting price or describe those costs as covered by £15.
- Whether the founders programme has a real capacity limit. Do not invent a cap.

**Existing terms conflict:** `marketing-site/terms/index.html` currently says refunds generally are not offered and discusses recurring consumer app subscriptions. A generic link to those terms alone does not explain this paid founders offer. Prepare membership-specific terms or a clearly scoped section so the promises and refund wording agree. Preserve unrelated personal-app terms. Review whether the privacy notice accurately describes founder signup, Stripe payments and any membership records added by the build.

## 8. Payment and membership implementation

Prefer the smallest reliable implementation that fits the existing static site. The existing hosted Stripe payment link can be the initial purchase destination; do not replace it or create another product unnecessarily.

For a page that only directs to the existing link, no custom payment form or client-side Stripe secret is necessary. Clearly document that founder fulfilment and reconciliation remain manual unless a backend is actually implemented and verified.

If recording confirmed paid memberships in this build:

- Use a server-side Stripe integration with verified webhook signatures and the original request body. Follow current official Stripe documentation at implementation time.
- Validate the configured account/environment, payment link or purchased product/price, currency, paid amount and actual payment status. Handle supported asynchronous payment outcomes correctly.
- Make processing idempotent for duplicate and retried events. Do not grant twice for repeated delivery or lose a paid purchase because a database write failed.
- Store only necessary payment identifiers, contact/business details, timestamps, source attribution where supported and membership status. Protect data with appropriate server-only writes and access controls.
- Keep `paid`, `refunded`, `disputed` and activation/entitlement status distinct. Do not start the included access clock on payment while the business app is unavailable.
- Do not expose a public directory or unauthenticated lookup of purchaser details.
- Never mark someone paid from a URL flag, browser redirect, local storage, analytics event, form submit or screenshot. The payment provider must verify payment.
- Never grant personal Stash Pro as a substitute for the promised business-platform access.
- An existing live link may need additional configuration for an authenticated return page. Do not claim a custom success/return flow is connected until that is verified.
- Keep all Stripe secret keys, webhook signing secrets and Supabase service-role credentials server-side and out of commits. List required environment variables without inventing credentials.
- Do not issue real refunds, charge a card, send campaigns, change bank details or create subscriptions as part of implementation/testing.

Successful browser return without backend verification should say payment is being verified, not unconditionally announce membership. Include recoverable states for cancelled checkout, network failure, pending payment and successful payment awaiting fulfilment.

Preserve useful `?src=barbers`-style attribution where feasible, using supported Stripe parameters or a verified server-side checkout flow. Document attribution limits of the direct payment-link approach. Do not attach customer PII to analytics or URLs. A CTA click is not a paid conversion.

## 9. Validation and handoff

- Verify `/business` and existing site routes continue to work.
- Check mobile and desktop layouts, keyboard navigation, focus states, readable contrast, large text/zoom and reduced motion.
- Check default, loading, cancellation, pending, success, error and expanded FAQ/disclosure states for anything implemented.
- Confirm every primary CTA uses the correct live payment link and clearly displays £15 once.
- Ensure no success state or legacy free-waitlist wording falsely implies paid membership.
- Verify copy consistently describes the platform as in development and the website as a secondary bonus with separate running costs.
- If adding a payment backend, test signature rejection, unpaid/wrong-product/wrong-amount rejection, duplicate events, failed writes and refund handling in test mode. Never use a real purchase to test automatically.
- Provide a local preview, changed-file summary, checks performed, any required secrets/migrations, manual fulfilment steps and unresolved launch decisions.
- Flag remaining action hierarchy conflicts. Do not run an OTA; this is a marketing-site task. Do not deploy automatically.

## 10. Broader product ideas — context, not launch promises

These came from the founder's brainstorming and should inform positioning. They are not all committed features or claims to put in the membership benefits list:

- Record business money in and out, leading with scanning bank-app screenshots, with manual input available offline.
- AI financial overview and useful CFO-style explanations for inexperienced owners.
- Business intelligence that identifies practical opportunities and financial problems.
- Relevant HMRC guidance based on official documentation, with appropriate explanations of scope. Guidance alone does not make the product approved filing software.
- Xero linking is exploratory, not confirmed.
- Branded customer invoices using the business name, logo and a template.
- Cash-flow forecasts and scenarios with visible assumptions and uncertainty.
- Relevant business measures, including LTV and CAC where the required data exists. Do not imply bank transactions alone establish these metrics.
- Guided help for people who have not started trading yet, plus support as small businesses grow.

Early differentiation: plain language, a clear next step and decisions supported by the owner's real figures. A financial overview should explain what matters and why, rather than merely provide a generic chatbot or a large dashboard of unexplained metrics.

Validation intent: recruit paying founders, learn their actual finance problems and improve the platform with their input. Track platform interest and eventual usage separately from interest in the website bonus. Early membership revenue does not by itself prove long-term subscription retention.

## Copy-and-paste prompt to start Claude

> Build the Stash for Business paid founding membership page and purchase flow using `docs/strategy/stash-for-business-founders-membership-build-brief.md` as the source of truth. Read it in full and inspect the existing marketing site and applicable repository instructions. Replace the email-only `/business` waitlist experience with the £15 one-time founders offer and existing Stripe payment link. Lead with financial value and membership benefits; make the website an added bonus and disclose separate domain/hosting costs. Preserve unrelated work and do not invent unresolved offer terms or product availability. Implement and verify locally, then give me a preview and a precise handoff with anything still required before launch. Do not publish or modify live payment settings without my instruction.
