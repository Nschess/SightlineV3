'use strict';

const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const test=require('node:test');
const {webcrypto}=require('node:crypto');
const {armature,poseActor,slice}=require('./riptide-integration-harness.cjs');
const {createCanvas,useActualCarbine}=require('./riptide-carbine-fixture.cjs');

const asBuffer=bytes=>bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength);

function setup(tree,canvas=createCanvas,privateRoster=false){
  const lab=armature(tree,{createCanvas:canvas,privateRoster});
  lab.context.TextDecoder=TextDecoder;
  if(!privateRoster)vm.runInContext(lab.read('rivet-skeletal-runtime.js'),lab.context);
  lab.runtime=lab.context.SightlineRivetVisual;
  useActualCarbine(lab);
  return lab;
}

function createReview(lab,id){
  const {assetDir,THREE:T,runtime}=lab;
  const source=runtime.decode(T,asBuffer(fs.readFileSync(path.join(assetDir,'operators',id+'.glb'))));
  return {source,asset:Object.assign(runtime.create(T,source,new T.Texture()),{id,roster:runtime.rosterProfiles[id]})};
}

async function startRoster(lab,missing=''){
    const {context:c}=lab, requests=[], failures=[];
    const urls=new Map();
    Object.assign(c,{SightlineBoot:{phase(name){assert.equal(name,"weapon models")},operators(){assert.equal(c.operatorRosterState,"ready")},fail(message){assert.match(message,/Operator roster failed/)}},crypto:webcrypto,Blob,AbortController,URLSearchParams,setTimeout,clearTimeout,LOBBY_PREVIEW:null,mpConnected:()=>false,
      visualModelFault(...args){failures.push(args);},
      URL:{createObjectURL(blob){const url='blob:'+webcrypto.randomUUID();urls.set(url,blob);return url;},revokeObjectURL(url){urls.delete(url);}},
      Image:class{set src(url){if(urls.has(url)){this.width=this.height=128;queueMicrotask(()=>this.onload());}}},
      async fetch(file){requests.push(file);return {ok:file!==missing,status:file===missing?404:200,arrayBuffer:async()=>asBuffer(fs.readFileSync(path.join(lab.assetDir,file)))};},
    });
    vm.runInContext(lab.read('riptide-stylized-runtime.js'),c);
    vm.runInContext(slice(lab.html,'function isFirstPersonArmMaterial(', 'function strengthenFirstPersonArms('),c);
    c.guns={carbine:c.buildGun('carbine')};
    c.WORLD_LEGEND_BASE_HIDDEN_MAT=new c.THREE.MeshPhongMaterial({visible:false});
    const source=slice(lab.html,'function loadCharacterRevamp(',"window.addEventListener('pagehide'");
    vm.runInContext(source,c);
    await c.rosterLoads.then(()=>new Promise(resolve=>setImmediate(resolve)));
    assert.equal(urls.size,0);
    return {requests,failures};
}

if(require.main===module)for(const tree of ['www','phone-host']){
  test(`${tree} uses only the ten pinned operators in the lobby, regular play and LAN`,async t=>{
    const lab=setup(tree,createCanvas,true),{context:c,THREE:T,runtime}=lab;
    const stock=setup(tree);
    const profiles=Object.entries(runtime.rosterProfiles);
    const stockList=Object.fromEntries(['red','blue'].map(faction=>[faction,Array.from(stock.context.ROSTER[faction],op=>({id:op.id,
      aim:op.aim,pace:op.pace,grit:op.grit,w:op.w,h:op.h,role:op.role,headY:op.headY}))]));
    assert.equal(c.location.search,'');
    const {requests,failures}=await startRoster(lab);
    assert.deepEqual(failures,[]);
    assert.equal(c.operatorRosterState,'ready');
    assert.deepEqual(requests.filter(file=>file.startsWith('operators/')).sort(),profiles.map(([id])=>'operators/'+id+'.glb').sort());
    assert.equal(c.OPS.filter(op=>['Rivet Cobalt','Rivet Ember'].includes(op.name)).length,0);
    for(const [faction,old] of Object.entries(stockList))for(const [i,previous] of old.entries()){
      const actual=c.ROSTER[faction][i];
      assert.ok(Object.entries(previous).every(([key,value])=>actual[key]===value));
    }
    const names={blue:['Riptide','Rivet','Tarn','Quill','Vesper'],red:['Ashfall','Cinder','Moss','Brick','Dune']};
    for(const [team,expected] of Object.entries(names))assert.deepEqual(Array.from(c.ROSTER[team],op=>op.name),expected);
    for(const id of ['halyard','kindle','rivet-cobalt','rivet-ember','x-red-furnace'])assert.equal(c.opById(id),undefined);
    assert.equal(c.OPS.length,10);
    assert.equal(new Set(c.OPS.map(op=>op.name)).size,c.OPS.length);
    for(const op of c.OPS){
      assert.equal(c.SightlineCharacterSkins.look(op,'hazmat'),op);
      assert.equal(c.SightlineCharacterSkins.variants(op).length,1);
    }
    Object.assign(c,{CURMAP:{id:'courtyard'},MAPD:{spawn:{x:0,z:0}},LOBBY_PREVIEW_KEY:'',performance:{now:()=>1000}});
    vm.runInContext(slice(lab.html,'var playerSurfaces =', 'function updateLobbyPreviewForFrame('),c);
    for(const [i,[id,profile]] of profiles.entries()){
      const team=profile.team==='blue'?1:0, index=c.ROSTER[profile.team].findIndex(o=>o.id===profile.slot);
      const op=c.SightlineCharacterSkins.operatorSlots[index];
      const assigned={team,op,skin:'default',bot:true,id:i+10,name:'Agent'};
      const live=c.mpEnsurePuppet(assigned), base=stock.context.mpEnsurePuppet(assigned);
      const visual=live.riptideVisual, asset=visual.asset, body=asset.g;
      const offline=c.makeUnit(0,0,c.opById(profile.slot));
      assert.equal(offline.riptideVisual.asset,asset);
      c.ME=offline.op;c.lobbyPreviewUpdate(true);
      assert.equal(c.LOBBY_PREVIEW.riptideVisual.asset,asset);
      assert.match(c.opSvg(offline.op,64),/operators\/portraits\.png/);
      assert.equal(live.op.name,profile.name);
      assert.equal(c.opById(profile.slot),c.ROSTER[profile.team][index]);
      assert.equal(asset.id,id);
      assert.equal(visual.bones.length,22);
      assert.equal(visual.meshes.length,1);
      assert.equal(visual.mesh.geometry.groups.length,0);
      assert.equal(asset.originalTriangles-asset.weaponTriangles,body.index.count/3);
      assert.ok(asset.weaponTriangles>0 && body.index.count/3<=12000);
      assert.ok(body.attributes.skinIndex.array.every(joint=>joint<21));
      assert.equal(Object.keys(asset.clips).length,7);
      const bytes=body.index.array.byteLength+Object.values(body.attributes).reduce((sum,a)=>sum+a.array.byteLength,0);
      assert.ok(bytes<=1_000_000);
      assert.ok(!live.meshes.includes(visual.mesh));
      assert.ok(live.worldGun.geometry.attributes.position.count>100);
      const length=visual.bones.map(b=>b.position.length());
      let worstGap=0, lowestFloor=Infinity;
      const point=new T.Vector3(), origin=new T.Vector3(), temp=new T.Vector3(), matrix=new T.Matrix4();
      const renderedVertices=new Set(body.index.array);
      for(const [pose,state] of Object.entries({stand:{},walk:{x:.12},run:{x:.29},aim:{pitch:.22},crouch:{cr:1},prone:{pr:1,cr:1},reload:{rl:.55},jump:{y:.25}})){
        poseActor(lab,live,pose,24,state);poseActor(stock,base,pose,24,state);
        assert.deepEqual(live.g.position.toArray(),base.g.position.toArray());
        assert.deepEqual(Array.from(live.meshes,m=>m.matrixWorld.toArray()),Array.from(base.meshes,m=>m.matrixWorld.toArray()),`${id} ${pose} damage`);
        assert.ok(visual.bones.every((b,i)=>i===0||Math.abs(length[i]-b.position.length())<.001));
        for(const [joint,key] of [[12,'rightGrip'],[8,'leftGrip']]){
          const wrist=visual.bones[joint].getWorldPosition(new T.Vector3());
          const target=live.worldGun.localToWorld(new T.Vector3().fromArray(c.WORLD_WEAPON_META.carbine[key]));
          const gap=wrist.distanceTo(target);
          if(pose==='reload'&&joint===8)assert.ok(gap>.08&&gap<.34,`${id} support hand release`);
          else {worstGap=Math.max(worstGap,gap);assert.ok(gap<.008,`${id} ${pose} ${key} ${gap}`);}
        }
        if(pose!=='jump')for(const vertex of renderedVertices){
          runtime.skinVertex(visual.mesh,vertex,point,matrix,origin,temp);
          lowestFloor=Math.min(lowestFloor,point.y*live.g.scale.y);
        }
      }
      c.characterChoices[profile.slot]='hazmat';
      for(const skin of ['vanguard','recon','hazmat']){
        assert.equal(c.mpEnsurePuppet({...assigned,skin}).riptideVisual.asset,asset);
        assert.equal(c.SightlineCharacterSkins.look(live.op,skin),live.op);
      }
      assert.equal(c.mpChosenSkin(live.op),'default');
      assert.equal(c.characterChoices[profile.slot],'hazmat');
      assert.ok(lowestFloor>=-.004,`${id} floor ${lowestFloor}`);
      t.diagnostic(`${id} ${body.index.count/3} rendered triangles; ${bytes} shared geometry bytes; ${asset.weaponTriangles} embedded weapon triangles omitted; max grip ${Math.round(worstGap*1000)} mm; min floor ${Math.round(lowestFloor*1000)} mm`);
    }
    // Use the real Tactical bot spawn loop and makeUnit. Supply only the
    // map placement and AI waypoint inputs, unrelated to actor construction.
    c.ME=c.opById('riptide');c.ENEMY='red';
    Object.assign(c,{
      R:{mode:'tactical',diff:'regular'},DIFF:{regular:{hp:1}},P:{x:0,z:0},
      clearUnits(){c.bots=[];c.mates=[];},pickWaypoint(){},
      shuffled:items=>items,findSpot:(x,z)=>({x,z}),MAPD:{spawn:{x:0,z:0},botSpawn:{x0:1,z0:1,x1:2,z1:2}}
    });
    // Reuse the fixture firearm in both slots.
    c.WEAPONS.pistol=c.WEAPONS.carbine;c.WORLD_GEO.pistol=c.WORLD_GEO.carbine;
    const afterSpawn=tree==='www'?'function soloActorId(':'/* Project tactics onto';
    vm.runInContext(slice(lab.html,'function spawnBots(',afterSpawn),c);
    c.spawnBots(17,16);
    assert.equal(c.units.length,33);
    assert.ok(c.units.every(actor=>c.OPS.includes(actor.op)&&actor.riptideVisual?.asset===c.selectedCharacterAsset(actor.op)));
    assert.deepEqual([...new Set(c.units.map(actor=>actor.op.name))].sort(),Object.values(names).flat().filter(name=>name!=='Riptide').sort());
    for(const [team,key] of [[1,'riptide'],[0,'ashfall']]){
      const actor=c.mpEnsurePuppet({team,op:0,id:60+team,name:'Tester',skin:'hazmat',reviewOperator:'rivet-cobalt'});
      assert.equal(actor.op.id,key);
      assert.equal(actor.riptideVisual.asset,c.selectedCharacterAsset(actor.op));
      c.ME=c.opById(key);c.lobbyPreviewUpdate(true);
      assert.equal(c.LOBBY_PREVIEW.riptideVisual.asset,actor.riptideVisual.asset);
    }
    assert.deepEqual([2,5,16].map(op=>c.mpOwnOperator({team:1,op}).id),['riptide','riptide','riptide']);
  });
}

if(require.main===module)for(const missing of ['operators/quill.glb','ashfall-stylized.glb'])test(`${missing} blocks deployment and LAN connect without a substituted body`,async()=>{
  const lab=setup('phone-host',createCanvas,true),c=lab.context;
  const {failures}=await startRoster(lab,missing);
  assert.equal(c.operatorRosterState,'failed');
  assert.equal(failures.length,1);
  const actor=c.makeUnit(0,0,c.opById(missing.endsWith('/quill.glb')?'skerry':'ashfall'));
  assert.equal(c.selectedCharacterAsset(actor.op,actor.tpl),null);
  assert.ok(actor.meshes.every(mesh=>!mesh.visible));
  let message;
  Object.assign(c,{showMsg:(header,body)=>{message=body;},mpRefreshPanel:()=>{}});
  vm.runInContext(slice(lab.html,'function startMatch()', 'function nextRound()'),c);
  vm.runInContext(slice(lab.html,'function mpConnect()', 'function mpRetry('),c);
  assert.equal(c.startMatch(),false);
  assert.match(message,/failed to load/);
  c.mpConnect();
  assert.match(c.MP.err,/failed to load/);
});

if(require.main===module)test('retired selections and Adventure soldier records resolve within their original factions',()=>{
  const wardrobes=JSON.stringify({kindle:'hazmat',halyard:'recon',undertow:'vanguard'});
  for(const [tree,id,expected] of [['www','kindle','ashfall'],['phone-host','halyard','riptide'],['www','x-red-rivet','x-red-rivet']]){
    const {context:c,saves,html,read}=armature(tree,{privateRoster:true,saved:[['sightline-op',id],['sightline.characterSkins.v1',wardrobes],['test-progress','unchanged']]});
    assert.equal(c.ME.id,expected);
    assert.equal(c.restoreOperator('unknown'),null);
    assert.equal(c.restoreOperator('x-blue-jetty').id,'riptide');
    assert.equal(c.restoreOperator('x-red-furnace').id,'ashfall');
    assert.equal(saves.get('sightline-op'),id);
    assert.equal(saves.get('sightline.characterSkins.v1'),wardrobes);
    assert.equal(c.characterChoices.kindle,'hazmat');
    assert.equal(saves.get('test-progress'),'unchanged');
    vm.runInContext(html.match(/^function castleOperatorById\(.*$/m)[0],c);
    vm.runInContext(read('castle-soldier-state.js'),c);
    const record={id:'fort:0',owner:'fort',index:0,royal:false};
    const savedRecord={...record,operatorId:'x-red-furnace',health:28,maxHealth:80,armor:6,
      alive:true,infected:false,weapon:'carbine',ammo:{mag:9,res:16,reload:0},post:{x:1,y:0,z:2}};
    assert.equal(c.SightlineCastleSoldierState.restore([{_soldierRecords:[record]}],
      {version:1,records:[savedRecord]},{carbine:{}},c.castleOperatorById,()=>true),true);
    assert.equal(record.operatorId,savedRecord.operatorId);
    assert.equal(record.health,28);
    assert.deepEqual({...record.ammo},{mag:9,res:16,reload:0});
    assert.equal(c.castleOperatorById(record.operatorId).id,'ashfall');
  }
});

if(require.main===module)test('LAN rotates only the five stable slots per faction and ignores retired wardrobe and operator overrides',()=>{
  const lab=setup('phone-host'),{players,G,_t}=require(path.join(lab.assetDir,'server.js'));
  const slots=[0,3,1,4,11], original=G.mode;
  try{
    for(const team of [0,1]){
      const bots=Array.from({length:12},()=>_t.makeBot(team));
      assert.deepEqual(bots.map(p=>p.op),[...slots,...slots,0,3]);
    }
    const socket={closed:false,backlog:0,sendFrame(){}};
    const human=_t.addPlayer(socket,'Review');
    const slot=human.op;
    human.protocol=_t.multiplayerProtocol;human.session='private-roster-test';
    _t.onMessage(human,JSON.stringify({t:'cosmetic',reviewOperator:'rivet-ember',skin:'hazmat',session:human.session,seq:1}));
    assert.equal(human.op,slot);
    assert.equal(human.skin,'default');
    assert.equal(human.reviewOperator,undefined);
    G.mode='outbreak';_t.backToLobby();
    assert.ok([...players.values()].every(p=>slots.includes(p.op)));
  }finally{players.clear();G.mode=original;}
});

if(require.main===module)test('Windows development host serves the exact eight Android Offline assets',async()=>{
  const lab=setup('phone-host');
  const {server}=require(path.join(lab.assetDir,'server.js'));
  const files=Object.keys(lab.runtime.rosterProfiles).map(id=>'operators/'+id+'.glb').concat('operators/portraits.png','index.html');
  for(const file of files){
    const result=await new Promise((resolve,reject)=>{
      let headers;
      server.emit('request',{url:'/'+file,headers:{}},{
        writeHead(status,fields){headers={status,type:fields['content-type']};},
        end(body){resolve({headers,body});},destroy:reject
      });
    });
    const type=file.endsWith('.html')?'text/html; charset=utf-8':file.endsWith('.png')?'image/png':'model/gltf-binary';
    assert.deepEqual(result.headers,{status:200,type});
    const dir=file==='index.html'?lab.assetDir:path.resolve(lab.assetDir,'../www');
    assert.deepEqual(result.body,fs.readFileSync(path.join(dir,file)));
    if(file==='index.html')assert.match(result.body.toString(),/sightline-private-build" content="OPR-261130-R12"/);
  }
});

module.exports={setup,createReview,startRoster};
