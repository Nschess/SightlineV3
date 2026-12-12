"""Blender background compiler for the approved Courtyard packing case and metal stillage."""
from collections import defaultdict
from pathlib import Path
import hashlib
import json
import math
import re
import struct
import sys
import zlib

import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
sys.dont_write_bytecode=True
sys.path.insert(0,str(Path(__file__).resolve().parent))
from fit_cover import islands, wood_parts, metal_parts

folder=Path(__file__).resolve().parent.parent
assets=folder.parents[1]/'AndroidProject/app/src/main/assets'
sources={'crate':'Dispatch-packing-case.blend','metal':'Ceramic-return-bin.blend'}
doc=dict(asset={'version':'2.0','generator':'Sightline cover compiler'},scenes=[{'nodes':[]}],scene=0,
         nodes=[],meshes=[],materials=[],textures=[],images=[],bufferViews=[],accessors=[],
         samplers=[dict(wrapS=10497,wrapT=10497)])
binbuf=bytearray()
def view(data,target=None):
    binbuf.extend(b'\0'*(-len(binbuf)%4))
    record=dict(buffer=0,byteOffset=len(binbuf),byteLength=len(data))
    if target: record['target']=target
    doc['bufferViews'].append(record);binbuf.extend(data)
    return len(doc['bufferViews'])-1

def accessor(a,target,positions=False):
    a=np.ascontiguousarray(a)
    record=dict(bufferView=view(a.tobytes(),target),count=len(a),
                componentType=5126 if a.dtype==np.float32 else 5123,
                type={1:'SCALAR',2:'VEC2',3:'VEC3'}[a.shape[1] if a.ndim>1 else 1])
    if positions:record.update(min=a.min(axis=0).tolist(),max=a.max(axis=0).tolist())
    doc['accessors'].append(record)
    return len(doc['accessors'])-1

def brightened_wood(image):
    # Move the 1.2 tint gain into the atlas so that glTF vertex colours stay in [0,1].
    w,h=image.size
    p=np.empty(w*h*4,'f4');image.pixels.foreach_get(p)
    # Blender exposes this packed byte image as normalized sRGB channel values.
    assert not image.is_float and image.colorspace_settings.name == 'sRGB'
    srgb=p.reshape(h,w,4)[::-1,:,:3]
    linear=np.where(srgb<=.04045,srgb/12.92,((srgb+.055)/1.055)**2.4)
    rgb=np.clip(linear*1.2,0,1)
    encoded=np.where(rgb<.0031308,12.92*rgb,1.055*rgb**(1/2.4)-.055)
    rows=np.rint(encoded*255).astype('u1')
    def chunk(tag,data):
        return struct.pack('>I',len(data))+tag+data+struct.pack('>I',zlib.crc32(tag+data))
    return (b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',struct.pack('>IIBBBBB',w,h,8,2,0,0,0))+
            chunk(b'IDAT',zlib.compress(b''.join(b'\0'+r.tobytes() for r in rows)))+chunk(b'IEND',b''))

material_ids={}
def material_id(mat):
    if mat.name in material_ids:return material_ids[mat.name]
    nodes=mat.node_tree.nodes;shader=next(n for n in nodes if n.type=='BSDF_PRINCIPLED')
    image=next((n.image for n in nodes if n.type=='TEX_IMAGE'),None)
    pbr=dict(metallicFactor=shader.inputs['Metallic'].default_value,roughnessFactor=shader.inputs['Roughness'].default_value)
    if image:
        is_wood=any(n.type=='VERTEX_COLOR' for n in nodes)
        image_id=len(doc['images'])
        payload=brightened_wood(image) if is_wood else image.packed_file.data
        doc['images'].append(dict(name=image.name,mimeType='image/png',bufferView=view(payload)))
        pbr['baseColorTexture']={'index':len(doc['textures'])}
        doc['textures'].append(dict(source=image_id,sampler=0))
    else:pbr['baseColorFactor']=list(shader.inputs['Base Color'].default_value)
    idx=len(doc['materials']);material_ids[mat.name]=idx
    doc['materials'].append(dict(name=mat.name,pbrMetallicRoughness=pbr,doubleSided=not mat.use_backface_culling))
    return idx

def fitted_mesh(obj,kind,size):
    mesh=obj.data
    p=np.array([v.co[:] for v in mesh.vertices]);verts=[];faces=[];uv=[];colors=[]
    layer=mesh.uv_layers.active;col=mesh.color_attributes.get('Board tint')
    for polys in islands(mesh):
        ids=sorted({i for f in polys for i in f.vertices})
        remap={i:k for k,i in enumerate(ids)};orig=p[ids]
        parts=(wood_parts(obj.name,orig,size) if kind=='crate' else metal_parts(obj.name,orig,size))
        for fitted in parts:
            start=len(verts);verts.extend(fitted)
            for poly in polys:
                ix=[remap[i] for i in poly.vertices]
                faces.append([start+i for i in ix])
                if layer:
                    coords=np.array([layer.data[i].uv[:] for i in poly.loop_indices])
                    if col:
                        # Preserve long-grain texel scale over resized rails and boards.
                        # The stamped rail crops its source art around the original print.
                        src=orig[ix];dst=fitted[ix];src=src-src.mean(axis=0);dst=dst-dst.mean(axis=0)
                        gradient=np.linalg.lstsq(src,coords[:,0]-coords[:,0].mean(),rcond=None)[0]
                        coords[:,0]+=(dst-src)@gradient
                    uv.extend(coords)
                if col:colors.extend(col.data[i].color[:] for i in poly.loop_indices)
    me=bpy.data.meshes.new('Fitted construction');me.from_pydata(verts,[],faces);me.update()
    me.materials.append(mesh.materials[0])
    if uv:me.uv_layers.new().data.foreach_set('uv',np.array(uv,'f4').ravel())
    if colors:me.color_attributes.new(name='Board tint',type='FLOAT_COLOR',domain='CORNER').data.foreach_set('color',np.array(colors,'f4').ravel())
    return me

html=(assets/'www/index.html').read_text(encoding='utf8')
obst=html.split("id: 'courtyard', name: 'Courtyard'",1)[1].split('obst: [',1)[1].split('],',1)[0]
variants=defaultdict(list)
for i,row in enumerate(re.findall(r'O\(([^)]+)\)',obst)):
    xx,zz,w,d,h,k=row.split(',');kind=k.strip(" '")
    if kind not in sources:continue
    x,z,w,d,h=map(float,(xx,zz,w,d,h))
    variants[kind,max(w,d),min(w,d),h].append(dict(id=i,x=x,z=z,quarterTurn=d>w))
assert sum(map(len,variants.values()))==14

for kind,path in sources.items():
    bpy.ops.wm.open_mainfile(filepath=str(folder/path))
    originals=list(bpy.context.scene.objects)
    for (category,w,d,h),placements in variants.items():
        if category!=kind:continue
        size=(w,d,h)
        ref=(4,1,1.2) if kind=='crate' else (3,3,2)
        packed=defaultdict(list)
        for obj in originals:
            original=obj.data
            if size!=ref:obj.data=fitted_mesh(obj,kind,size)
            bpy.context.view_layer.update()
            ev=obj.evaluated_get(bpy.context.evaluated_depsgraph_get());me=ev.to_mesh();me.calc_loop_triangles()
            mat=material_id(original.materials[0])
            coords=np.array([v.co[:] for v in me.vertices])
            index=np.array([t.vertices[:] for t in me.loop_triangles]).ravel()
            loops=np.array([t.loops[:] for t in me.loop_triangles]).ravel()
            normals=np.array([n.vector[:] for n in me.corner_normals])[loops]
            p=coords[index][:,[0,2,1]];p[:,2]*=-1
            n=normals[:,[0,2,1]];n[:,2]*=-1
            uv=me.uv_layers.active
            u=np.array([v.uv[:] for v in uv.data])[loops] if uv else np.zeros((len(index),2))
            u[:,1]=1-u[:,1]
            fields=[p,n,u]
            colors=me.color_attributes.get('Board tint')
            if colors:fields.append(np.clip(np.array([c.color[:3] for c in colors.data])[loops]/1.2,0,1))
            packed[mat].append(np.column_stack(fields))
            ev.to_mesh_clear()
            if size!=ref:
                fitted=obj.data;obj.data=original;bpy.data.meshes.remove(fitted)
        points=np.vstack([a[:,:3] for parts in packed.values() for a in parts]);extent=[w,h,d]
        assert np.allclose(points.max(axis=0)-points.min(axis=0),extent,atol=.00005), (kind,size,points.min(axis=0),points.max(axis=0))
        assert np.allclose(points.min(axis=0),[-w/2,0,-d/2],atol=.00005)
        tree=BVHTree.FromPolygons(points,np.arange(len(points)).reshape(-1,3),all_triangles=True)
        for axis in range(3):
            for sign in (-1,1):
                for a in (.002,.05,.24,.50,.75,.96,.998):
                    for b in (.002,.1,.51,.93,.998):
                        o=points.min(axis=0);j,k=(axis+1)%3,(axis+2)%3
                        o[j]+=extent[j]*a;o[k]+=extent[k]*b;o[axis]+=extent[axis]+.25 if sign<0 else -.25
                        direction=np.eye(3)[axis]*sign
                        assert tree.ray_cast(Vector(o),Vector(direction),.55)[0] is not None, (kind,size,axis,sign,a,b)
        for mat,parts in packed.items():
            rows,inv=np.unique(np.vstack(parts).astype('f4').round(6),axis=0,return_inverse=True)
            assert len(rows)<65536
            attrs={'POSITION':accessor(rows[:,:3],34962,True),'NORMAL':accessor(rows[:,3:6],34962),'TEXCOORD_0':accessor(rows[:,6:8],34962)}
            if rows.shape[1]==11:attrs['COLOR_0']=accessor(rows[:,8:],34962)
            primitive=dict(indices=accessor(inv.reshape(-1).astype('u2'),34963),attributes=attrs,material=mat)
            idx=len(doc['meshes']);doc['meshes'].append(dict(name=f'Cover {kind} {w:g}x{d:g}x{h:g} / '+doc['materials'][mat]['name'],primitives=[primitive]))
            for site in placements:
                matrix=np.eye(4)
                if site['quarterTurn']:matrix[:3,:3]=[[0,0,1],[0,1,0],[-1,0,0]]
                matrix[:3,3]=[site['x'],0,site['z']]
                doc['scenes'][0]['nodes'].append(len(doc['nodes']))
                doc['nodes'].append(dict(mesh=idx,name='Cover %02d'%site['id'],matrix=matrix.T.ravel().tolist()))
        print('Verified',kind,size,[p['id'] for p in placements],len(points)//3,flush=True)
doc['extras']=dict(role='visual environment; Courtyard cover',sources={k:hashlib.sha256((folder/v).read_bytes()).hexdigest() for k,v in sources.items()})
binbuf.extend(b'\0'*(-len(binbuf)%4));doc['buffers']=[dict(byteLength=len(binbuf))]
raw=json.dumps(doc,separators=(',',':'),allow_nan=False).encode();raw+=b' '*(-len(raw)%4)
blob=struct.pack('<4sII',b'glTF',2,28+len(raw)+len(binbuf))+struct.pack('<I4s',len(raw),b'JSON')+raw+struct.pack('<I4s',len(binbuf),b'BIN\0')+binbuf
for target in ('www','phone-host'):(assets/target/'scene-art/tileworks-cover.glb').write_bytes(blob)
print('GLB bytes',len(blob),'meshes',len(doc['meshes']),'nodes',len(doc['nodes']))
