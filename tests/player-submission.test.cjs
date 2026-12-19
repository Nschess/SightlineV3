'use strict';
// CPU geometry and pose regressions. Rendering and device acceptance stay separate.
const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const {armature,slice}=require('./riptide-integration-harness.cjs');
const {createCanvas,useActualCarbine}=require('./riptide-carbine-fixture.cjs');

function storage(a) {
  return Buffer.from(a.array.buffer,a.array.byteOffset,a.array.byteLength);
}

for(const tree of ['www','phone-host']){
  const lab=armature(tree,{createCanvas,privateRoster:true});
  useActualCarbine(lab);
  const {context:c,THREE:T,html}=lab;
  const submit=c.SightlinePlayerSubmission;
  test(tree+' Foundry preserves positions, corners, maps, surface response and original full-view fallback',()=>{
    const reference=c.SightlineRealism.rookFoundry(),packed=submit.foundry(T),group=new T.Group();
    for(const slot of ['body','irons','mount','magazine','bolt']){
      assert.equal(packed[slot].children.length,reference[slot].children.length);
      group.add(packed[slot]);
      for(const m of packed[slot].children){
        const orig=reference[slot].getObjectByName(m.name);
        const a=m.geometry.attributes,b=orig.geometry.attributes;
        assert.deepEqual(storage(a.position),storage(b.position));
        assert.deepEqual(storage(m.geometry.index),storage(orig.geometry.index));
        const mat=m.material,old=orig.material;
        for(const k of ['color','specular'])assert.ok(old[k].equals(mat[k]));
        for(const k of ['name','flipY','wrapS','wrapT','encoding'])assert.equal(mat.map[k],old.map[k]);
        assert.equal(mat.shininess,old.shininess);
        const shader={...T.ShaderLib.phong,uniforms:{}};
        mat.onBeforeCompile(shader);
        assert.match(shader.vertexShader,/vColor = vec3\(color.r\) \* 4.0/);
        const scale=Number(shader.vertexShader.match(/uv \* (\d+)\.0/)[1]);
        for(let i=0;i<b.position.count*3;i++){
          assert.ok(Math.abs(a.normal.array[i]/127-b.normal.array[i])<.004);
          assert.ok(Math.abs(a.color.array[Math.floor(i/3)]*4/65535-b.color.array[i])<.00004);
        }
        for(let i=0;i<b.uv.count*2;i++)
          assert.ok(Math.abs(a.uv.array[i]*scale/(scale===1?65535:32767)-b.uv.array[i])<.00025);
      }
    }
    const m=packed.body.children[0],geo=m.geometry,cam=new T.PerspectiveCamera(72,16/9,.05,200);
    const triangles=()=>{const list=[],ix=geo.index.array;for(let i=0;i<ix.length;i+=3)list.push(ix[i]+','+ix[i+1]+','+ix[i+2]);return list.sort()};
    const all=triangles();
    submit(T,group,'rook117');assert.deepEqual(triangles(),all);
    cam.position.set(-.2,.204,.45);cam.updateMatrixWorld(true);group.updateMatrixWorld(true);
    m.onBeforeRender(null,null,cam,geo,m.material);
    const {start,count}=geo.drawRange;
    assert.ok(count>0&&count<geo.index.count);
    const v=new T.Vector3(),p=new T.Vector3(),q=new T.Vector3(),eye=new T.Vector3();
    const vertex=(dst,i)=>dst.fromBufferAttribute(geo.attributes.position,geo.index.getX(i));
    for(let i=start+count;i<geo.index.count;i+=3){
      vertex(v,i);vertex(p,i+1);vertex(q,i+2);
      assert.ok(p.sub(v).cross(q.sub(v)).dot(eye.subVectors(cam.position,v))<0);
    }
    m.onAfterRender(null,null,cam,geo);
    assert.equal(geo.drawRange.start,0);assert.equal(geo.drawRange.count,Infinity);
    m.onBeforeRender(null,null,new T.OrthographicCamera(),geo,m.material);
    assert.equal(geo.drawRange.count,Infinity);
  });

  test(tree+' rigid groups preserve transformed corners, separate moving parents and paint selection',()=>{
    function corners(group){
      const result=[],v=new T.Vector3();
      for(const m of group.children){
        if(!m.isMesh)continue;
        m.updateMatrix();
        const a=m.geometry.attributes.position,ix=m.geometry.index;
        for(let i=0;i<(ix||a).count;i++)
          result.push(v.fromBufferAttribute(a,ix?ix.getX(i):i).applyMatrix4(m.matrix).toArray().map(Math.fround).join(','));
      }
      return result.sort();
    }
    for(const key of ['stinger','aurora','rampart']){
      const g=c.buildVariant(key),u=g.userData;
      const parents=[g.getObjectByName('unique-chassis-'+key),u.mag,u.fresh,u.ch,u.profileOptic].filter(Boolean);
      const before=parents.map(corners);
      submit(T,g,key);
      assert.deepEqual(parents.map(corners),before);
      const layer=parents[0].children.find(m=>m.userData.playerPaint);
      assert.ok(layer);
      const shader={...T.ShaderLib.phong,uniforms:{}};
      layer.material.onBeforeCompile(shader);
      assert.equal(shader.uniforms.playerTint.value.length,12);
      assert.match(shader.vertexShader,/playerTint\[int\(surface.w\)\]/);
      assert.match(shader.fragmentShader,/material.specularColor=vSurface.rgb/);
      if(key==='aurora'){
        assert.equal(u.mag.children.length,2);
        assert.equal(u.mag.children.filter(m=>m.material.transparent).length,1);
      }else assert.equal(u.mag.children.length,1);
      for(const clip of u.mag.children)
        assert.ok(u.fresh.children.some(m=>m.geometry===clip.geometry&&m.material===clip.material));
      assert.notEqual(u.mag,u.fresh);
    }
  });

  test(tree+' hidden operator proxies keep ordered damage geometry and pivots without an atlas',()=>{
    const op=c.ME,source=c.SightlineClaudeCharacterV128;
    const before=source.bake(op,T),after=source.bake(op,T,true);
    assert.ok(before.mat.map&&!after.mat.map&&after.proxyOnly);
    for(const k of ['body','legR','legL','armR','armL']){
      const a=before[k],b=after[k];
      for(const attr of ['position','uv'])assert.deepEqual(storage(a.attributes[attr]),storage(b.attributes[attr]));
      assert.deepEqual(storage(a.index),storage(b.index));
      assert.ok(a.boundingBox.equals(b.boundingBox));
      assert.ok(!b.attributes.normal&&!b.attributes.color);
    }
    for(const k of ['armRAnchor','armLAnchor','armRDefault','armLDefault'])assert.deepEqual(before[k],after[k]);
  });

  test(tree+' inactive puffs skip transforms, pooled shells reset and magazine expiry preserves shared metal',()=>{
    const scene=new T.Scene(),metal=new T.MeshPhongMaterial(),v=new T.Vector3();
    let disposed=0;
    metal.addEventListener('dispose',()=>disposed++);
    const ctx={THREE:T,scene,camera:new T.PerspectiveCamera(),mMetal:metal,G:{fx:'high'},
      puffGeo:null,puffPool:[],effects:[],shellGeo:null,shellPool:[],shellMat:null,
      tmpV:v,tmpV2:v.clone(),legendBoltsTick(){},sfxTone(){}};
    vm.runInNewContext(slice(html,'function updatePooledEffectMatrix(', 'function addDecal(')
      +slice(html,'function updateEffects(dt)','/* ---------- hud'),ctx);
    ctx.addPuff(v,0,1);ctx.addShell();
    const [puff,shell]=ctx.effects;
    const mesh=new T.Mesh(new T.BoxGeometry(),metal);
    scene.add(mesh);ctx.effects.push({obj:mesh,geo:mesh.geometry,ttl:.1});
    ctx.updateEffects(2);assert.equal(disposed,0);assert.equal(mesh.parent,null);
    assert.equal(ctx.effects.length,0);
    const p=puff.obj;let visits=0;
    p.updateMatrix=function(){visits++;T.Object3D.prototype.updateMatrix.call(this)};
    scene.updateMatrixWorld(true);assert.equal(visits,0);
    ctx.addPuff(v.set(1,2,3),0,1);ctx.addShell();scene.updateMatrixWorld(true);
    assert.equal(visits,1);assert.equal(ctx.effects[0].obj,p);
    assert.equal(ctx.effects[1].vel,shell.vel);assert.equal(shell.vel.y,1.8);
  });
}
