'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function makeScenario(target, adventure) {
  const html = fs.readFileSync(path.resolve(__dirname,
    '../AndroidProject/app/src/main/assets', target, 'index.html'), 'utf8');
  const blocked = { x: 3, y: 0, z: 0, alive: true };
  const exposed = { x: 7, y: 0, z: 0, alive: true };
  const posts = { x: 0, z: 0, r: 20, gate: { x: 0, z: 0 } };
  const unit = {
    alive: true, side: 'ally', op: { paceMul: 1, react: 1 },
    hp: 100, maxhp: 100, x: 0, y: 5, z: 0, yaw: 0, phase: 0,
    shT: 10, strafeT: 10, cool: 1, losT: 0, alert: 0, seenT: 0, slot: 0,
    post: { x: 5, y: 5, z: 0 }, garrison: true, garrisonRole: 'tower', garrisonRef: posts,
    squadGoal: { x: -8, y: 0, z: 0 }, last: { set() {} },
    legs: { rotation: { x: 0 } }, legR: { rotation: { x: 0 } }, g: { position: {}, rotation: {} }
  };
  const steering = [], sightChecks = [], calls = [];
  const c = {
    P: { alive: true, x: -6, y: 0, z: -6, vx: 2 }, T: 10, state: 'live', MP: { on: false },
    OB: { on: adventure }, R: { mode: adventure ? 'outbreak' : 'tactical' }, ADVPLAYERORDER: {},
    outbreakEnabled: () => adventure, units: [unit], npScratch: {},
    advTacticalRefresh() {}, advTacticalNearby: () => [blocked, exposed],
    losClear(x, y, z, tx) { sightChecks.push(tx); return tx === exposed.x; },
    scanTarget() { calls.push('standard scan'); return null; },
    advPersonalSurvivalTick() { calls.push('survival tick'); },
    advBackupTarget() { calls.push('backup scan'); return null; },
    localSquadRescue: () => null, turnTo: (_yaw, targetYaw) => targetYaw,
    steerTo(u, x, z, dt, y) { steering.push([x, y, z]); return [x,z]; },
    unitSees: () => false, resolve() {}, settleUnitHeight() {}, poseWorldArms() {}
  };
  const names = ['stepUnit', 'advMovementOrder', 'adventureGarrisonTarget'];
  if (target === 'www') names.push('soloBombBotMovement');
  const source = names.map(name => {
    const first = html.indexOf('function ' + name + '(');
    assert.notEqual(first, -1, name);
    const end = html.indexOf('\n}', first);
    return html.slice(first, end + 2);
  });
  vm.runInNewContext(source.join('\n'), c);
  return { c, unit, exposed, blocked, steering, sightChecks, calls };
}

for (const target of ['phone-host','www']) {
  test(target + ' tower defender rejects the occluded hostile and stays on the elevated post route', () => {
    const { c, unit, exposed, blocked, steering, sightChecks } = makeScenario(target,true);
    c.stepUnit(unit,.02);
    assert.deepEqual(sightChecks, [blocked.x,exposed.x]);
    assert.equal(unit.tgt, exposed);
    assert.equal(exposed._advClaims,1);
    assert.equal(blocked._advClaims || 0,0);
    assert.deepEqual(steering, [[5,5,0]]);
    assert.ok(unit.x > 0);
  });

  test(target + ' backup and survival movement take priority over a conflicting player order', () => {
    const { c, unit, steering, calls } = makeScenario(target,true);
    const goal = (x,z) => ({x,y:5,z});
    unit._backupOrder = { state: 'responding', goal: goal(0,8) };
    unit._survivalOrder = { state: 'fallback', goal: goal(-5,0) };
    unit._playerTacticalOrder = { id: 3, kind: 'defend', goal: goal(8,0) };
    c.ADVPLAYERORDER.active = { id: 3 };
    c.stepUnit(unit,.02);
    assert.deepEqual(calls,['survival tick','backup scan']);
    assert.deepEqual(steering.pop(),[0,5,8]);
    unit._backupOrder.state = 'resolved';
    c.stepUnit(unit,.02);
    assert.deepEqual(steering.pop(),[-5,5,0]);
    unit._survivalOrder.state = 'finished';
    c.stepUnit(unit,.02);
    assert.deepEqual(steering.pop(),[8,5,0]);
  });

  test(target + ' ordinary companion follows the squad without consuming Adventure orders', () => {
    const { c, unit, steering, calls, sightChecks } = makeScenario(target,false);
    unit._backupOrder = { state:'responding',goal:{x:15,y:5,z:0} };
    c.stepUnit(unit,.02);
    assert.deepEqual(calls,['standard scan']);
    assert.deepEqual(sightChecks,[]);
    assert.deepEqual(steering,[[-8,0,0]]);
    assert.ok(unit.x < 0);
  });
}
