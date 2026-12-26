import json,struct,math,sys,os
import numpy as np
from pathlib import Path
out=Path(os.environ.get('SCR_MODEL_OUT',os.path.join(os.getcwd(),'scr-model-v1-output')))
f=out/'scr-skater-v1.glb'; b=f.read_bytes(); magic,ver,n=struct.unpack_from('<4sII',b); assert magic==b'glTF' and ver==2 and n==len(b); size,typ=struct.unpack_from('<II',b,12); d=json.loads(b[20:20+size]); off=20+size; bl,bt=struct.unpack_from('<II',b,off); binary=b[off+8:off+8+bl]; assert len(binary)==bl
nodes=d['nodes']; access=d['accessors']; views=d['bufferViews']; bounds=[]; matrices={};tri=0

def transform(node):
 if 'matrix' in node:return np.array(node['matrix']).reshape(4,4).T
 x,y,z,w=node.get('rotation',[0,0,0,1]); Q=np.array([[1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w)],[2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w)],[2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)]]); M=np.eye(4); M[:3,:3]=Q@np.diag(node.get('scale',[1,1,1]));M[:3,3]=node.get('translation',[0,0,0]);return M

def read(a):
 A=access[a]; v=views[A['bufferView']]; nt={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}[A['type']]; dt={5126:'<f4',5125:'<u4',5123:'<u2',5121:'u1'}[A['componentType']]; n=A['count'];stride=v.get('byteStride',np.dtype(dt).itemsize*nt);start=v.get('byteOffset',0)+A.get('byteOffset',0); size=(n-1)*stride+nt*np.dtype(dt).itemsize if n else 0;assert start+size<=len(binary);return np.ndarray((n,nt),dtype=dt,buffer=binary,offset=start,strides=(stride,np.dtype(dt).itemsize))

def visit(i,parent):
 global tri
 nd=nodes[i];M=parent@transform(nd);matrices[nd['name']]=M
 if 'mesh' in nd:
  for p in d['meshes'][nd['mesh']]['primitives']:
   xyz=read(p['attributes']['POSITION']); assert np.isfinite(xyz).all(); assert p.get('mode',4)==4
   ids=read(p['indices']);assert ids.max()<len(xyz) and ids.size%3==0;tri+=ids.size//3
   world=np.c_[xyz,np.ones(len(xyz))]@M.T; bounds.append(world[:,:3]);
 for child in nd.get('children',[]):visit(child,M)
for i in d['scenes'][d.get('scene',0)]['nodes']:visit(i,np.eye(4))
XYZ=np.concatenate(bounds);mi=XYZ.min(axis=0);ma=XYZ.max(axis=0); assert abs(mi[1])<.025 and 1.7<ma[1]<2.0
blade=matrices['bladeSocket'][:3,3]; assert np.max(np.abs(blade-[.28,.034,.75]))<.005
required=['SkaterRoot','body','torso','head','leftHip','leftKnee','leftAnkle','rightHip','rightKnee','rightAnkle','leftShoulder','leftElbow','leftWrist','rightShoulder','rightElbow','rightWrist','stickPivot','bladeSocket','numberSocket','leftHandSocket','rightHandSocket'];assert all(x in matrices for x in required)
report={'glTF_version':d['asset']['version'],'bytes':len(b),'triangles':tri,'mesh_nodes':sum('mesh' in x for x in nodes),'node_count':len(nodes),'materials':[m['name'] for m in d['materials']],'bounds_min_m':mi.round(4).tolist(),'bounds_max_m':ma.round(4).tolist(),'blade_socket_m':blade.round(4).tolist(),'number_socket_m':matrices['numberSocket'][:3,3].round(4).tolist(),'named_pivots_verified':required,'embedded_animations':len(d.get('animations',[])),'checks':'GLB header, finite geometry, valid triangle indices, axes, height, ice origin, blade socket and node hierarchy passed. Visual-only no simulation/collision validation.'}
print(json.dumps(report,indent=2));(out/'validation.json').write_text(json.dumps(report,indent=2)+'\n')
