'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const assets = path.join(root, 'AndroidProject/app/src/main/assets');
const offline = fs.readFileSync(path.join(assets, 'www/index.html'), 'utf8');
const phone = fs.readFileSync(path.join(assets, 'phone-host/index.html'), 'utf8');
const ModeRules = require(path.join(assets, 'www/gameplay-mode-rules.js'));

function productionFunction(page, name) {
  const match = page.match(new RegExp(`^function ${name}\\([^\\n]*\\) *\\{[\\s\\S]*?^\\}`, 'm'));
  assert.ok(match, `production ${name} function exists`);
  return match[0];
}

function productionOneLineFunction(page, name) {
  const match = page.match(new RegExp(`^function ${name}\\([^\\n]*\\}\\s*$`, 'm'));
  assert.ok(match, `production ${name} helper exists`);
  return match[0];
}

function productionGlobalLine(page, name) {
  const match = page.match(new RegExp(`^var ${name} = \\{[^\\n]*\\};$`, 'm'));
  assert.ok(match, `production ${name} global exists`);
  return match[0];
}

function createDeployHarness() {
  const events = [];
  const elements = new Map();
  const classEvents = [];
  const element = selector => {
    if (!elements.has(selector)) {
      elements.set(selector, {
        hidden: false, textContent: '', innerHTML: '',
        classList: {
          toggle: (...args) => classEvents.push(['toggle', ...args]),
          add: (...args) => classEvents.push(['add', ...args]),
          remove: (...args) => classEvents.push(['remove', ...args])
        }
      });
    }
    return elements.get(selector);
  };
  const context = {
    document: {
      hidden: false,
      pointerLockElement: null,
      body: { classList: { toggle: (...args) => classEvents.push(['body-toggle', ...args]), remove: (...args) => classEvents.push(['body-remove', ...args]) } },
      addEventListener() {},
      exitPointerLock() {}
    },
    SightlineModeRules: ModeRules,
    operatorRosterState: 'ready',
    $: element,
    G: { uiSound: true, master: 55, startMoney: 800, roundTime: 120 },
    CFG: { startMoney: 800, roundTime: 120 },
    R: { mode: 'tactical', bots: 3, mates: -1, ztime: 300, zinf: false },
    SOLO_INF: { on: false, chosen: false, playerInfected: false, playerRespawnT: 0, playerDown: false },
    SOLO_BOMB: { state: null },
    P: { armor: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, hp: 0 },
    MAPD: { spawn: { x: 12, z: -19 } },
    ME: { team: 'blue' }, ENEMY: 'red', TEAMS: { red: { name: 'Red' } },
    M: {}, owned: { pistol: true }, cur: 'pistol', curBuys: [], lastBuys: [],
    mel: { t: 0 }, decals: [], scene: { remove() {} },
    el: { hud: { hidden: false }, scope: { hidden: false } },
    state: 'menu', touchMode: false, guns: { pistol: { visible: true } }, T: 0, prewarmQ: [], adventureStartPending: false,
    events,
    performance: { now: () => 1000 }, setTimeout() { return 0; }, clearTimeout() {},
    applySelectedFirstPersonAppearance() { events.push(['appearance']); },
    applyRules() { events.push(['applyRules']); }, refreshSpec() {},
    lobbyAudioCue: kind => events.push(['lobbyCue', kind]),
    setLobbyMusicActive: active => events.push(['lobbyMusic', active]),
    resetNades() {}, mpBuildSupplies() {}, offlineAmmoStations: () => [],
    clearNades() {}, fillAmmo() {}, clearUnits() {}, rebuildTargets() {}, prewarmBakes() {},
    showBuy() { events.push(['buy-phase']); element('#ov-buy').hidden = false; },
    exitLock() {}, audio() { return {}; },
    spawnBots: (enemies, allies) => events.push(['spawnBots', enemies, allies]),
    obInit() {}, outbreakSelectedAllies: () => 0,
    hideOverlays() {
      for (const selector of ['#ov-start', '#ov-buy', '#ov-end', '#ov-set']) element(selector).hidden = true;
      events.push(['hideOverlays']);
    },
    updateHud() { events.push(['updateHud']); },
    showMsg: (...args) => events.push(['showMsg', ...args]),
    lockPointer() { events.push(['lockPointer']); },
    startSoloFFA() {}, startSoloBombRound() { return true; },
    bombAttackTeamForSoloRound: () => 0,
    enterTouchSession() {}
  };
  return { context, events, elements, classEvents };
}

function runProductionDeploy(page) {
  const harness = createDeployHarness();
  const source = [productionOneLineFunction(page, 'ruleModeKey'), productionGlobalLine(page, 'MP'),
    ...['operatorRosterWaitMessage', 'startMatch', 'nextRound', 'beginRound'].map(name => productionFunction(page, name))].join('\n');
  vm.runInNewContext(source, harness.context, { timeout: 1000 });
  harness.context.startMatch();
  return harness;
}

test('production Deploy and Begin Round initialize the selected match in both game pages', () => {
  for (const [label, page] of [['Offline', offline], ['phone-host', phone]]) {
    const { context, events, elements } = runProductionDeploy(page);
    assert.equal(context.M.round, 1, `${label}: Deploy initializes round one`);
    assert.equal(context.state, 'buy', `${label}: Deploy enters the buy phase`);
    assert.equal(context.P.x, 12, `${label}: selected-map spawn X is applied`);
    assert.equal(context.P.z, -19, `${label}: selected-map spawn Z is applied`);
    assert.equal(context.P.alive, true, `${label}: player is initialized alive`);
    assert.equal(context.P.hp, 100, `${label}: player health is initialized`);
    assert.equal(elements.get('#ov-buy').hidden, false, `${label}: buy phase is shown`);
    assert.equal(elements.get('#touch').hidden, true, `${label}: desktop touch overlay remains hidden`);
    assert.ok(events.some(event => event[0] === 'applyRules'), `${label}: configured match rules are applied`);
    assert.ok(events.some(event => event[0] === 'lobbyCue' && event[1] === 'deploy'), `${label}: Deploy cue is routed`);
    assert.match(page, /\$\('#btn-start'\)\.addEventListener\('click', function \(\) \{[\s\S]*?startMatch\(\);/,
      `${label}: Deploy button calls the production startMatch handler`);
    assert.match(page, /\$\('#btn-go'\)\.addEventListener\('click', function \(\) \{ audio\(\); if \(MP\.on\) return; beginRound\(\); \}\);/,
      `${label}: Start Round button calls the production beginRound handler`);

    context.beginRound();
    assert.equal(context.state, 'live', `${label}: Begin Round enters live gameplay`);
    assert.equal(context.el.hud.hidden, false, `${label}: gameplay HUD is shown`);
    assert.equal(elements.get('#ov-buy').hidden, true, `${label}: buy overlay is dismissed`);
    assert.ok(events.some(event => event[0] === 'spawnBots' && event[1] === 3 && event[2] === 0),
      `${label}: selected bot count is used by gameplay`);
    assert.ok(events.some(event => event[0] === 'updateHud'), `${label}: gameplay HUD is refreshed`);
  }
});

test('keyboard and touch movement/cancellation handlers remain wired', () => {
  for (const page of [offline, phone]) {
    assert.match(page, /function held\(a\)/);
    assert.match(page, /function inputEvent\(code, isDown\)/);
    assert.match(page, /document\.addEventListener\('keyup', function \(e\) \{ inputEvent\(e\.code, false\); \}\)/);
    assert.match(page, /P\.x \+= P\.vx \* dt; P\.z \+= P\.vz \* dt;/);
    assert.match(page, /tzm\.addEventListener\('touchstart'/);
    assert.match(page, /tzm\.addEventListener\('touchmove'/);
    assert.match(page, /tzm\.addEventListener\('touchend', endStick\); tzm\.addEventListener\('touchcancel', endStick\)/);
  }
});

test('owner-provided lobby theme is bundled and routed for Offline, phone-host and Android', () => {
  const themeName = 'sightline-theme.mp3';
  const offlineTheme = fs.readFileSync(path.join(assets, 'www', themeName));
  const phoneTheme = fs.readFileSync(path.join(assets, 'phone-host', themeName));
  const digest = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
  assert.deepEqual(offlineTheme, phoneTheme, 'Offline and phone-host use the same supplied theme asset');

  // The source manifest covers source files; the binary theme is pinned by
  // the phone-host bundle manifest and verified byte-identically above.
  const phoneManifest = fs.readFileSync(path.join(assets, 'phone-host/SHA256SUMS'), 'utf8');
  assert.ok(phoneManifest.includes(`${digest(phoneTheme)}  ${themeName}`), 'phone-host theme bytes are hash-pinned');

  const runtimeStart = offline.indexOf('var lobbyMusicElement=');
  const runtimeEnd = offline.indexOf('/* Procedural multi-layer transients', runtimeStart);
  const phoneStart = phone.indexOf('var lobbyMusicElement=');
  const phoneEnd = phone.indexOf('/* Procedural multi-layer transients', phoneStart);
  assert.ok(runtimeStart >= 0 && runtimeEnd > runtimeStart, 'Offline lobby music runtime exists');
  assert.equal(offline.slice(runtimeStart, runtimeEnd), phone.slice(phoneStart, phoneEnd),
    'Offline and phone-host share the same lobby music lifecycle');
  const runtime = offline.slice(runtimeStart, runtimeEnd);
  assert.match(runtime, /el\.src='sightline-theme\.mp3';el\.preload='auto';el\.loop=true/);
  assert.match(runtime, /function lobbyMusicGesture\(e\)/);
  assert.match(runtime, /addEventListener\('pointerdown',lobbyMusicGesture,true\)/);
  assert.match(runtime, /addEventListener\('touchstart',lobbyMusicGesture/);
  assert.match(runtime, /addEventListener\('keydown',lobbyMusicGesture,true\)/);
  assert.match(offline, /document\.body\.classList\.toggle\('sl-lobby-screen', id === '#ov-start'\); setLobbyMusicActive\(id === '#ov-start'\)/);
  assert.match(offline, /function startMatch\(\) \{[\s\S]*?setLobbyMusicActive\(false\)/);

  const server = fs.readFileSync(path.join(assets, 'phone-host/server.js'), 'utf8');
  assert.match(server, /'\/sightline-theme\.mp3':\['sightline-theme\.mp3','audio\/mpeg'\]/);
  const mainActivity = fs.readFileSync(path.join(root, 'AndroidProject/app/src/main/java/com/sightline/v3/MainActivity.java'), 'utf8');
  const fileAllowlist = mainActivity.match(/private static final Set<String> FILES = new HashSet<>\(Arrays\.asList\(([\s\S]*?)\)\);/);
  assert.ok(fileAllowlist && fileAllowlist[1].includes('"sightline-theme.mp3"'),
    'Android WebView asset allowlist permits the theme request');
  const nativeHost = fs.readFileSync(path.join(root, 'AndroidProject/app/src/main/java/com/sightline/v3/LanHostService.java'), 'utf8');
  assert.match(nativeHost, /hashes\.containsKey\("sightline-theme\.mp3"\)/);
  assert.doesNotMatch(offline + phone + server, /sightline-main-theme\.wav/,
    'no stale theme URL remains active');
});

for (const [target, page] of [['phone-host', phone], ['www', offline]]) {
  for (const mode of ['fresh Adventure', 'restored Adventure', 'tactical']) {
    test(target + ' submits consecutive player views: ' + mode, () => {
      const {context: c} = createDeployHarness();
      const THREE = require(path.join(assets, target, 'three.min.js'));
      const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(72, 1, .05, 200);
      const gun = new THREE.Group(), records = [], views = [], faults = [];
      camera.position.set(30, 24, 50);
      camera.add(gun); scene.add(camera); gun.visible = false;
      const noop = () => {};
      Object.assign(c, {
        THREE, scene, camera, baseFov: 72, guns: {pistol: gun}, gunFor: () => gun,
        canvas: {width:1280, height:720}, scoped:false, tileworksWorld:[],
        serviceFillActive: false, fireHeld: false, pcHolster: false,
        SightlineTrainingProp: {showFalcon: noop, frame: () => false, setResponse: noop},
        window: {}, ADVOUT: {ready: true}, ADVINF: {records},
        HORDEVIEW: {list: [], drawn: [], batches: {}, records}, OB: {},
        syncAdventureMapForMode: () => true, outbreakEnabled: () => c.R.adv, advClear: noop, advStart: () => c.invasionLoad(),
        P0FrameDiag: {begin: () => null}, fpsWasPlaying: true, rafHzBest: 60, rafCount: 4,
        last: 0, fpsN: 0, fpsT: 0, roundT: 90, frameStats: {}, scoreT: 5, radarT: 5, hudFrameT: 5,
        playerCpuEma: 0, effectsCpuEma: 0, simCpuEma: 0, botCpuEma: 0, botStepAcc: 0, botStepTarget: .02,
        renderCapAllows: () => true, effectiveRenderCap: () => 60, renderOfflineBots: () => false,
        AREA:{x0:-50,x1:50,z0:-50,z1:50}, BOXES: [{minx:10,maxx:15,minz:-20,maxz:-18,top:.2}], PR: .3, sliding: false, speedFrac: 0, adsT: 0, vb: 1,
        renderer: {info: {render: {calls: 1, triangles: 0}}, capabilities: {isWebGL2: false},
          extensions: {has: () => false},
          render(s, active) {
            assert.equal(s, scene); assert.equal(active, camera); assert.equal(camera.parent, scene);
            assert.equal(gun.parent, camera); assert.equal(gun.visible, true);
            assert.ok(gun.position.z < -camera.near); assert.ok(gun.layers.test(camera.layers));
            const pos = active.getWorldPosition(new THREE.Vector3());
            views.push([pos.x, pos.y, pos.z]);
          }}
      });
      for (const name of ['sampleRafCadence','requestAnimationFrame','updateLobbyPreviewForFrame','sampleFrame',
        'mpSupplyTick','runOfflineBots','updateNades','tickStore','perfTick','updateEffects','syncBombWorldVisuals']) c[name] = noop;
      c.R.adv = mode !== 'tactical'; c.R.mode = c.R.adv ? 'outbreak' : 'tactical'; c.P.bob = 0;
      const names = ['operatorRosterWaitMessage','updateServiceFill','startMatch','nextRound','beginRound','initializeAdventureFirstPerson','frame','groundAt',
        'outbreakArmyRenderBegin','outbreakArmyRenderEnd','resolve','invasionLoad','invasionApplyPack','adventureInvasionTick'];
      const blocks = names.map(name => productionFunction(page, name));
      const hudElement = () => ({style: {setProperty: noop, removeProperty: noop}, classList: {toggle: noop}});
      for (const key of ['rel','relf','scope','ret','xh','stance']) c.el[key] = hudElement();
      scene.fog = new THREE.Fog(0, 1, 100);
      Object.assign(c, {
        S: {}, prewarmQ: [], adventureStartPending: false, stick: {x:0,y:0}, slideCd:0, spaceActive:false, jumpQ:false,
        held: key => key === 'right' || (key === 'crouch' && c.crouchHeld),
        WEAPONS:{pistol:{speed:1,moveSpread:0,reload:1}}, soloInfectionPlayer:()=>false,
        CURMAP:{id:mode === 'tactical' ? 'courtyard' : 'ashen_kingdom',fogN:10,fogF:100}, stepT:1,
        invasionTargets:()=>[], invasionSites:()=>[], outbreakReset:()=>{c.ADVOUT.ready=true;return true;},
        localStorage:{getItem:()=>mode === 'restored Adventure' ? JSON.stringify({v:1,map:'ashen_kingdom',records:[],elapsed:45}) : null},
        gunKick:0, thornbloomViewKick:0, sunforgedViewKick:0, legendAdsCueLatched:false,
        rEase:()=>0, reloadPresentation:()=>({}), drawT:0, legendTick:noop, legendInspectionTick:noop,
        qaHideFPViewmodel:false, opticFov:()=>72, SightlineOptics:{has:()=>false}, selectedLegendaryFinish:()=>null
      });
      Object.assign(c.G,{drawDist:100,viewBob:0});
      vm.runInNewContext([productionOneLineFunction(page,'ruleModeKey'),productionGlobalLine(page,'MP'),
        page.slice(page.indexOf('var COLLISION_CELL_SIZE'),page.indexOf('function applyMapData')), ...blocks,
        productionFunction(page,'deepRiverBlocked'), productionFunction(page,'resolveAdventure'), productionFunction(page,'ceilingAt'), productionFunction(page,'advancePlayer'), productionFunction(page,'updatePlayer')].join('\n'), c);
      let selections=0;
      if(!c.R.adv)c.tileworksWorld.push({selectDetail(active,width,height,zoom){
        assert.equal(active,camera);
        assert.deepEqual([width,height,zoom],[1280,720,false]);
        selections++;
      }});
      c.startMatch(); c.beginRound();
      if (c.R.adv) {
        assert.equal(c.ADVINF.loadFailed,false);
        assert.equal(c.ADVINF.elapsed,mode === 'restored Adventure' ? 45 : 0);
        c.HORDEVIEW.records = c.ADVINF.records;
      }
      for (let i=0; i<4; i++) {
        c.crouchHeld = i > 0;

        try { c.frame(16*(i+1)); } catch (e) { faults.push(e.message); }
      }
      assert.deepEqual(faults, [], 'submitted '+views.length+'/4 frames: '+faults.join(', '));
      assert.equal(views.length, 4);
      assert.equal(selections, c.R.adv ? 0 : 4);
      views.forEach(([x,y,z], i) => {
        assert.ok(x > (i ? views[i-1][0] : 12));
        assert.ok(Math.abs(y-(1.85 - .5*(1-Math.pow(.84,i))))<1e-8);
        assert.equal(z,-19);
      });
      if (c.R.adv) {
        let moves = 0;
        Object.assign(c,{castleConversionTick:noop,territorialOutbreakTick:noop,outbreakAddBatch:noop,outbreakArmyTick:noop,
          invasionMoveDistant:()=>moves++, invasionHudTick:noop});
        Object.assign(c.ADVINF,{moveT:1,activateT:1,saveT:8}); c.ADVOUT.origins=[];
        c.adventureInvasionTick(.016);
        assert.equal(moves,1);
      }
    });
  }
}
