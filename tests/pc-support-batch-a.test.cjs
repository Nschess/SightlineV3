'use strict';
const assert=require('node:assert/strict');
const test=require('node:test');
const vm=require('node:vm');
const {armature,slice}=require('./riptide-integration-harness.cjs');
const {createCanvas,useActualCarbine}=require('./riptide-carbine-fixture.cjs');

for(const tree of ['www','phone-host']){
  test(tree+' support batch keeps production attachments and shows distinct reloads in one world draw',()=>{
    const lab=armature(tree,{createCanvas});
    useActualCarbine(lab);
    const {context:c,THREE}=lab;
    for(const [start,end] of [
      ['var WEAPONS = {','/* ---------- map data'],
      ['var craftEdge=', '/* P8.3 CLEAN-FORM POLISH'],
      ['/* Sightline PC weapon presentation.','var PC_ARSENAL_ENABLED='],
      ['function pcPartAnchor(', '/* P11.4 Longbow:'],
      ['var RELOAD_PRESENTATION=','function updateTubeReload(']
    ])vm.runInContext(slice(lab.html,start,end),c);
    const api=c.SightlinePcArsenal, paths=[];
    c.P={x:0,z:0};c.legendRookOpticSync=()=>{};c.selectedLegendaryFinish=()=>null;
    for(const key of ['bastion','bulwark','forge','mistral']){
      c.pcArsenal=()=>null;c.WORLD_GEO={};
      const original=c.buildWorldSourceWeapon(key), stock=c.worldViewmodelGeometry(key), before=c.WORLD_WEAPON_META[key];
      c.WORLD_GEO={};c.pcArsenal=k=>api.profile(k,true);
      const gun=c.buildWorldSourceWeapon(key), art=gun.userData.supportBatch, rig=c.pcViewRig(gun);
      const geo=c.worldViewmodelGeometry(key), meta=c.WORLD_WEAPON_META[key];
      if(key==='mistral'){
        const world=gun.getObjectByName('mistral_fore').material;
        const near=c.buildRealismWeapon(key).getObjectByName('mistral_fore').material;
        assert.ok(world.vertexColors&&!world.map&&!world.normalMap);
        assert.ok(near.map?.name==='mistral-albedo'&&near.normalMap?.name==='mistral-normal');
        assert.equal(near.roughnessMap,near.metalnessMap);
      }
      assert.ok(art&&meta.supportBatch&&rig.palm,key);
      const surfaces=[];
      gun.traverse(node=>{if(node.userData.sightlineBlenderSurface)surfaces.push(node.userData.sightlineBlenderSurface);});
      assert.ok(surfaces.includes(key+'_receiver'),key+' authored receiver');
      assert.equal(surfaces.length,({bastion:3,bulwark:3,forge:4,mistral:3})[key],key+' authored parts');
      assert.deepEqual(gun.userData.muzzle.position.toArray(),original.userData.muzzle.position.toArray());
      assert.equal(gun.userData.sightY,original.userData.sightY);
      assert.deepEqual(gun.userData.sightAlignment,original.userData.sightAlignment);
      assert.deepEqual(meta.rightAnchor,before.rightAnchor);
      assert.ok(Math.abs(meta.bounds[2]-before.bounds[2])<.0001);
      assert.ok(geo.groups.length===0&&geo.attributes.position.array.every(Number.isFinite));
      assert.ok(geo.attributes.normal.array.every(Number.isFinite));
      assert.ok(geo.index.array.BYTES_PER_ELEMENT===2,key+' fits the 16-bit world batch');
      const oldHand=rig.hand.position.clone();
      c.pcSupportViewReload(gun,rig,.28);
      assert.ok(rig.hand.position.distanceTo(oldHand)>.03,key+' sleeve/hand reach');
      c.pcSupportViewReload(gun,rig,.42);
      if(art.cover){
        assert.ok(Math.abs(art.cover.rotation[key==='bastion'?'z':'x'])>1,key);
        assert.equal(art.belt.visible,false);
      }
      const checkParts=api.supportAction(key,.28,{});
      paths.push([checkParts.x,checkParts.y,checkParts.z,checkParts.cover].map(x=>x.toFixed(3)).join(','));
      c.pcResetView(gun);
      assert.ok(rig.hand.position.distanceTo(oldHand)<1e-9);
      assert.equal(rig.action.position.z,0);
      if(art.cover)assert.ok(art.belt.visible&&art.cover.rotation.x===0&&art.cover.rotation.z===0);
      const actor={worldGun:new THREE.Mesh(geo),worldKey:key,x:0,z:0};
      c.WORLD_ARM_SUPPORT_BASE.fromArray(meta.leftGrip);
      const goal=new THREE.Vector3(), p=api.profile(key,true);
      assert.equal(c.pcWorldReload(actor,meta,p,.34,goal),true);
      const dynamic=actor.worldGun.geometry, prefix=meta.cycloneBelt?.offset??meta.magazineRange.offset;
      assert.notEqual(dynamic,geo);
      assert.deepEqual(dynamic.attributes.position.array.slice(0,prefix),geo.attributes.position.array.slice(0,prefix));
      assert.notDeepEqual(dynamic.attributes.position.array.slice(prefix),geo.attributes.position.array.slice(prefix));
      actor.x=30;
      assert.equal(c.pcWorldReload(actor,meta,p,.34,goal),false);
      assert.equal(actor.worldGun.geometry,geo);
      assert.equal(c.pcWorldReload(actor,meta,p,null,goal),false);
      c.pcReleaseWorldMagazine(actor);
      assert.equal(actor.pcMagazineGeometry,null);
      assert.ok(api.supportCues[key].every(([t,cue],i)=>api.foley[cue]&&t<1&&(!i||t>api.supportCues[key][i-1][0])));
      console.log(tree,key,stock.index.count/3,'->',geo.index.count/3);
    }
    assert.equal(new Set(paths).size,4);
  });
}

