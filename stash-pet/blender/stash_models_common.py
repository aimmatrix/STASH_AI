# stash-pet/blender/stash_models_common.py
#
# Helpers shared by the Stash Bot model scripts (build_shelf.py, build_spaceship.py).
# Every size and position is written in the scene's own space (three.js, Y up, floor at
# y = 0, the bot at the origin facing +z) and converted to Blender's Z-up world by t3().
# The export uses Blender's glTF exporter with meshopt compression, the same route as
# stash-pet/bed.glb (build_bed.py); no external tool is needed.

import math
import os

import bmesh
import bpy
import mathutils as mu


def t3(x, y, z):
    """three.js (x, y, z), Y up  ->  Blender (x, -z, y), Z up."""
    return mu.Vector((x, -z, y))


def reset_scene():
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o, do_unlink=True)
    for m in list(bpy.data.meshes):
        bpy.data.meshes.remove(m)
    for m in list(bpy.data.materials):
        bpy.data.materials.remove(m)


def material(name, hex_colour, rough=0.6, metal=0.0):
    """A named material. The scene swaps most of these for its own satin materials by name."""
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes.get('Principled BSDF')
    h = hex_colour.lstrip('#')
    srgb = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    lin = [v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in srgb]
    bsdf.inputs['Base Color'].default_value = (*lin, 1)
    bsdf.inputs['Roughness'].default_value = rough
    bsdf.inputs['Metallic'].default_value = metal
    m.diffuse_color = (*lin, 1)
    return m


def link(o):
    bpy.context.scene.collection.objects.link(o)
    return o


def new_obj(name, bm, mat, smooth=True):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    for p in me.polygons:
        p.use_smooth = smooth
    o = link(bpy.data.objects.new(name, me))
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


def apply_transform(o):
    o.data.transform(o.matrix_basis)
    o.matrix_basis = mu.Matrix.Identity(4)


def sharp_by_angle(o, degrees=40):
    """Smooth shading, with edges sharper than `degrees` kept crisp (the glTF exporter splits them)."""
    bm = bmesh.new()
    bm.from_mesh(o.data)
    lim = math.radians(degrees)
    for e in bm.edges:
        if len(e.link_faces) == 2:
            e.smooth = e.calc_face_angle(0) < lim
        else:
            e.smooth = True
    for f in bm.faces:
        f.smooth = True
    bm.to_mesh(o.data)
    bm.free()


def bevel(o, width, segments=2, angle=None):
    b = o.modifiers.new('bevel', 'BEVEL')
    b.width = width
    b.segments = segments
    if angle is None:
        b.limit_method = 'NONE'
    else:
        b.limit_method = 'ANGLE'
        b.angle_limit = math.radians(angle)
    b.harden_normals = False
    apply_mods(o)


def rounded_box(name, size, centre, radius, mat, segments=3, rot_y=0.0):
    """A box with rounded edges. size and centre in scene space; rot_y turns it round scene y."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    sx, sy, sz = size
    bmesh.ops.scale(bm, vec=(sx, sz, sy), verts=bm.verts)
    o = new_obj(name, bm, mat)
    o.rotation_euler = (0, 0, rot_y)
    o.location = t3(*centre)
    bevel(o, radius, segments)
    apply_transform(o)
    sharp_by_angle(o, 50)
    return o


def prism(name, sides, r0, r1, y0, y1, mat, centre=(0.0, 0.0), turn=0.0, caps=True):
    """A vertical n-sided prism or frustum (r0 at y0, r1 at y1), flat panels, round scene y."""
    bm = bmesh.new()
    h = y1 - y0
    bmesh.ops.create_cone(bm, cap_ends=caps, cap_tris=False, segments=sides, radius1=r0, radius2=r1, depth=h)
    bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=mu.Matrix.Rotation(turn, 3, 'Z'))
    bmesh.ops.translate(bm, vec=t3(centre[0], y0 + h / 2, centre[1]), verts=bm.verts)
    return new_obj(name, bm, mat, smooth=False)


def cylinder(name, r, y0, y1, mat, segs=24, centre=(0.0, 0.0), r_top=None):
    o = prism(name, segs, r, r if r_top is None else r_top, y0, y1, mat, centre)
    sharp_by_angle(o, 50)
    return o


def disc_z(name, r, centre, depth, mat, segs=24):
    """A short cylinder facing the camera (+z): a porthole, a badge."""
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=segs, radius1=r, radius2=r, depth=depth)
    # Blender Z (scene y) -> Blender -Y (scene +z)
    bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=mu.Matrix.Rotation(math.radians(90), 3, 'X'))
    bmesh.ops.translate(bm, vec=t3(*centre), verts=bm.verts)
    o = new_obj(name, bm, mat)
    sharp_by_angle(o, 50)
    return o


def torus_z(name, R, r, centre, mat, segs=32, rsegs=8):
    """A ring facing the camera (+z)."""
    bm = bmesh.new()
    verts = []
    for i in range(segs):
        a = i / segs * math.pi * 2
        ring = []
        for j in range(rsegs):
            b = j / rsegs * math.pi * 2
            x = (R + r * math.cos(b)) * math.cos(a)
            y = (R + r * math.cos(b)) * math.sin(a)
            z = r * math.sin(b)
            ring.append(bm.verts.new(t3(centre[0] + x, centre[1] + y, centre[2] + z)))
        verts.append(ring)
    for i in range(segs):
        for j in range(rsegs):
            a, b = verts[i][j], verts[(i + 1) % segs][j]
            c, d = verts[(i + 1) % segs][(j + 1) % rsegs], verts[i][(j + 1) % rsegs]
            bm.faces.new((a, b, c, d))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return new_obj(name, bm, mat)


def slab(name, pts, thick, mat, place, bev=0.004):
    """A flat piece cut from a 2D outline (u across, v up), `thick` deep.
    place(u, v, w) -> scene (x, y, z) maps the outline into the scene (w runs through the thickness)."""
    bm = bmesh.new()
    front = [bm.verts.new(t3(*place(u, v, thick / 2))) for u, v in pts]
    back = [bm.verts.new(t3(*place(u, v, -thick / 2))) for u, v in pts]
    bm.faces.new(front)
    bm.faces.new(list(reversed(back)))
    n = len(pts)
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((front[i], back[i], back[j], front[j]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    o = new_obj(name, bm, mat, smooth=False)
    if bev:
        bevel(o, bev, 2, angle=30)
    sharp_by_angle(o, 40)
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


def empty(name, at, parent=None):
    o = link(bpy.data.objects.new(name, None))
    o.empty_display_type = 'PLAIN_AXES'
    o.empty_display_size = 0.05
    o.location = t3(*at)
    if parent is not None:
        o.parent = parent
    return o


def export(objs, path):
    for o in bpy.context.selected_objects:
        o.select_set(False)
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.export_scene.gltf(
        filepath=path, export_format='GLB', use_selection=True, export_yup=True,
        export_apply=True, export_texcoords=False, export_normals=True, export_animations=False,
        export_materials='EXPORT', export_extras=False, export_cameras=False, export_lights=False,
        export_meshopt_compression_enable=True,
    )
    print('exported', path, os.path.getsize(path))


def preview(path, look_from, look_at, objs_hidden=()):
    scene = bpy.context.scene
    cam_d = bpy.data.cameras.new('cam')
    cam = link(bpy.data.objects.new('cam', cam_d))
    cam.location = t3(*look_from)
    look = t3(*look_at) - cam.location
    cam.rotation_euler = look.to_track_quat('-Z', 'Y').to_euler()
    scene.camera = cam
    scene.render.engine = 'BLENDER_WORKBENCH'
    scene.display.shading.light = 'STUDIO'
    scene.display.shading.color_type = 'MATERIAL'
    scene.render.resolution_x, scene.render.resolution_y = 800, 640
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
