"""Sightline Blender surface tools. Offline authoring only.

The artist supplies the topology, crease layout, proportion, materials and
motion groups. No weapon silhouette, camera, palette or part library lives here.
Use inside Blender 5.2 with the project form gate and an ID-specific packer.
"""
from pathlib import Path
import base64
import hashlib
import json
import math
import struct
import subprocess

import bmesh
import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree


def surface(name, field, grid, creases, pockets=(), windows=(), wrap=False, tone=1, sub=0, values=None,
            *, material, collection, before_edges=None, after_edges=None):
    """Import one artist-authored half surface in rig units.

    Points are (depth, height, half breadth). Rows a,b,... and columns 0,1,...
    address shared vertices. Zero breadth welds the two sides. A window joins
    opposing borders. A pocket has explicit inside points and a face tone.
    Optional per-asset BMesh edits receive (mesh, tone_layer, crease_layer).
    """
    # Import the drawn half mesh, including changes of topology at openings.
    cols=len(grid[0])
    if cols < 2 or len(grid) < 2 or any(len(r)!=cols for r in grid):
        raise ValueError("Invalid patch dimensions for "+name)
    pts=[v for r in grid for v in r]
    def index(s):
        return (ord(s[0])-97)*cols+int(s[1:])
    def row(i):
        return list(range(i*cols,(i+1)*cols))
    def col(i):
        return [j*cols+i for j in range(len(grid))]
    def edges(loop):
        return list(zip(loop,loop[1:]+loop[:1]))
    cells=[(a,b,c,d) for i in range(len(grid)-1)
           for a,b,c,d in zip(row(i),row(i)[1:],row(i+1)[1:],row(i+1))]
    faces=[]
    weights={}
    def crease(loop,k,closed=False):
        for v,w in (edges(loop) if closed else zip(loop,loop[1:])):
            weights[tuple(sorted([v,w]))]=k
    for item in creases.split():
        if item[0]=='.':
            strength=float(item)
        elif len(item)==1:
            crease(row(ord(item)-97),strength)
        else:
            a,b=map(index,item.split('-'))
            crease(list(range(a,b+1,cols if b%cols==a%cols else 1)),strength)
    tags={}
    def border(s):
        rim=list(map(index,s.split()))
        removed=[f for f in cells if set(f)<=set(rim)]
        if not removed: raise ValueError(name+" missing patch "+s)
        for f in removed: cells.remove(f)
        crease(rim,.78,True)
        return rim
    def join(a,b):
        for (i,j),(k,l) in zip(edges(a),edges(b)):
            faces.append((i,j,l,k))
    def vertices(points):
        n=len(pts)
        pts.extend(points)
        return list(range(n,len(pts)))
    ports=[border(s) for s in windows]
    for label,coords,value in pockets:
        rim=border(label)
        inside=vertices(coords)
        if len(inside)!=len(rim) or len(rim)%2:
            raise ValueError("Pocket needs paired edge loops in "+name)
        join(rim,inside)
        crease(inside,.79,True)
        for i in range(len(inside)//2-1):
            faces.append((inside[i],inside[i+1],inside[-2-i],inside[-1-i]))
            tags[len(faces)-1]=value
    if wrap:
        for a,b in zip(col(0),col(cols-1)):
            if a: faces.append((a,b,b-cols,a-cols))
    else:
        faces.extend([col(0),col(cols-1)])
    for bounds,value in (values or {}).items():
        start,end=map(index,bounds.split('-'))
        for j,cell in enumerate(cells):
            if start<=cell[0]<=end and start%cols<=cell[0]%cols<=end%cols:
                tags[len(faces)+j]=value
    faces.extend(cells)
    mirror={}
    for i,(z,y,x) in enumerate(list(pts)):
        mirror[i]=vertices([(z,y,-x)])[0] if x else i
    count=len(faces)
    faces.extend(tuple(mirror[v] for v in f[::-1]) for f in faces[:count])
    tags.update({i+count:t for i,t in list(tags.items())})
    for (i,j),w in list(weights.items()):
        weights[tuple(sorted((mirror[i],mirror[j])))]=w
    for rim in ports:
        first=len(faces)
        join(rim,[mirror[i] for i in rim])
        tags.update({j:.56 for j in range(first,len(faces))})
    data=bpy.data.meshes.new(name)
    data.from_pydata([(-x,-z,y) for z,y,x in pts],[],faces)
    data.update()
    bm=bmesh.new()
    bm.from_mesh(data)
    layer=bm.faces.layers.float.new("tone")
    for face in bm.faces:
        face[layer]=tags.get(face.index,tone)
    if any(not e.is_manifold for e in bm.edges):
        raise ValueError("Review open edge in "+name)
    bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
    attr=bm.edges.layers.float.new("crease_edge")
    if before_edges:
        before_edges(bm, layer, attr)
    for edge in bm.edges:
        pair=tuple(sorted(v.index for v in edge.verts))
        edge[attr]=weights.get(pair,0)
        edge.smooth=edge.calc_face_angle()<math.radians(36) and weights.get(pair,0)<.79
    if after_edges:
        after_edges(bm, layer, attr)
    if any(not e.is_manifold for e in bm.edges):
        raise ValueError("Non-manifold edited patch "+name)
    bm.to_mesh(data)
    bm.free()
    for face in data.polygons: face.use_smooth=True
    obj=bpy.data.objects.new(name,data)
    obj['batch']=field
    obj['tone']=tone
    obj['decal']=0
    data.materials.append(material)
    collection.objects.link(obj)
    smooth=obj.modifiers.new('Limit surface','SUBSURF')
    smooth.levels=sub
    smooth.render_levels=2
    smooth.use_creases=True
    smooth.quality=3
    if not sub:
        keep=obj.modifiers.new('Hold planar normals','WEIGHTED_NORMAL')
        keep.keep_sharp=True
        keep.weight=45
    return obj


def high_surface(obj,graph):
    """Evaluate the reference surface temporarily. Keep the working level intact."""
    smooth=obj.modifiers.get('Limit surface')
    if smooth is None or smooth.type!='SUBSURF':
        raise ValueError(obj.name+" needs a Limit surface subdivision modifier")
    level=smooth.levels
    try:
        smooth.levels=smooth.render_levels
        graph.update()
        high=obj.evaluated_get(graph)
        data=high.to_mesh()
        try:
            data.calc_loop_triangles()
            return BVHTree.FromPolygons(
                [v.co.copy() for v in data.vertices],
                [tuple(t.vertices) for t in data.loop_triangles],all_triangles=True)
        finally:
            high.to_mesh_clear()
    finally:
        smooth.levels=level
        graph.update()


def export_form(scene,layers,folder):
    """Export a new form in explicit batch order without modifying the scene."""
    out=Path(folder)
    out.mkdir(parents=True,exist_ok=True)
    if (out/'form.json').exists() or (out/'response.json').exists():
        raise FileExistsError("Choose a new review directory")
    if not layers or len(set(layers))!=len(layers):
        raise ValueError("Supply unique batch names")
    graph=bpy.context.evaluated_depsgraph_get()
    groups={k:[] for k in layers}
    for obj in scene.objects:
        if obj.type=='MESH' and obj.get('batch') in layers:
            groups[obj["batch"]].append(obj)
    result={}
    for key in layers:
        vertices={}
        indices=[]
        for obj in sorted(groups[key],key=lambda ob:ob.name):
            tree=high_surface(obj,graph)
            inst=obj.evaluated_get(graph)
            geo=inst.to_mesh()
            try:
                geo.calc_loop_triangles()
                matrix=obj.matrix_world
                normals=matrix.to_3x3().inverted().transposed()
                for tri in geo.loop_triangles:
                    for loop in tri.loops:
                        p=matrix@geo.vertices[geo.loops[loop].vertex_index].co
                        if tri.area < 1e-5:
                            raise ValueError(obj.name + " has a collapsed triangle")
                        corner=geo.corner_normals[loop].vector
                        local=geo.vertices[geo.loops[loop].vertex_index].co
                        _,source,_,distance=tree.find_nearest(local)
                        if distance<4 and corner.dot(source)>.86:
                            corner=corner.lerp(source,.52)
                        normal=(normals@corner).normalized()
                        x,y,z=p.x,p.z,-p.y
                        nx,ny,nz=normal.x,normal.z,-normal.y
                        value=geo.attributes['tone'].data[tri.polygon_index].value
                        tone=round(170*(min(1.29,value)+.32*max(0,value-1.29)))
                        rgb=(tone,obj['decal'],128)
                        uv=(min(255,max(0,round((z+400)*.32))),min(255,max(0,round(y+150))))
                        item=(struct.pack('<3f',x*.001,y*.001,z*.001),
                              struct.pack('3b',*[round(a*127) for a in (nx,ny,nz)]),
                              bytes(rgb),bytes(uv))
                        indices.append(vertices.setdefault(item,len(vertices)))
            finally:
                inst.to_mesh_clear()
        if not vertices:
            raise RuntimeError("Empty layer "+key)
        if len(vertices)>65535:
            raise ValueError('16-bit batch overflow '+key)
        data=b''.join(v[j] for j in range(4) for v in vertices)
        data+=struct.pack('<%dH'%len(indices),*indices)
        result[key]=[len(vertices),base64.b64encode(data).decode()]
        print(key,len(vertices),len(indices)//3,'triangles',len(data),'bytes')
    (out/'form.json').write_bytes((json.dumps(result,separators=(',',':'))+'\n').encode('ascii'))
    return hashlib.sha256((out/'form.json').read_bytes()).hexdigest()


def bake_response(weapon_id,folder):
    """Run the repository form verifier before generating contact and edge fields."""
    target=Path(folder).resolve()
    file=target/'form.json'
    if (target/'response.json').exists():
        raise FileExistsError("Preserve the existing bake")
    root=Path(__file__).resolve().parents[1]
    raw=file.read_bytes()
    digest=hashlib.sha256(raw).hexdigest()
    check=subprocess.run(['node',str(root/'tools/weapon-form-gate.cjs'),weapon_id,str(file)],
                         check=True,cwd=root,capture_output=True,text=True)
    if check.stdout.strip()!='Form review matched '+weapon_id+' '+digest:
        raise ValueError("Reviewed export mismatch")
    positions, faces, normals, ranges = [], [], [], {}
    for key, (count, encoded) in json.loads(raw).items():
        data = base64.b64decode(encoded)
        offset = len(positions)
        ranges[key] = (offset, count)
        for i in range(count):
            positions.append(Vector(struct.unpack_from('<3f', data, i*12))*1000)
            normals.append(Vector(struct.unpack_from('3b', data, 12*count+3*i)).normalized())
        for tri in struct.iter_unpack('<3H',data[count*20:]):
            faces.append(tuple(offset+i for i in tri))

    # Coincident split normals share curvature but keep independent contact values.
    neighbors = {}
    def site(v):
        return tuple(round(x,4) for x in v)
    for face in faces:
        for i in face:
            neighbors.setdefault(site(positions[i]),set()).update(face)
    tree = BVHTree.FromPolygons(positions,faces,all_triangles=True)
    samples = 32
    dirs = []
    for j in range(samples):
        phi = j * 2.399963229728653
        r = math.sqrt((j+.5)/samples)
        dirs.append(Vector((r*math.cos(phi),r*math.sin(phi),math.sqrt(1-r*r))))
    output = {'form':digest, 'fields':{}}
    for key,(start,n) in ranges.items():
        packed = bytearray()
        for i in range(start,start+n):
            p,normal = positions[i],normals[i]
            rotation = Vector((0,0,1)).rotation_difference(normal)
            loss = 0
            for direction in dirs:
                _,_,_,distance = tree.ray_cast(p+normal*.18,rotation @ direction,38)
                if distance is not None:
                    loss += (1-distance/38)**2
            # Short edges in a convex transition catch more grazing light.
            ridge = 0
            for j in neighbors[site(p)]:
                delta = positions[j]-p
                if .04 < delta.length < 12:
                    ridge=max(ridge, (normals[j]-normal).dot(delta.normalized())*(1-delta.length/12))
            packed.extend((round(255*(1-loss/samples)),round(255*min(1,ridge*1.6))))
        output['fields'][key]=base64.b64encode(packed).decode()
        print('Response',key,n,'vertices, mean openness',round(sum(packed[::2])/n/255,3))
    (target / 'response.json').write_bytes((json.dumps(output,separators=(',',':'))+'\n').encode('ascii'))
    return digest
