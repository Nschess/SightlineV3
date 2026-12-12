'use strict';
const assert=require('node:assert/strict');
const test=require('node:test');
const vm=require('node:vm');
const {armature,slice}=require('./riptide-integration-harness.cjs');
const {createCanvas,useActualCarbine}=require('./riptide-carbine-fixture.cjs');

const parts={
  hawk:['core','slide','guard'],smg:['core','fore'],kestrel:['core','fore'],
  mako:['core','fore','stock'],needle:['core','fore','brace'],switchback:['core','fore'],
  stinger:['core','fore','stock'],aurora:['core'],falcon:['core','stock','fore'],
  rampart:['core','fore','stock'],ranger:['core','fore','stock'],tide:['core','stock'],
  pinion:['core','fore','stock'],vantage:['core','fore','stock'],longbow:['core','fore','stock']
};
for(const tree of ['www','phone-host']){
  test(tree+' uses authored near and world surfaces for every compact and rifle without moving their weapon binds',()=>{
    const lab=armature(tree,{createCanvas});
    useActualCarbine(lab);
    const {context:c}=lab;
    for(const [first,last] of [
      ['var WEAPONS = {','/* ---------- map data'],
      ['function p1180PistolSlide(', 'var P1180_SIGNATURES='],
      ['function p84SidewinderGrip(', 'function p84KestrelMagazine('],
      ['function p83Contour(', '/* P1177 Ashline receiver:'],
      ['var craftEdge=', '/* P8.3 CLEAN-FORM POLISH'],
      ['/* Sightline PC weapon presentation.','var PC_ARSENAL_ENABLED='],
      ['function pcPartAnchor(', '/* P11.4 Longbow:']
    ]) vm.runInContext(slice(lab.html,first,last),c);
    c.legendRookOpticSync=()=>{};
    c.selectedLegendaryFinish=()=>null;
    c.pcArsenal=key=>c.SightlinePcArsenal.profile(key,true);
    const asset=c.SightlineArsenalBlender,has=asset.has;
    const report={};
    for(const [key,expected] of Object.entries(parts)){
      asset.has=()=>false;
      c.WORLD_GEO={};
      const prior=c.buildWorldSourceWeapon(key), old=c.worldViewmodelGeometry(key);
      const previousMeta=c.WORLD_WEAPON_META[key];
      asset.has=has;
      c.WORLD_GEO={};
      const world=c.buildWorldSourceWeapon(key), geo=c.worldViewmodelGeometry(key);
      const meta=c.WORLD_WEAPON_META[key];
      const near=key==='longbow'?c.buildGun(key,false,false):c.buildRealismWeapon(key,false);
      assert.ok(near?.userData.hardSurface&&world.userData.hardSurface,key+' production art');
      const wanted=expected.map(part=>key+'_'+part).sort();
      for(const model of [near,world]){
        if(key==='falcon'&&model===near)continue;
        const found=[];
        model.traverse(node=>{if(node.userData.sightlineBlenderSurface)found.push(node);});
        assert.deepEqual(found.map(x=>x.name).sort(),wanted,key+' bound parts');
        for(const node of found){
          assert.ok(node.material===found[0].material,key+' shared finish');
          if(model===near){
            assert.equal(node.material.map.name,key+'-albedo');
            assert.equal(node.material.normalMap.name,key+'-normal');
            assert.equal(node.material.roughnessMap,node.material.metalnessMap);
          }else assert.ok(node.material.vertexColors&&!node.material.normalMap&&!node.material.map);
        }
      }
      if(key==='falcon'){
        const u=near.userData;
        const names=['core','fore','stock','irons','bolt','mag','right_glove','left_glove','right_sleeve','left_sleeve'];
        for(const role of names)assert.ok(near.getObjectByName('falconfp_'+role),role);
        for(const role of ['left_glove','right_glove','left_sleeve']){
          const color=near.getObjectByName('falconfp_'+role).geometry.attributes.color.array;
          assert.ok(color.some(value=>value!==color[0]),role+' has authored surface shading');
        }
        const core=near.getObjectByName('falconfp_core').material;
        for(const role of names.slice(0,6))
          assert.equal(near.getObjectByName('falconfp_'+role).material,core);
        assert.equal(core.map.name,'falconfp-albedo');
        assert.equal(core.normalMap.name,'falconfp-normal');
        assert.equal(core.roughnessMap,core.metalnessMap);
        assert.equal(near.getObjectByName('falconfp_mag').parent,u.mag);
        assert.equal(near.getObjectByName('falconfp_bolt').parent,u.ch);

        asset.has=name=>!name.startsWith('falconfp_')&&has(name);
        const legacyNear=c.buildRealismWeapon(key,false);
        asset.has=has;
        c.installWeaponOptic(near,key,'iron');
        c.installWeaponOptic(legacyNear,key,'iron');
        assert.deepEqual(u.muzzle.position.toArray(),legacyNear.userData.muzzle.position.toArray());
        assert.deepEqual(u.sightAlignment,legacyNear.userData.sightAlignment);
        assert.equal(u.p10Optic.children.length,0);
        assert.ok(u.falconIrons.visible);
        for(const id of ['reflex','dot','holo','compact']){
          c.installWeaponOptic(near,key,id);
          assert.equal(u.p10Id,id);
          assert.ok(!u.falconIrons.visible&&u.p10Optic.children.length);
        }
        const rig=c.pcViewRig(near);
        assert.equal(u.falconArm.glove.geometry.morphAttributes.position.length,1);
        for(const travel of [0,.5,1]){
          c.pcHandTo(rig,-.028,-.206,.036,travel,-.24);
          c.pcFalconSleevePose(u,rig,travel);
          const arm=u.falconArm;
          const tip=new lab.THREE.Vector3(0,.283/2,0).multiply(arm.sleeve.scale)
            .applyQuaternion(arm.sleeve.quaternion).add(arm.sleeve.position);
          const wrist=arm.cuff.clone().applyQuaternion(rig.hand.quaternion).add(rig.hand.position);
          assert.ok(tip.distanceTo(wrist)<.00001,'cloth stays attached throughout the reload reach');
          assert.equal(arm.glove.morphTargetInfluences[0],travel);
        }
        c.pcResetView(near);
        assert.equal(u.falconArm.glove.morphTargetInfluences[0],0);
        assert.ok(rig.hand.position.distanceTo(rig.handBase)<.00001);
      }
      if(key==='hawk')assert.equal(near.getObjectByName('hawk_slide').parent,near.userData.ch);
      if(['rampart','ranger','tide','pinion','vantage'].includes(key)){
        const rim=new lab.THREE.Box3().setFromObject(near.getObjectByName('scope-objective-rim'));
        const glass=new lab.THREE.Box3().setFromObject(near.getObjectByName('scope-objective-glass'));
        assert.ok(rim.containsBox(glass),key+' lens seated inside the visible housing');
      }
      assert.deepEqual(world.userData.muzzle.position.toArray(),prior.userData.muzzle.position.toArray());
      assert.equal(world.userData.sightY,prior.userData.sightY);
      assert.deepEqual(world.userData.sightAlignment,prior.userData.sightAlignment);
      assert.deepEqual(meta.rightAnchor,previousMeta.rightAnchor);
      assert.deepEqual(meta.leftGrip,previousMeta.leftGrip);
      assert.equal(meta.worldLength,previousMeta.worldLength);
      assert.ok(geo.attributes.position.array.every(Number.isFinite)&&geo.attributes.normal.array.every(Number.isFinite));
      assert.ok(geo.index.array.every(index=>index<geo.attributes.position.count));
      assert.equal(geo.groups.length,0);
      assert.equal(geo.index.array.BYTES_PER_ELEMENT,2);
      report[key]=[old.index.count/3,geo.index.count/3];
    }
    assert.equal(asset.has('carbine_core'),false);
    assert.equal(asset.has('pistol_core'),false);
    assert.equal(asset.has('rook117_core'),false);
    console.log(tree,JSON.stringify(report));
  });
}
