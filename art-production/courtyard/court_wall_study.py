"""Author the player-facing base of the dispatch works in its existing Blender scene."""
import math
from pathlib import Path

import bpy
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

scene = bpy.context.scene
source = Path(bpy.data.filepath)
assert source.name == 'Tileworks-dispatch-court.blend'
scene_collection = bpy.data.collections.new('06 | Court-facing works base')
scene.collection.children.link(scene_collection)
north = bpy.data.objects['Boundary North']
west = bpy.data.objects['Boundary West']
layout = bpy.data.collections['01 | Production layout in metres']
camera = scene.camera
assert camera.name == 'East gate' and camera.data.lens == 18
assert abs(camera.location.z - 1.68) < .0001
materials = bpy.data.materials
brick = materials['Tileworks backing masonry']
clay = materials['Pressed clay 1']
stone = materials['Buff cast sill']
oak = materials['Sawn oak | length along Z']
iron = materials['Painted iron']
zinc = materials['Patinated zinc']

def reference():
    return {o.name: (tuple(o.matrix_world), tuple(tuple(v.co) for v in o.data.vertices))
            for o in layout.objects}

before = reference()
# Local architectural coordinates are bay station, depth into the original boundary, height.
def world(side, station, depth, height):
    return (station, 40+depth, height) if side == 'N' else (-30-depth, station, height)


def extrude(side, name, outline, d0, d1, mat):
    count = len(outline)
    vertices = [world(side, u, d, z) for d in (d0, d1) for u,z in outline]
    faces = [tuple(range(count)), tuple(reversed(range(count,2*count)))]
    faces.extend((i,count+i,count+(i+1)%count,(i+1)%count) for i in range(count))
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    mesh.materials.append(mat)
    obj = bpy.data.objects.new(name, mesh)
    scene_collection.objects.link(obj)
    return obj


def band(side, name, a, b, low, high, d0, d1, mat):
    return extrude(side, name, [(a,low),(b,low),(b,high),(a,high)], d0,d1,mat)


def original_stone(side, a, b, start, stop):
    # Preserve the original atlas phase on the portions of each boundary outside the works.
    original = north if side == 'N' else west
    obj = band(side,'Existing yard wall',a,b,0,6,0,1,original.active_material)
    uv = obj.data.uv_layers.new()
    for p in obj.data.polygons:
        for li in p.loop_indices:
            v = obj.data.vertices[obj.data.loops[li].vertex_index].co
            pos = v.x if side=='N' else -v.y
            u = (pos-start)/(stop-start)*round((stop-start)/7.4)
            depth = v.y-40 if side=='N' else -30-v.x
            uv.data[li].uv = (u,1-depth if abs(p.normal.z)>.5 else v.z/6)


def solid_base(side, a, b):
    # Full-height opaque spine. Buttresses, masonry reveals and hatches occupy its yard side.
    band(side,'Continuous solid backing',a,b,0,6,.64,1,brick)
    band(side,'Impact plinth',a,b,0,.57,0,.65,brick)
    band(side,'Stone plinth weathering',a,b,.57,.68,.015,.65,stone)
    band(side,'Head course',a,b,5.67,5.87,.10,.65,brick)
    band(side,'Coping',a,b,5.87,6,.022,.65,stone)


def pier(side, u, width):
    a,b = u-width/2,u+width/2
    band(side,'Pier foot',a-.085,b+.085,.68,1.03,0,.65,clay)
    band(side,'Load-bearing pilaster',a,b,1.03,5.49,.035,.65,brick)
    band(side,'Corbel lower step',a-.06,b+.06,5.49,5.60,.025,.65,clay)
    band(side,'Corbel bearing',a-.12,b+.12,5.60,5.67,.01,.65,stone)


def shutter(side, center, width, low, high):
    # Two permanently closed boarded leaves set up on a masonry loading sill.
    count = 14
    for i in range(count):
        a = center + width*(i/count-.5)
        b = a+width/count
        band(side,'Recessed oak shutter',a+.007,b-.007,low,high,.49+.009*(i%3),.62,oak)
    for sign in (-1,1):
        cx = center+sign*width/4
        for z in (low+.20,high-.22):
            band(side,'Shutter ledge',cx-width*.245,cx+width*.245,z,z+.10,.425,.51,iron)
        lo,hi=low+.30,high-.22
        x0,x1=sorted((cx-width*.22,cx+width*.22))
        profile=[(x0,lo),(x0+.14,lo),(x1,hi),(x1-.14,hi)]
        if sign>0:
            profile=[(2*cx-u,z) for u,z in reversed(profile)]
        extrude(side,'Shutter brace',profile,.438,.51,oak)
    band(side,'Closed meeting stile',center-.043,center+.043,low,high,.425,.51,iron)
    band(side,'Receiving sill',center-width/2-.09,center+width/2+.09,low-.14,low,.16,.65,stone)


def hall_bay(i):
    side = 'N'
    u = -28.8+(i+.5)*4.8
    half, spring, rise = 1.81,3.19,.73
    def arch(theta,ring):
        return u+(half+ring)*math.cos(theta),spring+(rise+ring)*math.sin(theta)
    for j in range(13):
        lo,hi=math.pi*j/13,math.pi*(j+1)/13
        a,b=arch(hi,.28),arch(lo,.28)
        extrude(side,'Arch spandrel',[a,b,(b[0],5.67),(a[0],5.67)],.195,.645,brick)
        # Fine recessed mortar joints separate load-bearing wedge stones.
        t0,t1=lo+.002,hi-.002
        extrude(side,'Segmental spring arch',[arch(t1,0),arch(t0,0),arch(t0,.28),arch(t1,.28)],
                .082 if j==6 else .105,.64,stone if j==6 else clay)
    for s in (-1,1):
        ends=sorted((u+s*half,u+s*2.4))
        band(side,'Arched bay jamb',*ends,.68,spring,.16,.65,brick)
        outer=sorted((u+s*(half+.28),u+s*2.4))
        band(side,'Arch haunch',*outer,spring,5.67,.195,.65,brick)
        starts=sorted((u+s*(half-.045),u+s*(half+.34)))
        band(side,'Spring bearing',*starts,spring-.14,spring,.09,.64,stone)
    if i in (1,4,5):
        shutter(side,u,2*half,1.16,spring-.035)
        band(side,'Loading apron masonry',u-half,u+half,.68,1.02,.265,.65,brick)
        band(side,'Shutter lintel',u-half,u+half,spring-.035,spring+.09,.27,.64,oak)
    else:
        band(side,'Infilled blind arch',u-half,u+half,.68,spring,.49,.65,brick)


def packed_bay(u, width, closed):
    side='N'
    a,b=u-width/2,u+width/2
    band(side,'Dock breast wall',a,b,.68,1.22,.18,.65,brick)
    band(side,'Dock sill',a,b,1.22,1.37,.07,.65,stone)
    if closed:
        shutter(side,u,width-.76,1.51,3.54)
        for lo,hi in ((a,a+.38),(b-.38,b)):
            band(side,'Receiving jamb',lo,hi,1.37,4.04,.20,.65,brick)
        band(side,'Blind transom',a+.38,b-.38,3.54,4.04,.38,.65,brick)
    else:
        band(side,'Solid packing bay',a,b,1.37,4.04,.39,.65,brick)
    band(side,'Dispatch head beam',a,b,4.04,4.31,.09,.65,materials['Sawn oak | length along X'])
    band(side,'Packing floor masonry',a,b,4.31,5.67,.235,.65,brick)


north.hide_viewport=north.hide_render=True
west.hide_viewport=west.hide_render=True
original_stone('N',-31,-30,-31,31)
original_stone('N',23.65,31,-31,31)
original_stone('W',-41,30.78,-41,41)
original_stone('W',40,41,-41,41)

solid_base('N',-30,23.65)
band('N','Corner return',-30,-28.8,.68,5.67,.145,.65,brick)
for i in range(7):
    hall_bay(i)
for i in range(8):
    pier('N',-28.8+i*4.8,.50)
dock_pitch=(23.2-4.8-.48)/4
for i in range(4):
    packed_bay(5.04+(i+.5)*dock_pitch,dock_pitch,i in (1,2))
for i in range(1,5):
    pier('N',5.04+i*dock_pitch,.44)
band('N','East masonry return',22.96,23.65,.68,5.67,.13,.65,brick)

# Return the treatment under the actual drying loft. Reuse its adjustable timber-and-zinc light.
solid_base('W',30.78,40)
lights=bpy.data.collections['03 Double ventilation light']
for i in range(3):
    a=30.78+i*3.24
    b=min(a+3.24,40)
    u=(a+b)/2
    half=1.34 if i<2 else .99
    for left,right in [(a,u-half),(u+half,b)]:
        band('W','Loft vent jamb',left,right,.68,5.67,.12,.65,brick)
    band('W','Loft masonry breast',u-half,u+half,.68,2.36,.25,.65,brick)
    band('W','Loft vent sill',u-half,u+half,2.36,2.47,.08,.65,stone)
    band('W','Loft head masonry',u-half,u+half,4.64,5.67,.19,.65,brick)
    vent=bpy.data.objects.new('Gallery ventilation light / backed',None)
    scene_collection.objects.link(vent)
    vent.instance_type='COLLECTION'
    vent.instance_collection=lights
    vent.location=world('W',u,.39,1.63)
    vent.rotation_euler.z=math.pi/2
    vent.scale.x=half/1.34
# Bridge the exterior setbacks below the six-metre cap, down to the existing building footprints.
band('N','Hall wall head flashing',-28.8,4.8,5.81,5.88,.65,1.85,zinc)
band('W','Store wall head flashing',30.83,40,5.81,5.88,.65,2.42,zinc)

bpy.context.view_layer.update()
assert before==reference()
# Check evaluated instance transforms as well as the directly authored pieces.
deps=bpy.context.evaluated_depsgraph_get()
layout_names={o.name for o in scene_collection.objects}
vertices,polys=[],[]
for inst in deps.object_instances:
    o=inst.object
    direct=o.original.name in layout_names
    nested=inst.is_instance and inst.parent and inst.parent.original.name in layout_names
    if o.type!='MESH' or not (direct or nested):
        continue
    mesh=o.to_mesh()
    offset=len(vertices)
    points=[inst.matrix_world @ v.co for v in mesh.vertices]
    assert all((v.x<=-30+.00001 or v.y>=40-.00001) and -.00001<=v.z<=6.00001 for v in points),o.name
    vertices.extend(points)
    polys.extend([offset+i for i in p.vertices] for p in mesh.polygons)
    o.to_mesh_clear()
tree=BVHTree.FromPolygons(vertices,polys)
tested=0
for side,extent in [('N',31),('W',41)]:
    for i in range(2*extent*4):
        u=-extent+(i+.5)/4
        for z in (.05,.55,1.05,1.68,2.5,3.59,4.68,5.94):
            origin=world(side,u,-.5,z)
            hit=tree.ray_cast(origin,(0,1,0) if side=='N' else (-1,0,0),1.51)[0]
            assert hit is not None,(side,u,z)
            tested+=1

print(f'Checked {tested} cross-wall rays, all 25 layout objects, and evaluated envelope bounds.')
bpy.context.preferences.filepaths.save_version=0
scene.render.filepath='//../../docs/art-direction/stage9/dispatch-court/east-ground-level.png'
bpy.ops.wm.save_as_mainfile(filepath=str(source.with_name('Tileworks-court-wall-study.blend')),compress=True)
bpy.ops.render.render(write_still=True)
