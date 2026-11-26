'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const {armature, assetParts, fromAsset, loadCandidate, visiblePartBounds} = require('./riptide-integration-harness.cjs');

const dt = 1 / 60;
const sampleInterval = .05;
const maximumPenetration = .001;
const stagedGripTolerance = .015;
const jointTolerance = .0001;
const legParts = ['Left leg', 'Right leg'];
const stages = [
  {name:'stand', duration:.35},
  {name:'walk', duration:.50, speed:2.4},
  {name:'run', duration:.65, speed:6.2},
  {name:'brake to stand', duration:.25},
  {name:'stand to crouch', duration:.45, crouch:[0,1]},
  {name:'crouch', duration:.50, crouch:1},
  {name:'crouch walk and aim', duration:.50, speed:1.3, crouch:1, aim:.22},
  {name:'crouch reload', duration:.50, crouch:1, reload:true},
  {name:'crouch to prone', duration:.55, crouch:[1,0], prone:[0,1]},
  {name:'prone', duration:.50, prone:1},
  {name:'prone crawl and aim', duration:.50, speed:.7, prone:1, aim:-.22},
  {name:'prone reload', duration:.55, prone:1, reload:true},
  {name:'prone to stand', duration:.70, prone:[1,0]},
  {name:'jump to landing', duration:.65, speed:1.5, jump:true},
  {name:'land and settle', duration:.45},
  {name:'standing aim', duration:.45, aim:.34},
  {name:'standing reload', duration:.55, reload:true},
  {name:'return to idle', duration:.35},
  // updatePlayer treats prone as crouched and mpSend preserves both fields.
  {name:'stand to wire crouch', duration:.45, crouch:[0,1]},
  {name:'wire crouch to prone', duration:.55, crouch:1, prone:[0,1]},
  {name:'wire prone', duration:.50, crouch:1, prone:1},
  {name:'wire prone crawl and aim', duration:.50, speed:.7, crouch:1, prone:1, aim:-.22},
  {name:'wire prone reload', duration:.55, crouch:1, prone:1, reload:true},
  {name:'wire prone to stand', duration:.70, crouch:[1,0], prone:[1,0]},
  {name:'wire prone recovery', duration:.35}
];

function timeline(floor) {
  let start=0, origin=0;
  const scheduled=stages.map(stage=>{
    const row={...stage,start,origin};
    start+=stage.duration;
    origin+=stage.duration*(stage.speed||0);
    return row;
  });
  function snapshot(seconds) {
    const phase=scheduled.findLast(stage=>stage.start<=seconds+1e-9)||scheduled[0];
    const elapsed=Math.max(0,Math.min(phase.duration,seconds-phase.start));
    const progress=elapsed/phase.duration;
    const blend=value=>Array.isArray(value)?value[0]+(value[1]-value[0])*progress:(value||0);
    return {
      t:seconds*1000, x:phase.origin+elapsed*(phase.speed||0), z:0,
      y:floor+(phase.jump?.36*Math.sin(progress*Math.PI):0),
      yaw:0, pitch:phase.aim||0, cr:blend(phase.crouch), pr:blend(phase.prone),
      rl:phase.reload?Math.sin(progress*Math.PI):0, al:true
    };
  }
  return {scheduled,snapshot};
}

function newPuppet(lab) {
  return lab.context.mpEnsurePuppet({name:'Riptide ground QA',team:1,op:0,skin:'default',id:7});
}

function step(lab,unit,snapshot,frame) {
  const seconds=frame*dt;
  const bracket=Math.floor((seconds+1e-9)/sampleInterval)*sampleInterval;
  unit.buf=[snapshot(bracket),snapshot(bracket+sampleInterval)];
  lab.context.mpPuppetStep(unit,dt,seconds*1000);
  lab.scene.updateMatrixWorld(true);
}

function contact(THREE, parts, unit, rig, sockets) {
  const body=parts.get('Body');
  const gripErrors={rightGrip:0,leftGrip:0};
  let shoulder=0, hip=0, upperError=0, lowerError=0, gripResidualError=0;
  for (const [index, hand] of ['right','left'].entries()) {
    const side=hand[0].toUpperCase()+hand.slice(1);
    const name=side+' arm';
    const arm=parts.get(name);
    const expectedShoulder=body.localToWorld(new THREE.Vector3().fromArray(rig.parts[name]).divide(new THREE.Vector3().fromArray(rig.scale)));
    const [upper,elbow,handJoint]=arm.skeleton.bones;
    shoulder=Math.max(shoulder,upper.getWorldPosition(new THREE.Vector3()).distanceTo(expectedShoulder));
    const expectedGrip=unit.worldGun.localToWorld(new THREE.Vector3().fromArray(sockets[hand+'Grip']));
    const wrist=handJoint.getWorldPosition(new THREE.Vector3());
    const {upperLength,lowerLength}=unit.riptideVisual.asset.armRigs[index];
    const socketInArm=arm.worldToLocal(expectedGrip.clone());
    const demand=socketInArm.distanceTo(upper.position);
    const minimum=Math.abs(upperLength-lowerLength)+.0001;
    const maximum=upperLength+lowerLength-.0001;
    const residual=Math.max(0,minimum-demand,demand-maximum);
    gripResidualError=Math.max(gripResidualError,Math.abs(handJoint.position.distanceTo(socketInArm)-residual));
    gripErrors[hand+'Grip']=wrist.distanceTo(expectedGrip);
    upperError=Math.max(upperError,Math.abs(upper.position.distanceTo(elbow.position)-upperLength));
    lowerError=Math.max(lowerError,Math.abs(elbow.position.distanceTo(handJoint.position)-lowerLength));

    const legName=side+' leg', leg=parts.get(legName), point=new THREE.Vector3();
    const expectedHip=body.localToWorld(new THREE.Vector3().fromArray(rig.parts[legName]).divide(new THREE.Vector3().fromArray(rig.scale)));
    const positions=leg.geometry.attributes.position;
    let seam=Infinity;
    for(let i=0;i<positions.count;i++){
      if(positions.getY(i)<.005)continue;
      point.fromBufferAttribute(positions,i);
      if(leg.isSkinnedMesh)leg.boneTransform(i,point);
      seam=Math.min(seam,point.applyMatrix4(leg.matrixWorld).distanceTo(expectedHip));
    }
    hip=Math.max(hip,seam);
  }
  return {...gripErrors,shoulder,hip,upperError,lowerError,gripResidualError};
}

async function exercise(tree,floor) {
  const options={groundAt:()=>floor};
  const lab=armature(tree,options), legacyLab=armature(tree,options);
  const reference=fromAsset(await loadCandidate(lab));
  const unit=newPuppet(lab), legacy=newPuppet(legacyLab);
  const {THREE}=lab, {scheduled,snapshot}=timeline(floor);
  step(lab,unit,snapshot,0);
  const parts=assetParts(unit,reference);
  assert.equal(parts.size,5);
  const report=[];
  let frame=1;
  for(const phase of scheduled){
    const row={name:phase.name,min:Infinity,peakClearance:-Infinity,rightGrip:0,leftGrip:0,shoulder:0,hip:0,
      settledMin:Infinity,settledMax:-Infinity,upperError:0,lowerError:0,gripResidualError:0};
    while(frame*dt<=phase.start+phase.duration+1e-9){
      step(lab,unit,snapshot,frame);
      step(legacyLab,legacy,snapshot,frame);
      assert.ok(unit.g.position.distanceTo(legacy.g.position)<1e-9,phase.name+' changed the authoritative actor root');
      assert.ok(unit.g.quaternion.angleTo(legacy.g.quaternion)<1e-7,phase.name+' changed the authoritative actor orientation');
      const [a,b]=legacy.buf, k=Math.min(1,Math.max(0,(frame*dt*1000-a.t)/(b.t-a.t)));
      const crouch=a.cr+(b.cr-a.cr)*k, prone=a.pr+(b.pr-a.pr)*k;
      const expectedGun=legacy.worldGun.position.clone();
      expectedGun.y+=.27*crouch*prone;
      assert.ok(unit.worldGun.position.distanceTo(expectedGun)<1e-9,phase.name+' changed the weapon mount beyond its duplicate crouch offset');
      assert.ok(unit.worldGun.quaternion.angleTo(legacy.worldGun.quaternion)<1e-7,phase.name+' changed the existing weapon rotation');
      for(const key of ['armR','armL']){
        assert.ok(unit[key].position.distanceTo(legacy[key].position)<1e-9,phase.name+' changed a legacy arm pivot');
        assert.ok(unit[key].quaternion.angleTo(legacy[key].quaternion)<1e-7,phase.name+' changed a legacy hit arm rotation');
        assert.ok(unit[key].scale.distanceTo(legacy[key].scale)<1e-9,phase.name+' changed a legacy hit arm scale');
      }
      if ((phase.name==='walk'||phase.name==='run') && Math.abs(unit.riptideVisual.stance.gait)>.08) {
        const left=parts.get('Left leg').skeleton.bones[2].getWorldPosition(new THREE.Vector3());
        const right=parts.get('Right leg').skeleton.bones[2].getWorldPosition(new THREE.Vector3());
        const lead=unit.g.worldToLocal(right).z-unit.g.worldToLocal(left).z;
        assert.ok(lead*unit.riptideVisual.stance.gait>0,phase.name+' reversed the existing gait phase');
      }
      const bounds=new THREE.Box3();
      for(const mesh of parts.values())bounds.union(visiblePartBounds(THREE,mesh));
      const clearance=bounds.min.y-floor;
      assert.ok(Number.isFinite(clearance)&&Number.isFinite(bounds.max.y),phase.name+' contains a non-finite visible vertex');
      row.min=Math.min(row.min,clearance);
      row.peakClearance=Math.max(row.peakClearance,clearance);
      if(frame*dt>phase.start+phase.duration-.1){
        row.settledMin=Math.min(row.settledMin,clearance);
        row.settledMax=Math.max(row.settledMax,clearance);
      }
      const errors=contact(THREE,parts,unit,reference.rig,lab.context.WORLD_WEAPON_META.carbine);
      for(const name of Object.keys(errors))row[name]=Math.max(row[name],errors[name]);
      row.finalClearance=clearance;
      row.finalHeight=bounds.max.y-floor;
      frame++;
    }
    report.push(row);
  }
  return {report,parts};
}

for(const tree of ['www','phone-host']){
  test(tree+' Riptide keeps grounded contact and constrains staged weapon reach',async t=>{
    // Use a raised floor on the host tree to catch accidentally absolute Y offsets.
    const floor=tree==='www'?0:1.25;
    const {report,parts}=await exercise(tree,floor);
    for(const row of report){
      t.diagnostic(row.name+' min='+row.min.toFixed(4)+' m floor clearance, hip gap max='+row.hip.toFixed(3)+
        ' m, right/left grip gaps '+row.rightGrip.toFixed(4)+'/'+row.leftGrip.toFixed(4)+' m, shoulder max='+row.shoulder.toFixed(4)+
        ' m, segment errors '+row.upperError.toExponential(2)+'/'+row.lowerError.toExponential(2)+' m');
    }
    const violations=report.filter(row=>row.min < -maximumPenetration);
    assert.deepEqual(violations.map(row=>[row.name,+(row.min.toFixed(4))]),[],
      'Visible mesh should stay within the 1 mm ground penetration tolerance throughout the timeline');
    const byName=new Map(report.map(row=>[row.name,row]));
    const stand=byName.get('stand'), crouch=byName.get('crouch'), prone=byName.get('prone');
    const wireProne=byName.get('wire prone');
    for(const row of [stand,crouch,prone,wireProne,byName.get('land and settle'),byName.get('return to idle'),byName.get('wire prone recovery')]){
      assert.ok(row.finalClearance<=.025,row.name+' floats above the floor after settling');
      assert.ok(row.settledMax-row.settledMin<=.008,row.name+' drifts while holding a stationary stance');
    }
    assert.ok(stand.finalHeight>1.7 && stand.finalHeight<2.0,'standing body stays at the approved size');
    assert.ok(crouch.finalHeight<stand.finalHeight-.12,'the crouch lowers the body');
    assert.ok(prone.finalHeight<stand.finalHeight-.45,'the prone pose lowers the body');
    assert.ok(wireProne.finalHeight<stand.finalHeight-.45,'both transmitted stance fields still yield a low pose');
    assert.ok(byName.get('jump to landing').peakClearance>.18,'the jump visibly clears the floor');
    for(const row of report){
      assert.ok(row.rightGrip<=stagedGripTolerance,row.name+' exceeds the right grip regression ceiling');
      assert.ok(row.leftGrip<=stagedGripTolerance,row.name+' exceeds the left grip regression ceiling');
      assert.ok(row.gripResidualError<=jointTolerance,row.name+' wrist deviates from its constrained target');
      assert.ok(row.upperError<=jointTolerance&&row.lowerError<=jointTolerance,row.name+' changes an authored arm length');
      assert.ok(row.shoulder<.005,row.name+' shoulder pivot loses its torso attachment');
      assert.ok(row.hip<.10,row.name+' proximal leg seam loses its torso attachment');
    }
    for(const part of legParts){
      const mesh=parts.get(part);
      assert.ok(mesh.matrixWorld.elements.every(Number.isFinite),part+' retains valid pose transforms');
    }
  });
}
