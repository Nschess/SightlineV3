"""Apply the Stage 7.4 painted atlas to the accepted near-view source.

Blender: -b falconfp.blend --python falcon-finish-export.py -- MAP_DIRECTORY
Writes the editable source, GLB and the updated renderer UV stream into that directory.
"""
import base64
from hashlib import sha256
import json
from pathlib import Path
import struct
import sys

import bpy
from mathutils import kdtree
import numpy as np


def apply(directory):
    source=Path(bpy.data.filepath)
    if sha256(source.read_bytes()).hexdigest()!='c12d3f5394b5453b045307719290713f8b7037bb2ce22ffbd91d17ca0bf4d1e5':
        raise ValueError('Open the protected 54741bb Falcon source.')
    # This joined island is the broad face of the existing camera-side inset.
    mesh=bpy.data.objects['falconfp_core'].data
    ids=range(1224,1256)
    assert len(mesh.vertices)==1292
    coords=[mesh.vertices[i].co for i in ids]
    front=max(v.y for v in coords); end=min(v.y for v in coords)
    def uv(v):
        u=max(0,min(1,(front-v.y)/(front-end)))
        # Follow the rise of the accepted inset toward the wood.
        floor=.0131+.0060*(1-u)**2
        h=max(0,min(1,(v.z-floor)/.0101))
        return ((142+103*u)/256,(9.7-8.4*h)/256)
    layer=mesh.uv_layers.active.data
    for loop in mesh.loops:
        if loop.vertex_index in ids:
            u,v=uv(mesh.vertices[loop.vertex_index].co)
            layer[loop.index].uv=(u,1-v)
    raw=source.with_suffix('.glb').read_bytes()
    n=struct.unpack_from('<I',raw,12)[0];doc=json.loads(raw[20:20+n]);buf=raw[28+n:]
    chunks=[bytearray(buf[v.get('byteOffset',0):v.get('byteOffset',0)+v['byteLength']]) for v in doc['bufferViews']]
    node=next(a for a in doc['nodes'] if a['name']=='falconfp_core')
    attrs=doc['meshes'][node['mesh']]['primitives'][0]['attributes']
    def array(key,width):
        acc=doc['accessors'][attrs[key]]
        assert acc['componentType']==5126 and not acc.get('byteOffset',0)
        return np.frombuffer(chunks[acc['bufferView']],'<f4').reshape(-1,width)
    points=array('POSITION',3); tex=array('TEXCOORD_0',2)
    tree=kdtree.KDTree(len(mesh.vertices))
    for vert in mesh.vertices:tree.insert(vert.co,vert.index)
    tree.balance(); changed=0
    for row,pt in enumerate(points):
        _,i,dist=tree.find((pt[0],-pt[2],pt[1]))
        assert dist<.000002
        if i in ids:
            assert abs(tex[row,0]*256-126)<.5
            tex[row]=uv(mesh.vertices[i].co);changed+=1
    assert 32<=changed<200
    # Regenerate the accessor bounds when the atlas placement changes its extent.
    acc=doc['accessors'][attrs['TEXCOORD_0']]
    for key,vec in [('min',tex.min(0)),('max',tex.max(0))]:
        if key in acc:acc[key]=vec.tolist()
    (directory/'core-uv.b64').write_bytes(base64.b64encode(tex.tobytes()))
    for name in ('albedo','finish'):
        png=(directory/f'falconfp-{name}.png').read_bytes()
        image=next(im for im in doc['images'] if im['name']==name)
        chunks[image['bufferView']]=bytearray(png)
        bpy.data.images[name].pack(data=png,data_len=len(png))
    packed=bytearray()
    for view,chunk in zip(doc['bufferViews'],chunks):
        packed.extend(bytes(-len(packed)%4))
        view.update(byteOffset=len(packed),byteLength=len(chunk));packed.extend(chunk)
    doc['buffers'][0]['byteLength']=len(packed)
    packed.extend(bytes(-len(packed)%4));hdr=json.dumps(doc,separators=(',',':')).encode()
    hdr+=b' '*(-len(hdr)%4)
    (directory/'falconfp.glb').write_bytes(struct.pack('<4sIIII',b'glTF',2,len(hdr)+len(packed)+28,len(hdr),0x4e4f534a)+hdr+struct.pack('<I4s',len(packed),b'BIN\0')+packed)
    bpy.context.preferences.filepaths.save_version=0
    bpy.ops.wm.save_as_mainfile(filepath=str(directory/'falconfp.blend'),compress=True)
    print('Inset UV corners in runtime stream:',changed)


if __name__=='__main__':
    apply(Path(sys.argv[-1]))
