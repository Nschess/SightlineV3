"""Compile approved, evaluated Blender geometry into a static, metre-scale glTF 2.0 resource."""
from collections import Counter, defaultdict
from pathlib import Path
import hashlib
import json
import struct
import sys

import bpy
import numpy as np

sys.dont_write_bytecode=True
sys.path.insert(0,str(Path(__file__).resolve().parent))
from bake_finishes import BOND, FLOOR, SWATCHES

scene = bpy.context.scene
source = Path(bpy.data.filepath)
assert source.name=='Tileworks-complete-court.blend'
maps = Path(sys.argv[sys.argv.index('--')+1])
output = Path(__file__).resolve().parent/'tileworks.glb'
# Positive Blender Y is north. Three uses negative Z for north.
axes = np.array([[1,0,0],[0,0,1],[0,-1,0]], dtype='f4')
doc = dict(asset={'version':'2.0','generator':'Sightline static environment compiler'},
           scenes=[{'nodes':[]}],scene=0,nodes=[],meshes=[],materials=[],textures=[],images=[],
           bufferViews=[],accessors=[],samplers=[])
binary = bytearray()


def view(data,target=None):
    binary.extend(b'\0'*(-len(binary)%4))
    desc=dict(buffer=0,byteOffset=len(binary),byteLength=len(data))
    binary.extend(data)
    if target: desc['target']=target
    doc['bufferViews'].append(desc)
    return len(doc['bufferViews'])-1


def accessor(values,typ,width,target,spatial=False):
    values=np.ascontiguousarray(values)
    desc=dict(bufferView=view(values.tobytes(),target),componentType=typ,
              count=len(values),type={1:'SCALAR',2:'VEC2',3:'VEC3'}[width])
    if spatial:
        desc.update(min=values.min(axis=0).tolist(),max=values.max(axis=0).tolist())
    doc['accessors'].append(desc)
    return len(doc['accessors'])-1


keys=['ground','brick','oak','finish']
for i,key in enumerate(keys):
    wrap=[33071,10497,33648,33071][i]
    doc['samplers'].append(dict(magFilter=9729,minFilter=9987,wrapS=wrap,wrapT=wrap))
    pbr=dict(roughnessFactor=[1,.88,.74,1][i],metallicFactor=[1,0,0,1][i])
    mat=dict(name=key,pbrMetallicRoughness=pbr,doubleSided=True)
    for kind in ('color','normal','response'):
        path=maps/f'{key}-{kind}.{"jpg" if kind=="color" else "png"}'
        if kind=='normal' and key=='brick': continue  # Verified flat in the approved finish bake.
        if kind=='response' and key in ('brick','oak'): continue
        image=len(doc['images'])
        doc['images'].append(dict(name=path.stem,bufferView=view(path.read_bytes()),
                                  mimeType='image/jpeg' if kind=='color' else 'image/png'))
        doc['textures'].append(dict(source=image,sampler=i))
        slot=dict(index=image)
        if kind=='normal': mat['normalTexture']=slot
        elif kind=='color': pbr['baseColorTexture']=slot
        else: pbr['metallicRoughnessTexture']=slot
    doc['materials'].append(mat)


def attr(seq,name,width,dtype):
    out=np.empty(len(seq)*width,dtype=dtype)
    seq.foreach_get(name,out)
    return out.reshape(-1,width)


def group_name(owner,center):
    name=owner.users_collection[0].name
    if owner.name=='Playable paving': return 'Playable pavement'
    if 'two-sided interior' in name: return name.split(' |')[0]
    if '02 |' in name: return 'Drying loft'
    if '03 |' in name: return 'Dispatch hall'
    if '04 |' in name: return 'Packing floor'
    x,y=center[:2]
    if 'corner' in name.lower(): return f'Corner {"E" if x>0 else "W"}{"N" if y>0 else "S"}'
    if x < -30 and abs(y)<41: return 'West '+('north' if y>=0 else 'south')
    if x > 30 and abs(y)<41: return 'East '+('north' if y>=0 else 'south')
    return ('North' if y>0 else 'South')+' '+('east' if x>=0 else 'west')


def projected(points,normal,axis=None):
    # Choose a projection independently for each triangle; keep grain along the authored local axis.
    major=np.argmax(np.abs(normal),axis=1)
    rows=np.arange(len(points))
    if axis is None:
        u=np.where(major==0,1,0)
        v=np.where(major==2,1,2)
    else:
        u=np.full(len(points),axis)
        v=np.where(major==(axis+1)%3,(axis+2)%3,(axis+1)%3)
        ends=major==axis
        u[ends]=(axis+1)%3
        v[ends]=(axis+2)%3
    return np.stack([points[rows,u],points[rows,v]],axis=1)


def evaluate(o):
    mesh=o.to_mesh()
    mesh.calc_loop_triangles()
    verts=attr(mesh.vertices,'co',3,'f4')
    loops=attr(mesh.loop_triangles,'loops',3,'i4')
    indices=attr(mesh.loop_triangles,'vertices',3,'i4')
    normals=attr(mesh.corner_normals,'vector',3,'f4')[loops]
    triangles=verts[indices]
    slots=attr(mesh.loop_triangles,'material_index',1,'i4').ravel()
    names=[m.name for m in mesh.materials]
    o.to_mesh_clear()
    return triangles,normals,slots,names


entries=[]
cache={}
solids=[]
counts=Counter()
for inst in bpy.context.evaluated_depsgraph_get().object_instances:
    o=inst.object
    if o.type not in ('MESH','CURVE') or o.hide_render: continue
    owner=inst.parent.original if inst.is_instance and inst.parent else o.original
    if owner.users_collection[0].name.startswith('01 |') and owner.name!='Playable paving':
        counts['existingPropInstances']+=1
        continue
    # Evaluated object-instance pointers may be recycled during depsgraph traversal.
    identity=o.original.as_pointer()
    if identity not in cache: cache[identity]=evaluate(o)
    tri,_,_,_=cache[identity]
    transform=np.array(inst.matrix_world,dtype='f4')
    world=tri @ transform[:3,:3].T+transform[:3,3]
    lo,hi=world.min(axis=(0,1)),world.max(axis=(0,1))
    idx=len(entries)
    entries.append((identity,transform,group_name(owner,(lo+hi)/2),lo,hi,o.name))
    if len(tri)==12 and np.all(np.isclose(world,lo,atol=.00001,rtol=0) |
                               np.isclose(world,hi,atol=.00001,rtol=0)) and np.all(hi-lo>.002):
        solids.append((idx,lo,hi))
    elif o.name.startswith('Lime bed') and len(o.original.data.vertices)==8:
        # These bevelled rectangular mortar cores enclose a guaranteed inner box.
        # Restrict the test to axis-aligned placements, inset beyond the bevel.
        linear=np.abs(transform[:3,:3])
        if np.all((linear>1e-5).sum(axis=1)==1):
            inset=max((m.width for m in o.modifiers if m.type=='BEVEL'),default=0)*linear.max()+.001
            solids.append((idx,lo+inset,hi-inset))
counts['architecturalParts']=len(entries)
box_id=np.array([p[0] for p in solids])
box_lo=np.array([p[1] for p in solids])
box_hi=np.array([p[2] for p in solids])
repeats=defaultdict(list)
payload={}
for idx,(identity,M,sector,lo,hi,name) in enumerate(entries):
    tri,nor,slots,names=cache[identity]
    counts['sourceTriangles']+=len(tri)
    world=tri @ M[:3,:3].T+M[:3,3]
    visible=np.ones(len(tri),dtype=bool)
    if name!='Playable paving':
        minimum,maximum=world.min(axis=1),world.max(axis=1)
        visible &= maximum[:,2]>.00001
        candidates=np.where((box_id!=idx)&(box_hi>lo+.0001).all(1)&(box_lo<hi-.0001).all(1))[0]
        for j in candidates:
            visible &= ~((minimum>box_lo[j]+.0001).all(1)&(maximum<box_hi[j]-.0001).all(1))
    counts['enclosedOrGroundTriangles']+=int(np.sum(~visible))
    if not np.any(visible): continue
    center=(tri.min(axis=(0,1))+tri.max(axis=(0,1)))/2
    for slot in np.unique(slots[visible]):
        mask=visible&(slots==slot)
        p=tri[mask].reshape(-1,3)
        n=nor[mask].reshape(-1,3)
        name_mat=names[slot]
        poly_normal=np.cross(tri[mask,1]-tri[mask,0],tri[mask,2]-tri[mask,0]).repeat(3,axis=0)
        wp=world[mask].reshape(-1,3)
        if name_mat==FLOOR:
            key='ground'
            uv=(wp[:,:2]+[30,40])/[60,80]
        elif name_mat==BOND:
            key='brick'
            uv=np.stack([(wp[:,0]+wp[:,1])/2.32,wp[:,2]/1.504],axis=1)
        elif name_mat.startswith('Sawn oak'):
            key='oak'
            axis='XYZ'.index(name_mat[-1])
            uv=projected(p,poly_normal,axis)/[2,.32]
        else:
            key='finish'
            cell=SWATCHES.index(name_mat)
            low=tri.min(axis=(0,1))
            unit=(p-low)/np.maximum(tri.max(axis=(0,1))-low,1e-8)
            uv=(np.array([cell%4,cell//4])+.015+.97*projected(unit,poly_normal))/4
        uv[:,1]=1-uv[:,1]
        local=np.column_stack((p-center,n,uv)).astype('f4').round(5)
        digest=hashlib.sha256(local.tobytes()).digest()
        k=(sector,key,digest)
        payload.setdefault(k,local)
        transform=M.copy()
        transform[:3,3]+=M[:3,:3] @ center
        repeats[k].append(transform)


def gpu_mesh(label,key,data):
    # Weld only equal position, split-normal AND UV tuples. Retain authored creases.
    a,indices=np.unique(data,axis=0,return_inverse=True)
    idx_type='u2' if len(a)<=65535 else 'u4'
    ix=accessor(indices.reshape(-1).astype(idx_type),5123 if idx_type=='u2' else 5125,1,34963)
    attrs={k:accessor(v.astype('f4'),5126,v.shape[1],34962,k=='POSITION')
           for k,v in [('POSITION',a[:,:3] @ axes.T),('NORMAL',a[:,3:6] @ axes.T),('TEXCOORD_0',a[:,6:])]}
    doc['meshes'].append(dict(name=label,primitives=[dict(indices=ix,attributes=attrs,material=keys.index(key))]))
    counts['uniqueVertices']+=len(a)
    counts['uniqueTriangles']+=len(indices)//3
    counts['geometryBytes']+=a.nbytes+len(indices)*np.dtype(idx_type).itemsize
    return len(doc['meshes'])-1


def attach(label,mesh,matrix=None):
    node=dict(name=label,mesh=mesh)
    if matrix is not None:
        Q=np.eye(4,dtype='f4')
        Q[:3,:3]=axes
        node['matrix']=(Q @ matrix @ Q.T).T.ravel().tolist()
    doc['scenes'][0]['nodes'].append(len(doc['nodes']))
    doc['nodes'].append(node)


batches=defaultdict(list)
for (sector,key,digest),matrices in repeats.items():
    data=payload[(sector,key,digest)]
    if len(matrices)>=3 and (len(matrices)-1)*len(data)//3>=1400:
        label=sector+' / shared '+key
        mesh=gpu_mesh(label,key,data)
        for m in matrices: attach(label,mesh,m)
    else:
        for M in matrices:
            a=data.copy()
            a[:,:3]=a[:,:3] @ M[:3,:3].T+M[:3,3]
            normals=a[:,3:6] @ np.linalg.inv(M[:3,:3])
            a[:,3:6]=normals/np.maximum(np.linalg.norm(normals,axis=1,keepdims=True),1e-8)
            batches[(sector,key)].append(a)
for (sector,key),parts in batches.items():
    name=sector+' / '+key
    attach(name,gpu_mesh(name,key,np.concatenate(parts)))

doc['extras']={'sourceCommit':'1ba4864','sourceBlendSHA256':hashlib.sha256(source.read_bytes()).hexdigest(),
               'inventory':dict(counts),'role':'visual environment; original crates and metal cover remain runtime-owned'}
doc['buffers']=[dict(byteLength=len(binary))]
raw=json.dumps(doc,separators=(',',':'),allow_nan=False).encode()
raw+=b' '*(-len(raw)%4)
binary+=b'\0'*(-len(binary)%4)
with output.open('wb') as f:
    f.write(struct.pack('<4sII',b'glTF',2,28+len(raw)+len(binary)))
    f.write(struct.pack('<I4s',len(raw),b'JSON')+raw)
    f.write(struct.pack('<I4s',len(binary),b'BIN\0')+binary)
print('RESOURCE',dict(counts),len(doc['meshes']),len(doc['nodes']),output.stat().st_size)
