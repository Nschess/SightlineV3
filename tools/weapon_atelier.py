"""Offline Blender surface atelier. Use a separate original drawing per entry.

Use a 1340 x 400 rig canvas with a registration path (-880,-190 to 460,190).
Each data-material group specifies its batch and preview fill. Draw named
side/plan/end curves. 'cut' groups supply named intersect/subtract masks.
Use axis and steps for turned profiles, loop for closed sections. Radius and
angle control local bevels, roll=0 keeps them on the editable master only.
Recess sets X / Y thresholds and tone gain for recessed left faces.
The lens island needs uv="lens", at, diameter and a reserved positive mask.
"""
from pathlib import Path
import base64
import json
import math
import struct
import xml.etree.ElementTree as ET

import bpy
import bmesh
from mathutils import Vector, Matrix

from weapon_blender import export_form


def folder(label):
    coll=bpy.data.collections.new(label)
    bpy.context.scene.collection.children.link(coll)
    return coll


def move(ob,coll):
    for old in list(ob.users_collection):
        old.objects.unlink(ob)
    coll.objects.link(ob)


def copy_mesh(ob,coll,name):
    bpy.context.view_layer.update()
    evaluated=ob.evaluated_get(bpy.context.evaluated_depsgraph_get())
    data=bpy.data.meshes.new_from_object(evaluated)
    data.transform(ob.matrix_world)
    dup=bpy.data.objects.new(name,data)
    coll.objects.link(dup)
    return dup


def edit(ob, final=False):
    bm=bmesh.new()
    bm.from_mesh(ob.data)
    bmesh.ops.remove_doubles(bm,verts=list(bm.verts),dist=.008)
    bmesh.ops.dissolve_limit(bm,angle_limit=math.radians(.14),verts=list(bm.verts),edges=list(bm.edges))
    bmesh.ops.dissolve_degenerate(bm,edges=list(bm.edges),dist=.008)
    if not final and ob.get('turned'):
        borders=[e for e in bm.edges if e.is_boundary]
        if borders:
            bmesh.ops.holes_fill(bm,edges=borders,sides=0)
            bmesh.ops.remove_doubles(bm,verts=list(bm.verts),dist=.008)
    bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
    if any(not e.is_manifold for e in bm.edges):
        raise ValueError('Open edge: '+ob.name+' '+str(sum(not e.is_manifold for e in bm.edges)))
    if final:
        # Retain broad planes and rolled highlights while giving the offline
        # reference surface a narrower radius at the major changes of plane.
        crease=bm.edges.layers.float.new('crease_edge')
        tone=bm.faces.layers.float.new('tone')
        for f in bm.faces:
            f.smooth=True
            f[tone]=ob['tone']
            center=f.calc_center_median()
            if 'recess' in ob:
                x0, y0, gain = ob['recess']
                if f.normal.x < -.98 and center.x > x0 and center.y > y0:
                    f[tone] *= gain
        for edge in bm.edges:
            angle=edge.calc_face_angle()
            edge.smooth=angle<math.radians(35)
            edge[crease]=.82 if angle>.76 else .58 if angle>.4 else .15
    bm.to_mesh(ob.data)
    bm.free()
    ob.data.update()


def omit_covered_faces(game, covered, axis_height):
    """Strip only surfaces buried in the fixed optic. Leave the editable master closed."""
    bm=bmesh.new()
    bm.from_mesh(game.data)
    eye=min(v.co.y for v in bm.verts)
    def buried(face):
        p=face.calc_center_median()
        n=face.normal
        if covered=='back':
            return n.y<-.999 and p.y<eye+.01
        if covered=='ends':
            # The lip at the eye is an exposed annulus. Keep its front faces.
            return abs(n.y)>.999 and p.y>eye+.01
        if covered=='housing':
            return p.y>eye+.01
        if covered=='bore':
            return n.x*p.x+n.z*(p.z-axis_height)<0
        raise ValueError(covered)
    hidden=[f for f in bm.faces if buried(f)]
    if not hidden or len(hidden)==len(bm.faces):
        raise ValueError('Check optical overlap: '+game.name)
    bmesh.ops.delete(bm,geom=hidden,context='FACES')
    bm.to_mesh(game.data)
    bm.free()
    game.data.update()


def player_cameras(scene):
    for layout,x in [('desktop',-184),('touch',-139)]:
        cam=bpy.data.cameras.new(layout)
        cam.sensor_fit='VERTICAL'
        cam.lens=.5*cam.sensor_height/math.tan(math.radians(72)/2)
        cam.clip_start=50
        cam.clip_end=3000
        view=bpy.data.objects.new(layout,cam)
        scene.collection.objects.link(view)
        view.location=(x,-420,200)
        view.rotation_euler=(math.pi/2,0,0)
        if layout=='desktop':
            scene.camera=view
    scene.render.resolution_x=960
    scene.render.resolution_y=540
    scene.render.resolution_percentage=100
    scene.render.threads_mode='FIXED'
    scene.render.threads=1
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type=='VIEW_3D':
                view=area.spaces.active
                view.clip_start=.1
                view.clip_end=5000
                view.region_3d.view_perspective='CAMERA'
                view.shading.color_type='MATERIAL'


def build(drawing):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene=bpy.context.scene
    player_cameras(scene)
    if not hasattr(bpy.types,'IMPORT_CURVE_OT_svg'):
        bpy.ops.preferences.addon_enable(module='io_curve_svg')
    bpy.ops.import_curve.svg(filepath=str(drawing))
    specs={}
    for group in ET.parse(drawing).iter('{http://www.w3.org/2000/svg}g'):
        for path in group.findall('{*}path'):
            if 'data-material' in group.attrib:
                if not path.get('id') or path.get('id') in specs:
                    raise ValueError('Expected unique path ID: '+str(path.get('id')))
                specs[path.get('id')]=dict(batch=group.get('data-material'),color=group.get('fill')) | path.attrib
    if not specs: raise ValueError('Missing illustration')
    art=folder('01 • Original Bezier drawings')
    cuts=folder('02 • Section and silhouette tools')
    sculpt=folder('03 • Editable casting and revolved masters')
    player=folder('04 • Low resolution player mesh')
    guide=bpy.data.objects['registration']
    coords=[p.co for s in guide.data.splines for p in s.bezier_points]
    low=Vector(tuple(min(p[k] for p in coords) for k in range(3)))
    high=Vector(tuple(max(p[k] for p in coords) for k in range(3)))
    factor=1340/(high.x-low.x)
    offset=Vector((-880,-190,0))-low*factor
    move(guide,art)
    tools={}
    for label,meta in specs.items():
        source=bpy.data.objects[label]
        src=source.data
        move(source,art)
        src.transform(Matrix.Translation(offset) @ Matrix.Scale(factor,4))
        # SVG units scale Bezier point radii as well as the pen path.
        # Re-establish unit extrusion and snap axis endpoints after conversion.
        for curve in src.splines:
            for point in curve.bezier_points:
                point.radius=1
                for k in (0,1):
                    shift=round(point.co[k])-point.co[k]
                    if abs(shift)<.12:
                        point.co[k]+=shift
                        point.handle_left[k]+=shift
                        point.handle_right[k]+=shift
        src.resolution_u=2
        profile=source.copy()
        profile.data=src.copy()
        sculpt.objects.link(profile)
        profile.name=label+' • drawing'
        kind=meta.get('axis')
        plane=meta.get('plane','side')
        depth=float(meta.get('offset','0'))
        if kind:
            # Store the traced half-section on its pivot. Blender's Screw
            # modifier retains a separate resolution for the master.
            profile.data.dimensions='3D'
            for curve in profile.data.splines:
                curve.use_cyclic_u=meta.get('loop')=='1'
            profile.data.resolution_u=2
            profile.data.fill_mode='FULL'
            profile.data.bevel_depth=0
            center=tuple(map(float,meta.get('origin','0 '+meta.get('at','0')).split()))
            profile.data.transform(Matrix.Translation((-center[0],-center[1],0)))
            axes={'depth':((0,-1,0),(0,0,1), 'Y'),
                  'up':((0,-1,0),(0,0,1),'Z'),
                  'left':((0,-1,0),(-1,0,0),'X')}
            u,v,spin=axes[kind]
            profile.matrix_world=Matrix((u,v,Vector(u).cross(Vector(v)))).transposed().to_4x4()
            blank=copy_mesh(profile,sculpt,label+' • turn')
            move(profile,art)
            blank.location=(0,-center[0],center[1])
            screw=blank.modifiers.new('Optical profile','SCREW')
            screw.axis=spin
            screw.steps=int(meta['steps'])
            screw.render_steps=48
            screw.use_merge_vertices=True
            screw.merge_threshold=.01
        else:
            profile.data.dimensions='2D'
            profile.data.fill_mode='BOTH'
            profile.data.extrude=float(meta.get('half','900'))
            u,v={'side':((0,-1,0),(0,0,1)), 'plan':((0,-1,0),(1,0,0)), 'end':((1,0,0),(0,0,1))}[plane]
            profile.matrix_world=Matrix((u,v,Vector(u).cross(Vector(v)))).transposed().to_4x4()
            profile.location={'side':(depth,0,0),'plan':(0,0,depth),'end':(0,depth,0)}[plane]
            if meta['batch']=='cut':
                tools[label]=copy_mesh(profile,cuts,label+' • tool')
                edit(tools[label])
                move(profile,art)
    for label,meta in specs.items():
        if meta['batch']=='cut': continue
        source=bpy.data.objects[label+(' • turn' if meta.get('axis') else ' • drawing')]
        solid=copy_mesh(source,sculpt,label+' • master')
        solid['turned']=bool(meta.get('axis'))
        move(source,art)
        edit(solid)
        for mode,op in [('intersect','INTERSECT'),('subtract','DIFFERENCE')]:
            for tool in meta.get(mode,'').split():
                mod=solid.modifiers.new(tool,'BOOLEAN')
                mod.object=tools[tool]
                mod.operation=op
                mod.solver='EXACT'
        radius=float(meta.get('radius',0))
        if radius:
            bevel=solid.modifiers.new('Controlled edge','BEVEL')
            bevel.width=radius
            bevel.limit_method='ANGLE'
            bevel.angle_limit=math.radians(float(meta.get("angle",44)))
            bevel.segments=1
            bevel.use_clamp_overlap=True
            bevel.show_viewport=meta.get('roll','1')=='1'
        game=copy_mesh(solid,player,'Game • '+label)
        if radius:
            bevel.show_viewport=True
            bevel.segments=4
        game['batch']=meta['batch']
        game['tone']=float(meta.get('tone',1))
        game['decal']=int(meta.get('mask',0))
        if 'recess' in meta:
            game['recess']=tuple(map(float,meta['recess'].split()))
        game['source']=solid.name
        edit(game,True)
        if 'covered' in meta:
            omit_covered_faces(game,meta['covered'],float(meta['at']))
        data=game.data
        if not data.polygons:raise ValueError('Empty drawing '+label)
        if meta.get('uv')=='lens':
            # Hand placed, circular optical island, +V at the top in game.
            layer=data.uv_layers.new(name='Ocular')
            diameter=float(meta['diameter'])
            y=float(meta['at'])
            for loop in data.loops:
                p=data.vertices[loop.vertex_index].co
                layer.data[loop.index].uv=(.5+p.x/diameter,.5+(p.z-y)/diameter)
        mat=bpy.data.materials.new(label)
        mat.diffuse_color=tuple((v/255)**2.2 for v in bytes.fromhex(meta['color'][1:]))+(1,)
        mat.metallic=.48 if meta.get('metal',meta['batch'] in ('optic','saddle')) in (True,'1') else .04
        mat.roughness=.45 if mat.metallic>.3 else .72
        data.materials.clear()
        data.materials.append(mat)
        sub=game.modifiers.new('Limit surface','SUBSURF')
        sub.levels=0
        sub.render_levels=int(meta.get('sub',1))
        weight=game.modifiers.new('Panel weighting','WEIGHTED_NORMAL')
        weight.keep_sharp=True
        weight.weight=52
        data.calc_loop_triangles()
        print(label,len(data.loop_triangles))
    for cl in [art,sculpt,cuts]:
        cl.hide_viewport=True
        cl.hide_render=True
    bpy.ops.object.select_all(action='DESELECT')
    bpy.context.view_layer.update()


def export_scene(target, batches):
    """Export the normal-transferred game mesh, then place authored lens islands."""
    raw = target / 'raw'
    scene = bpy.context.scene
    export_form(scene, batches, raw)
    payload = json.loads((raw / 'form.json').read_bytes())
    islands = {}
    for obj in scene.objects:
        batch = obj.get('batch')
        if batch not in batches or obj.type != 'MESH':
            continue
        layer = obj.data.uv_layers.get('Ocular')
        if not layer:
            continue
        mask = obj['decal']
        if not mask:
            raise ValueError('Optical island requires a dedicated mask')
        uv = islands.setdefault((batch, mask), {})
        for loop in obj.data.loops:
            p = obj.matrix_world @ obj.data.vertices[loop.vertex_index].co
            key = position_key((p.x, p.z, -p.y))
            pair = encode_uv(layer.data[loop.index].uv)
            if uv.setdefault(key, pair) != pair:
                raise ValueError('Split UV at shared optical vertex')
    for (batch, mask), uv in islands.items():
        n, encoded = payload[batch]
        blob = bytearray(base64.b64decode(encoded))
        seen = set()
        for i in range(n):
            if blob[15*n + 3*i + 1] != mask:
                continue
            key = bytes(blob[12*i:12*i+12])
            blob[18*n+2*i:18*n+2*i+2] = uv[key]
            seen.add(key)
        if seen != uv.keys():
            raise ValueError('Optical topology changed')
        payload[batch][1] = base64.b64encode(blob).decode()
    with (target / 'form.json').open('xb') as out:
        out.write((json.dumps(payload, separators=(',', ':'))+'\n').encode('ascii'))


def position_key(p):
    # Match the exporter's float32 rounding, including coincident split normals.
    return struct.pack('<3f', *(v*.001 for v in p))


def encode_uv(pair):
    if len(pair) != 2 or not all(0 <= t <= 1 for t in pair):
        raise ValueError('UV outside island: '+str(pair))
    return bytes(round(t*255) for t in pair)


def author(drawing, batches, target, from_scene=False):
    """Build a fresh editable scene or export edits from the open .blend."""
    drawing, target = Path(drawing).resolve(), Path(target).resolve()
    scene_path = target / (drawing.stem+'.blend')
    if scene_path.exists() or (target / 'form.json').exists():
        raise FileExistsError('Choose a fresh output directory')
    target.mkdir(parents=True, exist_ok=True)
    if not from_scene:
        build(drawing)
        bpy.ops.wm.save_as_mainfile(filepath=str(scene_path), compress=True)
    export_scene(target, batches)
