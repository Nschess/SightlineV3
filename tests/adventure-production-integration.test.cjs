'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');

const assets = path.resolve(__dirname, '../AndroidProject/app/src/main/assets');
const pages = ['www', 'phone-host'].map(name => ({
  name,
  html: fs.readFileSync(path.join(assets, name, 'index.html'), 'utf8'),
  huntSource: fs.readFileSync(path.join(assets, name, 'zombie-hunt.js'), 'utf8'),
  hunt: require(path.join(assets, name, 'zombie-hunt.js'))
}));

function functionSource(html, name) {
  const start = html.indexOf(`function ${name}(`);
  assert.notEqual(start, -1, `missing function ${name}`);
  let depth = 0, quote = '', comment = '', escaped = false;
  const open = html.indexOf('{', start);
  for (let i = open; i < html.length; i++) {
    const c = html[i], n = html[i + 1];
    if (comment === 'line') { if (c === '\n') comment = ''; continue; }
    if (comment === 'block') { if (c === '*' && n === '/') { comment = ''; i++; } continue; }
    if (quote) {
      if (escaped) escaped = false;
      else if (c === '\\') escaped = true;
      else if (c === quote) quote = '';
      continue;
    }
    if (c === '/' && n === '/') { comment = 'line'; i++; continue; }
    if (c === '/' && n === '*') { comment = 'block'; i++; continue; }
    if (c === '"' || c === "'" || c === '`') { quote = c; continue; }
    if (c === '{') depth++;
    else if (c === '}' && --depth === 0) return html.slice(start, i + 1);
  }
  throw new Error(`unterminated function ${name}`);
}

test('both Android runtimes parse all inline JavaScript', () => {
  for (const page of pages) {
    const tags = [...page.html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)];
    let parsed = 0;
    for (const [, attrs, source] of tags) {
      if (/\bsrc\s*=/.test(attrs) || /\btype\s*=\s*["']application\/json/i.test(attrs) || !source.trim()) continue;
      new vm.Script(source, { filename: `${page.name}:inline-${parsed}` });
      parsed++;
    }
    assert.ok(parsed > 0, `${page.name} has no inline runtime scripts`);
  }
});

test('Adventure mode enters Ashen Kingdom and starts its persistent simulation', () => {
  for (const page of pages) {
    assert.match(page.html, /id:\s*'ashen_kingdom'[\s\S]{0,220}adventureOnly:\s*true/);
    assert.match(page.html, /function syncAdventureMapForMode\(\)[\s\S]{0,550}ruleModeKey\(R\)==='adventure'/);
    assert.match(functionSource(page.html, 'beginRound'), /adventureMode=!MP\.on&&R\.adv&&R\.mode==='outbreak'/);
    assert.match(functionSource(page.html, 'beginRound'), /advClear\(\);advStart\(\)/);
    const update = functionSource(page.html, 'updateBots');
    assert.match(update, /adventureTick\(dt\)/);
    assert.match(update, /outbreakArmyPrepare\(dt\)/);
    assert.match(functionSource(page.html, 'stepZombie'), /zombieAttackAdvance\(u,dt\);\s*stepAdventureZombie\(u,dt\)/);
    assert.match(functionSource(page.html, 'stepZombie'), /return stepOutbreakZombie\(u, dt\)/);
    assert.match(update, /else outbreakTick\(dt\)/, 'ordinary Outbreak wave mode must remain routed');
  }
});

test('Adventure save and return paths keep individual invasion and soldier records authoritative', () => {
  for (const page of pages) {
    assert.match(functionSource(page.html, 'advStart'), /initCastleSoldierRecords\(\)/);
    assert.match(functionSource(page.html, 'advStart'), /invasionLoad\(\)/);
    const persist = functionSource(page.html, 'invasionPersist');
    assert.match(persist, /territorial && a\._hordeLogical\)\) continue/);
    assert.match(persist, /invasionStorePhysicalActor\(i, a, r, territorial\)/);
    assert.match(persist, /SightlineCastleSoldierState\.snapshot\(kingdomGarrisonRefs\(\)\)/);
    assert.match(persist, /castleSoldiers:soldiers/);
    const load = functionSource(page.html, 'invasionLoad');
    assert.match(load, /invasionApplyPack\(localPack, mapId\)/);
    assert.match(load, /castleSoldierRestore\(ADVINF\.castlePack\)/);
    assert.match(functionSource(page.html, 'endMatch'), /advEndRows\(won, at\)[\s\S]*?advClear\(\)/);
    assert.match(functionSource(page.html, 'advClear'), /invasionPersist\(true\)[\s\S]*outbreakArmyReset\(\)/);
    assert.match(page.html, /indexedDB\.open\(/);
  }
});

test('real player, NPC and explosion sound sources feed Adventure hearing', () => {
  for (const page of pages) {
    assert.match(functionSource(page.html, 'unitShoot'), /advNoise\(u\.x, u\.z, 24, 'gunfire', u/);
    const playerFire = functionSource(page.html, 'tryFire');
    assert.match(playerFire, /advNoise\(P\.x, P\.z, 24, 'gunfire', P/);
    assert.match(playerFire, /!outbreakEnabled\(\) && R\.mode === 'outbreak'/, 'Adventure must use occluded event hearing instead of direct nearby-zombie knowledge');
    assert.match(functionSource(page.html, 'explode'), /advNoise\(pos\.x, pos\.z, 45, 'explosion'/);
    assert.match(functionSource(page.html, 'advNoise'), /source === P \|\| \(!source &&/);
    assert.match(functionSource(page.html, 'adventureSoundProcess'), /invasionNear\(ev\.x, ev\.z, maxRange/);
    assert.match(functionSource(page.html, 'adventureSoundProcess'), /if \(b\.dormant\)[\s\S]{0,260}b\.wakeAt/);
    assert.match(functionSource(page.html, 'adventureSoundTick'), /T \+ \.18/);
  }
});

test('shared hearing API models sound range, occlusion and investigation state', () => {
  for (const page of pages) {
    const hunt = page.hunt;
    assert.deepEqual(Object.keys(hunt.SOUND_PROFILES).sort(), ['alarm','combat','decoy','explosion','footstep','gunfire','interaction','melee','shout','vehicle'].sort());
    const open = hunt.sound('gunfire', 110, 0, 0, 1);
    const behindWall = hunt.sound('gunfire', 110, 1, 0, 1);
    const weak = hunt.sound('gunfire', 80, 0, 0, .38);
    assert.equal(open.heard, true);
    assert.equal(behindWall.heard, false);
    assert.equal(weak.heard, false);
    assert.ok(behindWall.range < open.range);
    const h = hunt.create(7);
    assert.equal(hunt.hear(h, { x: 45, z: -12, y: 0 }, 1000, open.strength, open.memoryMs, 'gunfire'), true);
    assert.equal(h.state, 'investigate');
    assert.equal(h.heardKind, 'gunfire');
    assert.equal(h.heardUntil, 12000);
    const goal = hunt.goal(h, null, { x: 0, y: 0, z: 0 }, 1000);
    assert.deepEqual(goal, { x: 45, z: -12, y: 0 });
    assert.ok(hunt.visualRange(43, 0, 'prone', false) < hunt.visualRange(43, 1, 'stand', false));
  }
});

test('candidate sensory helper is synchronized between Android runtime copies', () => {
  assert.equal(pages[0].huntSource, pages[1].huntSource);
  for (const page of pages) {
    for (const file of ['castle-soldier-state.js', 'adventure-world-dev16.js']) {
      assert.ok(fs.existsSync(path.join(assets, page.name, file)), `${page.name} missing ${file}`);
    }
    assert.match(page.html, /src=["']castle-soldier-state\.js["']/);
    assert.match(page.html, /src=["']adventure-world-dev16\.js["']/);
  }
});

test('Adventure deployment replaces the lobby camera and initializes an uncached viewmodel', () => {
  for (const {html} of pages) {
    const gun = { visible: false };
    const coordinates = {};
    const context = {
      P: { x: 42, y: 3, z: -19, crouch: 0, prone: 0, pitch: 0.2, yaw: -0.7, alive: true },
      camera: {
        fov: 50,
        position: { set: (...v) => { coordinates.position = v; } },
        rotation: { set: (...v) => { coordinates.rotation = v; } },
        updateProjectionMatrix() { coordinates.projected = true; }
      },
      baseFov: 70,
      cur: 'pistol',
      gunFor(id) { assert.equal(id, 'pistol'); return gun; }
    };
    vm.runInNewContext(functionSource(html, 'initializeAdventureFirstPerson') + '\ninitializeAdventureFirstPerson()', context);
    assert.deepEqual(coordinates, { position: [42, 4.65, -19], rotation: [0.2, -0.7, 0], projected: true });
    assert.equal(gun.visible, true);
    assert.match(functionSource(html, 'beginRound'), /state = 'live'[\s\S]*if \(adventureMode && P\.alive\) initializeAdventureFirstPerson\(\)/);
  }
});

test('Adventure HUD hides the round strip only for local Adventure', () => {
  for (const {html} of pages) {
    const actual = [];
    const context = { R: {key:'adventure'}, MP: {on:false}, ruleModeKey: r => r.key,
      el: {hud:{classList:{toggle(name, enabled){actual.push([name, enabled]);}}}} };
    vm.runInNewContext(functionSource(html, 'updateAdventureHudRouting') +
      '\nupdateAdventureHudRouting(); MP.on=true; updateAdventureHudRouting(); MP.on=false; R.key="outbreak"; updateAdventureHudRouting();', context);
    assert.deepEqual(actual, [['adventure-hud', true], ['adventure-hud', false], ['adventure-hud', false]]);
    assert.match(html, /\.adventure-hud #topbar, \.adventure-hud #alive/);
    assert.doesNotMatch(html, /DEV17\.49 TERRITORIAL OUTBREAK/);
  }
});

for (const page of pages) {
  test(page.name+' removes the territorial HUD on world teardown', () => {
    const chunks = new Map();
    let attached = true;
    const S = {hud:{remove(){attached=false;}}, chunks};
    vm.runInNewContext(functionSource(page.html,'streamReset')+';streamReset();streamReset();',{S,shared:{}});
    assert.equal(attached,false);
    assert.equal(S.hud,null);
  });

  if(page.name==='phone-host') test(page.name+' marks only Adventure as selected in its mission rules', () => {
    const rules = require(path.join(assets,page.name,'gameplay-mode-rules.js'));
    const R = {mode:'outbreak',adv:1,diff:'regular',advSquad:64};
    const html = vm.runInNewContext(functionSource(page.html,'adventureRulesPanelHtml')+';adventureRulesPanelHtml()',{
      R,ruleModeKey:rules.ruleModeKey, RULE_SPEC:[{k:'mode',opts:rules.RULE_MODE_KEYS.map(k=>[k,k])}],
      DIFF:{regular:{name:'Regular',note:''}},panelNo:()=>'',squadText:()=>'',canPick:()=>true
    });
    const selected = key => [...html.matchAll(new RegExp('data-k="'+key+'" data-v="([^"]+)" aria-pressed="true"','g'))].map(m=>m[1]);
    assert.deepEqual(selected('mode'),['adventure']);
    assert.deepEqual(selected('advSquad'),['64']);
  });
}

for(const page of pages){
  test(page.name+' Adventure mission brief reports the scheduled territorial rate',()=>{
    const R={mode:'outbreak',adv:1,advSquad:6}, groupSize=20;
    const context=vm.createContext({R,DEV1752_GROUP_SIZE:groupSize,ruleModeKey:()=> 'adventure'});
    vm.runInContext(functionSource(page.html,'lobbyRulePreview')+'\n'+functionSource(page.html,'dev1752BirthInterval'),context);
    for(const setting of [0,100,200,300,400]){
      R.advGrowth=setting;
      const scheduled=setting===0?0:60*groupSize/context.dev1752BirthInterval();
      assert.equal(context.lobbyRulePreview().value.split(' · ')[0],scheduled+' zombies / min max');
    }
  });
}
