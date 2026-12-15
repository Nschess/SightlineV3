'use strict';
const assert = require('node:assert/strict');
const {test} = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const read = f => fs.readFileSync(path.join(__dirname,'..',f),'utf8');
const tracker = read('docs/WEAPON-ARSENAL-TRACKER.md');
const standard = read('docs/WEAPON-PRODUCTION-STANDARD.md');
const instructions = read('AGENTS.md');
const reference = 'e976ac19f1814428275f49067f2bf4bddc91c005';

function catalog(tree) {
  const game = read('AndroidProject/app/src/main/assets/'+tree+'/index.html');
  // Include post-literal registrations, especially ROOK117. Parse data, never run game scripts.
  const start = game.indexOf('var WEAPONS = {');
  const end = game.indexOf('/* ---------- map data', start);
  assert.ok(start>=0 && end>start, 'Recheck catalog boundaries');
  const items = [];
  for (const line of game.slice(start,end).split('\n')) {
    const item = line.match(/\bkey:\s*['"](\w+)['"].*?\bname:\s*['"]([^'"]+)['"]/);
    if (item && !/\bmelee:\s*true\b/.test(line)) items.push([item[1], item[2]]);
  }
  assert.equal(items.length,28);
  assert.equal(new Set(items.map(([id])=>id)).size,28);
  return items.sort();
}

test('the weapon standard and the original approved reference remain discoverable',()=>{
  for (const text of [standard, tracker, instructions]) assert.ok(text.includes(reference));
  for (const file of ['WEAPON-ARSENAL-TRACKER.md','WEAPON-PRODUCTION-STANDARD.md'])
    assert.ok(instructions.includes('docs/'+file));
  for (const file of ['AGENTS.md','docs/WEAPON-PRODUCTION-STANDARD.md','docs/WEAPON-ARSENAL-TRACKER.md']) {
    for(const [,link] of read(file).matchAll(/\]\(([^)#]+)(?:#[^)]*)?\)/g)) {
      if(!/^https?:/.test(link))assert.ok(fs.existsSync(path.join(__dirname,'..',path.dirname(file),link)),link);
    }
  }
});

test('one row per playable firearm on both paths and at most one active production slot',()=>{
  const rows = tracker.split('\n').filter(line=>line.startsWith('| `')).map(line=>
    line.split('|').slice(1,-1).map(value=>value.trim().replaceAll('`','')));
  assert.ok(rows.every(row=>row.length===8 && row.every(Boolean)));
  for (const tree of ['www','phone-host'])
    assert.deepEqual(rows.map(([id,label])=>[id,label]).sort(),catalog(tree));
  assert.equal(rows.filter(row=>row[2]==='Reference').length,1);
  assert.ok(rows.some(([id,,state,,sha])=>id==='kestrel' && state==='Reference' && sha.length>=12 && reference.startsWith(sha)));
  assert.ok(rows.filter(row=>row[2]==='Active').length<=1);
  assert.ok(rows.filter(row=>row[2]==='Proposed').length<=1);
});
