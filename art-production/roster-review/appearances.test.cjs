'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const vm = require('node:vm');
const { armature, slice } = require('../../tests/riptide-integration-harness.cjs');

for (const origin of ['www', 'phone-host']) {
  test(origin + ' builds every operator and both appearances of all four Hollowed', t => {
    const { context: game, html } = armature(origin);
    vm.runInContext(slice(html, 'var ZT = {', 'var hordeWarmAppearances'), game);
    vm.runInContext(slice(html, 'function mpEnsureZombie(', 'function mpZombieDown('), game);
    const operators = [...game.ROSTER.red, ...game.ROSTER.blue];
    const hollowed = game.allZOps();
    assert.equal(new Set(operators.map(op => op.id)).size, operators.length);
    assert.equal(hollowed.length, 8);
    for (const op of [...operators, ...hollowed]) {
      const actor = game.makeUnit(0, 0, op);
      assert.equal(actor.op.id, op.id);
      assert.equal(actor.tpl, game.bakeOp(op));
      actor.g.updateMatrixWorld(true);
      for (const mesh of actor.meshes) {
        const points = mesh.geometry.attributes.position;
        assert.ok(points.count > 0 && points.array.every(Number.isFinite), op.id);
        assert.ok(mesh.matrixWorld.elements.every(Number.isFinite), op.id);
      }
      if (!op.zombie) continue;
      const kind = game.ZKINDS.indexOf(op.ztype);
      const peer = game.mpEnsureZombie(100 + 2 * kind + op.zvar, kind);
      assert.equal(peer.op.id, op.id);
      assert.equal(peer.tpl, actor.tpl);
      assert.equal(peer.meshes.length, 3);
      assert.ok(peer.meshes.every(mesh => mesh.userData.walkerDamageGeometry));
    }
    t.diagnostic(operators.length + ' human appearances and ' + hollowed.length + ' Hollowed appearances');
  });
}
