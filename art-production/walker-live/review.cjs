'use strict';
const fs=require('node:fs'), path=require('node:path'), vm=require('node:vm');
const {execFileSync}=require('node:child_process'),assert=require('node:assert/strict');
const {armature,slice}=require('../../tests/riptide-integration-harness.cjs');
const {glb}=require('../riptide-stylized/encode.cjs');
const {importReview}=require('../../tools/review-riptide-glb.cjs');
const {decodeAtlas,renderFrames}=require('../../tools/render-riptide-glb-review.cjs');
const {createCanvas}=require('@napi-rs/canvas');
const base='d2323323a3991b9530262975d435c3af585d968a';
const rig={scale:[1,1,1],parts:{Body:[0,0,0],'Left leg':[-.14,.85,0],'Right leg':[.14,.85,0]}};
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
  return {three:lab.THREE,units:ctx.ZOPS.walker.map(op=>ctx.makeUnit(0,0,op))};
}
function exportAsset(u) {
  const parts=u.meshes.map((m,i)=>{
    const a=m.geometry.attributes;
    assert.deepEqual(m.position.toArray(),Object.values(rig.parts)[i]);
    return {name:Object.keys(rig.parts)[i],position:a.position.array,normal:a.normal.array,
      uv:a.uv.array.map((v,k)=>k%2?1-v:v),color:a.color.array,indices:m.geometry.index.array};
  });
  return glb(parts,u.tpl.mat.map.image.toBuffer('image/png'),rig,{},{
    generator:'Sightline native Walker template export',material:'Hollowed Walker'});
}
function compareDamage(a,b,three){
  for(let i=0;i<3;i++){
    const old=a.meshes[i],m=b.meshes[i],g=m.userData.walkerDamageGeometry;
    assert.deepEqual(Array.from(g.attributes.position.array),Array.from(old.geometry.attributes.position.array));
    assert.deepEqual(Array.from(g.index.array),Array.from(old.geometry.index.array));
    for(const turn of [0,.79,1.57]){
      for(const obj of [old,m]){obj.parent.rotation.y=turn;obj.rotation.x=i?.4:0;obj.parent.updateMatrixWorld(true);}
      for(let y=.12;y<1.9;y+=.20)for(let x=-.35;x<.4;x+=.10){
        const ray=new three.Raycaster(new three.Vector3(x,y,-3),new three.Vector3(0,0,1));
        const cast=obj=>ray.intersectObject(obj).map(h=>{assert.equal(h.object,obj);return h.distance;});
        assert.deepEqual(cast(m),cast(old));
      }
    }
    for(const obj of [old,m]){obj.rotation.x=0;obj.parent.rotation.y=0;obj.parent.updateMatrixWorld(true);}
  }
}
const dest=process.argv[2];
for(const q of [.85,.55,.35]){
  const old=actors(true,q), now=actors(false,q);
  for(let i=0;i<2;i++){
    const unit=now.units[i],ref=old.units[i];
    compareDamage(ref,unit,now.three);
    const bytes=exportAsset(unit), asset=importReview(bytes,rig,'walker');
    const info=asset.report;
    // Body contains the pelvis through the face. Stray lip geometry used to sit below the feet.
    assert.ok(asset.group.children[0].geometry.boundingBox.min.y>.55,'Detached upper-body geometry');
    if(!dest && q===.85)assert.deepEqual(bytes,fs.readFileSync(path.join(__dirname,'walker-'+i+'.glb')));

    for(const mesh of asset.group.children){
      const {normal,uv,color}=mesh.geometry.attributes;
      for(let j=0;j<normal.count;j++)assert.ok(Math.abs(Math.hypot(normal.getX(j),normal.getY(j),normal.getZ(j))-1)<1e-5);
      assert.ok(uv.array.every(v=>v>=0&&v<=1));assert.ok(color.array.every(v=>v>=0&&v<=1));
    }
    console.log(JSON.stringify({quality:q,variant:i,triangles:info.triangles,geometryBytes:info.geometryBytes,atlas:info.atlas,sha:info.sha256}));
    // At 64 visible actors allow at most 10% additional triangles per tier.
    // Draws, texture dimensions and quality selection keep their existing gates.
    const previousCount=q<.5?4102:4778;
    assert.ok(info.triangles*64<=previousCount*64*1.10);assert.equal(info.drawSubmissionsForOneOpaquePass,3);
    assert.equal(info.atlas.width,256);assert.equal(info.atlas.height,256);
    if(dest&&q===.85){
      fs.writeFileSync(path.join(dest,'walker-'+i+'.glb'),bytes);
      if(process.argv.includes('--export-only'))continue;
      const prior=actors('3ed906f21d6845d6a8f5f550d0b0e0e2472bf08a',q).units[i];
      const previous=importReview(exportAsset(prior),rig,'walker');
      const live=importReview(exportAsset(ref),rig,'walker');
      renderFrames(path.join(dest,'variant-'+i),[live,previous,asset].map((a,j)=>({name:['Original live Walker','Rejected candidate','Reconstruction'][j],asset:a,texture:decodeAtlas(a.image)})),
        [['front',0,.92,2.02],['profile',90,.92,2.02],['rear',180,.92,2.02],['three-quarter',30,.92,2.02],['face',8,1.635,.40],['hands',0,1.19,.43,0,.25],
         ...[10,20,30].map(d=>[d+'m',0,.92,0,d])],{selfShadow:true,method:'Native baked geometry and texture, opaque software review, identical cameras.'});
    }
  }
}
