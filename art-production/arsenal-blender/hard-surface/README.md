# Sightline hard-surface asset workflow

The Mistral is the first proof. It retains the open stock, olive furniture, vent rhythm, folding bipod and existing action groups from Sightline. This package uses original meshes, finish artwork and bakes.

## Authoring

1. Use the production scene to choose which silhouettes, material boundaries and small fittings should carry across. Record the visual bind and rest transforms.
2. Build an editable silhouette cage and shaped structural panels. Use explicit edge breaks and weighted panel normals. Add small recesses to the high source. The low receives the relief through its tangent-space bake.
3. Unwrap the near model into one padded UV atlas. Use separate islands for the sides and end transitions. Keep the material regions coherent across adjacent parts.
4. Bake high-to-low normals and local ambient contact in Blender. Compose only a small amount of the contact pass into albedo. Paint color and roughness independently. Store roughness in green and metalness in blue. Keep the packed baked maps in the editable Blender file.
5. Export the low objects in game units and keep their names and identity transforms. `worldTint` is an object custom property in linear RGB. The compiler uses it to populate the existing vertex-color world bake without sampling the close-view atlases.
6. Inspect the exported model under normal game lighting and in a matched equipped view. Verify the existing stock close and world poses before accepting the asset.

The Blender source stores the aligned high and low. The high objects use the `_bake_source` suffix and are hidden when the file opens. The model owns three shared 512-pixel-square atlases in the first-person path and uses the stock weapon renderer's one-draw world bake.

## Rebuild in background mode

~~~powershell
& "<portable-blender>/blender.exe" --background --factory-startup --threads 2 --python-exit-code 1 --python art-production/arsenal-blender/hard-surface/mistral.py -- --out "<scratch>"
Copy-Item "<scratch>/mistral.blend","<scratch>/mistral.glb" art-production/arsenal-blender/hard-surface
node art-production/arsenal-blender/compile.cjs
node --test --test-concurrency=1 tests/pc-support-batch-a.test.cjs tests/sidewinder-pc-presentation.test.cjs
~~~

Use the exported GLB as the source for both game asset trees. The compiler extracts embedded atlases and validates the indexed geometry, UV bounds and normal lengths. Refresh repository manifests when the runtime assets change.

## Compact and rifle batches

`rollout_designs.py` keeps the authored landmarks and finish choices for each model. The compact batch covers Hawk, Vesper SMG, Kestrel, Mako, Needle and Switchback. The rifle batch covers Stinger, Aurora, Falcon, Rampart, Ranger, Tideglass, Pinion, Vantage and Longbow. The new assets use 256-pixel atlases. The provisionally accepted Mistral keeps its original 512-pixel bakes.

```powershell
& "<portable-blender>/blender.exe" --background --factory-startup --threads 2 --python-exit-code 1 --python art-production/arsenal-blender/hard-surface/rollout.py -- --batch compact --out "<scratch>"
& "<portable-blender>/blender.exe" --background --factory-startup --threads 2 --python-exit-code 1 --python art-production/arsenal-blender/hard-surface/rollout.py -- --batch rifles --out "<scratch>"
```

Each scratch subdirectory contains the editable source, its GLB and the bake images. Copy the finished Blender and GLB files into this directory and compile once per batch. The three uploaded maps are shared within each near model. World models use the existing single-draw vertex-color path.

Review material values at normal weapon-ready distances in the stock lighting. Packed roughness controls highlight width. Baked relief remains a close-view detail. Give each model a readable material boundary and silhouette so those cues hold up when texture detail falls below a pixel.

Valve documents finish masks, roughness, and checking salience under game lighting in its [Workshop Resources](https://www.counter-strike.net/workshop/workshopresources), [Weapon Finishes Guide](https://www.counter-strike.net/workshop/workshopfinishes) and [Style Guide](https://www.counter-strike.net/workshop/workshopstyleguide/). Those principles inform the paint hierarchy. Sightline's ROOK117 implementation establishes the supported texture encodings and the vertex-color world path.

## Falcon A3 first-person pilot

`falcon-first-person.py` authors the full near-view rifle and gloves. The compiler binds the six weapon parts to the existing chassis, optic, magazine and action groups. The grip shape key follows the existing reload hand contact weights. The tapered cloth mesh is shared by both sleeves, with the support cuff following the existing hand transform. Both arms use the selected operator's existing colors and camouflage. The third-person Falcon continues to use `falcon.glb`.

```powershell
& "<portable-blender>/blender.exe" --background --factory-startup --threads 2 --python-exit-code 1 --python art-production/arsenal-blender/hard-surface/falcon-first-person.py -- --size 256 --out "<scratch>"
Copy-Item "<scratch>/falconfp.blend","<scratch>/falconfp.glb" art-production/arsenal-blender/hard-surface
node art-production/arsenal-blender/compile.cjs
node --test --test-concurrency=1 tests/pc-hard-surface-rollout.test.cjs tests/pc-arsenal-presentation.test.cjs
```

For a resolution comparison, export `--size 512` to a separate scratch directory and substitute its three PNGs in the capture session. The normalized UV layout and all mesh vertices stay identical. Keep the repository copies of the atlases and generated script in sync before running candidate-specific QA.
