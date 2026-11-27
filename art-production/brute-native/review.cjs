'use strict';
const fs=require('node:fs'), path=require('node:path'), vm=require('node:vm');
const {execFileSync}=require('node:child_process'),assert=require('node:assert/strict');
const {armature,slice}=require('../../tests/riptide-integration-harness.cjs');
const {glb}=require('../riptide-stylized/encode.cjs');
const {importReview}=require('../../tools/review-riptide-glb.cjs');
const {decodeAtlas,renderFrames}=require('../../tools/render-riptide-glb-review.cjs');
const {createCanvas}=require('@napi-rs/canvas');
function review({family,base,previous=base,scale,outputDir,views,labels,dest}){
  const pivots=[[0,0,0],[-.14,.85,0],[.14,.85,0]];
  const rig={scale,parts:Object.fromEntries(['Body','Left leg','Right leg'].map((name,i)=>[name,pivots[i].map((v,j)=>v*scale[j])]))};
  const history=new Map();
  function historicalText(rev,name){
    const key=rev+':AndroidProject/app/src/main/assets/www/'+name;
    if(!history.has(key))history.set(key,execFileSync('git',['show',key],{maxBuffer:16e6,encoding:'utf8'}));
    return history.get(key);
  }
  function actors(old,quality){
    const readAsset=old?(name=>historicalText(typeof old==='string'?old:base,name)):undefined;
    const lab=armature('www',{readAsset,createCanvas:()=>createCanvas(1,1)});
    const ctx=lab.context;
    vm.runInContext(slice(lab.html,'var ZT = {','var hordeWarmAppearances'),ctx);
    ctx.SightlineClaudeCharacterV128.setQuality(quality);
    return {three:lab.THREE,units:ctx.ZOPS[family].map(op=>ctx.makeUnit(0,0,op))};
  }
  function exportAsset(u) {
    const parts=u.meshes.map((m,i)=>{
      const a=m.geometry.attributes;
      assert.deepEqual(m.position.toArray(),pivots[i]);
      return {name:Object.keys(rig.parts)[i],position:a.position.array,normal:a.normal.array,
        uv:a.uv.array.map((v,k)=>k%2?1-v:v),color:a.color.array,indices:m.geometry.index.array};
    });
    return glb(parts,u.tpl.mat.map.image.toBuffer('image/png'),rig,{},{
      generator:'Sightline native '+family[0].toUpperCase()+family.slice(1)+' template export',material:'Hollowed '+family[0].toUpperCase()+family.slice(1)});
  }
  function compareDamage(a,b,three){
    for(let i=0;i<3;i++){
      const old=a.meshes[i],m=b.meshes[i],g=m.userData.walkerDamageGeometry;
      assert.deepEqual(Array.from(g.attributes.position.array),Array.from(old.geometry.attributes.position.array));
      assert.deepEqual(Array.from(g.index.array),Array.from(old.geometry.index.array));
      for(const turn of [0,.79,1.57]){
        for(const obj of [old,m]){obj.parent.rotation.y=turn;obj.rotation.x=i?.4:0;obj.parent.updateMatrixWorld(true);}
        for(let y=.12;y<2.5;y+=.14)for(let x=-.84;x<.85;x+=.09){
          const ray=new three.Raycaster(new three.Vector3(x,y,-3),new three.Vector3(0,0,1));
          const cast=obj=>ray.intersectObject(obj).map(h=>{assert.equal(h.object,obj);return h.distance;});
          assert.deepEqual(cast(m),cast(old));
        }
      }
      for(const obj of [old,m]){obj.rotation.x=0;obj.parent.rotation.y=0;obj.parent.updateMatrixWorld(true);}
    }
  }
  for(const q of [.85,.55,.35]){
    const old=actors(true,q), now=actors(false,q);
    const prior=dest&&q===.85&&!process.argv.includes('--export-only')?actors(previous,q):null;
    for(let i=0;i<2;i++){
      const unit=now.units[i],ref=old.units[i];
      compareDamage(ref,unit,now.three);
      const bytes=exportAsset(unit), asset=importReview(bytes,rig,family);
      const info=asset.report;
      const damageBytes=unit.tpl.hitGeometry.reduce((total,geo)=>
        total+geo.index.array.byteLength+Object.values(geo.attributes).reduce((sum,a)=>sum+a.array.byteLength,0),0);
      assert.deepEqual(unit.g.scale.toArray(),ref.g.scale.toArray());
      assert.deepEqual(unit.g.scale.toArray(),scale);
      // Body contains the pelvis through the face. Stray lip geometry used to sit below the feet.
      assert.ok(asset.group.children[0].geometry.boundingBox.min.y>.55,'Detached upper-body geometry');
      if(!dest && q===.85)assert.deepEqual(bytes,fs.readFileSync(path.join(outputDir,family+'-'+i+'.glb')));

      for(const mesh of asset.group.children){
        const {normal,uv,color}=mesh.geometry.attributes;
        for(let j=0;j<normal.count;j++)assert.ok(Math.abs(Math.hypot(normal.getX(j),normal.getY(j),normal.getZ(j))-1)<1e-5);
        assert.ok(uv.array.every(v=>v>=0&&v<=1));assert.ok(color.array.every(v=>v>=0&&v<=1));
      }
      console.log(JSON.stringify({quality:q,variant:i,triangles:info.triangles,originalTriangles:ref.meshes.reduce((sum,m)=>sum+m.geometry.index.count/3,0),geometryBytes:info.geometryBytes,damageBytes,atlas:info.atlas,sha:info.sha256}));
      assert.equal(info.drawSubmissionsForOneOpaquePass,3);
      assert.equal(info.atlas.width,256);assert.equal(info.atlas.height,256);
      if(dest&&q===.85){
        fs.writeFileSync(path.join(dest,family+'-'+i+'.glb'),bytes);
        if(process.argv.includes('--export-only'))continue;
        const referenceAsset=importReview(exportAsset(prior.units[i]),rig,family);
        renderFrames(path.join(dest,'variant-'+i),[referenceAsset,asset].map((a,j)=>({
          name:labels[j],asset:a,texture:decodeAtlas(a.image)
        })),views,{
             selfShadow:true,method:'Export from the production character factory, matched cameras and scale.'
        });
      }
    }
  }
}

module.exports=review;
if(require.main===module)review({
  family:'brute',base:'bef6687b96291c975e798319cc45de67fe7af5ec',
  previous:'4cd3380b11fbaecc34655ab2d4180adc3e0bbd50',
  scale:[1.4,1.28,1.4],outputDir:__dirname,dest:process.argv[2],
  labels:['Brute · 4cd3380','Refined Brute'],
  views:[['front',0,1.12,2.5],['profile',90,1.12,2.5],['rear',180,1.12,2.5],
    ['three-quarter',32,1.12,2.5],['face',9,2.10,.62,0,-.06],['upper-body',25,1.73,1.28],
    ...[10,20,30].map(d=>[d+'m',0,1.14,0,d])]
});
