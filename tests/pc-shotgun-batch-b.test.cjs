'use strict';
const assert=require('node:assert/strict');
const test=require('node:test');
const vm=require('node:vm');
const {armature,slice}=require('./riptide-integration-harness.cjs');
const {createCanvas,useActualCarbine}=require('./riptide-carbine-fixture.cjs');

for(const tree of ['www','phone-host']){
 test(tree+' shotgun batch retains aim and ammo timing with individual ports, racks and hand poses',()=>{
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
  const api=c.SightlinePcArsenal, signatures=[];
  c.P={x:0,z:0};
  for(const key of ['breacher','thunder','scatter','ember']){
   c.pcArsenal=()=>null;c.WORLD_GEO={};
   const oldGun=c.buildWorldSourceWeapon(key), old=c.worldViewmodelGeometry(key),before=c.WORLD_WEAPON_META[key];
   c.pcArsenal=k=>api.profile(k,true);c.WORLD_GEO={};
   const gun=c.buildWorldSourceWeapon(key), u=gun.userData, art=u.shotgunArt;
   c.ensureReloadPresentation(gun,key);
   const rig=c.pcViewRig(gun),go=rig.hand.position.clone(), geo=c.worldViewmodelGeometry(key),meta=c.WORLD_WEAPON_META[key];
   assert.ok(art.moving.children.length,key);
   const surfaces=[];
   gun.traverse(node=>{if(node.userData.sightlineBlenderSurface)surfaces.push(node.userData.sightlineBlenderSurface);});
   assert.ok(surfaces.includes(key+'_receiver'),key+' authored receiver');
   assert.equal(surfaces.length,3,key+' authored parts');
   if(key==='breacher')assert.ok(art.moving.getObjectByName('breacher_pump'));
   assert.equal(geo.groups.length,0);
   assert.ok(geo.attributes.position.array.every(Number.isFinite));
   assert.ok(geo.attributes.normal.array.every(Number.isFinite));
   assert.ok(geo.index.array.every(i=>i<geo.attributes.position.count));
   assert.ok(geo.index.array.BYTES_PER_ELEMENT===2,key+' fits the 16-bit world batch');
   assert.equal(meta.worldLength,before.worldLength);
   assert.deepEqual(meta.rightAnchor,before.rightAnchor);
   assert.ok(meta.leftGrip.every((value,i)=>Math.abs(value-before.leftGrip[i])<.023),key+' support socket drift');
   assert.deepEqual(u.muzzle.position.toArray(),oldGun.userData.muzzle.position.toArray());
   assert.equal(u.sightY,oldGun.userData.sightY);
   const style=api.shotgunCycles[key], atLocal=local=>style.feed[0]+local*(style.feed[1]-style.feed[0]);
   c.pcShotgunViewReload(gun,rig,atLocal(.72),1);
   assert.ok(u.reloadShells[0].visible,key);
   assert.ok(rig.hand.position.distanceTo(go)>.043,key);
   assert.ok(u.reloadShells[0].position.distanceTo(new THREE.Vector3().fromArray(art.port))<.04,key);
   signatures.push([art.rack,...u.reloadShells[0].position.toArray()].map(x=>x.toFixed(3)).join(','));
   c.pcShotgunViewReload(gun,rig,style.rack[1],1);
   assert.ok(art.moving.position.z>.02,key);
   c.pcResetView(gun);
   assert.equal(art.moving.position.z,0);
   assert.ok(!u.reloadShells.some(shell=>shell.visible));
   assert.ok(rig.hand.position.distanceTo(go)<1e-9);
   const actor={worldGun:new THREE.Mesh(geo),worldKey:key,x:0,z:0};
   c.WORLD_ARM_SUPPORT_BASE.fromArray(meta.leftGrip);
   const goal=new THREE.Vector3(),profile=api.profile(key,true);
   assert.equal(c.pcWorldReload(actor,meta,profile,atLocal(.63),goal),true);
   assert.ok(actor.pcHammerShell?.visible,key+' third-person shell');
   c.pcWorldReload(actor,meta,profile,style.rack[1],goal);
   const moving=actor.worldGun.geometry, offset=meta.shotgunSlide.offset;
   assert.notEqual(geo,moving);
   assert.deepEqual(geo.attributes.position.array.slice(0,offset),moving.attributes.position.array.slice(0,offset));
   assert.notDeepEqual(geo.attributes.position.array.slice(offset),moving.attributes.position.array.slice(offset));
   actor.x=27;
   assert.equal(c.pcWorldReload(actor,meta,profile,atLocal(.63),goal),false);
   assert.equal(actor.worldGun.geometry,geo);
   assert.ok(!actor.pcHammerShell.visible);
   c.pcReleaseWorldMagazine(actor);
   assert.equal(actor.worldGun.children.length,0);
   assert.ok(api.shotgunCues(key,3).filter(([,sound])=>sound==='shell'||sound==='shotgunSeat').length===3);
   console.log(tree,key,old.index.count/3,'->',geo.index.count/3);
  }
  assert.equal(new Set(signatures).size,4);
 });
}

