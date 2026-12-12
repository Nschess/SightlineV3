"""Build the West gallery kit from its accepted material section in Blender background mode."""
from pathlib import Path
from math import pi
import random
import bpy
from mathutils import Matrix, Vector

scene = bpy.context.scene
folder = Path(bpy.data.filepath).parent
assert Path(bpy.data.filepath).stem == 'West-drying-gallery-materials'
source = list(scene.objects)
step = 3.24
stations = [step * (i - 1.5) for i in range(4)]
front, back = stations[0], stations[-1]
rng = random.Random(4101)


def family(o):
    return o.name.split('.')[0]


def center(o):
    return o.matrix_world @ (sum((Vector(p) for p in o.bound_box), Vector()) / 8)


def kit(name):
    c = bpy.data.collections.new(name)
    c.asset_mark()
    return c


def clone(coll, o, offset=(0, 0, 0)):
    obj = o.copy()
    coll.objects.link(obj)
    obj.matrix_world = Matrix.Translation(Vector(offset)) @ o.matrix_world
    return obj


def place(coll, xyz, heading=0):
    obj = bpy.data.objects.new(coll.name, None)
    assembly.objects.link(obj)
    obj.empty_display_size = .15
    obj.instance_type = 'COLLECTION'
    obj.instance_collection = coll
    obj.location = xyz
    obj.rotation_euler.z = heading
    return obj


def grouped_mesh(coll, original, groups, translation):
    # The approved masonry exporter emits one disconnected eight-vertex solid per brick.
    verts, polys = [], []
    for start in groups:
        idx = len(verts)
        verts.extend(v.co.copy() for v in original.data.vertices[start:start+8])
        for face in original.data.polygons[(start//8)*6:(start//8+1)*6]:
            polys.append([idx + i - start for i in face.vertices])
    if not verts:
        return
    mesh = bpy.data.meshes.new(original.name + ' modular bond')
    mesh.from_pydata(verts, [], polys)
    mesh.materials.append(original.active_material)
    obj = clone(coll, original, translation)
    obj.data = mesh


assembly = bpy.data.collections.new('West gallery | assembly')
scene.collection.children.link(assembly)
pier = kit('01 Brick pier and stone bearing')
infill = kit('02 Dwarf wall and stone stool')
light = kit('03 Double ventilation light')
leaves = kit('04 Track and stacked shutter')
frame = kit('05 King-post cross frame')
span = kit('06 Roof structure and field tiles')
rack = kit('07 Drying rack')
verges = [kit('08 Gable verge south'), kit('09 Gable verge north')]
shade = kit('10 Half-bay adjustable louvres')
roof_types = {'Longitudinal plate', 'Roof purlin', 'Tile batten', 'Eaves fascia', 'Ridge roll'}
jamb_types = {'Tilting vent blade', 'Window jamb', 'Window rail'}
frame_types = {'Principal rafter', 'Tie beam', 'Compression strut', 'Tie strap', 'King post', 'Stirrup'}

for o in source:
    name = family(o)
    if name.startswith('Running bond'):
        bins = [[], []]
        for i in range(0, len(o.data.vertices), 8):
            corners = o.data.vertices[i:i+8]
            p = sum((v.co for v in corners), Vector()) / 8
            if p.y < 0:
                if p.x < -2.28:
                    bins[0].append(i)
                elif -2.28 <= p.x < .42:
                    bins[1].append(i)
        grouped_mesh(pier, o, bins[0], (2.55, 1.65, 0))
        grouped_mesh(infill, o, bins[1], (.93, 1.65, 0))
    elif name in {'Lime bed', 'Bearing cap', 'Sloped window stool'}:
        p = center(o)
        if p.y < 0 and abs(p.x + 2.55) < .01:
            clone(pier, o, (2.55, 1.65, 0))
        elif p.y < 0 and abs(p.x + .93) < .01:
            clone(infill, o, (.93, 1.65, 0))
    elif name in jamb_types and center(o).y < 0:
        clone(light, o, (.93, 1.65, 0))
        if name == 'Tilting vent blade' and center(o).x < -.93:
            blade = clone(shade, o, (.93, 1.65, -.91))
            blade.rotation_euler.x = .79
    elif name in frame_types and center(o).y < 0:
        clone(frame, o, (0, 1.65, 0))
    elif name in {'Shutter board', 'Shutter batten', 'Hanger', 'Sliding door track'}:
        clone(leaves, o, (0, 1.65, 0))
    elif o.users_collection[0].name.startswith('04 |'):
        clone(rack, o)
    elif name == 'Common rafter':
        clone(span, o, (0, step/2, 0))


def run_member(coll, original, start, end):
    """Fit a longitudinal member between station planes, keeping its cross section."""
    a = center(original)
    obj = clone(coll, original, (0, (start+end)/2-a.y, 0))
    # Source beams have their length along local Z, with the origin at the midpoint.
    length = max(p[2] for p in original.bound_box) - min(p[2] for p in original.bound_box)
    obj.scale.z *= (end-start) / length


for o in source:
    if family(o) in roof_types:
        run_member(span, o, 0, step)
        run_member(verges[0], o, -.486, 0)
        run_member(verges[1], o, 0, .486)


def tile_field(coll, start, end, trim):
    # Continue the approved cambered tile profile and half-lap across bay boundaries.
    for original in (o for o in source if family(o) == 'Overlapping pantiles'):
        mesh = original.data
        verts, faces, slots = [], [], []
        profiles = {}
        for i in range(0, len(mesh.vertices), 12):
            coords = [v.co for v in mesh.vertices[i:i+12]]
            width = max(v.y for v in coords)-min(v.y for v in coords)
            if width > .30:
                profiles.setdefault(round(abs(coords[0].x), 3), (coords, i))
        assert len(profiles) == 13
        for row, (coords, i) in enumerate(profiles.values()):
            lo, hi = start, end
            shift = .162*(row % 2)
            if trim != 'south':
                lo += shift
            if trim != 'north':
                hi += shift
            orig_min = min(v.y for v in coords)
            orig_width = max(v.y for v in coords)-orig_min
            while hi-lo > .001:
                width = min(.324, hi-lo)
                base = len(verts)
                verts.extend((v.x, lo+.004+(v.y-orig_min)/orig_width*(width-.008), v.z)
                             for v in coords)
                mat = rng.randrange(4)
                for poly in mesh.polygons[(i//12)*8:(i//12+1)*8]:
                    faces.append([base+j-i for j in poly.vertices])
                    slots.append(mat)
                lo += width
        data = bpy.data.meshes.new(coll.name + ' tile courses')
        data.from_pydata(verts, [], faces)
        for mat in mesh.materials:
            data.materials.append(mat)
        for p, m in zip(data.polygons, slots):
            p.material_index = m
        coll.objects.link(bpy.data.objects.new('Bonded tile courses', data))


tile_field(span, 0, step, 'field')
tile_field(verges[0], -.486, 0, 'south')
tile_field(verges[1], 0, .486, 'north')

for y in stations:
    for x in (-2.55, 2.55):
        place(pier, (x, y, 0))
    place(frame, (0, y, 0))
for y in (front, back):
    place(pier, (.69, y, 0))
    place(infill, (-.93, y, 0))
    place(light, (-.93, y, 0))
place(leaves, (0, front, 0))

for i, y in enumerate(stations[:-1]):
    mid = y + step/2
    place(span, (0, y, 0))
    # Leave the central yard bay clear to the floor for tile handling.
    for x in (-2.55, 2.55):
        if x > 0 and i == 1:
            continue
        for c in (infill, light):
            obj = place(c, (x, mid, 0), pi/2)
            obj.scale.x = 2.74 / 2.70  # quarter-turn brings the 500 mm pier face along the wall
        if (i == 2 and x > 0) or (i == 1 and x < 0):
            place(shade, (x, mid, 0), pi/2)
    if i != 1:
        place(rack, (.1 if i == 0 else 1.1, mid, 0))
place(verges[0], (0, front, 0))
place(verges[1], (0, back, 0))

# One uninterrupted gutter fall, draining to a single original downpipe.
for o in source:
    name = family(o)
    if name in {'Rainwater leader', 'Pipe cleat', 'Clamp'}:
        clone(assembly, o, (0, front+1.65, 0))
    elif name in {'Rolled gutter lip', 'Bent zinc eaves gutter'}:
        obj = clone(assembly, o)
        obj.scale.y = (back-front+.972)/4.34
    elif name == 'Inspection apron':
        obj = clone(assembly, o)
        obj.scale.y = (back-front+3.2)/9

for o in source:
    if o.type not in {'LIGHT','CAMERA'} and family(o) != 'Studio ground':
        bpy.data.objects.remove(o, do_unlink=True)
scene.camera.location = (15.2, -14.6, 1.68)
scene.camera.rotation_euler = (Vector((0, -.1, 2.38))-scene.camera.location).to_track_quat('-Z','Y').to_euler()
scene.camera.data.lens = 42
scene.render.resolution_x, scene.render.resolution_y = 1440, 900
scene.render.filepath = '//../../docs/art-direction/stage9/drying-gallery/assembled.png'
for c in (pier, infill, light, leaves, frame, span, rack, *verges, shade):
    assert len(c.objects) and any(o.instance_collection == c for o in assembly.objects)
assert sum(o.instance_collection == frame for o in assembly.objects) == 4
assert sum(o.instance_collection == span for o in assembly.objects) == 3
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=str(folder/'West-gallery-kit.blend'), compress=True)
bpy.ops.render.render(write_still=True)
