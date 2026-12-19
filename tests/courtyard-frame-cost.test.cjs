'use strict';
// Render-list accounting using the bundled r128 scene, no browser or GPU timings.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {play}=require('./adventure-page-simulation.cjs');
const {resolveStaticTarget}=require('../tools/offline-static-server.cjs');

async function match() {
  let t=1000, seq=0, queue=[];
  const timers=new Map(), events={};
  const {game:g,context:c,lookup,faults}=play([],new Map(),false,{
    tree:'phone-host',
    prepare(c,lookup,root) {
      const origin='http://127.0.0.1:8080';
      c.location=new URL(origin+'/?review=1');
      c.AbortController=AbortController;c.Blob=Blob;c.scrollTo=()=>{};
      c.Image=class {set src(value){this.onload?.()}};
      c.URL=class extends URL {static createObjectURL(){return 'blob:fixture'}static revokeObjectURL(){}};
      c.fetch=async url=>{
        if (url==='/status') return Response.json({});
        const local=resolveStaticTarget(root,new URL(url,origin).pathname);
        return local ? new Response(fs.readFileSync(local.file)) : new Response(null,{status:404});
      };
      lookup('meta[name="sightline-route"]').content='lan-host';
      lookup('#stage').clientWidth=c.innerWidth=1720;
      lookup('#stage').clientHeight=c.innerHeight=853;
      lookup('.keys').parentNode=c.document.body;
      c.requestAnimationFrame=fn=>queue.push(fn);
      c.performance.now=()=>t;
      c.setTimeout=(fn,ms=0)=>{timers.set(++seq,[t+ms,fn]);return seq};
      c.clearTimeout=id=>timers.delete(id);
      c.addEventListener=(k,fn)=>{(events[k]??=[]).push(fn)};
      c.document.readyState='loading';
    },
    expose:function(){
      return {scene,camera,sky,sun,canvas,renderer,loaded:rosterLoads,resize,guns,
        get tiles(){return tileworksWorld},get state(){return state},get mode(){return R.mode},
        get current(){return cur},get actors(){return units.length},
        selectRuleMode,renderMenu,quitToMenu,setMap,equip(k){owned[k]=true;setWeapon(k)}};
    }
  });
  const T=c.THREE;
  // Only the texture decoding boundary is stubbed in the GLB loader.
  T.TextureLoader.prototype.loadAsync=async()=>new T.Texture();
  g.canvas.width=1720;g.canvas.height=853;
  c.document.readyState='complete';c.document.emit('DOMContentLoaded',{});
  for(const fn of events.DOMContentLoaded||[])fn({});
  function pump(n){
    for(let i=0;i<n;i++){
      t+=1000/60;
      for(const [id,[at,fn]] of timers)if(at<=t){timers.delete(id);fn()}
      const batch=queue;queue=[];batch.forEach(fn=>fn(t));
    }
  }
  pump(1);await g.loaded;await new Promise(r=>setImmediate(r));g.resize();pump(8);
  assert.equal(g.tiles.length,2);
  // Re-seed before deployment so new geometry UUIDs cannot change the bot spawns.
  require('node:vm').runInContext('rng=42',c);
  g.selectRuleMode('ffa');g.renderMenu(false);lookup('#btn-start').emit('click',{});
  pump(3);lookup('#btn-go').emit('click',{});
  for(let i=0;i<100&&g.state==='buy';i++)pump(1);
  g.equip('pistol');pump(34);await new Promise(r=>setImmediate(r));pump(1);
  assert.equal(g.state,'live');assert.equal(g.mode,'ffa');assert.equal(g.current,'pistol');
  assert.equal(queue.filter(fn=>fn.name==='frame').length,1);
  assert.deepEqual(faults,[]);
  g.scene.updateMatrixWorld();g.sun.shadow.updateMatrices(g.sun);
  return {g,T,pump};
}

function visibleMeshes(g,T,shadow=false){
  const camera=shadow?g.sun.shadow.camera:g.camera;
  const vp=new T.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
  const frustum=new T.Frustum().setFromProjectionMatrix(vp);
  const meshes=[];
  g.scene.traverseVisible(o=>{
    if(o.isMesh&&o.material.visible&&(!shadow||o.castShadow)&&
       (!o.frustumCulled||frustum.intersectsObject(o)))meshes.push(o);
  });
  return meshes;
}
function tris(o){return (o.geometry.index||o.geometry.attributes.position).count/3*(o.isInstancedMesh?o.count:1)}
function stats(g,T) {
  const meshes=visibleMeshes(g,T);
  const active=Object.keys(g.guns).filter(k=>meshes.some(m=>g.guns[k].getObjectById(m.id)));
  const sum=list=>list.reduce((a,o)=>a+tris(o),0);
  return {meshes:meshes.length,active,player:sum(meshes.filter(o=>g.guns.pistol.getObjectById(o.id))),
    loft:sum(meshes.filter(o=>o.name.startsWith('Drying loft'))),
    scene:sum(meshes),shadow:sum(visibleMeshes(g,T,true))};
}

test('Courtyard FFA keeps the deployed player and limits trim changes to subpixel views',async t=>{
  const {g,T,pump}=await match();
  const yard=g.tiles.find(a=>a.selectDetail);
  assert.ok(yard);
  const trim=yard.group.children.filter(o=>o.name.startsWith('Drying loft / shared '));
  const packed=new Set(yard.group.children.map(o=>o.material).filter(m=>m.metalnessMap));
  assert.deepEqual([...packed].map(m=>m.name).sort(),['finish','ground']);
  for(const mat of packed){
    assert.equal(mat.metalnessMap,mat.roughnessMap);
    const shader={...T.ShaderLib.standard,uniforms:{}};
    mat.onBeforeCompile(shader,{outputEncoding:T.LinearEncoding,getRenderTarget(){return null}});
    const code=shader.fragmentShader.replace('#include <roughnessmap_fragment>',T.ShaderChunk.roughnessmap_fragment);
    assert.equal((code.match(/texture2D\( (?:roughness|metalness)Map, vUv \)/g)||[]).length,1);
    assert.ok(code.indexOf('vec4 texelRoughness =') < code.indexOf('vec4 texelMetalness = texelRoughness;'));
    assert.ok(code.includes('roughnessFactor *= texelRoughness.g;'));
    assert.ok(code.includes('metalnessFactor *= texelMetalness.b;'));
    assert.ok(code.includes('gl_FragColor = LinearTosRGB( gl_FragColor );'));
    if(mat.name==='finish')assert.ok(shader.uniforms.courtShelter);
  }
  const far=trim.map(o=>o.geometry),materials=trim.map(o=>o.material);
  const reduced=stats(g,T);
  assert.deepEqual(reduced.active,['pistol']);
  assert.equal(reduced.player,6032);
  assert.ok(g.sky.renderOrder>0 && !g.sky.material.depthWrite && g.sky.material.depthTest);
  const {width,height}=g.canvas;
  yard.selectDetail(g.camera,width,height,true);
  const full=stats(g,T),original=trim.map(o=>o.geometry);
  assert.equal(full.meshes,reduced.meshes);
  assert.equal(full.player,reduced.player);
  assert.equal(full.scene-reduced.scene,156576);
  assert.equal(full.shadow-reduced.shadow,156576);
  assert.equal(full.loft-reduced.loft,156576);

  let bytes=0,maxPixels=0;
  const src=new T.Vector3(),dst=new T.Vector3(),m=new T.Matrix4();
  for(const [k,o] of trim.entries()){
    const base=original[k],lod=far[k];
    assert.notEqual(base,lod);
    assert.equal(o.material,materials[k]);
    assert.ok(lod.boundingSphere.equals(base.boundingSphere));
    assert.ok(lod.boundingBox.equals(base.boundingBox));
    assert.deepEqual(Object.keys(lod.attributes),Object.keys(base.attributes));
    const n=lod.attributes.position.count,indices=base.index.array;
    for(const a of Object.values(lod.attributes))bytes+=a.array.byteLength;
    for(let i=0;i<n;i++){
      const index=indices[indices.length-n+i];
      for(const [key,a] of Object.entries(lod.attributes)){
        if(key==='position')continue;
        for(let j=0;j<a.itemSize;j++)assert.equal(a.array[i*a.itemSize+j],base.attributes[key].array[index*a.itemSize+j]);
      }
      for(let j=0;j<o.count;j++){
        o.getMatrixAt(j,m);
        src.fromBufferAttribute(base.attributes.position,index).applyMatrix4(m).project(g.camera);
        dst.fromBufferAttribute(lod.attributes.position,i).applyMatrix4(m).project(g.camera);
        maxPixels=Math.max(maxPixels,Math.hypot((src.x-dst.x)*width,(src.y-dst.y)*height)/2);
      }
    }
  }
  assert.ok(maxPixels<.5);
  assert.ok(bytes<220*1024);
  t.diagnostic(JSON.stringify({full,reduced,bytes,maxPixels}));
  const near=new T.PerspectiveCamera(g.camera.fov,g.camera.aspect,.05,200);
  near.position.copy(original[0].boundingSphere.center);
  yard.selectDetail(near,width,height,false);
  for(const [i,o] of trim.entries())assert.equal(o.geometry,original[i]);
  pump(3);
  for(const [i,o] of trim.entries())assert.equal(o.geometry,far[i]);
  const turn=new T.PerspectiveCamera(g.camera.fov,g.camera.aspect,.05,200);
  turn.position.copy(g.camera.position);
  for(let i=0;i<12;i++){
    turn.rotation.y=i*Math.PI/6;
    turn.updateMatrixWorld();
    const fr=new T.Frustum().setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(turn.projectionMatrix,turn.matrixWorldInverse));
    yard.selectDetail(turn,width,height,false);
    for(const [j,o] of trim.entries()){
      if(!fr.intersectsObject(o))assert.equal(o.geometry,far[j],'offscreen shadow trim');
    }
  }
  const retired=[];
  for(const geo of [...far,...original])geo.addEventListener('dispose',()=>retired.push(geo));
  g.quitToMenu();pump(2);g.setMap('cdo_uptown_district');
  assert.equal(retired.length,trim.length*2);
  assert.equal(new Set(retired).size,retired.length);
});
