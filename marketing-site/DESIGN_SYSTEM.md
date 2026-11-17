# Stash AI Marketing Site — Design System v2

> v2 "Ethereal Glass" redesign, 2026-07-27. Supersedes the Stitch-generated v1 (Tailwind CDN + Inter + Material Symbols). Polish pass 2026-09-09: FAQ replaces the "Early days" placeholder, scroll-driven parallax, animated runway ring, cursor glow on cards, branded 404.
> Money check + App Store reviews added 2026-09-30 (`/audit`, `js/reviews.js`, the `#money-check` band and `#reviews` section on index).
> Every page (index, audit, no-job, join, invite-goal, invite-friend, reset-password, 404) is self-contained HTML — hand-written CSS in a `<style>` block per page, **no Tailwind, no icon fonts, no JS frameworks**. Icons are inline SVG, stroke 1.1–1.6.

## Brand mood

"Quiet confidence, after dark." OLED-black fintech with an emerald aurora — glassy cards, hairline borders, film grain, editorial serif accents. Premium-agency register, not template. Honest-content rules still apply: no invented testimonials, no fake numbers presented as real (the affordability demo is labelled "Illustrative demo"). The only testimonials are real App Store reviews, shown with their real star rating, attributed to the App Store, with the owner's own review left out (`EXCLUDED_AUTHORS` in `js/reviews.js`). Never add `aggregateRating`/`Review` JSON-LD for them: the ratings are Apple's, not ours.

## Tokens (CSS custom properties, defined per page)

| Token | Value | Use |
|---|---|---|
| `--bg` | `#04070c` | Page background (OLED blue-black) |
| `--ink` | `#f2f6fb` | Primary text |
| `--ink-2` | `#a4b0c0` | Secondary text |
| `--ink-3` | `#667183` | Tertiary/meta text |
| `--line` / `--line-2` | `rgba(255,255,255,.08 / .14)` | Hairline borders (never solid gray) |
| `--glass` / `--glass-2` | `rgba(255,255,255,.035 / .06)` | Glass card fills |
| `--em` | `#10B981` | Canonical emerald — CTAs, verdict green |
| `--em-bright` | `#43e5a0` | Emerald accents on dark text |
| `--em-ink` | `#03291c` | Text on emerald |
| `--amber` / `--red` | `#fbbf24` / `#f87171` | Verdict amber/red only |
| `--ease` | `cubic-bezier(0.22,1,0.36,1)` | Entry/reveal motion |
| `--ease-snap` | `cubic-bezier(0.32,0.72,0,1)` | Hover/press motion |

**Rule:** emerald stays reserved for positive/primary actions; amber+red appear only as verdict colors and the goal page's sunset ring.

## Typography

| Role | Font | Source |
|---|---|---|
| Display/headlines | **Clash Display** 500–700 | Fontshare CDN |
| Body/UI | **Geist** 400–600 | Google Fonts |
| Accent italics | **Instrument Serif** italic | Google Fonts (index only) |

Headlines: `letter-spacing -0.02em`, `line-height 1.04–1.15`, `text-wrap: balance`. One serif-italic accent word per headline (`.serif-accent`, emerald). Money amounts use `font-variant-numeric: tabular-nums`; invite codes use `ui-monospace`.

## Core components

- **Double-bezel card**: `.shell` (glass fill, hairline, radius 24–28px, padding 7–8px) wrapping `.core` (gradient fill, inner top highlight, concentric smaller radius). Every major card uses this.
- **Pill buttons**: `.btn-primary` — emerald pill with nested `.btn-orb` circle holding the ↗ arrow (button-in-button); hover lifts + orb translates diagonally. `.btn-ghost` glass pill. `.btn-block` full-width variant on funnel pages.
- **Eyebrow**: glowing-dot pill, `0.68rem`, `letter-spacing 0.22em`, uppercase, before every section heading.
- **Phone frame**: CSS-built iPhone (radius 54px, gradient bezel, Dynamic Island div) around real app screenshots (`img/*.jpg`, 368×800).
- **Verdict pills**: `.vp-red/.vp-amber/.vp-green` — glowing-dot pills used in the demo and floating hero chips.

## Motion

- Scroll reveals: `[data-reveal]` fade-up 28px + blur(10px) → clear over 1s `--ease`, staggered via inline `--d`; driven by IntersectionObserver. **Hidden-tab loads reveal everything statically** (background-tab opens, prerender, crawlers).
- Smooth anchor scrolling is enabled one frame AFTER load (`html.smooth`) so deep links jump instantly instead of animating from the top.
- Ambient: phone float (9s), chip floats (7–8s, staggered), marquee (46s linear, pauses on hover), Solon orb pulse, waveform bars.
- Hero phone settles in from a 3D tilt on load (`.phone-tilt` → `phoneIn`); frame has CSS side buttons and a screen glare (`.phone::before/::after`, `.phone-screen::after`).
- **Scroll-driven parallax** (progressive, `@supports (animation-timeline: view())`, ≥701px, no-preference motion only): hero aurora blobs and the how-it-works mini-phones carry class `px`; keyframes must restate the element's base transform because they replace it.
- Cards: `.shell::after` is a masked hairline ring lit by a cursor-tracked radial gradient (`--mx/--my` set by one delegated `pointermove` listener, hover-capable devices only).
- Primary buttons sweep a sheen across on hover (`.btn-primary::before`).
- Runway ring: `--pct` is a registered `@property` so the conic arc tweens; days and £/day count up via `tween()` in the calculator script.
- Lazy images fade in on load (`html.js img[loading=lazy]` → `.is-loaded`); the `js` class guards against invisible images without script.
- Nav highlights the section in view (`.nav-links a.is-active`, IntersectionObserver over the anchored sections).
- Everything transform/opacity only; full `prefers-reduced-motion` kill switch on every page.

## Index page structure

> Repositioned 2026-09-05 ("cut to the spine"): student beachhead, runway ("days of money left") as the flagship number, Solon as the anti-impulse call. Split bills and every hidden app feature are gone from the page.

Nav (floating glass pill, sentinel-driven scrolled state, hamburger → full-screen staggered overlay) → Hero ("Your loan just landed. Make it last." + real simulator screenshot `img/S_home_runway.jpg` (student demo account) + floating chips) → marquee band (student "moments Stash catches") → **interactive runway calculator** (`#demo`, `.rc-*`: what landed / rent & bills / next drop date → days left ring, £/day, RAG pill; impulse chips show what a purchase costs in days; `?demo=0|1|2` pre-selects an impulse; all maths local) → **Money check band** (`#money-check`: one button "Get my free score" → `/audit`; nav + footer + mobile menu also link `/audit`) → How it works (3 steps; tilted collage of `S_home_top.jpg` + `S_atlas.jpg`) → Solon (call card + real call screen `S_solon_call.jpg`) → Manifesto ("built around one number" / honest / works without a bank login) → Bento "Only what you'll use" (Atlas 7 + Receipt 5 / Weekly budgets 4 + Subs 4 + Goals 4) → **App Store reviews** (`#reviews`, see below) → Pricing → Trust → **FAQ** (`#faq`, five `button.faq-q` + `div.faq-a` accordions, grid-rows height transition, closed panels carry `inert`, `FAQPage` JSON-LD in the head — answers must only restate facts already on the page) → About/final CTA ("Next drop, don't wing it. Make it last.") → footer. Section heads share `.sec-head`; every `section[id]` gets `scroll-margin-top` from CSS.

## Funnel pages (join / invite-goal / invite-friend)

Same shell, single centered column (max 420px). **JS contracts are load-bearing — do not rename these IDs**: `headline subhead invite-code-display copy-btn open-app-btn preview-*` (join/goal), `active-state expired-state invite-code sender-name sender-username avatar-circle mutual-chip` (friend). The goal page's subhead `<p>` must remain the h1's *direct* next sibling (`h1.nextElementSibling` in JS). Tailwind-era JS compat shims kept in CSS: `.hidden{display:none!important}`, `.flex{display:flex}`, `.avatar-img`. Copy feedback = `.copied` class toggle (two inline SVGs), not icon-font text swap. Goal page's sunset ring is decorative-only (a partial fill would falsely imply the goal is X% funded).

Funnel pages share the home page's button sheen and cursor-glow ring, plus a CSS-only staggered entrance on `.stack > *` (`stackIn`, nth-child delays) — no JS was added to the load-bearing scripts; the glow listener lives in a separate `<script>` at the end of body. Preview cards start `hidden` and are populated by the live `invite-preview` Supabase edge function (anon key baked into each page); any fetch failure leaves the generic copy + download funnel intact — never a dead-end.

## Money check (`/audit`)

`audit.html` — same funnel shell (skip-link, grain, aurora, slim logo header, funnel footer), single column (max 520px). One page, five states, toggled by `hidden` on `section.state`; `#audit-app[data-state]` mirrors the current one. **JS contracts are load-bearing — do not rename these IDs:**

| State | Section | IDs |
|---|---|---|
| Upload | `#st-upload` | `h-upload` `last-audit` `last-score` `last-open` `last-reset` `upload-form` `file-input` `drop-zone` `drop-title` `file-list` `file-error` `submit-btn` `fine-print` `reviews-compact` |
| Reading | `#st-reading` | `h-reading` `reading-sub` |
| Result | `#st-result` | `h-result` `score-ring` (`data-band`, `--pct`) `score-num` `score-band` `lines-card` `score-lines` `locked-card` `save-failed` `result-slot` |
| Handoff (`/audit/<CODE>`) | `#st-handoff` | `h-handoff` `handoff-slot` |
| Error | `#st-error` | `h-error` `err-hint` `err-retry` `err-change` `err-store` `err-new` `err-play` |
| Handoff card (one node, moved into `#result-slot` or `#handoff-slot`) | `#handoff` | `continue-btn` `continue-label` `store-primary` `play-primary` `qr-wrap` `qr-tile` `code-shell` `code-display` `copy-btn` `copy-label` `store-link-row` `store-link` |
| Announcer | — | `sr-status` (polite live region) |

Rules: one primary (emerald) button visible per state, at the bottom; the header carries no Download pill on purpose. Readable text uses `--ink-2` (`--ink-3` is ~4.1:1 on `--bg`, under AA for small text). Errors are one line + the one thing to do (`ERRORS` map in the page script). The score ring reuses the index runway ring (`@property --pct`, conic-gradient, `--ring` from `data-band`). The handoff card: mobile = "Continue in the app" (copies the code inside the tap, tries `stashai://web-audit/<CODE>`, falls to the App Store only if the page is still visible after 1.5s; never fires on load); Android = the same button (the custom scheme is the Android route for now), falling to the Google Play listing (`PLAY_URL`) if the app doesn't open, the same 1.5s rule as iOS and the App Store (with no code at all it shows a "Get Stash on Google Play" button, `play-primary`, directly); desktop = QR (`window.StashQR.matrix`, dark modules on a white tile with a 4-module quiet zone) of `https://stashai.co.uk/audit/<CODE>`. Loads `/js/money-score.js`, `/js/qr.js` (generated from app code by `scripts/site/build-site-bundles.js`, never edit) and `/js/reviews.js` with `defer`; the page script boots on `DOMContentLoaded` so the bundles exist.

**The page never writes an audit.** The pipeline is anonymous sign-up, then `POST /functions/v1/analyze-bank-statement` with `save_web_audit: true` (plus `region_code: 'GB'`, `include_itemized: true`), then `StashMoneyScore.scoreFromResponse(json)` for the score. The function saves the parsed numbers server-side and answers `web_audit: { code, expires_at } | null` (`create_web_audit` is service-role only; the browser has no way to store a fabricated analysis). A code shows the normal result: score, `#locked-card` teaser, handoff card, and the localStorage summary is written. **No code (`web_audit` null or missing)** is the plain fallback, not an error state: the score and its lines still show, `#locked-card` is hidden (nothing is waiting in the app), `#save-failed` ("Couldn't save it for the app — you'll upload again there.") appears, and the handoff card is just the App Store as the one primary (Android: the "coming soon" note; desktop: the App Store button, no QR). There is no retry button and no pending state: nothing is kept in memory after the result, and the free read is not re-run.

**Recovery (`get_my_web_audit`).** `POST /rest/v1/rpc/get_my_web_audit` with `{}`, the stored anonymous session's Bearer + apikey, answers `{ status: 'ok', code, expires_at, payload: { v, analysis, closing_balance, reconciliation, currency_code } }`, `{ status: 'none' }` or `{ status: 'rate_limited' }` (403 without a session). `fetchSavedAudit()` wraps it: it only ever uses the session already in `sessionStorage` (refreshing it if expired, never minting one, since a new session owns nothing), scores `{ analysis: payload.analysis }` with the same bundle, and resolves `{ sc, saved }` or `null`; every failure (no session, none, rate limited, unscorable, offline) is `null` and silent. Three call sites, nothing else:
1. **402 `PRO_REQUIRED`** ("free check already used"): look first; a hit renders the result from the payload with its code (`showDone`), otherwise the usual "You've had your free check." state.
2. **A retry after any error** (`#err-retry` runs `run(true)`): the server may have finished the earlier attempt and saved it even though the answer never arrived (network drop, 90s client timeout, a gateway error), so look before re-uploading. The Reading state is already up while it checks; `none` carries straight on into the upload.
3. **Page load on plain `/audit`** with a stored session and no unexpired localStorage summary (`restoreBanner()`): a silent look after the page is usable (never awaited by the upload UI); a hit writes the summary and fills the compact "Your last money check" banner (`#last-audit`). Skipped if the visitor has already picked files or started a read, so the banner never pops in under a moving finger.

Console hook for testing: `StashAuditPage.show('result'|'handoff'|'error'|'reading'|'upload', fixture)` (a `saved: null` result fixture is the no-code fallback) and `StashAuditPage.platform = 'ios'|'android'|'desktop'`.

Storage: `sessionStorage['stash.webAudit.session']` (anonymous Supabase session, reused for retries in the tab and as the key to recovery; the function gives ONE free read per session, so it is discarded on "Start again" (`#last-reset`) and after a read that succeeded but couldn't be scored, and kept on a plain retry after an unreadable/busy/network error because the server refunds those) and `localStorage['stash.webAudit']` = `{ code, expiresAt, score, band }` (band is the id; never transactions). Contracts: `docs/web-audit/SPEC.md` §5 (its client-side `create_web_audit` step is superseded by the server-side save above).

## App Store reviews

Shared component (index `#reviews`, audit `#reviews-compact`): a `[data-reviews][data-max]` container holding a `[data-rv=list]` whose first `<li>` is the card template (`[data-f=stars|title|text|author|date|link]`). The real UK App Store reviews are baked into the HTML (works with no JS/offline); `js/reviews.js` refreshes the most recent written reviews from the UK RSS feed, dropping `EXCLUDED_AUTHORS`, never filtering by stars, and writing everything with `textContent`. There is deliberately no aggregate rating or rating-count line: Apple's totals can't be filtered the way the cards are, so they could include reviews the cards leave out (UK fake-review rules). Do not add one back. Any failure keeps the baked copy. Cards are double-bezel (`.shell` > `.core.rv-core`); stars are emerald (amber stays verdict-only).

## Routing (Vercel + Netlify) — order matters

| URL | Serves | Why |
|---|---|---|
| `/join/<CODE>` (no `?k=`) | `join.html` | Default / split-bill invite |
| `/join/<CODE>?k=split` | `join.html` | Explicit split-bill invite |
| `/join/<CODE>?k=goal` | `invite-goal.html` | Shared-goal invite (Vercel `has` matcher + Netlify `query` matcher) |
| `/friend/<CODE>` | `invite-friend.html` | Legacy friend landing (code in path) |
| `/add-friend/<username>?ref=<CODE>` | `invite-friend.html` | Real friend invite links (code in query) |
| `/audit` | `audit.html` | Money check (upload → score → hand off to the app). NOT in the AASA: it is a web page |
| `/audit/<CODE>` | `audit.html` | Same page in hand-off mode (code read from the path). `/audit/*` IS in the AASA so a scanned QR opens the app; Vercel sends `X-Robots-Tag: noindex` + `Referrer-Policy: no-referrer` for it |

The `?k=goal` rule MUST precede the catch-all `/join/(.*)` rule in `vercel.json` and `_redirects`, otherwise goal invites silently land on the split-bill page.

## Performance & SEO

Single-file pages; only external requests are the two font CDNs and screenshots. Hero image preloaded + `fetchpriority=high`, others lazy. Global `img { height: auto }` guards against attribute-height distortion. JSON-LD `SoftwareApplication` on index; OG/Twitter/canonical/Apple smart banner preserved; funnel pages `noindex`. Inline SVG favicon (emerald S).

## Accessibility floor

WCAG 2.2 AA contrast on `--bg`; visible `:focus-visible` rings everywhere; skip-links on all pages; demo stage is `aria-live="polite"`; decorative art is `aria-hidden`; reduced-motion honored.

## Local preview

`.claude/launch.json` → "marketing-site" (port 8766) mirrors the Vercel rewrites above, including `?k=goal`, `/audit`, `/audit/<anything>`, `/privacy`, `/terms` and `/reset-password`, and serves `/js/*.js` as `text/javascript`. `preview_start` runs it from the main checkout's cwd, so to preview a worktree start the same one-liner with `node -e` from the worktree root.

## Still-unbuilt pages

Features / Atlas / Pricing / Trust / Support / About standalone pages. `404.html` exists (Vercel serves it for unmatched routes). Build the rest from this file's tokens + components.

## Legal pages (privacy / terms)

Self-hosted at `/privacy` and `/terms`, on the same tokens: floating nav (Privacy / Terms / Support + Download), eyebrow + display h1 with serif accent, a `doc-meta` strip (last updated, company no.), a sticky "On this page" sidebar (≥901px) that highlights the section in view, the article column, and the funnel-page footer. Headings are sentence-cased with `id`s; the in-document Table of Contents is a grid of anchor cards. **The legal wording was byte-identical to the previous versions** (verified by diffing the extracted paragraph text) — only headings were re-cased and `<hr>` separators replaced by section spacing. The one addition is §13 "Website money check" on `/privacy` (section, sidebar link, TOC item), finalised by the owner on 1 Oct 2026 with its legal basis stated in the section. To update the legal text, edit the `<article>` content only and keep the h2 `id`s in step with the sidebar links.

## Home page (2026-11-17): the sprout look, Stash Assistant waitlist

`index.html` is a self-contained page (no framework) whose one job is the Stash Assistant waitlist; the app is no longer promoted on it. It has its own look, taken from the new sprout logo (`img/sprout.svg`, `img/sprout-180.png`), and does NOT use the dark tokens above: cream `#F5EFE4` page, paper `#FFFDF8` cards, forest `#24453A`/`#2B4D3F`, leaf `#3E7A55`, sage `#AEC8A4`, highlight `#D3E4C8`. Headlines Bricolage Grotesque 800 (no italics; the accent phrase is leaf green on a sage highlighter stripe, `.mark`), body DM Sans. Design canvas: https://claude.ai/artifact/DU8KSea2jaWMVseYsquG23.

Structure: nav (logo + section links, links hidden under 720px) → hero (headline, the waitlist card, and the example chat phone) → How it works (3 cards, growth-stage icons) → "Grow your money plant" (slider £5–£50 a week × 3/6/12 months; a potted plant grows up to six leaves) → FAQ (one open at a time) → final CTA → footer.

- **Waitlist contract = /early-access's.** The form (`#join`) imports `/early-access/phone.js`, validates the number, and goes to the same Stripe Payment Link with `client_reference_id=<app>_<E.164 digits>`, where `<app>` is the WhatsApp/iMessage switch above the phone. Stripe returns to `/early-access?paid=…` ("You're in."). `__tests__/siteRedesignAssets.test.ts` fails if the two pages' Stripe links differ.
- **The example chat is local and scripted.** Seven buttons under the phone each play one feature the Stash Assistant already has, in its own reply wording (`stash-assistant/src/copy/*`): log a spend, split a receipt photo (read-back, save, the forwardable pay-me link), find it cheaper (options + the leave line), save for a trip (the goal remembers "Dubai" from the earlier message), a big-payment alert (Stash texts first; the phone buzzes), send money (confirm, YES, the approval link, then a generic "Your bank" approval sheet slides up over the chat (`#bank-sheet`) before "Sent:"; the payment is approved in the bank, never in the chat), and a ❤️ reaction on thanks. Scenes live in `SCENES`; each message types into the composer, sends it (WhatsApp ticks sent → delivered → blue read; iMessage "Delivered" → "Read hh:mm"), shows typing dots, then streams the reply word by word. Skins switch by class on `#screen` (`.wa` / `.im`). A visually hidden `#sr-log` announces each finished message; the phone itself is `aria-hidden`.
- Blurred leaves fall behind the phone (`.fall`, transform-only, masked top and bottom); all motion stops under `prefers-reduced-motion`.
- **Link your bank (2026-11-17)** (`#link`, after How it works; nav link): three steps (text "link my bank", approve in your bank, get your number) beside an illustrative bank picker (`aria-hidden`). Copy says bank linking opens with the beta and names Plaid's FCA firm number (804718).
- **Bank ticker** (`#banks`, last section before the footer): two right-to-left marquees. Row 1 = logo + name cards from `/early-access/banks/` (Barclays, HSBC, Lloyds, NatWest, Santander, Nationwide, Monzo, Starling, Revolut, TSB); row 2 = names only of other personal banks on Plaid's UK coverage CSV (plaid.com/documents/eu_institution_coverage.csv, generated 13 Nov 2026). Halifax and Kroo are NOT on Plaid's UK list, so they are left off; re-check the CSV before adding a bank. Each row is the list twice, animated to -50%; pauses on hover, has a Pause/Play button (WCAG 2.2.2), and stops under reduced motion. `__tests__/siteLinkYourBank.test.ts` guards this.
- **Favicon**: `favicon.svg` is the sprout redrawn for small sizes (bigger leaves, 7-unit stem); `favicon.ico` (16/32/48, PNG entries) is rendered from it and is what every other page uses. `img/sprout.svg` stays the full-size logo. `og-image.png` is rendered from `og-source.html` (Chrome headless, 1200x630) in the sprout look.
- The previous Preact home page's files are still in `redesign/` (unused) so the `/redesign` redirects and the Preact pin test keep working.

## Exception: `/redesign` preview (2026-10-26)

`redesign/` is the next home page, ported from its Design canvas and served at `/redesign` (noindex, nothing links to it). It deliberately breaks two rules above, pending the owner's sign-off before it replaces `index.html`:

- **One small JS library.** The page is interactive throughout (dashboard demo, plan builder, spend game, Roast me, the 3D Stash Bot from `/pet/scene.js`), so it renders with **Preact 10.24.3** (MIT, ~11 KB), vendored at `redesign/vendor/preact.module.js` from the npm tarball. `__tests__/siteRedesignAssets.test.ts` pins its sha256. `redesign/runtime.js` renders the canvas template format (`{{ holes }}`, `<sc-for>`, `<sc-if>`); `redesign/app.js` holds the page logic. No build step, no other dependencies, no analytics.
- **Its own look.** Bricolage Grotesque replaces Clash Display for headlines; Geist and Instrument Serif stay. Tokens live on `.site` in the page's `<style>`.

Before it replaces the home page: server-render or prerender the copy (search engines and no-JS visitors currently get the `<noscript>` summary only), and carry over the live page's canonical, Open Graph tags, JSON-LD and App Store reviews.
