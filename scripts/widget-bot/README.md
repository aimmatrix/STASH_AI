# Stash Bot widget pictures

WidgetKit can't run a WebView or WebGL, so the Stash Bot home screen widget
shows still PNGs of the bot. This folder poses the app's real 3D Stash Bot
(the built scene, `marketing-site/pet/scene.js`) and captures it.

```
node scripts/widget-bot/render.mjs           # all five moods
node scripts/widget-bot/render.mjs sleepy    # one mood
```

Needs Google Chrome (run headless with software WebGL) and macOS `sips`. No
npm dependencies. Re-run it after the scene changes (`stash-pet/scene.js`,
rebuilt by `scripts/build-stash-pet-scene.mjs`), then look at the contact
sheet before committing.

## What it writes

`targets/widget/Assets.xcassets/bot_stashbot_<mood>.imageset` for happy,
neutral, concerned, shocked and sleepy: `@2x` (320 px) and `@3x` (480 px)
transparent PNGs of a 160 pt square, and a `Contents.json`.

## How the pictures match the app

- The default look (cloud shell, green light, dots face, nothing worn) at the
  teen stage, in the scene's own Widget mode: head and shoulders, no floor or
  shadow, see-through.
- Each mood is a face the app already shows (`robot-capture.html` POSES):
  happy = the cheer face, neutral = calm, concerned = the worried mood (amber
  light), shocked = surprised, sleepy = low battery (with its "z").
- The capture copy of the scene pulls the Widget-mode camera back slightly
  (`SPAN_FROM`/`SPAN_TO` in `render.mjs`), because the dashboard card frames
  the antenna tip at its edge and a Home Screen tile has no padding. If a
  scene rebuild changes the minified name, `render.mjs` stops with a message
  rather than capturing the wrong framing.
- Idle moves shift the bot inside the still frame, so each mood retries until
  nothing touches the top or upper sides. `clean=false` in the output means it
  gave up: check that picture.

Contact sheet of the current set: `docs/verification/2026-10-18-stash-bot-widget-art.png`.
