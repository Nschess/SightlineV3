"""Original Falcon A3 near-view meshes in the existing animation bind.

Weapon landmarks and arms are visual-only. Game code owns the sights' eye line,
muzzle, grip anchors, magazine timing, charging motion and third-person asset.
"""
from argparse import ArgumentParser
from math import cos, pi, sin
from pathlib import Path
import sys

import bmesh
import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from mathutils.geometry import barycentric_transform

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).parent))
import pipeline as P
from pilot import join, loft, y_profile


FACET = [(.62,0),(1,.19),(1,.64),(.81,.92),(.52,1),
         (-.52,1),(-.81,.92),(-1,.64),(-1,.19),(-.62,0)]
FORE = [(.53,0),(.84,.08),(1,.26),(.98,.51),(.90,.59),(.89,.70),(.71,.90),(.47,1),
        (-.47,1),(-.71,.90),(-.89,.70),(-.90,.59),(-.98,.51),(-1,.26),(-.84,.08),(-.53,0)]
ARC = [(.66,0),(1,.20),(1,.70),(.69,1),(-.69,1),(-1,.70),(-1,.20),(-.66,0)]
COATED = (.52,.56,.60)
POLYMER = (.41,.43,.39)
STEEL = (.62,.64,.65)
RUBBER = (.24,.25,.24)
INSET = (.35,.38,.39)
SWATCH = {"metal": (COATED,.48,.30), "polymer": (POLYMER,.81,.02),
          "steel": (STEEL,.39,.47), "rubber": (RUBBER,.93,0),
          "inset": (INSET,.67,.19)}
CASTING=[(.77,0),(.93,.09),(1,.23),(1,.73),(.92,.82),
         (.67,1),(-.67,1),(-.92,.82),(-1,.73),(-1,.23),(-.93,.09),(-.77,0)]
PANEL=[(.74,0),(.89,.062),(1,.16),(1,.68),(.86,.76),
       (.80,.95),(.62,1),(-.62,1),(-.80,.95),(-.86,.76),(-1,.68),(-1,.16),(-.89,.062),(-.74,0)]


def cap_faces(count, ring_count):
    faces = [tuple(reversed(range(count)))]
    for ring in range(ring_count-1):
        for col in range(count):
            a, b = ring * count + col, ring * count + (col+1) % count
            faces.append((a,b,b+count,a+count))
    faces.append(tuple(range((ring_count-1)*count,ring_count*count)))
    return faces


def sculpt_mesh(name,points,faces,smooth=True):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata([P.coordinates(*p) for p in points],[],faces)
    # from_pydata stores the order used by the sculpt landmarks and shape key.
    # Recalculate winding without rebuilding or reindexing the mesh.
    obj = bpy.data.objects.new(name,mesh)
    bpy.context.collection.objects.link(obj)
    P.select(obj)
    bpy.ops.object.mode_set(mode="EDIT")
    edit = bmesh.new()
    edit.from_mesh(mesh)
    assert all(e.is_manifold for e in edit.edges), name
    edit.free()
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.mesh.normals_make_consistent(inside=False)
    bpy.ops.object.mode_set(mode="OBJECT")
    for face in mesh.polygons:
        face.use_smooth = smooth and len(face.vertices) == 4
    return obj


def cap_mesh(name,rings,smooth=True):
    return sculpt_mesh(name,[p for ring in rings for p in ring],
                       cap_faces(len(rings[0]),len(rings)),smooth)


def sweep_rings(sections, sides):
    rings = []
    for i, (center, width, depth) in enumerate(sections):
        point = Vector(center)
        tangent = Vector(sections[min(i+1,len(sections)-1)][0])-Vector(sections[max(i-1,0)][0])
        tangent.normalize()
        across = Vector((1,0,0))
        if abs(across.dot(tangent)) > .89:
            across = Vector((0,0,1))
        across = (across-tangent*across.dot(tangent)).normalized()
        down = tangent.cross(across).normalized()
        rings.append([point+across*(width*cos(a*2*pi/sides))+down*(depth*sin(a*2*pi/sides)) for a in range(sides)])
    return rings


def sweep(name, sections, sides=10):
    """Sweep elliptical cross sections down a curved digit or grip."""
    return cap_mesh(name,sweep_rings(sections,sides))


def rod(name,z_sections,y=.018,sides=16):
    rings=[[(r*cos(i*2*pi/sides),y+r*sin(i*2*pi/sides),z*.001)
            for i in range(sides)] for z,r in z_sections]
    return cap_mesh(name,rings)


def style(obj,kind,bevel=0):
    if bevel:
        P.bevel(obj,bevel,1)
    obj["finish"] = kind
    return obj


def panel_surface(obj,kind,width=.00085):
    """Hold face normals on broad flats and blend narrow edge transitions."""
    P.bevel(obj,width,1)
    for face in obj.data.polygons:
        if face.area>.00024 and abs(face.normal.x)>.985:
            face.use_smooth=False
    obj["finish"]=kind
    return obj


def receiver_parts():
    upper = loft("formed cover with flat side faces",CASTING,[
        (-174,19,1,47),(-161,22,-5,53),(-130,24,-6,55),(-34,24,-6,55),
        (45,24,-6,55),(81,24,-6,54),(105,23,-3,50),(122,18,2,45)])
    lower = loft("angled lower backbone",PANEL,[
        (-164,15,-11,2),(-142,18,-16,3),(-89,19,-21,3),(-42,23,-37,3),
        (29,23,-37,3),(53,21,-28,4),(91,18,-17,6),(121,16,-9,8)])
    rail = loft("continuous tapered sight rail",FACET,[
        (-486,8,51,58),(-474,11,46,64),(-171,11,50,64),
        (75,11,53,64),(105,10,49,63),(112,8,48,58)])
    rail_teeth = [style(loft("inset rail land",ARC,[
        (z-4,9,60,63),(z-2,10,60,64),(z+2,10,60,64),(z+4,9,60,63)
    ]),"inset") for z in range(-430,96,34)]
    grip = sweep("molded gripped palm swell",[
        ((0,-.025,.081),.016,.027),((0,-.038,.085),.020,.026),
        ((0,-.071,.096),.019,.024),((0,-.099,.107),.018,.022),
        ((0,-.126,.115),.018,.022),((0,-.144,.120),.015,.019)],12)
    guard = y_profile("guard behind the magazine",[
        (35,-34),(42,-31),(77,-32),(83,-40),(81,-62),(70,-71),(43,-70),(34,-60)],
        .006, [[(42,-40),(73,-38),(77,-44),(74,-59),(68,-64),(46,-64),(40,-57)]])
    trigger = y_profile("visible trigger face",[
        (54,-33),(61,-33),(59,-47),(54,-57),(49,-57),(52,-48)],.003)
    stepped_plate=P.shell("raised side cover with tapered ends",
        [(-.141,.008),(-.132,.003),(.043,.003),(.078,.010),(.085,.023),
         (.074,.032),(.038,.034),(-.125,.033),(-.141,.026)],.0019,center=-.024)
    inlay=P.shell("recessed side panel",
        [(-.113,.016),(-.107,.013),(-.013,.013),(-.004,.016),(-.010,.023),(-.106,.023)],.0012,center=-.026)
    selector=P.shell("keyed rear side insert",
        [(.056,.010),(.069,.010),(.077,.017),(.069,.027),(.055,.027),(.051,.020)],.002,center=-.026)
    return [panel_surface(upper,"metal"),panel_surface(lower,"inset"),panel_surface(rail,"inset",.00065),
            style(grip,"polymer"),style(guard,"inset",.0011),style(trigger,"steel",.0006),
            panel_surface(stepped_plate,"steel",.00065),panel_surface(inlay,"inset",.00045),
            panel_surface(selector,"metal",.00055),*rail_teeth]


def forward_parts():
    cage = loft("faceted fore-end backbone",PANEL,[
        (-520,14,1,31),(-502,17,-6,43),(-475,21,-11,45),
        (-423,23,-17,46),(-348,27,-23,47),(-287,29,-27,48),
        (-224,29,-26,49),(-181,27,-22,50),(-148,21,-14,47)])
    shoe = loft("distinct perimeter collar",CASTING,[
        (-544,12,3,31),(-530,15,0,34),(-516,17,-4,40),(-502,17,-5,42)])
    guards=[]
    for side in (-1,1):
        guard=P.shell("outer panel with relief windows",[
            (-.451,.019),(-.425,.003),(-.352,-.002),(-.224,-.008),(-.182,.002),
            (-.174,.023),(-.190,.037),(-.242,.040),(-.429,.033)],.0022,
            [[(a,.014),(a+.013,.010),(a+.034,.012),(a+.038,.019),(a+.027,.026),(a+.008,.025)]
             for a in (-.409,-.346,-.282)])
        for v in guard.data.vertices:
            length=-v.co.y
            v.co.x+=side*(.0285+(length+.300)*.016)
        guards.append(panel_surface(guard,"polymer",.0006))
    front = rod("visible front sleeve",[
        (-671,.008),(-687,.009),(-691,.011),(-691,.0124),(-688,.014),
        (-650,.014),(-642,.0126),(-629,.010),(-604,.0095),(-531,.0105),(-496,.011)])
    end_ring = rod("subdued exterior collar",[(-685,.0139),(-683,.0145),(-679,.0145),(-676,.0139)])
    return [panel_surface(cage,"inset"),panel_surface(shoe,"inset"),
            style(front,"metal"),style(end_ring,"steel"),*guards]


def stock_parts():
    outline = [(107,16),(119,38),(151,42),(220,42),(302,36),(375,35),
               (415,28),(427,13),(427,-60),(412,-80),(382,-82),(353,-69),
               (270,-50),(213,-32),(155,-12),(111,-8)]
    opening = [[(180,13),(215,23),(294,18),(371,15),(395,2),(398,-35),
                (385,-58),(367,-57),(284,-37),(221,-16),(187,-4)]]
    truss = y_profile("continuous stock truss",outline,.021,opening)
    saddle = loft("fitted cheek saddle",FORE,[
        (147,16,31,42),(174,23,34,46),(228,24,34,46),(285,21,31,42),(326,15,29,37)])
    pad = loft("radiused recoil pad",FORE,[
        (413,19,-75,28),(421,24,-79,30),(433,24,-75,28),(437,20,-70,23)])
    return [panel_surface(truss,"polymer",.0018),panel_surface(saddle,"rubber",.0013),
            style(pad,"rubber",.0011)]


def moving_parts():
    magazine = sweep("tapered detachable magazine",[
        ((0,-.03,.005),.014,.022),((0,-.041,.005),.016,.025),
        ((0,-.086,.009),.0165,.026),((0,-.132,.016),.0165,.025),
        ((0,-.17,.021),.014,.022)],8)
    floor = sweep("positive floorplate",[
        ((0,-.165,.020),.013,.022),((0,-.169,.021),.017,.024),
        ((0,-.175,.021),.017,.024),((0,-.178,.021),.014,.022)],8)
    charging = loft("tapered charging tab",FACET,[
        (80,13,46,57),(86,18,42,59),(100,18,42,59),(108,12,47,55)])
    return {"mag":[style(magazine,"metal",.0009),style(floor,"polymer")],
            "bolt":[style(charging,"inset",.001)]}


def sight_parts():
    rear = loft("flared rear mount",FACET,[
        (-7,10,60,66),(0,15,61,72),(19,15,61,72),(30,10,60,66)])
    aperture = P.shell("low aperture surround",
        [(-.014,.069),(.014,.069),(.011,.080),(.007,.094),(.007,.104),(.0095,.110),
         (.0095,.117),(.007,.121),(.0038,.123),(-.0038,.123),(-.007,.121),(-.0095,.117),
         (-.0095,.110),(-.007,.104),(-.007,.094),(-.011,.080)],.0048,
        [[(-.006,.113),(-.0045,.1085),(0,.107),(.0045,.1085),(.006,.113),
          (.0045,.1175),(0,.119),(-.0045,.1175)]])
    # shell uses the horizontal axis as Z; rotate its cross-section into X/Y.
    for v in aperture.data.vertices:
        x,y,z=v.co
        v.co=(-y,x-.012,z)
    front = loft("raked front tower",FACET,[
        (-478,9,62,69),(-471,13,63,81),(-452,13,62,80),(-443,9,60,67)])
    pillar = loft("constant eye-line post",ARC,[
        (-464,1.6,79,120),(-462,2,79,127),(-457,2,79,127),(-455,1.6,79,120)])
    wings = [P.shell("sculpted front shroud",[
        (-.479,.067),(-.474,.081),(-.469,.098),(-.466,.107),(-.461,.108),
        (-.455,.102),(-.452,.082),(-.448,.066)],.0024,center=side*.0115) for side in (-1,1)]
    return [style(rear,"inset",.001),style(aperture,"metal",.0008),
            style(front,"inset",.001),style(pillar,"steel",.0003),
            *(style(wing,"metal",.001) for wing in wings)]


# Wide primary islands go to the visible weapon faces. Small structural
# pieces share finish swatches. Baked detail occupies only the primary islands.
LAYOUTS = {
    "core": [(8,146,148,44),(8,196,148,50),(8,103,122,24),(170,209,78,37),(137,103,13,28),(154,103,10,28)],
    "fore": [(8,43,146,30),(8,7,146,28),(8,81,112,14),(170,182,78,19),(129,81,13,12),(148,81,14,12)],
    "stock": [(170,140,78,35),(170,98,78,35),(170,79,78,12),(170,60,78,12),(136,135,12,7),(153,136,11,6)],
    "mag": [(170,12,23,41),(199,12,21,41),(226,12,21,15),(226,33,21,10),(227,49,9,5),(242,49,9,5)],
}
SWATCH_AT = {"metal": (36,135), "polymer": (60,135), "steel": (83,135),
             "rubber": (105,135), "inset": (126,135)}


def unwrap(obj,tiles):
    uv = obj.data.uv_layers.new(name="Falcon near atlas")
    coords = [(v.co.x,v.co.z,-v.co.y) for v in obj.data.vertices]
    bounds=[(min(v[i] for v in coords),max(v[i] for v in coords)) for i in range(3)]
    for face in obj.data.polygons:
        x,y,z = face.normal
        n = (x,z,-y)
        axis = max(range(3),key=lambda i: abs(n[i]))
        a,b=((2,1),(2,0),(0,1))[axis]
        tx,ty,width,height=tiles[axis*2+int(n[axis]<0)]
        for loop in face.loop_indices:
            pos=coords[obj.data.loops[loop].vertex_index]
            u=(pos[a]-bounds[a][0])/(bounds[a][1]-bounds[a][0])
            v=(pos[b]-bounds[b][0])/(bounds[b][1]-bounds[b][0])
            uv.data[loop].uv=((tx+.75+u*(width-1.5))/256,(ty+.75+v*(height-1.5))/256)


def swatch_uv(obj):
    uv=obj.data.uv_layers.new(name="Falcon near atlas")
    x,y=SWATCH_AT[obj["finish"]]
    for i,item in enumerate(uv.data):
        item.uv=((x+(i%3)*.18)/256,(y+(i%2)*.18)/256)


def tone(role,face,u,v):
    color,rough,metal=SWATCH[{"core":"metal","fore":"inset","stock":"polymer","mag":"metal"}[role]]
    shape = .95+.08*v
    if face in (0,1):
        if role=="core" and .08<u<.88:
            if .13 < v < .245: shape *= .83
            if .72 < v < .75: shape *= 1.12
            if .28<u<.75 and .78<v<.81:
                shape*=.93
        if role=="fore":
            shape *= .81+.18*min(1,max(0,(v-.11)/.49))
        if role=="stock" and .31<u<.90:
            shape *= .92+.12*min(1,max(0,(v-.08)/.17))
        if role=="mag" and .15<v<.70:
            if any(abs(u-mid)<.026 for mid in (.24,.49,.72)):
                shape *= .88
    return tuple(c*shape for c in color),rough,metal


def make_higher(obj,role):
    high=P.copy(obj,obj.name+"_bake_source")
    if role in ("core","fore"):
        # Shallow inset on the high source. Deep creases and silhouettes live
        # in the low cage, so they survive the normal-map-off check.
        zs = [(-.113,-.057),(-.027,.045)] if role=="core" else [
            (-.433,-.406),(-.391,-.364),(-.349,-.322),(-.307,-.280),(-.265,-.238)]
        for lo,hi in zs:
            y=.018 if role=="core" else .006
            local=max(abs(v.co.x) for v in high.data.vertices if lo-.07 < -v.co.y < hi+.07)
            P.recess(high,[(lo,y),(hi-.004,y),(hi,y+.010),(lo+.004,y+.010)],
                     .004,[-local-.002, local+.002])
        P.bevel(high,.00065,1)
    return high


def palm(side):
    """Shaped tactical gloves in local palm space. Sleeve roots use the cuff."""
    if side == "right":
        palm_sections=[((.003,-.027,.034),.015,.011),((.004,-.021,.024),.017,.012),
                       ((.004,-.014,.014),.020,.015),((.002,.005,.004),.021,.016),
                       ((-.004,.023,-.007),.015,.012)]
        digits=[]
        for i,(y,z,length,width) in enumerate([
            (.027,-.006,1,.0078),(.012,-.013,1,.008),(-.003,-.013,.94,.0075),(-.017,-.008,.81,.0067)]):
            path=[((.004,y,z),width,.007),((.007,y+.001,z-.017*length),width*.93,.0068),
                  ((.002,y-.002,z-.029*length),width*.79,.0058),
                  ((-.009,y-.007,z-.035*length),width*.69,.0048)]
            if i==0:
                path=[((.003,y,z),.008,.008),((.014,y+.008,z-.019),.007,.007),
                      ((.011,y+.012,z-.045),.006,.006),((.002,y+.009,z-.059),.0047,.0047)]
            digits.append((path,path,10))
        thumb=[((-.009,-.009,.024),.012,.010),((-.017,.001,.013),.011,.009),
               ((-.023,.013,-.004),.0078,.007),((-.016,.017,-.014),.005,.0045)]
        return glove_mesh(side,[(palm_sections,palm_sections,14),(thumb,thumb,10),*digits])
    else:
        palm_sections=[((-.013,-.017,.037),.016,.013),((-.014,-.017,.027),.019,.014),
                       ((-.011,-.012,.016),.024,.015),((-.002,-.005,.002),.025,.016),
                       ((.009,.006,-.013),.021,.013)]
        digits=[]
        for z,length,width in [(-.024,.92,.008),(-.006,1,.0083),(.010,.95,.0076),(.024,.82,.0065)]:
            root_z=z+.009 if z<-.020 else z+.002
            knuckle_y=.012 if z<.01 else .009
            neutral=[
                ((.009,.004,root_z),width,.0084),((.028,knuckle_y,z-.003),width*.98,.0075),
                ((.040,.021,z-.007),width*.79,.006),((.044,.032*length,z-.010),width*.67,.0048)]
            closed=[
                neutral[0],((.029,.004,z-.004),width*.96,.007),
                ((.038,.011,z-.009),width*.82,.006),((.034,.015*length,z-.013),width*.71,.0051)]
            digits.append((neutral,closed,10))
        thumb=[((-.019,-.004,.002),.013,.010),((-.027,.007,-.007),.011,.009),
               ((-.027,.017,-.016),.008,.007),((-.021,.028,-.024),.005,.005)]
        folded=[thumb[0],((-.017,.010,-.010),.009,.008),
                ((-.009,.017,-.012),.007,.006),((-.001,.014,-.014),.005,.005)]
        return glove_mesh(side,[(palm_sections,palm_sections,14),(thumb,folded,10),*digits])


def round_tip(path):
    tip,width,depth=path[-1]
    shoulder=Vector(tip).lerp(Vector(path[-2][0]),.25)
    return [*path[:-1],(shoulder,width,depth),(tip,width*.52,depth*.59)]


def tint_vertices(obj, values):
    colors=obj.data.color_attributes.new(name="Local surface tint",type="FLOAT_COLOR",domain="POINT")
    for value,entry in zip(values,colors.data):
        entry.color=(value,value,value,1)
    obj.data.color_attributes.active_color=colors


def clean_glove_mesh(mesh,name):
    edit=bmesh.new()
    edit.from_mesh(mesh)
    remaining=set(edit.verts)
    islands=[]
    while remaining:
        first=remaining.pop()
        island=[first]
        for vertex in island:
            for edge in vertex.link_edges:
                target=edge.other_vert(vertex)
                if target in remaining:
                    remaining.remove(target)
                    island.append(target)
        islands.append(island)
    fragments=[v for group in islands if len(group)<=5 for v in group]
    if fragments:
        bmesh.ops.delete(edit,geom=fragments,context="VERTS")
    if sum(len(group)>5 for group in islands)!=1:
        raise ValueError(f"{name} has disconnected glove construction")
    edit.to_mesh(mesh)
    edit.free()


def glove_mesh(side,sections):
    points,grip,faces=[],[],[]
    for i,(neutral,closed,sides) in enumerate(sections):
        if i:
            neutral,closed=round_tip(neutral),round_tip(closed)
        rings=sweep_rings(neutral,sides)
        faces.extend(tuple(j+len(points) for j in face) for face in cap_faces(sides,len(rings)))
        points.extend(p for ring in rings for p in ring)
        grip.extend(p for ring in sweep_rings(closed,sides) for p in ring)
    name="falconfp_"+side+"_glove"
    cage=sculpt_mesh(name+"_construction",points,faces)
    cage.data.calc_loop_triangles()
    coords=[v.co.copy() for v in cage.data.vertices]
    triangles=[tuple(t.vertices) for t in cage.data.loop_triangles]
    source=BVHTree.FromPolygons(coords,triangles,all_triangles=True)
    sculpt=P.copy(cage,name+"_unified_sculpt")
    P.select(sculpt)
    sculpt.data.remesh_voxel_size=.00165
    bpy.ops.object.voxel_remesh()
    relax=sculpt.modifiers.new("Relax sculpt junctions","SMOOTH")
    relax.factor=.52
    relax.iterations=3
    bpy.ops.object.modifier_apply(modifier=relax.name)

    obj=P.copy(sculpt,name)
    P.select(obj)
    obj.data.calc_loop_triangles()
    reduction=obj.modifiers.new("Game mesh retopology","DECIMATE")
    reduction.ratio=min(1,1320/len(obj.data.loop_triangles))
    bpy.ops.object.modifier_apply(modifier=reduction.name)
    clean_glove_mesh(obj.data,name)
    for face in obj.data.polygons:
        face.use_smooth=True
    if side=="left":
        grip=[Vector(P.coordinates(*v)) for v in grip]
        obj.shape_key_add(name="Rest")
        hold=obj.shape_key_add(name="Reload grip")
        for vertex in obj.data.vertices:
            point,_,index,_=source.find_nearest(vertex.co)
            a,b,c=triangles[index]
            displaced=barycentric_transform(point,coords[a],coords[b],coords[c],grip[a],grip[b],grip[c])
            hold.data[vertex.index].co=vertex.co+displaced-point
    # Paint reinforcement and the cuff separately on the welded game mesh.
    # Broad tonal regions survive mips and preserve operator color tinting.
    shades=[]
    for vertex in obj.data.vertices:
        x,y,z=vertex.co.x,vertex.co.z,-vertex.co.y
        back=min(1,max(0,(y+.012)/.031))
        shell=.78+.18*back
        if z>.025:
            shell*=.59 if z>.029 else .76
        elif z<.012 and -.018<x<.023 and y>.009:
            shell*=1.04
        if abs(x-.006)<.002 and z>.011 and y>.006:
            shell*=.81
        shades.append(min(1,shell))
    tint_vertices(obj,shades)
    for high in (cage,sculpt):
        high.hide_set(True)
        high.hide_render=True
    unwrap(obj,[(16,16,84,84)]*6)
    return obj


def sleeve():
    """Shaped garment panels folded into a turned cuff and underarm gusset."""
    rings,tints=[],[]
    sides=24
    stations=[
        (-.140,.049,.036,-.008,-.005,0),(-.119,.050,.038,-.007,-.003,.001),
        (-.084,.047,.034,-.005,-.002,.003),(-.069,.045,.035,-.005,-.001,.005),
        (-.054,.045,.034,-.001,0,.0043),(-.023,.041,.034,.003,.003,.0056),
        (-.008,.035,.028,.004,.001,.0036),(.011,.035,.027,.004,.002,.003),
        (.033,.032,.023,.003,.001,.0023),(.044,.035,.027,.003,.003,.0049),
        (.057,.032,.024,.001,.002,.0038),(.076,.031,.024,.001,.001,.0028),
        (.086,.028,.022,0,0,.0014),(.097,.029,.023,0,0,.001),
        (.101,.028,.022,0,0,.0005),(.109,.026,.020,0,0,.0004),
        (.133,.023,.017,0,0,.0003),(.140,.021,.016,0,0,.0002),
        (.143,.020,.015,0,0,0),(.142,.017,.012,0,0,0)]
    for row,(y,rx,rz,dx,dz,fold) in enumerate(stations):
        ring=[]
        for j in range(sides):
            a=j*2*pi/sides
            f=fold*(.83*cos(2*a+row*.47)+.17*cos(4*a-row*.34))
            # Two seam allowances split the broad face from the shaped gusset.
            seam=.0011 if j in (4,16) and .101>y else 0
            ring.append((dx+(rx+f+seam)*cos(a),y+fold*1.8*sin(a+row*.27),dz+(rz+f+seam)*sin(a)))
            shade=.87+.10*cos(a-.38)+.024*cos(a*3+row*.66)
            tints.append(shade*(.83 if y>=.103 else 1))
        rings.append(ring)
    obj=cap_mesh("falconfp_sleeve",rings)
    tint_vertices(obj,tints)
    uv=obj.data.uv_layers.new(name="Continuous sleeve cloth")
    for face in obj.data.polygons:
        ids=[obj.data.loops[i].vertex_index%sides for i in face.loop_indices]
        seam=0 in ids and sides-1 in ids
        for i,index in zip(face.loop_indices,ids):
            ring=obj.data.loops[i].vertex_index//sides
            v=(stations[ring][0]+.140)/.283
            uv.data[i].uv=((sides if index==0 and seam else index)/sides,v)
    return obj


def refresh_composition(source, folder):
    """Replace the lower controls and arm meshes without rebaking finishes."""
    bpy.ops.wm.open_mainfile(filepath=str(source))
    changed=("core","left_glove","sleeve")
    core=bpy.data.objects["falconfp_core"]
    shader=core.data.materials[0]
    for role in changed:
        bpy.data.objects.remove(bpy.data.objects["falconfp_"+role],do_unlink=True)
    for obj in list(bpy.data.objects):
        if obj.name.startswith(("falconfp_left_glove_construction","falconfp_left_glove_unified_sculpt")):
            bpy.data.objects.remove(obj,do_unlink=True)
    parts=receiver_parts()
    unwrap(parts[0],LAYOUTS["core"])
    for part in parts[1:]:
        swatch_uv(part)
    for part in parts:
        part.data.materials.append(shader)
    core=join("falconfp_core",parts)
    core["worldTint"]=(.22,.25,.27)
    for arm in (palm("left"),sleeve()):
        arm.data.materials.append(shader)
        arm["worldTint"]=(.22,.24,.25)
    roles=("bolt","core","fore","irons","left_glove","mag","right_glove","sleeve","stock")
    final=[bpy.data.objects["falconfp_"+role] for role in roles]
    folder.mkdir(parents=True,exist_ok=True)
    P.select(final[0],final[1:])
    bpy.ops.wm.save_as_mainfile(filepath=str(folder/"falconfp.blend"))
    bpy.ops.export_scene.gltf(filepath=str(folder/"falconfp.glb"),export_format="GLB",
                             export_apply=True,export_yup=True,export_normals=True,
                             export_texcoords=True,export_vertex_color="ACTIVE",
                             export_extras=True,export_animations=False,use_selection=True)


def build(folder,size):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    P.SIZE=size
    primary={"core":receiver_parts(),"fore":forward_parts(),"stock":stock_parts(),**moving_parts(),
             "irons":sight_parts()}
    shader=bpy.data.materials.new("Falcon near-view finish and operator geometry")
    shader.use_nodes=True
    atlas={}
    lows=[]
    highs=[]
    for role,parts in primary.items():
        for i,obj in enumerate(parts):
            if i==0 and role in LAYOUTS:
                unwrap(obj,LAYOUTS[role])
                atlas[role]=[tuple(int(v*size/256) for v in tile) for tile in LAYOUTS[role]]
                obj.data.materials.append(shader)
                highs.append(make_higher(obj,role))
                lows.append(obj)
            else:
                swatch_uv(obj)
                obj.data.materials.append(shader)
    normal=P.image("normal",True,(.5,.5,1,1))
    ao=P.image("contact",True,(1,1,1,1))
    P.bake(lows,highs,shader,normal,ao)
    color,finish=P.finish((normal,ao),atlas,tone)
    for kind,(x,y) in SWATCH_AT.items():
        rgb,rough,metal=SWATCH[kind]
        factor=size//256
        for v in range((y-3)*factor,(y+3)*factor):
            for u in range((x-3)*factor,(x+3)*factor):
                i=(v*size+u)*4
                color.pixels[i:i+4]=(*rgb,1)
                finish.pixels[i:i+4]=(1,rough,metal,1)
                normal.pixels[i:i+4]=(.5,.5,1,1)
    for im in (color,finish,normal):
        im.update()
    final=[]
    for role,parts in primary.items():
        obj=join("falconfp_"+role,parts)
        obj["worldTint"]=(.22,.25,.27)
        final.append(obj)
    for obj in (palm("right"),palm("left"),sleeve()):
        obj.data.materials.append(shader)
        obj["worldTint"]=(.22,.24,.25)
        final.append(obj)
    P.export(folder,"falconfp",final,highs,shader,color,finish,normal,ao)


if __name__=="__main__":
    args=ArgumentParser()
    args.add_argument("--out",type=Path,required=True)
    args.add_argument("--size",type=int,choices=(256,512),default=256)
    args.add_argument("--refresh-composition",type=Path)
    arguments=args.parse_args(sys.argv[sys.argv.index("--")+1:])
    if arguments.refresh_composition:
        refresh_composition(arguments.refresh_composition,arguments.out)
    else:
        build(arguments.out,arguments.size)
