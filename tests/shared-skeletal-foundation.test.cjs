'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const {armature,loadCandidate,loadRuntime,poseActor} = require('./riptide-integration-harness.cjs');
const {createCanvas,useActualCarbine} = require('./riptide-carbine-fixture.cjs');

async function models(tree, canvas = createCanvas) {
  const lab=armature(tree,{createCanvas:canvas}), {context:c,THREE:T,assetDir}=lab;
  const runtime=require(path.join(assetDir,'rivet-skeletal-runtime.js'));
  const data=fs.readFileSync(path.join(assetDir,'rivet-cobalt.glb'));
  const {clips,translations}=runtime.decode(T,data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength));
  await loadCandidate(lab);
  const ashfall=loadRuntime(lab,fs.readFileSync(path.join(assetDir,'ashfall-stylized.glb')),200,lab.read('riptide-stylized-runtime.js'),'ashfall-stylized.glb');
  c.ashfallAsset=await ashfall.runtime.load(T);
  useActualCarbine(lab);
  const actors=[];
  for(const [id,team] of [['riptide',1],['ashfall',0]]){
    const source=c.selectedCharacterAsset(c.opById(id));
    const stock=c.mpEnsurePuppet({name:id,op:0,team,id:team*10+50,skin:'default',bot:true});
    const skeletal=runtime.convertApproved(T,source,clips,translations[0][1]);
    c.skeletalAssets[id]=skeletal;
    const review=c.mpEnsurePuppet({name:id,op:0,team,id:team*10+51,skin:'default',bot:true});
    actors.push({id,source,stock,skeletal,review});
  }
  return {lab,runtime,actors};
}

if (require.main===module) for(const tree of ['www','phone-host']) {
  test(tree+' preserves each approved bind and uses one shared skeleton through the real LAN pose consumer',async t=>{
    const {lab,runtime,actors}=await models(tree);
    const {context:c,THREE:T}=lab;
    for(const {id,source,stock,skeletal,review} of actors){
      assert.equal(review.riptideVisual.asset,skeletal);
      const {mesh,bones}=review.riptideVisual, point=new T.Vector3(), origin=new T.Vector3(), temp=new T.Vector3(), m=new T.Matrix4();
      assert.equal(review.riptideVisual.meshes.length,1);
      assert.equal(bones.length,22);
      const lengths=bones.map(b=>b.position.length());
      assert.equal(mesh.material.map,source.mat.map);
      assert.equal(skeletal.g.index.count,source.parts.reduce((s,p)=>s+p.index.count,0));
      let offset=0;
      for(const [i,part] of source.parts.entries()){
        const p=part.attributes.position;
        for(let n=0;n<p.count;n++){
          const attrs=skeletal.g.attributes, dst=offset+n;
          const pivot=source.bind.bindings[i][2].map((x,axis)=>x/source.bind.scale[axis]);
          const original=new T.Vector3().fromBufferAttribute(p,n).add(new T.Vector3().fromArray(pivot));
          const actual=new T.Vector3().fromBufferAttribute(attrs.position,dst);
          actual.x*=-1;actual.z*=-1;
          assert.ok(actual.distanceTo(original)<2e-7,id+' bind silhouette');
          assert.equal(attrs.uv.getX(dst),part.attributes.uv.getX(n));
          assert.equal(attrs.uv.getY(dst),part.attributes.uv.getY(n));
          const normal=part.attributes.normal, converted=attrs.normal;
          assert.equal(converted.getX(dst),-normal.getX(n));
          assert.equal(converted.getY(dst),normal.getY(n));
          assert.equal(converted.getZ(dst),-normal.getZ(n));
          assert.equal(attrs.skinWeight.array.slice(dst*4,dst*4+4).reduce((a,b)=>a+b),255);
        }
        offset+=p.count;
      }
      const metrics={};
      for(const [name,s] of Object.entries({stand:{},walk:{z:-.12},run:{z:-.29},aim:{pitch:.28},crouch:{cr:1},prone:{cr:1,pr:1},reload:{rl:.55},jump:{y:.25}})){
        poseActor(lab,stock,name,24,s);poseActor(lab,review,name,24,s);
        let floor=Infinity, floorBone;
        for(let i=0;i<skeletal.g.attributes.position.count;i++){
          runtime.skinVertex(mesh,i,point,m,origin,temp);
          assert.ok(Number.isFinite(point.length()));
          if(point.y<floor){floor=point.y;floorBone=bones[skeletal.g.attributes.skinIndex.array[i*4]].name;}
        }
        const gaps=['rightGrip','leftGrip'].map((key,i)=>bones[i?8:12].getWorldPosition(new T.Vector3())
          .distanceTo(review.worldGun.localToWorld(new T.Vector3().fromArray(c.WORLD_WEAPON_META.carbine[key]))));
        metrics[name]=[floor,...gaps].map(x=>Math.round(x*1000));
        assert.ok(floor+review.g.position.y>=-.005,id+' '+name+' ground penetration '+floor+' at '+floorBone);
        assert.ok(gaps[0]<.005,id+' trigger wrist gap');
        assert.ok(name==='reload' ? gaps[1]>.10&&gaps[1]<.33 : gaps[1]<.005,id+' support wrist '+name);
        assert.ok(bones.every((b,i)=>i===0||Math.abs(b.position.length()-lengths[i])<.001),id+' fixed limb lengths');
        assert.deepEqual(review.g.position.toArray(),stock.g.position.toArray());
        assert.deepEqual(Array.from(review.meshes,x=>x.matrixWorld.toArray()),Array.from(stock.meshes,x=>x.matrixWorld.toArray()));
      }
      const staged=review.riptideVisual;
      review.buf=[{t:1000,x:0,y:0,z:0,yaw:0,pitch:0,cr:0,pr:0,al:true,rl:0},{t:1050,x:0,y:0,z:-.1,yaw:0,pitch:0,cr:0,pr:0,al:true,rl:0}];
      let plantFrames=0,maxResidual=0,maxDrift=0;
      for(let i=0;i<55;i++){
        c.mpPuppetStep(review,.05,1050);
        for(const sample of review.buf)sample.z-=.1;
        if(staged.plant>=0){
          plantFrames++;maxResidual=Math.max(maxResidual,staged.plantedError);
          const ankle=bones[staged.plant===0?15:19].getWorldPosition(point);
          if(staged.plantWeight>.98)maxDrift=Math.max(maxDrift,Math.hypot(ankle.x-staged.anchor.x,ankle.z-staged.anchor.z));
        }
      }
      assert.ok(plantFrames>45);
      assert.ok(maxResidual<.003,id+' stance leg overreach '+maxResidual);
      assert.ok(maxDrift<.006,id+' planted ankle horizontal drift '+maxDrift);
      let minTransition=Infinity, transition;
      for(const [name,frame] of [['crouch',{cr:1}],['prone',{cr:1,pr:1}],['crouch',{cr:1}],['stand',{}],['jump',{y:.25}],['stand',{}]]){
        for(let f=0;f<10;f++){
          const y=frame.y ? Math.sin(Math.PI*(f+1)/11)*frame.y : 0;
          const sample={x:review.x,y,z:review.z,yaw:0,pitch:0,cr:frame.cr||0,pr:frame.pr||0,al:true,rl:0};
          review.buf=[{...sample,t:1000,y:review.y},{...sample,t:1050}];
          c.mpPuppetStep(review,.05,1050);
          for(let i=0;i<skeletal.g.attributes.position.count;i++){
            runtime.skinVertex(mesh,i,point,m,origin,temp);
            if(point.y+review.g.position.y<minTransition){
              minTransition=point.y+review.g.position.y;
              transition=[name,f,bones[skeletal.g.attributes.skinIndex.array[i*4]].name,staged.floorOffset];
            }
          }
        }
      }
      t.diagnostic(id+' transition floor clearance '+(minTransition*1000).toFixed(2)+' mm '+transition);
      assert.ok(minTransition>=-.007,id+' transition floor penetration '+minTransition+' '+transition);
      t.diagnostic(id+' [clearance, right wrist gap, left wrist gap] mm '+JSON.stringify(metrics)+', planted ankle drift '+(maxDrift*1000).toFixed(2)+' mm');
      const vertexBytes=Object.values(skeletal.g.attributes).reduce((sum,a)=>sum+a.array.byteLength,0)+skeletal.g.index.array.byteLength;
      t.diagnostic(id+' '+skeletal.g.index.count/3+' triangles, '+vertexBytes+' geometry bytes, '+skeletal.soles.length+' contact points');
    }
  });
}

module.exports={models};
