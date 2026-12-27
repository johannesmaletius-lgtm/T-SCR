"""Render actual game GLB wearing the same texture projections and colors used at runtime."""
import bpy, math, json, os
from pathlib import Path
from mathutils import Vector

ROOT=Path(__file__).resolve().parents[2]
DIR=ROOT/'design/assets/skins'
DATA=json.loads((ROOT/'src/cosmetics/catalog.json').read_text())
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(ROOT/'design/assets/models/skater.glb'))
arm=bpy.data.objects['skater']
arm.animation_data.action=bpy.data.actions.get('idle_skater')
# The exact original helmet/cage stays intact.
sc=bpy.context.scene
sc.frame_set(9)
mesh=bpy.data.objects['skater.001']
# Apply per-material planar UV using each primitive's mesh-local bounds; glTF Y-up = Blender Z-up.
uv=mesh.data.uv_layers.new(name='SCR_skin_projection')
for material in ['jersey','helmet']:
    ps=[p for p in mesh.data.polygons if mesh.data.materials[p.material_index].name==material]
    vs=[mesh.data.vertices[i].co for p in ps for i in p.vertices]
    lo=[min(v[x] for v in vs) for x in (0,2)]; hi=[max(v[x] for v in vs) for x in (0,2)]
    for p in ps:
        for i in p.loop_indices:
            v=mesh.data.vertices[mesh.data.loops[i].vertex_index].co
            uv.data[i].uv=((v.x-lo[0])/max(1e-8,hi[0]-lo[0]),(v.z-lo[1])/max(1e-8,hi[1]-lo[1]))
for o in bpy.data.objects:
    if o.type=='MESH' and o!=mesh: o.hide_render=True
sc.render.engine='CYCLES';sc.cycles.samples=24;sc.cycles.use_denoising=False
sc.render.resolution_x=420;sc.render.resolution_y=550;sc.render.resolution_percentage=100
sc.world=bpy.data.worlds.new('Studio');sc.world.color=(.20,.20,.20)
sc.view_settings.view_transform='AgX'
def lin(x):return x/12.92 if x<.04045 else ((x+.055)/1.055)**2.4
def color(h):return (*[lin(int(h[i:i+2],16)/255) for i in (1,3,5)],1)
floor=bpy.data.materials.new('Studio slate');floor.use_nodes=True;floor.node_tree.nodes.get('Principled BSDF').inputs['Base Color'].default_value=(.028,.044,.067,1)
bpy.ops.mesh.primitive_plane_add(size=200,location=(0,0,-.015));bpy.context.object.data.materials.append(floor)
target=Vector((0,0,.82))
for loc,power,size in [((1.4,-3.3,4),460,3),((-3,-2,2.1),240,2.6),((2.5,2.7,2.8),550,2.4)]:
    bpy.ops.object.light_add(type='AREA',location=loc);l=bpy.context.object;l.data.energy=power;l.data.size=size;l.rotation_euler=(target-l.location).to_track_quat('-Z','Y').to_euler()
bpy.ops.object.camera_add(location=(2.0,-5,2.4));cam=bpy.context.object;cam.rotation_euler=(Vector((0,-.05,.81))-cam.location).to_track_quat('-Z','Y').to_euler();cam.data.type='ORTHO';cam.data.ortho_scale=2.14;sc.camera=cam
for s in DATA:
    for name in ['jersey','helmet','trim','pants','gloves','skates','stick','cage','number']:
        m=bpy.data.materials[name];m.use_nodes=True;nodes=m.node_tree.nodes;bs=nodes.get('Principled BSDF') or next(n for n in nodes if n.type=='BSDF_PRINCIPLED');base=bs.inputs['Base Color']
        for link in list(base.links):m.node_tree.links.remove(link)
        if name in ['jersey','helmet']:
            base.default_value=(1,1,1,1)
            tex=nodes.new('ShaderNodeTexImage');tex.image=bpy.data.images.load(str(DIR/f'{s["id"]}-{name}.webp'));uvn=nodes.new('ShaderNodeUVMap');uvn.uv_map=uv.name
            m.node_tree.links.new(uvn.outputs['UV'],tex.inputs['Vector']);m.node_tree.links.new(tex.outputs['Color'],base)
        else:
            c={'trim':s['accent'],'number':s['number'],'cage':'#0a111d'}.get(name,s.get(name,s['base']))
            base.default_value=color(c)
    sc.render.filepath=str(DIR/f'{s["id"]}-preview.png');bpy.ops.render.render(write_still=True)
print('Rendered all ten skins from animated game GLB')
