'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Rules = require('../AndroidProject/app/src/main/assets/www/gameplay-mode-rules.js');

const defaults = {
  mode: 'tactical', adv: 0, bots: 0, mates: 0, cash: 800, zcap: 24,
  advGrowth: 200, advSquad: 6, advInfection: 0.5, advGarrison: 20, advRoyal: 40
};

test('Adventure is a distinct rules selection while retaining the shared Outbreak engine key', () => {
  const state = { ...defaults, mode: 'outbreak', adv: 1 };
  assert.equal(Rules.ruleModeKey(state), 'adventure');
  assert.equal(Rules.ruleModeKey({ ...defaults, mode: 'outbreak', adv: 0 }), 'outbreak');
  assert.equal(Rules.ruleModeKey({ ...defaults, mode: 'infection' }), 'infection');
});

test('switching modes stores independent rule profiles and restores each selection', () => {
  const state = { ...defaults, mode: 'tactical', bots: 12, mates: 4, cash: 2000 };
  const profiles = {};
  assert.equal(Rules.selectRuleMode(state, profiles, 'adventure', defaults), true);
  assert.equal(state.mode, 'outbreak');
  assert.equal(state.adv, 1);
  assert.equal(state.bots, defaults.bots, 'Adventure starts from its own defaults');
  state.advGrowth = 300;
  state.advSquad = 16;
  state.cash = 5000;
  assert.equal(Rules.selectRuleMode(state, profiles, 'outbreak', defaults), true);
  assert.equal(state.mode, 'outbreak');
  assert.equal(state.adv, 0);
  state.zcap = 40;
  assert.equal(Rules.selectRuleMode(state, profiles, 'adventure', defaults), true);
  assert.equal(state.advGrowth, 300);
  assert.equal(state.advSquad, 16);
  assert.equal(state.cash, 5000);
  assert.equal(state.zcap, 24, 'Outbreak-only changes do not leak into Adventure');
  assert.equal(Rules.selectRuleMode(state, profiles, 'tactical', defaults), true);
  assert.equal(state.bots, 12);
  assert.equal(state.mates, 4);
  assert.equal(state.cash, 2000);
});

test('invalid mode selections are rejected without changing state', () => {
  const state = { ...defaults }, profiles = {};
  assert.equal(Rules.selectRuleMode(state, profiles, 'royale', defaults), false);
  assert.equal(state.mode, 'tactical');
  assert.equal(state.adv, 0);
});

test('Offline and phone-host pages use byte-identical mode rules helpers', () => {
  const assets = path.resolve(__dirname, '../AndroidProject/app/src/main/assets');
  assert.equal(fs.readFileSync(path.join(assets, 'www/gameplay-mode-rules.js'), 'utf8'),
    fs.readFileSync(path.join(assets, 'phone-host/gameplay-mode-rules.js'), 'utf8'));
});
