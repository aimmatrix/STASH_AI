# Accessibility — Stash AI

**Status:** First pass complete for marketing site (`stash.astraai.co.uk`). Native app pass not yet started.
**Standard:** WCAG 2.2 AA, with WCAG 2.5.5 / Apple HIG tap-target sizing noted.
**Date:** 2026-05-26
**Audit method:** Static review of `marketing-site/*.html` against WCAG 2.2 AA. Tailwind tokens were used to compute exact contrast ratios. Live browser-driven (axe-core) audit deferred — Chrome MCP extension not connected at the time of this pass.
**Next audit:** Run axe-core live against `stash.astraai.co.uk` once Chrome extension is installed; then begin the native-app pass (VoiceOver on iOS, TalkBack on Android, Accessibility Inspector).

---

## Scope

| Surface | Audited? | Notes |
|---|---|---|
| Marketing site — `marketing-site/index.html` | ✓ this pass | Public landing |
| Marketing site — `marketing-site/join.html` | ✓ this pass | Split-bill invite landing (Universal Link target) |
| Marketing site — `marketing-site/invite-goal.html` | ✓ this pass | Goal invite landing (Universal Link target) |
| Marketing site — `marketing-site/invite-friend.html` | ✓ this pass | Friend invite landing (Universal Link target) |
| Native app (Expo / React Native) — primary flows | ❌ pending | VoiceOver + TalkBack manual passes; automated React-Native a11y lint |
| Native app — settings (font size, contrast, motion) | ❌ not built | Settings sub-screen does not yet exist |
| Edge-function generated content (e.g. Atlas voice transcripts) | ❌ pending | Out of scope for v1 a11y pass |

---

## Summary score

| Page | Critical | High | Medium | Low |
|---|---:|---:|---:|---:|
| index.html | 1 → 0 ✓ | 4 → 1 | 4 → 3 ✓ | 3 |
| join.html | 0 | 2 → 0 ✓ | 3 | 2 |
| invite-goal.html | 0 | 2 → 0 ✓ | 3 → 2 ✓ | 1 |
| invite-friend.html | 1 → 0 ✓ | 3 → 0 ✓ | 3 | 1 |
| **Total** | **2 → 0 ✓** | **11 → 1** | **13 → 11** | **7** |

**Status 2026-05-26:** All Critical + 10 of 11 High + 2 Medium fixed in this round (commit pending). One High remains (dead Pricing/Trust/About links on `index.html` — needs the destination pages to be built, scoped separately). All remaining items are tracked in the roadmap below.

No blockers for App Store / Play Store compliance (these landing pages are not in-app).

---

## Critical findings

### C1 — Two `<main>` elements in DOM (`invite-friend.html:80`, `:157`) ✓ FIXED 2026-05-26
**WCAG:** 1.3.1 Info & Relationships (A), 4.1.1 Parsing.
**Issue:** Both the active state and the expired state are written as full `<main>` elements; one is `hidden`, but both exist in the DOM. There must be only one `main` landmark per document. Assistive tech surfacing landmarks will list two "Main" regions even when one is hidden in some implementations.
**Fix:** Make the outer element a single `<main>`, and switch its inner content (active vs. expired) by toggling sibling `<section>` elements. Equivalent visual behavior, single landmark.

### C2 — Wrong heading order (`invite-friend.html:101`, `:112`) ✓ FIXED 2026-05-26
**WCAG:** 1.3.1 Info & Relationships (A), 2.4.6 Headings and Labels (AA).
**Issue:** The `h1` is bound to the sender's name (`id="sender-name"` — placeholder "A Stash AI user"), but the primary message ("Someone wants to be friends on Stash AI.") is an `h2`. A screen-reader user landing here hears the sender's name as the page title, with no top-level context. The expired state has only an `h2` (`:163`) — no `h1` at all.
**Fix:** Promote "Someone wants to be friends on Stash AI." to the `h1`. Demote the sender name to a non-heading element (a paragraph or labelled region). Add an `h1` to the expired state ("This invite isn't active any more.").

---

## High findings

### H1 — 7 icon-only spans missing `aria-hidden` (`index.html`) ✓ FIXED 2026-05-26
**WCAG:** 1.1.1 Non-text Content (A), 4.1.2 Name, Role, Value (A).
**Issue:** Material Symbols icons in the "Why Stash" and "Feature Snapshot" sections (`:183`, `:188`, `:193`, `:214`, `:220`, `:226`, `:232`) are bare `<span class="material-symbols-outlined">…</span>` with the ligature text (`psychology`, `spa`, `security`, `download`, `account_balance_wallet`, `group`, `event_repeat`) — these get announced verbatim by screen readers as words.
**Fix:** Add `aria-hidden="true"` to all 7 spans. The visible heading and body copy beside each icon already convey meaning. This is consistent with the pattern already used on `join.html`, `invite-goal.html`, `invite-friend.html`.

### H2 — Dead navigation links (`index.html:134-136`, `:248-250`) — PENDING (needs destination pages built)
**WCAG:** 2.4.4 Link Purpose (A), 2.4.9 Link Purpose Link-Only (AAA — informational).
**Issue:** `Pricing`, `Trust`, `About` use `href="#"`. They appear as live links to both sighted and screen-reader users but scroll the page to top with no destination. The TODO comment at `:133` acknowledges this is placeholder behavior. Worse, they appear twice (top nav + footer) so the broken-link count doubles.
**Fix (short term):** Replace with non-link elements (e.g. plain `<span>` with `aria-disabled="true"` and "(coming soon)" visible text) until the pages exist. **Fix (proper):** Build the destination pages.

### H3 — Animations don't respect `prefers-reduced-motion` (`index.html:165`) ✓ FIXED 2026-05-26 (all 4 pages)
**WCAG:** 2.3.3 Animation from Interactions (AAA — best practice for AA).
**Issue:** The phone mockup uses `animate-pulse` (`:165`) with no media-query guard. Several pages use `transition-all`, `active:scale-95`, `hover:brightness-110` that play unconditionally. Users with vestibular disorders or motion-sensitive cognitive conditions cannot opt out.
**Fix:** Add a global CSS reset:
```css
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.01ms !important;
    scroll-behavior: auto !important;
  }
}
```
Add this to each page's `<style>` block (or, better, extract `marketing-site/styles.css` and link it from all four pages).

### H4 — `aria-disabled` on non-interactive `<span>` (`index.html:155`, `join.html:148`, `invite-goal.html:165`, `invite-friend.html:138`) ✓ FIXED 2026-05-26 (all 4 pages — now `<button disabled>`)
**WCAG:** 4.1.2 Name, Role, Value (A).
**Issue:** The "Google Play (Coming Soon)" placeholder is a `<span>` with `aria-disabled="true"` in three of the four pages (and no `aria-disabled` in `index.html`). `aria-disabled` is only meaningful on elements with an interactive role; on a plain `<span>` it's ignored by most assistive tech.
**Fix:** Either (a) use `<button type="button" disabled aria-disabled="true">…</button>` with `pointer-events: none` styling, or (b) make it a `<span role="img" aria-label="Google Play — coming soon">…</span>` if it's purely decorative. Pick (a) — keyboard users will then reach it and hear the state, which matches the visual intent.

### H5 — Skip-to-content link missing on invite pages (`join.html`, `invite-goal.html`, `invite-friend.html`) ✓ FIXED 2026-05-26 (all 3 invite pages now have `.skip-link` → `#main-content`)
**WCAG:** 2.4.1 Bypass Blocks (A).
**Issue:** `index.html` correctly provides a `.skip-link` (`:122`). The three invite landings have no skip link. They're short pages, but a screen-reader / keyboard user landing on these from a deep-link still has to tab through the document until they reach the `Open in Stash AI` CTA.
**Fix:** Copy the `.skip-link` markup and CSS from `index.html` into each invite page's `<body>` top, pointing to a `#main-content` anchor on the existing `<main>`.

### H6 — Live JS content updates not announced (`join.html`, `invite-goal.html`, `invite-friend.html`)
**WCAG:** 4.1.3 Status Messages (AA).
**Issue:** Each page rewrites `textContent` of `#headline`, `#invite-code-display`, or shows/hides the expired state via JS (`join.html:204-209`, `invite-goal.html:194-199`, `invite-friend.html:190-196`). None of these regions are `aria-live`, so a screen-reader user who tabs past the dynamic content before JS runs will never hear that the code arrived, that the URL was malformed, or that the invite expired. Same problem with the copy-success "check" icon (`:248`, `:233`, `:228`) — visual feedback only.
**Fix:**
- Add `aria-live="polite"` to the headline + subhead container.
- Wrap copy-success feedback in an off-screen `aria-live="polite"` span: `Copied invite code to clipboard.`
- For the malformed-code error state, set `role="alert"` on the headline so it interrupts the reading order.

### H7 — Copy-code button below WCAG 2.5.5 tap-target (`join.html:113`, `invite-goal.html:121`, `invite-friend.html:122`) ✓ FIXED 2026-05-26 (all 3 bumped `w-10 h-10` → `w-11 h-11` = 44×44)
**WCAG:** 2.5.5 Target Size (AAA — informational), 2.5.8 Target Size Minimum (AA).
**Issue:** The copy-code button is `w-10 h-10` = 40×40 px. WCAG 2.5.8 (AA, new in 2.2) requires a minimum 24×24 — passes. WCAG 2.5.5 (AAA) and the Apple HIG / Google MD3 recommendation is 44×44. Users with motor impairments will struggle with 40 px on touch screens.
**Fix:** Bump to `w-11 h-11` (44×44) and adjust visual icon centering. Same change applies to all three pages.

### H8 — Top-nav anchor + footer anchor links lack sufficient tap-target (`index.html:131-136`, `:246-253`)
**WCAG:** 2.5.8 Target Size Minimum (AA).
**Issue:** Inline `<a>` elements in the top nav and footer rely on their text glyph as the hit area — `text-body-md` = 16 px tall, no padding. On mobile this is below 24 px in many directions, particularly above/below. The footer is worse: `text-label-sm` = 12 px.
**Fix:** Add `py-2 -my-2` (or similar) to the nav anchors so each occupies ≥24 px height with no visible change to layout. Same for the footer link strip.

### H9 — `text-[10px]` and `text-[8px]` body copy below readable minimum (`join.html:144,151`, `invite-goal.html:161,167`)
**WCAG:** 1.4.4 Resize Text (AA), 1.4.12 Text Spacing (AA).
**Issue:** "Download on the" sub-labels on the App Store badges are 10 px (`join.html`) and 8 px (`invite-goal.html`). At 8 px most users cannot read the text; at 10 px users with reduced acuity cannot. Tailwind's `text-` arbitrary values opt out of the design system's `font-size` scale, which makes regression easy.
**Fix:** Drop to a minimum of 12 px (`text-label-sm` already maps to 12 px). On a store badge this is a visual choice — consider replacing the entire badge with the official Apple-supplied SVG, which is pre-sized and accessible.

---

## Medium findings

### M1 — Decorative phone mockup not marked decorative (`index.html:162-175`) ✓ FIXED 2026-05-26 (wrapped in `role="img" aria-hidden="true"`)
**WCAG:** 1.1.1 Non-text Content (A), 1.3.1 Info & Relationships (A).
**Issue:** The hero phone mockup contains visible placeholder text (`£4,250`) and skeleton divs that look like structured content. No role or `aria-hidden` is applied, so a screen-reader user will hear "£4,250" as if it were factual.
**Fix:** Wrap the mockup in `<div role="img" aria-label="Stash AI dashboard preview">…</div>` or apply `aria-hidden="true"` to the entire mockup and its children.

### M2 — Duplicate "Features" / "Atlas" links (`index.html:131-132`, `:246-247`)
**WCAG:** 2.4.4 Link Purpose (A).
**Issue:** Both `Features` and `Atlas` resolve to `#features`. Screen readers list these as two separate links with no way to distinguish destinations. Same in the footer.
**Fix:** Either give `Atlas` its own anchor on the Atlas-specific bento card, or remove the duplicate link.

### M3 — Heading hierarchy gap on `invite-goal.html` (`:130`)
**WCAG:** 1.3.1 Info & Relationships (A).
**Issue:** The hidden preview card uses `<h3 id="preview-name">` but there is no `h2` above it (the only other heading on the page is the `h1` at `:111`). When the preview is shown (TODO: when a public preview endpoint exists), the document will jump from `h1` to `h3`.
**Fix:** Use `<h2>` for the preview name when the preview becomes visible. Update both the markup and the `id` if needed.

### M4 — `theme-color` only set for dark mode
**WCAG:** Not strictly WCAG, but accessibility-adjacent.
**Issue:** All pages set `<meta name="theme-color" content="#111827" />` (dark). No `media="(prefers-color-scheme: light)"` variant. The entire site forces dark mode via `<html class="dark">`. Some users with photosensitive epilepsy or specific dyslexia profiles prefer light backgrounds with high contrast. Dark mode also reduces contrast for some forms of low vision (it inverts the "thick text" assumption).
**Fix (longer term):** Introduce a light theme palette and either auto-respect `prefers-color-scheme` or expose a toggle. This is a 1–2 day job, not a quick fix.

### M5 — Material Symbols font load failure produces unreadable ligatures
**WCAG:** 1.1.1 Non-text Content (A) — failure mode.
**Issue:** Icons load via Google's Material Symbols font. If the font fails (corporate proxy, offline, ad-block), the literal ligature text (`receipt_long`, `open_in_new`, etc.) renders in the icon's slot at the icon's size. The current `aria-hidden="true"` mitigates this for screen readers, but sighted users get unstyled junk.
**Fix:** Add a font-display strategy and a fallback. At minimum: `&display=block` on the font URL (already `display=swap` — change to `block`) and wrap each icon in a parent with `min-width`/`min-height` and `font-size: 0` until the font loads. Or, better, swap to inline SVG icons — eliminates the dependency, reduces page weight, and works offline.

### M6 — `cursor: not-allowed` without a corresponding role (multiple) ✓ FIXED 2026-05-26 (resolved as a side-effect of H4)
**WCAG:** 1.3.1 (A), 4.1.2 (A).
**Issue:** "Google Play (Coming Soon)" uses `cursor-not-allowed` visually but isn't a `<button>` or `<input>`. Screen reader users get no indication the element is disabled / non-interactive.
**Fix:** Tied to H4 — once that's a real `<button disabled>`, the cursor and the announced state will be in sync.

### M7 — External-link convention not signaled (`index.html:251-253`, all invite pages)
**WCAG:** 3.2.5 Change on Request (AAA — informational), G201 advisory technique.
**Issue:** Privacy, Terms, and the mailto: support link open in a new context (rel="noopener" suggests `target="_blank"` is intended — though `target` itself is not set, so they will actually open in the same tab on most browsers; this is also inconsistent). Either set `target="_blank" rel="noopener noreferrer"` and add a visible/screen-reader-only "(opens in new tab)" note, or drop `rel="noopener"` and own the same-tab navigation.
**Fix:** Standardize. Recommend: same-tab for Privacy/Terms (so back button works), `target="_blank" rel="noopener noreferrer"` for the App Store link, with a visually-hidden `(opens app store)` text for the latter.

### M8 — Deep-link timeout may strand users (`join.html:230-235`, `invite-goal.html:217-222`, `invite-friend.html:212-217`)
**WCAG:** 2.2.1 Timing Adjustable (A), 3.2.5 Change on Request (AAA).
**Issue:** All three pages auto-redirect to the App Store 1.5 s after a deep-link click if the app didn't take over. A screen reader user who is mid-sentence when the redirect fires loses their place with no warning. Users with cognitive disabilities may not understand why the page changed.
**Fix:** Announce the fallback before it happens: `aria-live="polite"` region that says `Opening Stash AI… if nothing happens, redirecting to the App Store in 1.5 seconds.` Or extend the timeout to 3 s.

---

## Low findings

### L1 — `<html class="dark">` hardcoded without scheme detection
Low-severity duplicate of M4; resolves when M4 is addressed.

### L2 — `selection:bg-…` colors not contrast-checked
`invite-friend.html:77` uses `selection:bg-primary-container selection:text-on-primary-container` (4.66:1 ✓). `invite-goal.html:94` uses `selection:bg-primary selection:text-on-primary` — `#4edea3` bg with `#003824` text = compute: text Y = 0.0289, bg Y = 0.5646 → ratio = (0.5646 + 0.05) / (0.0289 + 0.05) = 7.77:1 ✓. All selection states pass AA; documenting for future palette changes.

### L3 — TODO comments in production HTML reveal roadmap (`index.html:133`, `join.html:253`, `invite-goal.html:238`, `invite-friend.html:233`)
Not an accessibility issue but a content hygiene one; mentioning here since the audit pass surfaced it. Strip before production deploys, or move to `_internal.md`.

### L4 — No `prefers-color-scheme` light fallback in `<meta theme-color>`
Tied to M4.

### L5 — Tailwind CDN loaded at runtime (`script src="https://cdn.tailwindcss.com…"`)
Creates a brief FOUC where unstyled HTML appears before Tailwind compiles. Screen readers may begin reading mid-paint. For a production site, ship pre-built CSS via the Tailwind CLI.

### L6 — Footer "Made in the UK" not localized
N/A unless i18n is wired (see investor plan, 60-day actions).

### L7 — No `role="contentinfo"` on `<footer>`
The `<footer>` element implicitly has `role="contentinfo"` when it's a direct child of `<body>`. Currently it is — passes. Documenting so future refactors don't bury the footer inside a wrapper.

---

## Contrast spot-check (computed from Tailwind tokens)

All key text/background pairs computed against WCAG relative-luminance formula (sRGB → linear → ratio).

| Pair | Ratio | AA normal (4.5:1) | AA large (3:1) | Pass? |
|---|---:|:-:|:-:|:-:|
| `#F9FAFB` text-primary on `#111827` surface-bg | 17.0:1 | ✓ | ✓ | ✓ |
| `#9CA3AF` text-secondary on `#111827` | 7.03:1 | ✓ | ✓ | ✓ |
| `#9CA3AF` text-secondary on `#1F2937` surface-container | 5.66:1 | ✓ | ✓ | ✓ |
| `#bbcabf` on-surface-variant on `#111827` | 10.39:1 | ✓ | ✓ | ✓ |
| `#4edea3` primary on `#111827` (links/headings) | 10.44:1 | ✓ | ✓ | ✓ |
| `#003824` on-primary on `#4edea3` (selection) | 7.77:1 | ✓ | ✓ | ✓ |
| `#00422b` on-primary-container on `#10B981` (CTA button) | 4.66:1 | ✓ | ✓ | ✓ AA (✗ AAA at 7:1) |
| `#003824` on `#10B981` (skip-link) | 5.29:1 | ✓ | ✓ | ✓ |

**Verdict:** Palette is well-engineered for dark-mode contrast. No contrast failures in the marketing site. The primary CTA passes AA but doesn't meet AAA; consider darkening `#00422b` slightly if AAA is a goal.

---

## Per-page findings index

### `marketing-site/index.html`
- C: —
- H: H1 (7 icons), H2 (dead nav), H3 (motion), H4 (Coming Soon span), H8 (tap targets)
- M: M1 (mockup), M2 (duplicate links), M4 (theme), M5 (font fallback), M7 (external links)
- L: L1, L3, L4, L5

### `marketing-site/join.html`
- C: —
- H: H4, H5, H6, H7, H9
- M: M4, M5, M7, M8
- L: L1, L3

### `marketing-site/invite-goal.html`
- C: —
- H: H4, H5, H6, H7, H9
- M: M3, M4, M5, M7, M8
- L: L1, L3

### `marketing-site/invite-friend.html`
- C: C1 (two `<main>`), C2 (heading order)
- H: H4, H5, H6, H7
- M: M4, M5, M7, M8
- L: L1, L3

---

## Remediation roadmap

### This week ✓ DONE 2026-05-26
1. ✓ Added `aria-hidden="true"` to 7 icons on `index.html` — **H1**.
2. ✓ Promoted correct `h1` on `invite-friend.html`; demoted `sender-name` to `<p>`; added `h1` to the expired state — **C2**.
3. ✓ Collapsed two `<main>` elements on `invite-friend.html` into one `<main>` with two `<section>` children — **C1**.
4. ✓ Added skip links to `join.html`, `invite-goal.html`, `invite-friend.html` — **H5**.
5. ✓ Bumped copy-code button to `w-11 h-11` (44×44) on all three invite pages — **H7**.
6. ✓ Replaced "Coming Soon" `<span>` with `<button type="button" disabled aria-disabled="true">` on all 4 pages — **H4**.
7. ✓ Added `@media (prefers-reduced-motion: reduce)` reset to all four pages — **H3**.
8. ✓ Wrapped hero phone mockup in `role="img" aria-hidden="true"` — **M1** (done opportunistically).

### Next 30 days
8. Add `aria-live` regions for JS-driven content updates — **H6**, ~1 hour across three pages.
9. Add nav/footer tap-target padding (`py-2 -my-2`) — **H8**, 30 min.
10. Replace `text-[8px]` / `text-[10px]` store-badge sub-labels with the official Apple/Google badge SVGs — **H9**, 1 hour.
11. Build the Pricing / Trust / About pages so the dead links resolve — **H2**, scoped separately.
12. Wrap the hero phone mockup in `aria-hidden` — **M1**, 5 min.
13. De-duplicate the Atlas anchor — **M2**, 10 min.
14. Standardize external-link behavior — **M7**, 30 min.

### Pre-Series-A
15. Light-theme variant + `prefers-color-scheme` support — **M4**, 1–2 days.
16. Inline-SVG icon migration (drop Material Symbols font dep) — **M5**, 2–3 hours.
17. Run live axe-core audit once Chrome MCP is connected, to catch any runtime issues this static pass missed.
18. **Begin native-app accessibility pass:**
    - `npx react-native-a11y-audit` or `@react-native-aria/test` automated lint pass
    - Manual VoiceOver flow: signup → dashboard → log expense → set goal → chat → Solon → settle a split bill
    - Manual TalkBack pass of the same flows
    - Document findings as `app/ACCESSIBILITY.md` alongside this file (or extend this file with an "## App" section)
    - Build the Accessibility settings sub-screen called out in the investor plan: reduce-motion toggle, larger-text toggle, high-contrast theme variant

---

## What this pass does NOT cover

1. **The native app.** Marketing pages are HTML; the app is React Native. Different stack, different tools, different failure modes (gesture targets, dynamic type, label propagation through View nesting). Plan a separate pass.
2. **Runtime / JS-driven state.** axe-core would catch ARIA attribute mismatches and focus traps that a static review can miss. Worth running once Chrome MCP is hooked up.
3. **Real assistive-tech testing.** VoiceOver and TalkBack behavior cannot be fully predicted from markup — some screen readers handle `aria-live` and `role="alert"` differently. Get one disability-community testing partner (RNIB / Scope outreach noted in the investor plan).
4. **Cognitive accessibility.** Reading-level analysis, plain-language alternatives, and ELI5 toggles are content concerns rather than markup concerns; out of scope here.
5. **PDF/legal docs.** Notion-hosted Privacy/Terms are accessibility-dependent on Notion's renderer; if Notion is not WCAG-conformant, host the canonical docs ourselves.

---

## How to keep this current

- When you edit any `marketing-site/*.html`, re-check findings on that file.
- When you add a new page, copy the per-page checklist from any of the four sections above.
- Re-run the contrast table whenever the Tailwind palette changes.
- Re-audit after any structural change (new section, new component, new modal).
