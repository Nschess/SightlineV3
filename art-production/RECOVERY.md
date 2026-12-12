# Sightline artwork recovery

This branch is a development archive. Use GitHub main to play. The files here are for source recovery only. They do not enable new game artwork. No game logic changed.

- Open the scenes directly with Blender 5.2.5 LTS. No automatic scripts or external Blender library are required to inspect them. Source paths are relative and referenced images are packed. Preserve the repository directory structure. Optional historical authoring scripts can require their original working inputs or dependencies. Never run them to start the game.
- `character/glove-foundation-closed/Balanced.blend` preserves the contact-corrected glove. `character/step3-materials` contains the editable material study and eight source maps. `character/step4-motion/Inspect.blend` retains the inspection motion. `falcon-hand/Falcon-contact.blend` holds the integrated hand source. Runtime bindings, animations and compiled presentations are under the two Android asset trees.
- `courtyard` contains the complete Tileworks assembly, cover and modular sources. The approved compiled files are in `AndroidProject/app/src/main/assets/www/scene-art`. Historical bake notes can refer to their older export folder. `sidewinder-blender` and `arsenal-blender` contain original editable sources for the accepted runtime lineage.
- Sightline project artwork, including original meshes, bakes, textile art and environment sources. The anatomical foundation uses the [MPFB core base mesh](https://static.makehumancommunity.org/mpfb/faq/can_i_sell_models.html) under CC0. No third-party authoring packages, reference art, owner settings or signing credentials are included in this archival addition. No new license or third-party permissions are granted by this archive.

## Chalk studies

These are portable copies of the development scenes. The source commit identifiers denote private originals. The public commits deliberately have different ancestry. Machine paths have been made relative and Blender streams recompressed. The original Git objects and byte-exact scenes are kept locally. In the table, SHA-256 identifies the original bytes. Verify portable files against `SOURCE-SHA256.txt` from the repository root.

| Private source | Scene | Approval scope | Original SHA-256 |
| --- | --- | --- | --- |
| fa55f25 | [finish](stage10a/chalk-finish.blend) | Finish and character study only | 89ec2d1071612f264140856eee80dc96d17641bcfd9dabba4dcc2498dfa44693 |
| 223ea48 | [accent](stage10a/chalk-accent.blend) | Unfinished, owner review pending | 487b49513cdb6d193b9e3446b2afa7ca67015df24838bccc03e10454b2b31df0 |
