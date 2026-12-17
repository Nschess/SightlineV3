"""Selective two-byte UV replacement on a reviewed form. No runtime geometry."""
import base64
import hashlib
import json
from pathlib import Path

import bpy

from weapon_atelier import encode_uv, position_key
from weapon_blender import bake_response


def project_layers(raw, batches, project):
    """Use the entry's own unwrap function, preserving all other layers."""
    if not batches or len(set(batches)) != len(batches):
        raise ValueError('Select unique finish batches')
    form = json.loads(raw)
    output = {'form':hashlib.sha256(raw).hexdigest(), 'uv':{}}
    for key in batches:
        drawn={}
        for obj in bpy.context.scene.objects:
            if obj.get("batch")!=key:
                continue
            mesh=obj.data
            if mesh.uv_layers.get('Ocular'):
                raise ValueError('Keep optical UVs separate')
            layer=mesh.uv_layers.new(name="Selective_finish")
            for loop in mesh.loops:
                pos=obj.matrix_world @ mesh.vertices[loop.vertex_index].co
                p=(pos.x,pos.z,-pos.y)
                uv=project(obj,p)
                encoded=encode_uv(uv)
                layer.data[loop.index].uv=uv
                if drawn.setdefault(position_key(p),encoded)!=encoded:
                    raise ValueError("Ambiguous projection at "+str(p))
        n,src=form[key]
        data=base64.b64decode(src)
        uv=b''.join(drawn[data[i*12:i*12+12]] for i in range(n))
        output["uv"][key]=base64.b64encode(uv).decode("ascii")
        print(key, n, "painted UVs", len(uv), "bytes")
    return (json.dumps(output, separators=(',', ':'))+'\n').encode('ascii')


def finish(weapon_id, out, batches, project):
    """Verify the open form before any bake. Save only to a new directory."""
    if not weapon_id.isalnum():
        raise ValueError('Invalid entry')
    here = Path(__file__).resolve().parents[1] / 'art-production' / weapon_id
    review = json.loads((here/'review/pending.json').read_bytes())
    scene = Path(bpy.data.filepath)
    if bpy.data.is_dirty or hashlib.sha256(scene.read_bytes()).hexdigest() != review['scene']:
        raise ValueError('Open the unchanged reviewed scene')
    raw = (here/'mesh.json').read_bytes()
    if hashlib.sha256(raw).hexdigest() != review['form']:
        raise ValueError('Reviewed mesh changed')
    out = Path(out).resolve()
    out.mkdir(exist_ok=False)
    (out/'form.json').write_bytes(raw)
    bpy.context.scene.render.threads_mode = 'FIXED'
    bpy.context.scene.render.threads = 2
    bake_response(weapon_id, out)  # calls the evidence and form verifier
    (out/'uv.json').write_bytes(project_layers(raw, batches, project))
    bpy.ops.wm.save_as_mainfile(filepath=str(out/(scene.stem+'_finish.blend')), compress=True, copy=True)
