"""Blender hard-surface helpers for original Sightline visual assets.

Author in game metres with Y up. Bake high-to-low surface relief and contact
shading in background mode, then export the shaded low cage to glTF.
"""
from array import array
from math import radians
from pathlib import Path

import bmesh
import bpy
from mathutils import Vector
from mathutils.geometry import delaunay_2d_cdt

SIZE = 512


def coordinates(x, y, z):
    return (x, -z, y)


def caps(loops):
    vertices = []
    edges = []
    for ring in loops:
        offset = len(vertices)
        vertices.extend(Vector(p) for p in ring)
        edges.extend((offset+i, offset+(i+1)%len(ring)) for i in range(len(ring)))
    _, _, faces, origin, _, _ = delaunay_2d_cdt(vertices,edges,[],1,1.e-8)

    def inside(x,y,ring):
        return sum((a[1]>y)!=(b[1]>y) and x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0]
                   for a,b in zip(ring,ring[1:]+ring[:1])) % 2

    result=[]
    for face in faces:
        if any(len(origin[index])!=1 for index in face):
            raise ValueError("An outline intersects an inset boundary")
        face=[origin[index][0] for index in face]
        x,y=(sum(vertices[i][j] for i in face)/len(face) for j in range(2))
        if inside(x,y,loops[0]) and not any(inside(x,y,h) for h in loops[1:]):
            result.append(face)
    return result


def shell(name, outline, half_width, holes=(), center=0):
    """Model the shape as a profile with continuous walls and real openings."""
    loops=[outline,*holes]
    profile=[p for ring in loops for p in ring]
    count=len(profile)
    vertices=[]
    for side in (-1,1):
        for z,y in profile:
            half=half_width(z,y) if callable(half_width) else half_width
            vertices.append(coordinates(center+side*half,y,z))
    base=caps(loops)
    faces=[tuple(face) for face in base]+[tuple(i+count for i in face) for face in base]
    offset=0
    for ring in loops:
        for i in range(len(ring)):
            a=offset+i
            b=offset+(i+1)%len(ring)
            faces.append((a,b,b+count,a+count))
        offset+=len(ring)
    mesh=bpy.data.meshes.new(name)
    mesh.from_pydata(vertices,[],faces)
    bm=bmesh.new()
    bm.from_mesh(mesh)
    if any(not edge.is_manifold for edge in bm.edges):
        raise ValueError(f"Open edit cage for {name}")
    bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
    bm.to_mesh(mesh)
    bm.free()
    obj=bpy.data.objects.new(name,mesh)
    bpy.context.collection.objects.link(obj)
    return obj


def select(active, others=()):
    bpy.ops.object.select_all(action="DESELECT")
    for obj in (*others,active):
        obj.select_set(True)
    bpy.context.view_layer.objects.active=active


def bevel(obj, width, segments, shade=True):
    select(obj)
    modifier=obj.modifiers.new("Controlled edge bevels","BEVEL")
    modifier.limit_method="ANGLE"
    modifier.angle_limit=radians(36)
    modifier.width=width
    modifier.segments=segments
    modifier.harden_normals=True
    bpy.ops.object.modifier_apply(modifier=modifier.name)
    if shade:
        for face in obj.data.polygons:
            face.use_smooth=True
        obj.data.set_sharp_from_angle(angle=radians(68))
        normal=obj.modifiers.new("Weighted panel normals","WEIGHTED_NORMAL")
        normal.keep_sharp=True
        bpy.ops.object.modifier_apply(modifier=normal.name)


def copy(obj,name):
    new=obj.copy()
    new.data=obj.data.copy()
    new.name=name
    bpy.context.collection.objects.link(new)
    return new


def recess(obj, outline, outer_width, centers):
    """Carve shallow visual recesses into the high source only."""
    for center in centers:
        cutter=shell("Relief cutter",outline,outer_width,center=center)
        select(obj)
        cut=obj.modifiers.new("Recess","BOOLEAN")
        cut.operation="DIFFERENCE"
        cut.solver="EXACT"
        cut.object=cutter
        bpy.ops.object.modifier_apply(modifier=cut.name)
        bpy.data.objects.remove(cutter,do_unlink=True)


def uv_project(obj, start_row, palette):
    """Give both presentation sides dedicated islands, plus three trim bands."""
    # Every part occupies a distinct row. Island gutters protect mips and bakes.
    tiles=[(8,start_row+5,238,91),(266,start_row+5,238,91),
           (8,start_row+105,248,37),(276,start_row+105,120,37),
           (408,start_row+105,44,37),(460,start_row+105,44,37)]
    tiles=[tuple(round(value*SIZE/512) for value in tile) for tile in tiles]
    mesh=obj.data
    uv=mesh.uv_layers.new(name="Finish atlas")
    obj["worldTint"]=list(palette)
    positions=[(v.co.x,v.co.z,-v.co.y) for v in mesh.vertices]
    limits=[(min(p[i] for p in positions),max(p[i] for p in positions)) for i in range(3)]
    for face in mesh.polygons:
        n=(face.normal.x,face.normal.z,-face.normal.y)
        axis=max(range(3),key=lambda i:abs(n[i]))
        tile=axis*2+int(n[axis]<0)
        axes=[(2,1),(2,0),(0,1)][axis]
        x,y,w,h=tiles[tile]
        for loop in face.loop_indices:
            pos=positions[mesh.loops[loop].vertex_index]
            s,t=((pos[i]-limits[i][0])/(limits[i][1]-limits[i][0]) for i in axes)
            uv.data[loop].uv=((x+.5+s*(w-1))/SIZE,(y+.5+t*(h-1))/SIZE)
    return tiles


def image(name, linear=False, blank=(0,0,0,1)):
    out=bpy.data.images.new(name,width=SIZE,height=SIZE,alpha=False)
    out.colorspace_settings.name="Non-Color" if linear else "sRGB"
    out.generated_color=blank
    return out


def bake(lows,highs,shader,normal,ao):
    scene=bpy.context.scene
    scene.render.engine="CYCLES"
    scene.cycles.device="CPU"
    scene.cycles.samples=8
    scene.render.threads_mode="FIXED"
    scene.render.threads=2
    scene.render.bake.use_selected_to_active=True
    scene.render.bake.margin=max(2,round(6*SIZE/512))
    scene.render.bake.cage_extrusion=.0025
    scene.render.bake.max_ray_distance=.012
    world=bpy.data.worlds.new("Local contact")
    scene.world=world
    world.light_settings.distance=.045
    nodes=shader.node_tree.nodes
    target=nodes.new("ShaderNodeTexImage")
    try:
        for map_type,destination in (("NORMAL",normal),("AO",ao)):
            target.image=destination
            nodes.active=target
            for index,(low,high) in enumerate(zip(lows,highs)):
                select(low, [high] if map_type=="NORMAL" else highs)
                scene.render.bake.use_clear=index==0
                bpy.ops.object.bake(type=map_type)
    finally:
        nodes.remove(target)


def rgb_image(name,pixels,linear=False):
    out=image(name,linear)
    rgba=array("f",[1.0])*(SIZE*SIZE*4)
    for i,(r,g,b) in enumerate(pixels):
        rgba[4*i:4*i+3]=array("f",(r,g,b))
    out.pixels.foreach_set(rgba)
    out.update()
    return out


def finish(images, atlas, palette):
    """Paint matched albedo and roughness fields. Baked AO is kept as a source."""
    _,ao=images
    contact=array("f",[1.0])*(SIZE*SIZE*4)
    ao.pixels.foreach_get(contact)
    base=[(.20,.23,.20)]*(SIZE*SIZE)
    pbr=[(1,.62,.10)]*(SIZE*SIZE)
    margin=max(2,round(5*SIZE/512))
    for name,tiles in atlas.items():
        for face,(x,y,w,h) in enumerate(tiles):
            for j in range(-margin,h+margin):
                for i in range(-margin,w+margin):
                    u=max(0,min(1,i/(w-1)))
                    v=max(0,min(1,j/(h-1)))
                    index=(y+j)*SIZE+x+i
                    tone,rough,metal=palette(name,face,u,v)
                    # A small multiplier sits in the color atlas for clients
                    # which do not have a second AO UV channel.
                    a=.87+.13*contact[index*4]
                    base[index]=tuple(min(1,max(0,c*a)) for c in tone)
                    pbr[index]=(1,rough,metal)
    return rgb_image("albedo",base),rgb_image("finish",pbr,True)


def shader_map(shader, name, image_data):
    node=shader.node_tree.nodes.new("ShaderNodeTexImage")
    node.label=name
    node.image=image_data
    return node


def export(folder, name, lows, highs, material, color, finish_map, normal, ao):
    folder=Path(folder)
    folder.mkdir(parents=True,exist_ok=True)
    for item in (color,finish_map,normal,ao):
        item.filepath_raw=str(folder/(item.name+".png"))
        item.file_format="PNG"
        item.save()
        item.pack()
    bsdf=material.node_tree.nodes.get("Principled BSDF")
    nodes=material.node_tree.nodes
    links=material.node_tree.links
    base=shader_map(material,"Color and subtle baked contact",color)
    finish_node=shader_map(material,"Roughness and metallic",finish_map)
    normal_node=shader_map(material,"Baked high to low",normal)
    separation=nodes.new("ShaderNodeSeparateColor")
    normal_convert=nodes.new("ShaderNodeNormalMap")
    normal_convert.inputs["Strength"].default_value=.70
    links.new(base.outputs["Color"],bsdf.inputs["Base Color"])
    links.new(finish_node.outputs["Color"],separation.inputs["Color"])
    links.new(separation.outputs["Green"],bsdf.inputs["Roughness"])
    links.new(separation.outputs["Blue"],bsdf.inputs["Metallic"])
    links.new(normal_node.outputs["Color"],normal_convert.inputs["Color"])
    links.new(normal_convert.outputs["Normal"],bsdf.inputs["Normal"])
    for obj in highs:
        obj.hide_set(True)
        obj.hide_render=True
    select(lows[0],lows[1:])
    bpy.ops.wm.save_as_mainfile(filepath=str(folder/(name+".blend")))
    bpy.ops.export_scene.gltf(filepath=str(folder/(name+".glb")),export_format="GLB",
                             export_apply=True,export_yup=True,export_normals=True,
                             export_texcoords=True,export_vertex_color="ACTIVE",
                             export_extras=True,export_animations=False,use_selection=True)
