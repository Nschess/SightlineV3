"""Original Tileworks west gallery section. Run in Blender background from the project root."""
import bpy, math, random
from pathlib import Path
from mathutils import Vector
from math import sin, cos, pi
rng=random.Random(193)
bpy.ops.wm.read_factory_settings(use_empty=True)
root=Path.cwd()
def collection(name):
    global group
    group=bpy.data.collections.new(name); bpy.context.scene.collection.children.link(group)
def material(name, rgb, rough=.8, metal=0, scale=8, variation=.16):
    m=bpy.data.materials.new(name);m.diffuse_color=(*rgb,1);m.use_nodes=True
    n=m.node_tree.nodes;l=m.node_tree.links;b=n.get('Principled BSDF')
    b.inputs['Roughness'].default_value=rough;b.inputs['Metallic'].default_value=metal
    tex=n.new('ShaderNodeTexCoord');noise=n.new('ShaderNodeTexNoise');noise.inputs['Scale'].default_value=scale
    l.new(tex.outputs['Object'],noise.inputs[0]);r=n.new('ShaderNodeValToRGB')
    for e,k in zip(r.color_ramp.elements,[1-variation,1+variation]):e.color=(*[v*k for v in rgb],1)
    l.new(noise.outputs['Fac'],r.inputs[0]);l.new(r.outputs[0],b.inputs['Base Color'])
    bump=n.new('ShaderNodeBump');bump.inputs['Strength'].default_value=.14;bump.inputs['Distance'].default_value=.008
    l.new(noise.outputs['Fac'],bump.inputs['Height']);l.new(bump.outputs[0],b.inputs['Normal'])
    return m
brick=[material('Pressed clay %s'%i,(.35*k,.124*k,.068*k),scale=38) for i,k in enumerate([.76,.87,.96,1.06,1.18])]
mortar=material('Lime pointing',(.30,.25,.195));stone=material('Buff cast sill',(.48,.40,.29))
wood=material('Oiled structural oak',(.206,.121,.065),scale=5,variation=.45)
zinc=material('Patinated zinc',(.16,.22,.215),.52,.52)
iron=material('Painted iron',(.059,.093,.089),.52,.34)
tiles=[material('Fired roof tile %d'%i,(.245*k,.095*k,.052*k),scale=22) for i,k in enumerate([.8,.96,1.12,1.23])]
stock=material('Dry biscuit ware',(.58,.34,.17))
def mesh(name,V,F,mat,bev=0):
    me=bpy.data.meshes.new(name);me.from_pydata(V,[],F);me.update()
    o=bpy.data.objects.new(name,me);group.objects.link(o);me.materials.append(mat)
    if bev:
        m=o.modifiers.new('Eased edges','BEVEL');m.width=bev;m.segments=2
        o.modifiers.new('Face normals','WEIGHTED_NORMAL')
    return o
faces=[(0,3,2,1),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)]
def cubepts(x,y,z,w,d,h):
    return [(x+i*w/2,y+j*d/2,z+k*h/2) for k in [-1,1] for i,j in [(-1,-1),(1,-1),(1,1),(-1,1)]]
def box(name,x,y,z,w,d,h,mat,bev=.008):
    return mesh(name,cubepts(x,y,z,w,d,h),faces,mat,bev)
def beam(name,a,b,w,d,mat):
    a,b=Vector(a),Vector(b);o=mesh(name,cubepts(0,0,0,w,d,(b-a).length),faces,mat,.007)
    o.location=(a+b)/2;o.rotation_euler=(b-a).to_track_quat('Z','Y').to_euler();return o
collection('01 | Masonry and apron')
box('Inspection apron',0,0,-.125,11,9,.24,stone,.045)
box('Studio ground',0,0,-.30,200,200,.10,material('Ground',(.28,.31,.30)),0)
# Solid cores stop short of the brick arrises. Openings extend through the full wall thickness.
batch=[([],[]) for m in brick]
def wall(x,y,width,depth,courses):
    height=courses*.094
    box('Lime bed',x,y,height/2,width-.018,depth-.018,height-.012,mortar,.002)
    for row in range(courses):
        end=x+width/2;start=x-width/2;first=True
        while start<end-.015:
            reach=min(end,start+(.145 if row%2 and first else .29));first=False
            V,F=rng.choice(batch);off=len(V);V.extend(cubepts((start+reach)/2,y,row*.094+.046,reach-start-.009,depth,.084))
            F.extend(tuple(off+i for i in f) for f in faces);start=reach
for y in [-1.65,1.65]:
    for x in [-2.55,.69,2.55]:wall(x,y,.54,.50,32)
    wall(-.93,y,2.70,.35,8)
for i,(V,F) in enumerate(batch):mesh('Running bond %d'%i,V,F,brick[i],.003)
for y in [-1.65,1.65]:
    box('Sloped window stool',-.93,y,.80,2.80,.56,.11,stone,.015)
    for x in [-2.55,.69,2.55]:box('Bearing cap',x,y,3.05,.67,.62,.12,stone)
# Paired eaves frames and exposed king-post trusses.
collection('02 | Timber frame and ironwork')
for x in [-2.55,2.55]:beam('Longitudinal plate',(x,-2.05,3.2),(x,2.05,3.2),.25,.22,wood)
for y in [-1.65,1.65]:
    box('Tie beam',0,y,3.21,5.64,.24,.23,wood)
    for s in [-1,1]:
        beam('Principal rafter',(s*3.04,y,3.20),(0,y,4.94),.175,.19,wood)
        beam('Compression strut',(s*.16,y,3.40),(s*1.38,y,4.12),.135,.14,wood)
        box('Tie strap',s*2.52,y-.138,3.24,.105,.038,.40,iron)
    beam('King post',(0,y,3.23),(0,y,4.85),.17,.17,wood)
    box('Stirrup',0,y-.136,3.28,.15,.035,.34,iron)
for x in [-1.55,0,1.55]:beam('Roof purlin',(x,-2.10,4.87-abs(x)*.57),(x,2.10,4.87-abs(x)*.57),.13,.16,wood)
# Two fully framed ventilation lights set back from the masonry face, one propped open.
for y in [-1.65,1.65]:
    for x in [-2.245,-.93,.387]:box('Window jamb',x,y,1.96,.065,.10,2.22,wood)
    for z in [.89,2.13,2.96]:box('Window rail',-.93,y,z,2.68,.10,.08,wood)
    for x in [-1.59,-.27]:
        for j in range(6):
            blade=mesh('Tilting vent blade',cubepts(0,0,0,1.24,.16,.038),faces,zinc,.006)
            blade.location=(x,y,2.26+.12*j);blade.rotation_euler.x=.42
# Open doorway fitted with a slid-back timber shutter on an actual track.
box('Sliding door track',1.15,-1.98,2.94,2.90,.08,.11,iron)
for i in range(7):box('Shutter board',.32+i*.113,-1.99,1.46,.109,.065,2.63,wood)
for z in [.35,2.58]:box('Shutter batten',.66,-2.04,z,.81,.06,.085,iron)
for x in [.4,.94]:box('Hanger',x,-2.0,2.83,.055,.10,.25,iron)
collection('03 | Roof covering')
# Overlapping cambered tiles in staggered courses; actual exposed ends and eaves.
for side in [-1,1]:
    V=[];F=[];mids=[]
    for row in range(13):
        x0=3.07-row*.24
        y0=-2.15
        while y0<2.14:
            wid=min(.32 if y0!=-2.15 or row%2==0 else .16,2.15-y0)
            ring=[]
            for x in [x0,x0-.32]:
                for f in [0,.5,1]:
                    ring.append((side*x,y0+.004+f*(wid-.008),5.04-.57*x+.016*sin(pi*f)-(.026 if x==x0 else 0)))
            idx=len(V);V+=ring+[(x,y,z-.035) for x,y,z in ring]
            polys=[(0,1,4,3),(1,2,5,4),(6,9,10,7),(7,10,11,8),(0,6,7,1),(1,7,8,2),(0,3,9,6),(2,8,11,5)]
            for f in polys:F.append(tuple(idx+i for i in (f if side==1 else f[::-1])))
            mids.extend([rng.randrange(4)]*len(polys));y0+=wid
    roof=mesh('Overlapping pantiles',V,F,tiles[0])
    for m in tiles[1:]:roof.data.materials.append(m)
    for f,i in zip(roof.data.polygons,mids):f.material_index=i
for side in [-1,1]:
    beam('Eaves fascia',(side*3.04,-2.16,3.24),(side*3.04,2.16,3.24),.11,.15,zinc)
beam('Ridge roll',(0,-2.18,5.04),(0,2.18,5.04),.17,.16,tiles[0])
# Common rafters sit across the purlins; battens support each tile course.
for side in [-1,1]:
    for y in [-1.08,-.53,0,.53,1.08]:
        beam('Common rafter',(side*3.04,y,3.23),(0,y,4.95),.092,.12,wood)
    for row in range(13):
        x=3.0-row*.24
        beam('Tile batten',(side*x,-2.12,4.95-.57*x),(side*x,2.12,4.95-.57*x),.048,.065,wood)
# Rolled half-round gutter with a continuous concave section and open outlet.
def pipe(name,points,radius,mat):
    cu=bpy.data.curves.new(name,'CURVE');cu.dimensions='3D';cu.bevel_depth=radius;cu.bevel_resolution=3
    s=cu.splines.new('POLY');s.points.add(len(points)-1)
    for pt,xyz in zip(s.points,points):pt.co=(*xyz,1)
    cu.materials.append(mat);o=bpy.data.objects.new(name,cu);group.objects.link(o)
cx=3.13
V=[];F=[]
for y in [-2.17,2.17]:
    for i in range(17):
        ang=pi*i/16;V.append((cx+.102*cos(ang),y,3.24-.102*sin(ang)+.005*y))
for i in range(16):F.append((i,i+1,18+i,17+i))
gut=mesh('Bent zinc eaves gutter',V,F,zinc);gut.modifiers.new('Sheet gauge','SOLIDIFY').thickness=.005
for x in [cx-.102,cx+.102]:pipe('Rolled gutter lip',[(x,-2.17,3.229),(x,2.17,3.251)],.009,zinc)
pipe('Rainwater leader',[(cx,-1.67,3.16),(cx,-1.67,2.98),(2.89,-1.67,2.68),(2.89,-1.67,.34),(3.01,-1.67,.22)],.054,zinc)
for z in [.61,2.34]:
    box('Pipe cleat',2.844,-1.67,z,.12,.08,.05,iron)
    pipe('Clamp',[(2.89+.058*cos(i*pi/12),-1.67+.058*sin(i*pi/12),z) for i in range(25)],.008,iron)
collection('04 | Drying rack and tile stock')
for x in [-2.0,-.12]:
    for y in [-.54,.47]:box('Rack upright',x,y,1.22,.085,.085,2.38,wood)
for j in range(6):
    z=.28+j*.34
    for y in [-.53,.47]:box('Rack rail',-1.06,y,z,2.02,.075,.09,wood)
    for k in range(7):
        x=-1.89+k*.275
        box('Drying shelf slat',x,-.035,z+.055,.18,1.15,.035,wood)
        if (j+k)%7:
            for layer in range(2):box('Tile blank',x,-.27,z+.10+layer*.032,.245,.48,.028,stock,.003)
collection('05 | Preview')
sc=bpy.context.scene
sc.world=bpy.data.worlds.new('Daylight');sc.world.use_nodes=True
sc.world.node_tree.nodes['Background'].inputs[0].default_value=(.73,.80,.89,1)
sc.world.node_tree.nodes['Background'].inputs[1].default_value=.65
bpy.ops.object.light_add(type='SUN',location=(3,-6,8));o=bpy.context.object;o.rotation_euler=(.48,-.45,-.42);o.data.energy=2.4;o.data.angle=.11
bpy.ops.object.camera_add(location=(6.8,-11.7,1.68));cam=bpy.context.object
cam.rotation_euler=(Vector((0,0,2.45))-cam.location).to_track_quat('-Z','Y').to_euler();cam.data.lens=43;sc.camera=cam
sc.render.engine='CYCLES';sc.cycles.samples=6;sc.cycles.use_denoising=True
sc.render.resolution_x=1280;sc.render.resolution_y=800;sc.render.resolution_percentage=100
sc.render.filepath='//../../docs/art-direction/stage9/drying-gallery/section.png'
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(root/'art-production/courtyard/West-drying-gallery.blend'),compress=True)
bpy.ops.render.render(write_still=True)
