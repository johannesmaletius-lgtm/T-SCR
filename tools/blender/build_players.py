"""Builds skater.glb and goalie.glb: cleaned mesh, skeleton, weights and all clips.

    python tools/blender/build_players.py [--only skater|goalie] [--clips idle,push] [--out DIR]

Needs `pip install bpy` (Blender as a module) or run it with blender --background --python.
"""
import argparse
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import bpy  # noqa: E402  (makes bmesh and mathutils importable)
import bmesh  # noqa: E402
from mathutils import Vector  # noqa: E402
import body  # noqa: E402
import rig  # noqa: E402
import clips  # noqa: E402

SOURCE = os.path.join(HERE, '../../design/models/skater-cc0-v2/scr-skater-cc0-v2.glb')


def to_object(bm, name, mats):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    if me.validate():
        print(f'  {name}: repaired mesh')
    ob = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(ob)
    for m in mats:
        me.materials.append(m)
    return ob


def classify(bm):
    """Which weight rule each vertex of the body follows."""
    mark = bm.faces.layers.int['arm']
    flags = []
    for v in bm.verts:
        slots = {f.material_index for f in v.link_faces}
        if any(f[mark] for f in v.link_faces) and v.co.z < body.ARMPIT - 0.01:
            flags.append('arm')
        elif v.co.z < 0.177:
            flags.append('boot')
        elif v.co.z < 0.892:
            # Shorts are a stiff shell around the thigh, the knee below them bends.
            flags.append('shorts' if v.co.z > 0.53 and body.SLOT['pants'] in slots and shorts_shell(v) else 'leg')
        else:
            flags.append('torso')
    return flags


def shorts_shell(v):
    return v.co.z > 0.545


def build(kind, args):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    goalie = kind == 'goalie'
    mats = body.materials()
    base, shield = body.load_source(SOURCE)
    body.clean_half(base)
    base = thin_out(base, 0.52 if goalie else 0.66)  # before the stripes are cut, so their edges stay straight
    body.split_arm(base)
    body.paint(base)
    helmet = body.take_helmet(base)
    body.drop_small(base, 200)
    body.mirror(base)
    body.mirror(helmet)
    for bm in (base, helmet, shield):
        for f in bm.faces:
            f.smooth = True
    for f in shield.faces:
        f.material_index = body.SLOT['cage']
    body.add_ellipsoid(helmet, (0, 0.012, 1.68), (0.094, 0.118, 0.135), 'cage')
    neck = [[(math.cos(a) * r, 0.035 + math.sin(a) * r, z) for a in (i * math.tau / 14 for i in range(14))] for r, z in ((0.075, 1.5), (0.07, 1.55), (0.066, 1.63))]
    if goalie:
        import goalie_gear
        goalie_gear.bulk(base)
    body.add_number(base)
    flags = classify(base)

    arm_ob = rig.build_armature(kind)
    rig.read_rest(arm_ob)
    parts = []
    body.bake_occlusion(base)
    ob = to_object(base, 'body', mats)
    rig.skin(ob, arm_ob, flags)
    parts.append(ob)

    head = bmesh.new()
    for bm in (helmet, shield):
        me = bpy.data.meshes.new('tmp')
        bm.to_mesh(me)
        head.from_mesh(me)
    body.bake_occlusion(head, floor=0.5)
    ob = to_object(head, 'head', mats)
    decimate(ob, 0.6)
    rig.skin(ob, arm_ob, None, rigid='head')
    parts.append(ob)

    bm = bmesh.new()
    body.loft(bm, neck, 'pants')
    ob = to_object(bm, 'collar', mats)
    rig.skin(ob, arm_ob, None, rigid='neck')
    parts.append(ob)

    bm = bmesh.new()
    body.add_runners(bm)
    ob = to_object(bm, 'runners', mats)
    rig.skin(ob, arm_ob, None, rigid=lambda c: 'footL' if c.x > 0 else 'footR')
    parts.append(ob)

    stick = body.build_stick(goalie)
    bmesh.ops.translate(stick, verts=stick.verts, vec=rig.REST['stick'][0])
    ob = to_object(stick, 'stick', mats)
    rig.skin(ob, arm_ob, None, rigid='stick')
    parts.append(ob)
    if goalie:
        parts += goalie_gear.build(arm_ob, mats, to_object)

    for ob in parts:
        if 'Color' not in ob.data.color_attributes:
            layer = ob.data.color_attributes.new('Color', 'FLOAT_COLOR', 'CORNER')
            layer.data.foreach_set('color', [1.0] * (4 * len(layer.data)))
        if not ob.data.uv_layers:
            ob.data.uv_layers.new(name='UVMap')
    bpy.ops.object.select_all(action='DESELECT')
    for ob in parts:
        ob.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.join()
    mesh = parts[0]
    mesh.name = mesh.data.name = kind
    print(f'{kind}: {len(mesh.data.vertices)} verts, {sum(len(p.vertices) - 2 for p in mesh.data.polygons)} triangles')

    wanted = args.clips.split(',') if args.clips else None
    clips.write_all(kind, arm_ob, wanted)
    os.makedirs(args.out, exist_ok=True)
    path = os.path.join(args.out, f'{kind}.raw.glb')
    bpy.ops.export_scene.gltf(
        filepath=path, export_format='GLB', export_yup=True, export_apply=False,
        export_animations=True, export_animation_mode='ACTIONS', export_force_sampling=True, export_frame_step=1,
        export_optimize_animation_size=True, export_def_bones=False, export_influence_nb=4,
        export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_tangents=False, export_image_format='NONE')
    return path


def thin_out(bm, ratio):
    me = bpy.data.meshes.new('thin')
    bm.to_mesh(me)
    ob = bpy.data.objects.new('thin', me)
    bpy.context.collection.objects.link(ob)
    decimate(ob, ratio)
    out = bmesh.new()
    out.from_mesh(ob.data)
    bpy.data.objects.remove(ob)
    for v in out.verts:
        if v.is_boundary and abs(v.co.x) < 0.004:
            v.co.x = 0
    return out


def decimate(ob, ratio):
    if ratio >= 1:
        return
    m = ob.modifiers.new('Decimate', 'DECIMATE')
    m.ratio = ratio
    m.delimit = {'MATERIAL'}
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
    ob.modifiers.clear()
    ob.data = me


if __name__ == '__main__':
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
    ap = argparse.ArgumentParser()
    ap.add_argument('--only')
    ap.add_argument('--clips')
    ap.add_argument('--out', default=os.path.join(HERE, 'build'))
    a = ap.parse_args(argv)
    for k in ('skater', 'goalie'):
        if not a.only or a.only == k:
            print(build(k, a))
