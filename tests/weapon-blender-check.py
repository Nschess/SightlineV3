"""Run in background Blender 5.2. Use -- --reference carbine on the private lineage."""
from pathlib import Path
from tempfile import TemporaryDirectory
import argparse
import hashlib
import json
import subprocess
import sys

import bpy

root = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(root / "tools"))
sys.dont_write_bytecode = True
from weapon_blender import surface, export_form, bake_response


def verify_reference(weapon_id):
    import re
    if not re.fullmatch("[a-z0-9_-]+", weapon_id):
        raise ValueError("Expected a tracker ID")
    source = root / "art-production" / weapon_id
    response = (source / "response.json").read_bytes()
    layers = list(json.loads(response)["fields"])
    expected = json.loads((source / "review/form.json").read_text())["sha256"]
    scene = bpy.context.scene
    levels = {o.name: o.modifiers["Limit surface"].levels for o in scene.objects
              if o.type == "MESH" and o.get("batch") in layers}
    if not levels:
        raise ValueError("Load the approved scene before running the reference check")
    with TemporaryDirectory() as folder:
        assert export_form(scene, layers, folder) == expected
        assert all(scene.objects[k].modifiers["Limit surface"].levels == v for k, v in levels.items())
        assert bake_response(weapon_id, folder) == expected
        actual = (Path(folder) / "response.json").read_bytes()
        assert actual == response, "Contact bake differs from reviewed source"
        print("Reviewed form", expected, "response", hashlib.sha256(actual).hexdigest())


def check_surface():
    # An asymmetric test coupon exercises a real opening and an inset.
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    mat = bpy.data.materials.new("Fixture")
    points = [[(z, h, w) for z in (0, 5, 10, 15, 21, 25)]
              for h, w in ((8, 0), (7, 4), (5, 6), (2, 6), (0, 3), (-1, 0))]
    obj = surface("Coupon", "test", points, ".83 b c d e .95 a0-f0 a5-f5",
                  windows=["c1 c2 d2 d1"],
                  pockets=[("c3 c4 d4 d3", [(16, 4.7, 5), (20, 4.7, 5),
                                             (20, 2.3, 5), (16, 2.3, 5)], .75)],
                  material=mat, collection=scene.collection)
    with TemporaryDirectory() as folder, TemporaryDirectory() as second:
        assert export_form(scene, ["test"], folder) == export_form(scene, ["test"], second)
        assert obj.modifiers["Limit surface"].levels == 0
        try:
            bake_response("unreviewed_fixture", folder)
        except subprocess.CalledProcessError as err:
            assert "Finish blocked" in err.stderr
        else:
            raise AssertionError("An unreviewed object reached baking")
        assert not (Path(folder) / "response.json").exists()
        try:
            export_form(scene, ["test"], folder)
        except FileExistsError:
            pass
        else:
            raise AssertionError("Overwrote a reviewed output")
    print("Surface import, repeat export, bake rejection and overwrite guard passed")


parser = argparse.ArgumentParser()
parser.add_argument("--reference")
args = parser.parse_args(sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else [])
if args.reference:
    verify_reference(args.reference)
check_surface()
