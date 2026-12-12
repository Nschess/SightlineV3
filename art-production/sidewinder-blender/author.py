
"""Author the Sidewinder in Blender and export its existing visual bind.

Design coordinates are in millimetres in the game's Y-up viewmodel space.
The .blend retains the editable mesh and finish material.
"""
import argparse
import math
from pathlib import Path
import sys

import bpy
from mathutils import Vector
from mathutils.geometry import delaunay_2d_cdt


# Landmarks in the production visual bind. The sweep below the rail leads
# into the squared guard knuckle and the tapered backstrap.
FRAME = [
    (-171,9,.6),(-161,15,.4),(-83,15.6,.5),(-57,12,.6),(37,13,.8),
    (53,8,1.3),(55,-8,1.2),(47,-19,2.3),(44,-32,2.2),
    (47,-61,2.2),(60,-115,1.7),(58,-128,1.8),(51,-132,1.2),
    (15,-131,1.9),(7,-120,1.7),(-1,-92,2.4),(-9,-69,2.4),
    (-22,-55,2.5),(-62,-56,1.9),(-76,-49,2.1),(-85,-39,1.5),
    (-90,-24,1.4),(-98,-19,1.6),(-147,-18,1.0),(-164,-11,.9),(-170,-3,.8),
]
GUARD = [
    (-81,-23,1.25),(-73,-19,1.35),(-34,-16,1.4),(-25,-21,1.8),
    (-24,-33,1.6),(-35,-44,1.9),(-62,-46,1.3),(-71,-41,1.3),(-78,-32,1.1),
]
GRIP = [
    (1,-62,1.0),(10,-52,1.4),(39,-48,1.4),(45,-62,1.2),(55,-113,1.1),
    (50,-124,1.0),(19,-123,1.2),(14,-116,.8),
]
RAIL = [
    (-162,6,.45),(-155,11,.45),(-88,12,.5),(-69,9,.5),
    (-83,3,.6),(-104,-2,.5),(-159,-2,.45),
]
REGIONS = {
    "slide":((4,4,248,59),(-188,49,10,55)),
    "frame":((4,71,248,155),(-175,68,-135,17)),
    "alloy_edge":((4,233,72,19),(-190,69,-146,55)),
    "polymer_edge":((84,233,56,19),(-190,69,-146,55)),
    "recess":((148,233,40,19),(-190,69,-146,55)),
    "pad":((196,233,56,19),(-190,69,-146,55)),
}
# Linear tints also reach the world bake, which shades with vertex colors.
STEEL = (.54,.63,.70,1)
HONE = (.64,.71,.76,1)
RAIL_STEEL = (.25,.30,.35,1)
DARK_STEEL = (.15,.185,.22,1)
POLYMER = (.369,.365,.322,1)
POLYMER_EDGE = (.38,.375,.326,1)
CHANNEL = (.17,.17,.15,1)
RUBBER = (.13,.144,.139,1)


def fillet(points):
    result=[]
    for i,(z,y,radius) in enumerate(points):
        p=Vector((z,y))
        previous=Vector(points[i-1][:2])-p
        following=Vector(points[(i+1)%len(points)][:2])-p
        a=p+previous.normalized()*min(radius,previous.length*.35)
        b=p+following.normalized()*min(radius,following.length*.35)
        for t in ((0,.5,1) if radius>=1.2 else (0,1)):
            result.append(a*(1-t)**2+p*2*t*(1-t)+b*t*t)
    return result


def area(ring):
    return sum(a.x*b.y-b.x*a.y for a,b in zip(ring,ring[1:]+ring[:1]))


def inset(ring, amount):
    sign=1 if area(ring)>0 else -1
    output=[]
    for i,p in enumerate(ring):
        previous=(p-ring[i-1]).normalized()
        following=(ring[(i+1)%len(ring)]-p).normalized()
        a=Vector((-previous.y,previous.x))*sign
        b=Vector((-following.y,following.x))*sign
        bisector=(a+b).normalized()
        output.append(p+bisector*amount/max(.47,bisector.dot(a)))
    return output


def inside(p,ring):
    hit=False
    for a,b in zip(ring,ring[1:]+ring[:1]):
        if (a.y>p.y)!=(b.y>p.y) and p.x<a.x+(p.y-a.y)*(b.x-a.x)/(b.y-a.y):
            hit=not hit
    return hit


def triangulate(rings):
    verts=[]
    edges=[]
    for ring in rings:
        start=len(verts)
        verts.extend(ring)
        edges.extend((start+i,start+(i+1)%len(ring)) for i in range(len(ring)))
    out,_,faces,origin,_,_=delaunay_2d_cdt(verts,edges,[],0,1e-6)
    result=[]
    for face in faces:
        center=sum((out[i] for i in face),Vector((0,0)))/len(face)
        if inside(center,rings[0]) and not any(inside(center,hole) for hole in rings[1:]):
            if any(len(origin[i])!=1 for i in face):
                raise ValueError('Intersecting cheek or guard contours')
            result.append(tuple(origin[i][0] for i in face))
    if not result:
        raise ValueError('Empty cheek triangulation')
    return result


def uv(p,region,normal):
    (u,v,w,h),(z0,z1,y0,y1)=REGIONS[region]
    x,y,z=p
    s=(z-z0)/(z1-z0)
    t=(y1-y)/(y1-y0)
    if region.endswith("edge"):
        nx,ny,nz=map(abs,normal)
        if nz>max(nx,ny):
            s=(x+22)/44
        elif ny>nx:
            t=(22-x)/44
    return ((u+.5+(w-1)*min(1,max(0,s)))/256,
            1-(v+.5+(h-1)*min(1,max(0,t)))/256)


class ArtMesh:
    def __init__(self,name):
        self.name=name
        self.positions=[]
        self.faces=[]
        self.finishes=[]

    def vertices(self,points):
        ids=list(range(len(self.positions),len(self.positions)+len(points)))
        self.positions.extend(Vector(point) for point in points)
        return ids

    def face(self,ids,region,color,outward=None):
        a,b,c=(self.positions[i] for i in ids[:3])
        normal=(b-a).cross(c-a)
        if normal.length_squared<1e-12:
            raise ValueError(f"Degenerate face on {self.name}")
        if outward is not None and normal.dot(Vector(outward))<0:
            ids=tuple(reversed(ids))
            normal=-normal
        self.faces.append(tuple(ids))
        self.finishes.append((region,color,normal.normalized()))

    def create(self,material):
        mesh=bpy.data.meshes.new(self.name+" authored topology")
        # Blender Z-up to glTF Y-up is the inverse of this transformation.
        mesh.from_pydata([(x*.001,-z*.001,y*.001) for x,y,z in self.positions],[],self.faces)
        mesh.update()
        if mesh.validate(verbose=False):
            raise ValueError(f"Invalid source topology for {self.name}")
        # Check connected orientation before modifiers and export.
        edges={}
        for face in self.faces:
            for a,b in zip(face,face[1:]+face[:1]):
                key=(min(a,b),max(a,b))
                edges.setdefault(key,[]).append(a<b)
        if any(sorted(pair)!=[False,True] for pair in edges.values()):
            raise ValueError(f"Open or reversed edge on {self.name}")

        tex=mesh.uv_layers.new(name="Sidewinder atlas")
        color=mesh.color_attributes.new(name="Coating tint",type="FLOAT_COLOR",domain="CORNER")
        for poly in mesh.polygons:
            region,tint,normal=self.finishes[poly.index]
            poly.use_smooth=True
            for loop_id in poly.loop_indices:
                pos=self.positions[mesh.loops[loop_id].vertex_index]
                tex.data[loop_id].uv=uv(pos,region,normal)
                color.data[loop_id].color=tint

        obj=bpy.data.objects.new(self.name,mesh)
        bpy.context.scene.collection.objects.link(obj)
        obj.data.materials.append(material)
        mesh.set_sharp_from_angle(angle=math.radians(72))
        normals=obj.modifiers.new("Face weighted normals","WEIGHTED_NORMAL")
        normals.keep_sharp=True
        normals.weight=45
        return obj


def profile_shell(asset,outer,hole,width,radius,region,edge_region,color,edge_color,pockets=()):
    loops=[fillet(outer)]
    if hole:
        loops.append(fillet(hole))
    cheeks=[inset(loop,radius if i==0 else -radius) for i,loop in enumerate(loops)]
    pocket_loops=[fillet(contour) for contour,_,_,_ in pockets]
    caps=triangulate(cheeks+pocket_loops)
    banks={-1:[],1:[]}
    for side in (-1,1):
        for loop,cheek in zip(loops,cheeks):
            rings=[]
            # A narrow edge break beside a planar cheek. Each rail has a
            # visible purpose across the large faces and the opening.
            for step,shrink in ((0,1),(.34,.40),(1,0)):
                band=[a.lerp(b,step) for a,b in zip(loop,cheek)]
                rings.append(asset.vertices([(side*(width(p.x,p.y)-shrink*radius),p.y,p.x) for p in band]))
            banks[side].append(rings)

    for side in (-1,1):
        face_ids=[i for rings in banks[side] for i in rings[-1]]
        for rim,(_,depth,inside_region,inside_color) in zip(pocket_loops,pockets):
            center=sum(rim,Vector((0,0)))/len(rim)
            deck=[p.lerp(center,.055) for p in rim]
            lips=asset.vertices([(side*width(p.x,p.y),p.y,p.x) for p in rim])
            floor=asset.vertices([(side*(width(p.x,p.y)-depth),p.y,p.x) for p in deck])
            face_ids.extend(lips)
            sign=1 if area(rim)>0 else -1
            for i,a in enumerate(rim):
                j=(i+1)%len(rim)
                d=(rim[j]-a).normalized()
                asset.face((lips[i],lips[j],floor[j],floor[i]),"recess",CHANNEL,
                           (side*.5,sign*d.x,-sign*d.y))
            for triangle in triangulate([deck]):
                asset.face(tuple(floor[i] for i in triangle),inside_region,inside_color,(side,0,0))
        for triangle in caps:
            asset.face(tuple(face_ids[i] for i in triangle),region,color,(side,0,0))
    for which,loop in enumerate(loops):
        sign=(1 if area(loop)>0 else -1)*(-1 if which else 1)
        for i,a in enumerate(loop):
            j=(i+1)%len(loop)
            direction=loop[j]-a
            outward=(0,-sign*direction.x,sign*direction.y)
            left,right=banks[-1][which],banks[1][which]
            asset.face((left[0][i],left[0][j],right[0][j],right[0][i]),
                        edge_region,color,outward)
            for side,rings in ((-1,left),(1,right)):
                unit=Vector(outward).normalized()
                for rail in range(len(rings)-1):
                    a,b=rings[rail],rings[rail+1]
                    asset.face((a[i],a[j],b[j],b[i]),edge_region,edge_color,
                                (side*.70,unit.y,unit.z))


def frame(material):
    model=ArtMesh("frame")
    def width(z,y):
        grip_palm=max(0,min(1,(-38-y)/66))*max(0,1-abs(z-30)/52)
        return 15.45 + 1.4*grip_palm - .009*max(0,-115-z)
    profile_shell(model,FRAME,GUARD,width,1.2,"frame","polymer_edge",POLYMER,POLYMER_EDGE,
                  ((GRIP,1.05,"frame",RUBBER),(RAIL,1.25,"polymer_edge",CHANNEL)))
    land=[(-168,11,.55),(-156,17.55,.75),(35,17.55,.60),(48,16,.60),
          (47,10,.55),(-161,8,.65)]
    profile_shell(model,land,None,lambda z,y:12.2,.18,
                  "recess","recess",DARK_STEEL,RAIL_STEEL)
    return model.create(material)


def slide_section(z,half,low,high,pocket=0,relief=0):
    return [
        (-half+2,low,z),(half-2,low,z),(half,low+1.8,z),
        (half,low+5.4,z),(half-.75-pocket,low+6.5,z),
        (half-.78-pocket,high-10.3-.35*relief,z),
        (half-1.8,high-8.4-.55*relief,z),(half-6.5,high-1.1-relief,z),
        (3.1,high-.6-relief,z),(-1.2,high-.45,z),
        (-half+6.5,high-1.1,z),(-half+1.8,high-8.4,z),
        (-half+.78-pocket,high-10.3,z),(-half+.75-pocket,low+6.5,z),
        (-half,low+5.4,z),(-half,low+1.8,z),
    ]


def cut_cheek(model,corners,centers,side):
    """Integrate the serrated panels into the cheek with shared rim vertices."""
    points=[model.positions[i] for i in corners]
    outer=[Vector((p.z,p.y)) for p in points]
    x0,x1=points[0].x,points[2].x
    z0,z1=points[0].z,points[2].z
    y0,y1=min(p.y for p in points),max(p.y for p in points)

    def land(z,y,depth=0):
        blend=(z-z0)/(z1-z0)
        # The cheek edge has a small inward draft near its upper plane.
        x=x0+(x1-x0)*blend
        x-=side*(depth+.029*(y-(y0+y1)*.5))
        return x,y,z

    rims=[]
    ids=list(corners)
    for z in centers:
        rim=[Vector((z-1.55,25.5)),Vector((z+1.25,25.5)),
             Vector((z+4.4,38.4)),Vector((z+1.6,38.4))]
        center=sum(rim,Vector((0,0)))*.25
        deck=[p.lerp(center,.28) for p in rim]
        lip_ids=model.vertices([land(*p) for p in rim])
        floor_ids=model.vertices([land(*p,.85) for p in deck])
        ids.extend(lip_ids)
        rims.append(rim)
        for i in range(len(rim)):
            j=(i+1)%len(rim)
            dr=(rim[j]-rim[i]).normalized()
            model.face((lip_ids[i],lip_ids[j],floor_ids[j],floor_ids[i]),
                       "alloy_edge",RAIL_STEEL,(side*.5,dr.x,-dr.y))
        model.face(floor_ids,"recess",DARK_STEEL,(side,0,0))
    for face in triangulate([outer]+rims):
        model.face(tuple(ids[i] for i in face),"slide",STEEL,(side,0,0))


def slide(material):
    model=ArtMesh("slide")
    # Long flats and short transition stations define the nose and tail.
    # The right shoulder steps down locally around the bright inset.
    stations=[
        (-182,12.4,19.4,44.2),(-177.5,13.5,18.8,46.2),(-159,16,16.5,51.4),
        (-142,16.35,16.3,51.6,.85),(-83,16.5,16.3,51.6,.9),
        (-76,16.5,16.3,51.6,1.45),(-70,16.5,16.3,51.6,1.45,6.8),
        (-24,16.5,16.3,51.6,1.45,6.8),(-18,16.5,16.3,51.6,1.45),
        (-12,16.5,16.3,51.6,.6),(28,16.45,16.3,51.6,.6),
        (38,15.9,17.0,50.2),(45,13.8,19.1,46.8),
    ]
    rings=[model.vertices(slide_section(*station)) for station in stations]
    for i,(a,b) in enumerate(zip(rings,rings[1:])):
        for edge in range(len(a)):
            following=(edge+1)%len(a)
            region,color="alloy_edge",STEEL
            if edge in (3,13):
                region,color="alloy_edge",HONE
            elif edge in (4,12):
                region,color="slide",STEEL
            elif edge in (1,2,14,15):
                region,color="recess",RAIL_STEEL
            elif edge in (5,11):
                region,color="alloy_edge",HONE
            elif edge in (6,7,9,10):
                color=STEEL
            elif edge==8:
                color=DARK_STEEL if 5<=i<=7 else RAIL_STEEL
            if 6<=i<=7 and edge in (5,6):
                region,color="recess",DARK_STEEL
            if 6==i and edge==7:
                region,color="alloy_edge",HONE
            corners=(a[edge],a[following],b[following],b[edge])
            patterns={3:(-134,-124,-114,-104,-94),9:(-6,2,10,18)}
            if i in patterns and edge in (4,12):
                cut_cheek(model,corners,patterns[i],1 if edge==4 else -1)
            else:
                model.face(corners,region,color)
    model.face(tuple(reversed(rings[0])),"alloy_edge",RAIL_STEEL)
    model.face(tuple(rings[-1]),"alloy_edge",DARK_STEEL)
    return model.create(material)


def magazine(material):
    model=ArtMesh("magazine")
    body=[(-4,-48,1),(35,-44,1),(43,-52,1.5),(50,-108,1.5),(48,-126,1.2),
          (10,-127,1.4),(5,-119,1.4),(-1,-83,1)]
    heel=[(1,-122,1),(42,-121,1),(53,-126,1.4),(52,-134,1.4),
          (46,-139,1.2),(12,-141,1),(3,-137,1.2),(1,-131,1.2)]
    profile_shell(model,body,None,lambda z,y:11.8,.9,
                  "recess","alloy_edge",RAIL_STEEL,STEEL)
    profile_shell(model,heel,None,lambda z,y:15.8,1.15,
                  "pad","polymer_edge",RUBBER,POLYMER_EDGE)
    return model.create(material)


def load_map(nodes,directory,name,label,linear):
    node=nodes.new("ShaderNodeTexImage")
    node.label=label
    node.image=bpy.data.images.load(str(directory/(name+".png")))
    node.image.name=name
    if linear:
        node.image.colorspace_settings.name="Non-Color"
    node.image.pack()
    return node


def authored_material(directory):
    material=bpy.data.materials.new("Sidewinder / satin graphite and mineral polymer")
    material.use_nodes=True
    nodes=material.node_tree.nodes
    links=material.node_tree.links
    shader=nodes.get("Principled BSDF")
    color=load_map(nodes,directory,"color","Albedo and handling marks",False)
    finish=load_map(nodes,directory,"finish","Green roughness / blue metalness",True)
    normal=load_map(nodes,directory,"normal","Serrations and grip relief",True)
    # Atlas color is intentionally neutral; the vertex tint carries substrate
    # color into Sightline's single-draw world bake.
    links.new(color.outputs["Color"],shader.inputs["Base Color"])
    channels=nodes.new("ShaderNodeSeparateColor")
    links.new(finish.outputs["Color"],channels.inputs["Color"])
    links.new(channels.outputs["Green"],shader.inputs["Roughness"])
    links.new(channels.outputs["Blue"],shader.inputs["Metallic"])
    tangent=nodes.new("ShaderNodeNormalMap")
    tangent.inputs["Strength"].default_value=.65
    links.new(normal.outputs["Color"],tangent.inputs["Color"])
    links.new(tangent.outputs["Normal"],shader.inputs["Normal"])
    shader.location=(480,140)
    for i,node in enumerate((color,finish,normal)):
        node.location=(-450,340-i*320)
    channels.location=(-40,60)
    tangent.location=(-40,-260)
    return material


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument("--maps",type=Path,required=True)
    parser.add_argument("--out",type=Path,required=True)
    args=parser.parse_args(sys.argv[sys.argv.index("--")+1:])
    args.out.mkdir(parents=True,exist_ok=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.preferences.filepaths.save_version=0
    material=authored_material(args.maps)
    meshes=[frame(material),slide(material),magazine(material)]
    bpy.context.view_layer.objects.active=meshes[0]
    for obj in meshes:
        obj.select_set(True)
        obj["Sightline visual group"]=obj.name
        obj["Origin"]= "Existing Sidewinder viewmodel bind; cosmetic mesh only."
    bpy.context.scene.unit_settings.system="METRIC"
    bpy.ops.wm.save_as_mainfile(filepath=str(args.out/"sidewinder.blend"))
    bpy.ops.export_scene.gltf(filepath=str(args.out/"sidewinder.glb"),export_format="GLB",
                             export_apply=True,export_yup=True,export_animations=False,
                             export_normals=True,export_texcoords=True,export_vertex_color="ACTIVE",
                             use_selection=True,export_image_format="AUTO")


if __name__=="__main__":
    main()
