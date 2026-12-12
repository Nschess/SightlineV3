'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const root = process.env.SIGHTLINE_TEST_ROOT || path.resolve(__dirname, '..');
const page = fs.readFileSync(path.join(root, 'AndroidProject/app/src/main/assets/phone-host/index.html'), 'utf8');
const start = page.indexOf('function mpQueueRemotePose(');
const source = page.slice(start, page.indexOf('function hollowedVisualCue(', start));
const displayDt = 1/60;

function fixture(unitOptions) {
  const u = {
    id: 2, buf: [], x: 0, y: 0, z: -5, yaw: 0, wasAlive: true, phase: 0, fall: 0, gone: 0,
    op: {w: 1, h: 1}, legs: {rotation: {x: 0}},
    g: {position: {set() {}}, scale: {set() {}}, rotation: {}, parent: {}},
    ...unitOptions
  };
  let now = 0;
  const c = vm.createContext({
    MP: {on: true, net: {ema: 40, jit: 0}, id: 1, mode: 'versus', weapons: ['carbine'], puppets: {2: u}},
    performance: {now: () => now}, SightlinePoses: {apply() {}}, hurtGlow() {},
    ensureWorldWeapon() {}, mpApplyWorldFinish() {}
  });
  vm.runInContext(source, c);
  // At 25 Hz, one omitted packet leaves an 80 ms host gap. The old
  // >=100 ms recovery never arms. The new sample contradicts the prediction.
  function snapshot(seq, time, x, alive = true) {
    now = time;
    c.mpSnapshot({n: seq, st: time, a: [[2,x,0,-5,0,0,0,0,0,Number(alive),0]]});
  }
  snapshot(0, 1000, -.18);
  snapshot(1, 1040, 0);
  c.mpPuppetStep(u, displayDt, 1096);
  assert.ok(Math.abs(u.x - .0045*(50+24*(1-Math.exp(-6/24)))) < 1e-9);
  assert.equal(u.poseState, 3);

  return {u, c, snapshot, step: (t, dt = displayDt) => c.mpPuppetStep(u, dt, t)};
}

test('a missed LAN snapshot cannot make a reversing operator jump a quarter metre in one displayed frame', () => {
  const {u, c, snapshot, step} = fixture();
  const before = u.x;
  snapshot(3, 1120, -.01);
  assert.equal(c.MP.net.poseSeqMissed, 1);
  assert.equal(c.MP.net.poseHostGapMax, 80);
  assert.ok(!u.poseRecoveryPending);
  assert.equal(u.buf.at(-1).x, -.01);
  step(1113);
  assert.equal(u.poseState, 0);
  assert.ok(Math.abs(u.x - before) < .11, 'root must converge without a snap');
  snapshot(4, 1160, -.12);
  step(1130);
  step(1147);
  step(1159);
  assert.ok(Math.abs(u.x - (-.01-.11*39/40)) < 1e-9, 'return to the normal sample timeline');
});

test('constant travel and legitimate teleports use their original paths', () => {
  const steady = fixture();
  steady.snapshot(3, 1120, .36);
  steady.step(1113);
  assert.ok(Math.abs(steady.u.x - .3285) < 1e-9);
  const teleport = fixture();
  teleport.snapshot(3,1120,5);
  teleport.step(1113);
  assert.ok(Math.abs(teleport.u.x - 4.5625) < 1e-9);
});

test('rejoin correction clears on death and never bleeds into the respawn', () => {
  const {u, snapshot, step} = fixture();
  snapshot(3,1120,-.01);
  step(1113);
  snapshot(4,1160,-.12,false);
  step(1147);
  assert.equal(u.wasAlive, false);
  snapshot(5,1200,8,true);
  step(1180);
  assert.equal(u.wasAlive, true);
  assert.equal(u.x,8);
});

test('Hollowed keep the existing root presentation', () => {
  const {u, snapshot, step} = fixture({zombie: true});
  snapshot(3,1120,-.01);
  step(1113);
  assert.equal(u.poseState,0);
  assert.ok(Math.abs(u.x-(-.009125)) < 1e-9);
});
