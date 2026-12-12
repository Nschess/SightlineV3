'use strict';
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const assert=require('node:assert/strict');
const {labFor,actors}=require('../tests/professional-handling.test.cjs');
const {slice}=require('../tests/riptide-integration-harness.cjs');

function measure(lab,humanCount,hordeCount,frames=220){
  const {context:c,scene,html}=lab,ids=Array.from(c.OPS,op=>op.id);
  const units=actors(lab,Array.from({length:humanCount},(_,i)=>ids[i%ids.length]));
  for(const unit of units)unit.alive=true;
  let horde=[];
  if(hordeCount){
    c.hollowedReviewEnabled=true;
    c.touchMode=true;
    c.P={x:0,z:0,alive:true};
    vm.runInContext(slice(html,'var ZT = {','var hordeWarmAppearances'),c);
    vm.runInContext(slice(html,'function hollowedVisualCue(', 'function mpZombieDown('),c);
    horde=Array.from({length:hordeCount},(_,i)=>c.mpEnsureZombie(400+i,(i>>1)%4));
    for(const unit of horde){unit.alive=true;unit.rise=0;unit.g.visible=true;}
  }
  const speed=[0,1.9,4.5,2.2], dt=1/60, samples=[];
  let published=0;
  const prototype=lab.THREE.SkinnedMesh.prototype, update=prototype.updateMatrixWorld;
  prototype.updateMatrixWorld=function(force){published++;return update.call(this,force);};
  try{
    for(let f=0;f<frames;f++){
      const at=f*dt, start=performance.now();
      for(let i=0;i<units.length;i++){
        const unit=units[i], v=speed[(i+Math.floor(f/55))%4], cr=i%5===1?1:0, pr=i%8===1&&f>90?1:0;
        const reload=i%6===3?Math.min(1,Math.max(0,(f-40)/90)):0;
        unit.g.position.x+=dt*v*(i%2===0?.4:0);
        unit.g.position.z-=dt*v;
        unit.g.rotation.y=.14*Math.sin(at+i);
        unit.riptideVisual.runtime.setLegPose(unit,0,cr,pr,0,dt,v,i%3===0?0:.7,reload,.11);
        c.poseWorldArms(unit,{baseGunY:1.29,baseGunPitch:.05,crouch:cr,prone:pr,air:0,reload});
      }
      for(let i=0;i<horde.length;i++){
        const unit=horde[i],v=speed[(i+Math.floor(f/55))%4];
        unit.g.position.z-=dt*v;
        if(f===88)c.hollowedVisualCue(unit,'melee',at);
        c.tickHollowed(unit,dt,v,[8,22,34,64][i%4],at,true,'benchmark');
      }
      scene.updateMatrixWorld(true);
      if(f>=55)samples.push(performance.now()-start);
    }
  }finally{prototype.updateMatrixWorld=update;}
  const skinnedHollowed=horde.filter(unit=>unit.hollowedVisual?.updates>0).length;
  if(hordeCount)assert.equal(skinnedHollowed,hordeCount*3/4,'near and distant Hollowed fixture coverage');
  for(const unit of units.concat(horde)){
    c.releaseRiptideVisual(unit);
    scene.remove(unit.g);
    delete c.MP.puppets[unit.id];
    delete c.MP.zombies[unit.id];
  }
  samples.sort((a,b)=>a-b);
  const percentile=q=>+samples[Math.floor((samples.length-1)*q)].toFixed(3);
  return {p50:percentile(.50),p95:percentile(.95),p99:percentile(.99),matrixPublishes:published,skinnedHollowed};
}

async function main(baseline,dest,secondBaseline){
  if(!baseline||!dest)throw Error('Usage: bench-roster-handling.cjs BASELINE_CHECKOUT OUTPUT_JSON [R5_CHECKOUT]');
  const candidate=path.resolve(__dirname,'..'), output=[];
  const sources=secondBaseline&&secondBaseline!=='--mixed'?
    [['R4',baseline],['R5',secondBaseline],['R6',candidate]]:[['R3',baseline],['R4',candidate]];
  const workloads=process.argv.includes('--mixed')?[[20,40]]:[[10,0],[20,0],[40,0],[20,40]];
  for(const [humans,hollowed] of workloads){
    const runs=[];
    const labs=new Map();
    for(const [version,source] of sources)labs.set(version,await labFor(source,'phone-host'));
    const versions=Array.from(labs.keys());
    for(let repeat=0;repeat<3;repeat++){
      const result={};
      const offset=repeat%versions.length;
      for(const version of versions.slice(offset).concat(versions.slice(0,offset))){
        result[version]=measure(labs.get(version),humans,hollowed);
      }
      runs.push(result);
    }
    output.push({humans,hollowed,runs});
    console.log(JSON.stringify({humans,hollowed,runs}));
  }
  fs.writeFileSync(dest,JSON.stringify({units:'ms, CPU pose plus scene matrices, no renderer/GPU',output},null,2)+'\n');
}
if(require.main===module)main(process.argv[2],process.argv[3],process.argv[4]).catch(error=>{console.error(error);process.exitCode=1;});
module.exports={measure};
