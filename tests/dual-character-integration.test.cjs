'use strict';
const assert=require('node:assert/strict');
const test=require('node:test');
const vm=require('node:vm');
const fs=require('node:fs');
const path=require('node:path');
const {armature,poseActor,slice}=require('./riptide-integration-harness.cjs');
const {createCanvas,useActualCarbine}=require('./riptide-carbine-fixture.cjs');
const {setup,startRoster}=require('./claude-operator-roster.test.cjs');
const {createAshfall}=require('../art-production/ashfall-stylized/build.cjs');
const {createUniform}=require('../art-production/rivet-skeletal-review/build-individual-uniform.cjs');
const {buildNativeUniform}=require('../art-production/rivet-skeletal-review/build-military-roster.cjs');

test('the maintained Ashfall builder reproduces the exact bundled bytes',()=>{
  const {bytes}=createAshfall();
  const r10='08a97a0296615cdbbe6693a56bc9ab53bc0f2a0965c63d58b295fcf7b975cba2';
  const r11=createUniform(bytes,'ashfall',r10);
  const r12=buildNativeUniform(r11.bytes,'ashfall');
  for(const tree of ['www','phone-host']){
    const lab=armature(tree);
    assert.deepEqual(r12,fs.readFileSync(path.join(lab.assetDir,'ashfall-stylized.glb')));
  }
});

for(const tree of ['www','phone-host']){
  test(tree+' loads both revamps through normal startup and mounts them on lobby, bot and LAN actors',async t=>{
    const lab=setup(tree,createCanvas,true), stock=armature(tree,{createCanvas});
    const {context:c,THREE:T,html}=lab;
    assert.deepEqual((await startRoster(lab)).failures,[]);
    for(const id of ['riptide','ashfall'])assert.ok(c.selectedCharacterAsset(c.opById(id)));
    assert.equal(c.location.search,'');
    useActualCarbine(lab); useActualCarbine(stock);
    c.CURMAP={id:'courtyard'}; c.MAPD={spawn:{x:0,z:0}}; c.performance={now:()=>0};
    vm.runInContext(slice(html,'var LOBBY_PREVIEW=null,','function updateLobbyPreviewForFrame'),c);
    for(const [id,team] of [['riptide',1],['ashfall',0]]){
      c.setOp(id);
      c.lobbyPreviewUpdate(true);
      const asset=c.selectedCharacterAsset(c.opById(id));
      assert.equal(c.LOBBY_PREVIEW.riptideVisual.asset,asset);
      const actor=c.makeUnit(0,0,c.opById(id));
      assert.equal(actor.riptideVisual.asset,asset);
      assert.ok(asset.source);
      assert.equal(actor.riptideVisual.bones.length,22);
      // Both scenes use the production actor materials. The legacy renderer
      // writes its default linear values to a display canvas. The atlas must
      // still enter lighting as linear and leave these materials in sRGB.
      for(const presentation of [actor,c.LOBBY_PREVIEW]){
        assert.equal(presentation.riptideVisual.mesh.material.map,asset.source.mat.map);
        const {mat,skinMat,hurt,skinHurt}=asset.source;
        for(const material of [mat,skinMat,hurt,skinHurt]){
          assert.equal(material.map.encoding,T.sRGBEncoding);
          assert.equal(material.vertexColors,false);
          assert.ok(material.isMeshStandardMaterial);
          const shaderSource=T.ShaderLib.standard.fragmentShader;
          const compile=(outputEncoding,target=null)=>{
            const shader={fragmentShader:shaderSource};
            material.onBeforeCompile(shader,{outputEncoding,getRenderTarget:()=>target});
            return shader.fragmentShader;
          };
          const corrected=compile(T.LinearEncoding);
          assert.equal(corrected.split('LinearTosRGB( gl_FragColor )').length-1,1,id+' linear canvas needs one display transfer');
          assert.ok(corrected.indexOf('#include <tonemapping_fragment>')<
            corrected.indexOf('LinearTosRGB( gl_FragColor )'));
          assert.ok(corrected.indexOf('LinearTosRGB( gl_FragColor )')<
            corrected.indexOf('#include <fog_fragment>'));
          assert.equal(compile(T.sRGBEncoding),shaderSource,'sRGB canvas already has an output transfer');
          assert.equal(compile(T.sRGBEncoding,{texture:{encoding:T.LinearEncoding}}),corrected);
          assert.equal(compile(T.LinearEncoding,{texture:{encoding:T.sRGBEncoding}}),shaderSource);
        }
      }

      const player={name:id,op:0,team,id:team+2,skin:'default',bot:true};
      const remote=c.mpEnsurePuppet(player), legacy=stock.context.mpEnsurePuppet(player);
      assert.equal(remote.op.id,id);
      assert.equal(remote.riptideVisual.asset,asset);
      assert.ok(remote.netBot);
      const stages={stand:{},walk:{x:.12},run:{x:.28},aim:{pitch:.26},crouch:{cr:1},
        prone:{cr:1,pr:1},reload:{rl:.5},'prone reload':{cr:1,pr:1,rl:.5},jump:{y:.25}};
      let minFloor=Infinity,maxGrip=0;
      const rig=remote.riptideVisual, lengths=rig.bones.map(b=>b.position.length());
      const point=new T.Vector3(), origins=new T.Vector3(), scratch=new T.Vector3(), matrix=new T.Matrix4();
      for(const [state,pose] of Object.entries(stages)){
        poseActor(lab,remote,state,32,pose);poseActor(stock,legacy,state,32,pose);
        assert.deepEqual(remote.g.position.toArray(),legacy.g.position.toArray());
        for(let i=0;i<legacy.meshes.length;i++){
          assert.equal(remote.meshes[i].visible,false);
          assert.deepEqual(remote.meshes[i].matrixWorld.toArray(),legacy.meshes[i].matrixWorld.toArray(),state+' hit proxy');
        }
        assert.ok(remote.riptideVisual.meshes.every(mesh=>!remote.meshes.includes(mesh)));
        for(let i=0;i<asset.g.attributes.position.count;i++){
          rig.runtime.skinVertex(rig.mesh,i,point,matrix,origins,scratch);
          minFloor=Math.min(minFloor,point.y*remote.g.scale.y);
        }
        assert.ok(rig.bones.every((b,i)=>i===0||Math.abs(lengths[i]-b.position.length())<.001),state+' fixed segment lengths');
        for(const [i,key] of ['rightGrip','leftGrip'].entries()){
          if(i===1&&state.includes('reload'))continue;
          const wrist=rig.bones[i===0?12:8].getWorldPosition(new T.Vector3());
          const socket=remote.worldGun.localToWorld(new T.Vector3().fromArray(c.WORLD_WEAPON_META.carbine[key]));
          maxGrip=Math.max(maxGrip,wrist.distanceTo(socket));
        }
      }
      t.diagnostic(id+' minimum floor clearance '+(1000*minFloor).toFixed(1)+' mm, maximum wrist-to-grip gap '+(1000*maxGrip).toFixed(1)+' mm');
      assert.ok(minFloor>=-.001,id+' floor penetration');
      assert.ok(maxGrip<=.02,id+' rifle grip gap: '+maxGrip);
      const resource=rig.mesh.skeleton;
      let disposed=0;
      const dispose=resource.dispose.bind(resource);
      resource.dispose=()=>{disposed++;dispose();};
      c.mpEnsurePuppet({...player,skin:'vanguard'});
      assert.equal(remote.riptideVisual.asset,asset);
      assert.equal(disposed,0);
      const switched=c.mpEnsurePuppet({...player,op:1});
      assert.equal(remote.riptideVisual,null);
      assert.equal(disposed,1);
      assert.equal(switched.riptideVisual.asset,c.selectedCharacterAsset(switched.op));
    }
  });
}

test('the START-HOST development server serves the exact candidate page, character runtime and both GLBs',async ()=>{
  const root=path.resolve(__dirname,'..');
  const host=path.join(root,'AndroidProject/app/src/main/assets/phone-host');
  const launcher=fs.readFileSync(path.join(root,'START-HOST.bat'),'utf8');
  const workflow=fs.readFileSync(path.join(root,'SIGHTLINE.bat'),'utf8');
  assert.ok(launcher.includes('SIGHTLINE.bat" host'));
  assert.ok(workflow.includes('AndroidProject\\app\\src\\main\\assets\\phone-host'));
  assert.match(workflow,/:host\r?\nset "HOST_PORT=8080"/);
  assert.ok(workflow.includes('node server.js --transport dev --port %HOST_PORT% '));
  const {server}=require(path.join(host,'server.js'));
  const request=url=>new Promise((resolve,reject)=>{
    let status,headers;
    assert.ok(server.emit('request',{url,headers:{}},{
      writeHead(code,fields){status=code;headers=fields;},
      end(body){resolve({status,headers,body});},
      destroy:reject
    }));
  });
  for(const [route,name,mime] of [['/','index.html','text/html; charset=utf-8'],
    ['/riptide-stylized.glb','riptide-stylized.glb','model/gltf-binary'],
    ['/ashfall-stylized.glb','ashfall-stylized.glb','model/gltf-binary'],
    ['/riptide-stylized-runtime.js','riptide-stylized-runtime.js','application/javascript; charset=utf-8']]){
    const result=await request(route);
    assert.equal(result.status,200);
    assert.equal(result.headers['content-type'],mime);
    assert.deepEqual(result.body,fs.readFileSync(path.join(host,name)));
  }
  assert.equal(server.listening,false);
});
