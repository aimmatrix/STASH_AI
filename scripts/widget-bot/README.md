# Stash Bot widget pictures

WidgetKit can't run React Native or react-native-svg, so the Stash Bot home
screen widget shows still PNGs of the avatar. This folder renders them from
the app's own art.

```
node scripts/widget-bot/render.mjs
```

Run it again whenever the avatar art changes (`components/solonAvatar/**`,
`components/SolonCharacterAvatar.tsx`, the faces in `lib/solonAvatarMood.ts`).
The output is deterministic: an unchanged art tree re-renders byte-identical
files.

## What it writes

- `targets/widget/Assets.xcassets/bot_<character>_<mood>.imageset` × 30:
  six characters (solon, african_mum, desi_aunty, posh_banker, gen_z_bestie,
  wise_shifu) × five moods (happy, neutral, concerned, shocked, sleepy).
  Each has `@2x` (320 px) and `@3x` (480 px) transparent PNGs of a 160 pt
  square, and a `Contents.json`. Imagesets named `bot_*` that are no longer
  in the list are deleted.
- `docs/verification/<today>-bot-widget-art.png`: a contact sheet,
  characters across and moods down, built from the PNGs that ship. The top
  row sits on a light strip to show the edges are transparent.
- A size report on stdout.

## How the pictures match the app

`scene.jsx` imports the real art (`art.tsx`, the lighting in `volume.tsx`,
`frame.tsx`, `marks.tsx`, `flow.tsx`) and stacks it the way
`SolonCharacterAvatar` does in its badge presentation with the idle pose:
disc, ground shadow, body with the resting prop, head (back, scarf, skull,
face, beard, crown), then the comic marks.

The component's `still` mode always shows the resting face, so the scene
swaps in the mood faces itself:

| mood | face |
| --- | --- |
| happy, neutral, concerned, shocked | `MOOD_FACE` in `lib/solonAvatarMood.ts`, with that mood's marks (sparkles; "!" and a sweat drop) |
| sleepy | the face Shifu dozes off with (`reactionSpec('quirk', 'wise_shifu')`: closed eyes, sleeping mouth, z's), head drooped like the still offline pose (7°, 4 down), on the character's own disc |

Before writing anything, the script renders the real component
(`<SolonCharacterAvatar still pose="idle" />`) and checks that the neutral
picture matches it pixel for pixel. If someone changes the component's
layering, the script fails and points here instead of quietly drifting.

The scene draws only what the five widget moods need. A mood that needs the
angry flush, tears, steam or orbiting stars (separate animated layers in the
component) throws until the scene draws those too.

## The renderer

Nothing here is a repo dependency. On first run the script installs esbuild,
react, react-dom, @resvg/resvg-js and sharp (exact versions are pinned in
`render.mjs`) into `~/.cache/stash-widget-bot-renderer`. Set
`WIDGET_BOT_RENDERER` to use another folder.

- esbuild bundles `scene.jsx` with the stand-ins in `shims/`:
  react-native-svg components become plain SVG elements, an RN `View`
  becomes an SVG group carrying its transform and opacity, and reanimated
  values sit at their starting values (one server render, no effects).
- react-dom/server prints the SVG; resvg rasterises it; sharp reduces each
  PNG to a 256-colour palette with dithering.
- The sleep z's are SVG text. resvg can't read macOS's variable system font,
  so they render in Helvetica Neue (iOS draws them in SF). The script stops if
  text ever renders empty.

## Size

About 1.5 MB on disk for all 60 PNGs (≈19 KB per @2x, ≈32 KB per @3x).
Memory is what matters to a widget extension: a picture costs its decoded
size, 900 KB at @3x (480×480×4 bytes), whatever the file size. The widget
should show one picture at a time.
