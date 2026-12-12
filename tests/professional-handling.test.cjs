'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const test=require('node:test');
const {setup,startRoster}=require('./claude-operator-roster.test.cjs');
const {slice}=require('./riptide-integration-harness.cjs');
const {createCanvas}=require('./riptide-carbine-fixture.cjs');

const stages=[
  ['walk',0,-2,0,0,0],['run',0,-5,0,0,0],['strafe',2.3,0,0,0,0],
  ['reverse',0,2,0,0,0],['diagonal',1.1,-1.5,0,0,0],['crouch',0,-1.7,1,0,0],
  ['prone',0,-.8,1,1,0],['landing',0,-2,0,0,0],['reload',0,-1,0,0,.55],
  ['stop',0,0,0,0,0]
];

async function labFor(root,tree,legacy=false){
  const fixture=require(path.resolve(root,'tests/claude-operator-roster.test.cjs'));
  const lab=fixture.setup(tree,createCanvas,true);
  lab.context.location.search=legacy?'':'?skeletalReview=1';
  assert.deepEqual((await fixture.startRoster(lab)).failures,[]);
  return lab;
}

function actors(lab,ids){
  const {context:c}=lab;
  return ids.map((id,i)=>{
    const op=c.opById(id);
    const index=c.ROSTER[op.team].indexOf(op);
    return c.mpEnsurePuppet({id:101+i,team:op.team==='blue'?1:0,op:c.SightlineCharacterSkins.operatorSlots[index],name:op.name,bot:true});
  });
}

function weaponBuilders(lab){
  const {context:c,html,read}=lab;
  vm.runInContext(slice(html,'var WEAPONS = {','/* ---------- map data'),c);
  vm.runInContext(slice(html,'var KNIFE_V =','var GUN_V ='),c);
  vm.runInContext(slice(html,'/* Profiled weapons have', 'function buildRealismWeapon('),c);
  vm.runInContext(slice(html,'function collectMeshes(', 'function bakeOp('),c);
  vm.runInContext(slice(html,'function worldMeleeShape(', 'var WORLD_WEAPON_PRESENTATION='),c);
  vm.runInContext(read('rook117/rook117-model.js'),c);
  // Geometry is real. Only the browser texture fetch is substituted for Node.
  const create=c.SightlineRook117Asset.create,T=lab.THREE;
  c.SightlineRook117Asset.create=()=>create({...T,TextureLoader:class {load(){return new T.Texture();}}});
  // Factory appearance has no Legendary optics override.
  c.legendRookOpticSync=()=>{};
  c.selectedLegendaryFinish=()=>null;
}

function auditWeapons(lab,ids=Array.from(lab.context.OPS,op=>op.id),keys){
  weaponBuilders(lab);
  const {context:c,THREE:T}=lab, group=actors(lab,ids);
  const rows=[], point=new T.Vector3(), target=new T.Vector3(), box=new T.Box3();
  const part=new T.Box3(), matrix=new T.Matrix4();
  for(const [key,weapon] of Object.entries(c.WEAPONS)){
    if(keys&&!keys.includes(key))continue;
    const geom=c.worldWeaponShape(key);
    geom.computeBoundingBox();
    const worldLength=geom.boundingBox.getSize(point).z;
    const first=weapon.melee?c.buildKnife(key):c.buildWorldSourceWeapon(key);
    first.updateMatrixWorld(true);box.makeEmpty();
    first.traverse(mesh=>{
      if(!mesh.isMesh||!mesh.visible||mesh===first.userData.flash||mesh.material===c.mGlove||mesh.material===c.mSleeve||mesh.material.userData?.sightlineFPArmPart)return;
      for(let node=mesh.parent;node&&node!==first;node=node.parent)if(!node.visible||node.name==='VR18 V3.3-R firing rig')return;
      const geometry=mesh.geometry;
      if(!geometry.boundingBox)geometry.computeBoundingBox();
      if(mesh.isInstancedMesh){
        for(let i=0;i<mesh.count;i++){
          mesh.getMatrixAt(i,matrix);
          box.union(part.copy(geometry.boundingBox).applyMatrix4(matrix.premultiply(mesh.matrixWorld)));
        }
      }else box.union(part.copy(geometry.boundingBox).applyMatrix4(mesh.matrixWorld));
    });
    if(first.parent)first.parent.remove(first);
    const firstLength=box.getSize(point).z;
    const profile=c.WORLD_WEAPON_META[key]||c.WORLD_WEAPON_PRESENTATION[key];
    let gripError=0;
    const operators=[];
    for(const actor of group){
      actor.alive=true;
      let right=0,left=0,muzzle=0, maxPhase;
      c.ensureWorldWeapon(actor,key);
      const rig=actor.riptideVisual;
      for(const [cr,pr,reload,pitch] of [[0,0,0,0],[1,0,0,.25],[1,1,0,.18],[0,0,.55,0],[0,0,0,0]]){
        for(let i=0;i<14;i++){
          const dt=[.016,.020,.033,.050][i%4];
          rig.runtime.setLegPose(actor,0,cr,pr,0,dt,0,1,reload,pitch);
          c.poseWorldArms(actor,{baseGunY:1.27,baseGunPitch:pitch,crouch:cr,prone:pr,air:0,reload});
        }
        for(const [joint,socket] of [[12,profile?.rightGrip||[0,0,0]],[8,profile?.leftGrip||c.WORLD_DEFAULT_LEFT_GRIP]]){
          if(rig.motion.reloadRelease>.001&&joint===8)continue;
          rig.bones[joint].getWorldPosition(point);
          actor.worldGun.localToWorld(target.fromArray(socket));
          const error=point.distanceTo(target);
          if(error>Math.max(right,left))maxPhase={cr,pr,reload,pitch,joint,reloadRelease:rig.motion.reloadRelease,fit:rig.fit.feasible};
          if(joint===12)right=Math.max(right,error);else left=Math.max(left,error);
        }
        if(profile?.muzzle){
          actor.worldGun.localToWorld(point.fromArray(profile.muzzle));
          actor.flash.getWorldPosition(target);
          muzzle=Math.max(muzzle,point.distanceTo(target));
        }
      }
      gripError=Math.max(gripError,right,left);
      operators.push({name:actor.op.name,rightMm:+(right*1000).toFixed(3),leftMm:+(left*1000).toFixed(3),
        muzzleErrorMm:+(muzzle*1000).toFixed(3), ...(Math.max(right,left)>.005?{maxPhase}:{})});
    }
    rows.push({key,category:c.fpGripClass(key),firstPersonMm:Math.round(firstLength*1000),worldMm:Math.round(worldLength*1000),
      worldBoundsMm:geom.boundingBox.getSize(point).toArray().map(n=>Math.round(n*1000)),
      gripErrorMm:+(gripError*1000).toFixed(3),operators});
  }
  return rows;
}

function modelDimensions(lab,group){
  const {THREE:T}=lab,box=new T.Box3(),point=new T.Vector3();
  return group.map(actor=>{
    const {position,skinIndex,skinWeight}=actor.riptideVisual.asset.g.attributes;
    box.setFromBufferAttribute(position);
    const height=Math.round(box.getSize(point).y*actor.g.scale.y*1000);
    const hands=[12,8].map(joint=>{
      box.makeEmpty();
      for(let i=0;i<position.count;i++){
        let weighted=0;
        for(let k=i*4;k<i*4+4;k++)if(skinIndex.array[k]===joint)weighted+=skinWeight.array[k];
        if(weighted>127)box.expandByPoint(point.fromBufferAttribute(position,i).multiply(actor.g.scale));
      }
      return box.isEmpty()?null:box.getSize(point).toArray().map(n=>Math.round(n*1000));
    });
    return {operator:actor.op.name,bindHeightMm:height,weightedHandBoundsMm:hands};
  });
}

function simulate(lab,group,capture,inspect=false){
  const {context:c,THREE:T,scene}=lab, pos=new T.Vector3(), alt=new T.Vector3(), grip=new T.Vector3();
  const before=group.map(actor=>actor.riptideVisual.bones?.map(bone=>bone.position.length()));
  const movement=group.map(actor=>({name:actor.op.name,lastSide:-1,lastX:0,lastZ:0,drift:[],grip:0,jump:0,floor:Infinity,
    rotations:actor.riptideVisual.bones.map(bone=>bone.quaternion.clone()),angle:0,hitPoseSamples:0,
    feet:[{locked:false,x:0,z:0},{locked:false,x:0,z:0}],toeOffStep:null,lockedFootStep:null}));
  const transform=new T.Matrix4(),origin=new T.Vector3(),scratch=new T.Vector3();
  const drift=[], times=[];
  let x=0,z=0,time=0,maxGrip=0,maxJump=0,maxScale=0;
  for(const [stage,vx,vz,cr,pr,rl] of stages){
    for(let frame=0;frame<48;frame++){
      const dt=[1/60,1/48,1/40,.05,1/60][frame%5], oldX=x,oldZ=z;
      x+=vx*dt;z+=vz*dt;time+=dt;
      const a=stage==='landing', y=a?Math.sin(Math.PI*Math.min(1,frame/24))*.45:0;
      const yaw=stage==='diagonal'?.5*Math.sin(frame*.055):0;
      const base={yaw,pitch:stage==='landing'||stage==='reload'?.3:0,cr,pr,rl,al:true};
      const began=performance.now();
      for(const actor of group){
        const offset=stage==='diagonal'||stage==='landing'?(frame%3-1)*15:0;
        if(stage==='landing'&&frame===24)actor.weaponPulse=1;
        actor.buf=[{...base,x:oldX,y:actor.y,z:oldZ,t:time*1000-dt*1000+offset},{...base,x,y,z,t:time*1000+offset}];
        c.mpPuppetStep(actor,dt,time*1000);
      }
      scene.updateMatrixWorld(true);
      times.push(performance.now()-began);
      for(const [i,actor] of group.entries()){
        const rig=actor.riptideVisual,w=actor.worldGun, h=movement[i];
        if(!rig.bones)continue;
        assert.ok(rig.bones.every((bone,j)=>Number.isFinite(bone.quaternion.length())&&Math.abs(bone.quaternion.length()-1)<.001&&
          (j===0||Math.abs(bone.position.length()-before[i][j])<.001)));
        rig.bones[12].getWorldPosition(pos);
        const gap=w.getWorldPosition(grip).distanceTo(pos);
        maxGrip=Math.max(maxGrip,gap);
        h.grip=Math.max(h.grip,gap);
        w.matrixWorld.extractBasis(pos,alt,grip);
        maxScale=Math.max(maxScale,Math.abs(grip.length()-1));
        rig.bones[15].getWorldPosition(pos);rig.bones[19].getWorldPosition(alt);
        const side=pos.y<=alt.y?0:1, low=side?alt:pos;
        if(stage==='walk'&&frame>14&&h.lastSide===side&&Math.abs(pos.y-alt.y)>.024){
          const slip=Math.hypot(low.x-h.lastX,low.z-h.lastZ)/dt;
          drift.push(slip);h.drift.push(slip);
        }
        if(frame>0&&h.lastSide===side){
          const move=Math.hypot(low.x-h.lastX,low.z-h.lastZ);
          maxJump=Math.max(maxJump,move);h.jump=Math.max(h.jump,move);
        }
        h.lastX=low.x;h.lastZ=low.z;h.lastSide=side;
        if(inspect){
          if(stage==='walk')for(const [side,foot] of [pos,alt].entries()){
            const previous=h.feet[side],leg=rig.legs[side];
            if(previous.locked){
              const step=Math.hypot(foot.x-previous.x,foot.z-previous.z);
              if(leg.locked)h.lockedFootStep=Math.max(h.lockedFootStep,step);
              if(!leg.stance)h.toeOffStep=Math.max(h.toeOffStep,step);
            }
            previous.locked=leg.locked;
            previous.x=foot.x; previous.z=foot.z;
          }
          for(let j=0;j<rig.bones.length;j++){
            const rotation=rig.bones[j].quaternion;
            const delta=h.rotations[j].angleTo(rotation);
            if(frame>0&&delta>h.angle){
              h.angle=delta;h.maxJointFrame={stage,frame,joint:rig.bones[j].name};
            }
            h.rotations[j].copy(rotation);
          }
          if(frame===34){
            for(const vertex of rig.asset.soles){
              rig.runtime.skinVertex(rig.mesh,vertex,pos,transform,origin,scratch);
              h.floor=Math.min(h.floor,pos.y*actor.g.scale.y);
            }
            h.hitPoseSamples+=actor.meshes.length;
          }
        }
      }
      if(capture&&['walk','run','crouch','diagonal','reverse','prone','landing','reload'].includes(stage)&&[20,27,34].includes(frame))capture(stage+'-'+frame,group);
    }
  }
  const p95=data=>data.sort((a,b)=>a-b)[Math.floor((data.length-1)*.95)];
  return {plantedSamples:drift.length,footSlipMmPerSec:Math.round(p95(drift)*1000),
    rightGripMm:Math.round(maxGrip*1000),maxSameFootStepMm:Math.round(maxJump*1000),axisScaleError:maxScale,
    poseCpuP95Ms:+p95(times.slice(120)).toFixed(3),
    operators:movement.map(h=>({name:h.name,plantedSamples:h.drift.length,footSlipMmPerSec:Math.round((p95(h.drift)||0)*1000),
      rightGripMm:+(h.grip*1000).toFixed(3),maxSameFootStepMm:Math.round(h.jump*1000),
      ...(inspect?{lowestSoleMm:+(h.floor*1000).toFixed(2),maxLocalJointDeltaDegrees:+(h.angle*180/Math.PI).toFixed(1),
        maxJointFrame:h.maxJointFrame,hitPoseSamples:h.hitPoseSamples,toeOffStepMm:h.toeOffStep===null?null:Math.round(h.toeOffStep*1000),
        lockedFootStepMm:h.lockedFootStep===null?null:Math.round(h.lockedFootStep*1000)}:{})}))};
}

if(require.main===module)test('authored optics calibrate two sight points to the mathematical camera axis',()=>{
  const {THREE:T,context:c,read}=setup('www');
  vm.runInContext(read('optics-v1.js'),c);
  const optics=c.SightlineOptics,cam=new T.PerspectiveCamera(51,16/9,.05,200),p=new T.Vector3();
  cam.updateMatrixWorld(true);
  let checked=0,beforeError=0,afterError=0;
  for(const [key,options] of Object.entries(optics.exportChoices()))for(const id of optics.options(key)){
    const {eyeLine:line}=optics.model(T,key,id).userData;
    if(!line)continue;
    const scale={y:.94,z:1.05},pose=optics.sightAlignment(line,scale);
    for(const [height,depth] of [[line.rearY,line.rearZ],[line.frontY,line.frontZ]]){
      const old=height*scale.y-.02-(id==='iron'?.105:key==='pistol'||key==='hawk'?.078:.103)*scale.y;
      beforeError=Math.max(beforeError,Math.abs(p.set(0,old,-.48+depth*scale.z).project(cam).y));
      const y=height*scale.y*Math.cos(pose.pitch)-depth*scale.z*Math.sin(pose.pitch)-pose.y;
      const z=height*scale.y*Math.sin(pose.pitch)+depth*scale.z*Math.cos(pose.pitch)-.48;
      afterError=Math.max(afterError,Math.abs(p.set(0,y,z).project(cam).y));
      checked++;
    }
  }
  assert.ok(checked>=70);
  assert.ok(beforeError>.02);
  assert.ok(afterError<1e-9);
});

if(require.main===module)test('all ten operator rigs handle variable-timestep gameplay pose transitions',async t=>{
  const lab=await labFor(path.resolve(__dirname,'..'),'www');
  const group=actors(lab,Array.from(lab.context.OPS,op=>op.id));
  const result=simulate(lab,group,null,true);
  assert.equal(group.length,10);
  assert.ok(result.plantedSamples>100);
  assert.ok(result.footSlipMmPerSec<15);
  assert.ok(result.rightGripMm<=5);
  assert.ok(result.axisScaleError<1e-6);
  assert.ok(result.operators.every(op=>op.lowestSoleMm>=-4));
  for(const op of result.operators){
    assert.ok(Number.isFinite(op.toeOffStepMm)&&op.toeOffStepMm<100,op.name+' walking toe-off step: '+op.toeOffStepMm+' mm');
    assert.ok(Number.isFinite(op.lockedFootStepMm)&&op.lockedFootStepMm<=1,op.name+' locked foot step: '+op.lockedFootStepMm+' mm');
  }
  t.diagnostic(JSON.stringify(result));
});

if(require.main===module)test('world and first-person geometry is available for every stock weapon',async t=>{
  const lab=await labFor(path.resolve(__dirname,'..'),'www');
  const rows=auditWeapons(lab);
  assert.equal(rows.length,Object.keys(lab.context.WEAPONS).length);
  assert.ok(rows.every(row=>row.firstPersonMm>50&&row.worldMm>150));
  assert.equal(rows.find(row=>row.key==='rook117').worldMm,650);
  assert.ok(rows.every(row=>row.operators.length===10));
  for(const {operators,...row} of rows)t.diagnostic(JSON.stringify(row));
  assert.ok(rows.every(row=>row.gripErrorMm<=5));
  assert.ok(rows.every(row=>row.operators.every(op=>op.muzzleErrorMm<=1)));
});

if(require.main===module)test('LAN reload countdown never replays the hand release at idle boundaries',async t=>{
  for(const tree of ['www','phone-host'])await t.test(tree,async()=>{
    const lab=await labFor(path.join(__dirname,'..'),tree);
    const {context:c,THREE:T}=lab;
    weaponBuilders(lab);
    const group=actors(lab,Array.from(c.OPS).filter(op=>['Rivet','Riptide'].includes(op.name)).map(op=>op.id));
    const key='carbine', profile=c.WORLD_WEAPON_META[key], duration=c.WEAPONS[key].reload;
    const wrist=new T.Vector3(),socket=new T.Vector3();
    for(const actor of group)c.ensureWorldWeapon(actor,key);
    for(const cutoff of [.19,duration*.55,duration]){
      let now=-.5,frame=0;
      const peaks={start:0,settled:0,active:0,primary:0,earlyTilt:0};
      while(now<cutoff+.5){
        const dt=[1/60,1/30,.05,1/60][frame++%4];
        now+=dt;
        const first=Math.floor(now/.04)*.04;
        const packet=t=>({x:0,y:0,z:0,yaw:0,pitch:0,cr:0,pr:0,al:true,t:t*1000,
          rl:t<=0||t>=cutoff?0:Math.max(1,Math.min(100,Math.round(100*(1-t/duration))))/100});
        for(const actor of group){
          actor.buf=[packet(first),packet(first+.04)];
          c.mpPuppetStep(actor,dt,now*1000);
          const gun=actor.worldGun, {bones}=actor.riptideVisual;
          const gap=(bone,grip)=>bones[bone].getWorldPosition(wrist)
            .distanceTo(gun.localToWorld(socket.fromArray(grip)));
          const left=gap(8,profile.leftGrip||c.WORLD_DEFAULT_LEFT_GRIP);
          peaks.primary=Math.max(peaks.primary,gap(12,profile.rightGrip||[0,0,0]));
          if(now>=0&&now<=.24){
            peaks.start=Math.max(peaks.start,left);
            if(now<.045)peaks.earlyTilt=Math.max(peaks.earlyTilt,Math.abs(gun.rotation.x));
          }
          if(now>=.65&&now<Math.min(cutoff-.08,duration*.70))peaks.active=Math.max(peaks.active,left);
          if(now>=cutoff+.35)peaks.settled=Math.max(peaks.settled,left);
        }
      }
      assert.ok(peaks.start<.005,`support wrist left grip before release: ${peaks.start}m`);
      assert.ok(peaks.earlyTilt<.055,`weapon dipped while entering reload: ${peaks.earlyTilt}rad`);
      assert.ok(peaks.primary<.005&&peaks.settled<.005,JSON.stringify(peaks));
      if(cutoff>.65)assert.ok(peaks.active>.1,'the intended support-hand release still occurs');
    }
  });
});

if(require.main===module)test('actual viewmodels keep scope, reload parts, and the crosshair coherent through switches',()=>{
  const lab=setup('www'),{context:c,THREE:T,html}=lab;
  weaponBuilders(lab);
  const gun=c.buildWorldSourceWeapon('longbow'), sidearm=c.buildWorldSourceWeapon('pistol');
  const camera=new T.PerspectiveCamera(72,16/9,.05,200);
  camera.add(gun,sidearm);
  const node=()=>({hidden:true,style:{setProperty(){},removeProperty(){}},classList:{toggle(){}}});
  const quiet=()=>{};
  Object.assign(c,{
    guns:{longbow:gun,pistol:sidearm},gunFor:key=>c.guns[key],camera,baseFov:72,opticFov:key=>c.WEAPONS[key].zoomFov[0],
    P:{x:1,y:.1,z:2,yaw:.3,pitch:-.2,punch:0,crouch:0,prone:0,alive:true,onGround:true,bob:.7},
    G:{viewBob:100,drawDist:100,xhDynamic:true,xhGap:3},CURMAP:{fogN:10,fogF:30},
    WEAPON_PULSE:0,state:'live',cur:'longbow',scoped:false,adsT:0,speedFrac:.3,bloom:0,reloading:0,reloadStage:0,
    dwr:0,drawT:0,gunKick:0,thornbloomViewKick:0,sunforgedViewKick:0,sliding:false,
    legendAdsCueLatched:false,qaHideFPViewmodel:false,el:{scope:node(),ret:node(),xh:node(),stance:node(),rel:node(),relf:node()},
    T:25,owned:{pistol:true,longbow:true},mel:{},rEase:(_a,_b,v)=>v,reloadPresentation:()=>({}),
    legendTick:quiet,legendInspectionTick:quiet,updateLongbowCycle:quiet,legendActive:()=>false,
    legendCancelInspect:quiet,cancelLongbowCycle:quiet,updateHud:quiet,dropMag:quiet,sfxTone:quiet,sfxNoise:quiet,
    shellStage:-1,pumpSnd:false,bump:0,lastShot:0
  });
  c.scene.fog={};
  const source=slice(html,'function updatePlayer(dt) {','var LOBBY_PREVIEW=null');
  const tail=source.slice(source.indexOf('var g = gunFor(cur);'));
  vm.runInContext('function refreshView(dt){var w=WEAPONS[cur];'+tail,c);
  vm.runInContext(slice(html,'var autoReloadSwitchToken = 0;','function fillAmmo('),c);
  for(let i=0;i<90;i++){
    c.scoped=i<30||i>=55;
    c.P.crouch=i%12<5?.5:0;
    c.refreshView([.016,.023,.05,.083][i%4]);
    assert.equal(c.el.scope.hidden,gun.visible);
    assert.ok(Number.isFinite(camera.fov));
    assert.equal(camera.position.x,1);
    assert.equal(camera.position.z,2);
    assert.equal(camera.rotation.y,.3);
  }
  assert.ok(c.adsT>.98);
  c.reloading=.4;
  c.setWeapon('pistol');
  assert.equal(c.reloading,0);
  assert.equal(c.adsT,0);
  c.refreshView(.016);
  assert.ok(sidearm.visible&&c.el.scope.hidden);
  assert.ok(camera.fov<72);
  vm.runInContext(slice(html,'var RELOAD_PRESENTATION={','function gunFor('),c);
  vm.runInContext(slice(html,'function rEase(', 'function dropMag('),c);
  vm.runInContext(slice(html,'function pumpAnim(', '/* P11.4.1:'),c);
  for(const [key,weapon] of Object.entries(c.WEAPONS)){
    if(weapon.melee)continue;
    const body=c.buildWorldSourceWeapon(key);
    camera.add(body);c.ensureReloadPresentation(body,key);
    c.guns[key]=body;c.owned[key]=true;c.setWeapon(key);c.scoped=false;
    for(const progress of [.15,.38,.61,.84,0]){
      c.reloading=progress>0?weapon.reload*(1-progress):0;
      c.refreshView(.033);
      assert.ok(body.position.toArray().every(Number.isFinite),key+' root');
      assert.ok(body.rotation.toArray().slice(0,3).every(Number.isFinite),key+' rotation');
      for(const part of [body.userData.mag,body.userData.fresh,body.userData.pump,body.userData.breakAction]){
        if(part)assert.ok(part.position.toArray().every(Number.isFinite),key+' moving part');
      }
      if(!progress&&body.userData.fresh)assert.equal(body.userData.fresh.visible,false,key+' interrupted reload');
    }
  }
});

module.exports={labFor,actors,simulate,weaponBuilders,auditWeapons,modelDimensions};
