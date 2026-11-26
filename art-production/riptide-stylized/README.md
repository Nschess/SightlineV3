# Riptide stylized operator

Standalone visual candidate for private owner review. The editable source for the head and headset is in `portrait.cjs`, the uniform and carrier in `carrier.cjs`, and the legs, hands and boots in `limbs.cjs`. All dimensions are in metres. `build.cjs` packs the generated geometry and original four-color cloth print into a five-part GLB using `encode.cjs`. There is one opaque material and one embedded color atlas. Cloth, visor and armor share a roughness value.

The production operator supplies the bind and grip measurements. This model uses those dimensions on export. Static grip checks measure the distance from the contract point to the closest exported glove vertex. They do not exercise weapon poses, recoil, hit reactions or collision.

## Reproduce the private review

Run from the repository root with Node. The render directory must be new to preserve the previous proof.

```powershell
node art-production/riptide-stylized/build.cjs outputs/riptide-review/model
node art-production/riptide-stylized/verify.cjs outputs/riptide-review/model
node art-production/riptide-stylized/render.cjs outputs/riptide-review/model/riptide.glb outputs/riptide-review/renders
node art-production/riptide-stylized/render.cjs outputs/riptide-review/model/riptide.glb outputs/riptide-review/history --watchline
```

For the final enhancement review, pass the preserved stylized GLB from commit `c03dbc552b464cbb2720dce7d44b7c72ba8f7a2e` as the baseline. The matching GLB SHA-256 begins with `d4e8e25d4939`.

```powershell
node art-production/riptide-stylized/render.cjs outputs/riptide-review/model/riptide.glb outputs/riptide-review/final --compare-approved outputs/riptide-stylized-reviewed/model/riptide.glb
& ./art-production/riptide-stylized/plates.ps1 -RenderDir outputs/riptide-review/final -CompareApproved
```

The private ZIP includes the generator, rig measurements, offline tools, and bundled Three.js with its MIT license. Building the standalone GLB works from the extracted ZIP. Checking the current game rig and re-rendering the historical comparison use the repository's actual game source and reference GLBs. On Windows, `plates.ps1` takes `-RenderDir` and `-ReferenceImage` to compose the comparison sheets from the resulting PNGs. The supplied image shows a different pose and camera. All rendered baseline/candidate pairs share camera and illumination. The distance sheet uses a 1:1 pixel crop of the 1280 × 720 frame.

## Inputs and approval

The project sources above were authored in this Codex session for Sightline. The owner supplied the design reference. Its pixels are absent from the atlas. Build 21 and Watchline are private historical comparisons. The asset approved for controlled testing is checkpoint `556eb2dbc170a540bd78b0d3c834f3388cc4d10b`, GLB SHA-256 `da546c34f4880b659e049f3afcbfce7c207dca8850535126d7667d55f4c8e0bf`. Confirm reference adaptation rights and the legal publisher's rights before commercialization. See the project rights inventory.

## Controlled integration

Both Android game trees carry the exact approved GLB. The runtime gives the default blue-team Riptide five shared visual parts. Offline damage still uses the original animated hit meshes. The first-person camera uses the established weapon and hand rigs, and saved Riptide outfit variants keep their own presentation.

The Windows release-mode host omits the GLB route. The development host loads it through normal character selection. A failed load reports the reason and leaves the established character visible. See the [official pipeline](../README.md) for distribution requirements. Each candidate keeps 9,793 triangles, five opaque submissions and one shared color atlas. The limbs use three joints each. Wardrobe changes and permanent actor removal dispose each actor's skeletons. Page teardown disposes the remaining skeletons and shared assets.

Run `node --test tests/riptide-integration.test.cjs tests/riptide-ground-pose.test.cjs tests/riptide-alignment-metric.test.cjs` to exercise the character factory, pose adapters and overlap metric in isolation. `node tools/render-riptide-integration.cjs outputs/new-riptide-render www 8cd5af8c5f22b920652de713fc4e27d0a1b1b6d1` renders the previous pose adapter beside the current one. `node tools/measure-riptide-alignment.cjs www --candidate=corrected --overlays=outputs/new-riptide-overlays` compares posed geometry separately with Offline ray targets and the LAN volume. Use `phone-host` for the second Android asset origin and run the metric with `--candidate=build21`, `stock`, `previous` or `current` for the corresponding controls. Use a new output directory for each run.

The earlier adapter scaled each arm along its shoulder-to-wrist line. The replacement uses the authored bend direction and segment lengths, with a small skin-weight blend at the cloth joints. An unreachable target is clamped to the nearest feasible wrist position. The knee pad clipped during the crouch-to-prone roll even though its joints cleared the floor. An added bend during the transition lifts the pad while preserving the actor root, settled boot contact and gait phase.

With both stance flags set, the shared weapon pose used to subtract both crouch and prone height. The production VR-18 mesh reproduced a 50 mm floor penetration at the peak of the staged prone reload in the stock and earlier integrated builds. The new adapter first poses the legacy shot proxies from the raw inputs and then fades out the crouch contribution to the visible Riptide weapon and grips as prone increases. The first alive sample initializes the visible stance so an already-prone remote actor's wrists start near its weapon. The same staged VR-18 reload now clears the floor by 225 mm and both wrist centers follow the authored grip targets. This measures wrist centers and mesh clearance in Node. Finger contact and other equipped weapons still require review.

The stock Offline pipeline raycasts posed meshes and assigns an absolute head threshold above the actor's feet. LAN tests a yaw-independent 0.76 m-wide box and assigns damage using fractions of its height. Live prone can send both stance flags, which gives a 0.504 m server box. A prone-only fixture gives a 0.9 m box. Build 21 already exhibits the mode disagreement. A shared pose input could align visual stance, root, yaw, animation phase and weapon sockets, but a common damage surface would also change which shots land. That requires a separate cross-roster review and approval. The tests on this branch preserve the prior damage results.

Competitive promotion remains blocked. The posed GLB and the retained hit geometry disagree, especially when prone. Live animation and weapon contact, WebView performance, Wi-Fi play and commercial-use evidence remain open.
