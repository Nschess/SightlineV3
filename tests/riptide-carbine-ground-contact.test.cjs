'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const {createCanvas, useActualCarbine, lowestWeaponVertex} = require('./riptide-carbine-fixture.cjs');
const { armature, assetParts, fromAsset, loadCandidate } = require('./riptide-integration-harness.cjs');

for (const tree of ['www', 'phone-host']) {
  test(`${tree} Riptide clears the floor and reaches both actual carbine sockets in prone reload`, async () => {
    const lab = armature(tree, { createCanvas });
    const reference = fromAsset(await loadCandidate(lab));
    useActualCarbine(lab);
    const { context, THREE } = lab;
    const actor = context.mpEnsurePuppet({ name: 'Riptide weapon QA', team: 1, op: 0, skin: 'default', id: 7 });
    const carbine = context.WORLD_WEAPON_META.carbine;
    assert.equal(carbine.source, 'first-person-builder');
    assert.equal(carbine.rightGripSource, 'named-weapon-socket');
    assert.equal(carbine.leftGripSource, 'named-weapon-socket');
    assert.equal(actor.worldGun.geometry, context.WORLD_GEO.carbine);

    // LAN sends crouch and prone together. A half-progress reload gives peak lift.
    const sample = { t: 0, x: 0, y: 0, z: 0, yaw: 0, pitch: 0, cr: 1, pr: 1, rl: .5, al: true };
    actor.buf = [sample, { ...sample, t: 50 }];
    context.mpPuppetStep(actor, 1 / 60, 0);
    lab.scene.updateMatrixWorld(true);

    const lowest = lowestWeaponVertex(actor.worldGun);
    assert.ok(lowest >= 0, `Lowest real carbine vertex is below the floor: ${lowest} m`);
    const parts = assetParts(actor, reference);
    const sides = [{ part: 'Right arm', grip: carbine.rightGrip }, { part: 'Left arm', grip: carbine.leftGrip }];
    for (const { part, grip } of sides) {
      const socket = actor.worldGun.localToWorld(new THREE.Vector3().fromArray(grip));
      const hand = parts.get(part).skeleton.bones[2].getWorldPosition(new THREE.Vector3());
      const error = hand.distanceTo(socket);
      assert.ok(error <= .001, `${part} hand center missed its named carbine socket by ${error} m`);
    }
  });
}
