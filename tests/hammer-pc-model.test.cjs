'use strict';
const assert=require('node:assert/strict');
const test=require('node:test');
const vm=require('node:vm');
const {armature,slice}=require('./riptide-integration-harness.cjs');
const {createCanvas,useActualCarbine}=require('./riptide-carbine-fixture.cjs');

for(const tree of ['www','phone-host']){
  test(tree+' Hammer polishes the closed world model within its original action contract',()=>{
    const lab=armature(tree,{createCanvas});
    useActualCarbine(lab);
    const {context:c,THREE}=lab;
    vm.runInContext(slice(lab.html,'var WEAPONS = {','/* ---------- map data'),c);
    const vertex=new THREE.Vector3();
    function facts(enabled){
      c.pcArsenal=key=>enabled&&key==='hammer'?{}:null;
      c.WORLD_GEO={};
      const world=c.worldViewmodelGeometry('hammer'), info=c.WORLD_WEAPON_META.hammer;
      const model=c.buildWorldSourceWeapon('hammer');
      const u=model.userData, body=model.getObjectByName('unique-chassis-hammer');
      assert.equal(u.breakAction.name,'hammer-break-barrels');
      assert.equal(u.breakAction.parent,body);
      assert.equal(u.sightlineSupportHand,u.pump);
      assert.ok(world.attributes.normal.array.every(Number.isFinite));
      assert.ok(world.attributes.position.array.every(Number.isFinite));
      assert.equal(world.groups.length,0,'world model stays batched');
      assert.ok(world.index.array.every(i=>i<world.attributes.position.count));
      return {model,world,info,binding:u.breakAction.position.toArray(),sight:u.sightY,
        muzzle:u.muzzle.position.toArray(),fore:u.pump.children[0].getWorldPosition(vertex).toArray()};
    }
    const stock=facts(false), art=facts(true);
    for(const k of ['binding','sight','muzzle','fore'])assert.deepEqual(art[k],stock[k],k);
    for(const k of ['rightGrip','leftGrip','muzzle'])assert.ok(art.info[k].every((value,i)=>Math.abs(value-stock.info[k][i])<.001),k);
    assert.ok(Math.abs(art.info.bounds[2]-.55)<1e-6);
    const wood=art.model.getObjectByName('hammer-continuous-walnut-wrist-and-stock');
    assert.ok(wood.material.normalMap?.isDataTexture&&wood.geometry.attributes.uv);
    assert.ok(wood.geometry.attributes.color&&wood.userData.bakeVertexColor);
    for(const name of ['hammer-port-hammer-spur','hammer-starboard-hammer-spur','hammer-original-recoil-pad']){
      assert.deepEqual(art.model.getObjectByName(name).geometry.attributes.position.array,
        stock.model.getObjectByName(name).geometry.attributes.position.array,name);
    }
    assert.deepEqual(Array.from(art.model.userData.breakAction.userData.chambers,chamber=>Math.abs(chamber[0])),[.0172,.0172]);
    console.log(tree,'Hammer',stock.world.index.count/3,'->',art.world.index.count/3,'triangles, one world batch');
    const hinge=art.model.userData.breakAction;
    assert.ok(hinge.children.some(mesh=>mesh.name==='hammer-tapered-walnut-fore-end'));
    assert.ok(hinge.children.some(mesh=>mesh.name==='hammer-port-barrel'));
    assert.ok(!stock.model.getObjectByName('hammer-port-barrel'));
    assert.ok(c.buildWorldSourceWeapon('breacher').getObjectByName('unique-chassis-breacher'));
  });

  test(tree+' Hammer opens its matching chambers, seats actual shells and restores the fight-ready pose',()=>{
    const lab=armature(tree,{createCanvas});
    useActualCarbine(lab);
    const {context:c,THREE}=lab;
    for(const [start,end] of [
      ['var WEAPONS = {','/* ---------- map data'],
      ['/* Sightline PC weapon presentation.', 'var PC_ARSENAL_ENABLED='],
      ['function pcPartAnchor(', '/* P11.4 Longbow:'],
      ['var RELOAD_PRESENTATION=','function updateTubeReload(']
    ])vm.runInContext(slice(lab.html,start,end),c);
    c.pcArsenal=key=>c.SightlinePcArsenal.profile(key,true);
    const geo=c.worldViewmodelGeometry('hammer'),meta=c.WORLD_WEAPON_META.hammer;
    const model=c.buildWorldSourceWeapon('hammer');
    c.ensureReloadPresentation(model,'hammer');
    const rig=c.pcViewRig(model),ud=model.userData;
    const p=new THREE.Vector3(),parent=new THREE.Group();
    const actor={worldKey:'hammer',worldGun:new THREE.Mesh(geo)};
    parent.add(actor.worldGun);
    c.WORLD_ARM_SUPPORT_BASE.fromArray(meta.leftGrip);
    const origHand=rig.hand.position.clone();
    const staticStart=geo.attributes.position.array.slice(0,meta.hammerHinge.offset);
    assert.ok(staticStart.length>0);
    c.pcHammerViewReload(model,rig,.284,2,2);
    assert.ok(ud.breakAction.rotation.x<-.90);
    assert.ok(ud.reloadShells.every(s=>s.visible),'both spent cases eject');
    for(const count of [1,2]){
      for(let index=0;index<count;index++){
        const time=.36+.41*(index+.79)/count;
        c.pcHammerViewReload(model,rig,time,count,count);
        const shell=ud.reloadShells[index];
        model.updateMatrixWorld(true);
        const socket=ud.breakAction.localToWorld(new THREE.Vector3().fromArray(ud.breakAction.userData.chambers[index]));
        // The brass end, rather than the round's nose, is flush with the open breech.
        const rim=shell.localToWorld(new THREE.Vector3(0,-.040,0));
        assert.ok(rim.distanceTo(socket)<.008);
        const palm=rig.hand.localToWorld(rig.handPivot.clone());
        assert.ok(palm.distanceTo(shell.getWorldPosition(p))<.045,'support palm stays with the shell');
      }
    }
    c.pcResetView(model);
    assert.equal(ud.breakAction.rotation.x,0);
    assert.ok(rig.hand.position.distanceTo(origHand)<1e-9);
    assert.ok(ud.reloadShells.every(s=>!s.visible));
    assert.ok(ud.hammerSleeve.cuff.visible);
    c.pcWorldHammerReload(actor,geo,meta,.55,p,1);
    assert.ok(actor.pcHammerShell?.visible);
    assert.notEqual(actor.worldGun.geometry,geo);
    assert.deepEqual(actor.worldGun.geometry.attributes.position.array.slice(0,meta.hammerHinge.offset),staticStart);
    assert.notDeepEqual(actor.worldGun.geometry.attributes.position.array.slice(meta.hammerHinge.offset),
      geo.attributes.position.array.slice(meta.hammerHinge.offset));
    assert.equal(actor.worldGun.geometry.groups.length,0);
    c.pcWorldHammerReload(actor,geo,meta,.99,p,1);
    assert.equal(actor.worldGun.geometry,geo);
    assert.equal(actor.pcHammerShell.visible,false);
    c.pcReleaseWorldMagazine(actor);
    assert.equal(actor.worldGun.children.length,0);
    assert.equal(actor.pcMagazineGeometry,null);
    const cues=c.SightlinePcArsenal.hammerCues(2,2);
    assert.deepEqual(Array.from(cues.filter(c=>c[1]==='hammerSeat'),c=>c[0]),[.36+.41*.79/2,.36+.41*1.79/2]);
    assert.equal(c.SightlinePcArsenal.hammerCues(1,1).filter(c=>c[1]==='hammerSeat').length,1);
    const waves=cues.filter(c=>c[1].startsWith('hammer')).map(([,cue])=>c.SightlinePcArsenal.samples(new Float32Array(1800),16000,cue,75,0));
    assert.ok(waves.every(wave=>wave.every(Number.isFinite)&&Math.max(...wave)>.05));
  });

}
