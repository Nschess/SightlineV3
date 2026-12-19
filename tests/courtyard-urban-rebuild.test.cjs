'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const assets = path.resolve(__dirname,'../AndroidProject/app/src/main/assets');
const sha = data => crypto.createHash('sha256').update(data).digest('hex');
const trees = ['www','phone-host'];

function section(text,from,to) {
  const start=text.indexOf(from), end=text.indexOf(to,start+from.length);
  assert.ok(start>=0 && end>start,from);
  return text.slice(start,end);
}

test('Courtyard gameplay, perimeter and spawn definitions match the accepted 19-map migration',()=>{
  for(const tree of trees) {
    const source=fs.readFileSync(path.join(assets,tree,'index.html'),'utf8');
    const box=section(source,'function O(x, z, w, d, h, k, bottom)','\n');
    const list=section(source,'var MAPS = [','\nvar DEFTEX =');
    const yard=vm.runInNewContext(box+'\n'+list+'\nMAPS[0]',{},{timeout:3000});
    assert.equal(yard.id,'courtyard');
    // The approved lighting pass changed only these fields. The map registry
    // test independently checks the final lighting and all remaining arenas.
    for(const field of ['sky','fog','fogN','fogF','hemi','sun']) delete yard[field];
    assert.equal(sha(JSON.stringify(yard)),'861a1dc781090d60526bc1248f8237dcec3a732c761df0b0382288f6d86f2f55');
  }
});

test('Courtyard merges skyline geometry and keeps authored cover proxies during visual replacement',async()=>{
  for(const tree of trees) {
    const source=fs.readFileSync(path.join(assets,tree,'index.html'),'utf8');
    const THREE=require(path.join(assets,tree,'three.min.js'));
    const scene=new THREE.Scene(),worldObjs=[],tileworksWorld=[];
    const proxies=[new THREE.Mesh(),new THREE.Mesh()];
    const ground=new THREE.Mesh();
    const obstacleMeshes=Object.freeze([...proxies]);
    const ctx={THREE,scene,worldObjs,tileworksWorld,obstacleMeshes,AbortController,
      tileworksLoad:null,console,OBST:Object.freeze([]),BOXES:Object.freeze([]),NAV:Object.freeze({})};
    for(const name of ['OBST','BOXES','NAV','obstacleMeshes']) Object.defineProperty(ctx,name,{writable:false});
    const build=section(source,'function yardBuildings(){','\n}')+'\n}';
    const mount=section(source,'function retireYardFaces(','function clearWorld()');
    const world=section(source,'function buildWorld(m)',"window.SightlineBoot.phase('scene')");
    assert.match(world,/OBST\.forEach/);
    assert.match(world,/obstacleMeshes\.push\(mesh\)/);
    assert.match(world,/loadTileworks\(fl,fallbackSkyline,yardWalls,yardCovers\)/);
    assert.doesNotMatch(build+mount,/\b(?:OBST|BOXES|NAV)\s*=|obstacleMeshes\.push/);
    vm.runInNewContext("'use strict';\n"+build+'\n'+mount,ctx);
    const skyline=ctx.yardBuildings();
    assert.deepEqual(scene.children,[skyline]);
    assert.deepEqual(worldObjs,[skyline]);
    // Two workshop cores, nine five-part bays, five background blocks.
    assert.equal(skyline.geometry.attributes.position.count,(2*2+9*5+5)*36);
    assert.equal(skyline.geometry.groups.length,0);
    assert.equal(skyline.material.vertexColors,true);
    scene.add(ground,...proxies);worldObjs.push(ground,...proxies);
    const collisionGeometry=proxies.map(m=>m.geometry);
    const retired=[];
    for(const mesh of [ground,skyline]) mesh.geometry.addEventListener('dispose',()=>retired.push(mesh));
    const pending=new Map();
    ctx.fetch=file=>new Promise(resolve=>pending.set(file,resolve));
    ctx.SightlineTileworksAsset={prepare:async()=>({group:new THREE.Group()})};
    ctx.loadTileworks(ground,skyline,[proxies[0]],[proxies[1]]);
    assert.deepEqual([...pending.keys()],['scene-art/tileworks.glb','scene-art/tileworks-cover.glb']);
    assert.equal(skyline.parent,scene);
    assert.ok(proxies.every(m=>m.visible));
    // Resolve cover first. The skyline, floor and walls must survive until
    // the other visual group is mounted. The collider meshes never retire.
    const complete=async file=>{
      pending.get('scene-art/'+file)({ok:true,arrayBuffer:async()=>new ArrayBuffer(0)});
      await new Promise(resolve=>setImmediate(resolve));
    };
    await complete('tileworks-cover.glb');
    assert.equal(tileworksWorld.length,1);
    assert.deepEqual(proxies.map(m=>m.visible),[true,false]);
    assert.equal(retired.length,0);
    await complete('tileworks.glb');
    assert.equal(tileworksWorld.length,2);
    assert.deepEqual(retired,[ground,skyline]);
    assert.deepEqual(worldObjs,proxies);
    assert.equal(ctx.tileworksLoad,null);
    assert.deepEqual(proxies.map(m=>m.visible),[false,false]);
    for(const [i,mesh] of proxies.entries()) {
      assert.equal(mesh.parent,scene);
      assert.equal(obstacleMeshes[i],mesh);
      assert.equal(mesh.geometry,collisionGeometry[i]);
    }
  }
});
