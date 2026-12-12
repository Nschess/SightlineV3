
# Sidewinder Blender authoring pilot

The portable Blender 5.2.5 LTS project contains the editable frame, slide and magazine and their packed finish images. The original Sightline Sidewinder defines the visual identity and bind. All mesh and finish work is original Sightline art. The finish atlases are painted from the new UV layouts. The slide uses long flats and short chamfered transitions. The dust cover and grip have recessed panels in the frame surface. The original front and rear serrations inform the two sets of recessed slide grooves.

## Build

Run from the repository root. The second command uses the verified portable executable's absolute path. Supply an authorized working directory for the temporary maps.

~~~powershell
node art-production/sidewinder-blender/prepare.cjs "<working-directory>/maps"
& "<portable-blender>/blender.exe" --background --factory-startup --threads 2 --python-exit-code 1 --python art-production/sidewinder-blender/author.py -- --maps "<working-directory>/maps" --out "art-production/sidewinder-blender"
node art-production/sidewinder-blender/compile.cjs
node --test --test-concurrency=1 tests/sidewinder-pc-presentation.test.cjs
~~~

To export manual edits from the saved .blend, use the same three mesh object names and zero node transforms. Export GLB with Y-up, applied modifiers, mesh normals, UVs, the active coating color attribute, and PNG-backed base color, metallic/roughness and normal maps. Keep the single shared material and embed the images. The compiler checks the bind envelope, material assignment, attribute ranges, and textures, then builds the two byte-identical runtime copies. Regenerate source inventories after compiling.

The runtime binds the frame to the chassis, the slide to the existing moving group, and the magazine to the existing feed group. The animation and combat systems use their existing interfaces. World rendering retains the existing batched material and the exported vertex tint and normals. Visual acceptance is reviewed on the candidate branch.
