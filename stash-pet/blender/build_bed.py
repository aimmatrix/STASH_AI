# stash-pet/blender/build_bed.py
#
# Builds Stash's bed (stash-pet/bed.glb) in Blender, headless:
#   /Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup \
#       --python stash-pet/blender/build_bed.py -- [--preview out.png]
#
# The bed is modelled in Blender's Z-up world, but every number here is written in the
# scene's own space (three.js, Y up, root space of stash-pet/scene.js) through t3(), so it
# reads against scene.js: mattress top at y = 0.30, head end at z = -1.5.
#
# The duvet is a cloth simulation dropped over Stash lying in bed (stash_lying.json, captured
# from the playground), stored as one mesh with morph targets the scene blends between:
#   base     tucked in over a slim Stash
#   round    tucked in over a round Stash (eating-out habit)
#   turned   kicked back and folded at the foot (getting in and out)
#   flat     spread over an empty bed (the baby sits on top)
# The pillows are inflated with cloth pressure. Colours that the scene paints itself (the
# starry duvet, the striped pillows) come out as named materials: duvet, pillow.

import json
import math
import os
import sys

import bmesh
import bpy
import mathutils as mu

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', 'bed.glb')
args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
PREVIEW = args[args.index('--preview') + 1] if '--preview' in args else None

# three.js (x, y, z), Y up  ->  Blender (x, -z, y), Z up
C3 = mu.Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))
def t3(x, y, z):
    return mu.Vector((x, -z, y))

MATTRESS_TOP = 0.30
HEAD_Z, FOOT_Z = -1.5, 0.86          # mattress ends (scene z)
BED_W = 1.8

scene = bpy.context.scene
for o in list(bpy.data.objects):
    bpy.data.objects.remove(o, do_unlink=True)
scene.render.fps = 24


def material(name, hex_colour, rough=0.6, metal=0.0):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes.get('Principled BSDF')
    c = mu.Color()
    h = hex_colour.lstrip('#')
    srgb = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    lin = [v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in srgb]
    bsdf.inputs['Base Color'].default_value = (*lin, 1)
    bsdf.inputs['Roughness'].default_value = rough
    bsdf.inputs['Metallic'].default_value = metal
    m.diffuse_color = (*lin, 1)
    return m

M = {
    'wood': material('wood', '#9a6a43', 0.5),
    'woodDark': material('woodDark', '#6f4a2f', 0.55),
    'cushion': material('cushion', '#3d4486', 0.85),
    'button': material('button', '#e2e8f0', 0.35),
    'sheet': material('sheet', '#f1f5f9', 0.9),
    'piping': material('piping', '#c7d2fe', 0.8),
    'pillow': material('pillow', '#f8fafc', 0.9),
    'duvet': material('duvet', '#4f62d6', 0.92),
}


def new_obj(name, bm, mat, smooth=True):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    if smooth:
        for p in me.polygons:
            p.use_smooth = True
    o = bpy.data.objects.new(name, me)
    scene.collection.objects.link(o)
    if mat:
        me.materials.append(mat)
    return o


def apply_mods(o):
    dg = bpy.context.evaluated_depsgraph_get()
    ev = o.evaluated_get(dg)
    me = bpy.data.meshes.new_from_object(ev)
    o.modifiers.clear()
    old = o.data
    o.data = me
    bpy.data.meshes.remove(old)


def rounded_box(name, size, centre, radius, mat, segments=4, subdiv=0):
    """size and centre in scene space (x, y, z)."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    sx, sy, sz = size
    bmesh.ops.scale(bm, vec=(sx, sz, sy), verts=bm.verts)
    o = new_obj(name, bm, mat)
    o.location = t3(*centre)
    bev = o.modifiers.new('bevel', 'BEVEL')
    bev.width = radius
    bev.segments = segments
    bev.limit_method = 'NONE'
    if subdiv:
        sub = o.modifiers.new('sub', 'SUBSURF')
        sub.levels = subdiv
        sub.render_levels = subdiv
    apply_mods(o)
    apply_transform(o)
    return o


def arched_panel(name, width, bottom, top, rise, thick, z, mat, bevel=0.025):
    """A flat panel facing the camera with an arched top, in the scene's x/y plane at depth z."""
    bm = bmesh.new()
    pts = [(-width / 2, bottom), (width / 2, bottom)]
    n = 24
    for i in range(n + 1):
        a = i / n
        x = width / 2 - a * width
        y = top - rise + rise * math.sin(math.pi * a) ** 0.6
        pts.append((x, y))
    verts = [bm.verts.new(t3(x, y, z - thick / 2)) for x, y in pts]
    face = bm.faces.new(verts)
    ext = bmesh.ops.extrude_face_region(bm, geom=[face])
    moved = [v for v in ext['geom'] if isinstance(v, bmesh.types.BMVert)]
    bmesh.ops.translate(bm, vec=(0, -thick, 0), verts=moved)  # toward +z in scene space
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    o = new_obj(name, bm, mat)
    bev = o.modifiers.new('bevel', 'BEVEL')
    bev.width = bevel
    bev.segments = 3
    bev.limit_method = 'ANGLE'
    apply_mods(o)
    for p in o.data.polygons:
        p.use_smooth = True
    return o


def join(objs, name):
    for o in bpy.context.selected_objects:
        o.select_set(False)
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    objs[0].name = name
    objs[0].data.name = name
    return objs[0]


def apply_transform(o):
    # matrix_basis follows location/rotation/scale at once (matrix_world waits for a depsgraph update)
    o.data.transform(o.matrix_basis)
    o.matrix_basis = mu.Matrix.Identity(4)


# ── the frame ───────────────────────────────────────────────────────────────
bed_len = FOOT_Z - HEAD_Z
mid_z = (HEAD_Z + FOOT_Z) / 2
base = rounded_box('frame', (BED_W + 0.12, 0.09, bed_len + 0.1), (0, 0.105, mid_z), 0.03, M['wood'], 3)
legs = []
for sx in (-1, 1):
    for z in (HEAD_Z + 0.08, FOOT_Z - 0.06):
        bm = bmesh.new()
        bmesh.ops.create_cone(bm, cap_ends=True, segments=20, radius1=0.045, radius2=0.055, depth=0.07)
        o = new_obj('leg', bm, M['woodDark'])
        o.location = t3(sx * (BED_W / 2 - 0.04), 0.035, z)
        apply_transform(o)
        legs.append(o)
frame = join([base] + legs, 'frame')

# headboard: an arched wooden frame with a tufted, buttoned cushion set into it
head = arched_panel('headboard', BED_W + 0.16, 0.06, 1.42, 0.22, 0.09, HEAD_Z - 0.07, M['wood'])
cush = rounded_box('cushion', (BED_W - 0.18, 0.78, 0.05), (0, 0.86, HEAD_Z - 0.02), 0.025, M['cushion'], 2)
# the front: a light grid that puffs out between the buttons and dimples in at each one
tufts = [(x, y) for y in (0.66, 0.86, 1.06) for x in ([-0.6, -0.2, 0.2, 0.6] if y != 0.86 else [-0.8, -0.4, 0.0, 0.4, 0.8])]
CW, CH, CY, CZ = BED_W - 0.2, 0.76, 0.86, HEAD_Z + 0.005
bm = bmesh.new()
bmesh.ops.create_grid(bm, x_segments=44, y_segments=20, size=0.5)
span = max(abs(v.co.x) for v in bm.verts) * 2
for v in bm.verts:
    x, y = v.co.x / span * CW, v.co.y / span * CH + CY
    edge = max(abs(x) / (CW / 2), abs(y - CY) / (CH / 2))
    dimple = min(1.0, sum(math.exp(-((x - tx) ** 2 + (y - ty) ** 2) / 0.004) for tx, ty in tufts))
    puff = 0.035 * (1 - edge ** 8) * (1 - dimple)
    v.co = t3(x, y, CZ + puff)
for f in bm.faces:
    f.normal_flip()
front = new_obj('cushion_front', bm, M['cushion'])
buttons = []
for x, y in tufts:
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=12, v_segments=8, radius=0.024)
    o = new_obj('button', bm, M['button'])
    o.location = t3(x, y, CZ + 0.006)
    o.scale = (1, 0.55, 1)
    apply_transform(o)
    buttons.append(o)
headboard = join([head, cush, front] + buttons, 'headboard')

# mattress with a soft piped top edge
mattress = rounded_box('mattress', (BED_W, 0.2, bed_len), (0, MATTRESS_TOP - 0.1, mid_z), 0.06, M['sheet'], 4)
pts = []
hw, hl, r = BED_W / 2 - 0.05, bed_len / 2 - 0.05, 0.05
for i in range(64):
    a = i / 64 * 2 * math.pi
    x = hw * math.copysign(abs(math.cos(a)) ** 0.25, math.cos(a))
    z = mid_z + hl * math.copysign(abs(math.sin(a)) ** 0.25, math.sin(a))
    pts.append(t3(x, MATTRESS_TOP - 0.012, z))
curve = bpy.data.curves.new('piping', 'CURVE')
curve.dimensions = '3D'
sp = curve.splines.new('POLY')
sp.points.add(len(pts) - 1)
for p, v in zip(sp.points, pts):
    p.co = (*v, 1)
sp.use_cyclic_u = True
curve.bevel_depth = 0.014
curve.bevel_resolution = 2
pipe_o = bpy.data.objects.new('piping', curve)
scene.collection.objects.link(pipe_o)
dg = bpy.context.evaluated_depsgraph_get()
pipe_me = bpy.data.meshes.new_from_object(pipe_o.evaluated_get(dg))
bpy.data.objects.remove(pipe_o, do_unlink=True)
pipe = bpy.data.objects.new('piping', pipe_me)
scene.collection.objects.link(pipe)
pipe.data.materials.append(M['piping'])
mattress = join([mattress, pipe], 'mattress')

# ── Stash, as collision shapes (slim and round) ─────────────────────────────
pose = json.load(open(os.path.join(HERE, 'stash_lying.json')))['poses']
def stash_proxy(p, tag):
    objs = []
    for part, kind, lo, hi, m in p['parts']:
        size = [hi[i] - lo[i] for i in range(3)]
        bm = bmesh.new()
        if kind == 'B':
            bmesh.ops.create_cube(bm, size=1.0)
            bmesh.ops.scale(bm, vec=size, verts=bm.verts)
        else:
            bmesh.ops.create_uvsphere(bm, u_segments=16, v_segments=10, radius=0.5)
            bmesh.ops.scale(bm, vec=size, verts=bm.verts)
        o = new_obj(f'proxy_{tag}_{part}', bm, None)
        if kind == 'B':
            bev = o.modifiers.new('bevel', 'BEVEL')
            bev.width = 0.4 if part == 'h' else 0.24
            bev.segments = 3
            bev.limit_method = 'NONE'
            apply_mods(o)
        m3 = mu.Matrix([[m[c * 4 + r] for c in range(4)] for r in range(4)])
        o.data.transform(C3 @ m3)
        objs.append(o)
    body = [o for o in objs if o.name.startswith(f'proxy_{tag}_b')]
    chest = bpy.data.meshes.new(f'chest_{tag}')
    bmc = bmesh.new()
    for o in body:
        bmc.from_mesh(o.data)
    bmc.to_mesh(chest)
    bmc.free()
    proxy = join(objs, f'proxy_{tag}')
    proxy['chest'] = chest.name
    proxy.modifiers.new('collision', 'COLLISION')
    proxy.collision.thickness_outer = 0.02
    proxy.collision.cloth_friction = 8
    return proxy

proxies = {'slim': stash_proxy(pose[0], 'slim'), 'round': stash_proxy(pose[1], 'round')}

# ── pillows: a puffy middle, a flat seam all round and pinched corners ─────
def puff(name, w, d, thick, nx=28, ny=16):
    """A pillow lying flat, centred on the origin: two puffed halves meeting at the seam."""
    bm = bmesh.new()
    def h(u, v):  # u, v in -1..1
        return thick / 2 * max(0.0, (1 - abs(u) ** 3.2) * (1 - abs(v) ** 3.2)) ** 0.55
    grid = {}
    for side in (1, -1):
        for j in range(ny + 1):
            for i in range(nx + 1):
                u, v = i / nx * 2 - 1, j / ny * 2 - 1
                border = i in (0, nx) or j in (0, ny)
                if border and side == -1:
                    grid[(side, i, j)] = grid[(1, i, j)]
                    continue
                # the corners pull in a little, like a stuffed pillow's
                pinch = 1 - 0.07 * (abs(u) * abs(v)) ** 2
                grid[(side, i, j)] = bm.verts.new((u * w / 2 * pinch, v * d / 2 * pinch, side * h(u, v)))
    for side in (1, -1):
        for j in range(ny):
            for i in range(nx):
                q = [grid[(side, i, j)], grid[(side, i + 1, j)], grid[(side, i + 1, j + 1)], grid[(side, i, j + 1)]]
                bm.faces.new(q if side == 1 else q[::-1])
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    uv = bm.loops.layers.uv.new('UVMap')  # flat across the top, so the stripes run along the pillow
    for f in bm.faces:
        for lp in f.loops:
            lp[uv].uv = (lp.vert.co.x / w + 0.5, lp.vert.co.y / d + 0.5)
    return new_obj(name, bm, M['pillow'])

def place(o, rot_x_deg, centre3):
    o.rotation_euler = (math.radians(rot_x_deg), 0, 0)
    o.location = t3(*centre3)
    apply_transform(o)

# One flat on the mattress; one propped up on it against the headboard, so the reclined
# head (its back is ~0.74 above the mattress) rests on it.
pillow_low = puff('pillow_low', 1.42, 0.62, 0.26)
place(pillow_low, 0, (0, MATTRESS_TOP + 0.11, HEAD_Z + 0.38))
pillow_up = puff('pillow_up', 1.38, 0.86, 0.26)
place(pillow_up, 62.5, (0, 0.93, -1.17))
pillows = join([pillow_low, pillow_up], 'pillows')

# collision for the cloth: the mattress, frame boards and pillows
for o in (mattress, frame, headboard, pillows):
    o.modifiers.new('collision', 'COLLISION')
    o.collision.thickness_outer = 0.012
    o.collision.cloth_friction = 6

# ── the duvet ───────────────────────────────────────────────────────────────
DUVET_W, DUVET_TOP, DUVET_FOOT = 2.5, -0.24, FOOT_Z + 0.34  # hangs over the sides and the foot
bm = bmesh.new()
bm.loops.layers.uv.new('UVMap')  # create_grid only fills UVs into a layer that exists
bmesh.ops.create_grid(bm, x_segments=44, y_segments=34, size=0.5, calc_uvs=True)
duvet = new_obj('duvet', bm, M['duvet'])
dl = DUVET_FOOT - DUVET_TOP
span = max(abs(v.co.x) for v in duvet.data.vertices) * 2  # normalise the grid to -0.5..0.5
for v in duvet.data.vertices:
    v.co.x /= span
    v.co.y /= span
for v in duvet.data.vertices:  # grid is -0.5..0.5: x across, y along the bed (y = +0.5 at the head end)
    v.co.x *= DUVET_W
    v.co.y = -(DUVET_TOP + (0.5 - v.co.y) * dl)
rest = [v.co.copy() for v in duvet.data.vertices]


def tuck_line(proxy):
    """Where the duvet's top edge lies across Stash's chest: straight down onto the body, a little proud."""
    chest = bpy.data.meshes[proxy['chest']]
    tmp = bpy.data.objects.new('chest_tmp', chest)
    scene.collection.objects.link(tmp)
    bpy.context.view_layer.update()
    pins = {}
    for i, v in enumerate(duvet.data.vertices):
        if abs(-v.co.y - DUVET_TOP) > 1e-4:
            continue
        hit, loc, nrm, _ = tmp.ray_cast(mu.Vector((v.co.x, v.co.y, 4)), mu.Vector((0, 0, -1)))
        if hit:
            pins[i] = loc + nrm * 0.035
    bpy.data.objects.remove(tmp, do_unlink=True)
    return pins


def simulate(start, height, proxy, self_collide, frames=56, fold_at=None, band=(0.0, 0.0)):
    me = duvet.data.copy()
    o = bpy.data.objects.new('duvet_sim', me)
    scene.collection.objects.link(o)
    pins = tuck_line(proxy) if proxy else {}
    if not proxy:  # on an empty bed, hold a band of it flat on the mattress so nothing slides off the end
        for i, v in enumerate(duvet.data.vertices):
            z = -start[i].y
            if band[0] <= z <= band[1] and abs(v.co.x) < BED_W / 2 - 0.1:
                pins[i] = mu.Vector((start[i].x, start[i].y, MATTRESS_TOP + 0.02))
    vg = o.vertex_groups.new(name='pin')
    if pins:
        vg.add(list(pins), 1.0, 'REPLACE')
    for i, (v, c) in enumerate(zip(me.vertices, start)):
        v.co = c.copy()
        v.co.z = height
        if i in pins:
            v.co = pins[i]
        if fold_at is not None and -v.co.y < fold_at:  # turned back: the head end folded over toward the foot
            depth = fold_at - (-v.co.y)
            v.co.y = -(fold_at + depth)
            v.co.z = height + 0.07
    for name, p in proxies.items():
        p.collision.use = p is proxy
    cl = o.modifiers.new('cloth', 'CLOTH')
    s = cl.settings
    s.quality = 8
    s.mass = 0.35
    s.air_damping = 1.5
    s.tension_stiffness = 18
    s.compression_stiffness = 18
    s.shear_stiffness = 8
    s.bending_stiffness = 0.9
    cs = cl.collision_settings
    cs.collision_quality = 4
    cs.distance_min = 0.012
    cs.use_self_collision = self_collide
    cs.self_distance_min = 0.01
    if pins:
        s.vertex_group_mass = 'pin'
        s.pin_stiffness = 1.0
    cl.point_cache.frame_end = frames
    for f in range(1, frames + 1):
        scene.frame_set(f)
    ev = o.evaluated_get(bpy.context.evaluated_depsgraph_get())
    out = [v.co.copy() for v in ev.data.vertices]
    # a light smoothing pass takes out collision jitter (pinned verts stay put)
    nbr = [[] for _ in out]
    for e in me.edges:
        a, b = e.vertices
        nbr[a].append(b)
        nbr[b].append(a)
    for _ in range(3):
        out = [c if i in pins or not nbr[i] else c.lerp(sum((out[j] for j in nbr[i]), mu.Vector()) / len(nbr[i]), 0.45) for i, c in enumerate(out)]
    scene.frame_set(1)
    bpy.data.objects.remove(o, do_unlink=True)
    bpy.data.meshes.remove(me)
    return out

tucked = simulate(rest, 1.3, proxies['slim'], False, 50)
tucked_round = simulate(rest, 1.5, proxies['round'], False, 50)
turned = simulate(rest, MATTRESS_TOP + 0.22, None, True, 60, fold_at=0.32, band=(0.42, 0.62))
flat = simulate(rest, MATTRESS_TOP + 0.18, None, False, 40, band=(0.1, 0.3))

for v, c in zip(duvet.data.vertices, tucked):
    v.co = c
duvet.shape_key_add(name='Basis', from_mix=False)
for name, cos in (('round', tucked_round), ('turned', turned), ('flat', flat)):
    k = duvet.shape_key_add(name=name, from_mix=False)
    for d, c in zip(k.data, cos):
        d.co = c
for p in duvet.data.polygons:
    p.use_smooth = True
# a little thickness reads as a padded duvet, not a sheet of paper (the scene draws both sides)

for p in proxies.values():
    p.hide_render = True
    p.hide_viewport = True

# ── export ──────────────────────────────────────────────────────────────────
for o in bpy.context.selected_objects:
    o.select_set(False)
export = [frame, headboard, mattress, pillows, duvet]
for o in export:
    o.modifiers.clear() if o is not duvet else None
    o.select_set(True)
bpy.context.view_layer.objects.active = duvet
bpy.ops.export_scene.gltf(
    filepath=OUT, export_format='GLB', use_selection=True, export_yup=True,
    export_apply=False, export_morph=True, export_morph_normal=True,
    export_texcoords=True, export_normals=True, export_animations=False,
    export_materials='EXPORT', export_extras=False, export_cameras=False, export_lights=False,
    export_meshopt_compression_enable=True,
)
print('exported', OUT, os.path.getsize(OUT))

if PREVIEW:
    for p in proxies.values():
        p.hide_render = False
        p.hide_viewport = False
    proxies['round'].hide_render = True
    cam_d = bpy.data.cameras.new('cam')
    cam = bpy.data.objects.new('cam', cam_d)
    scene.collection.objects.link(cam)
    cam.location = t3(2.6, 2.6, 3.4)
    look = t3(0, 0.55, -0.4) - cam.location
    cam.rotation_euler = look.to_track_quat('-Z', 'Y').to_euler()
    scene.camera = cam
    scene.render.engine = 'BLENDER_WORKBENCH'
    scene.display.shading.light = 'STUDIO'
    scene.display.shading.color_type = 'MATERIAL'
    scene.render.resolution_x, scene.render.resolution_y = 900, 700
    scene.render.filepath = PREVIEW
    for i, key in enumerate(['', 'round', 'turned', 'flat']):
        for k in duvet.data.shape_keys.key_blocks[1:]:
            k.value = 1.0 if k.name == key else 0.0
        proxies['slim'].hide_render = key not in ('',)
        proxies['round'].hide_render = key != 'round'
        scene.render.filepath = PREVIEW.replace('.png', f'_{key or "tucked"}.png')
        bpy.ops.render.render(write_still=True)
