# Sightline character development pipeline

The recovered Riptide and Ashfall GLB workflow is the official authoring path for Sightline character upgrades. The owner reported that both models passed manual visual review on candidate `888016bd371658f63c1fa3cf19abba9346735e71`. This records visual acceptance for that candidate. Release, device performance and commercial rights require their own evidence.

| Accepted model | Authoring checkpoint | SHA-256 |
| --- | --- | --- |
| Riptide | `556eb2dbc170a540bd78b0d3c834f3388cc4d10b` | `da546c34f4880b659e049f3afcbfce7c207dca8850535126d7667d55f4c8e0bf` |
| Ashfall | `64cbd51e0bbfc13456119d3a222b80498a55eb95` | `08a97a0296615cdbbe6693a56bc9ab53bc0f2a0965c63d58b295fcf7b975cba2` |

1. Start with a character's existing identity and gameplay rig. Author the face, cloth and equipment to fit the body's landmarks. Record source references, contributors and permissions. Keep each character's design distinct.
2. Use the [Riptide authoring sources](riptide-stylized/) and [Ashfall sculpt](ashfall-stylized/) as working examples of fitted geometry, controlled normals and material boundaries. Export to a fresh output directory with the existing builders. The five-part contract uses one opaque material and one embedded 256 × 128 color atlas. Keep the output deterministic and review geometry, texture and draw cost before integration.

   ```powershell
   node art-production/riptide-stylized/build.cjs outputs/riptide-review
   node art-production/riptide-stylized/verify.cjs outputs/riptide-review
   node art-production/ashfall-stylized/build.cjs outputs/ashfall-review
   ```

3. Match each operator's measured bind. Use the shared animation foundation and the asset profiles in `riptide-stylized-runtime.js`. Keep the legacy damage meshes as the authority and check weapon sockets, limb lengths, poses, cleanup and character eligibility. The existing first-person viewmodel uses its separate sleeve and glove path.
4. Stage matching GLBs in Offline and phone-host, update asset registration and refresh the source inventories. Run `node --test tests/dual-character-integration.test.cjs` and `node tests/phase2-android-asset-parity.mjs`. Exercise the standard development host and get manual in-game review before promotion.
5. Keep a rollback checkpoint and record the exact reviewed commit and asset hashes. Use the existing release acceptance gate and resolve reference adaptation, contributor and publisher rights before distribution.

The current operator examples establish the human rig contract. New enemy families need their own distinct anatomy and appropriate animation and compatibility evidence.
