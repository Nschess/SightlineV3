'use strict';
const assert=require('node:assert/strict');
const test=require('node:test');
const vm=require('node:vm');
const {armature,slice}=require('./riptide-integration-harness.cjs');
const {createCanvas,useActualCarbine}=require('./riptide-carbine-fixture.cjs');

for(const tree of ['www','phone-host']){
  test(tree+' Sidewinder preserves sockets and animates the slide, magazine and support hand',()=>{
    const lab=armature(tree,{createCanvas});
    useActualCarbine(lab);
    const {context:c,THREE}=lab;
    for(const [start,end] of [
      ['var WEAPONS = {','/* ---------- map data'],
      ['function p1180PistolSlide(', 'var P1180_SIGNATURES='],
      ['function p84SidewinderGrip(', 'function p84KestrelMagazine('],
      ['function p83Contour(', '/* P1177 Ashline receiver:'],
      ['var craftEdge=', '/* P8.3 CLEAN-FORM POLISH'],
      ['/* Sightline PC weapon presentation.','var PC_ARSENAL_ENABLED='],
      ['function pcPartAnchor(', '/* P11.4 Longbow:'],
      ['var RELOAD_PRESENTATION=','function updateTubeReload(']
    ])vm.runInContext(slice(lab.html,start,end),c);
    const api=c.SightlinePcArsenal, profile=api.profile('pistol',true);
    c.legendRookOpticSync=()=>{}; c.selectedLegendaryFinish=()=>null;
    c.pcArsenal=()=>null;
    const original=c.buildWorldSourceWeapon('pistol');
    c.worldViewmodelGeometry('pistol');
    const oldMeta=c.WORLD_WEAPON_META.pistol;
    assert.equal(original.userData.sidewinder,undefined);
    c.pcArsenal=key=>api.profile(key,true);c.WORLD_GEO={};
    const weapon=c.buildWorldSourceWeapon('pistol'), art=weapon.userData;
    const geo=c.worldViewmodelGeometry('pistol'),meta=c.WORLD_WEAPON_META.pistol;
    assert.ok(art.sidewinder&&meta.sidewinderSlide);
    const frame=weapon.getObjectByName('sidewinder-authored-frame');
    const slide=weapon.getObjectByName('sidewinder-authored-slide');
    assert.ok(frame?.material.isMeshStandardMaterial&&slide?.material.isMeshStandardMaterial);
    assert.equal(slide.parent,art.ch);
    assert.notEqual(frame.parent,art.ch);
    for(const mesh of [frame,slide]){
      assert.ok(mesh.userData.bakeVertexColor&&mesh.geometry.attributes.uv);
      assert.ok(mesh.material.map.isDataTexture&&mesh.material.roughnessMap.isDataTexture);
      assert.ok(mesh.geometry.attributes.normal.array.every(Number.isFinite));
    }

    assert.equal(geo.groups.length,0);
    assert.ok(geo.attributes.position.array.every(Number.isFinite));
    assert.ok(geo.attributes.normal.array.every(Number.isFinite));
    assert.ok(geo.index.array.every(index=>index<geo.attributes.position.count));
    assert.equal(geo.index.array.BYTES_PER_ELEMENT,2,'single 16-bit world batch');
    assert.deepEqual(meta.rightAnchor,oldMeta.rightAnchor);
    assert.deepEqual(art.muzzle.position.toArray(),original.userData.muzzle.position.toArray());
    assert.deepEqual(art.sightAlignment,original.userData.sightAlignment);
    assert.ok(Math.abs(meta.bounds[2]-.29)<1e-5);
    const rig=c.pcViewRig(weapon),ready=rig.hand.position.clone();
    c.pcSidewinderViewReload(weapon,rig,.25,true);
    assert.ok(art.mag.visible&&art.mag.position.y<-.04&&art.ch.position.z>=.034);
    assert.ok(rig.hand.position.distanceTo(ready)>.06);
    c.pcSidewinderViewReload(weapon,rig,.41,true);
    assert.equal(art.mag.visible,false);
    assert.equal(art.ch.position.z,.035);
    c.pcSidewinderViewReload(weapon,rig,.61,true);
    assert.ok(art.mag.visible&&art.mag.position.distanceTo(rig.magBase)<1e-6);
    c.pcSidewinderViewReload(weapon,rig,.82,true);
    assert.ok(art.ch.position.z<1e-8);
    c.pcSidewinderViewReload(weapon,rig,.61,false);
    assert.equal(art.ch.position.z,0);
    c.pcResetView(weapon);
    assert.ok(art.sidewinderSleeve.cuff.visible&&rig.hand.position.distanceTo(ready)<1e-9);
    c.P={x:0,z:0};
    c.WORLD_ARM_SUPPORT_BASE.fromArray(meta.leftGrip);
    const actor={worldGun:new THREE.Mesh(geo),worldKey:'pistol',x:0,z:0,weaponPulse:Math.exp(-.02*17),aiAmmo:{mag:0}};
    const offset=new THREE.Vector3();
    c.pcWorldReload(actor,meta,profile,null,offset);
    const moved=actor.worldGun.geometry, from=meta.sidewinderSlide.offset;
    assert.notEqual(moved,geo);
    const stockPositions=geo.attributes.position.array,newPositions=moved.attributes.position.array;
    assert.deepEqual(stockPositions.slice(0,from),newPositions.slice(0,from));
    assert.ok(newPositions[from+2]-stockPositions[from+2]>.015);
    c.pcWorldReload(actor,meta,profile,.41,offset);
    assert.equal(moved.drawRange.count,meta.magazineRange.bodyIndices);
    actor.weaponPulse=0;c.pcWorldReload(actor,meta,profile,null,offset);
    assert.equal(actor.worldGun.geometry,geo);
    c.pcReleaseWorldMagazine(actor);
    assert.equal(actor.pcMagazineGeometry,null);
    assert.equal(api.sidewinderShot(Infinity,true),.035);
    assert.equal(api.sidewinderShot(Infinity,false),0);
    assert.equal(c.WEAPONS.pistol.reload,1.4);
    assert.equal(c.WEAPONS.pistol.mag,12);
  });
}

