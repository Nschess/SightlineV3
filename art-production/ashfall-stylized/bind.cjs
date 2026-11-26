'use strict';

const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {armature}=require('../../tests/riptide-integration-harness.cjs');

function readBind(tree) {
  const assets=path.resolve(__dirname,'../../AndroidProject/app/src/main/assets',tree);
  const marker='var r = ik2(S, W0, ua, fa, pole), E = r.E, W = r.W;';
  const elbows={};
  const {context}=armature(tree,{readAsset(name) {
    const source=fs.readFileSync(path.join(assets,name),'utf8');
    if(name!=='character-realism-v12.js')return source;
    assert.equal(source.split(marker).length,2,'Stock IK observation point changed');
    return source.replace(marker,marker+' global.captureElbow(side, S, E);');
  }});
  context.captureElbow=(side, shoulder, elbow)=>{
    elbows[side<0?'Left arm':'Right arm']=Array.from(elbow,(n,i)=>n-shoulder[i]);
  };
  const a=context.makeUnit(0,0,context.opById('ashfall'));
  const scale=a.g.scale.toArray();
  const world=mesh=>mesh.position.toArray().map((n,i)=>n*scale[i]);
  const left=JSON.parse(JSON.stringify(a.tpl.handL)),right=JSON.parse(JSON.stringify(a.tpl.handR));
  const rig={scale,parts:{
    Body:[0,0,0],'Left leg':world(a.legs),'Right leg':world(a.legR),
    'Left arm':world(a.armL),'Right arm':world(a.armR)
  },grip:{left,right}};
  const armBinds={
    'Left arm':{elbow:elbows['Left arm'],wrist:left.offset},
    'Right arm':{elbow:elbows['Right arm'],wrist:right.offset}
  };
  return {rig,armBinds};
}

module.exports={readBind};
if(require.main===module) {
  const baseline=readBind('www');
  assert.deepEqual(baseline,readBind('phone-host'),'Android Ashfall bind parity');
  process.stdout.write(JSON.stringify(baseline,null,2)+'\n');
}
