# Sightline arsenal Blender workflow

The first two families recover the previously enhanced support weapons and shotguns. Each mesh is original Sightline artwork, based on the visual landmarks in the stock models at `14fb013` and the production bindings at `ce47b51`. The Sidewinder remains the visual reference. The Hammer retains the approved walnut and steel treatment from `aa2d0b8`.

`designs.json` contains component-specific sections, finish tints and recessed panel profiles. Position data uses the game's Y-up metres so a new piece can replace the corresponding shape inside the existing chassis, cover or pump group. The exported .blend files are editable. Keep object names and the rest transform when working directly in Blender. Use one material slot per part, the active vertex color layer, normals and UVs. Export GLB with applied modifiers.

## Rebuild

Run from the repository root with the verified portable Blender executable.

~~~powershell
& "<portable-blender>/blender.exe" --background --factory-startup --threads 2 --python-exit-code 1 --python art-production/arsenal-blender/author.py -- --family support
& "<portable-blender>/blender.exe" --background --factory-startup --threads 2 --python-exit-code 1 --python art-production/arsenal-blender/author.py -- --family shotgun
node art-production/arsenal-blender/compile.cjs
node --test --test-concurrency=1 tests/cyclone-pc-presentation.test.cjs tests/pc-support-batch-a.test.cjs tests/pc-shotgun-batch-b.test.cjs
~~~

The compiler reads the exported geometry, asserts its named parts and bind envelope and writes identical asset modules for Offline and phone-host. The runtime shares one material and a small finish lookup. The world renderer uses the existing vertex-color bake. Preserve first-person and world animation ancestry at every binding.

Compare against the original production view at equal lighting, camera and pose before choosing which pieces to replace. The preserved stocks, grip shapes, feed parts and trim are useful landmarks for new passes. Keep focused rendering and compatibility checks at family boundaries. Refresh the package manifests after any export.
