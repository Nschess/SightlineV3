"""Finish only the untreated wall envelopes in the retained Blender pavement study."""
import math
from pathlib import Path
import sys
import bpy
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree

scene = bpy.context.scene
source = Path(bpy.data.filepath)
assert source.name == 'Tileworks-court-pavement.blend'
layout = bpy.data.collections['01 | Production layout in metres']
works = bpy.data.collections['06 | Court-facing works base']
material = bpy.data.materials
brick = material['Tileworks backing masonry']
clay = material['Pressed clay 1']
stone = material['Buff cast sill']
iron = material['Painted iron']
zinc = material['Patinated zinc']
oak = material['Sawn oak | length along X']
vent = bpy.data.collections['03 Double ventilation light']
legacy = material['Courtyard / stone']
floor = bpy.data.objects['Playable paving']


def bounds(obj):
    points = [obj.matrix_world @ Vector(p) for p in obj.bound_box]
    return tuple(min(p[i] for p in points) for i in range(3)), tuple(max(p[i] for p in points) for i in range(3))


def protected_layout():
    return {o.name:(tuple(o.matrix_world), tuple(tuple(v.co) for v in o.data.vertices),
                    tuple(s.material.name for s in o.material_slots)) for o in layout.objects}


baseline = protected_layout()
old = [o for o in scene.objects if not o.hide_render and o.type=='MESH' and o.active_material==legacy]
interior = [o for o in old if o.name.startswith('Cover')]
assert {o.name for o in interior} == {'Cover %02d'%i for i in (0,1,3,4,18,19)}
assert len(old)==12 and floor.active_material.name=='Tileworks | dispatch pavement'
for o in old:
    o.hide_render=o.hide_viewport=True

# Link the approved shutter and arch meshes into reusable collections with bay-centred origins.
def bay_part(name, center, prefixes):
    coll=bpy.data.collections.new(name)
    coll.instance_offset=(center,40,0)
    for o in works.objects:
        if o.type!='MESH' or o.name.split('.')[0] not in prefixes:
            continue
        lo,hi=bounds(o)
        if abs((lo[0]+hi[0])/2-center)<2.2:
            coll.objects.link(o)
    assert len(coll.objects)>10
    return coll


shutter=bay_part('Packing shutter / linked leaves',11.76,
                 {'Recessed oak shutter','Shutter ledge','Shutter brace','Closed meeting stile'})
arch=bay_part('Dispatch arch / linked voussoirs',-26.4,{'Segmental spring arch','Spring bearing'})

root=bpy.data.collections.new('07 | Courtyard wall coverage')
scene.collection.children.link(root)
regions={}

def region(name):
    c=bpy.data.collections.new(name)
    root.children.link(c)
    regions[name]=c
    return c


# Station increases clockwise around the yard; positive depth stays inside the old wall.
frames={'N':((0,40,0),0),'W':((-30,0,0),math.pi/2),
        'S':((0,-40,0),math.pi),'E':((30,0,0),-math.pi/2)}
def frame(side):
    origin,angle=frames[side]
    return Matrix.Translation(Vector(origin)) @ Matrix.Rotation(angle,4,'Z')


def block(c,name,T,u0,u1,d0,d1,z0,z1,mat):
    assert u1>u0 and d1>d0 and z1>z0
    pts=[T @ Vector((u,d,z)) for z in (z0,z1) for u,d in
         ((u0,d0),(u1,d0),(u1,d1),(u0,d1))]
    mesh=bpy.data.meshes.new(name)
    mesh.from_pydata(pts,[],[(0,3,2,1),(4,5,6,7),(0,1,5,4),
                             (1,2,6,5),(2,3,7,6),(3,0,4,7)])
    mesh.materials.append(mat)
    ob=bpy.data.objects.new(name,mesh)
    c.objects.link(ob)
    return ob


def instance(c,name,kit,T,u,d,z,scale=(1,1,1)):
    ob=bpy.data.objects.new(name,None)
    c.objects.link(ob)
    ob.instance_type='COLLECTION'
    ob.instance_collection=kit
    ob.empty_display_size=.12
    ob.matrix_world=T @ Matrix.Translation((u,d,z)) @ Matrix.Diagonal(Vector((*scale,1)))


def run(side,a,b,design,widths):
    c=region(design)
    T=frame(side)
    def layer(label,start,end,lo,hi,near,far,mat):
        return block(c,label,T,start,end,near,far,lo,hi,mat)
    assert abs(sum(w for w,_ in widths)-(b-a))<.001
    # Stepped courses maintain one datum around the buildings and across all four corner returns.
    layer('Opaque boundary core',a,b,0,6,.76,1,brick)
    layer('Impact plinth',a,b,0,.57,0,.76,brick)
    layer('Plinth weathering',a,b,.57,.68,.015,.76,stone)
    layer('Corbel table',a,b,5.67,5.87,.10,.76,brick)
    layer('Weathered coping',a,b,5.87,6,.022,.76,stone)
    start=a
    for width,kind in widths:
        end=start+width
        u=(start+end)/2
        if kind=='air':
            # The drying ranges use the actual paired gallery lights; leave opaque masonry behind.
            count=2 if width>8 else 1
            centers=[u] if count==1 else [u-1.54,u+1.54]
            edge=start
            for mid in centers:
                layer('Vent jamb',edge,mid-1.34,.68,5.67,.29,.77,brick)
                layer('High breast',mid-1.34,mid+1.34,.68,2.55,.28,.77,brick)
                layer('Stone vent stool',mid-1.39,mid+1.39,2.55,2.69,.15,.77,stone)
                layer('Vent lintel',mid-1.34,mid+1.34,4.82,5.67,.25,.77,brick)
                instance(c,'Backed gallery lights',vent,T,mid,.47,1.82)
                edge=mid+1.34
            layer('Vent jamb',edge,end,.68,5.67,.29,.77,brick)
        elif kind in ('dock','carriage'):
            carriage=kind=='carriage'
            xs,zs,dz=(1.43,1.93,-2.70) if carriage else (1.,1.,0.)
            half=1.86*xs
            top=3.54*zs+dz
            instance(c,'Closed double leaves',shutter,T,u,0,dz,(xs,1,zs))
            for left,right in [(start,u-half),(u+half,end)]:
                layer('Receiving bay masonry',left,right,.68,5.67,.27,.77,brick)
            if carriage:
                # The plinth steps behind this sealed leaf at its foot; a low stone curb stays solid.
                instance(c,'Original segmental head',arch,T,u,0,.02,(1.50,1,1.29))
                layer('Carriage head infill',u-half,u+half,4.16,5.67,.70,.77,brick)
            else:
                layer('Dock breast',u-half,u+half,.68,1.37,.26,.77,brick)
                layer('Loading sill',u-half-.08,u+half+.08,1.37,1.51,.12,.77,stone)
                layer('Head masonry',u-half,u+half,top,5.67,.36,.77,brick)
                layer('Timber lintel',u-half-.14,u+half+.14,top,top+.24,.13,.37,oak)
        elif kind=='binding':
            layer('Panel backing',start,end,.68,5.67,.38,.77,brick)
            layer('Tile string course',start,end,2.72,2.91,.18,.39,clay)
            layer('Upper flush brick field',start,end,3.03,5.38,.27,.39,brick)
        else:
            layer('Brick enclosure',start,end,.68,5.67,.30,.77,brick)
        # Individual loads are expressed at the station lines. The long faces stay quiet.
        for p in ([start,end] if end>=b-.001 else [start]):
            l,r=max(a,p-.30),min(b,p+.30)
            layer('Pier heel',l,r,.68,1.12,.01,.76,clay)
            layer('Pier shaft',l,r,1.12,5.38,.05,.76,brick)
            layer('Pier capital',max(a,l-.075),min(b,r+.075),5.38,5.67,.025,.76,clay)
        start=end


run('N',23.65,30,'North packing return',[(6.35,'binding')])
run('W',-40,30.78,'West drying ranges',[(9,'binding'),(7,'air'),(9,'solid'),
    (10,'air'),(8,'binding'),(8,'solid'),(10,'air'),(9.78,'air')])
run('E',-40,40,'East receiving and storage',[(7,'binding'),(8,'dock'),(8,'dock'),
    (7,'solid'),(10,'binding'),(8,'air'),(8,'solid'),(9,'binding'),(7,'air'),(8,'solid')])
run('S',-30,30,'South carriage and yard enclosure',[(7,'solid'),(8,'binding'),
    (8,'air'),(11,'carriage'),(9,'solid'),(9,'air'),(8,'binding')])

corners=region('Four bonded corner returns')
I=Matrix.Identity(4)
for x in [-31,30]:
    for y in [-41,40]:
        block(corners,'Solid corner quoin',I,x,x+1,y,y+1,0,5.87,brick)
        block(corners,'Corner coping',I,x,x+1,y,y+1,5.87,6,stone)

# Freestanding walls need a finished rear, end cheeks and a solid cap on the original silhouette.
for o in interior:
    lo,hi=bounds(o)
    lx,ly=hi[0]-lo[0],hi[1]-lo[1]
    L,D,H=max(lx,ly),min(lx,ly),hi[2]
    T=Matrix.Translation(Vector(((lo[0]+hi[0])/2,(lo[1]+hi[1])/2,0)))
    if ly>lx:
        T=T @ Matrix.Rotation(math.pi/2,4,'Z')
    c=region(o.name+' | two-sided interior masonry')
    def piece(name,u0,u1,d0,d1,z0,z1,mat):
        return block(c,name,T,u0,u1,d0,d1,z0,z1,mat)
    l,r=-L/2,L/2
    front,back=-D/2,D/2
    piece('Footing',l,r,front,back,0,.38,brick)
    piece('Foundation course',l,r,front+.015,back-.015,.38,.49,stone)
    # Terminal piers own the exposed end faces. Terminate the spine at their inner faces.
    piece('Solid bonded spine',l+.32,r-.32,front+.17,back-.17,.49,H-.20,brick)
    piece('Continuous saddle cap',l,r,front,back,H-.20,H,stone)
    for j in range(1+round(L/5)):
        mid=l+L*j/round(L/5)
        piece('Two-sided bearing',max(l,mid-.32),min(r,mid+.32),front,back,.49,H-.20,
              brick if j in (0,round(L/5)) else clay)
    if L>8:
        for sign in [-1,1]:
            outer=sign*(D/2-.05)
            inner=sign*(D/2-.169)
            for z in ([1.13,H-.86] if L<14 else [H-.85]):
                piece('Bond beam',l+.32,r-.32,min(outer,inner),max(outer,inner),z,z+.15,brick)
    else:
        # Backed zinc ventilation panels give the short flank walls their own profile.
        for sign in [-1,1]:
            for j in range(4):
                z=H-1.22+j*.16
                d=sign*(D/2-.12)
                piece('Raised zinc louvre',l+.52,r-.52,d-.055,d+.055,z,z+.10,zinc)

bpy.context.view_layer.update()
assert baseline==protected_layout()
assert not any(o.type=='MESH' and o.active_material==legacy and not o.hide_render for o in scene.objects)
assert all(o.hide_render for o in interior)
# Check the visible opaque scene, plus per-region containment against original envelopes.
def bvh(collections, envelope=None):
    members={o.name for c in collections for o in c.objects}
    verts,faces=[],[]
    for inst in bpy.context.evaluated_depsgraph_get().object_instances:
        obj=inst.object
        belong=(not inst.is_instance and obj.original.name in members) or (
            inst.is_instance and inst.parent and inst.parent.original.name in members)
        if obj.type!='MESH' or not belong or obj.hide_render:
            continue
        mesh=obj.to_mesh()
        pts=[inst.matrix_world @ v.co for v in mesh.vertices]
        if envelope:
            assert all(envelope(p) for p in pts),(obj.name,'out of bounds')
        base=len(verts)
        verts.extend(pts)
        faces.extend([base+i for i in p.vertices] for p in mesh.polygons)
        obj.to_mesh_clear()
    assert faces
    return BVHTree.FromPolygons(verts,faces)


perim=[c for c in root.children if not c.name.startswith('Cover')]
def in_perimeter(p):
    return (abs(p.x)>=29.9999 or abs(p.y)>=39.9999) and abs(p.x)<=31.0001 and abs(p.y)<=41.0001 and -.0001<=p.z<=6.0001
bvh(perim,in_perimeter)
tree=bvh(perim+[works])
count=0
for side,extent in [('N',30),('S',30),('E',40),('W',40)]:
    T=frame(side)
    for i in range(2*extent*4):
        u=-extent+(i+.5)/4
        for z in (.05,.6,1.68,3.4,5.96):
            origin=T @ Vector((u,-.5,z))
            direction=T.to_3x3() @ Vector((0,1,0))
            assert tree.ray_cast(origin,direction,1.51)[0] is not None,(side,u,z)
            count+=1
for sx in [-1,1]:
    for sy in [-1,1]:
        for z in (.1,1.68,5.96):
            assert tree.ray_cast((29*sx,39*sy,z),Vector((sx,sy,0)).normalized(),3)[0] is not None
for o in interior:
    lo,hi=bounds(o)
    def contains(p):
        return all(lo[i]-.0001<=p[i]<=hi[i]+.0001 for i in range(3))
    check=bvh([regions[o.name+' | two-sided interior masonry']],contains)
    for axis in (0,1):
        for sign in (-1,1):
            for fraction in (.03,.27,.5,.73,.97):
                origin=Vector((0,0,1.68))
                origin[axis]=(lo[axis]-.2 if sign==1 else hi[axis]+.2)
                j=1-axis
                origin[j]=lo[j]+fraction*(hi[j]-lo[j])
                direction=Vector((0,0,0))
                direction[axis]=sign
                assert check.ray_cast(origin,direction,.401)[0] is not None,(o.name,axis,sign)
print('CHECKED',count,'perimeter samples, 12 diagonal corner samples and 120 interior face/end samples.')

# Four corners expose adjacent returns. Two additional route views cover inside faces and end caps.
cameras=[
 ('North - dispatch to east receiving',(10,18.2),(24.5,40,3.9)),
 ('East - packing to south enclosure',(13.7,-19.6),(29,-32,3.3)),
 ('South - carriage court to west return',(-5,-20),(-10,-40,3.3)),
 ('West - drying range to north loft',(-17,18.5),(-30,32,4.2)),
 ('Mid lane - firebreak and flank screen',(-4,-14),(-16,3,2.7)),
 ('North split - gate cheeks and returns',(0,6.2),(0,17,2.6))]
review=region('Review viewpoints')
for name,eye,target in cameras:
    data=bpy.data.cameras.new(name)
    data.lens=19
    cam=bpy.data.objects.new(name,data)
    review.objects.link(cam)
    cam.location=(*eye,1.68)
    cam.rotation_euler=(Vector(target)-cam.location).to_track_quat('-Z','Y').to_euler()
    for o in layout.objects:
        if o.type=='MESH' and o!=floor:
            lo,hi=bounds(o)
            assert not all(lo[i]<cam.location[i]<hi[i] for i in range(3)),name
scene.camera=bpy.data.objects[cameras[0][0]]
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(source.with_name('Tileworks-complete-court.blend')),compress=True)
out=Path(sys.argv[sys.argv.index('--')+1])
out.mkdir(parents=True,exist_ok=True)
scene.render.resolution_x,scene.render.resolution_y=896,504
scene.cycles.samples=4
for i,(name,_,_) in enumerate(cameras):
    requested=sys.argv[sys.argv.index('--')+2:]
    if requested and str(i) not in requested:
        continue
    scene.camera=bpy.data.objects[name]
    scene.render.filepath=str((out/f'wall-{i}.png').resolve())
    bpy.ops.render.render(write_still=True)
