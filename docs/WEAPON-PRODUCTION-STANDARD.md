# Sightline V3 weapon production standard

**Owner decision · 15 December 2026.** Grounded Kestrel MP at `e976ac19f1814428275f49067f2bf4bddc91c005` defines the minimum artistic quality for the arsenal. The owner approved the direction. Production acceptance requires separate evidence. Follow [AGENTS.md](../AGENTS.md), the [roadmap](PRODUCTION-ROADMAP.md) and the [arsenal tracker](WEAPON-ARSENAL-TRACKER.md) in that order. This standard supersedes the Rift briefs and the general illustrated concept cycle for firearms.

**Art direction.** Aim for the visual credibility of CS:GO and the material separation of Counter-Strike 2 where the existing renderer allows. Preserve an original AFPH-inspired military character through plausible scale, functional-looking external surfaces, controlled wear and a clear silhouette. Use [Valve’s in-hand artwork guide](https://www.counter-strike.net/workshop/workshopstyleguide) for quality comparison only. No copied models, finishes, branding or real mechanisms. Judge the original nonfunctional game exterior at normal play size. Kestrel sets a quality floor. Its colors, markings, contours and graphic rhythm belong to Kestrel.

## Independent art direction

**Kestrel sets the quality bar.** Its visual design is specific to that entry. Each nonfunctional game model needs an independent artistic brief grounded in its gameplay role. Apply the same judgment to every approved reference, including Mako. A new camera angle, finish, stamp or accent cannot establish a new identity.

| Carry forward across the game | Decide independently for each entry |
| --- | --- |
| Believable scale, clear center, readable depth, grounded Counter-Strike-inspired credibility and original AFPH character | The silhouette, distribution of volume, negative space, change of depth and shape closest to the camera |
| Blender tooling, normal transfer, export validation, baked contact, shader support and texture budgets | Modeling technique, topology, surface transitions, spacing of details, unwrap and allocation of material contrast |
| Shader and rig interfaces, fitted sleeve, camera, animation, existing cosmetic behavior, shared buffers and verification | Material combinations, value hierarchy, finish, wear and any markings warranted by the specific design |

1. **Study the role before drawing or modeling.** For every entry, compare role-specific Counter-Strike and Assault Fire PH artwork. Identify how different bodies distribute visual weight, separate materials and keep the target readable. Distinguish player views from external views. Then inspect the full approved roster across classes at comparable gameplay scale. In the existing brief, cite the views and any gaps, name the two closest neighbors and flag the specific shapes, seams or material layouts most at risk of repetition.
2. **Choose the method from the design.** Start with the role, hand scale and fixed rig. Author the proportions, silhouette, near-camera mass, transitions, negative space and material hierarchy independently. Explain which visible forms drive the modeling choice. Use connected sections for an evolving contour, drawn masks for a fitted recess or direct mesh editing for a local transition when appropriate. A technique may recur on its merits. Neither the latest success nor an available script dictates the body or construction sequence.
3. **Check recognition in play.** Compare at phone size in grayscale with names obscured. Look at the outer shape, the large light and dark masses and the near third in ready, centered and exposed motion views. Restore color, lighting and the real HUD for acceptance. Record the strongest resemblance, the independent cues and the evidence. This is an artistic review, never a numerical similarity quota.
4. **Reject derivatives early.** At the first readable form and again before owner review, stop if the candidate looks like a modified approved weapon after hiding the optic, labels, color and detail. A successful export, strong finish or low cost cannot override this decision. Identify the shared design choice, correct the affected forms and recheck in play. Preserve believable shared conventions. Never exaggerate proportions or add decoration to manufacture a distinction.

## Credibility before distinction

**The first veto is visual credibility.** A highly distinctive, implausible body fails immediately. Use the following review order for every nonfunctional player model. Keep the technical pipeline and the individual artistic brief separate.

1. **Look at gameplay first.** Compare the ready, centered and exposed motion views with the approved quality floor and grounded professional game art at similar screen sizes. Use [Valve’s in-hand examples](https://www.counter-strike.net/workshop/workshopstyleguide) for hierarchy and tonal range. Record whether each reference shows the player camera or an external view. Keep references external and never copy artwork.
2. **Test proportion before novelty.** Use the existing glove and sleeve for scale. Judge near-to-far taper, the share of the screen taken by the nearest mass, the center opening and the size of transitions. A broad padded end, a waist pinched for drama, inflated curves, oversized gaps or an isolated badge can make a plausible profile read as a toy. Inspect the same geometry at rest and moving. Preserve the camera and hand pose when judging a change.
3. **Read the surfaces.** Require coherent changes of plane, a clear dominant mass and quieter supporting details. Highlights should explain an edge or material boundary. Verify that dark surfaces remain separate in shade and bright edges stay restrained in sun. Resolve silhouette or join failures in the mesh before adding finish, grain or wear.
4. **Then check individuality.** Shared conventions and quiet straight runs are welcome. An independently composed model can belong to the same visual family. Reject copied layouts and superficial recoloring. Never enlarge, inflate, curve or decorate a credible body just to win a comparison. If the two goals conflict, return to proportion and hierarchy first.

Record a failure with the raw frame, the decision that caused it and the smallest correction. Preserve working technical systems. Verify the same views after correction and retain the earlier evidence. Technical budgets, a dramatic silhouette or a favorable side view cannot override a failed player view.

## Body recognition before finishing

Apply this secondary check after the credibility review. Seek recognition from the body alone, including within a class. Return to the first gate after any shape change.

1. **Inventory the full approved roster.** Review the actual first-person frames at a common phone-scale viewport. Use comparable framing and poses. Include the current approved version of each entry. Record the references used and any gaps.
2. **Compose from the role.** Start independent body profiles in the existing rig space. Decide how the large volumes distribute their weight, where the silhouette widens or recedes, how surfaces meet and how the near shape changes on centering. An inherited blank rig, technical mesh helpers, export code and shader interfaces are reusable. Another entry's body geometry and layout stay with that entry.
3. **Suppress shortcuts.** Inspect the new body against the roster in grayscale without names, accent colors, markings or fine decorative detail. Compare the nearest neighbors again with the upper accessories out of view. Check the large contour and value groups in ready, centered and exposed movement frames. The shape must remain immediately identifiable from ordinary gameplay distance. A unique attachment, stamp, recolor, small cutout or rearranged surface fittings cannot rescue a derivative body.
4. **Record the judgment.** Name the dominant body cue and strongest resemblance, then explain why the entry passes or where it fails. Keep the comparison as evidence. A reviewer judgment is not a blind player study. If the body reads as a variation of an approved entry, reject the affected shape and correct its proportions or composition before adding surface detail. Keep successful work and recheck in the original camera. Restore full materials and the real HUD for final game review.

Preserve grounded military proportions, plausible boundaries and a calm center. A memorable shape can be simple. Do not force a new motif, unusual projection, extra geometry or decorative cost to satisfy this gate.

## Why this rebuild succeeded

| Evidence from the player view | Diagnosis | Decision to carry forward |
| --- | --- | --- |
| The original amber model used 31 desktop and 32 touch draws. The visible faceted blue arm competed with the model. | A high part count obscured weak scale relationships. A later ten-draw version still looked like soft plastic. | Preserve the fitted cuff. Group by shared motion and finish. Spend vertices on changes of profile that survive projection. Keep a separate art gate. |
| Rift’s dark triangle sat over more of the same body. Its bright border read as a graphic. One nearly straight upper edge occupied 119 of 262 visible pixels at 960 × 540. | The form review mistook an interior value change for negative space. The close-up and color contrast concealed a weak outer contour. | Check the continuous outside edge and the nearest third of the frame with detail and color suppressed. Compare the actual player view with adjacent entries. |
| The three rejected drawings shortened the longest straight run to 54, 49 and 29 pixels. All still looked exaggerated. | Optimizing an outline metric produced sculptural shapes with no convincing surface transitions. | Stop abstract alternatives. Build the complete original exterior in Blender, with deliberate changes in depth, overlapping edges and enough thickness to read through motion. |
| The first grounded export showed broad streaks, a hot white band and old art exposed during movement. | The grain projection was too coarse, highlights were too broad, a steep transition caught the light and a separate animated object had been missed. | Reduce low-frequency grain, control the roughness range, correct the actual junction and replace the exposed visual at its existing pivot. Inspect all moving copies. |
| The next ready view worked. Centering exposed a flat dark plane filling the foreground. | The ready camera hid a large face with no directional change. | Kestrel used a rolled profile and stepped seam. Resolve each entry’s foreground in its own visual language. Preserve the low center and the fixed camera. |
| The approved result separates faded olive, dark satin metal, matte rubber and fabric in daylight and cover. The small worn lot mark is optional to recognition. | Form, finish and scale agree in the frame. Wear follows exposed edges and overlaps carry contact shading. | Keep conspicuous detail scarce. Minor detail may soften in shade. The main silhouette and value groups must survive. |

The relevant failure was accepting the underlying shape too early. A better material pass could not rescue Rift. A diagnostic mask can expose a problem. Only the assembled, lit game view establishes the result.

## Artist-directed Blender surfaces

Prefer the artist-directed workflow for the remaining arsenal. Keep convincing earlier work. Kestrel sets the quality floor. Osprey establishes a recovery method for weak forms. Each new entry still needs a fresh body, surface layout, material hierarchy and player silhouette grounded in its role. Use Counter-Strike player views for credibility and AFPH for military character. Never transplant a reference mesh or force a difference with an oversized shape.

When the design benefits from intersecting profiles, use Ridgeway's drawing path. In Blender, call [author](../tools/weapon_atelier.py) with the entry's own registered Bézier drawing, batch order and a fresh folder. Draw the elevation, transverse returns and plan together. For other forms, use the [shared Blender exporter](../tools/weapon_blender.py) with independently sculpted or directly edited surfaces. Keep editable masters separate from the weighted game mesh. Compare the exact export with preliminary materials in both player layouts. Record the owner's decision before finishing.

After approval, open the unchanged scene and call [finish](../tools/weapon_finish.py) with the ID, fresh folder, selected batches and an entry-specific projection function. Preserve the optical island. Check the two-byte UV slots and guarded bake with [packSelective](../tools/pack-reviewed-weapon.cjs). Share the normal transfer, validation and packing. Choose the unwrap, surface response and texture allocation for the visible materials of each entry. Use one background Blender, at most two threads, sequential heavy jobs and prompt cleanup.

**What changed.** Rejected Sentry V6 relied on stacked strips over broad planes and an abrupt tube-to-stock junction. Changing bevels left those planes intact. The approved VR-18 Osprey used connected faces with explicitly drawn cross-sections. Its openings have inner returns and its shoulder narrows through fitted changes of plane. The first connected version still looked padded in play. The artist revised the aperture, contact surfaces and near silhouette before baking. This is an artistic decision, independent of timings or mesh counts.

**Preserved sources.** The private tags `sightline/vr18-osprey-{form,art,review}-v1` resolve to `a383db4`, `6b722ba` and `99a667e`. Recover the editable `art-production/carbine/Carbine.blend`, its original `cage.py`, `author.py`, `review/`, `response.json`, `tools/pack-carbine.cjs` and `docs/carbine-player/compare.html` from the appropriate checkpoint. Keep them immutable. Never publish private artwork with a workflow update. The saved scene, player renderer and its packer remain the authority for this reference.

1. **Lay out the player-facing surfaces.** Work in the existing rig and camera. Directly edit the mesh in Blender or supply explicitly placed vertices to [the shared Blender module](../tools/weapon_blender.py). The artist owns each silhouette, junction, visual weight and negative space. Use the module to weld a half surface, form returns around openings, carry face tones, preserve creases and group shared motion. Keep per-weapon topology edits in the individual asset source. Never use the previous weapon's coordinate arrays as a starting body.
2. **Check the first export immediately.** Use a restrained preliminary separation of metal, polymer and cloth in the actual player renderer. Inspect both real layouts in sun and shade, ready, centered and through the most exposed motion. Hold camera, hand and light constant for comparisons. Reject padded forms, detached pieces, repeated body styling and bad contact here. Trace the failed plane, transition or presentation before changing it. If the method itself fails, stop using it. No grain, cosmetic detail or draw reduction can override that judgment.
3. **Bind the decision to evidence.** Check the unlabeled roster with color, decoration and accessories suppressed. Then restore the lit HUD views. Preserve the evaluated form hash, preliminary renderer identity, two neighbors, rationale, eight lit frames and three comparison images under `art-production/<id>/review`. Run [the form gate](../tools/weapon-form-gate.cjs) with the ID and exported `form.json` before baking. In new packers use [`packReviewed(id, rawForm, rawResponse)`](../tools/pack-reviewed-weapon.cjs) to repeat the gate, check the bake against the same mesh and validate all batches before inserting the result in either game path. Mesh or evidence changes reopen form review. This authorizes finishing only.
4. **Finish and verify.** Transfer normals locally from a higher subdivision level, retaining hard corners. Bake contact and edge response offline. Use local maps and immutable shared buffers. Compare the exact packed model, its motion and finish switches in both game paths before requesting the owner's decision. Qualify performance separately.

The Blender API exposes `surface(..., material=..., collection=...)`, `export_form(scene, ordered_batches, fresh_folder)` and `bake_response(id, folder)`. The reference starts with subdivision 0 or 1 for play and 2 for transfer. It preserves sharp boundaries, blends only nearby compatible normals and uses 32 offline contact samples. These are starting settings. Validate the importer, protected output and bake rejection with `blender -b -t 1 --factory-startup --python-exit-code 1 --python tests/weapon-blender-check.py`. On the private lineage also load the preserved scene before `--python` and append `-- --reference carbine` to compare the exact form and response bytes.

## Production sequence

1. **Lock one brief.** Confirm owner selection of one runtime ID in the tracker. Apply the [independent art direction review](#independent-art-direction) and record the visual problem to solve. Identify the accepted main comparison, the feature branch, exact rollback SHA and original source. Preserve approved assets. If private reference files are missing, recover the verified reference before judging art. Do not substitute a similarly named asset or restart a design contest.
2. **Capture the control.** In the game, save full-resolution ready, centered, turned, covered and most exposed transition views. Include both layouts with the real HUD. Record map, light, field of view, pose/time, render scale, input mode and software versions. Inspect actual submitted meshes, visibility, material variants, pivot ownership and hand binding. Distinguish the first-person asset from the world model and cosmetic overrides.
3. **Author the form.** Start a clean editable Blender scene for a weak exterior. Retain the agreed character interface, player transform, pivots and composition camera. Use closed profiled meshes, deliberate changes of cross-section, fitted overlaps and broad calm faces. Resolve visible junctions and the near-camera surface first. Refine curvature at silhouette scale. Avoid stacked primitives, giant cutouts, soft continuous skins, uniform bevels, toy colors, arbitrary grooves and exaggerated futuristic shapes.
4. **Check the exported form in play.** Compare matched lit views before spending on final finish. Check both light directions and the profile in Blender for diagnosis. Remove color or suppress detail briefly as a test. Require a convincing outer contour, readable foreground, hand contact and clear center through motion. Preserve any requested owner form gate. A studio, clay, concept or debug view cannot qualify artwork.
5. **Finish selectively.** Use material response and modest value changes to distinguish broad surfaces. Bake contact and edge data offline. Keep grain in local space, at a scale that survives mip filtering without streaks. Use marks only where they reinforce scale or identity. Check on the cheaper path first. Remove a feature if its only visible effect is glare, noise or clutter.
6. **Integrate reversibly.** Stage a new ID-specific export in isolation. Retain the player mount, sleeve, motion groups, attachment transforms, existing animation timing, appearance switches, world model, HUD51, camera, controls and network behavior. Verify both Android asset trees. Test the original finish, an alternate and restoration. Check actual model resolution and absence of emergency substitutions. Keep all maps offline.
7. **Qualify and decide.** Run the checklist and budget below. Save matched raw gameplay frames, measurements, defects and source hashes. Recommend accept, targeted correction or hold with one reason. Record owner approval for this exact artwork separately from runtime, device and integration decisions. Finish one entry before opening another. Never silently regrade earlier approved entries or promote a private branch wholesale.

## Recoverable Kestrel recipe

The private reference is also tagged `sightline/kestrel-art-baseline-v1`. Its playable source is `1d858535a6c6fd41211909f0ddf249679002e2c6`. The subsequent reference commit added review documentation and an inventory. Verify each with Git. A clean public checkout can lack this private history. Preserve the feature lineage and the separate production lineage.

| Reference at the private checkpoint | What to retain |
| --- | --- |
| `art-production/kestrel/Kestrel.blend` and `author.py` | Blender 5.2 editable scene, first-person composition camera, named material groups, closed sections and local coordinates. Small accents use their drawn chamfer when available. Only seven designated pieces use additional bevels. The reference uses a 34° angle threshold, overlap clamp, hardened normals and sharp-preserving weighted normals at weight 63. These settings are a starting point for evaluation. |
| Evaluated geometry | Removing duplicate edge treatment reduced the initial 5,696-triangle evaluation to 3,324. The final art spends 3,592 including movement. Preserve split normals, winding and material codes. Pack 20 bytes per vertex plus two normalized response bytes and 16-bit triangle indices. Bake 32 hemisphere samples per vertex offline. Split normals share curvature at coincident sites while retaining individual contact values. |
| `art-production/kestrel/response.json` and `tools/pack-rift-form.cjs` | The legacy name identifies the compatible storage format. Preserve four static layers and one moving layer in this reference. Validate every index, response length, closed face, numeric transform, layer ID and geometry SHA. |
| `tools/bake-kestrel-finish.cjs` | Refuse stale contact fields and mismatched geometry. Use the Kestrel baker for this asset. The retired Rift baker is intentionally blocked. The packer and baker write **both** asset trees when invoked as programs. Use their read-only exports for tests. Never run these writers against Kestrel for a different entry. |
| `AndroidProject/app/src/main/assets/{www,phone-host}/weapon-realism.js` and `index.html` | Three.js r128. Keep `riftBlenderForm`, `riftSurface`, `riftCloth`, `Rift-*` and `Kestrel-motion` as compatibility names. Share immutable geometry, materials and textures across motion copies. Preserve the cloth hook on clones and reset it for the alternate character path. Keep cosmetic and world paths independent. |
| `tests/kestrel-mp-field-view.test.cjs` and `docs/kestrel-grounded-player.md` | Reference source checks, prior matched player review and cost history. Reuse the assertions with each new entry’s own names. Source checks cannot approve appearance. The original review predates the owner decision above. |

Use a new temporary directory for every round trip. Example in PowerShell with the approved Blender build on PATH, from the feature checkout.

```powershell
$out = Join-Path '.tmp' ('kestrel-' + [guid]::NewGuid().ToString('N'))
blender -b --factory-startup -t 1 --disable-autoexec art-production/kestrel/Kestrel.blend --python-exit-code 1 --python art-production/kestrel/author.py -- --from-scene --output $out
if ($LASTEXITCODE) { throw 'Blender export failed' }
Get-FileHash "$out/form.json","$out/response.json"
node --test --test-concurrency=1 tests/kestrel-mp-field-view.test.cjs
```

| SHA-256 | Reference bytes |
| --- | --- |
| `afaf1fbb8edf39d7adbffc7dcab52e8941ec0302c69963879554374fd8e3f380` | Saved Blender scene |
| `73c077c8a68054429dc47779a86f0abe195b7fac0d4c9b2b9ed5a80499555535` | Packed form JSON with trailing newline |
| `6790792bf0895d2d81724676d653e62bfd95ff965bf2b08cb9be7c83a115396c` | Response JSON |
| `e3714a080d8dfabc87901c9750da452adc03dec53d9b5850ad5dbc7e26476809` | Reference package inventory at e976ac1 |

### Reference game materials

| Layer | Base color | Roughness | Metalness | Visual job |
| --- | --- | ---: | ---: | --- |
| `storm` | `#5c5d49` | 0.65 | 0.07 | Muted olive main shape and a subdued worn mark |
| `titanium` | `#5c6164` | 0.51 | 0.59 | Dark satin metal with a controlled grazing highlight |
| `coal`, `trim`, `moving` | `#383b3c` | 0.69 | 0.13 | Quiet recesses and matte foreground with shared response |

Use these as reference settings for the approved game lighting. The Blender viewport palette differs. Vertex tone and mask IDs control local relief, contact and wear. Kestrel uses a shared 128 × 128 grain map and 256 × 128 relief map. Sample in immutable local space. The existing fill drives shelter response. Limit varied roughness to 0.30–0.87 and direct specular to 0.16 in this shader. Preserve the conditional sRGB output for the r128 linear backbuffer only. Avoid a second conversion on render targets. Keep the fitted sleeve’s inherited geometry and subtle twill. No global lighting, tone, UI or camera workaround.

## Review checklist

A reviewer must be able to point to evidence for every applicable item. Mark unsupported states **UNVERIFIED**. Use **FAIL** for a visible defect and **BLOCKED** for a required dependency. Record a **PASS** only with the candidate hash and evidence that exercised the stated gate.

- [ ] Inspect the raw 1600 × 900 and 960 × 540 game frames at 1× with normal HUD, desktop and phone-host touch preview, daylight and shelter, full and reduced render scale. Match camera, framing, pose and light to the control.
- [ ] Identify this entry at phone size without text, accent color or a close-up. Compare the two closest approved neighbors in grayscale and retain a short judgment on individuality. It must have its own readable shape, believable scale, resolved near surfaces and intentional depth. Reject floating forms, toy-like massing, glaring bevels and flat slabs.
- [ ] Verify unobstructed center, original framing, real touch controls and critical accents clear of buttons by at least 4 CSS px at 960 × 540. Document nonessential overlap. Never hide HUD elements to pass.
- [ ] Inspect ready, centered, turn, movement, transition onset, most exposed mid-pose, return, swap and alternate finish restoration. Check full playback at 1×, then slow down to diagnose. Check hands, cuff, visible moving copies and shading. No detachment, duplicate hands, broken anatomy, clipping, jumps, swimming textures or bright streaks.
- [ ] Trace actual draws for the intended asset. Check shared resources and disposal after repeated switches. Validate finite poses at simulated 15, 20, 30, 60 FPS and irregular intervals. Keep offline and phone-host shared sources identical, validate their inventories, and check unchanged world and gameplay behavior.
- [ ] Compare performance under live human-operator and Hollowed workloads. Keep browser touch emulation, physical Android, manual controls, multiplayer and release evidence distinct. Verify the Galaxy A17 manually before main promotion of game assets.

## Performance budget

| Scope | Kestrel observation | Gate for the next candidate |
| --- | --- | --- |
| Authored exterior | 3,440 static + 152 moving triangles | Start within 3,674 total for a comparable compact asset. Avoid double bevels and hidden duplicate art. |
| Ready player, including arms | 10 draws / 7,390 triangles | At most 10 / 7,500 |
| Most expensive observed player states | 11 draws / 8,346 triangles | At most 12 / 8,500. Check peaks independently. |
| Unique player buffers | 281,412 bytes, previously 303,244 | At most 320 KiB. Count each shared allocation once. |
| Added local maps | Roughly 256 KiB RGBA8 including mips | Target the same footprint. Investigate any increase. The previous absolute ceiling was two 512² equivalents with mips, about 2.67 MiB. Require measured justification for exceeding the target. |
| Frame work | Existing light and animation loop | No new per-frame mesh generation, texture upload, dynamic light, shadow pass or extra render pass. Preserve adaptive quality, animation LOD and the single body submission per human. |

Use the last accepted build with the same settings, workload and input sequence. Also compare the immediate parent when it isolates a change. Alternate order for at least three warmed pairs per workload. Report frame interval, player update, animation and scene CPU p50/p95 separately. Record draws, triangles, unique geometry bytes, texture bytes and live population. A zero at timer resolution sets an upper bound on measurable precision. CPU submission time cannot establish GPU time, thermal stability or input latency. Include an uncapped game run when practical, paired with the identical control. Record the effective limit, browser refresh constraints and discarded or incomplete windows. Keep capped and uncapped results separate.

**Hold** if median paired frame p95 worsens by more than 5%, animation p95 rises by more than 0.1 ms beyond noise, a stable 60 or 30 FPS tier is lost, or a repeatable regression lacks an explanation. Target 60 FPS where achievable with a stable 30 fallback. Investigate outliers even when the median passes. Incomplete rounds, short capped previews and incomparable populations cannot establish sustained device performance.

## Stop and hand off

- Stop immediately on a weak foundation. Name the defect in a matched frame. Trace the outer contour and foreground to geometry, cuff separation to bind and animation, moving seams to pivots and cloned materials, glare to normals and shader response, missing pieces to export, visibility and submission. Reproduce in a second pose or light before changing a shared system.
- Correct one supported cause and repeat the same comparison. After two failed targeted corrections, retire the method, preserve the best evidence and reassess the foundation. Never cycle cosmetic variants or restart the rejected abstract studies.
- Stop polishing when the main shapes, contact and material hierarchy read at play size and additional work would be visible only enlarged. Keep outstanding device or technical questions open without changing approved artwork.
- Refresh the package inventory before new evidence. Keep exact source and control SHAs, tool versions, hashes of raw files, elapsed workload, cost results, unresolved defects, rollback and the owner’s decision in the roadmap and tracker. Record actual owner decisions with `tools/record-engineering-outcome.ps1`. Keep release gates intact.
