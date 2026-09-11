# App Store screenshots — 6.9" iPhone (2026-09-11)

Seven promo frames, ready to upload to App Store Connect as-is: `1320×2868` px,
RGB PNG, no alpha — Apple's exact spec for the 6.9" display set (iPhone 16/17
Pro Max class). Upload in this order (`6.9-inch/`):

1. `01-home.png` — Daily number / "Make your loan last"
2. `02-call-solon.png` — Voice coach / "Call Solon before you buy"
3. `03-ask-atlas.png` — Ask Atlas / "Straight answers about your money"
4. `04-goals.png` — Goals / "Interrail, not the overdraft"
5. `05-scan-receipt.png` — No bank link / "Snap it. Stash reads it."
6. `06-weekly-budgets.png` — Weekly budgets / "Budgets that reset every week"
7. `07-split-bills.png` — Split bills / "Split it. Get paid back."

Frames 6–7 are optional extras (ASC allows up to 10 per size) — drop either
if 5 reads tighter in the listing.

## Provenance

Every device screen inside these frames is a real capture from the iOS
Simulator on the demo/marketing account (Alex Carter), not a mockup — taken
2026-09-11 against `app.json` version at the time (2.2.4, build 129). The
frame copy (headline/sub) mirrors `APP_STORE_LISTING_2026-09-05.md`, not
invented claims.

**If the UI has changed since 2026-09-11, these are stale — reshoot before
uploading.** Quick way to check: compare the home screen frame above against
a fresh simulator screenshot of the live build.

## Source / how to regenerate

- Editable canvas (design source, can be re-opened and edited):
  https://claude.ai/code/artifact/041040e6-56bf-48f1-8f03-d3a2d580f02a
- The canvas's own working files (`.dc.html` artboards + real screenshots)
  aren't in this repo — they live in the Claude Code session that built this
  (an early-preview "design canvas" tool). To regenerate: open the canvas
  link, use its Export PNG per artboard, or ask Claude Code to rebuild this
  folder from the canvas.
- These specific PNGs were rasterized headlessly (`Google Chrome --headless
  --screenshot --window-size=1320,2868 --force-device-scale-factor=1`) from
  a static HTML rebuild of each artboard, with the same copy/colors/layout
  as the canvas — not a manual "Export PNG" click, since this was done from
  an agent session with no interactive browser save dialog.

## Ship checklist

See `agentic-os/projects/stash-ai.md` → Ship section: this upload step is
listed there so `/ship` surfaces it before every submission.
