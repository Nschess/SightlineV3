"""Stage 7 near-view silhouette study. Run on the direction-approved Falcon source."""
import bpy
from hashlib import sha256
import sys
from pathlib import Path
from mathutils import Vector, Matrix


def ramp(x, lo, hi):
    t = min(1., max(0., (x-lo)/(hi-lo)))
    return t*t*(3.-2.*t)


def profile(point):
    # Blender local coordinates. Preserve the top datum and moving attachments.
    x, y, z = point
    fore = ramp(y, -.026, .174)
    tail = 1.-ramp(y, -.122, -.047)
    top = ramp(z, .012, .053)
    shoulder = .14*top + .27*fore + .10*tail
    # The broader middle flows into a narrower nose. The side has its
    # greatest fullness below the shoulder instead of a constant width.
    x *= 1.-shoulder
    # Ease the lower silhouette upward at the entrance to the wood.
    lift = (.011*fore + .004*tail)*(1.-ramp(z, -.022, .050))
    return Vector((x,y,z+lift))


def plate(point):
    # A rising leading edge leaves more of the body's silhouette readable.
    x,y,z = point
    lead=ramp(y,.020,.141)
    p=Vector((x,y,z+.010*lead*(1.-ramp(z,.002,.034))))
    return profile(p)


def transformed_normal(pos, normal, surface):
    delta=.00001
    axes=[Vector((delta,0,0)),Vector((0,delta,0)),Vector((0,0,delta))]
    columns=[(surface(pos+d)-surface(pos-d))/(2*delta) for d in axes]
    jacobian=Matrix(columns).transposed()
    return (jacobian.inverted().transposed() @ normal).normalized()


def apply():
    obj=bpy.data.objects['falconfp_core']
    mesh=obj.data
    assert len(mesh.vertices)==1292 and mesh.has_custom_normals
    # Joined authored islands for the formed body, lower backbone and applied
    # side shapes. Keep every vertex in the other islands at its approved bind.
    def surface(i):
        if i<362: return profile
        if i>=1178: return plate
        return None
    rest=[v.co.copy() for v in mesh.vertices]
    normals=[n.vector.copy() for n in mesh.corner_normals]
    for loop in mesh.loops:
        i=loop.vertex_index
        f=surface(i)
        if f: normals[loop.index]=transformed_normal(rest[i],normals[loop.index],f)
    for vertex in mesh.vertices:
        f=surface(vertex.index)
        if f: vertex.co=f(rest[vertex.index])
    mesh.update()
    mesh.normals_split_custom_set(normals)
    return obj


if __name__=='__main__':
    if sha256(Path(bpy.data.filepath).read_bytes()).hexdigest() != "78a4b50f1c6b29ff8b1ec1bfab7575b2ff8d284c7895008b7b34672286d067ba":
        raise ValueError("Open the approved ea31134 Falcon first-person Blender source.")
    obj=apply()
    output=Path(sys.argv[-1])
    bpy.context.preferences.filepaths.save_version=0
    bpy.ops.wm.save_as_mainfile(filepath=str(output/'falconfp.blend'),compress=True)
    bpy.ops.object.select_all(action='DESELECT')
    obj.select_set(True)
    bpy.context.view_layer.objects.active=obj
    bpy.ops.export_scene.gltf(filepath=str(output/'falcon-profile-core.glb'),export_format='GLB',
        export_apply=True,export_yup=True,export_normals=True,export_texcoords=True,
        export_vertex_color='ACTIVE',export_extras=True,export_animations=False,use_selection=True)
