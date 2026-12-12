'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const test=require('node:test');
const {labFor,actors}=require('./professional-handling.test.cjs');
const {createHash}=require('node:crypto');

const root=path.resolve(__dirname,'..');
const deg=180/Math.PI;

function fabricEdges(v,side) {
  const {position,skinIndex,skinWeight}=v.asset.g.attributes;
  const index=v.asset.g.index.array, leg=v.legs[side],thigh=leg.start;
  const supported=new Uint8Array(position.count);
  for(let i=0;i<position.count;i++){
    const y=position.getY(i);
    if(y<leg.ankle.y||y>leg.ankle.y+leg.b+.15)continue;
    let total=0;
    for(let j=4*i;j<4*i+4;j++)if(skinIndex.array[j]>=thigh&&skinIndex.array[j]<=thigh+3)total+=skinWeight.array[j];
    if(total>127)supported[i]=1;
  }
  const edges=new Map();
  for(let i=0;i<index.length;i+=3){
    for(let j=0;j<3;j++){
      const x=index[i+j],y=index[i+(j+1)%3];
      if(!supported[x]||!supported[y])continue;
      const low=Math.min(x,y),high=Math.max(x,y),key=low*position.count+high;
      if(edges.has(key))continue;
      const length=Math.hypot(position.getX(x)-position.getX(y),position.getY(x)-position.getY(y),position.getZ(x)-position.getZ(y));
      if(length>=.018)edges.set(key,[x,y,length]);
    }
  }
  return Array.from(edges.values());
}

function measure(lab,dt=.05){
  const {context:c,THREE:T}=lab,units=actors(lab,Array.from(c.OPS,o=>o.id));
  const hips=new T.Vector3(), knee=new T.Vector3(), ankle=new T.Vector3(), up=new T.Vector3(), low=new T.Vector3();
  const p=new T.Vector3(),q=new T.Vector3(),work=new T.Matrix4(),o=new T.Vector3(),s=new T.Vector3();
  const bindPosition=new T.Vector3();
  const stages=[['walk',0,-1.9,0,0,0],['run',0,-5,0,0,0],['strafe',3.6,0,.25,0,0],
    ['reverse',-3.6,0,-.25,0,0],['back',0,2.8,-.25,0,0],['stop',0,0,0,0,0],
    ['crouch',0,-1.2,0,1,0],['prone',0,-.55,0,1,1],['recover',0,0,0,0,0]];
  const state=units.map(actor=>{
    const v=actor.riptideVisual;
    let inverseBindError=0;
    for(const [i,bone] of v.bones.entries()){
      bindPosition.fromArray(v.asset.translations[i]);
      for(let n=bone.parent;n!==v.mesh;n=n.parent)bindPosition.add(p.fromArray(v.asset.translations[v.bones.indexOf(n)]));
      inverseBindError=Math.max(inverseBindError,bindPosition.applyMatrix4(v.mesh.skeleton.boneInverses[i]).length());
    }
    return {name:actor.op.name,edges:[fabricEdges(v,0),fabricEdges(v,1)],inverseBindError,stages:{}};
  });
  let time=0,x=0,z=0;
  for(const [name,vx,vz,yaw,cr,pr] of stages){
    const steps=Math.round((name==='run'?3:1.25)/dt);
    for(let f=0;f<steps;f++){
      const ox=x,oz=z;
      x+=vx*dt;z+=vz*dt;
      const packet={yaw,x,y:0,z,pitch:0,cr,pr,rl:0,al:true};
      for(const [i,actor] of units.entries()){
        actor.buf=[{...packet,x:ox,z:oz,t:time},{...packet,t:time+dt*1000}];
        c.mpPuppetStep(actor,dt,time+dt*1000);
        const v=actor.riptideVisual;
        const row=state[i].stages[name]??={kneeDegrees:180,stretch:0,reachRatio:0,bootSpreadMm:0,
          edgeSamples:0,boneLengthErrorMm:0,boneScaleError:0};
        assert.ok(v.bones.every(b=>Math.abs(1-b.quaternion.length())<.001));
        for(const b of v.bones)row.boneScaleError=Math.max(row.boneScaleError,Math.abs(1-b.scale.x),Math.abs(1-b.scale.y),Math.abs(1-b.scale.z));
        row.bootSpreadMm=Math.max(row.bootSpreadMm,1000*v.bones[15].getWorldPosition(p).distanceTo(v.bones[19].getWorldPosition(q)));
        for(const [side,leg] of v.legs.entries()){
          // Convert world positions back to the mesh coordinate system.
          // Actor proportions are authored per operator and may be anisotropic.
          v.mesh.worldToLocal(v.bones[leg.start].getWorldPosition(hips));
          v.mesh.worldToLocal(v.bones[leg.start+1].getWorldPosition(knee));
          v.mesh.worldToLocal(v.bones[leg.start+2].getWorldPosition(ankle));
          up.copy(knee).sub(hips);low.copy(ankle).sub(knee);
          row.kneeDegrees=Math.min(row.kneeDegrees,up.angleTo(low)*deg);
          row.reachRatio=Math.max(row.reachRatio,hips.distanceTo(ankle)/(leg.a+leg.b));
          row.boneLengthErrorMm=Math.max(row.boneLengthErrorMm,1000*Math.abs(up.length()-leg.a),1000*Math.abs(low.length()-leg.b));
          if(f%4===0)for(const [a,b,bindLength] of state[i].edges[side]){
            v.runtime.skinVertex(v.mesh,a,p,work,o,s);
            v.runtime.skinVertex(v.mesh,b,q,work,o,s);
            const ratio=p.distanceTo(q)/bindLength;
            if(ratio>row.stretch){row.stretch=ratio;row.stretchAt={side,a,b,frame:f,bindLength};}
            row.edgeSamples++;
          }
        }
      }
      time+=dt*1000;
    }
  }
  return state.map(({edges,...row})=>({...row,edges:edges.map(items=>items.length)}));
}

if(require.main===module)test('ten skinned leg meshes preserve binds and reduce fabric elongation in the live puppet pose',async t=>{
  const lab=await labFor(process.env.SIGHTLINE_ANATOMY_SOURCE||root,'www');
  const rows=measure(lab);
  if(process.env.SIGHTLINE_ANATOMY_OUT)fs.writeFileSync(process.env.SIGHTLINE_ANATOMY_OUT,JSON.stringify(rows,null,2)+'\n');
  for(const row of rows){
    t.diagnostic(JSON.stringify(row));
    assert.ok(row.inverseBindError<.00001,row.name+' inverse bind');
    assert.ok(Object.values(row.stages).every(r=>r.boneLengthErrorMm<.001&&r.boneScaleError===0&&r.edgeSamples>0));
  }
  // Run after all diagnostic rows have been captured. R6 exceeds three
  // times bind length on this preselected, geometrically fixed edge set.
  for(const row of rows)assert.ok(Object.values(row.stages).every(r=>r.stretch<1.95),row.name+' garment elongation');
});

if(require.main===module)test('recovered operators match the original GLB hashes in both runtime trees',()=>{
  // Independently verified against operators_glb.zip and preserved R6.
  const hashes={
    rivet:'5eeb00fbe3d225fbf4061b78be0564a454b385740bb6ac7714e58a8bb008749e',
    tarn:'ccc3958f816172cce2f9130ef234e56d0dca0950a46bac78b1f2a9bd6e94f762',
    quill:'38ac7d1d25d4ad5d57f99b0732e615b8a6a9bc01df7ec7c10f9a798f0ee59bb6',
    vesper:'aa016c78130807bd45c9251e6b94ab8a6d9c8b53754311b2547ad4a41b87c982',
    cinder:'87a4d2c0c2e61fa0ea3561fa7b6b90c1f4c582d81d93323333bdacdb89395322',
    moss:'e024f8d5ae3c3069250a9dcde047d064d09cda68add40dd91c2c8050b860715c',
    brick:'fa1a3a83dbde1357ddc3fc69ce7348d0d67129c6cfd98b185be8c7d8a1e90bba',
    dune:'3f5cf61866c964db8977e65b6eff0de5d3b38328da033a889d6e7c55e358127c'
  };
  for(const tree of ['www','phone-host'])for(const [id,expected] of Object.entries(hashes)){
    const asset=path.join(root,'AndroidProject/app/src/main/assets',tree,'operators',id+'.glb');
    assert.equal(createHash('sha256').update(fs.readFileSync(asset)).digest('hex'),expected,tree+'/'+id);
  }
});

module.exports={measure};
