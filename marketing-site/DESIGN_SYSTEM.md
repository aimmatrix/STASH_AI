# Stash AI Marketing Site — Design System v2

> v2 "Ethereal Glass" redesign, 2026-07-27. Supersedes the Stitch-generated v1 (Tailwind CDN + Inter + Material Symbols).
> All four pages are self-contained HTML — hand-written CSS in a `<style>` block per page, **no Tailwind, no icon fonts, no JS frameworks**. Icons are inline SVG, stroke 1.1–1.6.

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
- Ambient: phone float (9s), chip floats (7–8s, staggered), marquee (46s linear), Solon orb pulse, waveform bars.
- Everything transform/opacity only; full `prefers-reduced-motion` kill switch on every page.

## Index page structure

> Repositioned 2026-09-05 ("cut to the spine"): student beachhead, runway ("days of money left") as the flagship number, Solon as the anti-impulse call. Split bills and every hidden app feature are gone from the page.

Nav (floating glass pill, sentinel-driven scrolled state, hamburger → full-screen staggered overlay) → Hero ("Your loan just landed. Make it last." + CSS-built runway phone mock `.rw-*`, labelled Illustrative, + floating chips) → marquee band (student "moments Stash catches") → **interactive runway calculator** (`#demo`, `.rc-*`: what landed / rent & bills / next drop date → days left ring, £/day, RAG pill; impulse chips show what a purchase costs in days; `?demo=0|1|2` pre-selects an impulse; all maths local) → How it works (3 steps: tell Stash what landed → one number a day → call Solon before you splurge; tilted phone collage) → Solon (call card with runway-aware transcript + weekly-overview phone) → Manifesto ("built around one number" / honest / UK) → Bento "Only what you'll use" (Atlas 7 + Receipt 5 / Weekly budgets 4 + Subs 4 + Goals 4) → Pricing → Trust → Early days → About/final CTA ("Next drop, don't wing it. Make it last.") → footer.

## Funnel pages (join / invite-goal / invite-friend)

Same shell, single centered column (max 420px). **JS contracts are load-bearing — do not rename these IDs**: `headline subhead invite-code-display copy-btn open-app-btn preview-*` (join/goal), `active-state expired-state invite-code sender-name sender-username avatar-circle mutual-chip` (friend). The goal page's subhead `<p>` must remain the h1's *direct* next sibling (`h1.nextElementSibling` in JS). Tailwind-era JS compat shims kept in CSS: `.hidden{display:none!important}`, `.flex{display:flex}`, `.avatar-img`. Copy feedback = `.copied` class toggle (two inline SVGs), not icon-font text swap. Goal page's sunset ring is decorative-only (a partial fill would falsely imply the goal is X% funded).

Preview cards start `hidden` and are populated by the live `invite-preview` Supabase edge function (anon key baked into each page); any fetch failure leaves the generic copy + download funnel intact — never a dead-end.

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

Features / Atlas / Pricing / Trust / Support / About standalone pages, self-hosted Privacy + Terms (currently Notion links), and a 404. Build them from this file's tokens + components.
