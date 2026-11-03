# stash-pet/blender/build_shelf.py
#
# Builds the memory shelf (stash-pet/models/shelf.glb) in Blender, headless:
#   /Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup \
#       --python stash-pet/blender/build_shelf.py -- [--preview out.png]
#
# A low wooden shelf that stands behind the bot (stash-pet/models/glb.js places it at
# SHELF_AT, z = -1.8, behind where the bed's headboard goes). Origin at the middle of its
# base. Things sit on its top board at four named empties, spot0..spot3 (left to right),
# kept clear of where the bot's head hides the middle of the shelf from the camera.
# Materials come out named (wood, woodDark, trim) and the scene repaints them in its satin.

import os
import sys

import bpy

sys.dont_write_bytecode = True  # no __pycache__ next to the scripts
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from stash_models_common import (  # noqa: E402
    empty, export, join, material, preview, reset_scene, rounded_box,
)

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', 'models', 'shelf.glb')
args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
PREVIEW = args[args.index('--preview') + 1] if '--preview' in args else None

# Keep in step with SHELF in stash-pet/models/glb.js (checked by stash-pet/models/verify-glb.mjs).
WIDTH = 2.7
DEPTH = 0.3
TOP = 0.56            # top of the top board: things stand here
BOARD = 0.06          # board thickness
LOW = 0.2             # top of the low board
SPOTS = (-1.2, -0.95, 0.95, 1.2)

reset_scene()
M = {
    'wood': material('wood', '#9a6a43', 0.5),
    'woodDark': material('woodDark', '#6f4a2f', 0.55),
    'trim': material('trim', '#34d399', 0.4),
}

top = rounded_box('top', (WIDTH, BOARD, DEPTH), (0, TOP - BOARD / 2, 0), 0.022, M['wood'], 3)
low = rounded_box('low', (WIDTH - 0.14, BOARD * 0.8, DEPTH - 0.04), (0, LOW - BOARD * 0.4, -0.01), 0.018, M['wood'], 3)
back = rounded_box('back', (WIDTH - 0.06, 0.07, 0.03), (0, TOP + 0.035, -DEPTH / 2 + 0.02), 0.012, M['wood'], 2)
lip = rounded_box('lip', (WIDTH - 0.1, 0.014, 0.014), (0, TOP - BOARD * 0.55, DEPTH / 2 + 0.002), 0.006, M['trim'], 2)
sides = []
for x in (-WIDTH / 2 + 0.07, 0.0, WIDTH / 2 - 0.07):
    sides.append(rounded_box('side', (0.07, TOP - BOARD - 0.03, DEPTH - 0.03), (x, 0.03 + (TOP - BOARD - 0.03) / 2, -0.005), 0.024, M['woodDark'], 3))
feet = []
for x in (-WIDTH / 2 + 0.07, WIDTH / 2 - 0.07):
    for z in (-DEPTH / 2 + 0.06, DEPTH / 2 - 0.06):
        feet.append(rounded_box('foot', (0.08, 0.04, 0.08), (x, 0.02, z), 0.018, M['woodDark'], 2))

shelf = join([top, low, back, lip] + sides + feet, 'shelf')

spots = [empty('spot%d' % i, (x, TOP, 0.0)) for i, x in enumerate(SPOTS)]

export([shelf] + spots, OUT)

if PREVIEW:
    preview(PREVIEW, (1.4, 1.4, 3.2), (0, 0.35, 0))
