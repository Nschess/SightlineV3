# Tileworks static environment

Private render asset prepared from the owner-approved Blender scene at `1ba4864`. All distances are metres. The GLB uses game coordinates, with Y up and negative Z north. Its SHA-256 is `5679566f051573002f7a200d6b3559b14d55851aa63b5b8fab0078153a35a2a5`. The source scene SHA-256 is `50069af0b9bb2ab9672ea58d91470016e7cbf8414068f6f1a6f075439bf792da`.

## Resource inventory

| Resource | Prepared asset |
| --- | --- |
| Transfer | One self-contained GLB, 8,349,476 bytes (7.96 MiB), plus the local r128 adapter |
| Geometry | 71 indexed meshes, 190,835 unique vertices, 98,721 stored triangles. 577 placements represent 274,869 triangles when everything is submitted. |
| Buffer storage | 6,933,526 bytes of vertex and index data, plus 33,536 bytes of instance matrices. |
| Materials | Four shared opaque PBR materials for pavement, running-bond brick, directional oak and a finish atlas. The atlas carries 15 original finishes, including the five pressed-clay colours, four roof tones, zinc, iron, glass, mortar and stone. |
| Images | Nine embedded images. Pavement uses 2048² colour, 512² normals and 128² surface response. Brick uses 512² colour. Oak uses 256² colour and normals. The finish atlas uses 1024² colour, 256² normals and 64² surface response. |
| Estimated residency | 30.44 MiB for decoded RGBA8 textures with mipmaps. Full geometry, instance matrices and textures together are about 37.08 MiB before driver overhead, framebuffers and other game content. |

The compiler retained the evaluated curves, bevels, split normals, all four boundary sides, corner returns, six interior masonry walls and the two-triangle pavement. It excluded editor cameras, lights, hidden layout references and the 14 crate or metal cover placements already owned by the game. Of the 279,850 source architectural triangles, 4,981 were below the ground contact plane or provably inside another solid. Repeated expensive pieces share meshes within culling sectors. Smaller pieces share indexed batches by sector and material. Light, ambient occlusion and cast shadows are excluded from the base-colour bakes.

## Renderer handoff

Courtyard's `buildWorld` creates local textures and Three.js r128 BufferGeometry. Existing GLB readers bind character-specific rigs and materials. The detached adapter reads this static GLB into 53 ordinary meshes and 18 instanced meshes with culling bounds. It honours local colour/data texture encodings and uses the same material-local legacy display conversion as the Riptide runtime. Set `legacyDisplay: false` for a linear compositing pipeline with its own final display transfer.

```js
const environment = await SightlineTileworksAsset.prepare(THREE, glbArrayBuffer);
// The detached environment.group is available to a future map owner.
// After removing the group from its parent, release all owned resources.
environment.dispose();
```

Future gameplay integration must keep the existing layout, raycast and navigation owners, zone markings, crates and metal cover. Select a single visual owner for the floor, architectural cover, perimeter and replacement skyline to avoid overlapping presentations. The asset owner releases its shared colour, normal and metallic/roughness textures, instance buffers, geometry and materials. The current world's generic cleanup collects only material.map among textures.

## Targeted verification

The final GLB reimport matched the approved Blender source on 3,542 ray hit/miss results across the six player-eye views, perimeter, interior walls and ends. All 2,578 hits agreed within 0.077 mm. The exported floor has four vertices and six indices.

One isolated WebGL fixture used the bundled Three.js r128, the Courtyard hemisphere and sunlight settings, and six static player cameras. Renderer counters for the main colour pass follow. These exclude props, actors, HUD, shadow passes and the normal game loop.

| View | Submissions | Triangles submitted |
| --- | ---: | ---: |
| North | 18 | 9,144 |
| East | 11 | 6,012 |
| South | 12 | 6,433 |
| Mid lane | 47 | 265,698 |
| Split gate | 47 | 259,390 |
| West gallery | 31 | 256,760 |

The fixture uploaded nine textures. After disposal and a final empty draw, renderer-owned geometry and texture counters both returned to zero. The west preview shows the retained gallery outline, upper arches, wall returns and pavement transition. Brick variation repeats at the baked tile interval. The floor's fine joints and relief soften at grazing angles. Loft-visible views are the principal outstanding workload. Gameplay frame pacing, shadow cost, visual interaction with actors, and HD 630 or Galaxy A17 performance require integration-stage evidence. [Detached renderer preview](../../../docs/art-direction/stage9/dispatch-court/runtime-asset-west.jpg)

## Reproduction

Run from the project root with the installed portable Blender and the available Python environment containing Pillow and NumPy. Use a scratch folder for bakes. None of these commands writes to the gameplay trees.

```text
blender -b art-production/courtyard/Tileworks-complete-court.blend -t 3 --python-exit-code 1 -P art-production/courtyard/runtime-prep/bake_finishes.py -- <scratch>
python art-production/courtyard/runtime-prep/pack_bakes.py <scratch>
blender -b art-production/courtyard/Tileworks-complete-court.blend -t 2 --python-exit-code 1 -P art-production/courtyard/runtime-prep/compile_static.py -- <scratch>
blender -b art-production/courtyard/Tileworks-complete-court.blend -t 2 --python-exit-code 1 -P art-production/courtyard/runtime-prep/verify_transfer.py
```
