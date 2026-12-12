'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

for (const flavor of ['www', 'phone-host']) {
  const root = path.resolve(__dirname, '../AndroidProject/app/src/main/assets', flavor);
  const page = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const THREE = require(path.join(root, 'three.min.js'));
  function load(name, context) {
    const body = page.match(new RegExp('^( *)function ' + name + '\\([^\\n]*\\) *\\{[\\s\\S]*?^\\1\\}', 'm'));
    assert.ok(body, name);
    vm.runInNewContext(body[0], context);
  }

  test(flavor + ' first streamed build, exit and return update active shot obstacles', () => {
    const chunks = new Map(), obstacle = new THREE.Group(), hit = new THREE.Group();
    const c = {S:{chunks, streamReady:true, queue:[],streamChanges:0}, obstacleMeshes:[],
      hitMeshes:[hit],targets:[hit],worldObjs:[], performance:{now:()=>100},
      isAshen:()=>true, playerFocus:()=>({x:0,z:0}), cellAt:()=>({i:0,j:0}), key:(i,j)=>i+','+j,
      desiredKeys:()=>({'0,0':1}), floorFor:()=>{},
      makeChunk(i,j) {
        const id=i+','+j;
        if (!chunks.has(id)) chunks.set(id,{active:false,built:false,visuals:[],colliders:[]});
        return chunks.get(id);
      },
      makeInstances(chunk) {
        assert.equal(chunk.built,false);
        chunk.built=true; chunk.visuals.push(obstacle); chunk.colliders.push(obstacle);
      }
    };
    load('setChunk',c); load('updateStream',c);
    for (const visible of [true,true,false,true]) {
      c.desiredKeys=()=>visible ? {'0,0':1} : {};
      c.updateStream(true);
      assert.equal(c.obstacleMeshes.filter(o=>o===obstacle).length,Number(visible));
      assert.equal(c.targets.filter(o=>o===obstacle).length,Number(visible));
      assert.ok(c.targets.includes(hit));
    }
  });

  test(flavor + ' world removal disposes nested landmarks and individual instance buffers exactly once', () => {
    const scene=new THREE.Scene(), group=new THREE.Group(), geo=new THREE.BoxGeometry();
    const tex=new THREE.Texture(), mat=new THREE.MeshLambertMaterial({map:tex});
    const instanceA=new THREE.InstancedMesh(geo,mat,1), instanceB=new THREE.InstancedMesh(geo,mat,2);
    const child=new THREE.Mesh(new THREE.BoxGeometry(),new THREE.MeshBasicMaterial()), outside=new THREE.Mesh(new THREE.BoxGeometry(),new THREE.MeshBasicMaterial());
    group.add(instanceA,child); scene.add(group,instanceB,outside);
    const counts=new Map();
    for(const obj of [geo,tex,mat,instanceA,instanceB,child.geometry,child.material,outside.geometry,outside.material]) {
      counts.set(obj,0);
      obj.addEventListener('dispose',()=>counts.set(obj,counts.get(obj)+1));
    }
    const art=new THREE.Group(), disposed=[];
    scene.add(art);
    const c={scene, worldObjs:[group,instanceB], obstacleMeshes:[child],
      tileworksLoad:{abort(){disposed.push("abort");}},
      tileworksWorld:[{group:art,dispose(){disposed.push("art");}}],
      SightlineTrainingProp:{cancel(){disposed.push("prop");}}};
    load('clearWorld',c);
    c.clearWorld();
    assert.deepEqual(disposed,['abort','art','prop']);
    assert.equal(c.tileworksLoad,null);
    assert.equal(c.tileworksWorld.length,0);
    assert.deepEqual([...counts.values()],[1,1,1,1,1,1,1,0,0]);
    assert.deepEqual(scene.children,[outside]);
    assert.equal(c.worldObjs.length,0);
    assert.equal(c.obstacleMeshes.length,0);
  });
}
