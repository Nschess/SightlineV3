"""Editable hard-surface pilot cages in Sightline's existing visual bind.

Stations are visual landmarks in game millimetres. Animated weapon groups
and attachment sockets are still owned by the game builder.
"""
from argparse import ArgumentParser
from math import sin
from pathlib import Path
import sys

import bpy
import bmesh

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).parent))
import pipeline as p


# Cross sections run from the lower center around the front-facing perimeter.
# They are deliberately different for each shell family.
SLIDE = [(0,0),(.74,0),(1,.14),(1,.51),(.91,.66),(.67,.94),(.38,1),
         (-.38,1),(-.67,.94),(-.91,.66),(-1,.51),(-1,.14),(-.74,0)]
LOWER = [(0,0),(.61,0),(.88,.12),(1,.28),(1,.66),(.86,.9),(.63,1),
         (-.63,1),(-.86,.9),(-1,.66),(-1,.28),(-.88,.12),(-.61,0)]
FORE = [(0,0),(.60,0),(.87,.14),(1,.36),(.90,.69),(.63,.91),(.39,1),
        (-.39,1),(-.63,.91),(-.90,.69),(-1,.36),(-.87,.14),(-.60,0)]
DECK = [(0,0),(.77,0),(1,.19),(1,.56),(.83,.70),(.60,1),
        (-.60,1),(-.83,.70),(-1,.56),(-1,.19),(-.77,0)]


def loft(name, section, stations):
    coords = [
        p.coordinates(x * width * .001, (bottom + y * (top - bottom)) * .001, z * .001)
        for z, width, bottom, top in stations for x, y in section
    ]
    sides = len(section)
    start = (len(stations) - 1) * sides
    faces = [tuple(reversed(range(sides))), tuple(range(start, start + sides))]
    for row in range(len(stations) - 1):
        base = row * sides
        for n in range(sides):
            a, b = base + n, base + (n + 1) % sides
            faces.append((a,b,b+sides,a+sides))
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(coords, [], faces)
    edit = bmesh.new()
    edit.from_mesh(mesh)
    bmesh.ops.recalc_face_normals(edit, faces=list(edit.faces))
    assert all(edge.is_manifold for edge in edit.edges), name
    edit.to_mesh(mesh)
    edit.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    return obj


def y_profile(name, outline, widths, holes=()):
    return p.shell(name, [(z*.001,y*.001) for z,y in outline], widths,
                   [[(z*.001,y*.001) for z,y in loop] for loop in holes])


def join(name, parts):
    p.select(parts[0], parts[1:])
    if len(parts) > 1:
        bpy.ops.object.join()
    parts[0].name = name
    return parts[0]


def hawk():
    frame = y_profile('continuous frame and palm swell', [
        (-235,8),(-222,13),(-171,14),(-128,16),(25,16),(45,11),(52,3),(54,-12),
        (46,-27),(48,-45),(55,-70),(64,-99),(70,-124),(63,-133),(12,-135),
        (-1,-129),(-7,-109),(-14,-79),(-22,-52),(-32,-35),(-46,-27),
        (-102,-22),(-170,-21),(-211,-18),(-228,-13),(-235,-4)
    ], lambda z,y: .019-.005*max(0,min(1,(-z-.152)/.09))-.003*max(0,min(1,(-y-.08)/.06)))
    guard = y_profile('scalloped guard', [
        (-101,-18),(-78,-17),(-30,-20),(-12,-24),(-4,-40),(-12,-50),
        (-28,-54),(-78,-54),(-93,-48),(-101,-38)
    ], .006, [[(-91,-26),(-32,-27),(-20,-30),(-15,-39),(-24,-46),(-77,-47),(-87,-43),(-91,-35)]])
    slide = loft('slab slide', SLIDE, [
        (-235,12,24,48),(-226,17,16,53),(-209,19,14,57),(-164,20,13,59),
        (-50,20,13,59),(15,20,14,59),(35,19,16,56),(43,16,23,51)])
    return {'core':join('hawk_core',[frame]), 'slide':join('hawk_slide',[slide]),
            'guard':join('hawk_guard',[guard])}


def falcon():
    receiver = loft('receiver upper', SLIDE, [
        (-171,17,1,47),(-155,23,-5,54),(-120,24,-10,55),(-44,24,-12,55),
        (64,23,-9,55),(108,22,-6,53),(122,16,4,45)])
    lower = loft('receiver lower', LOWER, [
        (-120,15,-16,5),(-103,18,-24,6),(-55,19,-35,6),(-29,23,-47,7),
        (31,23,-48,7),(61,19,-34,8),(80,16,-15,9),(111,13,-9,8)])
    fore = loft('vented shroud', FORE, [
        (-475,16,2,32),(-459,21,-5,41),(-441,24,-11,45),(-394,28,-15,46),(-355,30,-19,49),
        (-207,31,-25,49),(-173,31,-23,45),(-151,24,-16,42),(-143,20,-10,36)])
    stock = y_profile('open stock with truss shoulders', [
        (114,14),(123,32),(146,42),(226,41),(306,32),(396,29),(415,20),
        (422,-54),(414,-79),(397,-87),(358,-84),(324,-67),(291,-58),
        (248,-53),(209,-42),(169,-23),(135,-11)
    ], lambda z,y: .017+.007*max(0,min(1,(z-.12)/.14)),
       [[(183,12),(223,23),(300,15),(374,12),(390,0),(392,-39),(379,-55),
         (361,-52),(313,-37),(271,-33),(231,-25),(196,-10)]])
    saddle = loft('cheek saddle', DECK, [
        (147,11,32,44),(172,24,35,49),(222,25,35,48),(282,23,30,42),(313,17,27,35)])
    return {'core':join('falcon_core',[receiver,lower]), 'fore':join('falcon_fore',[fore]),
            'stock':join('falcon_stock',[stock,saddle])}


def needle():
    shell = y_profile('molded body and grip', [
        (-213,-16),(-205,26),(-187,42),(-152,48),(55,47),(174,45),(248,36),
        (351,38),(409,31),(430,19),(436,-56),(423,-72),(395,-80),(337,-74),
        (268,-54),(227,-46),(173,-42),(156,-49),(153,-66),(137,-98),(113,-112),
        (82,-116),(63,-108),(52,-91),(45,-67),(33,-50),(1,-43),(-61,-43),(-112,-37),(-189,-29)
    ], lambda z,y: (.018+.006*max(0,min(1,(y+.110)/.08))-.005*max(0,min(1,(-z-.150)/.06))),
       [[(63,-63),(100,-58),(129,-63),(136,-75),(124,-94),(106,-101),(86,-101),(73,-93),(65,-83)]])
    cheek = loft('raised stock comb', DECK, [
        (150,15,35,44),(183,22,35,50),(250,22,34,49),(326,22,34,47),(390,21,29,41),(419,14,23,32)])
    fore = loft('sculpted forward housing', FORE, [
        (-302,10,7,31),(-287,13,1,37),(-245,19,-12,39),(-218,26,-25,37),
        (-172,30,-34,31),(-133,29,-30,26),(-105,23,-22,24)])
    brace = loft('angled finger shelf', LOWER, [
        (-218,23,-38,-20),(-202,28,-46,-22),(-174,29,-47,-24),
        (-106,28,-43,-27),(-73,25,-39,-32),(-51,17,-36,-31)])
    return {'core':join('needle_core',[shell,cheek]), 'fore':join('needle_fore',[fore]),
            'brace':join('needle_brace',[brace])}


# Body tones and relief marks are allocated to specific actual parts. The
# low cage carries large contours, with small details in the existing atlas.
FINISH = {
    'hawk_core':((.49,.48,.44),.71,.07,(.27,.26,.23)),
    'hawk_slide':((.67,.70,.71),.47,.18,(.40,.43,.45)),
    'hawk_guard':((.47,.45,.40),.76,.04,(.25,.23,.19)),
    'falcon_core':((.62,.67,.70),.47,.17,(.33,.38,.42)),
    'falcon_fore':((.49,.52,.53),.60,.10,(.26,.28,.29)),
    'falcon_stock':((.44,.47,.49),.76,.04,(.24,.27,.28)),
    'needle_core':((.49,.55,.45),.76,.04,(.26,.31,.23)),
    'needle_fore':((.48,.55,.58),.43,.16,(.27,.32,.34)),
    'needle_brace':((.42,.46,.37),.78,.03,(.22,.26,.18)),
}
RELIEF = {
    'hawk_slide':[(x,.52,.029,.49,.045) for x in (.11,.16,.21,.75,.80,.85,.90)]
                + [(.54,.44,.23,.29,-.063)],
    'hawk_core':[(.27,.826,.21,.10,-.05),(.57,.76,.11,.06,-.012)],
    'falcon_core':[(.58,.76,.27,.20,.03),(.21,.61,.17,.11,.035)],
    'falcon_fore':[(x,.53,.104,.26,-.043) for x in (.17,.35,.54,.72)],
    'needle_core':[(.25,.62,.23,.094,-.015),(.65,.69,.27,.084,.042)],
    'needle_fore':[(x,.48,.12,.22,.075) for x in (.32,.53,.73)],
}
SEAMS = {
    'hawk_slide':[(.49,.76,.63,.019,0)],
    'hawk_core':[(.49,.82,.51,.018,.031)],
    'falcon_core':[(.45,.57,.75,.022,-.013),(.78,.36,.23,.019,.04)],
    'falcon_stock':[(.39,.83,.53,.022,0)],
    'needle_core':[(.52,.74,.79,.023,-.04),(.74,.51,.29,.017,.016)],
    'needle_fore':[(.50,.75,.52,.02,0)],
}


def mask(n, lo, hi, fade):
    return max(0,min(1,(n-lo)/fade,(hi-n)/fade))


def region(u,v,mark,fade=.014):
    x,y,w,h,slant=mark
    rake=slant*(v-y)/h
    return mask(u-rake,x-w/2,x+w/2,fade)*mask(v,y-h/2,y+h/2,fade)


def mix(a,b,t):
    return tuple(l+(r-l)*t for l,r in zip(a,b))


def painter(name, face, u, v):
    color, rough, metal, _ = FINISH[name]
    if face in (0,1):
        band=mask(v,.65,.93,.06)*mask(u,.03,.97,.08)
        color=mix(color,(.84,.84,.79),.21*band)
        pocket=max((region(u,v,mark) for mark in RELIEF.get(name,())), default=0)
        seam=max((region(u,v,mark,.007) for mark in SEAMS.get(name,())), default=0)
        ledge=0
        for x,y,w,h,slant in RELIEF.get(name,()):
            ledge=max(ledge,region(u,v,(x-slant*.47,y-h/2-.012,w*.86,.018,0),.007))
        color=mix(color,(.29,.31,.32),pocket*.54+seam*.37)
        color=mix(color,(.81,.81,.74),ledge*.29)
        rough+=pocket*.15-band*.055
        if name in ('hawk_core','needle_core'):
            if name=='hawk_core':
                pad=region(u,v,(.84,.33,.17,.51,-.12),.035)
            else:
                pad=region(u,v,(.50,.29,.16,.28,.10),.047)
            stipple=.024*sin(u*371)*sin(v*251)
            color=mix(color,(.35+stipple,.35+stipple,.31+stipple),.76*pad)
            rough+=.10*pad
        # A narrow manufacturing mark, worn most at edges and high ridges.
        if name in ('hawk_slide','falcon_core','needle_core'):
            index=mask(u,.56,.626,.007)*mask(v,.63,.652,.007)
            divisions=.6+.4*sin(u*905)
            color=mix(color,(.82,.78,.61),.53*index*divisions)
    else:
        color=mix(color,(.38,.40,.38),.16 if face==2 else .29)
    grain=.006*sin(u*113)*sin(v*369)+.004*sin(u*557+v*62)
    return tuple(c+grain for c in color),rough,metal


def author(name, directory):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.preferences.filepaths.save_version=0
    bpy.context.scene.unit_settings.system='METRIC'
    material=bpy.data.materials.new(name.title()+' | component finishes')
    material.use_nodes=True
    roles={'hawk':hawk,'falcon':falcon,'needle':needle}[name]()
    lows=list(roles.values())
    highs=[]
    atlas={}
    for i, low in enumerate(lows):
        high=p.copy(low,low.name+'_contact_source')
        highs.append(high)
        amount=.0016 if low.name.endswith('guard') else .0018
        p.bevel(low,amount,2)
        # Project real shallow cuts from the inspection side into the bake
        # source. The game cage keeps uninterrupted, efficient large faces.
        if low.name in ('falcon_fore','needle_fore'):
            xyz=[(v.co.x,v.co.z,-v.co.y) for v in high.data.vertices]
            z0,y0=min(v[2] for v in xyz),min(v[1] for v in xyz)
            z1,y1=max(v[2] for v in xyz),max(v[1] for v in xyz)
            for x,y,w,h,rake in RELIEF[low.name]:
                polygon=[(x-w/2-rake/2,y-h/2),(x+w/2-rake/2,y-h/2),
                         (x+w/2+rake/2,y+h/2),(x-w/2+rake/2,y+h/2)]
                profile=[(z0+u*(z1-z0),y0+v*(y1-y0)) for u,v in polygon]
                z=z0+x*(z1-z0)
                nearby=[abs(v[0]) for v in xyz if abs(v[2]-z)<.09]
                wall=max(nearby)
                p.recess(high,profile,.005,[-wall-.001,wall+.001])
        p.bevel(high,amount,2)
        low.data.materials.append(material)
        high.data.materials.append(material)
        atlas[low.name]=p.uv_project(low,i*170,FINISH[low.name][3])
    normal=p.image('normal',True,(.5,.5,1,1))
    ao=p.image('contact',True,(1,1,1,1))
    p.bake(lows,highs,material,normal,ao)
    color,finish=p.finish((normal,ao),atlas,painter)
    p.export(directory/name,name,lows,highs,material,color,finish,normal,ao)


if __name__=='__main__':
    parser=ArgumentParser()
    parser.add_argument('--out',type=Path,required=True)
    parser.add_argument('--weapon', choices=('hawk','falcon','needle'))
    args=parser.parse_args(sys.argv[sys.argv.index('--')+1:])
    p.SIZE=256
    for key in ([args.weapon] if args.weapon else ('hawk','falcon','needle')):
        author(key,args.out)
