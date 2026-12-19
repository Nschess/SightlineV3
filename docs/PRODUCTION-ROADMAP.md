# Sightline V3 production roadmap

## Authoritative source and current milestone

[GitHub `main`](https://github.com/Nschess/SightlineV3/tree/main) owns the accepted playable source. **Stage 10 consolidation** is the annotated tag `sightline/production-stage10`. Resolve it with `git rev-parse "sightline/production-stage10^{commit}"`. Check the live `refs/heads/main` with `git ls-remote` against the verified GitHub URL before claiming synchronization. Local recovery bundles and detached checkouts can be months behind.

Start from [README](../README.md) with `PLAY-SIGHTLINE.bat` (Node 24). Offline only uses `SIGHTLINE.bat offline` then `SIGHTLINE.bat open-offline` in a second window. For a clean update, fetch the correct remote and fast-forward only. Preserve dirty or divergent work in place.

## PC source integration and release policy

The owner approved policy checkpoint `c6e50adba784` as the rollback point for the twelve regression repairs. Keep the candidate private until the PC checks and owner review are complete.

The owner approved `fa702a697e3f` as the consolidated source candidate over `b6cc3bc3ddec`. Preserve HOST `d62da86d836a`, the 28-weapon roster, graphics, input and gameplay. Keep character work paused until integration. The owner reported smooth lobby and combat. Accelerated gameplay measurements remain open.

Before `main`, run `tools/require-release-acceptance.ps1 -Mode WindowsIntegration`. Use the current manifest fingerprint and hashed evidence for source integrity, regression results, automated mobile coverage, Android asset parity, PC gameplay and [frame pacing](ARSENAL-INTEGRATION-PLAN.md#performance-standard). Obtain owner approval before pushing. A failed or missing check blocks integration.

**Regression repair, HOST `bc6398128f49`.** The retired wardrobe importer now includes weighted shin vertices in its contact samples. It previously missed fabric below the boot during a run. Both 4 mm checks pass unchanged. The active roster follows a separate path. The other 148 hosted files match `d62da86d836a`.

The portable tests use the 19-map migration `77fa265`, Stage 10 `01c1711` and the approved `c6e50ad` pages. They compare map data, renderer changes, generated collision boxes, ordered movement and Android pins. The historic Courtyard build and restoration required opposite renderers. The current check exercises the accepted skyline and cover replacement. Original pre-migration pages remain unavailable for byte verification. Their digests survive in both historical inventories. Android checks exercise the v15 routes and HUD51 text controls.

The sequential suite passed 593 checks with no failures. The private UV check skipped in the portable tree passed with its original files. Three certificate checks passed with an ephemeral fixture. Loopback rooms, both six-mode simulations and Adventure cold restore passed. Actual accelerated frame pacing, live LAN and physical Android remain unverified. Stop before pushing.

PC publication requires `WindowsRelease`. Physical Android testing is deferred to `AndroidRelease`. Android performance remains UNVERIFIED. Keep Android support, source parity, automated tests and every device, LAN and signing requirement for Android release.

## Preserved gameplay baseline

The [arsenal tracker](WEAPON-ARSENAL-TRACKER.md) records all 28 entries. Preserve the private authoring references separately. Release remains on hold.

## Prior weapon art decisions

**15 December 2026.** The owner approved the grounded Kestrel MP direction at private reference `e976ac19f1814428275f49067f2bf4bddc91c005` as the artistic floor for the 28 firearm entries. Apply the [production standard](WEAPON-PRODUCTION-STANDARD.md) and consult the [arsenal tracker](WEAPON-ARSENAL-TRACKER.md) before any firearm work. This replaces illustrated concept selection for these entries. The Stage 10A character brief remains separate.

**Documentation scope.** Carry only the approved workflow, repository instructions, tracker and catalog check from the private study. Base and rollback are `7c307d00a5a7717baf131b5449b7b47afcaee420`. Check both runtime inventories and the source manifest. Preserve all gameplay and art bytes. Keep the private art, screenshots, local QA and rejected history outside this change. The public playable Kestrel remains the earlier version.

**16 December 2026.** The owner confirmed Kestrel as a quality benchmark and approved Mako .45 Umber at private checkpoint `79df57e382168b85749af23acaec437b13d87e29`. Study the approved arsenal and decide each exterior independently. Reuse the Blender, material, performance and integration methods. The owner subsequently approved Switchback-9 Flint at private checkpoint `5a0746827bf64c50caf4e92b5e37bf3efd31a8eb`. The owner approved the corrected Needle PDW Slate direction. Private source `dd756488061124c3f9b95589c9bb3c87fb5086ad` and review `44e2e67726f6b009d9cd59a164206b6da828ba30` stay separate from public gameplay. The owner approved only the Sidewinder Sable optimization at private checkpoint `c346a88f3e62e0e1d197710677373b9f729aec84`. Preserve it for technical comparison.

**17 December 2026.** The owner approved Sidewinder Sable at private source `bb23690b6834c6977a66d4601f6674eb34c36178` and review `6321af4e2aa378b05d4e29144246c0bade0005f8`. Preserve both. The owner approved Hawk .50 Anvil at private source `0cd9a8fe856fd52e7e873b33ce7d3f2832c59343` and review `92f6fde4f59e040ec2f4d049c8f016038df5a4b5`. Preserve the form at `2280a5d`. The owner subsequently approved VR-18 Osprey’s artistic direction at private review `99a667e`. Preserve form `a383db4` and art `6b722ba` on the private lineage. The approved [surface workflow](WEAPON-PRODUCTION-STANDARD.md#artist-directed-blender-surfaces), generic offline tools and form verification are shared. Technical acceptance is pending. Fifteen controlled trials reproduced the later wave hitch on both player routes. The 416.6 ms pause before that wave remains unexplained. The owner approved the Ranger capability audit and rejected the private Cypress form. The owner approved Ridgeway’s direction at private review `1f8241b`. The owner authorized material production on the corrected Ridgeway form `8ca98ee` after private review `a875192`. On 18 December the owner approved Ranger DMR Ridgeway’s finish. Preserve private source `fab5d365b8a145dcd2f0f36cfa10e44fc6ac4794` and review `443bf79afab085139aca41495a81a727f045db38`. Shared offline Blender surface and selective UV tools reproduced the reviewed mesh and UV bytes. The owner approved Tideglass DMR Breakwater’s direction at private form `ea79812` and review `f4b1bfd`. The owner approved its finish at private source `4fa0ea4` and review `8d9fb86`. Vantage Scout Lark is authorized for private form review only. Require owner approval of matched gameplay before finishing. For each remaining entry, study the role and the approved roster before selecting the modeling method. Reject derivatives during form review. The artwork and game changes stay private. Keep the Outbreak investigation independent unless new evidence connects the pause to the artwork. Physical Android acceptance and gameplay integration remain on hold.

**Documentation handoff.** The updated instructions and tracker use `eed3484a8721d108428625704f5430863454fa98` as their rollback on `codex/weapon-policy-only`. Keep private gameplay assets, captures and art history out of this change. Physical Galaxy A17 verification, the earlier Outbreak hitch and shared glove work remain separate. No game promotion or release.

## Clean recovery

**Playable source** is [GitHub main](https://github.com/Nschess/SightlineV3/tree/main). The consolidated gameplay checkpoint is `01c1711`. The recovery documentation and inventory update is tagged `sightline/recovery-main-v1`. Verify the live branch using the remote, since later accepted changes can advance it.

From an empty parent folder in Windows CMD with Git and Node.js 24, use the following commands. No archived Codex directory, asset server, Python or Blender is needed for PC play.

```bat
git clone --branch main https://github.com/Nschess/SightlineV3.git SightlineV3
cd SightlineV3
git status -sb
git rev-parse HEAD
git ls-remote origin refs/heads/main
node tests/phase2-android-asset-parity.mjs
powershell -NoProfile -File tools/package-candidate.ps1 -VerifyOnly
PLAY-SIGHTLINE.bat
```

**Editable source** lives on [codex/chalk-source-recovery](https://github.com/Nschess/SightlineV3/tree/codex/chalk-source-recovery). From the same parent folder, use `git clone --single-branch --branch codex/chalk-source-recovery https://github.com/Nschess/SightlineV3.git Sightline-Art`. See `art-production/RECOVERY.md` and `art-production/SOURCE-SHA256.txt` there. Use Blender 5.2.5 LTS. The portable copies preserve the project scenes, packed artwork, character motion and rig data. Local paths and archive compression can differ. The approved gameplay assets, runtime maps, configs, textures and animation logic remain under `AndroidProject/app/src/main/assets` on main.

**Reset boundary.** The public development branch contains reviewed snapshots, not the private commits. Keep the original repositories, unpublished edits, local artwork, historical build archives, evidence and owner-only keys until any needed private copies have been verified off this PC. Recovery of the signed Android application requires separate signing credentials. Software installations, native dependencies and device acceptance are separate from source recovery. See [Android setup](../AndroidProject/PHONE-HOST-RUNTIME-SETUP.md).

## Included in the consolidated source

| Area | Integrated work and provenance |
| --- | --- |
| Core | Previous GitHub base `77fa265` through previous local main `e366bbd`. Adventure, saves and streaming, Uptown, existing solo and multiplayer modes, and original character recovery. |
| Characters and LAN | `68decc7`, `6cb45dd` and `eea0fec`. Ten operator appearances, four Hollowed families, movement and tracking, posture, automatic discovery, named rooms, editable settings, host authority, readiness and reconnect. |
| First person | Cleanup `d9f075f`, glove and sleeve `5941d28` / `0674c8b`, shared rig `a816721`, fabric `3d54849`, Falcon and restrained reload `28c35e0` through Stage 8 `66cfb2f`. Optional inspection remains separate. |
| Environment | Stage 9 `06bd726` / `bc02f4e`. Tileworks architecture, pavement, 14 cover placements, Meridian South Intake and reusable environment resources. |
| Response | Stage 10 `0509b4b`, `e22051e` and `5c2785e`. Courtyard shelter, indoor separation and shared first-person response. The accepted final runtime was selected once, excluding private review history. |
| Cross-branch reconciliation | HUD51 packaged interface from `b0cd2cf`, preserving Adventure routing and the later desktop controls. DEV24.9 stick response reference `24c9034`. Approved Contour Relay `59c0974` mapped onto the current authored mesh with the retained finish ID. No bulk replacement from recovery builds. |
| Delivery | Explicit LAN asset routes, Android WebView permissions for local assets, verified phone-host staging including its manifest, refreshed inventories and teardown regression coverage. |

Historical hashes are provenance in the original development repository. Private ancestors need not exist in a fresh production clone. The accepted playable files are in main. Local rollback tag `codex/pre-consolidation-e366bbd` preserves the previous source. Use a separate checkout for comparison, never reset the owner's tree.

## Isolated and pending

- **Next objective — Stage 10A owner art review.** Chalk `413bc22` and brief `9e515d6` remain references. Finish and character improvements `fa55f25` are protected on local `codex/chalk-finish-preserved`. Accent candidate `223ea48` on `codex/chalk-accent-review` awaits review. Their portable development copies are in the source recovery branch. No runtime promotion. Review against the approved concept at player scale before authorizing more art. Older held exteriors, retired Shoal, rejected glove reduction, kiln and discarded experiments stay archived. See the private decision ledger at `223ea48:docs/PRODUCTION-ROADMAP.md` in the original repository.
- **Stage 11.** Measure the drying loft triangle concentration, increased cover geometry and inconclusive packing-case pacing. Measure shader/GPU cost, Meridian outliers and shadow edges before optimizing.
- **Stage 12.** Recheck native phone hosting, Galaxy A17 lifecycle and both Wi-Fi directions. Host-enabled experiments `6f34da6` / `cd0f81c`, mobile projection comparisons, new controls, diagnostics, graphics and recovery-integration branches retain separate acceptance requirements. Keep original Android recovery refs. Do not replace current shared pages with earlier branch snapshots.
- **Stage 13.** Require release-gate evidence, device acceptance, rights and signing review before distribution. No binary release authorized by this consolidation.

## Consolidation checks and limits

The two Android trees have distinct entry pages. Regenerate pins using `node tests/phase5-refresh-android-hashes.cjs`, verify `node tests/phase2-android-asset-parity.mjs` and refresh the package inventory after edits. Never lower integrity thresholds to make a test pass.

The focused suite passed 110 checks, including active roster motion, Adventure, cleanup, transport and two local managed lobbies. Edge exercised Offline Courtyard → Meridian → Courtyard, movement, Falcon, the optional finish and emulated touch startup. Emulation does not establish physical-device acceptance. A separate legacy diagnostic forces retired default and recon wardrobes and exceeded its 4 mm floor threshold (4.09 and 5.16 mm). Keep that diagnostic visible, separate from active roster results. Native APK, physical LAN, sustained performance and release TLS delivery remain unverified.
