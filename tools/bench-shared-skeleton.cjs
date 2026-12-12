'use strict';

const {execFileSync}=require('node:child_process');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const assert=require('node:assert/strict');
const {armature,slice}=require('../tests/riptide-integration-harness.cjs');
const {createCanvas,useActualCarbine,lowestWeaponVertex}=require('../tests/riptide-carbine-fixture.cjs');

const tree='phone-host', file=`AndroidProject/app/src/main/assets/${tree}/rivet-skeletal-runtime.js`;
const baseline=process.argv[2] || '49aa2b94d6d9f67a6c0c11d030dd30a9fa232674';
const source={before:execFileSync('git',['show',`${baseline}:${file}`],{encoding:'utf8'}),after:fs.readFileSync(file,'utf8')};
const frames=160, settle=40;

function setup(code, type) {
  const lab=armature(tree,{createCanvas}),{context:c,THREE:T,assetDir,html}=lab;
  Object.assign(c,{TextDecoder,touchMode:true,hollowedReviewEnabled:true,P:{x:0,y:0,z:0,alive:true}});
  vm.runInContext(code,c);
  const runtime=c.SightlineRivetVisual;
  let actors;
  if(type==='humans'){
    const bytes=fs.readFileSync(path.join(assetDir,'rivet-cobalt.glb'));
    const {clips,translations}=runtime.decode(T,bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength));
    c.rivetRuntime=runtime;c.nativeSkeletalClips={clips,rootY:translations[0][1]};
    useActualCarbine(lab);
    actors=Array.from({length:20},(_,i)=>c.mpEnsurePuppet({name:'Review',id:i+1,team:i&1,
      op:1+i%8,skin:['default','vanguard','recon','hazmat'][i%4],bot:true}));
  }else{
    vm.runInContext(slice(html,'var ZT = {','var hordeWarmAppearances'),c);
    vm.runInContext(slice(html,'function mpEnsureZombie(', 'function mpZombieDown('),c);
    actors=Array.from({length:64},(_,i)=>{
      const a=c.mpEnsureZombie(i+1,(i>>1)%4);a.alive=true;a.rise=0;return a;
    });
  }
  return {lab, actors, runtime};
}

function run(code,type, trace) {
  const {lab,actors,runtime}=setup(code,type), {context:c,scene,THREE:T}=lab;
  const dt=1/60, samples=[], shadow=[];
  let matrixTraversals=0, lowestWeapon=Infinity;
  const update=T.SkinnedMesh.prototype.updateMatrixWorld;
  if(trace){
    T.SkinnedMesh.prototype.updateMatrixWorld=function(force){matrixTraversals++;return update.call(this,force);};
  }
  const pos=new T.Vector3(), q=new T.Quaternion();
  for(let frame=0;frame<frames;frame++){
    const at=frame*dt, began=performance.now();
    for(const [i,a] of actors.entries()){
      const speed=[0,1.95,4.6,2.2][(i+Math.floor(frame/40))%4];
      a.g.position.z-=speed*dt;
      a.g.rotation.y=.13*Math.sin(at+i);
      if(type==='humans'){
        const cr=i%5===1||i%5===2?1:0,pr=i%5===2&&frame>=50?1:0,rl=i%5===3?Math.max(0,Math.min(1,(frame-40)/80)):0;
        runtime.setLegPose(a,0,cr,pr,0,dt,speed,i%3===0?0:.7,rl,.11);
        c.poseWorldArms(a,{baseGunY:1.29,baseGunPitch:.05,crouch:cr,prone:pr,air:0,reload:rl});
      }else{
        a.g.rotation.x=-.17*Math.max(0,1-Math.abs(75-frame)/15);
        if(frame===75)c.hollowedVisualCue(a,'melee',at);
        c.tickHollowed(a,dt,speed,[8,22,34,64][i>>4],at,true,'bench');
      }
    }
    scene.updateMatrixWorld(true); // Account for the renderer's scene-matrix walk.
    if(frame>=settle)samples.push(performance.now()-began);
    if(trace&&frame%7===0)for(const a of actors){
      const rig=a.riptideVisual||a.hollowedVisual;
      if(!rig)continue;
      // Walker and Spitter have a separately tested reachable-stride change.
      if(type==='horde' && (a.op.ztype==='walker'||a.op.ztype==='spitter'))continue;
      if(a.worldGun){
        shadow.push(...a.worldGun.position.toArray());
        lowestWeapon=Math.min(lowestWeapon,lowestWeaponVertex(a.worldGun));
      }
      for(const bone of rig.bones){
        pos.setFromMatrixPosition(bone.matrixWorld);q.copy(bone.quaternion);
        shadow.push(pos.x,pos.y,pos.z,q.x,q.y,q.z,q.w);
      }
    }
  }
  if(trace)T.SkinnedMesh.prototype.updateMatrixWorld=update;
  samples.sort((a,b)=>a-b);
  const metric=quantile=>+samples[Math.floor((samples.length-1)*quantile)].toFixed(3);
  return {timing:{p50:metric(.5),p95:metric(.95),p99:metric(.99)},shadow,matrixTraversals,lowestWeapon};
}

for(const type of ['humans','horde']){
  const before=run(source.before,type,true),after=run(source.after,type,true);
  assert.equal(after.shadow.length,before.shadow.length);
  let error=0;
  for(let i=0;i<after.shadow.length;i++)error=Math.max(error,Math.abs(after.shadow[i]-before.shadow[i]));
  assert.ok(error<1e-5,`${type} pose changed by ${error}`);
  if(type==='humans') assert.ok(Math.abs(after.lowestWeapon-before.lowestWeapon)<1e-5,'weapon floor clearance changed');
  const runs=[];
  for(let repeat=0;repeat<3;repeat++){
    const first=repeat%2?'after':'before', second=first==='after'?'before':'after';
    const timing={};
    for(const version of [first,second])timing[version]=run(source[version],type,false).timing;
    runs.push(timing);
  }
  console.log(JSON.stringify({type,actors:type==='humans'?20:64,poseEquivalence:type==='humans'?'all human actors':'Brute and Sprinter',maxPoseComponentDelta:error,
    matrixTraversals:{before:before.matrixTraversals,after:after.matrixTraversals},
    minWeaponFloorMm:type==='humans'?Math.round(after.lowestWeapon*1000):undefined,metricsMs:runs}));
}
