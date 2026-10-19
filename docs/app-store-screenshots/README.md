# App Store screenshots — 6.9" iPhone (2026-09-11, +2 on 2026-09-15)

Nine promo frames, ready to upload to App Store Connect as-is: `1320×2868` px,
RGB PNG, no alpha — Apple's exact spec for the 6.9" display set (iPhone 16/17
Pro Max class). Upload in this order (`6.9-inch/`):

1. `01-home.png` — Daily number / "Make your loan last"
2. `02-call-solon.png` — Voice coach / "Call Solon before you buy"
3. `03-ask-atlas.png` — Ask Atlas / "Straight answers about your money"
4. `04-goals.png` — Goals / "Interrail, not the overdraft"
5. `05-scan-receipt.png` — No bank link / "Snap it. Stash reads it."
6. `06-weekly-budgets.png` — Weekly budgets / "Budgets that reset every week"
7. `07-split-bills.png` — Split bills / "Split it. Get paid back."
8. `08-meet-recap.png` — New character / "Meet Recap."
9. `09-character-picker.png` — Six characters / "Same numbers. Different delivery."

Frames 6–9 are optional extras (ASC allows up to 10 per size) — drop any of
them if 5–7 reads tighter in the listing.

## 2026-10-19: Stash Bot, new Atlas and weekly safe-to-spend (frames 10–12)

Three new frames, `1320×2868` RGB PNG like the rest. Real captures from the iPhone 17
simulator (1206×2622, signed in as the Alex Carter demo account, 9:41 status bar) of the
latest `main` code (2.3.4), framed the same way as frames 1–9. They are downscaled into
the phone slot, not upscaled.

- `10-weekly-safe-to-spend.png`: "Know what's left this week" (the weekly ring)
- `11-atlas-new.png`: "Ask Atlas. Get a straight answer" (the new Atlas screen)
- `12-stash-bot.png`: "Meet Stash Bot" (Dress up tab with the Pro pieces, free wizard hat on)

ASC allows 10 screenshots per size, and there are now 12 files. **Suggested upload set of 8–9:**

1. `12-stash-bot.png`
2. `11-atlas-new.png`
3. `10-weekly-safe-to-spend.png`
4. `02-call-solon.png`
5. `04-goals.png`
6. `05-scan-receipt.png`
7. `06-weekly-budgets.png`
8. `07-split-bills.png`
9. `01-home.png` (optional)

**Drop `03-ask-atlas.png`** (replaced by 11, the Atlas screen was redesigned) and **`08-meet-recap.png` / `09-character-picker.png`**
(the Recap character was removed from the app in PR 128, so they show something users can't get).
Frames 02, 04–07 and 01 were captured 2026-09-11 on build 129: reshoot any that no longer
match the live app before uploading.

The Stash Bot frame shows Pro-only items ("Free with Pro", PRO badges). Stash Bot is
Pro-only today (`STASH_BOT_PRO_ONLY`), so the listing copy should say so.

## Provenance

Frames 1–7: real captures from the iOS Simulator on the demo/marketing
account (Alex Carter), not a mockup — taken 2026-09-11 against `app.json` at
the time (2.2.4, build 129). Frame copy mirrors `APP_STORE_LISTING_2026-09-05.md`.

Frames 8–9: added 2026-09-15 for the new Recap character. Real captures too,
but from the iPhone 17 Pro simulator (1206×2622, 6.3") — the iPhone 17 Pro Max
sim (native 6.9") was signed out of the demo account and needs its password to
recapture, which this session doesn't have and won't enter. The frame's device
image is a ~9.5% upscale of the real capture to fill the 906px slot; the copy
("Same numbers. Different delivery.") reuses the actual in-app picker text, not
an invented claim. **Recapture natively on the Pro Max sim before shipping if
the upscale reads soft in the ASC preview** — sign into the demo account there,
then ask Claude Code to redo frames 8–9 at native 6.9".

**If the UI has changed since a frame's capture date, it's stale — reshoot
before uploading.** Quick way to check: compare a frame above against a fresh
simulator screenshot of the live build.

## Source / how to regenerate

- Editable canvas (design source, can be re-opened and edited; frames 8–9
  live here too now, titled "8 · Meet Recap" and "9 · Six characters"):
  https://claude.ai/code/artifact/041040e6-56bf-48f1-8f03-d3a2d580f02a
- The canvas's own working files (`.dc.html` artboards + real screenshots)
  aren't in this repo — they live in the Claude Code session that built this
  (an early-preview "design canvas" tool). To regenerate: open the canvas
  link, use its Export PNG per artboard, or ask Claude Code to rebuild this
  folder from the canvas.
- Every PNG in this folder was rasterized headlessly (`Google Chrome
  --headless --screenshot --window-size=1320,2868 --force-device-scale-factor=1
  --hide-scrollbars`) from a static HTML rebuild of each artboard, with the
  same copy/colors/layout as the canvas — not a manual "Export PNG" click,
  since this was done from an agent session with no interactive browser save
  dialog.

## Ship checklist

See `agentic-os/projects/stash-ai.md` → Ship section: this upload step is
listed there so `/ship` surfaces it before every submission.
