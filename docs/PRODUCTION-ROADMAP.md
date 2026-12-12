# Sightline V3 production roadmap

## Authoritative source and current milestone

[GitHub `main`](https://github.com/Nschess/SightlineV3/tree/main) owns the accepted playable source. **Stage 10 consolidation** is the annotated tag `sightline/production-stage10`. Resolve it with `git rev-parse "sightline/production-stage10^{commit}"`. Check the live `refs/heads/main` with `git ls-remote` against the verified GitHub URL before claiming synchronization. Local recovery bundles and detached checkouts can be months behind.

Start from [README](../README.md) with `PLAY-SIGHTLINE.bat` (Node 24). Offline only uses `SIGHTLINE.bat offline` then `SIGHTLINE.bat open-offline` in a second window. For a clean update, fetch the correct remote and fast-forward only. Preserve dirty or divergent work in place.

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

- **Next objective — Stage 10A owner art review.** Chalk `413bc22` and brief `9e515d6` remain references. Finish and character improvements `fa55f25` are protected on local `codex/chalk-finish-preserved`. Accent candidate `223ea48` on `codex/chalk-accent-review` awaits review. No runtime promotion. Review against the approved concept at player scale before authorizing more art. Older held exteriors, retired Shoal, rejected glove reduction, kiln and discarded experiments stay archived. See the private decision ledger at `223ea48:docs/PRODUCTION-ROADMAP.md` in the original repository.
- **Stage 11.** Measure the drying loft triangle concentration, increased cover geometry and inconclusive packing-case pacing. Measure shader/GPU cost, Meridian outliers and shadow edges before optimizing.
- **Stage 12.** Recheck native phone hosting, Galaxy A17 lifecycle and both Wi-Fi directions. Host-enabled experiments `6f34da6` / `cd0f81c`, mobile projection comparisons, new controls, diagnostics, graphics and recovery-integration branches retain separate acceptance requirements. Keep original Android recovery refs. Do not replace current shared pages with earlier branch snapshots.
- **Stage 13.** Require release-gate evidence, device acceptance, rights and signing review before distribution. No binary release authorized by this consolidation.

## Consolidation checks and limits

The two Android trees have distinct entry pages. Regenerate pins using `node tests/phase5-refresh-android-hashes.cjs`, verify `node tests/phase2-android-asset-parity.mjs` and refresh the package inventory after edits. Never lower integrity thresholds to make a test pass.

The focused suite passed 110 checks, including active roster motion, Adventure, cleanup, transport and two local managed lobbies. Edge exercised Offline Courtyard → Meridian → Courtyard, movement, Falcon, the optional finish and emulated touch startup. Emulation does not establish physical-device acceptance. A separate legacy diagnostic forces retired default and recon wardrobes and exceeded its 4 mm floor threshold (4.09 and 5.16 mm). Keep that diagnostic visible, separate from active roster results. Native APK, physical LAN, sustained performance and release TLS delivery remain unverified.
