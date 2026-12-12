"""Targeted aperture, silhouette, pavement and coverage checks against the retained master."""
from pathlib import Path
import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

scene=bpy.context.scene


def surface(imported):
    verts,faces=[],[]
    for inst in bpy.context.evaluated_depsgraph_get().object_instances:
        obj=inst.object
        if obj.type not in ('MESH','CURVE') or obj.hide_render: continue
        parent=inst.parent.original if inst.is_instance and inst.parent else obj.original
        if not imported and parent.users_collection[0].name.startswith('01 |') and parent.name!='Playable paving':
            continue
        mesh=obj.to_mesh()
        offset=len(verts)
        verts.extend(inst.matrix_world @ v.co for v in mesh.vertices)
        faces.extend([offset+i for i in p.vertices] for p in mesh.polygons)
        obj.to_mesh_clear()
    return BVHTree.FromPolygons(verts,faces)


shots=[]
for sx,sy,vertical in [(0,40,False),(0,-40,False),(-30,0,True),(30,0,True)]:
    for i in range(-39 if vertical else -29,40 if vertical else 30,2):
        for z in (.1,1.68,3.8,5.95):
            direction=Vector((sx,sy,0)).normalized()
            point=Vector((sx if vertical else i,i if vertical else sy,z))
            shots.append((point-1.5*direction,direction,3))
for n in (0,1,3,4,18,19):
    obj=bpy.data.objects[f'Cover {n:02d}']
    for axis in (0,1):
        for sign in (-1,1):
            pts=[obj.matrix_world @ Vector(p) for p in obj.bound_box]
            center=sum(pts,Vector())/8
            delta=(max(p[axis] for p in pts)-min(p[axis] for p in pts))*.5
            direction=Vector((0,0,0))
            direction[axis]=sign
            origin=center-(delta+.4)*direction
            origin.z=1.68
            shots.append((origin,direction,.8))
for name in ['North - dispatch to east receiving','East - packing to south enclosure',
             'South - carriage court to west return','West - drying range to north loft',
             'Mid lane - firebreak and flank screen','North split - gate cheeks and returns']:
    cam=bpy.data.objects[name]
    for i in range(-14,15):
        for j in range(-8,9):
            ray=cam.matrix_world.to_3x3() @ Vector((i*.055,j*.055,-1)).normalized()
            shots.append((cam.location.copy(),ray,180))


def distances(tree):
    return [tree.ray_cast(o,d,limit)[3] for o,d,limit in shots]


ref=distances(surface(False))
resource=Path(__file__).resolve().with_name('tileworks.glb')
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(resource))
got=distances(surface(True))
drift=[]
for i,(a,b) in enumerate(zip(ref,got)):
    assert (a is None)==(b is None),(i,a,b)
    if a is not None: drift.append(abs(a-b))
assert max(drift)<.002,max(drift)
print('TRANSFER:',len(shots),'rays;',len(drift),'hits; max difference',max(drift),'metres')
