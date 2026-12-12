'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');
const { armature, poseActor } = require('./riptide-integration-harness.cjs');
const { createCanvas, useActualCarbine } = require('./riptide-carbine-fixture.cjs');

const poses = {
  stand: {}, walk: {x:.12}, run: {x:.29}, aim: {pitch:.28}, crouch: {cr:1},
  prone: {cr:1,pr:1}, reload: {rl:.55}, jump: {y:.25}
};

function setup(tree, canvas = createCanvas) {
  const lab = armature(tree,{createCanvas:canvas});
  const { context:game, THREE, read, assetDir } = lab;
  game.TextDecoder = TextDecoder;
  vm.runInContext(read('rivet-skeletal-runtime.js'),game);
  const runtime = game.SightlineRivetVisual;
  const bytes = fs.readFileSync(path.join(assetDir,'rivet-cobalt.glb'));
  const {clips,translations} = runtime.decode(THREE,bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength));
  game.rivetRuntime = runtime;
  // Exercise native authoring inputs directly. Those wardrobes are retired
  // from the ten-operator gameplay catalog, including via saved preferences.
  game.OPS.forEach(op=>{op.originalUniform=false;});
  game.selectedCharacterAsset=(op,tpl)=>game.nativeSkeletalClips&&runtime.cookCostume(THREE,op.id,tpl,game.nativeSkeletalClips);
  game.nativeSkeletalClips = {clips,rootY:translations[0][1]};
  useActualCarbine(lab);
  return lab;
}

function stockPuppet(lab, request) {
  const game = lab.context, donor = game.nativeSkeletalClips;
  game.nativeSkeletalClips = null;
  try { return game.mpEnsurePuppet(request); }
  finally { game.nativeSkeletalClips = donor; }
}

function verifyAuthoredBind(THREE, unit) {
  const { tpl, riptideVisual:rig } = unit;
  const { asset, mesh, bones } = rig, { attributes:g, index } = asset.g;
  assert.equal(asset.mat,tpl.mat);
  assert.equal(mesh.material.map,tpl.mat.map);
  assert.equal(asset.g.groups.length,0);
  assert.equal(rig.meshes.length,1);
  assert.equal(bones.length,22);
  assert.equal(rig.hands.length,2);
  assert.equal(unit.handRigR.parent,bones[12]);
  assert.equal(unit.handRigL.parent,bones[8]);
  assert.equal(unit.handRigR.userData.sourceSpec,tpl.handR);
  assert.equal(unit.handRigL.userData.sourceSpec,tpl.handL);
  assert.ok(unit.meshes.every(part=>!part.visible));
  const positions = [tpl.body,tpl.armL,tpl.legL,tpl.armR,tpl.legR];
  const offsets = [[0,0,0],tpl.armLAnchor,[-.14,.85,0],tpl.armRAnchor,[.14,.85,0]];
  const actual = new THREE.Vector3(), temp = new THREE.Vector3(), origin = new THREE.Vector3();
  const matrix = new THREE.Matrix4();
  bones.forEach((bone,i)=>{bone.position.fromArray(asset.translations[i]);bone.quaternion.identity();});
  unit.g.updateMatrixWorld(true);
  let vertex = 0, corner = 0, blended = 0;
  for (let part=0;part<positions.length;part++) {
    const src = positions[part], attrs = src.attributes, off = offsets[part];
    for(let i=0; i<src.index.count; i+=3) {
      const a=src.index.array[i];
      if(part===0 && src.userData.skinRegions[a] && attrs.position.getY(a)<.1)continue;
      for(let k=0;k<3;k++)assert.equal(index.array[corner++],src.index.array[i+k]+vertex);
    }
    for(let i=0; i<attrs.position.count; i++,vertex++){
      const start=vertex*4;
      assert.equal(g.skinWeight.array[start]+g.skinWeight.array[start+1],255);
      if(g.skinWeight.array[start] && g.skinWeight.array[start+1]) blended++;
      assert.ok(g.skinIndex.array[start]<22 && g.skinIndex.array[start+1]<22);
      assert.equal(g.uv.getX(vertex),attrs.uv.getX(i));
      assert.equal(g.uv.getY(vertex),attrs.uv.getY(i));
      assert.equal(g.color.getX(vertex),attrs.color.getX(i));
      assert.equal(g.color.getY(vertex),attrs.color.getY(i));
      assert.equal(g.color.getZ(vertex),attrs.color.getZ(i));
      const expected = [-off[0]-attrs.position.getX(i),off[1]+attrs.position.getY(i),-off[2]-attrs.position.getZ(i)];
      rig.runtime.skinVertex(mesh,vertex,actual,matrix,origin,temp);
      assert.ok(actual.distanceTo(temp.fromArray(expected))<.000001);
      assert.equal(g.normal.getX(vertex),-attrs.normal.getX(i));
      assert.equal(g.normal.getY(vertex),attrs.normal.getY(i));
      assert.equal(g.normal.getZ(vertex),-attrs.normal.getZ(i));
    }
  }
  assert.equal(corner,index.count);
  assert.ok(blended>30);
  return {triangles:index.count/3,bytes:index.array.byteLength+Object.values(g).reduce((sum,a)=>sum+a.array.byteLength,0)};
}

if (require.main===module) {
  for (const tree of ['www','phone-host']) for (const skin of ['default','vanguard','recon','hazmat']) {
    test(`${tree} ${skin} native authoring preserves binds, weapon contact and authoritative proxies`, t=>{
      const lab=setup(tree), {context:game,THREE:T}=lab;
      if(tree==='phone-host') {
        game.document.documentElement = {classList:{contains:name=>name==='touch-device'}};
        game.navigator = {deviceMemory:4,hardwareConcurrency:8}; // Exercise the production .55 touch tier.
      }
      let tested=0, minFloor=Infinity, maxGrip=0, maxBytes=0, maxTriangles=0;
      const body=new T.Vector3(), temp=new T.Vector3(), origin=new T.Vector3(), matrix=new T.Matrix4();
      for (const [team,faction] of ['red','blue'].entries()) for(const [index,base] of game.ROSTER[faction].entries()){
        if(skin==='default' && ['riptide','ashfall'].includes(base.id))continue; // Dedicated approved-asset tests cover these two.
        const op=game.SightlineCharacterSkins.operatorSlots[index];
        const slot={name:base.name,id:1,team,op,skin,bot:false};
        const live=game.mpEnsurePuppet(slot), stock=stockPuppet(lab,{...slot,id:2});
        const rig=live.riptideVisual, lengths=rig.bones.map(b=>b.position.length());
        const {triangles,bytes}=verifyAuthoredBind(T,live);
        const renderedVertices = new Set(rig.asset.g.index.array);
        maxTriangles=Math.max(maxTriangles,triangles); maxBytes=Math.max(maxBytes,bytes);
        for(const [pose,state] of Object.entries(poses)){
          poseActor(lab,live,pose,22,state); poseActor(lab,stock,pose,22,state);
          const label=`${live.op.id} ${pose}`;
          assert.deepEqual(Array.from(live.meshes,m=>m.matrixWorld.toArray()),Array.from(stock.meshes,m=>m.matrixWorld.toArray()),label+' damage transforms');
          assert.ok(rig.bones.every((b,i)=>i===0||Math.abs(lengths[i]-b.position.length())<.001),label+' fixed limb length');
          for(const [side,joint,name] of [[0,12,'rightGrip'],[1,8,'leftGrip']]){
            rig.bones[joint].getWorldPosition(body);
            const grip=live.worldGun.localToWorld(temp.fromArray(game.WORLD_WEAPON_META.carbine[name]));
            const gap=body.distanceTo(grip);
            if(side===1&&pose==='reload') assert.ok(gap>.08&&gap<.33,label+' intended release '+gap);
            else {maxGrip=Math.max(maxGrip,gap);assert.ok(gap<.008,label+' grip '+gap);}
          }
          let floor=Infinity;
          for(const i of renderedVertices){
            rig.runtime.skinVertex(rig.mesh,i,body,matrix,origin,temp);
            floor=Math.min(floor,body.y*live.g.scale.y);
          }
          if(pose!=='jump'){
            minFloor=Math.min(minFloor,floor);
            assert.ok(floor>=-.004,label+' floor '+floor);
          }
        }
        if(index===2) for(const [pose,state] of [['crouch',{cr:1}],['prone',{cr:1,pr:1}],['stand',{}]]){
          for(let frame=0;frame<10;frame++){
            poseActor(lab,live,pose,1,state);
            poseActor(lab,stock,pose,1,state);
            for(const i of renderedVertices){
              rig.runtime.skinVertex(rig.mesh,i,body,matrix,origin,temp);
              assert.ok(body.y*live.g.scale.y>=-.004,`${live.op.id} ${pose} transition frame ${frame} floor ${body.y}`);
            }
          }
          const raycaster=new T.Raycaster();
          for(const x of [-.2,0,.2]) for(const h of [.24,.86,1.56]){
            raycaster.set(new T.Vector3(live.g.position.x+x,live.g.position.y+h,live.g.position.z-3),new T.Vector3(0,0,1));
            const hit=actor=>raycaster.intersectObjects(actor.meshes).map(result=>result.distance);
            assert.deepEqual(hit(live),hit(stock),live.op.id+' sampled authoritative hits');
          }
        }
        game.releaseRiptideVisual(live);
        assert.equal(live.handRigR.parent,live.armR);
        assert.equal(live.handRigL.parent,live.armL);
        lab.scene.remove(live.g,stock.g);
        delete game.MP.puppets[1]; delete game.MP.puppets[2];
        tested++;
      }
      assert.equal(tested,skin==='default'?8:10);
      t.diagnostic(`${tested} appearances; ${maxTriangles} peak triangles; ${maxBytes} peak body buffer bytes; ${Math.round(minFloor*1000)} mm lowest floor; ${Math.round(maxGrip*1000)} mm max contact gap`);
    });
  }
  test('the native wardrobe pipeline can still update cloth and articulated gloves on an authoring actor',()=>{
    const lab=setup('phone-host'), {context:game}=lab;
    const request={id:5,team:0,op:4,skin:'default',name:'Ember',bot:false};
    const unit=game.mpEnsurePuppet(request), initial=unit.riptideVisual;
    const posed=game.mpEnsurePuppet({...request,skin:'hazmat'});
    assert.equal(posed,unit);
    assert.equal(unit.baseOp.id,'ember');
    assert.equal(unit.op.id,'ember__hazmat');
    assert.notEqual(unit.riptideVisual,initial);
    assert.equal(unit.riptideVisual.asset.mat,unit.tpl.mat);
    assert.equal(unit.handRigR.userData.sourceSpec,unit.tpl.handR);
    assert.ok(unit.meshes.every(part=>!part.visible));
    assert.ok(!unit.g.children.includes(initial.mesh));
  });
}

module.exports = {setup, stockPuppet, poses};
