# Sightline V3 arsenal progress

Updated 18 December 2026. Read the [production standard](WEAPON-PRODUCTION-STANDARD.md) and [current roadmap](PRODUCTION-ROADMAP.md) before changing a row. This tracks the first-person revamp of 28 firearm IDs. The four melee entries, existing shipped appearances and third-person designs are outside this review.

**Weapon artwork is closed.** All 28 integrated entries retain separate owner decisions. Lark awaits final visual review. The historic Outbreak stall remains unqualified. The device and release columns stay open pending verification.

## How to read the table

- **Reference** identifies the approved direction at `e976ac19f1814428275f49067f2bf4bddc91c005`. The full editable source and evidence are in the private Kestrel lineage. The material named Kestrel on Falcon A3 is a different asset.
- **Preserve** identifies an earlier approved finish at its recorded private art SHA. These have first-person review history. They retain their decisions and are ungraded against this new floor. No retrospective rework, fresh Blender/export claim or group approval is implied.
- **Review** preserves a working candidate with open review or acceptance.
- **Proposed** reserves a recommendation for owner selection only. **Waiting** includes existing gameplay art and prior studies without approval for this new workflow.
- **Open** means evidence or acceptance is still required. **Held** keeps the revamp out of production. These labels describe new work, never removal of the existing playable entry.

| Runtime ID | Game entry | State | Direction or finish | Private reference | Owner decision | Device | Integration |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `kestrel` | Kestrel MP | Reference | Grounded | `e976ac19f181` | Direction approved | Open | Integrated, release held |
| `stinger` | Stinger LAR | Preserve | B | `f71df89b2c2a` | Finish approved | Open | Integrated, release held |
| `aurora` | Aurora-9 | Preserve | Fold | `e50c2f4510cd` | Finish approved | Open | Integrated, release held |
| `rampart` | Rampart BR | Preserve | Walnut | `898ad74db09c` | Finish approved | Open | Integrated, release held |
| `rook117` | ROOK117 | Preserve | Foundry | `69e88a1ebadf` | Finish approved | Open | Integrated, release held |
| `falcon` | Falcon A3 | Preserve | Kestrel | `2f59c5dd5a47` | Finish approved | Open | Integrated, release held |
| `breacher` | Breacher | Preserve | Sorrel | `471542b82cfe` | Finish approved | Open | Integrated, release held |
| `scatter` | Scatter-12 | Preserve | Hornet | `268d3b8751b1` | Finish approved | Open | Integrated, release held |
| `ember` | Emberline 12 | Preserve | Mariner | `c7b79ae09882` | Finish approved | Open | Integrated, release held |
| `thunder` | Thunderfall 8 | Preserve | Kiln | `a575b6f53991` | Finish approved | Open | Integrated, release held |
| `hammer` | Hammer 2-bore | Preserve | Sterling | `2bb81ca5ae54` | Finish approved | Open | Integrated, release held |
| `smg` | Vesper SMG | Preserve | Dusk · Shutter | `61391dcacb93` | Finish approved | Open | Integrated, release held |
| `mako` | Mako .45 | Preserve | Umber | `79df57e38216` | Direction approved | Open | Integrated, release held |
| `switchback` | Switchback-9 | Preserve | Flint | `5a0746827bf6` | Artwork approved | Open | Integrated, release held |
| `needle` | Needle PDW | Preserve | Slate | `44e2e67726f6` | Direction approved | Open | Integrated, release held |
| `pistol` | Sidewinder | Preserve | Sable | `bb23690b6834` | Finish approved | Open | Integrated, release held |
| `hawk` | Hawk .50 | Preserve | Anvil | `0cd9a8fe856f` | Finish approved | Open | Integrated, release held |
| `carbine` | VR-18 Carbine | Preserve | Osprey | `6b722ba656d2` | Direction approved | Open | Integrated, release held |
| `ranger` | Ranger DMR | Preserve | Ridgeway | `fab5d36` / `443bf79` | Finish approved | Open | Integrated, release held |
| `tide` | Tideglass DMR | Preserve | Breakwater | `4fa0ea4` / `8d9fb86` | Finish approved | Open | Integrated, release held |
| `vantage` | Vantage Scout | Review | Lark form | `a270279` / `babafe9`, finish SHA-256 `932f497bc5b7…` | Form approved, finish art and gameplay pending | Open | Integrated, release held |
| `pinion` | Pinion SR-20 | Review | Talus materials | Private checkpoint `fc56bd36bb01` | Working art accepted. Export and poses checked in simulation. Native Blender, rendered review and performance open | Open | Integrated, release held |
| `longbow` | Longbow | Review | Blackpine | Private checkpoint `53cdafc9b8da` | Working art accepted. Export and poses checked in simulation. Native Blender, rendered review and performance open | Open | Integrated, release held |
| `bulwark` | Bulwark LMG | Review | Redoubt | Private checkpoint `febd164d96cb` | Working art accepted. Export and poses checked in simulation. Native Blender, rendered review and performance open | Open | Integrated, release held |
| `mistral` | Mistral LSW | Review | Traverse | Private checkpoint `453a43f6eab9` | Working art accepted. Export and poses checked in simulation. Native Blender, rendered review and performance open | Open | Integrated, release held |
| `forge` | Forge Drum-45 | Review | Temper | Private checkpoint `bc12c75864c1` | Working art accepted. Export and poses checked in simulation. Native Blender, rendered review and performance open | Open | Integrated, release held |
| `bastion` | Bastion-86 | Review | Cairn | Private checkpoint `0f87aa171e34` | Working art accepted. Export and poses checked in simulation. Native Blender, rendered review and performance open | Open | Integrated, release held |
| `cyclone` | Cyclone-54 | Review | Squall | Private checkpoint `8af3d14d81b2` | Working art accepted. Export and poses checked in simulation. Native Blender, rendered review and performance open | Open | Integrated, release held |

## Kestrel qualification record

| Kestrel MP gate | Evidence or remaining action |
| --- | --- |
| Authoring | Editable Blender scene retained. Verify its digest against the standard. |
| Export | Geometry and response fields round-tripped. Matching offline and phone-host candidate. |
| Player view | Actual renderer reviewed at desktop and touch-preview sizes in ready, centered, shade and movement states. |
| Motion | Scripted normal and slow playback reviewed. Manual input and device playback remain open. |
| Budget | Ready and peak counts within budget. Live performance and physical hardware remain separate gates. |
| Decision | Direction approved on 15 December 2026. Preserve the source. No further cosmetic pass requested. |
| Rollout | Private candidate. Physical Galaxy A17, low-end hardware, production integration and release remain open. |

## Prior qualification records

**Owner decisions.** Mako .45 Umber was approved for artistic direction at private checkpoint `79df57e382168b85749af23acaec437b13d87e29`. Its Blender scene, matched frames and measured costs stay on the feature lineage. Mako and Kestrel require separate device and integration evidence.

**Switchback-9 · Flint.** Artwork approved at private checkpoint `5a0746827bf64c50caf4e92b5e37bf3efd31a8eb`. Preserve the technical evidence and separate device and integration gates. **Needle PDW · Slate.** The owner approved the corrected direction at private source `dd756488061124c3f9b95589c9bb3c87fb5086ad`, preserved with the review at `44e2e67726f6b009d9cd59a164206b6da828ba30`. **Sidewinder · Sable.** The owner approved Sidewinder Sable at private source `bb23690b6834c6977a66d4601f6674eb34c36178` and review `6321af4e2aa378b05d4e29144246c0bade0005f8`. Preserve both. The owner approved Hawk .50 Anvil at private source `0cd9a8fe856fd52e7e873b33ce7d3f2832c59343` and review `92f6fde4f59e040ec2f4d049c8f016038df5a4b5`. Preserve the form at `2280a5d`. VR-18 Osprey received artistic approval at private review `99a667e`. The form at `a383db4` and source at `6b722ba` remain private. Technical acceptance is pending. The first-wave hitch also occurs with the original model. The earlier 416.6 ms pause remains unexplained. The owner authorized Ranger DMR production independently. Artistic review is pending. Physical Android acceptance and gameplay integration remain on hold.

When a decision changes, update the row and this qualification record with the actual ID, authoring SHA, export identity, player evidence, motion evidence, cost, owner scope, device and integration results. Retain the previous results in the roadmap. Reconcile IDs and names with both runtime catalogs, including the separately registered ROOK117. Allow only one entry in active production.
