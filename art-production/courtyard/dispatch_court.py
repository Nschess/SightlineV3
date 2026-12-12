"""Compose the Tileworks skyline against production Courtyard. Run on West-gallery-kit.blend."""
from pathlib import Path
import math
import re
import sys
import bpy
from mathutils import Vector

scene = bpy.context.scene
folder = Path(bpy.data.filepath).parent
assert Path(bpy.data.filepath).name == 'West-gallery-kit.blend'
root = folder.parents[1]
www = root / 'AndroidProject/app/src/main/assets/www'
html = (www/'index.html').read_text(encoding='utf-8')
entry = html.split("id: 'courtyard'", 1)[1].split("id: 'dune'", 1)[0]
number = r'(-?[\d.]+)'
limits = [float(v) for v in re.search(r'area: \{ x0: '+number+', x1: '+number+', z0: '+number+', z1: '+number, entry).groups()]
obstacles = re.findall(r'O\(([^)]+)\)', entry.split('obst: [', 1)[1].split('],', 1)[0])
assert limits == [-30, 30, -40, 40] and len(obstacles) == 20
assert not re.search(r'\b(trees|jeeps|bamboo|cars):', entry)
mats = bpy.data.materials
oak = mats['Sawn oak | length along X']
zinc, iron = mats['Patinated zinc'], mats['Painted iron']
sill, clay = mats['Buff cast sill'], mats['Fired roof tile 1']


def collection(name):
    c = bpy.data.collections.new(name)
    scene.collection.children.link(c)
    return c


layout = collection('01 | Production layout in metres')
west = collection('02 | Drying loft and undercroft')
hall = collection('03 | Dispatch hall and roof lantern')
pack = collection('04 | Packing floor')
views = collection('05 | Player approaches')
approved = bpy.data.collections['West gallery | assembly']
scene.collection.children.unlink(approved)
for o in list(approved.objects):
    if o.name.startswith('Inspection apron'):
        approved.objects.unlink(o)
for o in list(scene.objects):
    if o.name.startswith('Studio ground'):
        bpy.data.objects.remove(o, do_unlink=True)

def shape(coll, name, verts, faces, mat):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    mesh.materials.append(mat)
    o = bpy.data.objects.new(name, mesh)
    coll.objects.link(o)
    return o


def box(coll, name, x, y, z, w, d, h, mat):
    vs = [(x+a*w/2, y+b*d/2, z+c*h/2) for c in (-1,1)
          for a,b in [(-1,-1),(1,-1),(1,1),(-1,1)]]
    return shape(coll,name,vs,[(0,3,2,1),(4,5,6,7),(0,1,5,4),
                              (1,2,6,5),(2,3,7,6),(3,0,4,7)],mat)


def panel(coll, name, profile, a, b, mat, along='y'):
    # Solid strip swept from a section polygon. Both ends close the volume.
    n = len(profile)
    vs = [(u,v,z) if along=='y' else (v,u,z) for v in (a,b) for u,z in profile]
    fs = [list(range(n)), list(reversed(range(n,2*n)))]
    fs += [(i,n+i,n+(i+1)%n,(i+1)%n) for i in range(n)]
    if along == 'x':
        fs = [tuple(reversed(f)) for f in fs]
    return shape(coll, name, vs, fs, mat)


def roof(coll,name,x0,x1,y0,y1,z0,z1,mat):
    return panel(coll,name,[(y0,z0-.18),(y1,z1-.18),(y1,z1),(y0,z0)],x0,x1,mat,'x')


def yard_texture(key):
    m = mats.new('Courtyard / '+key)
    m.use_nodes = True
    image = bpy.data.images.load(str(www/'scene-art'/('yard-'+key+'.jpg')))
    image.pack()
    node = m.node_tree.nodes.new('ShaderNodeTexImage')
    node.image = image
    shader = m.node_tree.nodes['Principled BSDF']
    shader.inputs['Roughness'].default_value = .85
    m.node_tree.links.new(node.outputs['Color'],shader.inputs['Base Color'])
    return m


map_material = {k:yard_texture(t) for k,t in [('wall','stone'),('metal','zinc'),('crate','crate'),('floor','flags')]}
def datum(label,x,z,w,d,h,k):
    o = box(layout,label,x,-z,h/2,w,d,h,map_material[k])
    uv = o.data.uv_layers.new()
    for p in o.data.polygons:
        side = abs(p.normal.x)>.5
        top = abs(p.normal.z)>.5
        length = d if side else w
        bays = max(1,math.floor(length/{'wall':7.4,'crate':2.8,'metal':3}[k]+.5))
        for li in p.loop_indices:
            v = o.data.vertices[o.data.loops[li].vertex_index].co
            across = -v.y-z if side else v.x-x
            u = .49+across/2.8 if k=='crate' and length<1.7 else (.5+across/length)*bays
            uv.data[li].uv = (u, .5+(-v.y-z)/d if top else v.z/h)
    return o


for i,row in enumerate(obstacles):
    fields=row.split(',')
    datum('Cover %02d'%i,*[float(s) for s in fields[:5]],fields[-1].strip(" '"))
for label,x,z,w,d in [('North',0,-40.5,62,1),('South',0,40.5,62,1),
                      ('West',-30.5,0,1,82),('East',30.5,0,1,82)]:
    datum('Boundary '+label,x,z,w,d,6,'wall')
floor = shape(layout,'Playable paving',[(-30,-40,0),(30,-40,0),(30,40,0),(-30,40,0)],[(0,1,2,3)],map_material['floor'])
uv=floor.data.uv_layers.new()
for i,v in enumerate(floor.data.vertices):
    uv.data[i].uv=((v.co.x+30)/7.2,(v.co.y+40)/5.4)


def stock_brick():
    # A metric mortar bond for the large wall surfaces, tinted from the approved fired brick palette.
    m=mats['Pressed clay 2'].copy()
    m.name='Tileworks backing masonry'
    t=m.node_tree
    n=t.nodes
    link=t.links.new
    shader=next(v for v in n if v.type=='BSDF_PRINCIPLED')
    coord=n.new('ShaderNodeNewGeometry')
    parts=n.new('ShaderNodeSeparateXYZ')
    link(coord.outputs['Position'],parts.inputs[0])
    across=n.new('ShaderNodeMath')
    across.operation='ADD'
    link(parts.outputs['X'],across.inputs[0])
    link(parts.outputs['Y'],across.inputs[1])
    axes=n.new('ShaderNodeCombineXYZ')
    link(across.outputs[0],axes.inputs['X'])
    link(parts.outputs['Z'],axes.inputs['Y'])
    bond=n.new('ShaderNodeTexBrick')
    link(axes.outputs[0],bond.inputs[0])
    for key,val in [('Scale',1),('Brick Width',.29),('Row Height',.094),('Mortar Size',.0045),
                    ('Color1',(.38,.16,.093,1)),('Color2',(.22,.089,.060,1)),('Mortar',(.28,.22,.17,1))]:
        bond.inputs[key].default_value=val
    link(bond.outputs['Color'],shader.inputs['Base Color'])
    return m


brick=stock_brick()
glass=mats.new('Northlight / dusty wired glazing')
glass.diffuse_color=(.19,.27,.285,1)
glass.use_nodes=True
bs=glass.node_tree.nodes['Principled BSDF']
bs.inputs['Base Color'].default_value=glass.diffuse_color
bs.inputs['Metallic'].default_value=.31
bs.inputs['Roughness'].default_value=.28

# The original six-metre yard wall hides a ground-floor gallery from every legal camera.
# Keep its 1:1 kit as a naturally ventilated drying loft on the works' storage floor.
gx,gy,deck=-35.5,36.05,6.06
loft=bpy.data.objects.new('Approved West gallery / full-size loft',None)
west.objects.link(loft)
loft.instance_type='COLLECTION'
loft.instance_collection=approved
loft.location=(gx,gy,deck)
box(west,'Masonry tile store',gx,gy,3,6.36,10.46,6,brick)
box(west,'Loft bearing course',gx,gy,6.015,6.44,10.54,.09,sill)
# Store return joins the rear of the loft to the hall behind the north boundary.
box(west,'Store stair return',-33.1,44.45,3.69,8.75,6.45,7.38,brick)
roof(west,'Return pent roof',-37.65,-28.56,41.14,47.82,7.52,8.08,zinc)

# Dispatch hall. Segmental masonry arches span recessed windows above the ware floor.
x0=-28.8
bay=4.8
count=7
x1=x0+bay*count
fy, ry=42.2,54.6
box(hall,'Ware floor masonry',(x0+x1)/2,fy,3.32,x1-x0,.74,6.64,brick)
box(hall,'Gallery window sill',(x0+x1)/2,fy,6.67,x1-x0,.87,.19,sill)
box(hall,'Rear envelope',(x0+x1)/2,ry,4.99,x1-x0,.56,9.98,brick)
for x in (x0,x1):
    box(hall,'Gable return',x,(fy+ry)/2,5,.48,ry-fy,10,brick)

for i in range(count):
    x=x0+bay*(i+.5)
    half=1.69
    spring=8.68
    rise=.76
    # Sample an elliptical arch as paired, solid extrados and spandrel sections.
    for j in range(14):
        u,v=[math.pi*k/14 for k in (j,j+1)]
        def arc(theta,outer):
            return (x+(half+outer)*math.cos(theta),spring+(rise+outer)*math.sin(theta))
        panel(hall,'Fired brick arch ring',[arc(v,0),arc(u,0),arc(u,.21),arc(v,.21)],fy-.44,fy+.38,clay)
        a,b=arc(v,.21),arc(u,.21)
        panel(hall,'Spandrel above arch',[a,b,(b[0],10),(a[0],10)],fy-.37,fy+.37,brick)
    for sign in [-1,1]:
        box(hall,'Window jamb',x+sign*(half+(bay/2-half)/2),fy,(spring+6.72)/2,
            bay/2-half,.74,spring-6.72,brick)
        strip=bay/2-half-.21
        box(hall,'Arch bearing',x+sign*(bay/2-strip/2),fy,(spring+10)/2,strip,.74,10-spring,brick)
    box(hall,'Recessed factory sash',x,fy+.37,8.1,3.39,.07,2.88,glass)
    for dx in [-1.15,-.57,0,.57,1.15]:
        top=spring+rise*math.sqrt(1-(dx/half)**2)
        box(hall,'Iron glazing bar',x+dx,fy+.28,(top+6.76)/2,.045,.09,top-6.76,iron)
    for z in [7.6,8.55]:
        box(hall,'Sash transom',x,fy+.27,z,3.39,.075,.057,iron)
# Raised continuous daylight lantern with glazed cheeks and closed end returns.
ym=(fy+ry)/2
for side in (-1,1):
    roof(hall,'Main roof shoulder',x0-.38,x1+.38,ym+side*6.65,ym+side*1.7,10.05,11.85,zinc)
    y=ym+side*1.64
    box(hall,'Lantern glazing',(x0+x1)/2,y,12.32,x1-x0,.12,1.05,glass)
    for i in range(2*count+1):
        box(hall,'Lantern standard',x0+i*bay/2,y,12.3,.095,.21,1.13,iron)
    roof(hall,'Lantern cap',x0-.35,x1+.35,ym+side*1.92,ym,12.88,13.57,zinc)
for x in (x0,x1):
    panel(hall,'Stepped gable',[(ym-6.25,9.94),(ym+6.25,9.94),(ym+1.7,11.82),
          (ym+1.7,12.84),(ym,13.50),(ym-1.7,12.84),(ym-1.7,11.82)],x-.14,x+.14,brick,'x')

# Lower dispatch canopy shares the hall's east return. Its open loading floor is backed by the packing shed.
px,ex=x1,23.2
box(pack,'Packing store',(px+ex)/2,50.7,4.45,ex-px,5.65,8.9,brick)
box(pack,'Raised loading floor',(px+ex)/2,46.4,2.72,ex-px,3.04,5.44,brick)
for i in range(5):
    x=px+.24+(ex-px-.48)*i/4
    box(pack,'Packing pier',x,44.4,3.86,.42,.54,7.72,brick)
    box(pack,'Stone bearing',x,44.4,7.72,.56,.65,.16,sill)
box(pack,'Canopy wall plate',(px+ex)/2,44.4,7.91,ex-px+.25,.28,.27,oak)
roof(pack,'Loading shed canopy',px-.18,ex+.37,43.68,48.15,7.99,9.04,clay)
roof(pack,'Packing shed roof',px-.18,ex+.37,48.15,53.9,9.04,9.43,zinc)

# Check the evaluated world bounding boxes, including every nested kit instance.
bpy.context.view_layer.update()
graph=bpy.context.evaluated_depsgraph_get()
layout_names={o.name for o in layout.objects}
tested=0
for inst in graph.object_instances:
    obj=inst.object
    if obj.type not in {'MESH','CURVE'} or obj.original.name in layout_names:
        continue
    if obj.type == 'CURVE':
        evaluated = obj.to_mesh()
        pts = [inst.matrix_world @ v.co for v in evaluated.vertices]
        obj.to_mesh_clear()
    else:
        pts=[inst.matrix_world @ Vector(p) for p in obj.bound_box]
    outside = (max(p.x for p in pts)<=-31 or min(p.x for p in pts)>=31 or
               min(p.y for p in pts)>=41 or max(p.y for p in pts)<=-41)
    assert outside, (obj.name, [(round(min(p[i] for p in pts),3),round(max(p[i] for p in pts),3)) for i in range(3)], inst.is_instance)
    tested+=1
assert tested>400 and len(layout.objects)==25
print('LAYOUT CHECK',len(obstacles),'cover solids, four perimeter walls,',tested,'exterior pieces')

camera=scene.camera
camera.data.lens=23
scene.render.resolution_x=1280
scene.render.resolution_y=720
scene.render.resolution_percentage=100
scene.cycles.samples=5
perspectives=[('East gate',(17.3,16,1.68),(-3.9,43.2,4.65),'east'),
              ('West approach',(-15.4,23.2,1.68),(-25.1,41.8,5.45),'west'),
              ('Mid approach',(4.8,6.1,1.68),(-6.5,42.0,5.0),'mid')]
for i,(name,eye,target,slug) in enumerate(perspectives):
    cam=camera if i==0 else camera.copy()
    if i:
        cam.data=camera.data.copy()
        views.objects.link(cam)
    cam.data.lens=18 if slug=='east' else 23
    cam.name=name
    cam.location=eye
    cam.rotation_euler=(Vector(target)-Vector(eye)).to_track_quat('-Z','Y').to_euler()
    assert all(not (min(v.co.x for v in o.data.vertices)<eye[0]<max(v.co.x for v in o.data.vertices) and
                    min(v.co.y for v in o.data.vertices)<eye[1]<max(v.co.y for v in o.data.vertices))
               for o in layout.objects if o!=floor)
scene.camera=camera
output='//../../docs/art-direction/stage9/dispatch-court/'
scene.render.filepath=output+'east.png'
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(folder/'Tileworks-dispatch-court.blend'),compress=True)
for name,eye,target,slug in perspectives:
    if '--' in sys.argv and slug not in sys.argv[sys.argv.index('--')+1:]:
        continue
    scene.camera=bpy.data.objects[name]
    scene.render.filepath=output+slug+'.png'
    bpy.ops.render.render(write_still=True)
