# Sightline V3 Project Instructions

These project requirements supplement the global Codex Engineering Standards. If a project instruction conflicts with the global standards or the user's current request, follow the higher-priority instruction.

## Mandatory session and GitHub workflow

1. Before development, read this file and [the production roadmap](docs/PRODUCTION-ROADMAP.md). Inspect `git status -sb`, `git worktree list`, `git branch -vv` and `git remote -v`. Identify the verified GitHub remote, fetch its main branch without tags, and compare `git rev-list --left-right --count main...<remote>/main` and the active HEAD. If offline, report freshness unverified. Never infer freshness from a folder, chat or local branch name.
2. [Nschess/SightlineV3 on GitHub](https://github.com/Nschess/SightlineV3/tree/main), branch `main` (lowercase), is the authoritative accepted production source. The consolidation checkout calls it `github`. A fresh clone usually calls it `origin`. A local bundle is recovery media only. Avoid working on a detached or stale checkout.
3. Develop in a dedicated `codex/` branch or worktree. Keep unapproved experiments and rejected assets out of main, including intermediate history. Check existing production ancestry before integrating.
4. For every owner-approved improvement, run focused validation, commit, integrate and push to verified GitHub main. Inspect all outgoing commits for credentials, local settings, unapproved work and artifacts. Respect branch protection and use a PR if required. Verify the live remote SHA against local main after the push. Source integration never authorizes signing or publishing a game release.
5. Never leave accepted work solely in a private checkpoint without recording its source, integration status, blocker and next action in the roadmap. Record unavailable checks honestly.
6. Preserve unfinished work on named recovery refs with its purpose and approval state. Share only explicitly safe refs. Never push all branches or tags indiscriminately.
7. Preserve owner edits. Never overwrite them or perform destructive Git operations, force pushes, history rewrites or branch deletion without explicit authorization. Keep a rollback ref before consolidation.
8. Keep the roadmap synchronized with actual implementation, validation and owner decisions. Use stable tags or exact SHAs. Historical resume notes do not override it.
9. End each completed task with the current branch, commit, verified push status and next development objective.
10. Within approved scope, perform routine technical operations without repeated approval gates. Stop for genuine scope, permission or safety conflicts and meaningful owner decisions.

## Reset and recovery

- Use the verified public https://github.com/Nschess/SightlineV3.git repository. Start a clean session in a clone of `main`. Confirm its HEAD and upstream before work. Use [the recovery commands](docs/PRODUCTION-ROADMAP.md#clean-recovery) instead of an old Codex directory.
- `codex/chalk-source-recovery` holds portable authoring snapshots, including both Chalk revisions. It is an archive for development, never the playable baseline. Do not merge or run its historical authoring scripts as a startup step. Keep approved source, animation and texture dependencies recoverable alongside the game.
- Every branch in this repository is public. Verify rights and remove private metadata from export copies before publishing. Keep credentials, signing material, private patches, local SDK paths, machine configuration and unreviewed branch history off GitHub. Keep exact originals where changed.
- Before storage cleanup, inventory uncommitted/ignored files, all linked worktrees and Git directories, verify a separate clean clone and any private backups, then obtain explicit owner approval per deletion scope. A second copy on the same PC cannot protect against a reset. Never delete a shared Git directory while another checkout depends on it.

## Protected baselines and scope
- Treat the Phase 8 master, the original historical ZIP archives, and the verified Claude v12.8 DEV package as protected recovery sources. Do not overwrite or delete them.
- Make changes in a clearly isolated candidate or working copy. Do not silently turn the independent package extraction into a replacement release.
- Preserve the Claude v12.8 recovery snapshot and the accepted ten-operator gameplay roster. The rejected procedural character merge and rejected Legendary skins are not approved replacements.
- Preserve the approved HUD51 mobile interface, 28 active firearms, the complete map registry including Uptown, Infection and Outbreak, multiplayer authority, and Android offline/phone-host parity unless the user explicitly scopes a change to them.

## Sightline architecture
- The Android WebView source is under `AndroidProject/app/src/main/assets/`; keep `www` and `phone-host` copies in parity when changing shared gameplay assets.
- The game uses Three.js r128. Keep runtime assets local for offline and phone-host use; do not rely on an external asset server.
- Inspect the real first-person viewmodel, third-person renderer, weapon anchors, animation paths, and relevant asset loading before modifying visual systems. Similar-looking paths may be independent implementations.
- Keep combat statistics, hitboxes, authoritative multiplayer behavior, and weapon timing unchanged unless the task explicitly authorizes gameplay changes.
- Use original or license-verified art assets. Record provenance and license terms for imported third-party models, textures, and audio.

## Acceptance evidence
- Distinguish source-level checks, isolated runtime checks, actual in-game visual checks, Android builds, and physical-device tests. Never present one as proof of another.
- For 3D or UI changes, inspect screenshots from the actual game renderer at relevant gameplay states. Source checks and standalone previews do not establish in-game visual acceptance.
- Report unsupported states as UNVERIFIED or BLOCKED and explain the specific missing check. Production release and promotion remain blocked until their stated acceptance gates pass.
- For Android work, verify asset parity between offline and phone-host trees and report clean-build/device limits separately.

## Mobile-first acceptance
- Treat Android as the primary platform and Samsung Galaxy A17 as the reference device. Target consistent 60 FPS where achievable and a stable 30 FPS fallback. Preserve adaptive quality, animation LOD and responsive touch controls.
- Preserve one body draw submission per human operator. Judge geometry, texture and material changes at mobile gameplay distances, with distinct Cobalt and Ember cues and readable HUD and scope views.
- Compare candidates against the last accepted baseline under identical workloads. Record animation CPU p50 and p95, triangle and draw counts, geometry and texture memory, readability at mobile viewport sizes, and pose stability at 15, 20, 30 and 60 simulated FPS plus irregular intervals.
- Include sustained human and Hollowed combat workloads. Verify combat regressions, Android assets, source parity and runtime model resolution. Report simulated timings separately from manual mobile measurements. Require manual mobile acceptance before MAIN promotion.

## Lineage ownership and artifact classes
- Establish the feature-owning lineage from project notes, source inventory, and checkpoint ancestry before game-code edits. Keep recovery, gameplay-expansion, Android, and feature branches separate; do not assume a recovery candidate owns Adventure Mode. If ownership is unresolved, do not guess or merge; continue independent safe work and report the missing lineage.
- Runtime unavailability does not end unrelated safe engineering work. Continue source-level implementation and focused checks, while marking actual gameplay/runtime acceptance UNVERIFIED.
- Complete source WIP/checkpoint ZIPs and private PC test packages are permitted after the source manifest, archive contents, path safety, and root `AGENTS.md` have been verified. Mark them `WIP-UNVERIFIED` when gameplay/runtime acceptance is outstanding. These are not releases.
- Private Android debug APKs are permitted after build, package identity, debug signing mode, source/asset integrity, and checksum verification. Real-device/gameplay status remains separate and debug APKs are not production-ready.
- Keep `require-release-acceptance.ps1` fail-closed for production. Test/WIP exceptions must use separate commands and may not weaken production checks. A source-level pointer-lock fix is not gameplay-verified until actual pointer/touch interaction is exercised.

## Principal Game Engineer Protocol
- Before a change, name the authoritative candidate, affected player journey/platforms, dependent systems, acceptance evidence, and rollback point. Avoid repeating reliable checks.
- Implement the complete scoped experience and preserve approved systems. Use focused regression coverage for the changed behavior.
- When an owner reports a gameplay/runtime defect after PASS, investigate the escaped defect and why the earlier verification missed it. Fix the root cause and add a targeted regression test where practical; record unresolved test gaps.
- Report PASS only for executed checks with evidence. Source tests do not establish gameplay, visual, physical-device, or LAN acceptance.
- Track first-pass acceptance and escaped defects through `tools/record-engineering-outcome.ps1`; use `-Summary` for metrics and count only owner outcomes with intact hashed evidence. Do not assume or manufacture a 99% rate.
- Production releases fail closed through `tools/require-release-acceptance.ps1`: `SIGHTLINE.bat release-check`, direct Android Gradle release tasks, the Android release helper, and release-manifest generation all enforce it. A failed, stale, missing, or unverified mandatory gate blocks release. Debug/test builds remain clearly non-production.
- Release evidence must identify the current candidate fingerprint and hash each evidence artifact. After source changes, run `powershell -NoProfile -ExecutionPolicy Bypass -File tools\update-package-content-manifest.ps1` before collecting candidate-specific evidence.

## Persistent project instructions
- Keep this file at the root of every new or extracted editable Sightline DEV project before beginning development.
- Use the workspace helper `tools/preserve_sightline_dev_instructions.py` to prepare missing instruction files and verify project roots and new DEV ZIP packages.
- If an extracted project already has an `AGENTS.md` that differs from this one, preserve it and review both before reconciling. Never replace newer or project-specific rules with an older copy.
- Every newly created DEV ZIP must contain the applicable `AGENTS.md` at the project root, byte-identical to the staged project's file. Verify the archive before delivery.

## Artistic production and visual acceptance

- For every asset, Blender operation, material, animation and game integration, record the intended appearance, approved reference, viewing conditions and recoverable source. Inspect the initial render at delivery resolution. Identify visible defects independently and trace them to the mesh, pose, bind, weights, materials, camera, lighting, export or runtime before editing.
- For anatomy work, isolate the body part first. Compare neutral, open and relaxed load-bearing poses from multiple angles against anatomical references and photographs. Inspect joint axes, silhouettes, soft-tissue volume, wrist continuity and contact. Reintroduce equipment only once the isolated foundation passes.
- Apply a targeted correction, render it, and inspect the full-size image against a matched before image and the approved direction. For animation, review normal-speed transitions. For game-facing work, inspect the exported asset in the actual player view and relevant exposed poses. Check Blender-to-game deformation when the two appearances differ.
- Reject an intermediate result for broken anatomy, distorted digits, unnatural joint motion, disconnected or floating geometry, obvious clipping, incorrect proportions, toy-like forms, unintended shading or significant drift from the approved direction. Correct visible failures within scope before presenting work for acceptance. Metrics, export success and a favorable camera angle cannot override a visible failure.
- After two unsuccessful targeted corrections, stop using that method. Preserve successful work, reassess the foundation and evaluate a materially different approach or a license-verified alternative. Report a specific blocker when further progress requires user input. Keep final artistic approval with the owner.
- Attach full-resolution before-and-after evidence, candidate identity, diagnosis, correction, measured results and remaining defects. State which angles, poses, platforms or artistic judgments remain unverified, including any limitation on inspecting the images.

## Production management

- Use [the master production roadmap](docs/PRODUCTION-ROADMAP.md) as the authoritative record of the active task, approved assets, decisions, issues and checkpoints. Update the existing record when a decision changes. Retain earlier evidence with its original scope and fingerprint.
- Keep one primary objective active. Before implementation, record its dependencies, authorized scope, protected components, deliverable, visual gate, technical checks, completion criteria and next task. Reopen a closed stage only for a recorded regression or blocking dependency. Obtain approval before changing an asset's intended role.
- Track authoring, export, showcase playback, normal-game integration, device verification and owner approval separately. For character motion, review the complete player sequence at normal speed and in slow playback. Trace actual draw submissions when investigating overlap, disappearing geometry or unexpected hand substitutions. Reject broken finger or thumb anatomy, sleeve/cuff separation and abrupt transitions.
- Use the least expensive check that answers the current question. Reuse valid evidence, run visual jobs sequentially and reserve comprehensive testing and packaging for integration milestones. Preserve original zero-cost assets. Consolidate feedback at meaningful visual approval gates and record unresolved limitations before promotion.

## Weapon production standard

- Before each new player model, follow [Independent art direction](docs/WEAPON-PRODUCTION-STANDARD.md#independent-art-direction). Study fresh role-specific references, flag resemblance risks across the approved arsenal and choose the modeling approach from this entry's forms. The last success confers no design preference. Reject a recognizable derivative even when it passes technical checks. Reuse the offline tools, selective UV support and validation where appropriate. Compare preliminary shading in both layouts and wait for the owner's form decision before baking or packing a finish. Run one heavy task at a time, one background Blender with at most two threads, and close temporary processes after each job.

- When a procedural assembly fails in the player view, stop and use the [artist-directed Blender workflow](docs/WEAPON-PRODUCTION-STANDARD.md#artist-directed-blender-surfaces) and shared offline tools. Preserve Osprey’s approved method while designing each body independently. Review the large forms and preliminary materials in gameplay before fine detail. Artistic approval never closes the technical gate.

- For new player artwork, checkpoint the exported form and its lit and unlabeled gameplay comparisons in `art-production/<id>/review`. Run `node tools/weapon-form-gate.cjs <id> <form.json>` before baking a finish and call its verifier in the packer. An unreviewed mesh or changed evidence returns to form review. The checkpoint records the artist’s decision. Only the owner grants final approval.

- Before any arsenal art work read [the weapon production standard](docs/WEAPON-PRODUCTION-STANDARD.md), [the 28-entry tracker](docs/WEAPON-ARSENAL-TRACKER.md) and the active roadmap entry. These instructions supersede the concept-first section for firearms. A queue recommendation does not start work. Complete and secure owner approval for one entry at a time.
- The owner-approved Kestrel MP at `e976ac19f1814428275f49067f2bf4bddc91c005` sets the minimum quality for player art. Its visual design belongs to Kestrel alone. Never use an approved exterior, palette or detail layout as the starting template for another entry. Preserve its original scene, tools, render settings, reference frames and source. A missing private reference blocks artistic sign-off. Never substitute an older main model or restart abstract concept selection.
- Before designing each asset, study the approved arsenal in matched gameplay views. Read [Independent art direction](docs/WEAPON-PRODUCTION-STANDARD.md#independent-art-direction). Record the role, closest visual neighbors and a brief for the new silhouette, large forms, surface details and material relationships. Use the proven Blender, rendering, optimization and integration procedures. Make fresh artistic decisions for every entry.
- Compare at play size with color and labels suppressed, then check full color and movement. Reject recolors and repeated compositions. Preserve successful work, isolate any specific resemblance and change only what improves the player's view. No novelty quota, unnecessary restart or decorative complexity.
- **Credibility comes first.** Follow [Credibility before distinction](docs/WEAPON-PRODUCTION-STANDARD.md#credibility-before-distinction). Judge proportion against the hands, foreground scale, visual hierarchy and material boundaries in actual play before judging originality. Reject a shape that looks padded, swollen or ornamental even when instantly recognizable. Shared visual conventions are acceptable. Preserve the original design and proven pipeline when a local correction is enough.
- After credibility passes, compare the body against the full approved roster in matched, unlabeled grayscale player views. Suppress markings, accents and fine decoration. Require a distinct read from plausible proportions and the arrangement of large forms. A different color or attachment alone cannot carry the design. When the comparison exposes a resemblance, improve the composition within plausible limits and recheck credibility first.
- Build an original, nonfunctional Blender exterior with grounded Counter-Strike-level visual ambition and an AFPH-inspired military identity. Require convincing proportions, distinct silhouette, fitted transitions, restrained surface response, readable layers and an unobstructed player view. Give each entry its own shape and material hierarchy. Reject toy-like, futuristic, boxy or oversimplified work at first detection. Trace the fault before revising. Never cover up weak form with surface noise, effects or polish.
- Review matched first-person gameplay frames, motion, sleeve contact and both layouts against the standard. Keep source, export, runtime, performance, physical-device and owner gates separate. Preserve gameplay, previous working art and low-end budgets. Never advance on a presentation render, a metric alone or an unresolved critical failure. Stop polishing once no meaningful player-visible or measured gain remains.

## Concept-first art direction for other original first-person assets

- For original first-person assets, agree on the artistic brief, the fixed character and gameplay interfaces, the player view, and independent examples of the intended quality. Preserve previous studies for comparison. Retired exteriors impose no design constraints.
- Start with distinct original 2D concepts at comparable first-person scale. Change the large shapes, visual rhythm and material hierarchy. Label AI-assisted artwork, credit references and record limitations. If the required concept tools are unavailable, report the gap. Do not substitute generated mesh variations.
- Require owner selection before resolving the design across views and explicit concept approval before Blender production. Author the large forms deliberately. Use automation for repeatable work and checks. Compare the neutral study to the approved art in the player view and in profile under more than one light direction. Defer surface production until form approval. Require separate in-game review and owner approval before rollout.
- Reject generic assembled shapes, cosmetic variants of a rejected design, forms that need decoration to disguise weak volumes, and improvements apparent only in flattering light, enlarged views or side profiles. Assess against the independent visual target every time. A cleaner mesh or an improvement over the last attempt cannot override a failed artistic gate.
- After two failed attempts with the same method, retire that approach, document why and return to concept review. If blocked, preserve the best study and report the limitation. Do not solicit external artists or reopen concept selection without new direction. Preserve the original zero-cost strategy and all working systems.

## Environmental art direction

- Start an environmental art milestone by defining the whole playable area's purpose, dominant building masses, human scale and route hierarchy. Use a lightweight player-camera massing preview for direction approval before selecting individual props or commissioning detailed assets.
- Develop large volumes first, then modular structural bays and openings, then materials and small details. Use the accepted player view to judge the whole scene and check silhouettes against gameplay-critical corners, cover heights and sightlines from the affected approaches.
- Before environmental integration approval, inventory every player-visible perimeter side, corner, interior wall face and transition against the playable layout. Record completed runs, intentionally retained surfaces and unfinished work. Review representative player-eye views in both travel directions, including returns beyond the original pilot camera. An unresolved greybox run blocks integration approval. Keep Blender coverage evidence distinct from runtime acceptance.
