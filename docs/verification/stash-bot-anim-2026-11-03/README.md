# Stash Bot sequences, batch 1: verification (3 November 2026)

Branch `feat/stash-bot-animations`, with the real models merged from `feat/stash-bot-models` (aa07c0d5).
Local headless Chrome (WebGL) only. No device, simulator, app wiring or OTA. Nothing here proves on-device performance.

## Frames

Each JPEG is a row of still frames from one sequence. The scene is stepped by hand with `strip(name, opts)` in
`stash-pet/anim-check.html`, so the times in the captions are seconds into the sequence. Camera: front, slightly right.

- Baby and Kid, every sequence: `<sequence>-baby.jpg`, `<sequence>-kid.jpg`.
- Battery moment: `spareInsert-*`, `lastChance-*`, `lastChance-*-empty`, `unplug-*`, `replug-*`, `off-*`.
- A response window: `highFive-*` (answered at 2.0 s), `highFive-*-ignored`, `peekaboo-*` (revealed at 2.0 s).
- Bulky outfit (puffer, scarf, crossbody, backpack, cowboy hat, shades, smart watch): `*-kid-bulky.jpg`.
- Imports as a single catch: `catch-*-batch.jpg`.
- Item signature moves (Kid; headphones at Baby too): `sig-*.jpg`.
- Reduced motion (held key poses, same outcome): `rm-*.jpg`.

## Clip sweeps

`scripts/audit/stash-pet-clip-sweep.mjs --quick` (Grown, slim and round, every action):

| Build | Runs | Kinds of clip |
|---|---|---|
| origin/main 810cd4a3 | 4 (2 seeded) | 1, 1, 1, 4 |
| this branch, all actions | 3 | 1, 4, 2 |
| this branch, existing actions only, seeded | 1 | 1 |

The sweep is not deterministic. The scene calls `Math.random` and the page's own frames run before the sweep takes
over. Seeding `Math.random` doesn't fix it: two seeded origin/main runs gave 1 and then 4 kinds. The clip in every run
is the existing piggy in the upper arm (`wake`/`widgetSnooze`, about 7 cm). The other kinds are boba in `morning`
and trophy in `widgetSnooze`, both also produced by origin/main, plus a balloon in the head during `dance`, seen once
on the branch. All are in actions this branch doesn't change. None is in a new sequence.

New sequences only (`StashScene.debug.clipSweep`, every new sequence, sampled every 0.2 s):

- Kid and Teen, 8 outfits each, slim and round bodies, plus Baby, 6 outfits: 9,920 checks, **0 clips**.
- Kid (slim and round) and Baby, the bulky set (puffer, hoodie, scarf, backpack, cape, wings, guitar, skateboard,
  cowboy, headphones, shades, goggles, crossbody, money sack, smart watch, trophy, piggy, matcha): 4,043 checks, **0 clips**.
