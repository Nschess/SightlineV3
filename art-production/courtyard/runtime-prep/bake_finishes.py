"""Bake the approved procedural finishes as unlit base colour, tangent normals and surface response."""
from pathlib import Path
import bpy
import sys

FLOOR = 'Tileworks | dispatch pavement'
BOND = 'Tileworks backing masonry'
OAK = 'Sawn oak | length along X'
SWATCHES = ([f'Pressed clay {i}' for i in range(5)] + [f'Fired roof tile {i}' for i in range(4)]
            + ['Patinated zinc','Buff cast sill','Painted iron','Lime pointing','Dry biscuit ware',
               'Northlight / dusty wired glazing'])


def bake(directory):
    old = bpy.context.scene
    scene = bpy.data.scenes.new('Unlit material transfer')
    bpy.context.window.scene = scene
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 1
    scene.render.threads_mode = 'FIXED'
    scene.render.threads = 3
    scene.render.bake.margin = 2
    scene.view_settings.view_transform = 'Standard'
    scene.render.image_settings.color_mode = 'RGB'

    def sample(key, names, size, points, grid=1):
        verts, faces = [], []
        for i in range(len(names)):
            start=len(verts)
            verts.extend(points(i))
            faces.append(tuple(range(start,start+4)))
        mesh=bpy.data.meshes.new(key)
        mesh.from_pydata(verts,[],faces)
        uv=mesh.uv_layers.new()
        obj=bpy.data.objects.new(key,mesh)
        scene.collection.objects.link(obj)
        for i,name in enumerate(names):
            mat=bpy.data.materials[name].copy()
            mesh.materials.append(mat)
            p=mesh.polygons[i]
            p.material_index=i
            for li,(u,v) in zip(p.loop_indices,[(0,0),(1,0),(1,1),(0,1)]):
                uv.data[li].uv=((i%grid+u)/grid,(i//grid+v)/grid)
        bpy.context.view_layer.objects.active=obj
        obj.select_set(True)
        for kind in ('color','normal','response'):
            if kind=='response' and key in ('brick','oak'):
                continue
            res=(64 if key=='finish' else 128) if kind=='response' else size
            image=bpy.data.images.new(key+'-'+kind,res,res,alpha=False,is_data=kind!='color')
            for mat in mesh.materials:
                nodes=mat.node_tree.nodes
                wire=mat.node_tree.links.new
                shader=next(n for n in nodes if n.type=='BSDF_PRINCIPLED')
                output=next(n for n in nodes if n.type=='OUTPUT_MATERIAL')
                if kind=='normal':
                    wire(shader.outputs[0],output.inputs[0])
                else:
                    em=nodes.new('ShaderNodeEmission')
                    if kind=='color':
                        pin=shader.inputs['Base Color']
                        if pin.is_linked:
                            wire(pin.links[0].from_socket,em.inputs[0])
                        else:
                            em.inputs[0].default_value=pin.default_value
                    else:
                        pack=nodes.new('ShaderNodeCombineColor')
                        pack.inputs[0].default_value=1
                        for j,label in [(1,'Roughness'),(2,'Metallic')]:
                            pin=shader.inputs[label]
                            if pin.is_linked:
                                wire(pin.links[0].from_socket,pack.inputs[j])
                            else:
                                pack.inputs[j].default_value=pin.default_value
                        wire(pack.outputs[0],em.inputs[0])
                    wire(em.outputs[0],output.inputs[0])
                tex=nodes.new('ShaderNodeTexImage')
                tex.image=image
                nodes.active=tex
            bpy.ops.object.bake(type='NORMAL' if kind=='normal' else 'EMIT')
            # Image.save writes straight sRGB for base colour, linear bytes for data maps.
            image.file_format='PNG'
            image.filepath_raw=str(directory/(key+'-'+kind+'.png'))
            image.save()
            bpy.data.images.remove(image)
        bpy.data.objects.remove(obj,do_unlink=True)

    sample('ground',[FLOOR],2048,lambda i:[(-30,-40,0),(30,-40,0),(30,40,0),(-30,40,0)])
    sample('brick',[BOND],512,lambda i:[(0,0,0),(2.32,0,0),(2.32,0,1.504),(0,0,1.504)])
    sample('oak',[OAK],256,lambda i:[(0,0,0),(2,0,0),(2,.32,0),(0,.32,0)])
    sample('finish',SWATCHES,1024,lambda i:[(i,0,0),(i+.85,0,0),(i+.85,.85,0),(i,.85,0)],4)
    bpy.context.window.scene=old
    bpy.data.scenes.remove(scene)


if __name__=='__main__':
    scratch=Path(sys.argv[sys.argv.index('--')+1]).resolve()
    scratch.mkdir(parents=True,exist_ok=True)
    bake(scratch)
