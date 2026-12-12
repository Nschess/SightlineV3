'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const {armature,slice} = require('./riptide-integration-harness.cjs');
const {createCanvas} = require('./riptide-carbine-fixture.cjs');

function setup(tree,canvas=createCanvas) {
  const lab=armature(tree,{createCanvas:canvas});
  const {context:c,html,read}=lab;
  Object.assign(c,{P:{x:0,y:0,z:0,alive:true},hollowedReviewEnabled:true,performance:{now:()=>1000}});
  vm.runInContext(read('rivet-skeletal-runtime.js'),c);
  for(const bounds of [
    ['var ZT = {','var hordeWarmAppearances'],
    ['function mpEnsureZombie(', 'function mpZombieDown('],
    ['function outbreakArmyPartVisible(', 'function outbreakArmyHumans('],
    ['function outbreakPoolActor(', 'function outbreakActiveOrders('],
    ['function mpQueueRemotePose(', 'function mpPuppetStep('],
    ['function mpZWarn(', 'function mpUpdate('],
    ['function finishSpit(', 'var outbreakHuntStats']
  ])vm.runInContext(slice(html,...bounds),c);
  return lab;
}

function lowest(lab,rig) {
  const T=lab.THREE, a=new T.Vector3(), b=new T.Vector3(), out=new T.Vector3(), m=new T.Matrix4();
  let floor=Infinity;
  for(let i=0;i<rig.asset.g.attributes.position.count;i++){
    lab.context.SightlineRivetVisual.skinVertex(rig.mesh,i,out,m,a,b);
    out.applyMatrix4(rig.mesh.matrixWorld);
    floor=Math.min(floor,out.y);
  }
  return floor;
}

if(require.main===module)for(const tree of ['www','phone-host']){
  test(tree+' animates eight Hollowed appearances with fixed binds and the original damage proxies',t=>{
    const lab=setup(tree),{context:c,THREE:T}=lab;
    if(tree==='phone-host'){
      c.touchMode=true;c.document.documentElement={classList:{contains:name=>name==='touch-device'}};
      c.navigator={hardwareConcurrency:8,deviceMemory:4};
    }
    const profiles=new Map();
    for(const op of c.allZOps()){
      const type=c.ZKINDS.indexOf(op.ztype),id=2+op.zvar;
      const live=c.mpEnsureZombie(id,type), stock=c.mpEnsureZombie(id+2,type);stock.hollowedPoseEnabled=false;
      assert.equal(live.op.id,op.id);
      live.rise=stock.rise=0;
      live.phase=stock.phase=.2;
      const initial=[...live.meshes];
      const rigSpeed=c.ZT[op.ztype].spd;
      let minimum=Infinity;
      for(let i=0;i<72;i++){
        const at=1000+1000*i/60,z=-(rigSpeed*i)/60;
        for(const actor of [live,stock]) {
          c.mpQueueRemotePose(actor,at,0,0,z,0,0,0,0,true,0,false);
          c.mpPuppetStep(actor,1/60,at);
        }
        if(i===36)c.hollowedVisualCue(live,'melee',at/1000);
        lab.scene.updateMatrixWorld(true);
        assert.deepEqual(live.g.matrixWorld.toArray(),stock.g.matrixWorld.toArray());
        assert.deepEqual(Array.from(live.meshes,w=>w.matrixWorld.toArray()),Array.from(stock.meshes,w=>w.matrixWorld.toArray()));
        if(i%4===0) minimum=Math.min(minimum,lowest(lab,live.hollowedVisual));
      }
      const rig=live.hollowedVisual,{geometry}=rig.mesh;
      assert.equal(rig.bones.length,17);
      assert.deepEqual([...live.meshes],initial);
      assert.ok(live.meshes.every(m=>m.userData.walkerDamageGeometry&&!m.visible));
      assert.equal(rig.mesh.material.map,live.tpl.mat.map);
      assert.equal(geometry.groups.length,0);
      assert.equal(geometry.index.count,live.meshes.reduce((n,m)=>n+m.geometry.index.count,0));
      let offset=0;
      for(const [part,mesh] of live.meshes.entries()){
        const source=mesh.geometry.attributes, mapped=geometry.attributes;
        for(let i=0;i<source.position.count;i++){
          assert.ok(Math.abs(mapped.position.getX(offset+i)-(source.position.getX(i)+[0,-.14,.14][part]))<1e-6);
          assert.ok(Math.abs(mapped.position.getY(offset+i)-(source.position.getY(i)+(part?.85:0)))<1e-6);
          assert.equal(mapped.position.getZ(offset+i),source.position.getZ(i));
          assert.equal(mapped.uv.getX(offset+i),source.uv.getX(i));
          assert.equal(mapped.uv.getY(offset+i),source.uv.getY(i));
          for(let axis=0;axis<3;axis++){
            assert.equal(mapped.normal.array[(offset+i)*3+axis],source.normal.array[i*3+axis]);
            assert.equal(mapped.color.array[(offset+i)*3+axis],source.color.array[i*3+axis]);
          }
        }
        offset+=source.position.count;
      }
      assert.ok(rig.bones.every((b,i)=>i===0||i===4||Math.abs(b.position.length()-Math.hypot(...rig.asset.translations[i]))<.001));
      assert.ok(minimum>=-.02,`${op.id} floor ${minimum.toFixed(4)}`);
      assert.ok(rig.lastMelee>1 && rig.lastMelee<2);
      const ray=new T.Raycaster(new T.Vector3(0,1,live.z-4),new T.Vector3(0,0,1));
      assert.deepEqual(ray.intersectObjects(live.meshes).map(h=>h.distance),ray.intersectObjects(stock.meshes).map(h=>h.distance));
      assert.deepEqual(ray.intersectObject(rig.mesh),[]);
      assert.ok(rig.bones.some(b=>Math.abs(b.quaternion.x)>.04));
      profiles.set(op.ztype,[rig.asset.profile.stride,rig.asset.profile.stance,rig.asset.profile.arm]);
      const bytes=geometry.index.array.byteLength+Object.values(geometry.attributes).reduce((sum,a)=>sum+a.array.byteLength,0);
      t.diagnostic(`${op.id} ${geometry.index.count/3} triangles, ${bytes} shared geometry bytes, ${rig.updates}/72 pose updates, ${Math.round(minimum*1000)} mm lowest contact`);
      c.releaseRiptideVisual(live);
      assert.ok(live.meshes.every(m=>m.visible));
      assert.equal(live.hollowedVisual,null);
      lab.scene.remove(live.g,stock.g);
    }
    assert.equal(new Set(Array.from(profiles.values(),JSON.stringify)).size,4);
  });

  test(tree+' observes the existing Spitter warning and release and keeps far horde instancing eligible',()=>{
    const lab=setup(tree),{context:c,THREE:T}=lab;
    const actor=c.mpEnsureZombie(4,c.ZKINDS.indexOf('spitter'));
    actor.alive=true;actor.rise=0;
    const rays=new T.Raycaster(new T.Vector3(0,1,-3),new T.Vector3(0,0,1));
    const record=[0,0,0,100,3,0,1];
    Object.assign(c,{T:1,ADVINF:{records:[record]},HORDEVIEW:{views:{},list:[]},targetsDirty:false,
      interpMs:()=>0,effects:[],tvA:new T.Vector3(),tvB:new T.Vector3(),isUnder:()=>false,
      addTracer:()=>{},sfxNoise:()=>{},addPuff:()=>{},sfxTone:()=>{},showMsg:()=>{},SightlineCounterplay:{SPIT_RADIUS:1.4}});
    c.MP.on=true;c.MP.mode='outbreak';c.P.x=2;
    c.outbreakArmyAttach(0,actor);
    const hit=()=>rays.intersectObjects(actor.hitList).map(row=>row.distance);
    const before=hit();
    c.tickHollowed(actor,.016,0,5,1,true,'horde');
    const r=actor.hollowedVisual,rest=r.bones[4].position.z;
    assert.deepEqual(hit(),before);
    c.mpZWarn({id:actor.id,e:[2,0,0],ms:700});
    c.tickHollowed(actor,.016,0,5,1.60,true,'horde');
    assert.ok(r.bones[4].position.z<rest-.02);
    c.performance.now=()=>1700;
    c.mpZfx({id:actor.id,e:[2,1.3,0]});
    c.tickHollowed(actor,.016,0,5,1.7,true,'horde');
    assert.ok(r.bones[4].position.z<rest,'release retains the charged posture on the first frame');
    c.tickHollowed(actor,.016,0,5,1.79,true,'horde');
    assert.ok(r.bones[4].position.z>rest);
    c.tickHollowed(actor,.016,0,5,2.2,true,'horde');
    assert.equal(r.bones[4].position.z,rest);
    c.tickHollowed(actor,.016,0,52,2.3,false,'horde');
    assert.equal(actor.hollowedVisual,null);
    assert.ok(actor._hordeParts.every(part=>!part.isSkinnedMesh&&c.outbreakArmyPartVisible(part,actor.g)));
    assert.deepEqual(hit(),before);
    c.tickHollowed(actor,.016,0,5,3,true,'horde');
    const last=actor.hollowedVisual;
    let disposed=0;
    const dispose=last.mesh.skeleton.dispose.bind(last.mesh.skeleton);
    last.mesh.skeleton.dispose=()=>{disposed++;dispose();};
    c.ADVOUT={ready:true};c.outbreakEnabled=()=>true;
    c.outbreakPoolActor(0,actor);
    assert.equal(disposed,1);
    assert.equal(actor.hollowedVisual,null);
    assert.equal(c.outbreakTakeActor(0,record),actor);
    assert.equal(actor.hollowedCue,null);
    c.tickHollowed(actor,.016,0,5,4,true,'horde');
    assert.equal(actor.hollowedVisual.asset,last.asset,'restored actor shares its original visual weights');
  });

  test(tree+' maps a sparse LAN melee stamp to presentation time once and observes the Offline spit release',()=>{
    const lab=setup(tree),{context:c,THREE:T}=lab;
    c.MP.on=true;c.MP.mode='outbreak';c.MP.snapN=0;
    c.mpSnapshot({n:1,st:710,a:[],z:[[2,0,0,0,0,0,690]]});
    const actor=c.MP.zombies[2];actor.rise=0;
    assert.equal(actor.hollowedCue.melee,.98);
    c.mpPuppetStep(actor,1/60,970);
    assert.equal(actor.hollowedVisual.lastMelee,-Infinity);
    c.performance.now=()=>1020;
    c.mpSnapshot({n:2,st:730,a:[],z:[[2,0,0,0,0,0,690]]});
    c.mpPuppetStep(actor,1/60,1000);
    assert.equal(actor.hollowedVisual.lastMelee,.98);
    assert.equal(actor.hollowedCue.melee,.98);
    const victim=c.P, spitter=c.mpEnsureZombie(10,3);
    spitter.alive=true;spitter.rise=0;spitter.dP=8;spitter.spitAim={x:0,y:0,z:0,wait:.05};
    Object.assign(c,{T:2,effects:[],tvA:new T.Vector3(),tvB:new T.Vector3(),addTracer:()=>{},sfxNoise:()=>{},
      R:{diff:'normal'},DIFF:{normal:{dmg:1}},SightlineCounterplay:{spitHits:(_aim,target)=>target===victim}});
    let damage=0;c.hurtPlayer=()=>damage++;
    c.finishSpit(spitter,.03);
    assert.equal(spitter.hollowedCue,undefined);
    assert.equal(damage,0);
    c.T=2.03;c.finishSpit(spitter,.03);
    assert.equal(spitter.hollowedCue.spit,2.03);
    assert.equal(damage,1);
  });
}

if(require.main===module)test('standard touch cadence shares at most eight weighted assets and bypasses far poses for a 64-actor sample',t=>{
  const {context:c}=setup('phone-host');
  c.touchMode=true;
  const actors=Array.from({length:64},(_,id)=>{
    const a=c.mpEnsureZombie(id,(id>>1)%4);a.alive=true;a.rise=0;return a;
  });
  const milliseconds=[];
  for(let i=0;i<120;i++){
    const begin=performance.now();
    for(const [n,actor] of actors.entries()){
      c.tickHollowed(actor,1/60,2.2,[8,22,34,64][n>>4],i/60,true,'lan');
    }
    if(i>=15)milliseconds.push(performance.now()-begin);
  }
  const mounted=actors.filter(actor=>actor.hollowedVisual);
  assert.equal(mounted.length,48);
  assert.equal(new Set(mounted.map(actor=>actor.hollowedVisual.asset)).size,8);
  const updates=[0,16,32].map(i=>actors[i].hollowedVisual.updates);
  assert.ok(updates[0]<=61&&updates[0]>updates[1]&&updates[1]>updates[2]);
  milliseconds.sort((a,b)=>a-b);
  const p95=milliseconds[Math.floor(milliseconds.length*.95)];
  t.diagnostic(`Updates per actor / 120 frames at 8, 22, 34 and 64 m: ${updates.join(', ')}, 0. Node batch p95 ${p95.toFixed(2)} ms (no WebGL).`);
});

if(require.main===module)test('Hollowed detail hysteresis shows exactly one body path and remounts the cached geometry',()=>{
  const {context:c}=setup('phone-host');
  const actor=c.mpEnsureZombie(2,0);actor.alive=true;actor.rise=0;
  const step=(distance,at)=>c.tickHollowed(actor,1/60,2.2,distance,at,true,'lan');
  step(36,1);
  const high=actor.hollowedVisual;
  assert.ok(high.mesh.visible&&actor.g.children.includes(high.mesh));
  assert.ok(actor.meshes.every(mesh=>!mesh.visible));
  step(41,2);
  assert.equal(actor.hollowedVisual,high);
  step(44,3);
  assert.equal(actor.hollowedVisual,null);
  assert.ok(!actor.g.children.includes(high.mesh));
  assert.ok(actor.meshes.every(mesh=>mesh.visible));
  step(40,4);
  assert.equal(actor.hollowedVisual,null);
  step(37,5);
  assert.equal(actor.hollowedVisual.asset,high.asset);
  assert.ok(actor.hollowedVisual.mesh.visible&&actor.meshes.every(mesh=>!mesh.visible));
});

if(require.main===module)test('Walker and Spitter maintain grounded stance through reachable flat-ground strides',t=>{
  const {context:c,scene,THREE:T}=setup('phone-host');
  c.touchMode=true;
  const point=new T.Vector3();
  for(const type of ['walker','spitter']){
    const actor=c.mpEnsureZombie(type==='walker'?20:22,c.ZKINDS.indexOf(type));actor.alive=true;actor.rise=0;
    const anchors=[new T.Vector3(),new T.Vector3()], planted=[false,false], worst=[0,0];
    const dt=1/60,speed=c.ZT[type].spd;
    let lastUpdate=-1;
    for(let frame=0;frame<240;frame++){
      actor.g.position.z=-speed*frame*dt;
      c.tickHollowed(actor,dt,speed,8,frame*dt,true,'flat-stance');
      const rig=actor.hollowedVisual;
      if(frame<60||rig.updates===lastUpdate)continue;
      lastUpdate=rig.updates;scene.updateMatrixWorld(true);
      for(let side=0;side<2;side++){
        const phase=(rig.phase+side*.5+(type==='walker'&&side?.08:0))%1;
        if(phase<=.1||phase>=rig.asset.profile.stance-.1){planted[side]=false;continue;}
        point.setFromMatrixPosition(rig.bones[side?16:13].matrixWorld);
        if(!planted[side])anchors[side].copy(point);
        worst[side]=Math.max(worst[side],Math.hypot(point.x-anchors[side].x,point.z-anchors[side].z));
        planted[side]=true;
      }
    }
    t.diagnostic(`${type} max midstance ankle drift ${worst.map(x=>Math.round(x*1000)).join('/')} mm`);
    assert.ok(Math.max(...worst)<.060,`${type} midstance drift ${worst}`);
  }
});

if(require.main===module)test('the development host adds the sparse visual stamp only after the normal melee resolves',()=>{
  const lab=setup('phone-host');
  const {G,players,_t}=require(path.join(lab.assetDir,'server.js'));
  const snapshots=[];
  const socket={closed:false,backlog:0,text(){},sendFrame(frame){
    const size=frame[1]&127, header=size<126?2:size===126?4:10;
    const msg=JSON.parse(frame.subarray(header).toString());
    if(msg.t==='s')snapshots.push(msg);
    return true;
  }};
  players.clear();G.mode='outbreak';G.map='courtyard';G.phase='live';
  const p={id:9001,team:0,x:0,y:0,z:36,hp:100,armor:0,alive:true,bot:false,c:socket,hist:[],cur:'pistol'};
  players.set(p.id,p);
  try{
    _t.obReset();_t.OB.phase='fight';
    const z=_t.makeZ(1.45,36,'walker',1);z.rise=0;z.tgt=p;z.atkT=5;
    const hunt=require(path.join(lab.assetDir,'zombie-hunt.js'));
    hunt.seen(z.hunt,p,Date.now());
    for(let i=0;i<4;i++)_t.tickBody();
    assert.ok(snapshots.some(msg=>msg.z?.some(row=>row[0]===z.id&&row.length===6)));
    assert.equal(p.hp,100);
    z.atkT=0;
    _t.stepZombies(.02);
    assert.equal(p.hp,100-z.t.dmg*z.dmgK);
    assert.ok(Number.isSafeInteger(z.visualStrikeAt));
    for(let i=0;i<4;i++)_t.tickBody();
    const row=snapshots.at(-1).z.find(entry=>entry[0]===z.id);
    assert.equal(row.length,7);
    assert.equal(row[6],z.visualStrikeAt);
    z.visualStrikeAt-=1000;
    for(let i=0;i<4;i++)_t.tickBody();
    assert.equal(snapshots.at(-1).z.find(entry=>entry[0]===z.id).length,6,'pooled rows discard expired cues');
    assert.equal(p.hp,100-z.t.dmg*z.dmgK);
  }finally{
    players.clear();_t.obReset();G.phase='lobby';G.mode='versus';
  }
});

if(require.main===module)for(const tree of ['www','phone-host']){
  test(tree+' slow Walker keeps rendered boot contact and a continuous head turn',()=>{
    const {context:c,scene,THREE:T}=setup(tree);
    for(let appearance=0;appearance<2;appearance++){
      const actor=c.mpEnsureZombie(10+appearance,c.ZKINDS.indexOf('walker'));
      actor.rise=0;actor.phase=.2;
      const anchors=[[],[]], point=new T.Vector3(), origin=new T.Vector3(), scratch=new T.Vector3();
      const matrix=new T.Matrix4();
      let soles;
      function soleVertices(rig){
        const p=rig.mesh.geometry.attributes.position;
        let offset=actor.tpl.body.attributes.position.count;
        return [actor.tpl.legL,actor.tpl.legR].map((geometry,side)=>{
          const vertices=[],end=offset+geometry.attributes.position.count;
          for(;offset<end;offset++)if(p.getY(offset)<=rig.asset.sole[side]+.010)vertices.push(offset);
          assert.ok(vertices.length>=3);
          return vertices;
        });
      }
      let maxDrift=0,headSeam=0,lastPhase=0,headYaw=0,wraps=0,contacts=0,lastUpdate=-1;
      for(let frame=0;frame<248;frame++){
        const at=1000+frame*1000/60,z=-.8*frame/60;
        c.mpQueueRemotePose(actor,at,0,0,z,0,0,0,0,true,0,false);
        c.mpPuppetStep(actor,1/60,at);
        const rig=actor.hollowedVisual;
        if(frame<60||lastUpdate===rig.updates)continue;
        scene.updateMatrixWorld(true);lastUpdate=rig.updates;
        soles??=soleVertices(rig);
        const yaw=rig.bones[3].rotation.y;
        if(rig.phase<lastPhase){headSeam=Math.max(headSeam,Math.abs(yaw-headYaw));wraps++;}
        lastPhase=rig.phase;headYaw=yaw;
        for(let side=0;side<2;side++){
          const legPhase=(rig.phase+side*.58)%1;
          if(legPhase<=.10||legPhase>=rig.asset.profile.stance-.10){anchors[side]=[];continue;}
          for(const [i,index] of soles[side].entries()){
            c.SightlineRivetVisual.skinVertex(rig.mesh,index,point,matrix,origin,scratch);
            point.applyMatrix4(rig.mesh.matrixWorld);
            const anchor=anchors[side][i]??(anchors[side][i]=point.clone());
            maxDrift=Math.max(maxDrift,Math.hypot(point.x-anchor.x,point.z-anchor.z));
            assert.ok(point.y>-.002&&point.y<.020,'the boot sole stays near the ground during stance');
            contacts++;
          }
        }
      }
      assert.ok(wraps>=2&&contacts>=50,'captured full walking cycles and planted samples');
      assert.ok(maxDrift<.04,`slow Walker appearance ${appearance} drift ${(1000*maxDrift).toFixed(1)} mm`);
      assert.ok(headSeam<.05,`Walker head snapped ${(headSeam*180/Math.PI).toFixed(1)} degrees at stride wrap`);
    }
  });
}

if(require.main===module)for(const tree of ['www','phone-host']){
  test(tree+' pilot factory uses weighted Hollowed poses under normal launch routing',()=>{
    const {context:c}=setup(tree);
    c.hollowedReviewEnabled=false;
    assert.equal(c.location.search,'');
    for(let type=0;type<c.ZKINDS.length;type++){
      const actor=c.mpEnsureZombie(20+type*2,type);actor.rise=0;
      c.mpQueueRemotePose(actor,1000,0,0,-5,0,0,0,0,true,0,false);
      c.mpPuppetStep(actor,1/60,1000);
      assert.equal(actor.hollowedPoseEnabled,true);
      assert.ok(actor.hollowedVisual);
    }
  });

  for(const kind of ['walker','sprinter','brute'])test(tree+' '+kind+' LAN strike reaches near-full visual contact from the received cue',()=>{
    const {context:c}=setup(tree);
    c.MP.on=true;c.MP.mode='outbreak';c.MP.snapN=0;
    const id=12, strikeStamp=2000, joints=[1,5,6,8,9];
    let nextPacket=1600,sequence=0,maxStep=0,eventStep=Infinity,peak=0,earlyPeak=0,recovered=Infinity;
    let baseline,previous,firstCueTime;
    const receive=time=>{
      c.performance.now=()=>time+300;
      // Hold the impact stamp over successive snapshots. The first arrives
      // 40 ms after the hit, as happens with a dropped snapshot.
      const row=[id,c.ZKINDS.indexOf(kind),0,0,0,0];
      if(time>=strikeStamp+40&&time<=strikeStamp+360)row.push(strikeStamp);
      c.mpSnapshot({n:++sequence,st:time,a:[],z:[row]});
    };
    for(let at=1900;at<=(kind==='brute'?2900:2700);at+=1000/60){
      while(nextPacket+300<=at+1e-6){receive(nextPacket);nextPacket+=40;}
      const actor=c.MP.zombies[id];actor.rise=0;
      c.mpPuppetStep(actor,1/60,at-20);
      const rig=actor.hollowedVisual, pose=joints.map(i=>rig.bones[i].quaternion.clone());
      const distance=from=>Math.max(...pose.map((q,i)=>q.angleTo(from[i])*180/Math.PI));
      if(rig.lastMelee===-Infinity)baseline=pose;
      else{
        if(firstCueTime===undefined){firstCueTime=at;eventStep=distance(previous);}
        const elapsed=at-firstCueTime;
        maxStep=Math.max(maxStep,distance(previous));
        peak=Math.max(peak,distance(baseline));
        if(elapsed<=(kind==='brute'?105:85))earlyPeak=Math.max(earlyPeak,distance(baseline));
        if(elapsed>=(kind==='brute'?500:340))recovered=Math.min(recovered,distance(baseline));
      }
      previous=pose;
    }
    assert.ok(Number.isFinite(firstCueTime),'received and consumed the authoritative cue');
    assert.ok(eventStep<7,'first cue stepped '+eventStep.toFixed(2)+' degrees');
    assert.ok(maxStep<23,'peak frame step '+maxStep.toFixed(2)+' degrees');
    assert.ok(earlyPeak>=.9*peak,'early contact only reached '+earlyPeak.toFixed(2)+' of '+peak.toFixed(2)+' degrees');
    assert.ok(peak>25&&recovered<3,'readable extension followed by a return to idle');
  });
}


if(require.main===module)test('Sprinter soles track the displayed root during a slow lateral attack orbit',()=>{
  const {context:c,scene,THREE:T}=setup('phone-host');
  const actor=c.mpEnsureZombie(19,c.ZKINDS.indexOf('sprinter'));
  actor.rise=0;actor.phase=.2;
  const offsets=[[],[]], skinned=new T.Vector3(), origin=new T.Vector3(), work=new T.Vector3(), matrix=new T.Matrix4();
  let soles,contactFrames=0,drift=0,seam=0,previousPhase=0,previousYaw=0,lastUpdate=-1;
  for(let f=0;f<235;f++){
    const at=1000+f*1000/60;
    c.mpQueueRemotePose(actor,at,-.9*f/60,0,0,0,0,0,0,true,0,false);
    c.mpPuppetStep(actor,1/60,at);
    const rig=actor.hollowedVisual,mesh=rig.mesh;
    if(f<60||rig.updates===lastUpdate)continue;
    lastUpdate=rig.updates;scene.updateMatrixWorld(true);
    const yaw=rig.bones[3].rotation.y;
    if(rig.phase<previousPhase)seam=Math.max(seam,Math.abs(yaw-previousYaw));
    previousPhase=rig.phase;previousYaw=yaw;
    if(!soles){
      let offset=actor.tpl.body.attributes.position.count;
      const attr=mesh.geometry.attributes.position;
      soles=[actor.tpl.legL,actor.tpl.legR].map((g,side)=>{
        const verts=[],end=offset+g.attributes.position.count;
        for(;offset<end;offset++)if(attr.getY(offset)<=rig.asset.sole[side]+.012)verts.push(offset);
        assert.ok(verts.length>=3);return verts;
      });
    }
    for(let side=0;side<2;side++){
      const phase=(rig.phase+.5*side)%1;
      if(phase<=.07||phase>=.33){offsets[side]=[];continue;}
      contactFrames++;
      for(const [i,v] of soles[side].entries()){
        c.SightlineRivetVisual.skinVertex(mesh,v,skinned,matrix,origin,work);
        skinned.applyMatrix4(mesh.matrixWorld);
        const point=offsets[side][i]??(offsets[side][i]=skinned.clone());
        drift=Math.max(drift,Math.hypot(skinned.x-point.x,skinned.z-point.z));
        assert.ok(skinned.y>-.002&&skinned.y<.020);
      }
    }
  }
  assert.ok(contactFrames>35);
  assert.ok(drift<.05,'Sprinter sole drift during orbit '+(drift*1000).toFixed(1)+' mm');
  assert.ok(seam<.05,'Sprinter head discontinuity '+(seam*180/Math.PI).toFixed(1)+' degrees');
});


if(require.main===module)test('Brute soles track the displayed root during a slow lateral attack orbit',()=>{
  const {context:c,scene,THREE:T}=setup('phone-host');
  const actor=c.mpEnsureZombie(19,c.ZKINDS.indexOf('brute'));
  actor.rise=0;actor.phase=.2;
  const offsets=[[],[]], skinned=new T.Vector3(), origin=new T.Vector3(), work=new T.Vector3(), matrix=new T.Matrix4();
  let soles,contactFrames=0,drift=0,seam=0,previousPhase=0,previousYaw=0,lastUpdate=-1;
  for(let f=0;f<235;f++){
    const at=1000+f*1000/60;
    c.mpQueueRemotePose(actor,at,-.48*f/60,0,0,0,0,0,0,true,0,false);
    c.mpPuppetStep(actor,1/60,at);
    const rig=actor.hollowedVisual,mesh=rig.mesh;
    if(f<60||rig.updates===lastUpdate)continue;
    lastUpdate=rig.updates;scene.updateMatrixWorld(true);
    const yaw=rig.bones[3].rotation.y;
    if(rig.phase<previousPhase)seam=Math.max(seam,Math.abs(yaw-previousYaw));
    previousPhase=rig.phase;previousYaw=yaw;
    if(!soles){
      let offset=actor.tpl.body.attributes.position.count;
      const attr=mesh.geometry.attributes.position;
      soles=[actor.tpl.legL,actor.tpl.legR].map((g,side)=>{
        const verts=[],end=offset+g.attributes.position.count;
        for(;offset<end;offset++)if(attr.getY(offset)<=rig.asset.sole[side]+.012)verts.push(offset);
        assert.ok(verts.length>=3);return verts;
      });
    }
    for(let side=0;side<2;side++){
      const phase=(rig.phase+.5*side)%1;
      if(phase<=.10||phase>=.58){offsets[side]=[];continue;}
      contactFrames++;
      for(const [i,v] of soles[side].entries()){
        c.SightlineRivetVisual.skinVertex(mesh,v,skinned,matrix,origin,work);
        skinned.applyMatrix4(mesh.matrixWorld);
        const point=offsets[side][i]??(offsets[side][i]=skinned.clone());
        drift=Math.max(drift,Math.hypot(skinned.x-point.x,skinned.z-point.z));
        assert.ok(skinned.y>-.002&&skinned.y<.020);
      }
    }
  }
  assert.ok(contactFrames>35);
  assert.ok(drift<.05,'Brute sole drift during orbit '+(drift*1000).toFixed(1)+' mm');
  assert.ok(seam<.05,'Brute head discontinuity '+(seam*180/Math.PI).toFixed(1)+' degrees');
});


if(require.main===module)test('Offline Brute extends smoothly on the existing authoritative damage frame',()=>{
  const lab=setup('www'),{context:c,html}=lab;
  const actor=c.mpEnsureZombie(18,c.ZKINDS.indexOf('brute'));
  actor.alive=true;actor.rise=0;actor.atkT=0;actor.dmgK=1;
  c.P.x=0;c.P.z=-1.85;
  const hits=[],angles=[];
  let previous;
  Object.assign(c,{R:{diff:'normal'},DIFF:{normal:{dmg:1}},losClear:()=>true,
    zombieSound:()=>{},clawSfx:()=>{},hurtPlayer(damage){hits.push({time:c.T,damage});}});
  vm.runInContext(slice(html,'function zombieAttackSchedule(','function zombiePoseTick('),c);
  const dt=1/60;
  for(let frame=0;frame<62;frame++){
    c.T=frame*dt;
    if(frame===15)c.zombieAttackSchedule(actor,c.P,dt);
    else c.zombieAttackAdvance(actor,dt);
    c.tickHollowed(actor,dt,0,4,c.T,true,'offline');
    const pose=[1,5,6,8,9].map(i=>actor.hollowedVisual.bones[i].quaternion.clone());
    angles.push(previous?Math.max(...pose.map((q,i)=>q.angleTo(previous[i]))):0);
    previous=pose;
  }
  assert.deepEqual(hits,[{time:.6,damage:34}]);
  assert.equal(actor.hollowedVisual.lastMelee,.6);
  assert.ok(Math.max(...angles)<.22,'Brute Offline swing snapped by '+(Math.max(...angles)*180/Math.PI).toFixed(1)+' degrees');
});

if(require.main===module)test('Spitter soles track the displayed root during a slow lateral attack orbit',()=>{
  const {context:c,scene,THREE:T}=setup('phone-host');
  const actor=c.mpEnsureZombie(19,c.ZKINDS.indexOf('spitter'));
  actor.rise=0;actor.phase=.2;
  const offsets=[[],[]], skinned=new T.Vector3(), origin=new T.Vector3(), work=new T.Vector3(), matrix=new T.Matrix4();
  let soles,contactFrames=0,drift=0,seam=0,previousPhase=0,previousYaw=0,lastUpdate=-1;
  for(let f=0;f<235;f++){
    const at=1000+f*1000/60;
    c.mpQueueRemotePose(actor,at,-.35*f/60,0,0,0,0,0,0,true,0,false);
    c.mpPuppetStep(actor,1/60,at);
    const rig=actor.hollowedVisual,mesh=rig.mesh;
    if(f<60||rig.updates===lastUpdate)continue;
    lastUpdate=rig.updates;scene.updateMatrixWorld(true);
    const yaw=rig.bones[3].rotation.y;
    if(rig.phase<previousPhase)seam=Math.max(seam,Math.abs(yaw-previousYaw));
    previousPhase=rig.phase;previousYaw=yaw;
    if(!soles){
      let offset=actor.tpl.body.attributes.position.count;
      const attr=mesh.geometry.attributes.position;
      soles=[actor.tpl.legL,actor.tpl.legR].map((g,side)=>{
        const verts=[],end=offset+g.attributes.position.count;
        for(;offset<end;offset++)if(attr.getY(offset)<=rig.asset.sole[side]+.012)verts.push(offset);
        assert.ok(verts.length>=3);return verts;
      });
    }
    for(let side=0;side<2;side++){
      const phase=(rig.phase+.5*side)%1;
      if(phase<=.10||phase>=.61){offsets[side]=[];continue;}
      contactFrames++;
      for(const [i,v] of soles[side].entries()){
        c.SightlineRivetVisual.skinVertex(mesh,v,skinned,matrix,origin,work);
        skinned.applyMatrix4(mesh.matrixWorld);
        const point=offsets[side][i]??(offsets[side][i]=skinned.clone());
        drift=Math.max(drift,Math.hypot(skinned.x-point.x,skinned.z-point.z));
        assert.ok(skinned.y>-.002&&skinned.y<.020);
      }
    }
  }
  assert.ok(contactFrames>35);
  assert.ok(drift<.05,'Spitter sole drift during orbit '+(drift*1000).toFixed(1)+' mm');
  assert.ok(seam<.05,'Spitter head discontinuity '+(seam*180/Math.PI).toFixed(1)+' degrees');
});


if(require.main===module)for(const tree of ['www','phone-host']){
  test(tree+' Spitter charge releases smoothly on the existing tracer event or expires without firing',()=>{
    const lab=setup(tree),{context:c,THREE:T}=lab;
    for(const mode of ['offline','lan','late','missing']){
      const actor=c.mpEnsureZombie(21,c.ZKINDS.indexOf('spitter'));
      actor.alive=true;actor.rise=0;actor.dP=8;actor.x=actor.y=actor.z=0;
      c.MP.on=mode!=='offline';c.MP.mode='outbreak';
      let tracers=0,hits=0;
      Object.assign(c,{interpMs:()=>0,effects:[],tvA:new T.Vector3(),tvB:new T.Vector3(),
        addTracer(from,to){
          tracers++;
          assert.deepEqual(from.toArray(),[0,1.4,0]);
          assert.deepEqual(to.toArray(),[0,1.3,-8]);
        },sfxNoise(){},addPuff(){},sfxTone(){},showMsg(){},R:{diff:'normal'},DIFF:{normal:{dmg:1}},
        hurtPlayer(){hits++;},SightlineCounterplay:{SPIT_RADIUS:1.4,spitHits:(_aim,v)=>v===c.P}});
      const dt=1/60, shot=mode==='late'?47:42;
      let charged=false,extended=false,previous,rig;
      for(let f=0;f<=85;f++){
        c.T=1+f*dt;c.performance.now=()=>c.T*1000;
        if(!f){
          if(c.MP.on)c.mpZWarn({id:actor.id,e:[0,0,-8],ms:700});
          else actor.spitAim={x:0,y:0,z:-8,wait:.7};
        }else if(!c.MP.on)c.finishSpit(actor,dt);
        else if(f===shot&&mode!=='missing')c.mpZfx({id:actor.id,e:[0,1.3,-8]});
        c.tickHollowed(actor,dt,0,8,c.T,true,c.MP.on?'lan':'offline');
        rig=actor.hollowedVisual;
        const throat=rig.bones[4].position.z-rig.asset.translations[4][2];
        if(f===shot-1)charged=throat<-.035;
        if(f===shot&&mode!=='missing'){
          assert.equal(tracers,1);
          assert.equal(hits,c.MP.on?0:1);
          assert.ok(Math.abs(throat-previous)<.005,'throat snapped at the tracer event');
        }
        if(f>shot&&f<=shot+7&&throat>.01)extended=true;
        previous=throat;
      }
      assert.ok(charged);
      assert.equal(extended,mode!=='missing');
      assert.equal(tracers,mode==='missing'?0:1);
      assert.ok(Math.abs(previous)<.001);
      c.SightlineRivetVisual.releaseHollowed(actor);
      lab.scene.remove(actor.g);delete c.MP.zombies[actor.id];
    }
  });
}

if(require.main===module)test('PC Hollowed directional hits and falls reach the visual bones without moving the hit proxies',()=>{
  const lab=setup('www'),{context:c}=lab,cues=[];
  Object.assign(c,{PC_ARSENAL_ENABLED:true,T:1,interpMs:()=>0,zombieSound:(_actor,event)=>cues.push(event)});
  for(let type=0;type<4;type++){
    const a=c.mpEnsureZombie(2+type*2,type);
    c.T=1;
    a.alive=true;a.rise=0;a.mp=false;
    c.tickHollowed(a,.017,0,8,1,true,'offline');
    const bones=a.hollowedVisual.bones;
    const proxies=()=>a.meshes.map(m=>[...m.position.toArray(),...m.quaternion.toArray()]);
    const before=proxies();
    c.pcHollowedHit(a,{x:4,z:0},false);
    c.tickHollowed(a,.05,0,8,1.05,true,'offline');
    const right=bones[1].rotation.z;
    c.T=1.07;
    c.pcHollowedHit(a,{x:-4,z:0},false);
    c.tickHollowed(a,.05,0,8,1.12,true,'offline');
    assert.ok(right<-.07&&bones[1].rotation.z>.07,a.ztype);
    assert.deepEqual(proxies(),before);
    c.hollowedVisualCue(a,'melee',1.13);
    if(a.ztype==='spitter')c.hollowedVisualCue(a,'spit',1.14);
    c.pcHollowedHit(a,{x:4,z:0},true);
    c.pcHollowedHit(a,{x:4,z:0},true);
    const arm=bones[5].rotation.x;
    a.alive=false;a.fall=.9;
    c.tickHollowed(a,.05,0,8,1.20,true,'offline');
    assert.ok(bones[5].rotation.x>arm+.20,a.ztype);
    assert.deepEqual(proxies(),before);
    c.releaseRiptideVisual(a);
  }
  assert.equal(cues.filter(cue=>cue==='death').length,4);
  assert.equal(cues.filter(cue=>cue==='attack').length,4);
  assert.equal(cues.filter(cue=>cue==='pain').length,8);
  assert.equal(cues.filter(cue=>cue==='spit').length,1);
});

module.exports={setup,lowest};
