'use strict';

const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');

const root = path.resolve(__dirname, '..');
const assets = path.join(root, 'AndroidProject/app/src/main/assets');
const pages = ['www','phone-host'].map(tree => fs.readFileSync(path.join(assets,tree,'index.html'),'utf8'));
const sha = data => crypto.createHash('sha256').update(data).digest('hex');
const hashObject = obj => sha(JSON.stringify(obj));

const oldPageHashes = {
  offline: 'b94cfb7899e5f7a2f479b4fc869d49f68aa5119b78a4c5b88f1cec4dcafaa9c3',
  phone: '23515a0457f9ce3380428de47873327549d507599ed79c4defc6669452f094f1'
};
const prechangePageHashes = {
  offline: '2f053f9ad365457222b2588cf652b491386ed79ec7255b709be024b93f396a71',
  phone: 'b3a7a7d9ef1d977d24ef0b0514fb97cf85d409eac2b409ac104b035f21654a9c'
};
const rejectedGenerators = [
  'MAP_WORLD_EDGE_PROFILES', 'buildMapWorldBeyond(', 'addWorldEdgeCollider(',
  'addBatchMesh(', 'buildBoundaryClosure(', 'buildApproach(', 'function noise(',
  'buildCourtyardUrbanWorld(', 'buildMapStructuralGeometry(',
  'buildPlayableFacadeDetails(', 'addOrganicHorizon()'
];

function sliceBetween(source, start, end) {
  const from = source.indexOf(start);
  assert.notEqual(from, -1, `missing source marker: ${start}`);
  const to = source.indexOf(end, from + start.length);
  assert.ok(to > from, `missing source end marker: ${end}`);
  return source.slice(from, to);
}

// The retained Git migration has 19 maps. Stage 10 also includes Adventure
// and Uptown. These digests come from those immutable trees, independently
// of the files under test. Check the full evaluated maps including art fields.
const baseline = {
  "migration": {
    "commit": "77fa265a9ab96c9429011c437da5ee980c51e575",
    "gameplay": "89b0911168c7c31b75d440c96a71d3034c841bf8dc6d45fac98ded18b1ace4fc"
  },
  "stage10": {
    "commit": "01c1711e36674d247c96820fd18af179d1a951d7",
    "allMaps": "6d9f737bb30a08612755a968a297e7d8cfd11c14823acc839c920b83e89e086f",
    "courtyard": "c3952e350713e7ecc3ff504566e0c1a651030c9c5bb638db494234003195f56f",
    "renderer": "8215a0a0dc31f62a59e66970a357f83fdc461f128bdfd8ef27d50ce529069732"
  },
  "consolidation": {
    "commit": "c6e50adba784b67cae2a76b0e2ba9dc7d6ce9860",
    "mapSource": "c983cdf1306efb0fdc4e63ca855a613691a44ebd801c008ef263da639f97dbd2",
    "renderer": "34d72259146e95dde3b636b38c9fe8570fad8a220870fff836190d543abfa92b",
    "otherCode": [
      "5b067892c5ce0a9ac7836936badb6050e339b37a43f05dd8412b14dfd76e0ca2",
      "cabdaf879623e0331b1ca8ed2d40d11efc04304b1b595d1b88e83f23d5e55e79"
    ],
    "pages": [
      "a115ecab9d485e65f72cb225ae5ab2743e5c9878b22b116ae77f57dd687e042c",
      "fdff2b4c92060de1a052153d53c3178dc8b33cd802e905a9189e59862b4a17ea"
    ]
  },
  "ids": [
    "courtyard",
    "dune",
    "foundry",
    "oldtown",
    "yard",
    "saltpan",
    "kagay",
    "divisoria",
    "cathedral",
    "gorge",
    "overpass",
    "bridge",
    "park",
    "divisoria_district",
    "macasandig_riverside",
    "uptown_ridge",
    "horror_city",
    "blackwater_old_quarter",
    "meridian_labyrinth",
    "ashen_kingdom",
    "cdo_uptown_district"
  ]
};

function extract(page) {
  const config = sliceBetween(page,'var MAPS = [','\nvar DEFTEX =');
  const renderer = sliceBetween(page,'function mkTex(','function canPick(');
  const obstacles = sliceBetween(page,'function autoObst(m)','var CURMAP =');
  const apply = sliceBetween(page,'function applyMapData(m,','/* ---------- shared layered navigation:');
  const box = sliceBetween(page,'function O(x, z, w, d, h, k, bottom)', '\n');
  const ctx = vm.createContext({});
  vm.runInContext([box,config,obstacles,apply].join('\n'),ctx,{timeout:3000});
  const maps = JSON.parse(JSON.stringify(ctx.MAPS));
  return {config,renderer,maps,boxes(map) {
    ctx.applyMapData(map,true);
    return Array.from(ctx.BOXES,b=>[b.minx,b.maxx,b.minz,b.maxz,b.top,b.bottom]);
  }};
}
const worlds = pages.map(extract);

test('original 19 gameplay maps and both subsequently approved maps retain all data', () => {
  for (const {maps} of worlds) {
    assert.deepEqual(maps.map(m=>m.id),baseline.ids);
    assert.equal(hashObject(maps),baseline.stage10.allMaps);
    // Only Courtyard lighting and Meridian detail/service passage metadata changed between
    // migration and Stage 10. Their replacement values are pinned above.
    const original = maps.slice(0,19).map(m=>({...m}));
    for(const key of ['sky','fog','fogN','fogF','hemi','sun']) delete original[0][key];
    delete original[18].details;
    delete original[18].servicePassage;
    assert.equal(hashObject(original),baseline.migration.gameplay);
    assert.equal(hashObject(maps[0]),baseline.stage10.courtyard);
  }
});

test('both clients generate every authoritative multiplayer collision box in order', () => {
  const server = JSON.parse(fs.readFileSync(path.join(assets,'phone-host/data.json'),'utf8')).maps;
  assert.equal(hashObject(server),'bfd8dea422b08c8fabf5133e9ba30c5f2547e7faecd5ded6f6a9bf6d28c0b886');
  assert.deepEqual(server.map(m=>m.id),baseline.ids.filter(id=>id!=='ashen_kingdom'));
  for (const world of worlds) {
    let count=0;
    for (const expected of server) {
      const map = world.maps.find(m=>m.id===expected.id);
      for(const k of ['area','spawn','botSpawn','name','tag']) assert.deepEqual(map[k],expected[k],map.id+' '+k);
      const boxes=world.boxes(map);
      assert.equal(boxes.length,expected.boxes.length);
      for(const [i,box] of boxes.entries()){
        const [x0,x1,z0,z1,top,bottom=0]=expected.boxes[i];
        // The server serializes decimals directly. The client computes
        // min/max from centre and width. Both source datasets are pinned above.
        for (const [axis,target] of [x0,x1,z0,z1,top,bottom].entries()) {
          const error=Math.abs(box[axis]-target);
          assert.ok(error<=Number.EPSILON*Math.max(1,Math.abs(target)),map.id+' box '+i+' axis '+axis+' gap '+error);
        }
        count++;
      }
    }
    assert.equal(count,2578);
  }
});

test('both renderers match the approved scene with only the reviewed startup and sky scheduling changes', () => {
  for (const {renderer} of worlds) {
    assert.equal(sha(renderer),baseline.consolidation.renderer);
    const original = renderer
      .replace('// The distant sphere writes no depth. Let opaque surfaces reject hidden\n// sky fragments before the transparent pass, even on the software path.\nsky.renderOrder = 1000;\n','')
      .replace("window.SightlineBoot.phase('scene');\nif (!expandOnBoot) buildWorld(CURMAP);",'buildWorld(CURMAP);');
    assert.equal(sha(original),baseline.stage10.renderer);
  }
  for (const page of pages) for (const marker of rejectedGenerators) {
    assert.equal(page.includes(marker),false,'rejected generator remains: '+marker);
  }
});

test('Offline and phone-host map configuration and renderer remain byte-identical', () => {
  assert.equal(worlds[0].config,worlds[1].config);
  assert.equal(worlds[0].renderer,worlds[1].renderer);
  assert.equal(sha(worlds[0].config),baseline.consolidation.mapSource);
});

test('all HTML outside map and renderer sections matches the approved pre-repair pages', () => {
  for (const [index,page] of pages.entries()) {
    const {config,renderer}=worlds[index];
    const rest=page.replace(config,'').replace(renderer,'');
    assert.equal(sha(rest),baseline.consolidation.otherCode[index]);
    assert.equal(sha(page),baseline.consolidation.pages[index]);
  }
});

test('retained source and rollback page identities match both archived checksum records', () => {
  for(const file of ['RC-SHA256SUMS.txt','GAMEPLAY-STABILITY-20261114-SHA256SUMS.txt']){
    const lines=fs.readFileSync(path.join(root,file),'utf8').split(/\r?\n/);
    for(const [name,tree] of [['offline','www'],['phone','phone-host']]) {
      for (const [dir,pins] of [
        ['pre-world-realism-original-19-map-source-20261110',oldPageHashes],
        ['map-original-baseline-recovery-prechange-20261112',prechangePageHashes]
      ]) {
        const entry='rollback/'+dir+'/'+tree+'/index.html';
        assert.deepEqual(lines.filter(line=>line.endsWith('  '+entry)),[pins[name]+'  '+entry],file+' '+entry);
      }
    }
  }
});
