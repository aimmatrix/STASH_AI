# Stash AI Marketing Site — Design System v2

> v2 "Ethereal Glass" redesign, 2026-07-27. Supersedes the Stitch-generated v1 (Tailwind CDN + Inter + Material Symbols). Polish pass 2026-09-09: FAQ replaces the "Early days" placeholder, scroll-driven parallax, animated runway ring, cursor glow on cards, branded 404.
> Every page (index, no-job, join, invite-goal, invite-friend, reset-password, 404) is self-contained HTML — hand-written CSS in a `<style>` block per page, **no Tailwind, no icon fonts, no JS frameworks**. Icons are inline SVG, stroke 1.1–1.6.

## Brand mood

"Quiet confidence, after dark." OLED-black fintech with an emerald aurora — glassy cards, hairline borders, film grain, editorial serif accents. Premium-agency register, not template. Honest-content rules still apply: no invented testimonials, no fake numbers presented as real (the affordability demo is labelled "Illustrative demo").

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

Nav (floating glass pill, sentinel-driven scrolled state, hamburger → full-screen staggered overlay) → Hero ("Your loan just landed. Make it last." + real simulator screenshot `img/S_home_runway.jpg` (student demo account) + floating chips) → marquee band (student "moments Stash catches") → **interactive runway calculator** (`#demo`, `.rc-*`: what landed / rent & bills / next drop date → days left ring, £/day, RAG pill; impulse chips show what a purchase costs in days; `?demo=0|1|2` pre-selects an impulse; all maths local) → How it works (3 steps; tilted collage of `S_home_top.jpg` + `S_atlas.jpg`) → Solon (call card + real call screen `S_solon_call.jpg`) → Manifesto ("built around one number" / honest / works without a bank login) → Bento "Only what you'll use" (Atlas 7 + Receipt 5 / Weekly budgets 4 + Subs 4 + Goals 4) → Pricing → Trust → **FAQ** (`#faq`, five `button.faq-q` + `div.faq-a` accordions, grid-rows height transition, closed panels carry `inert`, `FAQPage` JSON-LD in the head — answers must only restate facts already on the page) → About/final CTA ("Next drop, don't wing it. Make it last.") → footer. Section heads share `.sec-head`; every `section[id]` gets `scroll-margin-top` from CSS.

## Funnel pages (join / invite-goal / invite-friend)

Same shell, single centered column (max 420px). **JS contracts are load-bearing — do not rename these IDs**: `headline subhead invite-code-display copy-btn open-app-btn preview-*` (join/goal), `active-state expired-state invite-code sender-name sender-username avatar-circle mutual-chip` (friend). The goal page's subhead `<p>` must remain the h1's *direct* next sibling (`h1.nextElementSibling` in JS). Tailwind-era JS compat shims kept in CSS: `.hidden{display:none!important}`, `.flex{display:flex}`, `.avatar-img`. Copy feedback = `.copied` class toggle (two inline SVGs), not icon-font text swap. Goal page's sunset ring is decorative-only (a partial fill would falsely imply the goal is X% funded).

Funnel pages share the home page's button sheen and cursor-glow ring, plus a CSS-only staggered entrance on `.stack > *` (`stackIn`, nth-child delays) — no JS was added to the load-bearing scripts; the glow listener lives in a separate `<script>` at the end of body. Preview cards start `hidden` and are populated by the live `invite-preview` Supabase edge function (anon key baked into each page); any fetch failure leaves the generic copy + download funnel intact — never a dead-end.

## Routing (Vercel + Netlify) — order matters

| URL | Serves | Why |
|---|---|---|
| `/join/<CODE>` (no `?k=`) | `join.html` | Default / split-bill invite |
| `/join/<CODE>?k=split` | `join.html` | Explicit split-bill invite |
| `/join/<CODE>?k=goal` | `invite-goal.html` | Shared-goal invite (Vercel `has` matcher + Netlify `query` matcher) |
| `/friend/<CODE>` | `invite-friend.html` | Legacy friend landing (code in path) |
| `/add-friend/<username>?ref=<CODE>` | `invite-friend.html` | Real friend invite links (code in query) |

The `?k=goal` rule MUST precede the catch-all `/join/(.*)` rule in `vercel.json` and `_redirects`, otherwise goal invites silently land on the split-bill page.

## Performance & SEO

Single-file pages; only external requests are the two font CDNs and screenshots. Hero image preloaded + `fetchpriority=high`, others lazy. Global `img { height: auto }` guards against attribute-height distortion. JSON-LD `SoftwareApplication` on index; OG/Twitter/canonical/Apple smart banner preserved; funnel pages `noindex`. Inline SVG favicon (emerald S).

## Accessibility floor

WCAG 2.2 AA contrast on `--bg`; visible `:focus-visible` rings everywhere; skip-links on all pages; demo stage is `aria-live="polite"`; decorative art is `aria-hidden`; reduced-motion honored.

## Local preview

`.claude/launch.json` → "marketing-site" (port 8766) mirrors the Vercel rewrites above, including `?k=goal`.

## Still-unbuilt pages

Features / Atlas / Pricing / Trust / Support / About standalone pages. `404.html` exists (Vercel serves it for unmatched routes). Build the rest from this file's tokens + components.

## Legal pages (privacy / terms)

Self-hosted at `/privacy` and `/terms`, on the same tokens: floating nav (Privacy / Terms / Support + Download), eyebrow + display h1 with serif accent, a `doc-meta` strip (last updated, company no.), a sticky "On this page" sidebar (≥901px) that highlights the section in view, the article column, and the funnel-page footer. Headings are sentence-cased with `id`s; the in-document Table of Contents is a grid of anchor cards. **The legal wording is byte-identical to the previous versions** (verified by diffing the extracted paragraph text) — only headings were re-cased and `<hr>` separators replaced by section spacing. To update the legal text, edit the `<article>` content only and keep the h2 `id`s in step with the sidebar links.
