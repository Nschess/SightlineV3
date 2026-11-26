'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const assets = path.resolve(__dirname, '../AndroidProject/app/src/main/assets');

function createHarness(target, count, stepCost) {
  const source = fs.readFileSync(path.join(assets, target, 'index.html'), 'utf8');
  const THREE = require(path.join(assets, target, 'three.min.js'));
  const actors = Array.from({ length: count }, (_, id) => ({
    id, _invasionIndex: id, alive: true, zombie: true, ztype: 'walker',
    x: 6 + id / 10, y: 0, z: 0, yaw: 0, phase: 0, tr: { r: .35 },
    _hordeAiAt: 0, _hordeHuman: 12, _hordeDraw: { x: 6 + id / 10, y: 0, z: 0, yaw: 0 },
    g: new THREE.Group()
  }));
  const records = actors.map(a => [a.x, a.z, a.y, 100, 0, 0, 1]);
  const grid = {}, steps = [], planned = [];
  let clock = 0;
  const c = {
    HORDEVIEW: { list: actors, aiCursor: 0, records },
    ADVOUT: { ready: true }, ADVINF: { records, elapsed: 12, targets: [] },
    ZT: { walker: { spd: 2, r: .35 } }, BOXES: [], window: {}, P: { x: 0, z: 0 },
    state: 'live', T: 1, performance: { now: () => clock }, outbreakEnabled: () => true,
    invasionBuildObstacleGrid: () => grid, deepRiverBlocked: () => false, invasionBlockedAt: () => false,
    stepZombie(a) { steps.push(a.id); a.x += .1; clock += stepCost; },
    zombiePoseTick() {}, zombieVocalTick() {}, invasionGridMove() {},
    invasionHuntGoal: () => ({ x: 100, z: 0 }),
    invasionSafeStep(id, record) { planned.push(id); clock += stepCost; return { x: record[0] + 2, y: 0, z: 0 }; }
  };
  const functions = ['outbreakArmyRun', 'outbreakArmyMoveLogical', 'outbreakArmyClearSegment',
    'dev1752Resting', 'actorLocomotion'].map(name => {
    const definition = source.match(new RegExp('^function ' + name + '\\([^\\n]*\\) *\\{[\\s\\S]*?^\\}', 'm'));
    assert.ok(definition, name);
    return definition[0];
  });
  vm.runInNewContext(functions.join('\n'), c);
  return { c, actors, records, steps, planned };
}

for (const target of ['www', 'phone-host']) {
  test(target + ' limits physical horde steps by work and count without starving later actors', () => {
    for (const [cost, perTick] of [[.75, 4], [.05, 24]]) {
      const { c, actors, steps } = createHarness(target, 51, cost);
      actors[1]._hordeLogical = true;
      actors[24].alive = false;
      actors[42]._hordeDue = 100;
      const eligible = actors.filter(a => !a._hordeLogical && a.alive && !a._hordeDue);
      for (let i = 0; i < eligible.length / perTick; i++) {
        c.T += .1;
        c.outbreakArmyRun();
        assert.equal(c.HORDEVIEW.scheduled, perTick);
        assert.ok(Math.abs(c.HORDEVIEW.aiCpuMs - perTick * cost) < 1e-8);
      }
      assert.deepEqual(steps, eligible.map(a => a.id));
    }
  });

  test(target + ' bounds logical navigation jobs, reuses clear edges and leaves physical owners alone', () => {
    for (const [cost, perTick] of [[.55, 3], [.05, 8]]) {
      const { c, actors, records, planned } = createHarness(target, 27, cost);
      actors.forEach(a => { a._hordeLogical = true; });
      actors[1]._hordeLogical = false;
      actors[4]._hordeCatchup = true;
      actors[9].alive = false;
      const eligible = actors.filter(a => a.alive && a._hordeLogical && !a._hordeCatchup);
      const initial = records.map(r => r[0]);
      for (let i = 0; i < eligible.length / perTick; i++) {
        const prior = planned.length;
        c.outbreakArmyMoveLogical(.02);
        assert.equal(planned.length - prior, perTick);
      }
      assert.deepEqual(planned, eligible.map(a => a.id));
      c.outbreakArmyMoveLogical(.02);
      assert.equal(planned.length, eligible.length, 'movement along a validated edge needs no new route');
      for (const actor of actors) {
        assert.equal(actor.x, records[actor.id][0]);
        assert.equal(actor.x > initial[actor.id], eligible.includes(actor));
      }
    }
  });
}
