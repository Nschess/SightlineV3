"""Stage 7.3 local surface fit for the approved Falcon first-person mesh.

Run in Blender on 9b5d02c's falconfp.blend. The reviewed GLB corner order is
retained, including UV seams, indices and normal splits. No new texture bake.
"""
from hashlib import sha256
import json
from pathlib import Path
import struct
import sys

import bpy
from mathutils import Matrix, Vector, kdtree
import numpy as np


def ease(a, b, v):
    u = min(1., max(0., (v-a)/(b-a)))
    return u*u*(3-2*u)


def region(role, i):
    if role == 'fore' and i < 210: return 'laminate'
    if role == 'core' and i < 152: return 'shoulder'
    if role == 'core' and 1178 <= i < 1224: return 'side'
    if role == 'stock' and 130 <= i < 282: return 'pad'
    if role == 'stock' and i < 130: return 'stock_side'
    return ''


def fit(k, p):
    x,y,z = p
    if k == 'laminate' and y < .195:
        # Draw the terminal wall into a sloping return. Keep the bottom and
        # top boundaries anchored; the transition lives on the side of the wood.
        lip = 1-ease(.148,.191,y)
        middle = ease(-.017,.002,z)*(1-ease(.033,.049,z))
        x *= 1-.26*lip*middle
        y -= .019*lip*middle*ease(-.005,.033,z)
    elif k == 'pad':
        # Tuck the lower skirt into the existing wood. Retain the crown.
        level = z + max(0., -y-.22)*.057
        foot = 1-ease(.033,.045,level)
        x *= 1-.21*foot
        z -= .0026*foot
    return Vector((x,y,z))


def finish(k,p,n):
    x,y,z=p
    normal=n.copy()
    if k in ('laminate','pad'):
        delta=.00001
        axes=(Vector((delta,0,0)),Vector((0,delta,0)),Vector((0,0,delta)))
        deriv=Matrix([(fit(k,p+a)-fit(k,p-a))/(2*delta) for a in axes]).transposed()
        normal=(deriv.inverted().transposed() @ n).normalized()
    side=-1 if x<0 else 1
    facing=normal.x*side
    if k=='stock_side' and abs(x)>.019 and y>-.337:
        # Planar wood beneath the pad should carry one continuous reflection.
        weight=ease(.32,.88,facing)*ease(-.337,-.285,y)
        normal=normal.lerp(Vector((side,0,0)),weight).normalized()
    elif k in ('shoulder','side'):
        # Retain the flat low face. Turn only the upper shoulder into the key
        # light, with the widest transition towards the laminate end.
        side_weight=ease(.46,.88,facing)
        forward=ease(-.075,.115,y)
        if k=='shoulder':
            roll=ease(.006,.051,z)
            target=Vector((side,-.10*forward,.05+.72*roll)).normalized()
            weight=side_weight*(.64+.26*forward)
        else:
            roll=ease(.011,.034,z)
            target=Vector((side,-.09*forward,.02+.43*roll)).normalized()
            weight=side_weight*.92
        normal=normal.lerp(target,weight).normalized()
    elif k=='pad':
        upper=ease(.030,.046,z+max(0.,-y-.22)*.057)
        target=Vector((side,normal.y*.45,.12+.75*upper)).normalized()
        normal=normal.lerp(target,.70*ease(.38,.82,facing)).normalized()
    return normal


def author(output):
    source=Path(bpy.data.filepath)
    if sha256(source.read_bytes()).hexdigest()!='2599b7b580ad73649f402c03bd05691b65a588cc617aeea8358603b1a9efe5c0':
        raise ValueError('Open the approved 9b5d02c first-person source.')
    data=source.with_suffix('.glb').read_bytes()
    length=struct.unpack_from('<I',data,12)[0]
    doc=json.loads(data[20:20+length]);binary=bytearray(data[28+length:])

    for role in ('fore','core','stock'):
        name='falconfp_'+role
        mesh=bpy.data.objects[name].data
        rest=[v.co.copy() for v in mesh.vertices]
        tree=kdtree.KDTree(len(rest))
        for i,p in enumerate(rest): tree.insert(p,i)
        tree.balance()
        normals=[n.vector.copy() for n in mesh.corner_normals]
        for loop in mesh.loops:
            i=loop.vertex_index
            k=region(role,i)
            if k: normals[loop.index]=finish(k,rest[i],normals[loop.index])
        for v in mesh.vertices:
            k=region(role,v.index)
            if k: v.co=fit(k,rest[v.index])
        mesh.update();mesh.normals_split_custom_set(normals)

        node=next(n for n in doc['nodes'] if n['name']==name)
        attrs=doc['meshes'][node['mesh']]['primitives'][0]['attributes']
        def attribute(key):
            a=doc['accessors'][attrs[key]]
            view=doc['bufferViews'][a['bufferView']]
            assert a['type']=='VEC3' and a['componentType']==5126 and not view.get('byteStride')
            return np.frombuffer(binary,dtype='<f4',count=a['count']*3,offset=view.get('byteOffset',0)+a.get('byteOffset',0)).reshape(-1,3)
        positions=attribute('POSITION');directions=attribute('NORMAL')
        for p,n in zip(positions,directions):
            v=Vector((p[0],-p[2],p[1]));_,i,distance=tree.find(v)
            assert distance<.000002
            k=region(role,i)
            if not k: continue
            h=finish(k,v,Vector((n[0],-n[2],n[1])))
            a=mesh.vertices[i].co
            p[:]=(a.x,a.z,-a.y);n[:]=(h.x,h.z,-h.y)
        a=doc['accessors'][attrs['POSITION']]
        a['min']=positions.min(axis=0).tolist()
        a['max']=positions.max(axis=0).tolist()
        assert np.allclose(np.linalg.norm(directions,axis=1),1.,atol=.002)
    bpy.context.preferences.filepaths.save_version=0
    bpy.ops.wm.save_as_mainfile(filepath=str(output/'falconfp.blend'),compress=True)
    header=json.dumps(doc,separators=(',',':'),ensure_ascii=False).encode()
    header+=b' '*(-len(header)%4)
    (output/'falconfp.glb').write_bytes(struct.pack('<4sIIII',b'glTF',2,len(header)+len(binary)+28,len(header),0x4e4f534a)+header+struct.pack('<I4s',len(binary),b'BIN\0')+binary)


if __name__=='__main__':
    author(Path(sys.argv[-1]))
