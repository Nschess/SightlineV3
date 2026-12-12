"""Export the recovered Sightline surface meshes from Blender."""
import argparse
import json
import math
from pathlib import Path
import sys

import bpy
from mathutils import Vector

ROOT = Path(__file__).parent

# Atlas bands shared across all exported parts. Vertex tint carries the
# material identity into Sightline's existing single-draw world meshes.
SURFACES = {
    "steel": (0, .46),
    "edge": (1, .34),
    "dark": (2, .77),
    "polymer": (3, .86),
    "wood": (4, .74),
    "inset": (5, .92),
}


def face_color(base, zone):
    factor = {"steel": 1, "edge": 1.26, "dark": .66, "polymer": 1,
              "wood": 1, "inset": .54}[zone]
    return tuple(min(1, c * factor) for c in base) + (1,)


def section(z, width, low, high, top_break, lower_break):
    """Continuous planes, with independent top and lower chamfer sizes."""
    return [
        (width, low + lower_break, z),
        (width, high - top_break, z),
        (width - top_break, high, z),
        (-width + top_break, high, z),
        (-width, high - top_break, z),
        (-width, low + lower_break, z),
        (-width + lower_break, low, z),
        (width - lower_break, low, z),
    ]


class MeshAuthor:
    def __init__(self, name, tint, finish):
        self.name = name
        self.tint = tint
        self.finish = finish
        self.vertices = []
        self.faces = []
        self.zones = []

    def points(self, positions):
        first = len(self.vertices)
        self.vertices.extend(Vector(p) for p in positions)
        return list(range(first, len(self.vertices)))

    def face(self, ids, zone):
        self.faces.append(tuple(ids))
        self.zones.append(zone)

    def bevel_window(self, corners, style):
        """Insert a recessed strip into the cheek using its boundary edges."""
        left_bottom, left_top, right_top, right_bottom = [self.vertices[i] for i in corners]
        # Each model has its own strip plan and paint treatment.
        start, end, floor, roof, depth, *leans = style
        left_lean, right_lean = leans or (.037, -.06)
        plan = [(start, floor), (start+left_lean, roof),
                (end, roof), (end+right_lean, floor)]
        def position(s, t):
            bottom = left_bottom.lerp(right_bottom, s)
            top = left_top.lerp(right_top, s)
            return bottom.lerp(top, t)
        rim = [position(s,t) for s,t in plan]
        mid = sum(rim, Vector()) * .25
        side = 1 if mid.x > 0 else -1
        floor_points = [p.lerp(mid,.13) - Vector((side*depth,0,0)) for p in rim]
        edge_ids = self.points(rim)
        floor_ids = self.points(floor_points)
        for i in range(4):
            j = (i+1)%4
            self.face((corners[i], corners[j], edge_ids[j], edge_ids[i]),self.finish)
            self.face((edge_ids[i], edge_ids[j], floor_ids[j], floor_ids[i]),"edge")
        self.face(floor_ids,"inset")

    def object(self, material):
        edges = {}
        for face in self.faces:
            for a,b in zip(face,face[1:]+face[:1]):
                edges.setdefault(tuple(sorted((a,b))),[]).append(a<b)
        if any(sorted(e)!=[False,True] for e in edges.values()):
            raise ValueError(f"Open or reversed edges in {self.name}")
        mesh = bpy.data.meshes.new(self.name)
        mesh.from_pydata([(x,-z,y) for x,y,z in self.vertices],[],self.faces)
        mesh.update()
        if mesh.validate():
            raise ValueError(f"Invalid mesh {self.name}")
        uv = mesh.uv_layers.new()
        colors = mesh.color_attributes.new(name="Finish tint", type="FLOAT_COLOR", domain="CORNER")
        zmin = min(v.z for v in self.vertices)
        zspan = max(v.z for v in self.vertices) - zmin
        ymin = min(v.y for v in self.vertices)
        yspan = max(v.y for v in self.vertices) - ymin
        for face, zone in zip(mesh.polygons,self.zones):
            face.use_smooth = True
            band, _ = SURFACES[zone]
            for loop_id in face.loop_indices:
                v = self.vertices[mesh.loops[loop_id].vertex_index]
                uv.data[loop_id].uv = ((band+.5)/8,.05+.9*(v.z-zmin)/zspan)
                tint = face_color(self.tint,zone)
                if self.finish == "wood":
                    grain = 1 + .065 * math.sin(v.y*148 + v.z*17) + .035 * math.sin(v.y*376 - v.z*31)
                    # Keep the existing longitudinal grain and use tint only for edge depth.
                    uv.data[loop_id].uv = ((v.z-zmin)/zspan,(v.y-ymin)/yspan)
                    shade = {"edge":1.0,"wood":.96,"dark":.85,"inset":.78}[zone]
                    tint = tuple(min(1,shade*grain*c) for c in (1,.98,.95)) + (1,)
                colors.data[loop_id].color = tint
        mesh.set_sharp_from_angle(angle=1.13)
        obj = bpy.data.objects.new(self.name,mesh)
        bpy.context.collection.objects.link(obj)
        obj.data.materials.append(material)
        weights = obj.modifiers.new("Area weighted planar normals","WEIGHTED_NORMAL")
        weights.keep_sharp = True
        weights.weight = 45
        return obj


def make(name, data, material):
    tint, finish, rows, *windows = data
    window = windows[0] if windows else None
    art = MeshAuthor(name, tint, finish)
    rings = [art.points(section(*r)) for r in rows]
    # At fixed edge indices, the bands describe upper flats, lighter
    # edge breaks, and shading below the lower plane.
    zones = [finish, "edge", finish, "edge", finish, "dark", "dark", "dark"]
    for index,(a,b) in enumerate(zip(rings,rings[1:])):
        for edge in range(8):
            j=(edge+1)%8
            face=(a[edge],a[j],b[j],b[edge])
            if window and index==window[0] and edge in (0,4):
                params = window[1:]
                if edge == 4:
                    # Traverse the opposite cheek top-first.
                    params = (params[0],params[1],1-params[3],1-params[2],*params[4:])
                art.bevel_window(face,params)
            else:
                art.face(face, zones[edge])
    art.face(list(reversed(rings[0])),"dark")
    art.face(rings[-1],"dark")
    return art.object(material)


def run():
    parser=argparse.ArgumentParser()
    parser.add_argument("--family",choices=["support","shotgun"],required=True)
    parser.add_argument("--out",type=Path,default=ROOT)
    args=parser.parse_args(sys.argv[sys.argv.index("--")+1:])
    data=json.loads((ROOT/"designs.json").read_text(encoding="utf8"))
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.preferences.filepaths.save_version=0
    material=bpy.data.materials.new("Sightline authored surfaces")
    material.diffuse_color=(.42,.42,.42,1)
    objects=[make(name,part,material) for name,part in data[args.family].items()]
    for obj in objects:
        obj.select_set(True)
    bpy.context.view_layer.objects.active=objects[0]
    bpy.context.scene.unit_settings.system="METRIC"
    bpy.ops.wm.save_as_mainfile(filepath=str(args.out/(args.family+".blend")))
    bpy.ops.export_scene.gltf(filepath=str(args.out/(args.family+".glb")),
                             export_format="GLB",export_apply=True,export_normals=True,
                             export_vertex_color="ACTIVE",export_texcoords=True,
                             export_yup=True,export_animations=False,use_selection=True)


if __name__=="__main__":
    run()
