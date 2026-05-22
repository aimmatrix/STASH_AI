# Stash AI Marketing Site — Design System

> Source: Google Stitch, generated 2026-05-20 from the brand brief in this repo.
> Use as the source of truth when designing/coding the remaining pages (features, pricing, atlas, trust, support, about, privacy, terms, 404).

## Brand mood

"Quiet confidence." Targets a financially conscious UK audience that values precision without the anxiety typical of banking interfaces. Calm, professional, distinctly British — Monzo's warmth + Mercury's restraint + Apple Health's quietness.

## Colors (Tailwind config in `index.html`)

| Token | Hex | Use |
|---|---|---|
| `surface-bg` | `#111827` | Page background (canonical from `app.json`) |
| `background` / `surface-dim` | `#0c1322` | Deeper layer for elevation contrast |
| `surface-container` | `#1F2937` | Cards, modals, raised UI |
| `surface-container-high` | `#232a3a` | Hover/active surfaces |
| `surface-container-lowest` | `#070e1d` | Lowest layer (footer, sub-hero) |
| `primary` / `primary-fixed-dim` | `#4edea3` | Light emerald — text on dark for accents |
| `primary-container` | `#10B981` | **Canonical emerald** from `app.json` — primary CTAs |
| `secondary` | `#ffb95f` | Warm amber — emotional warmth, "Sunset" gradient start |
| `text-primary` | `#F9FAFB` | Body text on dark |
| `text-secondary` | `#9CA3AF` | Secondary metadata, labels |
| `border-muted` | `#374151` | Card outlines, low-contrast borders |
| `sunset-start` → `sunset-end` | `#F59E0B` → `#EF4444` | Reserved gradient for "savings goal reached" moments |

**Rule:** primary emerald `#10B981` only for positive financial actions and primary CTAs. The Sunset gradient is reserved for celebratory micro-moments — using it elsewhere dilutes its impact.

## Typography

**Inter only.** Variable weights 400–700, plus 900 for footer brand mark. Headlines tight-tracked (-0.01 to -0.02em letter-spacing), body generous line-height (1.5–1.6).

| Token | Size | Weight | Line height |
|---|---|---|---|
| `display-lg` | 48px | 700 | 1.1 |
| `headline-lg` | 32px | 600 | 1.2 |
| `headline-lg-mobile` | 24px | 600 | 1.2 |
| `currency-display` | 40px | 500 | 1.0 (use tabular-nums) |
| `body-lg` | 18px | 400 | 1.6 |
| `body-md` | 16px | 400 | 1.5 |
| `label-sm` | 12px | 600 | 1.0, +0.05em tracking |

**Critical:** all £ amounts must use Tailwind's `tabular-nums` utility so column alignment works in lists.

## Shape language

- Base radius `0.5rem` (8px) for buttons, inputs
- `rounded-xl` (12px) for raised buttons / hero CTAs
- `rounded-2xl` / `rounded-3xl` for cards in the bento grid
- `rounded-full` only for pill chips and avatar containers

## Spacing rhythm

8px unit. Stack scale: 8 (related), 16 (within card), 32 (between sections), 64+ (hero / section bleed). Container margin 24px on mobile, max-width 1200px on desktop.

## Components (canonical patterns)

**Primary button:** `bg-primary-container text-on-primary-container px-8 py-4 rounded-xl font-semibold hover:brightness-110 active:scale-95 transition-all duration-150 focus-ring shadow-lg shadow-primary-container/20`

**Secondary / disabled pill:** `px-6 py-4 rounded-xl border border-border-muted text-text-secondary bg-surface-container-low cursor-not-allowed` (used for "Google Play (Coming Soon)" today)

**Card:** `bg-surface-container p-8 rounded-2xl border border-border-muted/50 hover:border-primary/30 transition-colors`

**Sticky nav:** `sticky top-0 bg-background/80 backdrop-blur-md z-50` with logo on left, links centre/right, CTA pill far right.

**Focus ring:** `outline: 2px solid #10B981; outline-offset: 2px` on `:focus-visible` — applied via the `.focus-ring` class.

**Skip-to-content link:** off-screen at `top: -40px`, revealed to `top: 0` on focus. Already wired in `index.html`.

## Accessibility floor

WCAG 2.2 AA: 4.5:1 body contrast against `#111827` (achieved with `#F9FAFB` primary, `#9CA3AF` secondary at body weight). All interactive elements must have visible focus state. Skip-link present.

## What Stitch delivered + what's missing

✅ Home (`/`) — `index.html` (desktop, mobile-responsive via Tailwind)
✅ Design system — this file
✅ Split Bill invite (`/join/<CODE>` default) — `join.html` (Stitch 2026-05-20 batch 2)
✅ Shared Goal invite (`/join/<CODE>?k=goal`) — `invite-goal.html` (Stitch 2026-05-20 batch 2)
✅ Friend Request invite (`/friend/<CODE>`) — `invite-friend.html` (Stitch 2026-05-20 batch 2; active + expired states)
❌ Features (`/features`)
❌ Atlas (`/atlas`)
❌ Pricing (`/pricing`)
❌ Trust (`/trust`)
❌ Support (`/support`)
❌ About (`/about`)
❌ Privacy (`/privacy`) — currently redirects to Notion via footer link
❌ Terms (`/terms`) — currently redirects to Notion via footer link
❌ 404 (`/_not-found`)

When commissioning the rest, give Stitch this file as context so the new pages stay consistent.

## Routing (Vercel + Netlify)

The three invite pages are wired via query-conditioned rewrites:

| URL | Serves | Why |
|---|---|---|
| `/join/<CODE>` (no `?k=`) | `join.html` | Default / split-bill invite |
| `/join/<CODE>?k=split` | `join.html` | Explicit split-bill invite |
| `/join/<CODE>?k=goal` | `invite-goal.html` | Shared-goal invite (Vercel `has` matcher + Netlify `query` matcher) |
| `/friend/<CODE>` | `invite-friend.html` | Friend request landing (NOT yet wired in the app) |

The order in `vercel.json.rewrites` and `_redirects` matters — the `?k=goal` rule MUST precede the catch-all `/join/(.*)` rule, otherwise the catch-all matches first and goal invites silently land on the split-bill page.

## Preview cards — known TODO

All three invite pages have a `#preview-card` (or equivalent) DOM block that is `hidden` by default. They were designed by Stitch with realistic-looking sample data ("Japan Trip 2025", "Dinner at The Wolseley", "Alex M."). We intentionally hide them because:

- No public preview endpoint exists today
- Showing fake data to a real invite recipient would be misleading (their invite is for "Wedding Fund", not "Japan Trip")

When the public preview endpoints ship (likely a Vercel Edge Function calling `get_goal_preview_by_code` with the service role), the JS at the bottom of each page should:
1. Fetch `/api/preview/<kind>/<code>`
2. On success: populate the fields and remove the `hidden` class
3. On failure: leave the card hidden — never block the CTA
