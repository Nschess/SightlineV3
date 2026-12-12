# Original roster technical consolidation

This candidate uses playable R12 `9572b8e9cd68397ee7d857500b1dc0ebec4e6f7e` as the rollback and the source of all unchanged gameplay code. Original art comes from R6 `98d813b25309109ed0af551093af483d913c5988`. All eight recovery inputs were independently matched to the user-supplied `operators_glb.zip` (SHA-256 `a9ff8747d91bb943f32a8bb3a08c0565a0b2814adf07aef12e55ca7648ad1c05`).

| Decision | Checkpoint or subsystem | Scope |
| --- | --- | --- |
| KEEP | R1–R6 operator mapping, checksum pins and roster batching | Retain the original Rivet, Tarn, Quill, Vesper, Cinder, Moss, Brick and Dune GLBs and historical portraits. Keep five operators per faction, stable IDs, wardrobe migration and progression. Preserve authored weights in the GLB files. The existing loader builds one skinned body draw and uses the game weapon in play. |
| KEEP | R12 Riptide, Ashfall and Hollowed | Preserve both stylized GLBs and their loaders from R12. Visual files, appearances, combat behavior and native paths for Hollowed stay at the R12 baseline. |
| KEEP | Camera branch `eba1d86` | Port the existing vertical FOV range of 50–100 degrees, stored setting validation and ADS cap at current hip FOV. The default is 72 degrees. Keep camera projection, touch sensitivity, scope centering and viewmodel integration. |
| KEEP | R6 locomotion and existing CPU work | Keep the shared 22-bone system, distance-driven phase, contact sampling, reusable scratch state, render LOD and weapon fitting. Use the current R12 runtime as the assembly base. |
| VERIFY | R7 stance and deformation fixes | Retain the evaluated run reach and contact window, lateral knee direction, planted-foot lock recovery and guard rails. Knee weight blending is applied at load; Riptide and Ashfall also retain the existing cuff bind. These affect posed appearance. Verify binds, posed fabric, grips and contacts with the restored originals. |
| KEEP | Android and host integrity | Keep existing allowlists and private routing. Refresh host and Android source manifests and embedded host HTML pin for the restored asset bytes. |
| REJECT | R7 scalp trims and R8–R12 eight-operator art | Restore authored headwear and scalp bytes, geometry, uniforms, textures and portraits. The former scalp-fit production assertion is replaced by an independent exact-original hash check. R7 historical scalp experiments remain in Git. |
| REJECT | Post-R12 R13, military foundation, Vesper/Rivet/Brick art experiments | Exclude body proofs, face geometry, costume reconstructions, surface and equipment repainting, and geometry reduction work. |
| REJECT | Shared anatomical damage pilot `2215554` | Keep this experiment archived. The candidate uses R12’s existing Offline and LAN combat authorities. |

Motion and viewport checks use the source runtime in Node. Live gameplay, device GPU performance and commercial distribution rights require separate acceptance. This branch is an isolated candidate for approval.
