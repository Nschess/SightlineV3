'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { createHash, webcrypto } = require('node:crypto');
const test = require('node:test');
const { armature, poseActor } = require('./riptide-integration-harness.cjs');
const { createCanvas, useActualCarbine } = require('./riptide-carbine-fixture.cjs');

function buffer(bytes) {
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length);
}

for (const tree of ['www', 'phone-host']) {
  test(tree + ' validates the retired Rivet donor GLBs directly against the existing actor and damage rig', async t => {
    const lab = armature(tree, {createCanvas});
    const stock = armature(tree, {createCanvas});
    const {context:c, THREE:T} = lab;
    let fetched = 0;
    const images = new Map();
    Object.assign(c, {
      URLSearchParams, TextDecoder, Blob, AbortController, setTimeout, clearTimeout, crypto:webcrypto,
      fetch(file) {
        fetched++;
        return Promise.resolve({ok:true, arrayBuffer: () => buffer(fs.readFileSync(path.join(lab.assetDir,file)))});
      },
      URL: {
        createObjectURL(blob) {const key = 'blob:' + images.size; images.set(key,blob); return key;},
        revokeObjectURL(key) {images.delete(key);}
      },
      Image: class {set src(key) {if (images.has(key)) queueMicrotask(() => this.onload());}},
      LOBBY_PREVIEW: null,
      mpConnected: () => false,
      performance: {now: () => 0},
      CURMAP:{id:'courtyard'}, MAPD:{spawn:{x:0,z:0}}
    });
    vm.runInContext(lab.read('rivet-skeletal-runtime.js'),c);
    const runtime=c.SightlineRivetVisual;
    const ids=['rivet-cobalt','rivet-ember'];
    const assets=await Promise.all(ids.map(id=>runtime.load(T,id)));
    assert.equal(fetched,2);
    assert.equal(images.size,0);
    useActualCarbine(lab);
    useActualCarbine(stock);
    // Donors remain authoring inputs. Attach them directly for testing without
    // creating selectable identities or changing the private runtime roster.
    c.OPS.forEach(op=>{op.originalUniform=false;});

    for(const [index,id] of ids.entries()){
      const profile=runtime.profiles[id], bytes=fs.readFileSync(path.join(lab.assetDir,profile.file));
      assert.equal(createHash('sha256').update(bytes).digest('hex'),profile.hash);
      const asset=assets[index], shader={vertexShader:T.ShaderLib.standard.vertexShader,fragmentShader:T.ShaderLib.standard.fragmentShader};
      asset.mat.onBeforeCompile(shader,{getRenderTarget:()=>null,outputEncoding:T.LinearEncoding});
      assert.match(shader.vertexShader,/vRivetSurface = rivetSurface/);
      assert.match(shader.fragmentShader,/mapTexelToLinear\(texture2D\(map, vUv\)\)/);
      assert.match(shader.fragmentShader,/LinearTosRGB\( gl_FragColor \)/);
      assert.equal(asset.originalTriangles,10508);
      assert.equal(asset.weaponTriangles,640);
      assert.equal(asset.g.index.count/3,9868);
      assert.equal(Object.keys(asset.clips).length,7);
      assert.throws(()=>runtime.decode(T,buffer(bytes.subarray(0,-1))),/chunks/);

      assert.equal(c.opById(id),undefined);
      const attach=slot=>{
        const actor=c.mpEnsurePuppet(slot);
        actor.op={...actor.op,id};
        runtime.apply(actor,asset,T,c.SightlineThirdPersonHands);
        return actor;
      };
      const slot={name:id,op:3,team:1-index,id:50+index,skin:'default',bot:false};
      const actor=attach(slot), baseline=stock.context.mpEnsurePuppet(slot);
      assert.equal(actor.op.id,id);
      assert.ok(!baseline.op.reviewProxy);
      assert.equal(actor.riptideVisual.asset,asset);
      const rig=actor.riptideVisual;
      assert.equal(rig.meshes.length,1);
      assert.equal(rig.mesh.skeleton.bones.length,22);
      assert.equal(Object.keys(actor.riptideVisual.mesh.geometry.groups).length,0);
      assert.ok(!actor.meshes.includes(rig.mesh));
      const lengths=rig.bones.map(b=>b.position.length());
      const point=new T.Vector3(), origin=new T.Vector3(), scratch=new T.Vector3(), matrix=new T.Matrix4();
      let floorBone;
      function floorClearance(){
        let floor=Infinity;
        for(let n=0;n<asset.g.attributes.position.count;n++){
          runtime.skinVertex(rig.mesh,n,point,matrix,origin,scratch);
          assert.ok(Number.isFinite(point.length()));
          if(point.y<floor){floor=point.y;floorBone=rig.bones[asset.g.attributes.skinIndex.array[n*4]].name;}
        }
        return floor;
      }
      const metrics={};
      for(const [state,sample] of Object.entries({
        stand:{}, walk:{x:.12}, run:{x:.29}, aim:{pitch:.28}, crouch:{cr:1},
        prone:{cr:1,pr:1}, reload:{rl:.55}, jump:{y:.25}
      })){
        poseActor(lab,actor,state,24,sample);
        poseActor(stock,baseline,state,24,sample);
        assert.deepEqual(actor.g.position.toArray(),baseline.g.position.toArray());
        assert.deepEqual(Array.from(actor.meshes,m=>m.matrixWorld.toArray()),Array.from(baseline.meshes,m=>m.matrixWorld.toArray()));
        assert.ok(rig.bones.every((b,i)=>i===0||Math.abs(b.position.length()-lengths[i])<.001));
        assert.ok(rig.bones.every(b=>Math.abs(b.quaternion.length()-1)<.001));
        const floor=floorClearance();
        const [right,left]=['rightGrip','leftGrip'].map((key,i)=>{
          const wrist=rig.bones[i?8:12].getWorldPosition(new T.Vector3());
          const grip=actor.worldGun.localToWorld(new T.Vector3().fromArray(c.WORLD_WEAPON_META.carbine[key]));
          return wrist.distanceTo(grip);
        });
        metrics[state]=[floor,right,left].map(x=>+(x*1000).toFixed(1));
        assert.ok(floor+actor.g.position.y>=-.003,id+' '+state+' world floor penetration '+floor+' at '+floorBone);
        assert.ok(right<.005,id+' '+state+' firing hand stays on the weapon');
        if(state==='reload') assert.ok(left>.08&&left<.32,'intentional support-hand release');
        else assert.ok(left<.005,id+' '+state+' support hand stays on the weapon');
        const ray=new T.Raycaster();
        for(const x of [-.28,-.14,0,.14,.28]) for(const y of [.18,.82,1.42,1.72]){
          ray.set(new T.Vector3(actor.g.position.x+x,actor.g.position.y+y,actor.g.position.z-4),new T.Vector3(0,0,1));
          const target=meshes=>ray.intersectObjects(meshes).map(hit=>hit.distance);
          assert.deepEqual(target(actor.meshes),target(baseline.meshes),state+' ray outcome');
        }
      }
      t.diagnostic(id+' floor clearance, right and left wrist gaps in mm '+JSON.stringify(metrics));
      let transitionFloor=Infinity, floorStage;
      for(const [name,sample] of [
        ['crouch',{cr:1}],['prone',{pr:1,cr:1}],['crouch',{cr:1}],['stand',{}]
      ]){
        for(let frame=0;frame<12;frame++){
          poseActor(lab,actor,name,1,sample);
          const clearance=floorClearance();
          if(clearance<transitionFloor){transitionFloor=clearance;floorStage=[name,frame,floorBone,rig.floorOffset];}
        }
      }
      t.diagnostic(id+' lowest vertex across grounded transitions '+(transitionFloor*1000).toFixed(1)+' mm '+floorStage);
      assert.ok(transitionFloor>=-.004,id+' grounded transition floor penetration');
      const crouchSteps=new Set();
      poseActor(lab,actor,'walk',1,{cr:1,x:.08});
      for(let frame=0;frame<24;frame++){
        c.mpPuppetStep(actor,.05,1050);
        actor.buf.forEach(sample=>{sample.x+=.08;});
        crouchSteps.add(rig.bones[13].quaternion.x.toFixed(3));
        assert.ok(floorClearance()>=-.004,id+' crouch walk floor penetration');
      }
      assert.ok(crouchSteps.size>12,'locomotion changes the crouched stride');
      c.hurtGlow(actor,true); assert.equal(rig.mesh.material,asset.hurt);
      c.hurtGlow(actor,false); assert.equal(rig.mesh.material,asset.mat);
      const hits=[];
      rig.mesh.raycast(new T.Raycaster(),hits);
      assert.equal(hits.length,0);
      c.releaseRiptideVisual(actor);
      assert.equal(actor.riptideVisual,null);
      assert.ok(actor.meshes.every(m=>m.visible));
      assert.ok(!actor.g.children.includes(rig.mesh));
      const otherSlot={...slot,id:slot.id+10,op:1,skin:'default'};
      const otherActor=attach(otherSlot);
      const otherBaseline=stock.context.mpEnsurePuppet(otherSlot);
      assert.equal(otherActor.op.id,id);
      assert.equal(otherActor.baseOp.id,otherBaseline.op.id);
      assert.equal(otherActor.riptideVisual.asset,asset);
      assert.equal(otherActor.g.scale.y,otherBaseline.g.scale.y);
      assert.equal(otherActor.tpl.body.attributes.position.count,otherBaseline.tpl.body.attributes.position.count);
    }
  });
}

test('LAN rejects retired preview identities without changing the assigned operator', () => {
  const lab=armature('phone-host',{createCanvas});
  const {G,players,_t}=require(path.join(lab.assetDir,'server.js'));
  const fakeSocket={closed:false,backlog:0,sendFrame(){}};
  const player=_t.addPlayer(fakeSocket,'Rivet review');
  const phase=G.phase;
  player.protocol=_t.multiplayerProtocol;player.session='test-review-session';
  let seq=0;
  const send=(id,override)=>_t.onMessage(player,JSON.stringify({t:'cosmetic',reviewOperator:id,
    session:player.session,seq:++seq,...override}));
  try {
    G.phase='lobby';
    const assigned=player.op;
    const handle=player.team===0?'rivet-ember':'rivet-cobalt';
    send(player.team===0?'rivet-cobalt':'rivet-ember');
    send('constructor');
    send(handle,{session:'other'});
    assert.equal(player.reviewOperator,undefined);
    send(handle);
    assert.equal(player.reviewOperator,undefined);
    assert.equal(player.op,assigned);
    G.phase='live'; send('');
    assert.equal(player.reviewOperator,undefined);
    G.phase='lobby'; send('');
    assert.equal(player.reviewOperator,undefined);
    assert.equal(player.op,assigned);
  } finally {
    players.delete(player.id);
    G.phase=phase;
  }
});

test('the stock development host serves both pinned experimental models and the shared runtime', async () => {
  const lab=armature('phone-host',{createCanvas});
  const {server}=require(path.join(lab.assetDir,'server.js'));
  for(const [name,mime] of [['rivet-cobalt.glb','model/gltf-binary'],['rivet-ember.glb','model/gltf-binary'],['rivet-skeletal-runtime.js','application/javascript; charset=utf-8']]){
    const grabbed=await new Promise((resolve,reject)=>{
      let header;
      server.emit('request',{url:'/'+name,headers:{}},{
        writeHead(status, fields){header={status,mime:fields['content-type']};},
        end(body){resolve({header,body});}, destroy:reject
      });
    });
    assert.deepEqual(grabbed.header,{status:200,mime});
    assert.deepEqual(grabbed.body,fs.readFileSync(path.join(lab.assetDir,name)));
  }
});
