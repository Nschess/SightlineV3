'use strict';
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const assert = require('node:assert/strict');
// Inserted into the real page closure in the VM. Rendering submission is counted at its platform boundary.
function exposeGame() {
 const profileNames=['updateBots','stepUnit','stepZombie','updatePlayer','invasionPersist','outbreakArmyTick','outbreakArmyRun',
  'adventureTick','adventureInvasionTick','advPersonalSurvivalTick','adventureGarrisonDirector','adventureGarrisonTarget',
  'advMovementOrder','advBackupTarget','localSquadUpdate','scanTarget','unitSees','steerTo','resolve','settleUnitHeight','invasionBuildObstacleGrid',
  'outbreakRefTick','refSpawnGarrison','refReplaceCasualties','refSupportTick','advTacticalNearby','invasionNear','invasionGarrisonPressure',
  'advGarrisonCommandTick','advGarrisonPatrolTick','advRoyalGuardCommandTick','advGarrisonSectorTick','advGarrisonIssue',
  'advPlayerOrderTick','advObjectiveTick','kingdomGarrisonRefs','ffUpdate','ffAdvance','refPosts','refNavReachability','makeUnit','bakeOp'];
 const profiling={};
 let garrisonDueMax=0,garrisonSpawnDepth=0,coldBakeEvents=[],refPostSamples=[],recordPostMatches=0,maxFieldStepPops=0,fieldStepCalls=0,fieldsCompleted=0;const garrisonDueHistogram=Object.create(null);
 function resetProfiling(){profileNames.forEach(name=>profiling[name]={count:0,totalMs:0,maxMs:0,samples:[]});garrisonDueMax=0;garrisonSpawnDepth=0;coldBakeEvents=[];refPostSamples=[];recordPostMatches=0;maxFieldStepPops=0;fieldStepCalls=0;fieldsCompleted=0;Object.keys(garrisonDueHistogram).forEach(k=>delete garrisonDueHistogram[k])}
 resetProfiling();
 function timed(name,fn){return function(){const started=window.__hostClock();try{return fn.apply(this,arguments)}finally{const elapsed=window.__hostClock()-started,entry=profiling[name];entry.count++;entry.totalMs+=elapsed;entry.maxMs=Math.max(entry.maxMs,elapsed);entry.samples.push(elapsed)}}}
 updateBots=timed('updateBots',updateBots);stepUnit=timed('stepUnit',stepUnit);stepZombie=timed('stepZombie',stepZombie);updatePlayer=timed('updatePlayer',updatePlayer);
 invasionPersist=timed('invasionPersist',invasionPersist);outbreakArmyTick=timed('outbreakArmyTick',outbreakArmyTick);outbreakArmyRun=timed('outbreakArmyRun',outbreakArmyRun);
 adventureTick=timed('adventureTick',adventureTick);adventureInvasionTick=timed('adventureInvasionTick',adventureInvasionTick);
 advPersonalSurvivalTick=timed('advPersonalSurvivalTick',advPersonalSurvivalTick);
 const baseGarrisonDirector=adventureGarrisonDirector;
 adventureGarrisonDirector=timed('adventureGarrisonDirector',function(){const refs=kingdomGarrisonRefs(),now=OB.t;let due=0;for(let i=0;i<refs.length;i++)if(Number.isFinite(refs[i]._simAt)&&refs[i]._simAt>0&&now-refs[i]._simAt>=.42)due++;garrisonDueMax=Math.max(garrisonDueMax,due);garrisonDueHistogram[due]=(garrisonDueHistogram[due]||0)+1;return baseGarrisonDirector.apply(this,arguments)});
 adventureGarrisonTarget=timed('adventureGarrisonTarget',adventureGarrisonTarget);advMovementOrder=timed('advMovementOrder',advMovementOrder);
 advBackupTarget=timed('advBackupTarget',advBackupTarget);localSquadUpdate=timed('localSquadUpdate',localSquadUpdate);
 scanTarget=timed('scanTarget',scanTarget);unitSees=timed('unitSees',unitSees);steerTo=timed('steerTo',steerTo);
 resolve=timed('resolve',resolve);settleUnitHeight=timed('settleUnitHeight',settleUnitHeight);
 invasionBuildObstacleGrid=timed('invasionBuildObstacleGrid',invasionBuildObstacleGrid);
 outbreakRefTick=timed('outbreakRefTick',outbreakRefTick);const baseRefSpawnGarrison=refSpawnGarrison;refSpawnGarrison=timed('refSpawnGarrison',function(){garrisonSpawnDepth++;try{return baseRefSpawnGarrison.apply(this,arguments)}finally{garrisonSpawnDepth--}});refReplaceCasualties=timed('refReplaceCasualties',refReplaceCasualties);
 refSupportTick=timed('refSupportTick',refSupportTick);advTacticalNearby=timed('advTacticalNearby',advTacticalNearby);invasionNear=timed('invasionNear',invasionNear);
 invasionGarrisonPressure=timed('invasionGarrisonPressure',invasionGarrisonPressure);advGarrisonCommandTick=timed('advGarrisonCommandTick',advGarrisonCommandTick);
 advGarrisonPatrolTick=timed('advGarrisonPatrolTick',advGarrisonPatrolTick);advRoyalGuardCommandTick=timed('advRoyalGuardCommandTick',advRoyalGuardCommandTick);
 advGarrisonSectorTick=timed('advGarrisonSectorTick',advGarrisonSectorTick);advGarrisonIssue=timed('advGarrisonIssue',advGarrisonIssue);
 advPlayerOrderTick=timed('advPlayerOrderTick',advPlayerOrderTick);advObjectiveTick=timed('advObjectiveTick',advObjectiveTick);
 kingdomGarrisonRefs=timed('kingdomGarrisonRefs',kingdomGarrisonRefs);ffUpdate=timed('ffUpdate',ffUpdate);ffAdvance=timed('ffAdvance',ffAdvance);
 const baseRefPosts=refPosts;refPosts=timed('refPosts',function(ref){const started=window.__hostClock(),cacheHit=!!(ref._posts&&ref._posts.length>=ref.garrison);let result;try{return result=baseRefPosts.apply(this,arguments)}finally{refPostSamples.push({name:ref.name,garrison:ref.garrison,posts:result?result.length:0,cacheHit,ms:window.__hostClock()-started})}});refNavReachability=timed('refNavReachability',refNavReachability);makeUnit=timed('makeUnit',makeUnit);const baseBakeOp=bakeOp;bakeOp=timed('bakeOp',function(op){if(op&&!BAKED[op.id])coldBakeEvents.push({id:op.id,garrison:garrisonSpawnDepth>0,state:state,simTime:OB.t,prewarmRemaining:prewarmQ.length});return baseBakeOp.apply(this,arguments)});
 const baseFieldStep=SightlineNav.fieldStep;SightlineNav.fieldStep=function(nav,maxPops){fieldStepCalls++;const done=baseFieldStep.apply(this,arguments);if(done)fieldsCompleted++;maxFieldStepPops=Math.max(maxFieldStepPops,nav.fieldDiagnostics.lastPops||0);return done};
 const measuredRefPosts=refPosts;refPosts=function(ref){const result=measuredRefPosts.apply(this,arguments),records=ref._soldierRecords,status=ref._logicalPostStatus;if(records&&status&&status.validated===ref.garrison&&result.length===ref.garrison&&records.slice(0,ref.garrison).every((record,i)=>record.post&&Math.abs(result[i].x-record.post.x)<1e-6&&Math.abs(result[i].y-record.post.y)<1e-6&&Math.abs(result[i].z-record.post.z)<1e-6))recordPostMatches++;return result};
 return {loaded:rosterLoads, get roster(){return operatorRosterState},panelHtml,selectRuleMode,syncAdventureMapForMode,quitToMenu,inputEvent,act,startMatch,beginRound,endMatch,
  pause,resume,tryFire,startReload,setWeapon,hurtPlayer,scene,camera,P,key:action=>BIND[action][0],
  get map(){return CURMAP.id},get state(){return state},get zoom(){return scoped},get clock(){return OB.t},get hasSoloFFA(){return typeof SOLO_FFA!=='undefined'},get mode(){return ruleModeKey(R)},
  get desktopHolster(){return !!(pcArsenal('pistol')&&pcArsenal('knife'))},
  get weapon(){return {cur,name:el.wname.textContent,visible:Object.keys(guns).filter(k=>guns[k].visible),ammo:ammo[cur]}},
  get stats(){return {units:units.length,botEntities:bots.length,records:ADVINF.records.length,saveError:ADVINF.saveError,maxSimultaneousGarrisonTicks:garrisonDueMax,garrisonDueHistogram:Object.assign({},garrisonDueHistogram),
   ledgerElapsed:ADVINF.elapsed,posts:kingdomGarrisonRefs().map(r=>r._logicalPostStatus),
   horde:HORDEVIEW.list.length,scheduled:HORDEVIEW.scheduled,nav:NAV.nodes.length,prewarmRemaining:prewarmQ.length,adventureStartPending:adventureStartPending,coldBakeEvents:coldBakeEvents.slice(),
   navBuilds:window.SightlineAdventureWorldDev17.streamStats().navBuilds,fieldPending:FF.pending,fieldPops:NAV.fieldDiagnostics.lastTotalPops,fieldSteps:NAV.fieldDiagnostics.steps,fieldStepCalls,fieldsCompleted,maxFieldStepPops,recordPostMatches,slowRefPosts:refPostSamples.filter(x=>x.ms>2),objective:ADV.hud&&!ADV.hud.hidden?ADV.hud.textContent:null}},
  resetProfiling,
  get profiling(){const result={};Object.keys(profiling).forEach(name=>{const e=profiling[name],s=e.samples.slice().sort((a,b)=>a-b),pct=q=>s[Math.min(s.length-1,Math.floor((s.length-1)*q))]||0;result[name]={count:e.count,totalMs:e.totalMs,maxMs:e.maxMs,p50Ms:pct(.5),p95Ms:pct(.95)}});return result}
 };
}
function play(modes, storage = new Map(), coldRestore = false, fixture) {
const target = fixture?.tree || process.argv[2] || 'phone-host';
assert.ok(['www','phone-host'].includes(target),'Choose an existing game asset tree');
const root = path.join(process.env.SIGHTLINE_TEST_ROOT || path.resolve(__dirname,'..'),'AndroidProject/app/src/main/assets',target);
const timeoutJobs=new Map();let geometriesDisposed=0,materialsDisposed=0,saveWrites=0,saveBytes=0,storageReads=0,storageWrites=0;const storageWriteProfile=Object.create(null);
let now=1000, frameStarted=process.hrtime.bigint(), submitted=0, mainScene, lastCamera, listeners=0, timers=0, queued=[], writes=0, faults=[],frameCpuMs=[];
const elements=new Map(), noop=()=>{};
const context2D = new Proxy({createLinearGradient:()=>({addColorStop:noop}),createRadialGradient:()=>({addColorStop:noop}),
  measureText:t=>({width:String(t).length*7}),getImageData:(x,y,w,h)=>({data:new Uint8ClampedArray(w*h*4)}),
  createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)})},{get:(o,k)=>k in o?o[k]:noop});
function element(id){
 const attrs=new Map(),classes=new Set(),handlers=new Map();
 const el={id,get isConnected(){return this.parentNode ? this.parentNode.isConnected : elements.get(id)===this},children:[],childNodes:[],style:{setProperty:noop,removeProperty:noop},dataset:{},hidden:false,
  width:640,height:360,clientWidth:640,clientHeight:360,textContent:'',value:'',innerHTML:'',
  getContext:()=>context2D,addEventListener(k,fn){if(!handlers.has(k))handlers.set(k,new Set());const list=handlers.get(k);if(!list.has(fn)){list.add(fn);listeners++}},removeEventListener(k,fn){if(handlers.get(k)?.delete(fn))listeners--},emit(k,e){for(const fn of handlers.get(k)||[])fn(e)},appendChild(n){n.parentNode=this;this.children.push(n);return n},
  append(...ns){ns.forEach(n=>this.appendChild(n))},replaceChildren(...ns){this.children=[];this.append(...ns)},insertBefore(n){return this.appendChild(n)},removeChild(n){this.children=this.children.filter(c=>c!==n);n.parentNode=null},remove(){this.parentNode?.removeChild(this)},
  setAttribute:(k,v)=>attrs.set(k,v),getAttribute:k=>attrs.get(k)||null,removeAttribute:k=>attrs.delete(k),hasAttribute:k=>attrs.has(k),querySelector:k=>lookup(k),
  querySelectorAll:()=>[],classList:{contains:k=>classes.has(k),toggle(k,v){if(v??!classes.has(k))classes.add(k);else classes.delete(k)},add:(...ks)=>ks.forEach(k=>classes.add(k)),remove:(...ks)=>ks.forEach(k=>classes.delete(k))},
  getBoundingClientRect:()=>({width:640,height:360,top:0,left:0}),focus:noop,blur:noop,contains:()=>false,closest:()=>null,play:()=>Promise.resolve(),pause:noop,load:noop};
 return el;
}
function lookup(id){if(!elements.has(id))elements.set(id,element(id));return elements.get(id)}
const document=Object.assign(element('document'),{body:element('body'),documentElement:element('html'),head:element('head'),
 querySelector:lookup,getElementById:id=>lookup('#'+id),createTextNode:t=>({textContent:t}),createDocumentFragment:()=>element('fragment'),createElement:element,createElementNS:(_,k)=>element(k),getElementsByTagName:()=>[],getElementsByClassName:()=>[],hidden:false});
const c={console:{...console,error:(...args)=>{const msg=args.map(String).join(' '); faults.push(msg);if(faults.length<5)console.error(msg,new Error().stack.split('\n').slice(2,7).join('\n'))}},document,location:{search:'',protocol:'http:',hostname:'localhost',origin:'http://localhost:8080',href:'http://localhost:8080/'},__hostClock:()=>Number(process.hrtime.bigint())/1e6,
 localStorage:{getItem(k){storageReads++;return storage.get(k)??null},setItem(k,v){const started=process.hrtime.bigint(),value=String(v),key=String(k);storage.set(key,value);writes++;storageWrites++;const bytes=Buffer.byteLength(value),elapsed=Number(process.hrtime.bigint()-started)/1e6,row=storageWriteProfile[key]||(storageWriteProfile[key]={count:0,bytes:0,totalMs:0,maxMs:0});row.count++;row.bytes+=bytes;row.totalMs+=elapsed;row.maxMs=Math.max(row.maxMs,elapsed);if(key.startsWith('sightline.adventure.outbreak.')){saveWrites++;saveBytes+=bytes}},removeItem:k=>storage.delete(k)},navigator:{userAgent:'Node fixture',maxTouchPoints:0,getGamepads:()=>[]},
 performance:{now:()=>now+Number(process.hrtime.bigint()-frameStarted)/1e6},requestAnimationFrame(fn){queued.push(fn);return queued.length},cancelAnimationFrame:noop,
 setTimeout(fn,ms=0){const id=++timers;timeoutJobs.set(id,{fn,at:now+ms});return id},clearTimeout:id=>timeoutJobs.delete(id),setInterval(){return ++timers},clearInterval:noop,
 fetch:async()=>({ok:true,json:async()=>({})}),innerWidth:1280,innerHeight:720,devicePixelRatio:1,addEventListener(){listeners++},removeEventListener:noop,matchMedia:()=>({matches:false,addEventListener:noop,addListener:noop}),
 getComputedStyle:()=>({getPropertyValue:()=>'',display:'block'}),URL,URLSearchParams,Image:function(){},Audio:function(){return element('audio')},MutationObserver:class{observe(){}disconnect(){}},TextDecoder,TextEncoder,atob,btoa};
c.window=c;c.self=c;
if (fixture) fixture.prepare?.(c,lookup,root);
else {
 // Use local scene and operator bytes in the standalone VM. No browser, network or GPU.
 const {resolveStaticTarget}=require('../tools/offline-static-server.cjs');
 c.AbortController=AbortController;c.Blob=Blob;c.scrollTo=noop;
 c.Image=class {set src(value){this.onload?.()}};
 c.fetch=async name=>{
   if(name==='/status')return Response.json({});
   const file=resolveStaticTarget(root,String(name));
   return file?new Response(fs.readFileSync(file.file)):new Response(null,{status:404});
 };
 lookup('.keys').parentNode=document.body;
}
vm.createContext(c);
vm.runInContext('let rng=42;Math.random=()=>((rng=(Math.imul(1664525,rng)+1013904223)>>>0)/4294967296)',c);
const page=fs.readFileSync(path.join(root,'index.html'),'utf8');
for(const m of page.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)){
 const src=m[1].match(/\bsrc="([^"]+)"/)?.[1];let js=src?fs.readFileSync(path.join(root,src),'utf8'):m[2];
 if (js.includes('function updatePlayer(dt)')) {
   const marker='idleCamera(0);';
   assert.ok(js.includes(marker),'missing page initialization hook');
   js=js.replace(marker,()=> 'window.testGame = ('+(fixture?.expose || exposeGame).toString()+')();'+marker);
 }
 vm.runInContext(js,c,{filename:src||target+'-inline.js'});
 if(src==='three.min.js'){
  for(const [cls,count] of [[c.THREE.BufferGeometry,()=>geometriesDisposed++],[c.THREE.Material,()=>materialsDisposed++]]){const dispose=cls.prototype.dispose;cls.prototype.dispose=function(){count();return dispose.call(this)}}
  c.THREE.WebGLRenderer=class {
   constructor(o){this.domElement=o.canvas;this.shadowMap={};this.capabilities={isWebGL2:true,getMaxAnisotropy:()=>2};this.extensions={has:()=>true};this.info={render:{calls:0,triangles:0},memory:{}}}
   setPixelRatio(){}getPixelRatio(){return 1}setSize(){}getContext(){return {getExtension:()=>null}}setRenderTarget(){}getRenderTarget(){return null}
   readRenderTargetPixels(){}render(scene,camera){if(scene===mainScene){submitted++;lastCamera=camera}}
  };
 }
}
const game=c.testGame;mainScene=game.scene;
if(fixture)return {game,context:c,lookup,root,faults};
return runModes();

async function runModes(){
c.THREE.TextureLoader.prototype.loadAsync=async()=>new c.THREE.Texture();
await game.loaded;
await new Promise(done=>setImmediate(done));
assert.equal(game.roster,'ready');
assert.deepEqual(faults,[]);
const initial=queued;queued=[];initial.forEach(fn=>fn(now));
assert.equal(c.SightlineBoot.pending,false);
submitted=0;
let saved;
const ledgerKey='sightline.adventure.outbreak.dev1749.v1.ashen_kingdom';
for(const mode of modes){
 game.selectRuleMode(mode);game.syncAdventureMapForMode();const rules=game.panelHtml('rules');
 if(['tactical','outbreak','adventure'].includes(mode))assert.deepEqual([...rules.matchAll(/data-k="mode" data-v="([^"]+)" aria-pressed="true"/g)].map(m=>m[1]),[mode]);
 lookup('#btn-start').emit('click',{});
 const preparesRoster=['adventure','outbreak','infection'].includes(mode);
 const coldQueue=game.state==='buy'&&game.stats.prewarmRemaining>0;
 const prewarmWaitMs=mode==='adventure'?Math.max(0,Number(process.env.SIGHTLINE_PREWARM_WAIT_MS)||0):0;
 function stepTimers(){
   now+=20;frameStarted=process.hrtime.bigint();
   for(const [id,job] of [...timeoutJobs])if(job.at<=now){timeoutJobs.delete(id);job.fn()}
 }
 if(game.state==='buy')for(let waited=0;waited<prewarmWaitMs;waited+=20)stepTimers();
 const deferred=preparesRoster&&game.state==='buy'&&game.stats.prewarmRemaining>0;
 const adventureStartDeferred=mode==='adventure'&&deferred;
 if(game.state==='buy')lookup('#btn-go').emit('click',{});
 if(deferred){
   assert.equal(game.stats.adventureStartPending,true,mode+' waits for character assets');
   for(let waited=0;game.state==='buy'&&waited<30000;waited+=20)stepTimers();
   assert.equal(game.state,'live',mode+' deploys automatically when the queue drains');
   assert.equal(game.stats.prewarmRemaining,0);
   assert.equal(game.stats.adventureStartPending,false);
 }
 assert.equal(game.state,'live');assert.equal(game.mode,mode);
 if (mode==='adventure' && coldRestore) {assert.equal(game.stats.records,JSON.parse(storage.get(ledgerKey)).records.length);assert.ok(game.stats.ledgerElapsed>=8);}
 const requestedFrames=Number(process.env.SIGHTLINE_PROFILE_FRAMES)||(mode==='adventure'&&!coldRestore?460:mode==='ffa' && game.hasSoloFFA?350:165);
 let frames=requestedFrames, maxScheduled=0, maxJump=0, crouched=false;
 const oldListeners=listeners, initialClock=game.clock;
 const startX=game.P.x, startZ=game.P.z;frameCpuMs.length=0;game.resetProfiling();
 for(let i=0;i<frames;i++){
   if(i===4)game.inputEvent('KeyW',true);
   if(i===13)game.inputEvent('KeyW',false);
   if(i===8){
     const yaw=game.P.yaw;
     document.pointerLockElement=lookup('#gl');
     document.emit('mousemove',{movementX:9,movementY:2});
     document.pointerLockElement=null;
     assert.notEqual(game.P.yaw,yaw,'pointer delta reaches player orientation');
     const afterMouse=game.P.yaw,zone=lookup('#tz-look');
     for(const [event,x] of [['touchstart',320],['touchmove',337],['touchend',337]]){
       zone.emit(event,{changedTouches:[{identifier:2,clientX:x,clientY:120}],preventDefault:noop});
     }
     assert.notEqual(game.P.yaw,afterMouse,'touch drag reaches player orientation');
   }
   if(i===15){game.act('ads',true);assert.ok(game.zoom);}
   if(i===20)game.act('ads',false);
   if(i===23){game.act('jump',true);game.act('jump',false);}
   if(i===50){game.tryFire(true);assert.equal(game.weapon.ammo.mag,11);game.startReload();}
   if(i===62)game.inputEvent(game.key('crouch'),true);
   if(i===78)game.inputEvent(game.key('crouch'),false);
   if(i===146){assert.equal(game.weapon.ammo.mag,12);assert.equal(game.weapon.ammo.res,47);}
   if(i===148){game.setWeapon('knife');assert.equal(game.weapon.cur,'knife');}
   if(i===155)game.setWeapon('pistol');
   if(i===160 && mode==='ffa' && game.hasSoloFFA){
     game.hurtPlayer(200,null);assert.equal(game.P.alive,false);assert.deepEqual(Array.from(game.weapon.visible),[]);
   }
   now+=20;for(const [id,job] of [...timeoutJobs]){if(job.at<=now){timeoutJobs.delete(id);job.fn()}}frameStarted=process.hrtime.bigint();
   const started=process.hrtime.bigint();
   const batch=queued;queued=[];batch.forEach(f=>f(now));
   frameCpuMs.push(Number(process.hrtime.bigint()-started)/1e6);
   maxScheduled=Math.max(maxScheduled,game.stats.scheduled||0);maxJump=Math.max(maxJump,game.P.y);crouched ||= game.P.crouch>.1;
   // At 20 ms per tick the previous model remains visible during the 95 ms desktop holster.
   if(i===149)assert.deepEqual(Array.from(game.weapon.visible),[game.desktopHolster?'pistol':'knife']);
   if(i===154)assert.deepEqual(Array.from(game.weapon.visible),['knife']);
   // At a fixed cutoff a new field can already be in progress. Require real
   // completions during the sample, then allow at most one normal 1.4 s refresh
   // period to finish the last one through the actual capped frame loop.
   if(mode==='adventure'&&i===frames-1){
     if(frames===requestedFrames)assert.ok(game.stats.fieldsCompleted>0,'no incremental field completed during the measured interval');
     if(game.stats.fieldPending&&frames<requestedFrames+70)frames++;
   }
 }
 assert.ok(Math.hypot(game.P.x-startX,game.P.z-startZ)>.01,'production input moved player');
 const territory=lookup('#hud').children.filter(n=>n.hasAttribute('data-dev17-world'));
 assert.equal(territory.length,mode==='adventure'?1:0,'territory panels in '+mode);
 if(territory.length)assert.match(territory[0].textContent,/TERRITORIAL OUTBREAK/);
 if(mode==='adventure'){assert.equal(game.map,'ashen_kingdom');assert.ok(game.stats.objective);assert.equal(game.stats.saveError,'');if(coldQueue)assert.ok(adventureStartDeferred||prewarmWaitMs>0,'Cold Adventure starts must exercise prewarm readiness');assert.equal(game.stats.adventureStartPending,false);assert.equal(game.stats.coldBakeEvents.length,0,'Adventure gameplay has no synchronous cold character bakes: '+JSON.stringify(game.stats.coldBakeEvents));assert.ok(game.profiling.ffUpdate.count<=8,'large Adventure navigation field refreshes are throttled: '+game.profiling.ffUpdate.count);assert.equal(game.stats.fieldPending,false,'the incremental Adventure distance field completes during a sustained session');assert.ok(game.stats.fieldStepCalls>0&&game.stats.maxFieldStepPops<=1200,'large Adventure navigation refreshes respect the per-frame pop budget: '+JSON.stringify({calls:game.stats.fieldStepCalls,max:game.stats.maxFieldStepPops}));assert.ok(game.stats.recordPostMatches>0,'validated authored castle posts are reused instead of rescanning navigation: '+game.stats.recordPostMatches);assert.ok(game.stats.maxSimultaneousGarrisonTicks<=2,'Adventure spreads castle director ticks across frames: '+game.stats.maxSimultaneousGarrisonTicks+' '+JSON.stringify(game.stats.garrisonDueHistogram));}
 else assert.notEqual(game.map,'ashen_kingdom');
 assert.ok(crouched,'crouch input changed stance');assert.ok(maxJump>.5,'jump height');
 if(mode==='outbreak')assert.ok(game.clock>initialClock+2,'standard Outbreak wave clock advances');
 if(mode==='ffa'&&game.hasSoloFFA)assert.equal(game.P.alive,true,'FFA scheduled player respawn');
 assert.equal(game.weapon.name.toLowerCase(),'sidewinder');assert.ok(maxScheduled<=24);assert.equal(listeners,oldListeners);assert.equal(submitted,frames);
 if(mode==='adventure'){assert.ok(saveWrites>0||coldRestore);assert.ok(game.stats.posts.every(p=>p.validated===p.expected));}
 const sortedCpu=frameCpuMs.slice().sort((a,b)=>a-b),pct=q=>sortedCpu[Math.min(sortedCpu.length-1,Math.floor((sortedCpu.length-1)*q))]||0;
 console.log(JSON.stringify({target,mode,coldRestore,adventureStartDeferred,soloFfaRespawnExercised:mode==='ffa'&&game.hasSoloFFA,maxScheduled,maxJump,crouched,submitted,weapon:game.weapon,stats:game.stats,profiling:game.profiling,requestedFrames,attempted:frames,frameScriptCpuMs:{p50:pct(.5),p95:pct(.95),p99:pct(.99),max:sortedCpu[sortedCpu.length-1]||0},listeners,timers,pendingTimeouts:timeoutJobs.size,writes,storageReads,storageWrites,saveWrites,saveBytes,storageWriteProfile,heapUsed:process.memoryUsage().heapUsed,geometriesDisposed,materialsDisposed,faults:faults.length}));
 assert.equal(lastCamera,game.camera);assert.ok(submitted>0);assert.deepEqual(Array.from(game.weapon.visible),[game.weapon.cur]);
 game.pause();assert.equal(game.state,'paused');game.resume();assert.equal(game.state,'live');game.endMatch();if(mode==='adventure')saved=new Map(storage);game.quitToMenu();assert.equal(game.state,'idle');submitted=0;
}
assert.deepEqual(faults,[]);
return saved;
}
}
if(require.main===module){
 const modes=process.argv.slice(3);
 play(modes.length?modes:['adventure','adventure','outbreak','infection','tactical','ffa','bomb'])
  .then(saved=>saved && play(['adventure'],saved,true))
  .catch(error=>{console.error(error);process.exitCode=1});
}
module.exports={play};
