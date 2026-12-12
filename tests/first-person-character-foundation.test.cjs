'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '../AndroidProject/app/src/main/assets/www');
const THREE = require(path.join(root, 'three.min.js'));

test('independent first-person rigs borrow the approved skin and release only their own resources', async () => {
  let reads = 0;
  const page = {window:{}, TextDecoder, Blob, URL, console,
    THREE: {...THREE, TextureLoader:class {load(url,done){done(new THREE.Texture());}}},
    fetch: async url => {
      assert.equal(url, 'training-prop/Balanced.glb');
      reads++;
      return {ok:true, arrayBuffer:async () => Uint8Array.from(fs.readFileSync(path.join(root,url))).buffer};
    }
  };
  vm.runInNewContext(fs.readFileSync(path.join(root,'training-prop/first-person-character.js'),'utf8'),page);
  const character = page.window.SightlineFirstPersonCharacter;
  const [source, secondLoad] = await Promise.all([character.load(), character.load()]);
  assert.equal(source, secondLoad);
  assert.equal(reads, 1);

  const pose = JSON.parse(fs.readFileSync(path.join(root,'training-prop/falcon-contact.json'),'utf8'));
  const falcon = character.createInstance(source,{name:'Falcon',gloveName:'test glove',garmentPose:pose});
  const inspect = character.createInstance(source,{name:'Inspect',includeProps:true});
  const falconHand = falcon.group.getObjectByName('test glove');
  const inspectHand = inspect.group.getObjectByProperty('isSkinnedMesh',true);
  assert.equal(falconHand.geometry,inspectHand.geometry);
  assert.equal(falconHand.material,inspectHand.material);
  assert.equal(falconHand.skeleton.bones.length,27);
  assert.notEqual(falconHand.skeleton.boneMatrices,inspectHand.skeleton.boneMatrices);
  for(let i=0;i<27;i++) assert.notEqual(falconHand.skeleton.bones[i],inspectHand.skeleton.bones[i]);
  const wrist = falcon.group.getObjectByName('wrist.L');
  const saved = wrist.quaternion.clone();
  inspect.group.getObjectByName('wrist.L').rotateZ(.4);
  assert.ok(wrist.quaternion.equals(saved));
  assert.equal(falcon.group.getObjectByName('Laminated field blank').children.length,0);
  assert.ok(inspect.group.getObjectByName('Laminated field blank').children.length>0);

  const scene = new THREE.Group();
  scene.add(falcon.group,inspect.group);
  const owned = [];
  falcon.group.traverse(mesh => {if(mesh.isMesh && mesh!==falconHand) owned.push(mesh);});
  assert.equal(owned.length,4);
  let released = 0;
  for(const mesh of owned){
    mesh.geometry.addEventListener('dispose',()=>released++);
    mesh.material.addEventListener('dispose',()=>released++);
  }
  let sharedReleased = 0;
  inspect.group.traverse(mesh => {
    if(mesh.isMesh){
      mesh.geometry.addEventListener('dispose',()=>sharedReleased++);
      mesh.material.addEventListener('dispose',()=>sharedReleased++);
    }
  });
  falcon.dispose();falcon.dispose();
  assert.equal(released,owned.length*2);
  assert.equal(falcon.group.parent,null);
  assert.equal(inspect.group.parent,scene);
  assert.equal(sharedReleased,0);
  inspect.dispose();
  assert.equal(sharedReleased,0);
  assert.equal(scene.children.length,0);
});
