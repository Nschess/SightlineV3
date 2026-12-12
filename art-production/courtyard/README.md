# Tileworks reusable environmental foundation

The owner accepted the complete playable Courtyard at `06bd726`. Use this revision to recover the runtime, the editable Blender sources and the integration evidence together. The [production roadmap](../../docs/PRODUCTION-ROADMAP.md) owns milestone approvals.

## Authoring sources

| Element | Canonical source | Reuse guidance |
| --- | --- | --- |
| West gallery architecture | [Modular kit](West-gallery-kit.blend) at `4705747`, [material standard](West-drying-gallery-materials.blend) at `4101b7e` | Link the existing collections. The three 3.24 m bays share four king-post cross frames. Reuse the pier and bearing, dwarf wall, ventilation lights, shutters and roof spans as a structural assembly. Vary infill according to the building's purpose. |
| Pavement and foundation transitions | [Pavement study](Tileworks-court-pavement.blend) at `e830cc1` | Keep the poured panels aligned with structural bays. The fired-clay apron follows loading edges and meets the masonry at a flush stone course. The complete court carries the accepted finish on one floor quad. |
| Full architectural assembly | [Complete court](Tileworks-complete-court.blend) at `1ba4864` | Use this scene for placement and player-height review. It resolves the four perimeter runs, corners, six interior walls and pavement together. The original gameplay layout supplies the boundaries and cover volumes. [Coverage views](../../docs/art-direction/stage9/dispatch-court/courtyard-coverage.jpg) |
| Timber cover | [Dispatch packing case](Dispatch-packing-case.blend) at `206e8b3` | Retain board widths, retaining rails, bindings, planked lid and the dispatch stamp. Four fit sizes serve nine placements. Fit boards to the span and keep the timber grain direction. |
| Metal cover | [Ceramic return bin](Ceramic-return-bin.blend) at `f2d2f1b` | Retain recessed sheet, folded frame and gate fittings. Three fit sizes serve five placements. Adjust flute count by span. The six-metre bin uses two bays per face. |

## Runtime handoff

1. Use the existing production layout for sizes, orientation and collider ownership. The accepted [fit rules](runtime-prep/fit_cover.py) and [cover compiler](runtime-prep/compile_cover.py) produce both categories as one visual asset. The [placement ledger](../../docs/art-direction/stage9/cover-integration/README.md) lists all 14 obstacle IDs, fitted dimensions and the quarter-turn placement.
2. Keep architecture and covers in their respective shared GLBs. The [architecture inventory and export procedure](runtime-prep/README.md) identifies the four shared materials, packed images, normal handling and culling sectors. The cover GLB shares seven materials and two packed colour images. Preserve the verified texture colour conversion. Both GLBs and the r128 adapter ship locally under `scene-art/` in the Offline and phone-host trees.
3. Follow the existing map ownership contract. Leave the legacy visuals available during loading, then replace their visible surfaces when the corresponding asset is ready. Retain original ray proxies. On departure, cancel pending loads and dispose each map-owned batch, instance buffer, material and texture once. Re-entry restores one architecture group and one cover group. [Architecture integration evidence](../../docs/art-direction/stage9/dispatch-court/integration/README.md) · [Cover integration evidence](../../docs/art-direction/stage9/cover-integration/README.md)
4. For an authorized future use, compare the whole route from player eye height, including corners and reverse approaches. Check visible or missing overlaps, material scale, sightlines, original collider bounds and unload/re-entry for the changed placements. The accepted coverage and timings apply to Courtyard.

## Stage 11 priorities

| Priority | Recorded HD Graphics 630 evidence at 720p, 30 FPS cap | Question for Stage 11 |
| --- | --- | --- |
| Reproduce the packing-case frame-pacing outlier | At the case, p95 rose from 33.7 to 49.8 ms. At the west bin it changed from 34.0 to 33.7 ms. Each recorded view sampled only 23–24 intervals with capture active. | Use a matched camera route without recording to establish frequency and repeatability before attributing a cause. |
| Drying-loft submission cost | Looking west submitted 236,738 loft triangles in 17 calls. Looking south submitted zero. The architecture comparison measured 34.2 ms route p95 on both builds. | Determine whether the visible loft limits frame time under equivalent sustained workloads. Its isolated GPU time is unknown. |
| Cover geometry and instancing | At south spawn, cover submissions grew from 168 to 54,200 triangles and from 14 to 24 calls. The west-bin view submitted 41,012 cover triangles. | Measure the cost of visible and offscreen copies within size-based instance groups before changing batching or art. |

These are separate observations from the architecture and cover integrations. The measurements support workload attribution and prioritization. Sustained frame pacing, physical-device performance and release acceptance remain open downstream.
