'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const test = require('node:test');
const {labFor, actors} = require('./professional-handling.test.cjs');

const root = path.resolve(__dirname, '..');
const rates = {
  '15 FPS': [1/15], '20 FPS': [.05], '30 FPS': [1/30], '60 FPS': [1/60],
  irregular: [1/60, 1/30, .05, 1/15, 1/45]
};
const stages = [
  ['run', 0, -5, 0, 0, 5], ['strafe', 3.6, 0, 0, 0, 2],
  ['reverse', -3.6, 0, 0, 0, 2], ['stop', 0, 0, 0, 0, 1],
  ['crouch', 0, -1.7, 1, 0, 2], ['prone', 0, -.8, 1, 1, 2],
  ['rise', 0, -2, 0, 0, 2]
];
const degrees = 180 / Math.PI;
const round = value => +value.toFixed(3);
function stats(samples) {
  samples.sort((a,b) => a-b);
  return {
    count: samples.length,
    p95: round(samples[Math.floor((samples.length-1)*.95)] || 0),
    max: round(samples.at(-1) || 0)
  };
}

function exercise(lab, intervals, capture) {
  const {context: c, THREE: T, scene} = lab;
  const group = actors(lab, Array.from(c.OPS, op => op.id));
  const pos = new T.Vector3(), socket = new T.Vector3();
  const matrix = new T.Matrix4(), origin = new T.Vector3(), scratch = new T.Vector3();
  const shore = group.map(actor => ({
    lengths: actor.riptideVisual.bones.map(bone => bone.position.length()),
    shin: [14,18].map(joint => actor.riptideVisual.bones[joint].quaternion.clone()),
    plants: [false,false], soles: [new T.Vector3(), new T.Vector3()],
    plantSlip: [], maxGrip: 0, floor: Infinity, stages: {}
  }));
  let x=0, z=0, time=0, sample=0;
  for (const [stage,vx,vz,cr,pr,duration] of stages) {
    let elapsed=0, frame=0;
    for (; elapsed<duration-1e-9; frame++) {
      const dt=Math.min(intervals[sample++%intervals.length],duration-elapsed);
      const prevX=x, prevZ=z;
      elapsed+=dt; time+=dt; x+=vx*dt; z+=vz*dt;
      const packet={y:0, yaw:0, pitch:0, cr, pr, rl:0, al:true};
      for (const actor of group) {
        actor.buf=[
          {...packet,x:prevX,z:prevZ,t:(time-dt)*1000},
          {...packet,x,z,t:time*1000}
        ];
        c.mpPuppetStep(actor,dt,time*1000);
      }
      scene.updateMatrixWorld(true);
      for (const [i,actor] of group.entries()) {
        const h=shore[i], v=actor.riptideVisual;
        assert.ok(v.bones.every((bone,j) => Number.isFinite(bone.quaternion.length()) &&
          Math.abs(bone.quaternion.length()-1)<.001 &&
          (j===0 || Math.abs(bone.position.length()-h.lengths[j])<.001)),actor.op.name);
        const entry=h.stages[stage] ??= {all:[], swing:[]};
        for (const [side,joint] of [[0,14],[1,18]]) {
          const q=v.bones[joint].quaternion;
          const delta=h.shin[side].angleTo(q)*degrees;
          const support=v.legs[side].stance;
          entry.all.push(delta);
          if (stage==='run' && elapsed>1 && !support && !h.plants[side]) entry.swing.push(delta);
          h.shin[side].copy(q);
          v.bones[joint+1].getWorldPosition(pos);
          if (stage==='run' && elapsed>1 && support && h.plants[side]) {
            h.plantSlip.push(Math.hypot(pos.x-h.soles[side].x,pos.z-h.soles[side].z)*1000/dt);
          }
          h.soles[side].copy(pos);
          h.plants[side]=support;
        }
        v.bones[12].getWorldPosition(pos);
        h.maxGrip=Math.max(h.maxGrip,actor.worldGun.getWorldPosition(socket).distanceTo(pos)*1000);
        if (frame%5===0) {
          for (const vertex of v.asset.soles) {
            v.runtime.skinVertex(v.mesh,vertex,pos,matrix,origin,scratch);
            h.floor=Math.min(h.floor,pos.y*actor.g.scale.y*1000);
          }
        }
      }
      if (capture) capture(stage,frame,group);
    }
  }
  for (const actor of group) {
    c.releaseRiptideVisual(actor);
    scene.remove(actor.g);
    delete c.MP.puppets[actor.id];
  }
  return shore.map((h,i) => ({
    operator:group[i].op.name, gripMm:round(h.maxGrip), floorMm:round(h.floor),
    runPlantSlipMmPerSec:stats(h.plantSlip),
    stages:Object.fromEntries(Object.entries(h.stages).map(([stage,data]) =>
      [stage,{all:stats(data.all),...(data.swing.length?{swing:stats(data.swing)}:{})}]))
  }));
}

if(require.main===module)test('remote locomotion preserves shin continuity through fast swing and stance changes',async t => {
  const source=process.env.SIGHTLINE_GAIT_SOURCE || root;
  const lab=await labFor(source,'www');
  const report={};
  for (const [rate,intervals] of Object.entries(rates)) {
    const rows=report[rate]=exercise(lab,intervals);
    t.diagnostic(JSON.stringify({rate,rows}));
    assert.equal(rows.length,10);
    assert.ok(rows.every(row=>row.gripMm<=5 && row.floorMm>=-4
      && row.runPlantSlipMmPerSec.count>5));
  }
  // R4 reaches 77 degrees between two frames wholly inside the same swing.
  // This gate concerns actual local shin rotation, including all appearances.
  const running=report['20 FPS'];
  assert.ok(running.every(row=>row.stages.run.swing.max<60),
    JSON.stringify(running.map(row=>[row.operator,row.stages.run.swing.max])));
});

if(require.main===module)test('the visual cycle uses displayed travel and holds phase while blocked or teleported',async () => {
  const lab=await labFor(process.env.SIGHTLINE_GAIT_SOURCE || root,'www');
  const [actor]=actors(lab,['riptide']);
  const v=actor.riptideVisual;
  const step=()=>v.runtime.setLegPose(actor,0,0,0,0,.05,5);
  step();
  const initial=v.stride;
  for(let i=0;i<10;i++)step();
  assert.equal(v.stride,initial,'requested bot movement cannot advance a blocked visual root');
  for(let i=0;i<12;i++){
    const previous=v.stride;
    actor.g.position.z-=.25;
    step();
    assert.ok(Math.abs((v.stride-previous+1)%1-.25/v.gait.stride)<1e-9);
  }
  const previous=v.stride;
  actor.g.position.x+=20;
  step();
  lab.context.poseWorldArms(actor);
  assert.equal(v.stride,previous,'a discontinuous network correction must not add steps');
  assert.equal(v.gait.weight,0,'a correction frame must not acquire stale-speed anchors');
  assert.ok(v.legs.every(leg=>!leg.stance));
});

module.exports={exercise,rates};
