'use strict';
// Local script/DOM boundary checks only. A successful submission is not a displayed frame.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const path=require('node:path'),fs=require('node:fs'),vm=require('node:vm');
const assets=path.resolve(__dirname,'../AndroidProject/app/src/main/assets');
test('saved Bomb Defusal boots with real reachable sites and retains the first map preview cache',async()=>{
 const {play}=require('./adventure-page-simulation.cjs');
 const {resolveStaticTarget}=require('../tools/offline-static-server.cjs');
 const storage=new Map([['sightline.rules.v1','{"mode":"bomb"}'],['sightline-map','courtyard']]);
 const {game,lookup,faults,context}=play([],storage,false,{
   tree:'www',
   prepare(c,lookup,root){
     c.requestAnimationFrame=()=>{};
     c.AbortController=AbortController;c.scrollTo=()=>{};c.Blob=Blob;
     c.Image=class {set src(value){this.onload?.()}};
     c.fetch=async url=>{
       const target=resolveStaticTarget(root,'/'+String(url).replace(/^\/+/, ''));
       return target?new Response(fs.readFileSync(target.file)):new Response(null,{status:404});
     };
   },
   expose:function(){
     return {scene,frame,renderer,mode:R.mode,map:CURMAP.id,nav:NAV,cache:SOLO_BOMB,prepare:soloBombPrepareSites,loaded:rosterLoads};
   }
 });
 let submitted=0;
 game.renderer.render=scene=>{if(scene===game.scene)submitted++};
 game.frame(1100);
 assert.equal(submitted,0,'no hidden world submission before operator binding');
 assert.equal(context.SightlineBoot.pending,true);
 await game.loaded;
 assert.equal(context.SightlineBoot.pending,true);
 game.frame(1200);
 assert.equal(submitted,1);
 assert.equal(context.SightlineBoot.pending,false);
 assert.ok(context.SightlineBoot.times.firstSubmitMs>=context.SightlineBoot.times.operatorsMs);
 assert.deepEqual(faults,[]);
 assert.equal(game.mode,'bomb');assert.equal(game.map,'courtyard');
 assert.equal(game.cache.supportMap,game.map);
 const sites=game.cache.sites;
 assert.ok(sites && sites.A.node!==sites.B.node);
 for(const site of [sites.A,sites.B]){
   assert.equal(game.nav.reachable[site.node],1);
   assert.ok(lookup('#mapsvg').innerHTML.includes('>'+site.id+'</text>'));
 }
 assert.equal(game.prepare(),sites);
});
function boot(html){
  const elements={}, events={};
  const getElementById=id=>elements[id] ||= {hidden:false,innerHTML:'',addEventListener(k,fn){events[k]=fn}};
  const c={document:{getElementById},performance:{now:()=>100},setTimeout(){return 1},clearTimeout(){},
    addEventListener(k,fn){events[k]=fn}, removeEventListener(k){delete events[k]}};
  c.window=c;
  vm.runInNewContext(html.match(/<script id="sl-startup-handler">([\s\S]*?)<\/script>/)[1],c);
  return {api:c.SightlineBoot, events, box:getElementById('sl-startup'), detail:getElementById('sl-startup-detail'),
    populate(){getElementById('mode-select').innerHTML='<button>Tactical</button>';getElementById('mn-nav').innerHTML='<button>Play</button>';c.SightlineBoot.menu()}};
}
for(const tree of ['www','phone-host']){
 const page=fs.readFileSync(path.join(assets,tree,'index.html'),'utf8');
 test(tree+' skips automatic intro only for review or join, leaving manual replay available',()=>{
   const code=page.slice(page.indexOf("var replay=document.getElementById('btn-intro')"),page.indexOf('})();',page.indexOf("var KEY='sl-intro-seen-v1'")));
   for(const [search,expected] of [['?review=1&build=abc',0],['?join=1',0],['?review=10',1],['',1]]){
     let opens=0,replay;
     const c={location:{search},seen:()=>false,open:()=>opens++,setTimeout:fn=>fn(),
       document:{getElementById:()=>({hidden:false,addEventListener:(event,fn)=>{replay=fn}})}};
     vm.runInNewContext(code,c);
     assert.equal(opens,expected);replay();assert.equal(opens,expected+1);
   }
 });
 test(tree+' requires populated lobby, operator roster and frame submission',()=>{
   assert(page.indexOf('id="sl-startup-handler"')<page.indexOf('src="three.min.js"'));
   const empty=boot(page);empty.api.menu();assert.match(empty.detail.textContent,/Mission list/);
   const b=boot(page);b.populate();b.api.submitted();assert.equal(b.box.hidden,false);
   b.api.operators();b.api.submitted();assert.equal(b.box.hidden,true);assert(!b.events.error);
   b.events.webglcontextlost();assert.match(b.detail.textContent,/context lost/);assert.equal(b.box.hidden,false);
   b.events.webglcontextrestored();assert.equal(b.box.hidden,true);
 });
 test(tree+' explains interrupted scripts, promises and missing files without discarding the first fault',()=>{
   const b=boot(page);b.api.phase('map navigation');
   b.events.error({message:'test failure',filename:'http://127.0.0.1:8090/navigation.js',lineno:82});
   assert.match(b.detail.textContent,/map navigation.*navigation.js line 82.*test failure/);
   const d=boot(page);d.events.error({target:{tagName:'SCRIPT',getAttribute:()=> 'three.min.js'}});
   d.api.fail('second');assert.match(d.detail.textContent,/three.min.js/);
   const p=boot(page);p.events.unhandledrejection({reason:new Error('test rejection')});
   assert.match(p.detail.textContent,/test rejection/);
   p.populate();p.api.operators();p.api.submitted();assert(p.box.hidden);
 });
 test(tree+' ignores only the hidden lobby group during a render submission',()=>{
   const THREE=require(path.join(assets,tree,'three.min.js')),g=new THREE.Group(),child=new THREE.Group();
   const context={THREE,camera:{submittingPlayerScene:true}};
   vm.runInNewContext(page.slice(page.indexOf('function updatePreviewMatrixWorld('),page.indexOf('function lobbyPreviewUpdate(')),context);
   g.add(child);g.updateMatrixWorld=context.updatePreviewMatrixWorld;
   g.visible=false;g.position.x=3;g.updateMatrixWorld(true);assert.equal(child.matrixWorld.elements[12],0);
   context.camera.submittingPlayerScene=false;g.updateMatrixWorld(true);assert.equal(child.matrixWorld.elements[12],3);
   context.camera.submittingPlayerScene=true;g.visible=true;g.position.x=7;g.updateMatrixWorld(true);assert.equal(child.matrixWorld.elements[12],7);
 });
 test(tree+' preview uses the player exterior without borrowing its hands or moving its camera model',()=>{
   const THREE=require(path.join(assets,tree,'three.min.js')), camera=new THREE.Group(), player=new THREE.Group();
   const mesh=new THREE.Mesh(new THREE.BoxGeometry(.1,.1,1),new THREE.MeshBasicMaterial());
   mesh.name='VR18-binding';
   const grip=new THREE.Group(), glove=mesh.clone(), flash=mesh.clone();
   glove.name='carbine_left_glove';flash.name='flash';grip.position.z=.1;
   player.userData={gripSockets:{right:grip},flash};player.add(mesh,glove,flash,grip);camera.add(player);player.visible=false;
   const actor={worldGun:new THREE.Mesh()}, other=new THREE.Mesh(actor.worldGun.geometry,actor.worldGun.material);
   const c={THREE,guns:{carbine:player},WORLD_WEAPON_PRESENTATION:{carbine:{length:.64}},WORLD_WEAPON_META:{},
     WORLD_LEGEND_BASE_HIDDEN_MAT:new THREE.MeshBasicMaterial({visible:false}),isFirstPersonArmMaterial:()=>false};
   vm.runInNewContext(page.slice(page.indexOf('var playerSurfaces ='),page.indexOf('function updatePreviewMatrixWorld(')),c);
   c.mountLobbyExterior(actor,'carbine');
   assert.equal(actor.lobbyExterior.children.length,1);
   const part=actor.lobbyExterior.children[0];
   assert.equal(part.geometry,mesh.geometry);assert.equal(part.material,mesh.material);
   assert.equal(actor.worldGun.material.visible,false);assert.equal(other.material.visible,true);
   assert.equal(player.parent,camera);assert.equal(mesh.parent,player);assert.equal(player.visible,false);
   assert.equal(actor.lobbyExterior.position.z,-.064);
   player.userData.emergencyModel=true;assert.equal(c.hasPlayerSurface(player,'carbine'),false);
 });
 test(tree+' review reports submitted gaps only, excluding visibility changes',()=>{
   const events={},el={},c={document:{hidden:false,getElementById:()=>el,addEventListener(k,f){events[k]=f}},
     performance:{now:()=>1},location:{search:''},renderer:{info:{memory:{}}},state:'idle',units:[],frameStats:{renderCpuMs:0}};
   const js=page.slice(page.indexOf('var reviewFrames ='),page.indexOf('var lastLivePerf ='));
   vm.runInNewContext(js,c);assert.equal(c.reviewFrames,null);
   c.location.search='?review=1';vm.runInNewContext(js,c);
   const {sample,reports}=c.reviewFrames;sample(1,0);sample(17,0);sample(117,0);events.visibilitychange();sample(7000,0);
   assert.equal(reports.lobby.samples,2);assert.equal(reports.lobby.over50ms,1);assert.equal(reports.lobby.worstMs,100);
 });
 test(tree+' review identifies only reported adapters and separates startup phases',()=>{
   const js=page.slice(page.indexOf('var reviewFrames ='),page.indexOf('var lastLivePerf ='));
   for(const [name,expected] of [['AMD Radeon RX Vega 11 Graphics','Vega 11'],['Radeon Graphics','GPU'],
     ['Microsoft Basic Render Driver','software Microsoft Basic Render Driver'],['','unknown']]){
     const out={},gl={getExtension:()=>name?{}:null,getParameter:()=>name};
     const c={document:{getElementById:()=>out,addEventListener(){}},location:{search:'?review=1'},
       renderer:{getContext:()=>gl,info:{memory:{}}},state:'idle',frameStats:{renderCpuMs:0},units:[],
       LOBBY_PREVIEW:null,hasPlayerSurface:()=>false,playerSurfaces:{},CURMAP:{id:'courtyard'},G:{fpsCap:60},
       canvas:{width:1720,height:853},menuFrameCap:()=>30,effectiveShadowTier:()=>0,graphicsRequest:'system',
       SightlineBoot:{times:{pageMs:40,scriptsMs:70,webglStartMs:200,webglEndMs:220,rosterStartMs:400,operatorsMs:640,readyMs:710}}};
     c.window=c;vm.runInNewContext(js,c);
     c.reviewFrames.sample(1,0);c.reviewFrames.sample(1002,1001);
     assert.equal(c.reviewFrames.reports.lobby.adapter,expected);
     assert.match(out.textContent,/Lobby 750 ms   page\/scripts 110   maps 130   WebGL 20   scene 180   roster 240   frame 70/);
   }
 });
 test(tree+' requests a preferred desktop context, keeps r128 fallback and creates just one renderer',()=>{
   const calls=[],opts=[],gl={};
   const code=page.slice(page.indexOf('var graphicsRequest ='),page.indexOf('try { renderer = gameRenderer('));
   const c={THREE:{WebGLRenderer:class {constructor(o){opts.push(o)}}},touchMode:false};
   vm.runInNewContext(code,c);
   c.gameRenderer({getContext(name,attrs){calls.push([name,attrs]);return gl}});
   assert.equal(calls.length,1);assert.equal(calls[0][0],'webgl2');
   assert.equal(calls[0][1].powerPreference,'high-performance');
   assert.equal(calls[0][1].failIfMajorPerformanceCaveat,true);
   assert.equal(opts.length,1);assert.equal(opts[0].context,gl);
   c.gameRenderer({getContext(){return null}});
   assert.equal(opts.length,2);assert.equal(opts[1].context,undefined);
   assert.equal(c.graphicsRequest,'compatibility');assert.equal(opts[1].antialias,true);
   c.touchMode=true;c.gameRenderer({getContext(){assert.fail('desktop preference applied on touch')}});
   assert.equal(opts.length,3);assert.equal(opts[2].antialias,false);
 });
 test(tree+' tries the system adapter before compatibility without changing the framebuffer',()=>{
   const code=page.slice(page.indexOf('var graphicsRequest ='),page.indexOf('try { renderer = gameRenderer('));
   const contexts=[],selected={};
   const c={THREE:{WebGLRenderer:class {constructor(opts){contexts.push(opts.context)}}},touchMode:false};
   vm.runInNewContext(code,c);
   for(const target of ['webgl2','webgl']){
     const seen=[];
     c.gameRenderer({getContext(api,attrs){
       seen.push([api,attrs.powerPreference,attrs.antialias,attrs.failIfMajorPerformanceCaveat]);
       if(api!==target)throw new Error('Unsupported API');
       return attrs.powerPreference==='default'?selected:null;
     }});
     assert.equal(c.graphicsRequest,'system');
     assert.equal(contexts.at(-1),selected);
     assert.deepEqual(seen.slice(-2),[[target,'high-performance',true,true],[target,'default',true,true]]);
     assert.equal(seen.length,target==='webgl2'?2:4);
   }
   assert.equal(contexts.length,2);
 });
 test(tree+' recovers bounded offline ticks with a single player view and no network replay',()=>{
   const begin=page.indexOf('var remaining = MP.on || document.hidden ? dt');
   const end=page.indexOf('playerCpuEma += (playerTime',begin);
   assert(begin>=0 && end>begin);
   const tick=new vm.Script(page.slice(begin,end));
   for(const [raw,online,hidden,count,seconds] of [
     [1000/60,false,false,1,1/60],[50,false,false,1,.05],[200,false,false,6,.2],
     [2200,false,false,6,.2],[200,true,false,1,.05],[200,false,true,1,.05]
   ]){
     let steps=0,views=0,botTime=0;
     const c={raw,dt:Math.min(raw/1000,.05),T:0,roundT:100,MP:{on:online},R:{mode:'tactical'},
       performance:{now:()=>0},document:{hidden},state:'live',OB:{on:false},
       advancePlayer(){steps++},updatePlayer(){steps++;views++},updateNades(){},
       runOfflineBots(dt){botTime+=dt}};
     tick.runInNewContext(c);
     assert.equal(steps,count);assert.equal(views,1);
     assert(Math.abs(c.T-seconds)<1e-8 && Math.abs(c.roundT-(100-seconds))<1e-8);
     assert(Math.abs(botTime-c.T)<1e-8);
   }
 });
 test(tree+' losing focus clears held commands and queued jump without triggering a release action',()=>{
   const c={stick:{},lookTouch:{},joy:{classList:{remove(){}}},joyKnob:{style:{}},
     touchButtonResets:[],touchFireOwners:new Set([1]),held:k=>k==='fwd',keys:{KeyW:true},
     spaceActive:true,spaceConsumed:true,jumpQ:true,mouseNX:.2,mouseNY:.4,fireHeld:true,
     scoped:true,S:{toggleAds:false}};
   vm.runInNewContext(page.slice(page.indexOf('function resetTouchMotion()'),page.indexOf('function setStick(t)'))+';resetTouchMotion()',c);
   assert.equal(Object.keys(c.keys).length,0);assert.equal(c.touchFireOwners.size,0);
   for(const k of ['jumpQ','spaceActive','spaceConsumed','fireHeld','scoped'])assert.equal(c[k],false);
   assert.equal(c.mouseNX,0);assert.equal(c.mouseNY,0);
 });
 test(tree+' review reads only available GPU queries while idle and drops disjoint results',()=>{
   let available=false,disjoint=false,reads=0,deleted=0;
   const gl={getExtension:k=>k.startsWith('EXT_')?{GPU_DISJOINT_EXT:4}:null,getParameter:()=>disjoint,
     isContextLost:()=>false,getQuery:()=>null,createQuery:()=>({}),beginQuery(){},endQuery(){},
     QUERY_RESULT_AVAILABLE:1,QUERY_RESULT:2,deleteQuery(){deleted++},
     getQueryParameter(q,k){if(k===1)return available;reads++;return 8100000}};
   const idle=[];
   const c={window:{requestIdleCallback(fn){idle.push(fn)}},document:{getElementById:()=>({}),addEventListener(){}},performance:{now:()=>5},location:{search:'?review=1'},
     renderer:{getContext:()=>gl},state:'idle',units:[],frameStats:{renderCpuMs:1}};
   vm.runInNewContext(page.slice(page.indexOf('var reviewFrames ='),page.indexOf('var lastLivePerf =')),c);
   const r=c.reviewFrames;
   r.beginGpu(1);r.endGpu();r.sample(1,0);r.beginGpu(1010);assert.equal(reads,0);
   idle.shift()();assert.equal(reads,0);
   available=true;r.beginGpu(1200);assert.equal(reads,0);idle.shift()();assert.equal(r.reports.lobby.gpuSampleMs,8.1);
   r.beginGpu(2600);r.endGpu();r.sample(2,0);disjoint=true;r.beginGpu(3700);idle.shift()();
   assert.equal(r.reports.lobby.gpuSampleMs,null);
   assert.equal(reads,1);assert.equal(deleted,2);
 });
}
