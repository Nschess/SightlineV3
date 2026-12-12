"""Material-only variant. Run on the approved West-drying-gallery.blend."""
from pathlib import Path
import bpy
from mathutils import Vector

folder = Path(bpy.data.filepath).parent
scene = bpy.context.scene


def signature():
    return [(o.name, tuple(o.matrix_world), tuple(v.co.copy() for v in o.data.vertices)
             if o.type == 'MESH' else None) for o in scene.objects]


def surface(mat, tones, stretch, rough, relief, distortion=0):
    tree = mat.node_tree
    n, link = tree.nodes, tree.links.new
    n.clear()
    output = n.new('ShaderNodeOutputMaterial')
    shader = n.new('ShaderNodeBsdfPrincipled')
    link(shader.outputs[0], output.inputs['Surface'])
    shader.inputs['Roughness'].default_value = rough
    coord = n.new('ShaderNodeTexCoord')
    scale = n.new('ShaderNodeVectorMath')
    scale.operation = 'MULTIPLY'
    link(coord.outputs['Object'], scale.inputs[0])
    scale.inputs[1].default_value = stretch
    grain = n.new('ShaderNodeTexNoise')
    link(scale.outputs[0], grain.inputs[0])
    grain.inputs['Scale'].default_value = 1
    grain.inputs['Detail'].default_value = 2.2
    grain.inputs['Distortion'].default_value = distortion
    ramp = n.new('ShaderNodeValToRGB')
    ramp.color_ramp.elements.remove(ramp.color_ramp.elements[1])
    for i, (position, color) in enumerate(tones):
        stop = ramp.color_ramp.elements[0] if i == 0 else ramp.color_ramp.elements.new(position)
        stop.position = position
        stop.color = (*color, 1)
    link(grain.outputs['Fac'], ramp.inputs[0])
    link(ramp.outputs[0], shader.inputs['Base Color'])
    bump = n.new('ShaderNodeBump')
    bump.inputs['Strength'].default_value = .16
    bump.inputs['Distance'].default_value = relief
    link(grain.outputs['Fac'], bump.inputs['Height'])
    link(bump.outputs[0], shader.inputs['Normal'])
    mat.asset_mark()
    return shader


before = signature()
# Blend warm and mineral-grey faces within each firing family.
for i, base in enumerate([(.285,.112,.070),(.34,.14,.086),(.37,.161,.099),
                           (.41,.179,.111),(.34,.142,.10)]):
    mat = bpy.data.materials['Pressed clay %d' % i]
    surface(mat,[(.24,(base[0]*.66,base[1]*.70,base[2]*.82)),(.50,base),
                 (.77,(base[0]*1.22,base[1]*1.42,base[2]*1.54))],
            (9,9,16),.88,.0014,.27)
surface(bpy.data.materials['Lime pointing'],
        [(.22,(.24,.215,.18)),(.78,(.54,.48,.375))],(30,30,32),.96,.0013)

oak = bpy.data.materials['Oiled structural oak']
by_axis = []
for axis, name in enumerate('XYZ'):
    mat = oak.copy()
    mat.name = 'Sawn oak | length along ' + name
    stretch = [73,73,73]
    stretch[axis] = 1.2
    surface(mat,[(.20,(.089,.049,.024)),(.37,(.155,.090,.047)),
                 (.50,(.275,.174,.091)),(.65,(.205,.119,.056)),(.81,(.37,.245,.14))],
            stretch,.74,.0016,.47)
    by_axis.append(mat)
for obj in scene.objects:
    if obj.type != 'MESH' or obj.active_material != oak:
        continue
    corners = [Vector(p) for p in obj.bound_box]
    lengths = [max(p[i] for p in corners)-min(p[i] for p in corners) for i in range(3)]
    obj.active_material = by_axis[lengths.index(max(lengths))]

for i, k in enumerate([.83,.94,1.05,1.13]):
    m = bpy.data.materials['Fired roof tile %d' % i]
    surface(m,[(.22,(.20*k,.063*k,.038*k)),(.53,(.33*k,.108*k,.052*k)),
               (.8,(.39*k,.16*k,.085*k))],(5,9,5),.54,.0014)
zinc = surface(bpy.data.materials['Patinated zinc'],
               [(.24,(.18,.212,.221)),(.76,(.32,.36,.358))],(6,4,8),.46,.0009)
zinc.inputs['Metallic'].default_value = .72

assert before == signature()
bpy.context.preferences.filepaths.save_version = 0
scene.render.filepath = '//../../docs/art-direction/stage9/drying-gallery/materials.png'
bpy.ops.wm.save_as_mainfile(filepath=str(folder/'West-drying-gallery-materials.blend'),compress=True)
bpy.ops.render.render(write_still=True)
