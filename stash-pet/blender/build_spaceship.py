# stash-pet/blender/build_spaceship.py
#
# Builds the cardboard spaceship (stash-pet/models/spaceship.glb) in Blender, headless:
#   /Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup \
#       --python stash-pet/blender/build_spaceship.py -- [--preview out.png]
#
# A floor prop, origin at the middle of its base, that the bot builds over four days:
#   stage 0  box       a taped cardboard box, flaps up                       node: box
#   stage 1  panels    the rocket cut from cardboard, taped at the seams     node: rocket (+ tape)
#   stage 2  painted   the same rocket painted (the scene sets the colour)   node: rocket
#   stage 3  finished  trimmed, with a nozzle and nose tip, on its stand     node: rocket (+ trimmed), stand
# The scene shows and hides the nodes and paints by material name:
#   hull (body and nose: cardboard at stage 1, the user's colour from stage 2)
#   fins (cardboard, then a lighter tint of the colour), window (a hole, then glass),
#   card / cardDark / tape (the box and the raw seams), trim, metal, pad.
# The rocket is built standing on its fins at y = 0; at stage 3 the scene lifts it by
# STAND_H onto the pad (kept in step with stash-pet/models/glb.js).

import math
import os
import sys

import bpy

sys.dont_write_bytecode = True  # no __pycache__ next to the scripts
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from stash_models_common import (  # noqa: E402
    cylinder, disc_z, empty, export, join, material, preview, prism, reset_scene,
    rounded_box, sharp_by_angle, slab, torus_z,
)

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', 'models', 'spaceship.glb')
args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
PREVIEW = args[args.index('--preview') + 1] if '--preview' in args else None

STAND_H = 0.05
BODY_R = 0.13        # across the flats of the eight panels, roughly
BODY_Y0, BODY_Y1 = 0.1, 0.46
NOSE_Y1 = 0.68
PORT_Y = 0.34

reset_scene()
M = {
    'card': material('card', '#c9955c', 0.85),
    'cardDark': material('cardDark', '#a8763f', 0.9),
    'tape': material('tape', '#e7d3a8', 0.5),
    'hull': material('hull', '#c9955c', 0.85),
    'fins': material('fins', '#c9955c', 0.85),
    'window': material('window', '#0b1220', 0.3),
    'trim': material('trim', '#f8fafc', 0.4),
    'metal': material('metal', '#94a3b8', 0.35, 0.6),
    'pad': material('pad', '#475a7a', 0.5),
}

# ── stage 0: the box ─────────────────────────────────────────────────────────
BW, BH, BD = 0.42, 0.3, 0.34
walls = rounded_box('box_body', (BW, BH, BD), (0, BH / 2, 0), 0.01, M['card'], 2)
inner = rounded_box('box_inner', (BW - 0.03, 0.01, BD - 0.03), (0, BH - 0.006, 0), 0.004, M['cardDark'], 1)
flaps = []
for side, (w, d) in (('front', (BW, BD / 2)), ('back', (BW, BD / 2)), ('left', (BD, BW / 2)), ('right', (BD, BW / 2))):
    lean = math.radians(28 if side in ('front', 'back') else 38)
    def place(u, v, wd, side=side, lean=lean):
        # u across the flap, v from its hinge outward, wd through the card
        r = v * math.cos(lean)        # how far out it leans past the box edge
        up = v * math.sin(lean)
        if side == 'front':
            return (u, BH + up + wd * 0.0, BD / 2 + r * 0.6 + wd)
        if side == 'back':
            return (u, BH + up, -BD / 2 - r * 0.6 + wd)
        if side == 'left':
            return (-BW / 2 - r * 0.6 + wd, BH + up, u)
        return (BW / 2 + r * 0.6 + wd, BH + up, u)
    pts = [(-w / 2 + 0.006, 0.0), (w / 2 - 0.006, 0.0), (w / 2 - 0.012, d * 0.9), (-w / 2 + 0.012, d * 0.9)]
    flaps.append(slab('flap', pts, 0.008, M['card'], place, bev=0.002))
tape_front = rounded_box('box_tape', (0.08, BH * 0.55, 0.006), (0, BH * 0.72, BD / 2 + 0.002), 0.002, M['tape'], 1)
tape_side = rounded_box('box_tape2', (0.006, 0.07, BD * 0.5), (BW / 2 + 0.002, BH * 0.5, 0), 0.002, M['tape'], 1)
box = join([walls, inner, tape_front, tape_side] + flaps, 'box')

# ── stages 1-3: the rocket ──────────────────────────────────────────────────
rocket = empty('rocket', (0, 0, 0))
turn = math.pi / 8   # a flat panel faces the camera
body = prism('hull_body', 8, BODY_R, BODY_R, BODY_Y0, BODY_Y1, M['hull'], turn=turn)
nose = prism('hull_nose', 8, BODY_R, 0.012, BODY_Y1, NOSE_Y1, M['hull'], turn=turn)
skirt = prism('hull_skirt', 8, BODY_R * 0.86, BODY_R, BODY_Y0 - 0.04, BODY_Y0, M['hull'], turn=turn)
hull = join([body, nose, skirt], 'hull')
sharp_by_angle(hull, 20)
hull.parent = rocket

fins = []
for i in range(4):
    a = math.pi / 4 + i * math.pi / 2    # two fins to the sides of the camera, two behind
    ca, sa = math.cos(a), math.sin(a)
    pts = [(0.0, 0.3), (0.0, 0.08), (0.12, 0.0), (0.15, 0.0), (0.13, 0.08)]
    def place(u, v, w, ca=ca, sa=sa):
        r = BODY_R * 0.82 + u
        return (ca * r - sa * w, v, sa * r + ca * w)
    fins.append(slab('fin', pts, 0.014, M['fins'], place, bev=0.004))
fin = join(fins, 'fins')
fin.parent = rocket

window = disc_z('window', 0.048, (0, PORT_Y, BODY_R * 0.93 + 0.004), 0.008, M['window'], 28)
window.parent = rocket

# the raw seams (stage 1 only): strips of tape down three panel joins and round the nose
tapes = []
for k in (-1, 0, 1):
    a = math.pi / 2 + k * math.pi / 4 + math.pi / 8   # panel corners round the front
    x, z = math.cos(a) * BODY_R * 1.0, math.sin(a) * BODY_R * 1.0
    tapes.append(rounded_box('tape', (0.026, 0.3, 0.006), (x, (BODY_Y0 + BODY_Y1) / 2, z), 0.002, M['tape'], 1, rot_y=a - math.pi / 2))
tapes.append(cylinder('tape_ring', BODY_R * 1.02, BODY_Y1 - 0.012, BODY_Y1 + 0.012, M['tape'], segs=16))
tape = join(tapes, 'tape')
tape.parent = rocket

# finishing touches (stage 3)
rim = torus_z('rim', 0.052, 0.009, (0, PORT_Y, BODY_R * 0.93 + 0.008), M['trim'], 32, 8)
stripe = prism('stripe', 8, BODY_R * 1.012, BODY_R * 1.012, 0.2, 0.235, M['trim'], turn=turn)
tip = cylinder('tip', 0.024, NOSE_Y1 - 0.03, NOSE_Y1 + 0.02, M['trim'], segs=16, r_top=0.004)
nozzle = cylinder('nozzle', 0.06, BODY_Y0 - 0.1, BODY_Y0 - 0.04, M['metal'], segs=20, r_top=0.085)
trimmed = join([rim, stripe, tip, nozzle], 'trimmed')
trimmed.parent = rocket

# ── stage 3: the stand ──────────────────────────────────────────────────────
pad = cylinder('pad', 0.26, 0.0, STAND_H, M['pad'], segs=32)
pad_rim = cylinder('pad_rim', 0.265, STAND_H - 0.012, STAND_H, M['trim'], segs=32)
tower_parts = []
TX = -0.3
for dx in (-0.025, 0.025):
    for dz in (-0.025, 0.025):
        tower_parts.append(cylinder('leg', 0.008, 0.0, 0.62, M['metal'], segs=8, centre=(TX + dx, dz)))
for k in range(5):
    y = 0.08 + k * 0.12
    tower_parts.append(rounded_box('rung', (0.07, 0.012, 0.07), (TX, y, 0), 0.004, M['metal'], 1))
tower_parts.append(rounded_box('arm', (0.17, 0.02, 0.03), (TX + 0.1, 0.5, 0), 0.008, M['metal'], 2))
tower_parts.append(rounded_box('base', (0.12, 0.03, 0.12), (TX, 0.015, 0), 0.01, M['pad'], 2))
lamp = cylinder('lamp', 0.02, 0.62, 0.66, M['trim'], segs=12, centre=(TX, 0.0))
stand = join([pad, pad_rim, lamp] + tower_parts, 'stand')

export([box, rocket, hull, fin, window, tape, trimmed, stand], OUT)

if PREVIEW:
    preview(PREVIEW, (1.2, 1.0, 2.0), (0, 0.3, 0))
