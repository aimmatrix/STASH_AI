# App Store screenshot prompts — Claude Design (2026-08-07)

Replaces the outdated panels in the current App Store set. Style is locked to the
existing listing: dark navy canvas, bold white headline with one mint-green phrase,
grey subhead, phone frame bleeding off the bottom.

**How to use:** paste **Prompt 0** once to set the style. Then for each panel, attach
the matching app screenshot and paste that panel's prompt. Claude composites your real
screenshot into the frame — it does not redraw the UI.

---

## Prompt 0 — Master style (paste once, first message)

```
You're designing App Store screenshot panels for STASH AI, a UK personal-finance app.
I'll attach one real app screenshot per panel and give you a headline. Build each panel
as a self-contained HTML page I can screenshot at exact pixel size.

CANVAS
- Exactly 1290 × 2796 px (iPhone 6.9"). No page scroll, no margins, no body padding.
- Background: flat #0B1220. No gradients, no noise, no blobs, no glow.

LAYOUT (top to bottom, this order every time)
1. 150px top padding.
2. Headline. Max 2 lines, sentence case, ends in a full stop. Bold geometric sans
   (Inter / SF Pro / Aeonik stack), ~92px, line-height 1.05, letter-spacing -0.03em,
   colour #FFFFFF. Exactly ONE phrase is coloured #2BD98A — the phrase I mark in
   **bold** in the panel prompt. Never colour the whole headline.
3. 28px gap. Subhead. One line if it fits, max two. ~40px, weight 400,
   colour #94A3B8, line-height 1.3.
4. 90px gap. The phone.

PHONE
- iPhone-style frame: 60px corner radius on the screen, 14px bezel in #1C2431,
  a soft 1px inner hairline at rgba(255,255,255,0.06). No dynamic island cutout drawn
  over the screenshot — the screenshot already has its own status bar.
- Screen width ~880px, horizontally centred, `object-fit: cover`, top-aligned.
- The phone bleeds off the BOTTOM edge of the canvas — it must not have a visible
  bottom bezel. Crop it, don't shrink it.
- A very subtle drop shadow only: 0 40px 120px rgba(0,0,0,0.55). Nothing coloured.

TYPE + TONE RULES (these are what make the set look like one family)
- Headline copy is a plain declarative sentence a person would say out loud.
  No marketing verbs, no exclamation marks, no emoji, no ALL CAPS.
- Left-align headline and subhead to the same 96px left margin. Do not centre text.
- The mint green appears in exactly two places per panel: the highlighted phrase and
  whatever is already green inside the screenshot. Nowhere else.
- No badges, no stars, no "New!" ribbons, no arrows, no annotation callouts, no
  device tilt, no perspective, no reflections.

OUTPUT
- One HTML file per panel, inline CSS, screenshot embedded as a data: URI so it's
  self-contained. Tell me the filename. Then render it so I can check it.
```

---

## Panel prompts

Attach the named screenshot with each one.

### 1 — Atlas nearby picks *(screenshot: Atlas "Alfredo pasta £30" chat)*

```
Panel 1. Attached screenshot: the Atlas chat showing nearby restaurant picks under £30.
Headline: "Ask where to eat — **for £30**."
Subhead: "Atlas finds real places near you that fit what you can actually spend."
Crop the screenshot so the "Nearby picks · Alfredo pasta / Under £30" list is the
visual centre of the phone screen. The green "Under £30" chip should sit roughly at
the phone's vertical midpoint.
```

### 2 — Assistants inbox *(screenshot: Chat tab with Your Coach + Tools + Group chats)*

```
Panel 2. Attached screenshot: the Chat tab — Your Coach card, Time Travel Simulator,
group chats.
Headline: "All your AI assistants, **one inbox**."
Subhead: "Atlas, Solon and the Simulator — a tap away."
Crop from the top so the "Your Coach" card with Message and Call buttons is fully
visible in the upper third of the phone screen.
```

### 3 — Goals list *(screenshot: Goals tab, MacBook Pro + Trip to Dubai)*

```
Panel 3. Attached screenshot: the Goals list showing "£91.76/week to make it".
Headline: "Know the **weekly number** that gets you there."
Subhead: "Every goal shows the pace you need — not just the total."
Crop so the purple "/week to make it" pill on the first goal card is clearly legible
and sits above the phone's midpoint. Hide the floating green + button if it lands
awkwardly against the crop edge.
```

### 4 — Goal detail *(screenshot: New MacBook Pro goal detail with sub-goals + journal)*

```
Panel 4. Attached screenshot: the goal detail screen with Sub-goals, Goal journal and
Priority.
Headline: "Break the big goal into **small ones**."
Subhead: "Sub-goals, a journal for tickets and bookings, and a priority that decides
what gets funded first."
Allow the subhead to run to two lines here — keep both lines within the 96px left
margin and don't shrink the type. Crop the screenshot to start at the £840.00 of
£2,400.00 header.
```

### 5 — Daily safe to spend *(screenshot: Dashboard with the £21.46 ring)*

```
Panel 5. Attached screenshot: the Dashboard "Daily Safe to Spend" ring.
Headline: "Know what's safe to spend. **Today**."
Subhead: "Live across every account, built around your payday."
Crop so the full green ring and "of £26.31/day" are centred in the phone screen, with
the Total Balance pill visible beneath it. This is the hero panel — make sure nothing
crops the ring.
```

### 6 — Tax + budgets *(screenshot: UK Tax card + Weekly Budgets)*

```
Panel 6. Attached screenshot: the UK Tax 2025/26 estimate card above Weekly Budgets.
Headline: "Know your **real take-home**."
Subhead: "UK tax estimated in seconds — then budgets that use what's left."
Crop from the top of the UK Tax card so the £31,167.60 take-home figure sits high in
the phone screen and the "Weekly Budgets" section is partly visible at the bottom.
```

### 7 — Activity feed *(screenshot: Activity, last 30 days)*

```
Panel 7. Attached screenshot: the Activity list — Costa Coffee, Moved to Pot rows,
Spotify, Co-op.
Headline: "Every pound, **where it went**."
Subhead: "Transactions, pots and transfers in one clean feed."
Crop to start just below the category filter chips so the panel leads with the
transaction rows. Keep at least six rows visible before the bottom bleed.
```

### 8 — Money Profile *(screenshot: Money Profile with 84 / 94 / 40 rings)*

```
Panel 8. Attached screenshot: Money Profile — the three score rings and the
"Tight Planner" money personality card.
Headline: "Your money has **a personality**."
Subhead: "A daily score for form, today and goals — and what's driving it."
Crop so the three rings sit in the top third and the blue "Tight Planner" label is
fully readable. The blue in the screenshot is fine — do not recolour it, and do not
add blue anywhere in the panel text.
```

### 9 — Solon voice call *(screenshot: Solon call with the particle orb)*

```
Panel 9. Attached screenshot: the Solon voice call screen with the orb.
Headline: "Just **talk** to your money."
Subhead: "Ask out loud — Solon answers in real time."
This screenshot has a near-black background (#000) that's darker than the #0B1220
canvas. Keep the canvas as-is; the bezel separation is enough. Centre the orb in the
phone screen and keep "Speaking..." and the transcript bubble visible.
```

---

## Revision prompts (if a panel comes back off-style)

```
Too much going on. Strip it back: flat #0B1220, no gradient, no glow, no badges.
Only the headline phrase I marked is green.
```

```
The headline is wrapping to 3 lines. Drop to 84px and keep it to 2 lines — do not
shorten the copy.
```

```
The phone has a visible bottom bezel. It must bleed off the bottom edge of the canvas.
Scale the phone up and crop rather than fitting it inside.
```

```
Regenerate all 9 panels with the exact same headline size, subhead size, left margin
and phone width, so they read as one set when scrolled side by side.
```

---

## Order for the listing

App Store shows the first 3 without scrolling — lead with the strongest.

1. Panel 5 (safe to spend) — the core promise
2. Panel 1 (Atlas nearby) — the newest, most differentiated feature
3. Panel 9 (Solon voice) — the "wow"
4. Panel 6 (tax + budgets)
5. Panel 3 (goals pace)
6. Panel 8 (money personality)
7. Panel 2 (assistants inbox)
8. Panel 4 (goal detail)
9. Panel 7 (activity)

## Spec reminders

- 1290 × 2796 px, PNG or JPEG, RGB, no alpha. App Store Connect also accepts
  1320 × 2868 — pick one and use it for all panels.
- Status bar in the source screenshots reads 02:23–02:25. Apple's own convention is
  09:41; the current listing already uses it. Either retake the screenshots at a faked
  time or ask Claude to mask the clock — flagging it rather than deciding for you.
- Localised sets inherit the same template; only the headline/subhead strings change.
```
