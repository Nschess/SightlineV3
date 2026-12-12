'use strict';

const assert=require('node:assert/strict');
const path=require('node:path');
const test=require('node:test');
const {labFor,actors}=require('./professional-handling.test.cjs');

test('walking and strafing keep rendered boots grounded as the actor travels',async t=>{
  const root=path.resolve(__dirname,'..');
  const lab=await labFor(root,'phone-host');
  const {context,THREE}=lab;
  const units=actors(lab,Array.from(context.OPS,o=>o.id));
  assert.equal(units.length,10);
  const boots=units.map((unit,i)=>{
    unit.phase=.18+i*.31;
    const {asset}=unit.riptideVisual;
    const vertices=asset.soles.filter(index=>asset.g.attributes.position.getY(index)<.128);
    assert.ok(vertices.length>0,unit.op.name+' boot samples');
    return {vertices,last:new Float64Array(vertices.length*3)};
  });
  const point=new THREE.Vector3(),matrix=new THREE.Matrix4(),origin=new THREE.Vector3(),work=new THREE.Vector3();
  const dt=1/60,planeTolerance=.012;
  let x=0,z=0,time=0;
  for(const [name,vx,vz,slipLimit] of [['walk',0,-2,.040],['run',0,-5,.065],['strafe',2.5,0,.070]]){
    let worstSlip=0,unplantedFrames=0,groundPairs=0;
    for(let i=0;i<90;i++){
      const input={yaw:0,pitch:.055,y:0,cr:0,pr:0,al:true,rl:0};
      const begin={...input,x,z,t:time};
      x+=vx*dt;
      z+=vz*dt;
      time+=dt*1000;
      const end={...input,x,z,t:time};
      for(const [j,unit] of units.entries()){
        unit.buf=[{...begin},{...end}];
        context.mpPuppetStep(unit,dt,time);
        const {vertices,last}=boots[j],rig=unit.riptideVisual;
        let lowest=Infinity;
        for(const [k,index] of vertices.entries()){
          rig.runtime.skinVertex(rig.mesh,index,point,matrix,origin,work);
          point.applyMatrix4(rig.mesh.matrixWorld);
          const p=k*3;
          lowest=Math.min(lowest,point.y);
          if(i>=30&&point.y<=planeTolerance&&last[p+1]<=planeTolerance){
            groundPairs++;
            worstSlip=Math.max(worstSlip,Math.hypot(point.x-last[p],point.z-last[p+2]));
          }
          point.toArray(last,p);
        }
        if(i>=30&&lowest>planeTolerance)unplantedFrames++;
      }
    }
    t.diagnostic(JSON.stringify({name,worstSlipMm:+(worstSlip*1000).toFixed(1),unplantedFrames,groundPairs}));
    assert.ok(groundPairs>100,name+' world-space boot sample count');
    assert.ok(worstSlip<slipLimit,name+' near-ground boot displacement '+worstSlip);
    if(name!=='run')assert.equal(unplantedFrames,0,name+' both boots clear of the floor');
  }
});

test('upright travel stays within the approved rendered height range',async t=>{
  const root=path.resolve(__dirname,'..');
  const lab=await labFor(root,'phone-host'),c=lab.context,T=lab.THREE;
  const group=actors(lab,Array.from(c.OPS,o=>o.id));
  // Maximum drops measured from the approved dccb634 at the same speeds,
  // in millimetres, for the top of the equipped body mesh.
  const approved={
    Ashfall:[109,114],Cinder:[71,86],Moss:[78,81],Brick:[80,74],Dune:[81,84],
    Riptide:[111,113],Rivet:[73,91],Tarn:[82,85],Quill:[79,82],Vesper:[79,84]
  };
  const point=new T.Vector3(),origin=new T.Vector3(),scratch=new T.Vector3(),work=new T.Matrix4();
  const heights=group.map(()=>[]);
  let z=0,time=1000;
  for(const [stage,speed,frames] of [[0,0,72],[1,1.9,144],[-1,3.4,144],[2,5,144]]){
    for(let f=0;f<frames;f++){
      const input={x:0,y:0,z,yaw:0,pitch:0,cr:0,pr:0,rl:0,al:true,t:time};
      z-=speed/60;time+=1000/60;
      for(const actor of group){
        actor.buf=[input,{...input,z,t:time}];
        c.mpPuppetStep(actor,1/60,time);
      }
      if(stage<0||f<36||f%4!==0)continue;
      for(const [i,actor] of group.entries()){
        const v=actor.riptideVisual,mesh=v.mesh;
        let top=-Infinity;
        for(let j=0;j<mesh.geometry.attributes.position.count;j++){
          v.runtime.skinVertex(mesh,j,point,work,origin,scratch);
          top=Math.max(top,point.applyMatrix4(mesh.matrixWorld).y);
        }
        const current=heights[i][stage]??top;
        heights[i][stage]=stage===0?Math.max(current,top):Math.min(current,top);
      }
    }
  }
  for(const [i,actor] of group.entries()){
    const [standing,walk,sprint]=heights[i],limit=approved[actor.op.name];
    const drops=[walk,sprint].map(height=>Math.round((standing-height)*1000));
    t.diagnostic(actor.op.name+' visual top drop '+drops.join('/')+' mm');
    assert.ok(drops.every((mm,j)=>mm<=limit[j]+35),actor.op.name+' exceeds the approved movement drop: '+drops.join('/')+' mm');
  }
});
