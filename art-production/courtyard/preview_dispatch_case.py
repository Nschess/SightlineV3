"""Run on Tileworks-complete-court.blend. Writes matched PNGs into the directory after --."""
from pathlib import Path
import math
import sys

import bpy
from bpy_extras.object_utils import world_to_camera_view
from mathutils import Vector
from mathutils.bvhtree import BVHTree

scene = bpy.context.scene
source = Path(bpy.data.filepath)
assert source.name == 'Tileworks-complete-court.blend'
out = Path(sys.argv[sys.argv.index('--') + 1]).resolve()
out.mkdir(parents=True, exist_ok=True)
# With --metal, use the west-lane steel cover. Default reproduces the approved wooden case.
if '--metal' in sys.argv:
    target_name, prefix = 'Cover 16', 'container'
    library, collection_name = 'Ceramic-return-bin.blend', 'Tileworks | ceramic return bin 16'
    center = Vector((-21, -20, 0))
    eye_position, aim = (-18.15, -24.45, 1.65), (-21.30, -19.95, 1.19)
    expected = ((-22.5, -21.5, 0), (-19.5, -18.5, 2))
else:
    target_name, prefix = 'Cover 13', 'case'
    library, collection_name = 'Dispatch-packing-case.blend', 'Tileworks • dispatch packing case 04'
    center = Vector((-6, -28, 0))
    eye_position, aim = (-3.95, -31.20, 1.65), (-6.2, -27.85, 1.04)
    expected = ((-8, -28.5, 0), (-4, -27.5, 1.2))
legacy = bpy.data.objects[target_name]
camera_data = bpy.data.cameras.new('Player eye')
camera_data.sensor_fit = 'VERTICAL'
camera_data.lens = camera_data.sensor_height / (2 * math.tan(math.radians(66) / 2))
camera = bpy.data.objects.new('Player eye', camera_data)
scene.collection.objects.link(camera)
camera.location = eye_position
camera.rotation_euler = (Vector(aim) - camera.location).to_track_quat('-Z', 'Y').to_euler()
scene.camera = camera
scene.render.resolution_x, scene.render.resolution_y = 1280, 720
scene.render.resolution_percentage = 100
scene.cycles.samples = 5
scene.cycles.seed = 13
scene.render.image_settings.file_format = 'PNG'

def render(name):
    scene.render.filepath = str(out / name)
    bpy.ops.render.render(write_still=True)

def surface(objects, offset):
    vertices, faces = [], []
    graph = bpy.context.evaluated_depsgraph_get()
    for obj in objects:
        evaluated = obj.evaluated_get(graph)
        mesh = evaluated.to_mesh()
        base = len(vertices)
        vertices.extend(evaluated.matrix_world @ p.co + offset for p in mesh.vertices)
        mesh.calc_loop_triangles()
        faces.extend(tuple(base+i for i in tri.vertices) for tri in mesh.loop_triangles)
        evaluated.to_mesh_clear()
    return vertices, faces, BVHTree.FromPolygons(vertices, faces, all_triangles=True)

def bounds(vertices):
    return tuple(tuple(round(fn(v[i] for v in vertices), 5) for i in range(3)) for fn in (min, max))

before, _, original = surface([legacy], Vector((0, 0, 0)))
assert bounds(before) == expected
if '--check-only' not in sys.argv and ('--reuse-before' not in sys.argv or not (out / f'{prefix}-before.png').is_file()):
    render(f'{prefix}-before.png')
asset_file = source.with_name(library)
with bpy.data.libraries.load(str(asset_file), link=True) as (available, load):
    load.collections = [collection_name]
case = load.collections[0]
anchor = bpy.data.objects.new('Preview only · ' + target_name, None)
scene.collection.objects.link(anchor)
anchor.instance_type = 'COLLECTION'
anchor.instance_collection = case
anchor.location = center
legacy.hide_render = True
bpy.context.view_layer.update()
vertices, faces, model = surface(case.objects, center)
assert bounds(vertices) == bounds(before), (bounds(vertices), bounds(before))
assert all(n.image.packed_file for o in case.objects for mat in o.data.materials
           for n in mat.node_tree.nodes if n.type == 'TEX_IMAGE')
# Compare the opaque outline at actual pixel centres across the complete projected box.
W,H = scene.render.resolution_x, scene.render.resolution_y
screen = [world_to_camera_view(scene, camera, p) for p in before]
frame = camera.data.view_frame(scene=scene)
eye = camera.matrix_world.translation
rot = camera.matrix_world.to_3x3()
xmin, xmax = min(p.x for p in frame), max(p.x for p in frame)
ymin, ymax = min(p.y for p in frame), max(p.y for p in frame)
common = changed = 0
for y in range(max(0,int(min(p.y for p in screen)*H)-1), min(H,int(max(p.y for p in screen)*H)+2)):
    for x in range(max(0,int(min(p.x for p in screen)*W)-1), min(W,int(max(p.x for p in screen)*W)+2)):
        direction = rot @ Vector((xmin+(x+.5)/W*(xmax-xmin), ymin+(y+.5)/H*(ymax-ymin), frame[0].z))
        old = original.ray_cast(eye, direction)[0] is not None
        new = model.ray_cast(eye, direction)[0] is not None
        common += old and new
        changed += old != new
print(prefix, 'bounds', bounds(vertices), 'evaluated triangles', len(faces),
      'common silhouette pixels', common, 'changed silhouette pixels', changed, flush=True)
assert common > 0 and changed == 0, 'The cover outline changed at player eye height'
if '--check-only' not in sys.argv:
    render(f'{prefix}-after.png')
