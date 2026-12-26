import bpy, math, sys, os
from mathutils import Vector
from math import sin, cos, pi

OUT=os.environ.get('SCR_MODEL_OUT',os.path.join(os.getcwd(),'scr-model-v1-output'))
os.makedirs(OUT,exist_ok=True)
bpy.ops.object.select_all(action='SELECT'); bpy.ops.object.delete(use_global=False)
for b in bpy.data.materials: bpy.data.materials.remove(b)

def mat(name,c,rough=.6,metal=0):
 m=bpy.data.materials.new(name);m.diffuse_color=(*c,1);m.use_nodes=True;p=m.node_tree.nodes.get('Principled BSDF');p.inputs['Base Color'].default_value=(*c,1);p.inputs['Roughness'].default_value=rough;p.inputs['Metallic'].default_value=metal;return m
jersey=mat('jersey',(0.026,0.115,0.43),.78);trim=mat('trim',(.86,.91,.96),.76);pants=mat('pants',(.014,.034,.075),.85);helmet=mat('helmet',(.026,.092,.29),.3);mask=mat('mask',(.008,.015,.025),.30);skin=mat('skin',(.018,.025,.035),.8);stick=mat('stick',(.035,.045,.055),.33);steel=mat('steel',(.46,.53,.60),.27,.85);rubber=mat('rubber',(.018,.024,.031),.65);number=mat('number',(.88,.91,.96),.8);seams=mat('seams',(.055,.105,.2),.85)

def empty(name, loc=(0,0,0), parent=None):
 o=bpy.data.objects.new(name,None); bpy.context.collection.objects.link(o);o.location=loc
 if parent: bpy.context.view_layer.update(); mw=o.matrix_world.copy();o.parent=parent;o.matrix_world=mw
 return o
root=empty('SkaterRoot');body=empty('body',(0,0,0),root);torso=empty('torso',(0,0,.91),body)

def materialize(o,name,m,parent=None,smooth=True):
 o.name=name;o.data.materials.append(m)
 if smooth:
  for p in o.data.polygons:p.use_smooth=True
 if parent:
  bpy.context.view_layer.update();mw=o.matrix_world.copy();o.parent=parent;o.matrix_world=mw
 return o

def ell(name,loc,scale,m,parent=None,rot=None):
 bpy.ops.mesh.primitive_uv_sphere_add(segments=16,ring_count=10,location=loc);o=bpy.context.object;o.scale=scale
 if rot: o.rotation_euler=rot
 bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
 return materialize(o,name,m,parent)

def rounded(name,loc,size,m,parent=None,bevel=.035,rot=None):
 bpy.ops.mesh.primitive_cube_add(size=1,location=loc);o=bpy.context.object;o.dimensions=size
 if rot:o.rotation_euler=rot
 bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
 mod=o.modifiers.new('soft molded edges','BEVEL');mod.width=bevel;mod.segments=2
 bpy.context.view_layer.objects.active=o;bpy.ops.object.modifier_apply(modifier=mod.name)
 mod=o.modifiers.new('weighted normals','WEIGHTED_NORMAL');bpy.ops.object.modifier_apply(modifier=mod.name)
 return materialize(o,name,m,parent,False)

def pipe(name,a,b,r1,r2,m,parent=None,n=12):
 a,b=Vector(a),Vector(b);d=b-a
 bpy.ops.mesh.primitive_cone_add(vertices=n,radius1=r1,radius2=r2,depth=d.length,location=(a+b)/2);o=bpy.context.object;o.rotation_euler=d.to_track_quat('Z','Y').to_euler();return materialize(o,name,m,parent)

# tapered padded athletic sweater. Loft provides one smooth silhouette with stripe rows.
def loft(name,rings,mats,indices,parent=None,n=24):
 vs=[]
 for z,cy,rx,ry in rings:
  vs.extend([(rx*cos(2*pi*i/n),cy+ry*sin(2*pi*i/n),z) for i in range(n)])
 fs=[tuple(range(n-1,-1,-1))]; mi=[indices[0]]
 for k in range(len(rings)-1):
  for i in range(n):fs.append((k*n+i,k*n+(i+1)%n,(k+1)*n+(i+1)%n,(k+1)*n+i));mi.append(indices[k])
 fs.append(tuple((len(rings)-1)*n+i for i in range(n)));mi.append(indices[-1])
 mesh=bpy.data.meshes.new(name);mesh.from_pydata(vs,[],fs);mesh.update();o=bpy.data.objects.new(name,mesh);bpy.context.collection.objects.link(o)
 for m in mats:mesh.materials.append(m)
 for p,idx in zip(mesh.polygons,mi):p.material_index=idx;p.use_smooth=True
 if parent:
  bpy.context.view_layer.update();mw=o.matrix_world.copy();o.parent=parent;o.matrix_world=mw
 return o
loft('padded sweater',[(.88,.025,.245,.18),(.94,.025,.285,.184),(1.00,.012,.287,.184),(1.075,-.001,.27,.184),(1.19,-.022,.262,.18),(1.38,-.045,.305,.178),(1.49,-.06,.315,.16),(1.555,-.075,.195,.125),(1.59,-.085,.115,.095)],[jersey,trim,pants],[0,1,1,0,0,0,1,0],torso)
# shoulder caps, seams, collar and lower protection
for s in (-1,1):
 ell('rounded shoulder pad',(s*.275,-.052,1.43),(.125,.151,.12),jersey,torso)
ell('collar',(0,-.076,1.565),(.112,.096,.065),pants,torso)
ell('hockey padded shorts',(0,.035,.87),(.28,.183,.21),pants,body)
# helmet: smooth shell, opaque full protective shield, cage webbing purely exterior, absolutely no face.
head=empty('head',(0,-.10,1.65),torso)
ell('helmet shell',(0,-.10,1.72),(.15,.168,.135),helmet,head)
ell('opaque helmet front',(0,-.205,1.665),(.123,.045,.112),mask,head)
ell('throat guard',(0,-.095,1.596),(.086,.08,.063),skin,head)
for s in (-1,1):
 ell('ear padding',(s*.137,-.098,1.68),(.028,.07,.07),rubber,head)
 pipe('cage side',(s*.118,-.235,1.595),(s*.12,-.247,1.74),.009,.009,steel,head,8)
for z in [1.625,1.655,1.685,1.715]:pipe('cage horizontal',(-.115,-.276,z),(.115,-.276,z),.006,.006,steel,head,8)
for x in [-.075,-.025,.025,.075]:pipe('cage vertical',(x,-.28,1.605),(x,-.28,1.735),.005,.005,steel,head,8)
# subtle central helmet ridge and vent relief (never a face)
rounded('helmet top ridge',(0,-.09,1.826),(.035,.17,.035),trim,head,.012)
for s in (-1,1):rounded('helmet vent',(s*.079,-.04,1.814),(.035,.058,.019),mask,head,.008)
# limb groups anatomical pivots; ready stance with bilateral knee flex.
for s,label in [(-1,'right'),(1,'left')]:
 hip=(s*.15,.025,.91);knee=(s*.21,-.105,.52);ankle=(s*.23,.015,.15)
 H=empty(label+'Hip',hip,body);K=empty(label+'Knee',knee,H);A=empty(label+'Ankle',ankle,K)
 ell(label+' thigh pads',(s*.18,-.045,.75),(.151,.15,.235),pants,H,(math.radians(-18),0,0))
 ell(label+' knee pad',knee,(.104,.103,.105),jersey,K)
 pipe(label+' sock',ankle,knee,.081,.109,jersey,K)
 # horizontal stripes follow shin segment with matching orientation
 va,vb=Vector(ankle),Vector(knee)
 for f in [.40,.53]:
  aa=va.lerp(vb,f);bb=va.lerp(vb,f+.07);pipe(label+' sock stripe',aa,bb,.105,.105,trim,K)
 ell(label+' shin protection',(s*.23,-.074,.34),(.093,.071,.18),jersey,K,(math.radians(14),0,0))
 rounded(label+' skate boot',(s*.23,-.052,.10),(.145,.31,.14),rubber,A,.049)
 rounded(label+' toe cap',(s*.23,-.172,.092),(.14,.11,.08),mask,A,.027)
 rounded(label+' blade holder',(s*.23,-.045,.039),(.047,.23,.05),trim,A,.012)
 rounded(label+' steel blade',(s*.23,-.045,.012),(.021,.30,.025),steel,A,.008)
 for ly in [-.08,-.035,.01]:pipe(label+' boot lace',(s*.23-.043,ly,.171),(s*.23+.043,ly,.171),.004,.004,trim,A,8)
# arms bend forward and down toward stick. Player right glove grips shaft high, left glove further down.
for s,label in [(-1,'right'),(1,'left')]:
 shoulder=(s*.31,-.055,1.43);elbow=(s*.35,-.10,1.18);hand=(-.21,-.287,1.04) if s<0 else (-.105,-.384,.83)
 S=empty(label+'Shoulder',shoulder,torso);E=empty(label+'Elbow',elbow,S);W=empty(label+'Wrist',hand,E)
 pipe(label+' upper sleeve',elbow,shoulder,.089,.123,jersey,S);ell(label+' elbow protector',elbow,(.085,.085,.09),jersey,E)
 pipe(label+' lower sleeve',hand,elbow,.078,.093,jersey,E)
 av,bv=Vector(hand),Vector(elbow)
 pipe(label+' sleeve stripe',av.lerp(bv,.40),av.lerp(bv,.61),.093,.103,trim,E)
 ell(label+' padded glove',hand,(.096,.126,.085),pants,W,(.2,0,s*.14))
 rounded(label+' glove cuff',(hand[0],hand[1]+.057,hand[2]+.025),(.162,.11,.11),trim,W,.025)
# stick pivot at upper glove and blade precisely near expected puck socket. +Z forward after export = -Y here.
sp=empty('stickPivot',(-.21,-.287,1.04),root)
blade_center=(.28,-.75,.034)
pipe('shaft',(-.25,-.25,1.12),blade_center,.019,.018,stick,sp,8)
pipe('grip',(-.23,-.262,1.08),(-.16,-.32,.93),.024,.024,rubber,sp,8)
rounded('stick blade',(.36,-.77,.035),(.22,.055,.047),stick,sp,.014)
empty('bladeSocket',blade_center,sp)
# local number attachment position. Number is supplied dynamically by game; no baked jersey marks.
empty('numberSocket',(0,.175,1.29),torso)
empty('leftHandSocket',(-.105,-.384,.83),root);empty('rightHandSocket',(-.21,-.287,1.04),root)
# preview-only number, not part of exported asset. Text plane facing back (+Y).
bpy.ops.object.text_add(location=(0,.195,1.23),rotation=(pi/2,0,pi));text=bpy.context.object;text.data.body='19';text.data.size=.23;text.data.align_x='CENTER';text.data.align_y='CENTER';text.data.extrude=.0005;text.data.materials.append(number)
text.name='PREVIEW number only';text.hide_render=False
# Export all root descendants (not preview). GLB standard Y-up; no animations yet, hierarchical node pivots available.
bpy.ops.object.select_all(action='DESELECT'); root.select_set(True)
for o in root.children_recursive:o.select_set(True)
bpy.context.view_layer.objects.active=root
bpy.ops.export_scene.gltf(filepath=OUT+'/scr-skater-v1.glb',export_format='GLB',use_selection=True,export_yup=True,export_animations=False,export_apply=True)
# save reproducible Blender source prior to preview scene addition
bpy.ops.wm.save_as_mainfile(filepath=OUT+'/scr-skater-v1.blend')
# Preview render studio
scene=bpy.context.scene
scene.render.engine='CYCLES';scene.cycles.samples=40;scene.cycles.use_denoising=False;scene.render.resolution_x=800;scene.render.resolution_y=1000;scene.render.resolution_percentage=100
world=bpy.data.worlds.new('Studio');scene.world=world;world.use_nodes=True;world.node_tree.nodes.get('Background').inputs[0].default_value=(.16,.19,.26,1);world.node_tree.nodes.get('Background').inputs[1].default_value=.55
floor=mat('preview floor',(.085,.12,.17),.36);rounded('preview surface',(0,0,-.06),(200,200,.10),floor,None,.001)
def light(name,loc,energy,size,color):
 bpy.ops.object.light_add(type='AREA',location=loc);o=bpy.context.object;o.name=name;o.data.energy=energy;o.data.shape='DISK';o.data.size=size;o.data.color=color;o.rotation_euler=(Vector((0,0,.9))-o.location).to_track_quat('-Z','Y').to_euler()
light('Key',(3,-4,5),550,4,(.86,.94,1));light('Rim',(-3,2,4),720,3,(.65,.78,1));light('Fill',(2,3,2.4),180,3,(1,.84,.64))
bpy.ops.object.camera_add();camera=bpy.context.object;scene.camera=camera;camera.data.type='ORTHO';camera.data.ortho_scale=2.3
for name,loc in [('front',(3,-4,2.6)),('rear',(-3,4,2.4))]:
 camera.location=loc;camera.rotation_euler=(Vector((0,-.13,.91))-camera.location).to_track_quat('-Z','Y').to_euler();scene.render.filepath=OUT+'/'+name+'.png';bpy.ops.render.render(write_still=True)
