'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const assets = path.resolve(__dirname, '../AndroidProject/app/src/main/assets');
const host = require(path.join(assets, 'phone-host/server.js'));
const mapId = 'cdo_uptown_district';

function readSection(page, start, end) {
  const first = page.indexOf(start);
  const last = page.indexOf(end, first + start.length);
  assert.ok(first >= 0 && last > first, start);
  return page.slice(first, last);
}

function client(tree) {
  const folder = path.join(assets, tree);
  const page = fs.readFileSync(path.join(folder, 'index.html'), 'utf8');
  const picker = {};
  const game = vm.createContext({
    window:{SightlineBoot:{phase(name){assert.equal(name,'map definitions')}}},
    R: { mode: 'bomb' }, SOLO_BOMB: {},
    ruleModeKey: r => r.mode, canPick: () => true, $: () => null,
    document: { querySelectorAll: () => [picker] },
    SightlineNav: require(path.join(folder, 'navigation.js')),
    SightlineTactics: require(path.join(folder, 'bot-tactics.js')),
    SightlineModeRules: require(path.join(folder, 'gameplay-mode-rules.js'))
  });
  const sections = [
    readSection(page, 'function O(', 'var DEFTEX'),
    readSection(page, 'var DEFTEX', 'var CURMAP'),
    readSection(page, 'function applyMapData(', 'function navLine('),
    readSection(page, 'function mapOptionsForActiveMode(', 'function renderMapInfo('),
    tree === 'www'
      ? readSection(page, 'function soloBombPrepareSites(', 'function bombAttackTeamForSoloRound(')
      : readSection(page, 'function previewBombSites(', 'function mapSvg(')
  ];
  vm.runInContext(sections.join('\n'), game);
  const records = game.MAPS.filter(map => map.id === mapId);
  assert.equal(records.length, 1, 'Uptown is registered once');
  const map = records[0];
  game.applyMapData(map);
  game.renderPickers();
  assert.match(picker.innerHTML, /data-map="cdo_uptown_district"/);
  game.R.mode = 'adventure';
  game.renderPickers();
  assert.doesNotMatch(picker.innerHTML, /data-map="cdo_uptown_district"/);
  return { game, map, page, folder };
}

const json = value => JSON.parse(JSON.stringify(value));
function collisionKey(row) {
  return [...row.slice(0, 5), row[5] || 0].map(number => number.toFixed(6)).join(',');
}

for (const tree of ['www', 'phone-host']) {
  test(tree + ' registers Uptown with authoritative collision and a material for every visible obstacle', () => {
    const { game, map } = client(tree);
    const serverMap = host.MAPS[mapId];
    assert.equal(host.DATA.maps.filter(row => row.id === mapId).length, 1);
    assert.deepEqual(new Set(host.DATA.maps.map(row => row.id)).size, host.DATA.maps.length);
    for (const name of ['area', 'spawn', 'botSpawn']) assert.deepEqual(json(map[name]), serverMap[name], name);
    const keys = game.BOXES.map(b => collisionKey([b.minx, b.maxx, b.minz, b.maxz, b.top, b.bottom]));
    assert.deepEqual(Array.from(keys).sort(), serverMap.boxes.map(collisionKey).sort());
    for (const obstacle of game.OBST.filter(o => o.vis !== false)) {
      const material = game.texFor(map, obstacle.k);
      assert.ok(material?.t && material.c, 'missing material for ' + obstacle.k);
    }
  });

  test(tree + ' Bomb play resolves the same reachable site inside each authored zone as the LAN host', () => {
    const {game, map} = client(tree);
    const serverMap = host.MAPS[mapId];
    const nav = host._t.buildNav(serverMap);
    const sites = tree === 'www' ? game.soloBombPrepareSites() : game.previewBombSites();
    assert.ok(sites);
    for (const id of ['A', 'B']) {
      const zone = map.zones.find(z => z.l === id);
      const site = sites[id];
      assert.ok(Math.abs(site.x - zone.x) <= zone.w / 2 && Math.abs(site.z - zone.z) <= zone.d / 2, id);
      assert.equal(game.NAV.reachable[site.node], 1);
    }
    const serverSites = game.SightlineModeRules.resolveBombSites(nav, serverMap.area, serverMap.bombZones);
    assert.deepEqual(json(sites), serverSites);
  });
}

test('the production world builder assembles Uptown inside the existing premium-arena budget', t => {
  const {game, map, page, folder} = client('www');
  const THREE = require(path.join(folder, 'three.min.js'));
  const context = new Proxy({
    measureText: () => ({width: 100}),
    createLinearGradient: () => ({addColorStop() {}})
  }, {get: (target, key) => target[key] ?? (() => {})});
  Object.assign(game, {
    THREE,
    document: {createElement: () => ({getContext: () => context})},
    SightlineTrainingProp:{cancel(){}},
    colorTexture: texture => texture, worldObjs: [], obstacleMeshes: [],
    scene: new THREE.Scene(), hemi: new THREE.HemisphereLight(),
    sun: new THREE.DirectionalLight(), sky: {material: {}}
  });
  vm.runInContext(readSection(page, 'function ctex(', "\nwindow.SightlineBoot.phase('scene');"), game);

  function budget(arena) {
    game.applyMapData(arena);
    game.buildWorld(arena);
    let meshes = 0, triangles = 0, shadowedPoints = 0, pointLights = 0;
    game.scene.traverse(node => {
      if (node.isMesh) {
        meshes++;
        triangles += (node.geometry.index?.count ?? node.geometry.attributes.position.count) * (node.isInstancedMesh ? node.count : 1) / 3;
      }
      if (node.isPointLight) {
        pointLights++;
        if (node.castShadow) shadowedPoints++;
      }
    });
    return {meshes, triangles, pointLights, shadowedPoints, floorSize: game.worldObjs[0].material.map.image.width};
  }

  const uptake = budget(map);
  const shipped = game.MAPS.filter(m => ['divisoria_district', 'macasandig_riverside', 'uptown_ridge', 'horror_city', 'blackwater_old_quarter'].includes(m.id)).map(budget);
  t.diagnostic(JSON.stringify({uptown: uptake, reference: shipped}));
  assert.equal(uptake.floorSize, 1024);
  assert.equal(uptake.shadowedPoints, 0);
  assert.ok(uptake.pointLights <= 1);
  assert.ok(uptake.meshes <= Math.max(...shipped.map(b => b.meshes)));
  assert.ok(uptake.triangles <= Math.max(...shipped.map(b => b.triangles)));
});

test('LAN lobby selects Uptown and publishes two authoritative Bomb sites', () => {
  host.G.mode = 'bomb';
  const player = host._t.addPlayer(null, 'Map reviewer');
  try {
    assert.equal(player.host, true);
    host._t.onMessage(player, JSON.stringify({t: 'map', id: mapId}));
    assert.equal(host.G.map, mapId);
    const map = host._t.mapData();
    const {sites, unsupportedReason} = host._t.bombStateMessage();
    assert.equal(unsupportedReason, '');
    const nav = host._t.buildNav(map);
    assert.equal(host._t.boxOverlap(map, map.spawn.x, map.spawn.z, .9), false);
    const {x0, x1, z0, z1} = map.botSpawn;
    for (const fx of [.08, .5, .92]) for (const fz of [.25, .75]) {
      const x = x0 + (x1 - x0) * fx, z = z0 + (z1 - z0) * fz;
      assert.equal(host._t.boxOverlap(map, x, z, .9), false);
      const dx = map.spawn.x - x, dz = map.spawn.z - z, distance = Math.hypot(dx, dz);
      assert.ok(host._t.wallDist(map, x, 1.6, z, dx / distance, 0, dz / distance, distance) < distance,
        'spawn-to-spawn line at standing eye height must meet solid cover');
    }
    for (const point of [...map.qaRoutes, sites.A, sites.B]) {
      const route = host._t.astar(nav, map.spawn.x, map.spawn.z, point.x, point.z, 0, point.y, 50000);
      assert.ok(route?.length, 'route to ' + (point.id || point.name));
      const end = route.at(-1);
      assert.ok(Math.hypot(end[0] - point.x, end[1] - point.z) <= 1.5, 'reachable ' + (point.id || point.name));
    }
  } finally {
    host.players.delete(player.id);
  }
});
