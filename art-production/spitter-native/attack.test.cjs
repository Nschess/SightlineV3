'use strict';

const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const test = require('node:test');
const { slice } = require('../../tests/riptide-integration-harness.cjs');

for (const host of ['www', 'phone-host']) {
  for (const startAttack of ['spit', 'adventureSpit']) {
    test(host + ' ' + startAttack + ' keeps warning, aim and tracer origin', () => {
      const folder = path.resolve(__dirname, '../../AndroidProject/app/src/main/assets', host);
      const page = fs.readFileSync(path.join(folder, 'index.html'), 'utf8');
      const counterplay = require(path.join(folder, 'zombie-counterplay.js'));
      const player = { x: 8, y: 3, z: 11, alive: true };
      const actor = { x: 2, y: 3, z: -1, dP: 20 };
      const warnings = [], tracers = [], hits = [];
      const vector = { set: (...coords) => coords };
      const noop = () => {};
      const context = vm.createContext({
        SightlineCounterplay: counterplay, tvA: vector, tvB: vector, effects: [],
        P: player, DIFF: [{ dmg: 1 }], R: { diff: 0 }, mates: [],
        addPuff: point => warnings.push(point),
        addTracer: (from, to) => tracers.push({ from, to }),
        hurtPlayer: (damage, attacker) => hits.push({ damage, attacker }),
        sfxTone: noop, sfxNoise: noop, zombieSound: noop
      });
      vm.runInContext(slice(page, 'function spit(u, t, dist)', 'var outbreakHuntStats'), context);
      vm.runInContext(slice(page, 'function adventureSpit', 'function zombieTargetMotion'), context);

      context[startAttack](actor, player, 12);
      assert.equal(actor.spitAim.wait, .7);
      assert.deepEqual(warnings, [[8, 3.12, 11]]);
      player.x = 13;
      context[startAttack](actor, player, 12);
      context.finishSpit(actor, .69);
      assert.deepEqual(tracers, []);
      assert.deepEqual(hits, []);
      actor.z = -2;
      context.finishSpit(actor, .02);
      assert.equal(actor.spitAim, null);
      assert.deepEqual(tracers, [{ from: [2, 4.4, -2], to: [8, 4.3, 11] }]);
      assert.deepEqual(hits, [], 'a sidestep clears the warned point');

      context[startAttack](actor, player, 12);
      context.finishSpit(actor, .71);
      assert.equal(hits.length, 1);
      assert.equal(hits[0].attacker, actor);
      assert.ok(hits[0].damage >= 9 && hits[0].damage <= 12);
    });
  }
}
