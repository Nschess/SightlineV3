'use strict';
const assert=require('node:assert/strict');
const test=require('node:test');
const vm=require('node:vm');
const {armature,slice}=require('./riptide-integration-harness.cjs');
const {createCanvas,useActualCarbine}=require('./riptide-carbine-fixture.cjs');

for(const tree of ['www','phone-host']){
  test(tree+' Cyclone 54 uses a hinged cover and coordinated pouch, belt and handle motion',()=>{
    const lab=armature(tree,{createCanvas});
    useActualCarbine(lab);
    const {context:c,THREE}=lab;
    for(const [start,end] of [
      ['var WEAPONS = {','/* ---------- map data'],
      ['/* Sightline PC weapon presentation.','var PC_ARSENAL_ENABLED='],
      ['function pcPartAnchor(', '/* P11.4 Longbow:'],
      ['var RELOAD_PRESENTATION=','function updateTubeReload(']
    ])vm.runInContext(slice(lab.html,start,end),c);
    const api=c.SightlinePcArsenal,profile=api.profile('cyclone',true);
    c.pcArsenal=()=>null;
    const stockModel=c.buildWorldSourceWeapon('cyclone');
    const stock=c.worldViewmodelGeometry('cyclone');
    const stockInfo=c.WORLD_WEAPON_META.cyclone;
    c.pcArsenal=key=>api.profile(key,true);c.WORLD_GEO={};
    const edited=c.buildWorldSourceWeapon('cyclone'),u=edited.userData;
    const geo=c.worldViewmodelGeometry('cyclone'),meta=c.WORLD_WEAPON_META.cyclone;
    assert.equal(u.cyclone.cover.parent,u.mag.parent);
    assert.ok(edited.getObjectByName('cyclone_receiver')?.userData.sightlineBlenderSurface);
    assert.ok(u.cyclone.cover.getObjectByName('cyclone_cover')?.userData.sightlineBlenderSurface);
    assert.equal(geo.groups.length,0);
    assert.ok(geo.attributes.position.array.every(Number.isFinite));
    assert.ok(geo.attributes.normal.array.every(Number.isFinite));
    assert.ok(geo.index.array.every(i=>i<geo.attributes.position.count));
    assert.ok(geo.index.array.BYTES_PER_ELEMENT===2,'original detail and animated parts fit the 16-bit world batch');
    assert.deepEqual(u.muzzle.position.toArray(),stockModel.userData.muzzle.position.toArray());
    assert.deepEqual(u.sightAlignment,stockModel.userData.sightAlignment);
    assert.deepEqual(meta.rightAnchor,stockInfo.rightAnchor);
    assert.ok(meta.muzzle.every((value,i)=>Math.abs(value-stockInfo.muzzle[i])<.008), JSON.stringify({before:stockInfo.muzzle,after:meta.muzzle,oldScale:stockInfo.scale,newScale:meta.scale,triangles:[stock.index.count/3,geo.index.count/3]}));
    const rig=c.pcViewRig(edited),ready=rig.hand.position.clone();
    c.pcCycloneViewReload(edited,rig,.212);
    assert.ok(u.cyclone.cover.rotation.x<-1.3);
    c.pcCycloneViewReload(edited,rig,.40);
    assert.ok(!u.mag.visible&&!u.cyclone.belt.visible);
    c.pcCycloneViewReload(edited,rig,.71);
    assert.ok(u.mag.visible&&u.cyclone.belt.visible&&u.cyclone.belt.position.x<-.02);
    c.pcCycloneViewReload(edited,rig,.952);
    assert.ok(Math.abs(u.cyclone.cover.rotation.x)<1e-12);
    assert.ok(rig.action.position.z>.073);
    c.pcResetView(edited);
    assert.equal(rig.hand.position.distanceTo(ready),0);
    assert.equal(rig.action.position.z,0);
    assert.equal(u.cyclone.belt.position.x,-.012);
    assert.ok(u.cycloneSleeve.cuff.visible);
    const actor={worldGun:new THREE.Mesh(geo),worldKey:'cyclone',x:0,z:0};
    c.P={x:0,z:0};c.WORLD_ARM_SUPPORT_BASE.fromArray(meta.leftGrip);
    const palm=new THREE.Vector3();
    c.pcWorldReload(actor,meta,profile,.40,palm);
    const dynamic=actor.worldGun.geometry;
    assert.notEqual(dynamic,geo);
    const offset=meta.cycloneBelt.offset;
    assert.deepEqual(dynamic.attributes.position.array.slice(0,offset),geo.attributes.position.array.slice(0,offset));
    assert.notDeepEqual(dynamic.attributes.position.array.slice(offset,meta.magazineRange.offset),geo.attributes.position.array.slice(offset,meta.magazineRange.offset));
    assert.equal(dynamic.drawRange.count,meta.magazineRange.bodyIndices);
    c.pcWorldReload(actor,meta,profile,null,palm);
    assert.equal(actor.worldGun.geometry,geo);
    c.pcReleaseWorldMagazine(actor);
    assert.equal(actor.pcMagazineGeometry,null);
    assert.equal(c.WEAPONS.cyclone.reload,5.4);
    assert.equal(c.WEAPONS.cyclone.rpm,900);
    assert.equal(c.WEAPONS.cyclone.mag,90);
    assert.ok(api.cycloneCues.every(([time,cue],i)=>api.foley[cue]&&time<1&&(!i||time>api.cycloneCues[i-1][0])));
  });
}

