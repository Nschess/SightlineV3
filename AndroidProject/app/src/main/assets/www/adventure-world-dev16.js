/* DEV16 Adventure expansion. Offline, solo-only campaign layer for Ashen Kingdom.
   Builds real traversable frontier sites, persistence, small squad orders and two-man
   physical patrols on top of the existing navigation/combat systems. */
(function (root) {
  'use strict';
  var SAVE_KEY = 'sightline.adventure.world.dev16.v1';
  var map = (typeof MAPS !== 'undefined' && MAPS || []).filter(function (m) { return m.id === 'ashen_kingdom'; })[0];
  var sites = [
    { id: 'east_hamlet', name: 'East Hamlet', x: 116, z: 48, r: 19, kind: 'village' },
    { id: 'north_pass', name: 'North Pass Outpost', x: 0, z: -126, r: 18, kind: 'outpost' },
    { id: 'caravan_yard', name: 'Caravan Yard', x: 31, z: 140, r: 18, kind: 'supply camp' }
  ];
  var S = { choice: 4, state: null, ui: null, open: false, hud: null, command: 'Follow', tickAt: 0, saveAt: 0, patrolAt: 0, patrols: [], resumeWave: null, installed: false };
  function solo() { return !!(typeof R !== 'undefined' && R.adv && R.mode === 'outbreak' && !R.royale && typeof MP !== 'undefined' && !MP.on && typeof CURMAP !== 'undefined' && CURMAP && CURMAP.id === 'ashen_kingdom'); }
  function load() {
    var v = null;
    try { v = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null'); } catch (e) {}
    if (!v || v.schema !== 1) v = { schema: 1, squad: 4, locations: {}, campaign: null, player: null };
    S.choice = [0, 2, 4, 8, 12].indexOf(+v.squad) >= 0 ? +v.squad : 4;
    S.state = v; return v;
  }
  function persist() {
    if (!solo() || !S.state) return;
    var refListNow = typeof refList === 'function' ? refList() : [];
    var locs = {};
    sites.forEach(function (p) { var q = S.state.locations[p.id]; locs[p.id] = q && ['zombie', 'contested', 'cleared', 'secured'].indexOf(q.status) >= 0 ? { status: q.status, clearedAt: +q.clearedAt || 0, raidAt: +q.raidAt || 0 } : { status: 'zombie', clearedAt: 0, raidAt: 0 }; });
    var c = typeof REF !== 'undefined' ? {
      i: Math.max(0, Math.min(refListNow.length - 1, REF.i | 0)), wave: Math.max(0, REF.wave | 0), held: Math.max(0, REF.held | 0),
      waves: refListNow.map(function (r) { return (r.waves || []).slice(0, 64).map(function (n) { return Math.max(1, Math.min(120, n | 0)); }); }),
      losses: refListNow.map(function (r) { return Math.max(0, Math.min(r.garrison || 20, r._simLosses | 0)); }),
      posts: refListNow.map(function (r) { return Array.isArray(r._posts) ? r._posts.slice(0, r.garrison || 20).map(function(p){return{x:+p.x||0,y:+p.y||0,z:+p.z||0,role:String(p.role||'reserve')};}) : null; }),
      royal: (typeof kingdomGarrisonRefs === 'function' ? kingdomGarrisonRefs().filter(function(r){return r.royalGuard;}) : []).map(function(r){return{id:r.id,losses:Math.max(0,Math.min(r.garrison||10,r._simLosses|0)),posts:Array.isArray(r._posts)?r._posts.slice(0,r.garrison||10).map(function(p){return{x:+p.x||0,y:+p.y||0,z:+p.z||0,role:String(p.role||'reserve')};}):null};})
    } : null;
    var p = typeof P !== 'undefined' && Number.isFinite(P.x) && Number.isFinite(P.z) ? { x: P.x, y: P.y || 0, z: P.z, yaw: P.yaw || 0 } : S.state.player;
    S.state = { schema: 1, squad: S.choice, locations: locs, campaign: c, player: p };
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(S.state)); } catch (e) {}
  }
  function ensureData() {
    if (!S.state) load();
    sites.forEach(function (p) { if (!S.state.locations[p.id]) S.state.locations[p.id] = { status: 'zombie', clearedAt: 0, raidAt: 0 }; });
  }
  function addBox(x, z, w, d, h, k, bottom) {
    var o = { x: x, z: z, w: w, d: d, h: h, k: k || 'wall' }; if (bottom) o.bottom = bottom; map.obst.push(o);
  }
  function detail(w, h, d, color, x, y, z) { map.details.push([w, h, d, color, x, y, z]); }
  function house(x, z, w, d, roof) {
    var t = 0.38, h = 3.1, door = 1.7, seg = (w - door) / 2, f = z + d / 2, b = z - d / 2;
    addBox(x, b, w, t, h, 'wall'); addBox(x - w / 2, z, t, d, h, 'wall'); addBox(x + w / 2, z, t, d, h, 'wall');
    addBox(x - door / 2 - seg / 2, f, seg, t, h, 'wall'); addBox(x + door / 2 + seg / 2, f, seg, t, h, 'wall'); addBox(x, f, door, t, h, 'wall', 2.1);
    map.gables.push({ x: x, z: z, w: w, d: d, h: h, rise: 1.75, color: roof || '#51463a', along: 'z' });
    addBox(x + w * 0.23, z - d * 0.22, 1.2, 0.9, 0.85, 'crate');
  }
  function ruin(x, z, w, d) {
    addBox(x, z - d / 2, w, 0.38, 1.8, 'wall'); addBox(x - w / 2, z, 0.38, d * 0.7, 1.4, 'wall'); addBox(x + w / 2, z + 1, 0.38, d * 0.45, 1.25, 'wall');
    detail(1.1, 0.55, 1.0, '#40382d', x + 1, 0.28, z - 1);
  }
  function distanceSegment(x, z, a, b) { var dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(x - (a[0] + dx * t), z - (a[1] + dz * t)); }
  function addFrontier() {
    if (!map || map._dev16Frontier) return;
    map._dev16Frontier = true; map.area = { x0: -145, x1: 140, z0: -145, z1: 165 };
    map.expansion = map.expansion || { schema: 1, regions: [] }; map.expansion.active = true;
    map.expansion.note = 'DEV16 playable region: 285 m × 310 m. The original realm remains intact; three connected frontier sites extend the east, north and south roads.';
    var regions = map.expansion.regions || (map.expansion.regions = []);
    regions.forEach(function (r) { if (r.id === 'north_pass' || r.id === 'east_hamlet_road' || r.id === 'south_caravan_road') r.active = true; });
    map.expansion.regions.push(
      { id: 'dev16_east_hamlet', name: 'East Hamlet', active: true, connector: { x: 85, z: 38, dir: 'e', width: 10, road: [[72, 38], [130, 38]] } },
      { id: 'dev16_north_outpost', name: 'North Pass Outpost', active: true, connector: { x: 0, z: -100, dir: 'n', width: 10, road: [[0, -96], [0, -138]] } },
      { id: 'dev16_caravan_yard', name: 'Caravan Yard', active: true, connector: { x: 0, z: 100, dir: 's', width: 11, road: [[0, 98], [8, 122], [31, 140]] } }
    );
    map.callouts = map.callouts || [];
    sites.forEach(function (p) { map.callouts.push({ t: p.name.toUpperCase(), x: p.x, z: p.z }); });
    map.advLocations = sites.map(function (p) { return { id: p.id, name: p.name, x: p.x, z: p.z, r: p.r, kind: p.kind }; });
    // The connectors are painted on the existing ground. Buildings and trees are real collision/nav geometry.
    house(109, 48, 9, 7, '#51463a'); house(123, 49, 8, 6, '#454b4b'); house(111, 61, 8, 6, '#51463a'); ruin(126, 62, 7, 6);
    addBox(118, 57, 2.2, 2.2, 0.9, 'rock');
    house(-10, -127, 9, 7, '#49473e'); addBox(10, -135, 5, 4, 2.5, 'wood'); ruin(13, -121, 7, 6);
    addBox(-7, -140, 3, 3, 1.4, 'crate'); detail(2, 1.1, 2, '#b99a45', -7, 2.5, -140);
    house(34, 142, 10, 7, '#51463a'); addBox(21, 151, 5, 3.4, 2.8, 'wood'); addBox(41, 154, 4, 3, 2.1, 'crate');
    [[26, 132], [39, 132], [26, 154], [43, 143]].forEach(function (p, i) { detail(3.4, 0.5, 0.6, i % 2 ? '#766038' : '#5f7235', p[0], 0.25, p[1]); });
    // Seeded frontier copses stay clear of roads, buildings, and settlement approaches.
    var seed = 220216; function rand() { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }
    var roads = [[[72, 38], [130, 38]], [[0, -98], [0, -140]], [[0, 100], [8, 122], [31, 140]]], count = 0, tries = 0;
    while (count < 92 && tries++ < 5000) {
      var x = 88 + rand() * 45, z = -140 + rand() * 295;
      if (x > 99 && x < 132 && z > 34 && z < 70 || x > 17 && x < 48 && z > 126 && z < 160 || x > -18 && x < 18 && z > -143 && z < -110) continue;
      if (roads.some(function (rd) { for (var q = 0; q < rd.length - 1; q++) if (distanceSegment(x, z, rd[q], rd[q + 1]) < 6) return true; return false; })) continue;
      if (sites.some(function (p) { return Math.hypot(x - p.x, z - p.z) < p.r + 4; })) continue;
      var s = 0.85 + rand() * 0.45, color = ['#29402c', '#334b2d', '#3c512d', '#344a36'][(rand() * 4) | 0];
      addBox(x, z, 0.85, 0.85, 12, 'bark'); detail(5.7 * s, 2.3, 5.7 * s, color, x, 8.7, z); detail(4.1 * s, 2.0, 4.1 * s, color, x, 10.9, z); detail(2.5 * s, 1.6, 2.5 * s, '#405638', x, 12.7, z); count++;
    }
    var locNests = [
      { x: 101, z: 53, n: 7 }, { x: 130, z: 55, n: 6 }, { x: 115, z: 75, n: 5 },
      { x: -23, z: -127, n: 7 }, { x: 22, z: -128, n: 6 }, { x: -15, z: -108, n: 5 },
      { x: 48, z: 138, n: 7 }, { x: 20, z: 160, n: 6 }, { x: 48, z: 158, n: 5 }
    ];
    map.advNests = locNests.concat(map.advNests || []); map.advLoot = (map.advLoot || []).concat([[116, 48], [0, -126], [31, 140]]);
    var oldPaint = map.paint;
    map.paint = function (g, a) {
      if (oldPaint) oldPaint(g, a);
      g.save(); g.lineCap = 'round'; g.lineJoin = 'round';
      roads.forEach(function (rd) { [[7, '#443a2b'], [4.8, '#635039'], [1.4, '#746044']].forEach(function (st) { g.strokeStyle = st[1]; g.lineWidth = st[0]; g.beginPath(); g.moveTo(rd[0][0], rd[0][1]); for (var q = 1; q < rd.length; q++) g.lineTo(rd[q][0], rd[q][1]); g.stroke(); }); });
      g.fillStyle = 'rgba(92,75,52,.36)'; g.fillRect(98, 38, 34, 34); g.fillRect(-18, -142, 36, 31); g.fillRect(18, 126, 33, 34); g.restore();
    };
    map.desc = 'Ashen Kingdom is a plague realm with three fortified refuges, a river, old village roads and the playable DEV16 frontier: East Hamlet, North Pass Outpost and Caravan Yard. Roads connect the expanded sites through forests and abandoned ground.';
    map.tag = '285 m × 310 m traversable Adventure region · three castles · frontier sites';
    map.notes = (map.notes || []).concat([['Frontier roads', 'Follow the eastern road to East Hamlet, the northern pass to the abandoned outpost, or the southern caravan road. Each site has an infected population, real supply cache and persistent control state.'], ['Open world scale', 'This DEV16 package expands the traversable region to 285 m × 310 m. The 3 km target and true terrain streaming remain future work.']]);
  }
  function locationStatus(id) { ensureData(); return S.state.locations[id] || (S.state.locations[id] = { status: 'zombie', clearedAt: 0, raidAt: 0 }); }
  function siteLiving(p) { return typeof bots === 'undefined' ? [] : bots.filter(function (z) { return z && z.alive && z.zombie && Math.hypot(z.x - p.x, z.z - p.z) < p.r + 2; }); }
  function humanNear(p) { return typeof P !== 'undefined' && P.alive && Math.hypot(P.x - p.x, P.z - p.z) < p.r + 10 || typeof mates !== 'undefined' && mates.some(function (u) { return u.alive && Math.hypot(u.x - p.x, u.z - p.z) < p.r + 10; }); }
  function secureSite(p, status) {
    var q = locationStatus(p.id); if (q.status === 'secured') return;
    q.status = status; q.clearedAt = (typeof OB !== 'undefined' ? OB.t : 0); q.raidAt = q.clearedAt + 120;
    if (status === 'secured') {
      var id = SightlineNav.nearest(NAV, p.x, 0, p.z); if (id >= 0 && typeof royMakeCrate === 'function') royMakeCrate(NAV.nodes[id]);
      if (typeof showMsg === 'function') showMsg('SECTOR SECURED · ' + p.name.toUpperCase(), 'The road is safer. A supply cache is available here; the settlement state is saved.', 3400);
      persist();
    }
  }
  function cleanSavedSites() {
    sites.forEach(function (p) {
      if (locationStatus(p.id).status !== 'secured' || typeof bots === 'undefined') return;
      bots.forEach(function (z) { if (z && z.alive && z.zombie && Math.hypot(z.x - p.x, z.z - p.z) < p.r + 2) { z.alive = false; z.hp = 0; z.g.visible = false; if (z.g.parent) scene.remove(z.g); } });
    });
  }
  function bestReachable(x, y, z, offsets) {
    var start = SightlineNav.nearest(NAV, x, y || 0, z); if (start < 0) return window.SightlineAdventureWorldDev17 ? window.SightlineAdventureWorldDev17.longGoal(x, y || 0, z) : null;
    var n = NAV.nodes[start], candidates = [{ x: n.x, y: n.y || 0, z: n.z }];
    (offsets || []).forEach(function (o) { var id = SightlineNav.nearest(NAV, x + o[0], y || 0, z + o[1]); if (id >= 0 && (!NAV.reachable || NAV.reachable[id])) { var p = NAV.nodes[id]; if (!candidates.some(function (c) { return Math.hypot(c.x - p.x, c.z - p.z) < 1.5; })) candidates.push({ x: p.x, y: p.y || 0, z: p.z }); } });
    for (var i = 0; i < candidates.length; i++) if (SightlineNav.path(NAV, x, y || 0, z, candidates[i].x, candidates[i].y, candidates[i].z)) return candidates[i];
    return null;
  }
  function chooseSite(source) {
    var options = sites.filter(function (p) { return locationStatus(p.id).status !== 'secured'; });
    options.sort(function (a, b) { return Math.hypot(a.x - source.x, a.z - source.z) - Math.hypot(b.x - source.x, b.z - source.z); });
    for (var i = 0; i < options.length; i++) {
      var p = options[i], blocked = false;
      (source._armyUnits || []).forEach(function (u) { if (u.alive && u.expeditionOrder && u.expeditionOrder.state !== 'done') blocked = true; });
      if (blocked) return null;
      var goals = bestReachable(p.x, 0, p.z, [[4, 0], [-4, 0], [0, 4], [0, -4]]);
      if (goals) return { site: p, goal: goals };
    }
    return null;
  }
  function dispatchPatrol() {
    if (S.patrols.some(function (e) { return e.state !== 'complete' && e.state !== 'failed'; })) return false;
    var refs = refList(), candidates = refs.slice().sort(function (a, b) { return Math.hypot(a.x - P.x, a.z - P.z) - Math.hypot(b.x - P.x, b.z - P.z); });
    for (var i = 0; i < candidates.length; i++) {
      var ref = candidates[i]; if (ref._fallen || ref._command && ref._command.state !== 'holding') continue;
      if (!ref._armyUnits || !ref._armyUnits.length) refSpawnGarrison(ref);
      if (ref._armyUnits.filter(function (u) { return u.alive && u.garrison && u.garrisonRef === ref && !u.supportState; }).length < 20) continue;
      if (bots.some(function (z) { return z.alive && z.zombie && !z.dormant && Math.hypot(z.x - ref.x, z.z - ref.z) < ref.r + 55; })) continue;
      var picked = chooseSite(ref); if (!picked) continue;
      var reserves = ref._armyUnits.filter(function (u) { return u.alive && u.garrison && u.garrisonRef === ref && u.garrisonRole === 'reserve' && !u.supportState && !u._backupOrder; });
      if (reserves.length < 2) continue;
      var squad = reserves.slice(0, 2), second = null;
      [[8, 0], [0, 8], [-8, 0], [0, -8], [7, 7], [-7, 7], [7, -7], [-7, -7]].some(function (o) {
        var candidate = bestReachable(picked.site.x + o[0], 0, picked.site.z + o[1], [[0, 0], [2, 2], [-2, 2]]);
        if (candidate && Math.hypot(picked.goal.x - candidate.x, picked.goal.z - candidate.z) >= 1.5) { second = candidate; return true; }
        return false;
      });
      var goals = [picked.goal, second]; if (!goals[1]) continue;
      var mission = { id: 'DEV16-' + Date.now(), site: picked.site, source: ref, units: squad, state: 'enroute', created: OB.t, clearFor: 0, lastCheck: 0 };
      squad.forEach(function (u, j) {
        u.homePost = u.post || u.homePost; u.supportSource = ref; u.supportTarget = picked.site; u.supportState = 'enroute'; u.expeditionOrder = { state: 'expedition', goal: goals[j], mission: mission };
        u.squadGoal = goals[j]; u.path = null; u.pathT = 0; u.pathRetryAt = 0; u.dirT = 0; u.g.visible = true; u.garrisonDistant = false; u._dev16LastX = u.x; u._dev16LastZ = u.z; u._dev16Stuck = 0;
      });
      ref._dev16Patrol = mission; S.patrols.push(mission); units = mates.concat(bots); rebuildTargets();
      if (typeof showMsg === 'function') showMsg('PATROL DEPLOYED', ref.name + ' sent two real defenders to ' + picked.site.name + '. The home garrison retains 18 soldiers.', 3000);
      persist(); return true;
    }
    return false;
  }
  function rerouteUnit(u, mission) {
    var home = mission.state === 'returning', p = home ? (u.homePost || u.post) : mission.site, r = home ? 12 : p.r;
    var offsets = [[4, 0], [-4, 0], [0, 4], [0, -4], [7, 7], [-7, 7], [7, -7], [-7, -7], [r * .55, 0], [-r * .55, 0], [0, r * .55], [0, -r * .55]];
    for (var i = 0; i < offsets.length; i++) { var goal = bestReachable(p.x + offsets[i][0], p.y || 0, p.z + offsets[i][1], [[0, 0], [2, 2], [-2, 2]]); if (goal && SightlineNav.path(NAV, u.x, u.y || 0, u.z, goal.x, goal.y, goal.z)) { u.expeditionOrder.goal = goal; u.squadGoal = goal; u.path = null; u.pathT = 0; u.pathRetryAt = 0; u.navNoPathT = 0; u._dev16Stuck = 0; return true; } }
    return false;
  }
  function finishPatrol(mission, success) {
    mission.state = success ? 'returning' : 'returning'; mission.finishedAt = OB.t;
    mission.units.forEach(function (u) { if (!u.alive) return; var home = u.homePost || u.post; u.supportState = 'returning'; u.expeditionOrder = { state: 'expedition', goal: home, mission: mission }; u.squadGoal = home; u.path = null; u.pathT = 0; u.pathRetryAt = 0; u.dirT = 0; u._dev16Stuck = 0; });
    if (success && locationStatus(mission.site.id).status !== 'secured') secureSite(mission.site, 'secured');
  }
  function patrolTick() {
    var now = OB.t;
    S.patrols = S.patrols.filter(function (m) { return m.units.some(function (u) { return u.alive; }) || m.state === 'complete'; });
    S.patrols.forEach(function (m) {
      if (now - m.lastCheck < 1.2) return; var dt = Math.min(2, now - (m.lastCheck || now)); m.lastCheck = now;
      var live = m.units.filter(function (u) { return u.alive; }); if (!live.length) { m.state = 'failed'; return; }
      live.forEach(function (u) {
        var dx = u.x - (u._dev16LastX || u.x), dz = u.z - (u._dev16LastZ || u.z), d = Math.hypot(dx, dz), goal = u.expeditionOrder && u.expeditionOrder.goal;
        u._dev16Stuck = goal && Math.hypot(u.x - goal.x, u.z - goal.z) > 3 && d < 0.45 ? (u._dev16Stuck || 0) + dt : Math.max(0, (u._dev16Stuck || 0) - dt * 2);
        u._dev16LastX = u.x; u._dev16LastZ = u.z;
        if ((u._dev16Stuck > 2.4 || (u.navNoPathT || 0) > 1.1) && !rerouteUnit(u, m)) { m.state = 'failed'; }
      });
      if (m.state === 'failed') { finishPatrol(m, false); return; }
      if (m.state === 'enroute' && live.every(function (u) { return Math.hypot(u.x - m.site.x, u.z - m.site.z) < m.site.r + 4; })) { m.state = 'clearing'; advNoise(m.site.x, m.site.z, m.site.r + 15); }
      if (m.state === 'clearing') {
        var threats = siteLiving(m.site).length;
        if (!threats) m.clearFor += dt; else m.clearFor = 0;
        if (m.clearFor > 4) finishPatrol(m, true);
      } else if (m.state === 'returning' && live.every(function (u) { var h = u.homePost || u.post; return h && Math.hypot(u.x - h.x, u.z - h.z) < 3.5 && Math.abs((u.y || 0) - (h.y || 0)) < 2.5; })) {
        live.forEach(function (u) { u.supportState = null; u.supportTarget = null; u.expeditionOrder = null; u.squadGoal = u.post; u.path = null; u.pathT = 0; u.pathRetryAt = 0; u.garrisonDistant = !m.source._physical; });
        m.state = 'complete'; m.units.forEach(function (u) { if (u.alive) u._dev16LastMission = m.site.name; }); persist();
      }
    });
  }
  function territoryTick() {
    sites.forEach(function (p) {
      var q = locationStatus(p.id), z = siteLiving(p), awake = z.filter(function (u) { return !u.dormant; }).length;
      if (q.status === 'secured') {
        if (awake > 0) { q.status = 'contested'; q.raidAt = OB.t + 120; persist(); }
        else if (OB.t > q.raidAt && Math.hypot(P.x - p.x, P.z - p.z) < 145 && Math.hypot(P.x - p.x, P.z - p.z) > 42 && z.length === 0 && OB.t > (q.clearedAt || 0) + 120) {
          var count = 0, baseAng = Math.atan2(P.z - p.z, P.x - p.x);
          for (var n = 0; n < 4; n++) { var a = baseAng + (n - 1.5) * 0.38, spawn = bestReachable(p.x + Math.cos(a) * (p.r + 16), 0, p.z + Math.sin(a) * (p.r + 16), [[5, 0], [-5, 0], [0, 5], [0, -5]]); if (!spawn || Math.hypot(spawn.x - P.x, spawn.z - P.z) < 38 || losClear(P.x, P.y + 1.5, P.z, spawn.x, spawn.y + 1.2, spawn.z)) continue; var b = makeZombie(spawn.x, spawn.z, n === 0 ? 'sprinter' : 'walker', REF.wave + 1, spawn.y); b.dormant = true; b.lying = n > 1; b.wakeSource = null; b.wakeAt = OB.t + 3 + n * 1.4; advSleepPose(b); count++; }
          if (count) { q.status = 'contested'; q.raidAt = OB.t + 120; q.clearedAt = OB.t; }
        }
        return;
      }
      if (z.length && awake) { if (q.status !== 'contested') q.status = 'contested'; return; }
      if (!z.length && humanNear(p)) secureSite(p, 'secured');
      else if (!z.length && q.status !== 'cleared') { q.status = 'cleared'; q.clearedAt = OB.t; }
      else if (z.length && q.status === 'cleared') q.status = 'zombie';
    });
  }
  function renderLocationLine() {
    if (!S.hud || !S.hud.isConnected) return;
    var nearest = sites.slice().sort(function (a, b) { return Math.hypot(a.x - P.x, a.z - P.z) - Math.hypot(b.x - P.x, b.z - P.z); })[0], q = locationStatus(nearest.id);
    S.hud.textContent = 'PATROL ' + S.patrols.filter(function (m) { return m.state !== 'complete' && m.state !== 'failed'; }).length + ' active · ' + nearest.name.toUpperCase() + ' ' + Math.round(Math.hypot(nearest.x - P.x, nearest.z - P.z)) + ' m · ' + q.status.toUpperCase() + ' · Squad ' + S.choice;
  }
  function ensureHud() {
    if (S.ui && S.ui.isConnected) return;
    if (!document.body || typeof el === 'undefined' || !el.hud) return;
    var box = document.createElement('div'); box.setAttribute('data-dev16-squad', '1');
    box.style.cssText = 'position:absolute;left:12px;top:246px;z-index:7;max-width:min(330px,72vw);pointer-events:auto;font:600 10px/1.35 system-ui,sans-serif;color:#eef6ed;text-shadow:0 1px 2px #000';
    var toggle = document.createElement('button'); toggle.type = 'button'; toggle.textContent = 'SQUAD ▸'; toggle.style.cssText = 'padding:6px 9px;border:1px solid rgba(125,255,176,.7);border-radius:5px;background:rgba(8,18,13,.82);color:#dfffe9;font:800 11px system-ui;pointer-events:auto';
    var row = document.createElement('div'); row.style.cssText = 'display:none;gap:4px;flex-wrap:wrap;margin-top:4px;padding:5px;background:rgba(8,18,13,.78);border:1px solid rgba(125,255,176,.35);border-radius:5px';
    ['Follow', 'Hold', 'Defend', 'Attack', 'Return'].forEach(function (name) { var b = document.createElement('button'); b.type = 'button'; b.textContent = name.toUpperCase(); b.setAttribute('data-dev16-command', name.toLowerCase()); b.style.cssText = 'padding:5px 7px;border:1px solid rgba(210,230,215,.45);border-radius:4px;background:rgba(20,34,26,.92);color:#edf8ee;font:700 9px system-ui;pointer-events:auto'; row.appendChild(b); });
    var info = document.createElement('div'); info.style.cssText = 'margin-top:4px;padding:4px 7px;max-width:310px;background:rgba(6,14,12,.72);border-radius:4px;letter-spacing:.025em';
    toggle.addEventListener('click', function () { S.open = !S.open; row.style.display = S.open ? 'flex' : 'none'; toggle.textContent = S.open ? 'SQUAD ▾' : 'SQUAD ▸'; });
    row.addEventListener('click', function (e) { var b = e.target.closest && e.target.closest('[data-dev16-command]'); if (b) command(b.getAttribute('data-dev16-command')); });
    box.appendChild(toggle); box.appendChild(row); box.appendChild(info); el.hud.appendChild(box); S.ui = box; S.hud = info;
  }
  function formationGoals(cmd) {
    var list = mates.filter(function (u) { return u.alive && u._dev16Member; }), used = [];
    list.forEach(function (u, i) {
      var wish, node;
      if (cmd === 'hold') { var id = SightlineNav.nearest(NAV, u.x, u.y || 0, u.z); node = id >= 0 ? NAV.nodes[id] : null; }
      else { var angle = (i / Math.max(1, list.length)) * Math.PI * 2, rad = cmd === 'defend' ? 4.5 : 3.2; wish = { x: P.x + Math.cos(angle) * rad, y: P.y || 0, z: P.z + Math.sin(angle) * rad }; node = SightlineNav.formation(NAV, wish, P, used) || localSquadNode(wish.x, wish.y, wish.z); }
      if (node) { used.push(node); u._dev16Order = { state: cmd, goal: { x: node.x, y: node.y || 0, z: node.z }, faceYaw: Math.atan2(-(P.x - node.x), -(P.z - node.z)) }; u.squadGoal = u._dev16Order.goal; u.role = 'secure'; u.path = null; u.pathT = 0; u.pathRetryAt = 0; }
    });
  }
  function command(cmd) {
    if (!solo() || !P.alive) return;
    var list = mates.filter(function (u) { return u.alive && u._dev16Member; }); if (!list.length) { showMsg('NO EXPEDITION SQUAD', 'Choose at least two allies before deploying.', 2000); return; }
    S.command = cmd.charAt(0).toUpperCase() + cmd.slice(1);
    if (cmd === 'follow') list.forEach(function (u) { u._dev16Order = null; u.squadGoal = null; u.role = 'protect'; u.path = null; u.pathT = 0; });
    else if (cmd === 'hold' || cmd === 'defend') formationGoals(cmd);
    else if (cmd === 'attack') list.forEach(function (u) { u._dev16Order = { state: 'attack', goal: null }; u.squadGoal = null; u.role = 'secure'; u.path = null; u.pathT = 0; });
    else if (cmd === 'return') {
      var ref = refList().slice().sort(function (a, b) { return Math.hypot(a.x - P.x, a.z - P.z) - Math.hypot(b.x - P.x, b.z - P.z); })[0], ok = 0;
      list.forEach(function (u) { var goal = bestReachable(ref.gate.x, 0, ref.gate.z, [[0, 5], [4, 0], [-4, 0], [0, -5]]); if (!goal || !SightlineNav.path(NAV, u.x, u.y || 0, u.z, goal.x, goal.y, goal.z)) return; u._dev16Order = { state: 'return', goal: goal, ref: ref }; u.squadGoal = goal; u.role = 'secure'; u.path = null; u.pathT = 0; ok++; });
      if (!ok) { S.command = 'Follow'; showMsg('ROUTE BLOCKED', 'The squad cannot find a safe route to the nearest castle.', 2400); }
    }
    nextSquadT = 0; showMsg('SQUAD ORDER · ' + S.command.toUpperCase(), list.length + ' expedition soldiers received your order.', 1900);
  }
  function orderTick() {
    mates.forEach(function (u) {
      var o = u._dev16Order; if (!u.alive || !o) return;
      if (o.state === 'attack' && OB.t >= (u._dev16ScanAt || 0)) {
        u._dev16ScanAt = OB.t + 1.0; var target = null, bd = 58;
        bots.forEach(function (z) { var d = Math.hypot(z.x - u.x, z.z - u.z); if (z.alive && z.zombie && !z.dormant && d < bd && Math.abs((z.y || 0) - (u.y || 0)) < 5) { bd = d; target = z; } });
        if (target) { if (!o.goal || Math.hypot(o.goal.x - target.x, o.goal.z - target.z) > 3) { o.goal = { x: target.x, y: target.y || 0, z: target.z }; u.squadGoal = o.goal; u.path = null; u.pathT = 0; } }
        else { o.goal = null; u.squadGoal = null; }
      }
      if (o.state === 'return' && o.ref && Math.hypot(u.x - o.goal.x, u.z - o.goal.z) < 3.2) { o.state = 'hold'; o.faceYaw = Math.atan2(-(o.ref.x - u.x), -(o.ref.z - u.z)); S.command = 'Return'; }
    });
  }
  function tick(dt) {
    if (!solo() || state !== 'live') return;
    ensureData(); ensureHud(); S.tickAt -= dt; S.saveAt -= dt; S.patrolAt -= dt;
    if (S.tickAt <= 0) { S.tickAt = 0.85; territoryTick(); patrolTick(); orderTick(); renderLocationLine(); }
    if (S.patrolAt <= 0) { S.patrolAt = 20; dispatchPatrol(); }
    if (S.saveAt <= 0) { S.saveAt = 15; persist(); }
  }
  function selectSquad(n) { S.choice = [0, 2, 4, 8, 12].indexOf(+n) >= 0 ? +n : 4; if (S.state) S.state.squad = S.choice; persist(); if (typeof renderPlay === 'function') renderPlay(); }
  function renderSquadChoice() {
    if (typeof document === 'undefined') return;
    var host = document.querySelector('#pl-sum'); if (!host || !soloModeSelected() || host.querySelector('[data-dev16-choice="1"]')) return;
    var row = document.createElement('div'); row.className = 'pl-row'; row.style.gridColumn = '1/-1';
    row.setAttribute('data-dev16-choice', '1');
    row.innerHTML = '<span class="k">Expedition squad</span><div class="vv" style="display:flex;gap:4px;flex-wrap:wrap">' + [0, 2, 4, 8, 12].map(function (n) { return '<button type="button" data-dev16-size="' + n + '" aria-pressed="' + (S.choice === n) + '" style="padding:5px 8px;border:1px solid ' + (S.choice === n ? '#7dffb0' : 'rgba(241,234,210,.3)') + ';border-radius:4px;background:' + (S.choice === n ? 'rgba(30,76,48,.75)' : 'rgba(15,22,18,.55)') + ';color:#eff8eb;font:700 10px system-ui"' + (!canPick() ? ' disabled' : '') + '>' + (n ? n + ' SOLDIERS' : 'SOLO') + '</button>'; }).join('') + '</div><span class="small" style="grid-column:1/-1">Choose before deployment. The three castle garrisons stay assigned to their home defenses.</span>';
    host.appendChild(row);
  }
  function soloModeSelected() { return typeof R !== 'undefined' && R.mode === 'outbreak' && R.adv && !R.royale && !MP.on; }
  function restore() {
    if (!solo()) return;
    ensureData(); var saved = S.state, camp = saved.campaign, refs = refList();
    if (camp && Array.isArray(camp.waves)) refs.forEach(function (r, i) { if (Array.isArray(camp.waves[i]) && camp.waves[i].length) r.waves = camp.waves[i].slice(0, 64); if (camp.losses && Number.isFinite(camp.losses[i])) r._simLosses = Math.max(0, Math.min(r.garrison, camp.losses[i] | 0)); if(camp.posts&&Array.isArray(camp.posts[i])){var ps=camp.posts[i].filter(function(p){return p&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&Number.isFinite(p.z)&&r.box&&p.x>=r.box[0]-2&&p.x<=r.box[2]+2&&p.z>=r.box[1]-2&&p.z<=r.box[3]+2;});if(ps.length>=r.garrison)r._posts=ps.slice(0,r.garrison);} });
    if(camp&&Array.isArray(camp.royal)&&typeof kingdomGarrisonRefs==='function'){
      var royal=kingdomGarrisonRefs().filter(function(r){return r.royalGuard;});
      royal.forEach(function(r){var saved=camp.royal.filter(function(q){return q&&q.id===r.id;})[0];if(!saved)return;r._simLosses=Math.max(0,Math.min(r.garrison,saved.losses|0));if(Array.isArray(saved.posts)){var ps=saved.posts.filter(function(p){return p&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&Number.isFinite(p.z)&&r.box&&p.x>=r.box[0]-2&&p.x<=r.box[2]+2&&p.z>=r.box[1]-2&&p.z<=r.box[3]+2;});if(ps.length>=r.garrison)r._posts=ps.slice(0,r.garrison);}});
    }
    if (camp) { REF.i = Math.max(0, Math.min(refs.length - 1, camp.i | 0)); REF.wave = Math.max(0, camp.wave | 0); REF.held = Math.max(0, camp.held | 0); S.resumeWave = REF.wave; var ref = refs[REF.i]; if (ref) refMoveBeacon(ref); }
    if (saved.player && Number.isFinite(saved.player.x) && Number.isFinite(saved.player.z)) {
      if (window.SightlineAdventureWorldDev17) window.SightlineAdventureWorldDev17.activateNavigation(saved.player.x, saved.player.z);
      var id = SightlineNav.nearest(NAV, saved.player.x, saved.player.y || 0, saved.player.z);
      if (id >= 0 && (!NAV.reachable || NAV.reachable[id])) { var n = NAV.nodes[id]; P.x = n.x; P.z = n.z; P.y = n.y || 0; P.yaw = Number.isFinite(saved.player.yaw) ? saved.player.yaw : 0; P.vx = P.vz = P.vy = 0; }
    }
    cleanSavedSites();
    mates.forEach(function (u, i) { if (!u.garrison && u.side === 'ally') u._dev16Member = i < S.choice; });
    renderSquadChoice();
  }
  function resetNewCampaign() { if (!map) return; map.advRefuges.forEach(function (r) { r.waves = (r._dev16BaseWaves || r.waves).slice(); }); }
  function install() {
    if (S.installed || !map) return; S.installed = true; load(); addFrontier(); map.advRefuges.forEach(function (r) { if (!r._dev16BaseWaves) r._dev16BaseWaves = r.waves.slice(); });
    if (typeof CURMAP !== 'undefined' && CURMAP.id === map.id) { applyMapData(map); buildWorld(map); if (typeof renderMapInfo === 'function') renderMapInfo(); }
    if (typeof renderPlay === 'function') { var oldRenderPlay = renderPlay; renderPlay = function () { oldRenderPlay(); renderSquadChoice(); }; }
    var chooser = document.querySelector('#pl-sum'); if (chooser) chooser.addEventListener('click', function (e) { var b = e.target.closest && e.target.closest('[data-dev16-size]'); if (b && !b.disabled) selectSquad(b.getAttribute('data-dev16-size')); });
    var begin = beginRound; beginRound = function () {
      var adv = soloModeSelected(), oldMates = R.mates;
      if (adv) { resetNewCampaign(); R.mates = S.choice ? S.choice : -1; }
      begin(); if (adv) { R.mates = oldMates; restore(); S.patrolAt = 24; showMsg('ASHEN KINGDOM · OPEN ADVENTURE', 'Three castles, three frontier sites, real patrols and persistent territory. The siege continues after every held wave.', 4600); }
    };
    var advStartFn = advStart; advStart = function () { advStartFn(); cleanSavedSites(); };
    var oldMovement = advMovementOrder; advMovementOrder = function (u) { var active = oldMovement(u); if (active) return active; return u && u.expeditionOrder && u.expeditionOrder.goal ? u.expeditionOrder : u && u._dev16Order && u._dev16Order.goal ? u._dev16Order : null; };
    var oldAdvTick = adventureTick; adventureTick = function (dt) { oldAdvTick(dt); tick(dt); };
    var oldStartWave = refStartWave; refStartWave = function (ref) { if (S.resumeWave !== null && ref === refList()[REF.i]) { REF.wave = S.resumeWave; S.resumeWave = null; } oldStartWave(ref); };
    var oldEndRound = endRound; endRound = function (won, why) {
      if (solo() && state === 'live' && /Dawn\s*[·:]/.test(String(why || '')) && REF.state === 'assault') {
        var ref = refList()[REF.i], last = ref && ref.waves[ref.waves.length - 1] || 32;
        if (ref && !ref.fall && ref === refList()[refList().length - 1]) {
          ref.waves.push(Math.min(96, Math.ceil(last * 1.2) + 4)); REF.state = 'rest'; REF.t = 34; REF.waveT = 0; refReplaceCasualties(ref); recallRefSupport(ref);
          S.command = 'Follow'; showMsg('THE SIEGE CONTINUES', ref.name + ' holds. A stronger assault will arrive after the resupply interval.', 3600); persist(); return;
        }
      }
      oldEndRound(won, why);
    };
    var renderMenuFn = renderMenu; renderMenu = function (keep) { renderMenuFn(keep); renderSquadChoice(); };
    if (document.body) { document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') persist(); }); root.addEventListener('pagehide', persist); root.addEventListener('beforeunload', persist); }
    if (typeof renderMenu === 'function') renderMenu(false);
  }
  ensureData(); addFrontier();
  root.SightlineAdventureDev16 = { install: install, tick: tick, dispatchPatrol: dispatchPatrol, command: command, selectSquad: selectSquad, persist: persist, restore: restore, expand: addFrontier, state: function () { return S.state; }, choice: function () { return S.choice; }, sites: sites };
  if (root.document) install();
})(window);
