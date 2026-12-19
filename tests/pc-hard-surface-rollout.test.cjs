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
// The approved scoped exteriors replace only the player presentation.
const scopedParts={
  ranger:['Ranger','bed','saddle','pad'], tide:['Tide','bed','saddle','pad'],
  vantage:['Vantage','bed','saddle','pad'], pinion:['Talus','frame','stock','mantle'],
  longbow:['Blackpine','stock','furniture','upper']
};
function checkScopedPlayer(T,key,near,world,legacyNames){
  const [prefix,...shell]=scopedParts[key];
  const u=near.userData, archived=key==='pinion'||key==='longbow';
  assert.ok(u.fieldArm&&!u.emergencyModel&&(archived?u.archivedPlayer:u[key+'Art']),key);
  for(const part of legacyNames)assert.ok(!near.getObjectByName(part),key+' duplicated the old exterior');
  for(const role of ['left_glove','left_sleeve','right_glove','right_sleeve'])
    assert.ok(near.getObjectByName(key+'_'+role)?.isMesh,key+' '+role);
  const cycle=archived?'cycle':'latch';
  for(const role of [...shell,'optic',cycle,'exchange']){
    const part=near.getObjectByName(prefix+'-'+role);
    assert.ok(part?.isMesh&&part.material.userData.riftFinish,key+' '+role);
    const a=part.geometry.attributes;
    assert.ok(a.position.count>0&&a.position.array.every(Number.isFinite),key);
    assert.equal(a.uv.count,a.position.count);
    assert.equal(a[archived?'exterior':'riftResponse'].count,a.position.count);
  }
  assert.equal(near.getObjectByName(prefix+'-'+cycle).parent,u.ch);
  assert.ok(u.mag.getObjectByName(prefix+'-exchange')?.isMesh);
  near.updateMatrixWorld(true);
  const housing=new T.Box3().setFromObject(near.getObjectByName(prefix+'-optic'))
    .applyMatrix4(near.matrixWorld.clone().invert());
  assert.ok(housing.min.x<0&&housing.max.x>0&&housing.min.y<u.sightY&&housing.max.y>u.sightY,key+' sight axis');
  assert.equal(u.sightY,world.userData.sightY);
  // The two archived meshes have their own authored first-person tip offsets.
  const anchor=archived?(key==='pinion'?[0,.01,-.877]:[0,.012,-.982]):world.userData.muzzle.position.toArray();
  assert.ok(u.muzzle.position.distanceTo(new T.Vector3(...anchor))<1e-6,key+' muzzle bind');
}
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
      const near=c.SightlineFieldPlayers.has(key)
        ?c.SightlineFieldPlayers.build(key,{mGlove:c.mGlove,mSleeve:c.mSleeve})
        :c.buildRealismWeapon(key,false);
      assert.ok(near?.userData.hardSurface&&world.userData.hardSurface,key+' production art');
      const wanted=expected.map(part=>key+'_'+part).sort();
      for(const model of [near,world]){
        if(key==='falcon'&&model===near)continue;
        if(scopedParts[key]&&model===near){
          checkScopedPlayer(lab.THREE,key,near,world,wanted);
          continue;
        }
        const found=[],clothes=[];
        const fitted=model===near&&['stinger','aurora','rampart','smg','kestrel','mako','switchback','needle'].includes(key);
        model.traverse(node=>{
          if(!node.userData.sightlineBlenderSurface)return;
          if(fitted&&/_(glove|sleeve)$/.test(node.name))clothes.push(node.name);
          else found.push(node);
        });
        if(fitted){
          assert.deepEqual(clothes.sort(),['left_glove','left_sleeve','right_glove','right_sleeve'].map(s=>key+'_'+s));
        }
        if(key==='hawk'&&model===near){
          assert.deepEqual(found.map(o=>o.name).sort(),['hawk_left_sleeve','hawk_right_sleeve']);
          assert.ok(near.userData.hawkArt && near.userData.fieldArm);
          for(const name of wanted)assert.ok(!near.getObjectByName(name));
          for(const side of ['left','right'])assert.ok(near.getObjectByName('hawk_'+side+'_glove'));
          assert.equal(near.getObjectByName('Hawk-titanium').parent,near.userData.ch);
          c.installWeaponOptic(near,key);
          assert.deepEqual(near.userData.sightAlignment,world.userData.sightAlignment);
          assert.deepEqual(near.userData.muzzle.position.toArray(),world.userData.muzzle.position.toArray());
          continue;
        }
        if((key==='smg'||key==='kestrel'||key==='mako'||key==='switchback'||key==='needle')&&model===near){
          const rift=key==='kestrel',field=key==='mako'||key==='switchback'||key==='needle',prefix=key==='needle'?'Needle-':key==='switchback'?'Switchback-':field?'Mako-':rift?'Rift-':'Dusk-';
          assert.equal(found.length,0,key+' replaces only the player exterior');
          assert.ok((field?near.userData[key]:rift?near.userData.rift:near.userData.dusk) && near.userData.fieldArm);
          for(const suffix of rift||field?['storm','titanium','coal','trim']:['indigo','silver','coal']){
            const art=near.getObjectByName(prefix+suffix);
            assert.ok(art.isMesh && art.material.vertexColors);
          }
          for(const name of wanted){
            assert.ok(!near.getObjectByName(name));
            const original=asset.part(lab.THREE,name,false);
            assert.equal(original.material.map.name,key+'-albedo');
            assert.equal(original.material.normalMap.name,key+'-normal');
            assert.equal(original.material.roughnessMap,original.material.metalnessMap);
          }
          // buildWorldSourceWeapon has applied the selected appearance already.
          // buildRealismWeapon alone still holds the unmounted profile value.
          if(rift||field){
            assert.equal(near.userData.sightY,field ? .084 : .082);
            c.installWeaponOptic(near,key);
            assert.equal(near.userData.p10Id,world.userData.p10Id);
            assert.deepEqual(near.userData.sightAlignment,world.userData.sightAlignment);
          }
          assert.equal(near.userData.sightY,world.userData.sightY);
          assert.deepEqual(near.userData.muzzle.position.toArray(),world.userData.muzzle.position.toArray());
          continue;
        }
        if(key==='rampart'&&model===near){
          assert.equal(found.length,0,'Walnut replaces the original exterior in first person only');
          const shells=[];
          model.traverse(n=>{if(wanted.includes(n.name)&&n.isMesh&&n.material.vertexColors)shells.push(n.name);});
          assert.deepEqual(shells.sort(),wanted);
          assert.ok(near.getObjectByName('rampart-ridge'));
          continue;
        }
        assert.deepEqual(found.map(x=>x.name).sort(),wanted,key+' bound parts');
        for(const node of found){
          if(model===near&&key==='stinger'){
            assert.equal(node.material.map,found[0].material.map,'Stinger tints share the original atlas');
            assert.equal(node.material.normalMap,found[0].material.normalMap);
            assert.equal(node.material.roughnessMap,found[0].material.roughnessMap);
          }else assert.ok(node.material===found[0].material,key+' shared finish');
          if(model===near){
            assert.equal(node.material.map.name,key+'-albedo');
            assert.equal(node.material.normalMap.name,key+'-normal');
            assert.equal(node.material.roughnessMap,node.material.metalnessMap);
          }else assert.ok(node.material.vertexColors&&!node.material.normalMap&&!node.material.map);
        }
      }
      if(key==='falcon'){
        const u=near.userData;
        const names=['irons','bolt','mag','right_glove','left_glove','right_sleeve','left_sleeve'];
        for(const role of names)assert.ok(near.getObjectByName('falconfp_'+role),role);
        for(const role of ['left_glove','right_glove','left_sleeve']){
          const color=near.getObjectByName('falconfp_'+role).geometry.attributes.color.array;
          assert.ok(color.some(value=>value!==color[0]),role+' has authored surface shading');
        }
        // The two new player surfaces replace the original static trio.
        // Verify the retained source and the live articulation separately.
        const core=asset.part(lab.THREE,'falconfp_core',false).material;
        for(const role of ['core','fore','stock']){
          assert.equal(asset.part(lab.THREE,'falconfp_'+role,false).material,core);
          assert.ok(!near.getObjectByName('falconfp_'+role));
        }
        for(const role of ['irons','bolt','mag']){
          const part=near.getObjectByName('falconfp_'+role);
          assert.equal(part.geometry,asset.part(lab.THREE,'falconfp_'+role,false).geometry);
          assert.equal(part.material,u.falconIrons.material);
        }
        assert.ok(near.getObjectByName('Falcon-graphite') && near.getObjectByName('Falcon-limestone'));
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
      if(key==='hawk')assert.equal(world.getObjectByName('hawk_slide').parent,world.userData.ch);
      if(key==='rampart'){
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
