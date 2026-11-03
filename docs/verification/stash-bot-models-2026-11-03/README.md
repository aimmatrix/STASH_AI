# Stash Bot models: verification (3 November 2026)

Branch `feat/stash-bot-models`. Models live in `stash-pet/models/`; check page `stash-pet/models-check.html`.

## How these were made

```
npm i --no-save --ignore-scripts three@0.160.0 esbuild@0.24.0
node stash-pet/models/build-check.mjs          # bundles the check page script
node stash-pet/models/verify-glb.mjs           # GLB names, anchors, meshopt, sizes -> verify-glb-result.txt
# headless Chrome (SwiftShader WebGL), 1600x1000 or 1600x450:
#   models-check.html?shot=1&view=grid | stages | hands | states&set=<name> | contract
```

The GLBs rebuild byte-identically from `stash-pet/blender/build_shelf.py` and `build_spaceship.py`
(`Blender --background --factory-startup --python <script>`).

## Screenshots

| File | Shows |
|---|---|
| 01-grid-standalone | every builder on its own |
| 02-stages-baby-kid-teen-grown | a stand-in bot at each STAGE_SCALE with the chest panel, a held battery and the floor props at the suggested spots (the baby has no arms or body, so its battery sits beside it and it gets no panel) |
| 03-stages-plug-in-socket-holding-ball | the same, door shut, cable from the bot's back into the socket, holding the ball |
| 04 / 05 hand-props-kid / grown | each hand prop at its grip in a kid and a grown hand; the chest panel with a battery half out (kid) and seated (grown) |
| 06-17 states-* | each userData control at four values |

The stand-in bot is built from scene.js measurements (body, head, legs, arm lengths); it is not the real bot,
so exact hand poses are the animation agent's to tune.

`contract-result.txt`: the in-browser contract check (plan section 11.2), 88 checks.
