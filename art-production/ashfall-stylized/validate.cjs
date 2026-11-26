'use strict';
const assert=require('node:assert/strict');
const {importReview}=require('../../tools/review-riptide-glb.cjs');
const {verifyGeometry}=require('../riptide-stylized/verify.cjs');
function validateHuman(bytes,rig){
  const model=importReview(bytes,rig);
  const checked=verifyGeometry(model,rig);
  const doc=JSON.parse(bytes.toString('utf8',20,20+bytes.readUInt32LE(12)));
  const arms=['left','right'].map(side=>{
    const name=side[0].toUpperCase()+side.slice(1)+' arm';
    const arm=doc.nodes.find(n=>n.name===name).extras?.sightlineArmBind;
    for(const key of ['elbow','wrist']){
      assert.ok(Array.isArray(arm?.[key])&&arm[key].length===3&&arm[key].every(Number.isFinite),name+' needs a finite shoulder-local '+key+' landmark in metres');
    }
    const gap=(a,b)=>Math.hypot(...a.map((x,i)=>x-b[i]));
    assert.ok(gap(arm.wrist,rig.grip[side].offset)<.001,name+' wrist is more than 1 mm from the supplied grip');
    const lengths={upper:Math.hypot(...arm.elbow),forearm:gap(arm.elbow,arm.wrist)};
    assert.ok(lengths.upper>0&&lengths.forearm>0,name+' has a zero-length bone');
    return lengths;
  });
  for(const key of ['upper','forearm'])assert.ok(Math.abs(arms[0][key]-arms[1][key])<=.001,'bilateral '+key+' differs by over 1 mm in local bind');
  assert.ok(checked.minimum[1]>=-.001&&checked.minimum[1]<=.025,'place bind soles within -1 to +25 mm of the floor');
  return {sha256:model.report.sha256,checked,arms,triangles:model.report.triangles,geometryBytes:model.report.geometryBytes,atlas:model.report.atlas,
    status:'Static import only; verify mesh landmarks, pose, named sockets, damage alignment, rights and device budgets independently'};
}
module.exports={validateHuman};
