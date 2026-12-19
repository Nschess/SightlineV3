'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const {createHash} = require('node:crypto');
const {assetParts,approvedSha256,armature,fromAsset,poseActor,poseSamples,loadCandidate,loadRuntime} =
  require('./riptide-integration-harness.cjs');

function remote(lab,skin='default',team=1,id=7){
  return lab.context.mpEnsurePuppet({name:'Riptide QA',op:0,skin,team,id});
}

function exactPosition(actual,expected,msg){
  assert.ok(actual.distanceTo(expected)<1e-8,msg+
    ' actual '+actual.toArray()+' expected '+expected.toArray());
}

function rays(lab,u) {
  const {context,THREE}=lab;
  context.bots=[u];
  context.rebuildTargets();
  assert.equal(context.targets.length,5);
  const ray=new THREE.Raycaster(), results=[];
  let hits=0;
  for(let i=0;i<=20;i++){
    for(let j=0;j<=58;j++){
      const x=u.g.position.x + (i-10)*.041,y=u.g.position.y+j*.036;
      ray.set(new THREE.Vector3(x,y,-6),new THREE.Vector3(0,0,1));
      const hit=ray.intersectObjects(context.targets,false)[0];
      if(!hit){results.push(null);continue;}
      hits++;
      assert.equal(hit.object.userData.bot,u);
      results.push([hit.distance,context.isHeadHit(hit.object.userData,hit),Boolean(hit.object.userData.leg)]);
    }
  }
  assert.ok(hits>=30,'rays hit active character body and leg regions');
  return results;
}

for(const tree of ['www','phone-host']){
  test(tree+' approved asset reaches selection, lobby and multiplayer spawn through the actual character factory',async ()=>{
    const lab=armature(tree), {context,THREE}=lab;
    const bytes=await loadCandidate(lab);
    assert.equal(createHash('sha256').update(bytes).digest('hex'),approvedSha256);
    const reference=fromAsset(bytes);
    const op=context.opById('riptide');
    context.setOp('ashfall');
    context.setOp('riptide');
    assert.equal(lab.saves.get('sightline-op'),'riptide');
    const lobby=context.makeUnit(0,0,op,true), match=context.makeUnit(0,0,op);
    const pupp=remote(lab);
    assert.equal(pupp.op.id,op.id);
    assert.equal(pupp.op.team,'blue');
    assert.equal(pupp.side,'foe');
    pupp.g.visible=true;
    const forms=[lobby,match,pupp].map(u=>assetParts(u,reference));
    for(const parts of forms)assert.equal(parts.size,5);
    for(const [part,mesh] of forms[0]){
      assert.equal(mesh.geometry,forms[1].get(part).geometry);
      assert.equal(mesh.geometry,forms[2].get(part).geometry);
      assert.equal(mesh.material,forms[1].get(part).material);
      assert.equal(mesh.material,forms[2].get(part).material);
      assert.equal(mesh.material.map.image.width,256);
      assert.equal(mesh.material.map.image.height,128);
      assert.equal(mesh.material.map.encoding,THREE.sRGBEncoding);
      assert.equal(mesh.material.map.flipY,false);
      assert.equal(mesh.material.roughness,.83);
      assert.equal(mesh.material.metalness,.03);
      assert.equal(mesh.material.vertexColors,false);
    }
    context.hurtGlow(pupp,true);
    assert.equal([...forms[2].values()].every(mesh=>mesh.material.emissive.getHex()===0x992211),true);
    context.hurtGlow(pupp,false);
    for(const mesh of forms[2].values()){
      const asset=lobby.riptideVisual.asset;
      assert.equal(mesh.material,mesh.isSkinnedMesh?asset.skinMat:asset.mat);
      assert.equal(mesh.material.skinning,!!mesh.isSkinnedMesh);
    }
    const armMaterial=new THREE.MeshLambertMaterial(), gun=new THREE.Group();
    const sleeve=new THREE.Mesh(new THREE.BoxGeometry(.05,.12,.05),context.mSleeve);
    gun.add(sleeve);
    gun.add(new THREE.Mesh(new THREE.BoxGeometry(.10,.12,.10),armMaterial));
    context.applyFirstPersonCharacterAppearance(gun,op);
    assert.equal(gun.userData.sightlineFPCharacterId,'riptide');
    assert.equal(gun.userData.sightlineFPFaction,'blue');
    assert.equal(gun.children[1].material,armMaterial);
    assert.notEqual(sleeve.material,context.mSleeve);
    assert.ok(sleeve.material.map.isTexture);
    const bones=[...forms[2].values()].filter(mesh=>mesh.isSkinnedMesh).map(mesh=>mesh.skeleton);
    const boneTextures=bones.map(skeleton=>{
      // r128 allocates this small texture inside WebGLRenderer. Supply an
      // equivalent owned resource so the actual disposal path runs in Node.
      const texture=skeleton.boneTexture=new THREE.DataTexture(new Float32Array(64),4,4,THREE.RGBAFormat,THREE.FloatType);
      const status={disposed:0};
      texture.addEventListener('dispose',()=>status.disposed++);
      return status;
    });
    assert.strictEqual(remote(lab,'vanguard'),pupp);
    assert.equal(pupp.skin,'default','Retired wardrobe IDs resolve to the approved operator');
    assert.equal(assetParts(pupp,reference).size,5);
    assert.ok(boneTextures.every(texture=>texture.disposed===0));
    context.releaseRiptideVisual(pupp);
    assert.equal(assetParts(pupp,reference).size,0);
    assert.ok(boneTextures.every(texture=>texture.disposed===1));
    context.syncRiptideVisual(pupp);
    assert.strictEqual(remote(lab),pupp);
    assert.equal(assetParts(pupp,reference).size,5);
    context.releaseRiptideVisual(pupp);
    assert.equal(assetParts(pupp,reference).size,0);
  });

  test(tree+' real LAN stance/reload paths retain legacy ray hit results and preserve approved model orientation',async t=>{
    const legacyLab=armature(tree), lab=armature(tree);
    const bytes=await loadCandidate(lab), reference=fromAsset(bytes);
    const legacy=remote(legacyLab), integrated=remote(lab), {THREE}=lab;
    const samples={...poseSamples,'prone-live':{cr:1,pr:1},'prone-live-reload':{cr:1,pr:1,rl:.5}};
    for(const [state,sample] of Object.entries(samples)){
      poseActor(legacyLab,legacy,state,40,sample);
      poseActor(lab,integrated,state,40,sample);
      exactPosition(integrated.g.position,legacy.g.position,state+' position');
      exactPosition(integrated.g.scale,legacy.g.scale,state+' scale');
      const expectedGun=legacy.worldGun.position.clone();
      if(sample.cr&&sample.pr)expectedGun.y+=.27;
      exactPosition(integrated.worldGun.position,expectedGun,state+' visual weapon position');
      assert.ok(integrated.worldGun.quaternion.angleTo(legacy.worldGun.quaternion)<1e-7,state+' weapon rotation');
      assert.equal(integrated.g.rotation.y,legacy.g.rotation.y,state+' facing');
      const a=rays(legacyLab,legacy),b=rays(lab,integrated);
      for(let i=0;i<a.length;i++){
        assert.equal(Boolean(b[i]),Boolean(a[i]),state+' ray '+i+' target presence');
        if(a[i]){
          assert.ok(Math.abs(b[i][0]-a[i][0])<1e-6,state+' ray '+i+' distance');
          assert.deepEqual(b[i].slice(1),a[i].slice(1),state+' ray '+i+' hit region');
        }
      }
      const visible=assetParts(integrated,reference);
      assert.equal(visible.size,5);
      const head=visible.get('Body');
      assert.ok(head.matrixWorld.determinant()>0,state+' facing should preserve handedness');
      assert.ok(Array.from(visible.values()).every(mesh=>mesh.matrixWorld.elements.every(Number.isFinite)),state+' finite matrices');
      for(const hand of ['right','left']){
        const name=hand[0].toUpperCase()+hand.slice(1)+' arm';
        const socket=lab.context.WORLD_WEAPON_META.carbine[hand+'Grip'];
        exactPosition(
          visible.get(name).skeleton.bones[2].getWorldPosition(new THREE.Vector3()),
          integrated.worldGun.localToWorld(new THREE.Vector3().fromArray(socket)),
          state+' '+hand+' glove bind matches weapon socket'
        );
      }
    }
    const raw=reference.group.getObjectByName('Body');
    poseActor(lab,integrated,'stand');
    const body=assetParts(integrated,reference).get('Body');
    const headY=raw.geometry.boundingBox.max.y;
    assert.ok(Math.abs(body.localToWorld(new THREE.Vector3(0,headY,0)).y-headY*raw.scale.y)<.005);
  });

  test(tree+' candidate caches geometry and atlas for the page lifetime and disposes shared resources once',async ()=>{
    const lab=armature(tree),{runtime,io,bytes}=loadRuntime(lab);
    const first=runtime.load(lab.THREE), second=runtime.load(lab.THREE);
    assert.equal(first,second);
    const asset=await first;
    assert.deepEqual(io(),{fetches:1,revoked:1,liveUrls:0});
    const resources=[...asset.parts,asset.mat,asset.hurt,asset.skinMat,asset.skinHurt,asset.mat.map];
    const disposeCount=resources.map(()=>0);
    resources.forEach((res,index)=>res.addEventListener('dispose',()=>disposeCount[index]++));
    runtime.dispose();
    runtime.dispose();
    assert.equal(await runtime.load(lab.THREE),null);
    assert.ok(disposeCount.every(n=>n===1));
    const malformed=Buffer.from(bytes);
    malformed[malformed.length-25]^=1;
    const bad=loadRuntime(armature(tree),malformed);
    await assert.rejects(bad.runtime.load(lab.THREE),/SHA-256/);
    assert.deepEqual(bad.io(),{fetches:1,revoked:0,liveUrls:0});
    const absent=loadRuntime(armature(tree),bytes,404);
    assert.equal(await absent.runtime.load(lab.THREE),null);
    assert.deepEqual(absent.io(),{fetches:1,revoked:0,liveUrls:0});
  });
}
