'use strict';
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const assert = require('node:assert/strict');
const target = process.argv[2] || 'phone-host';
const root = path.join(process.env.SIGHTLINE_TEST_ROOT || path.resolve(__dirname,'..'),'AndroidProject/app/src/main/assets',target);
// Inserted into the real page closure in the VM. Rendering submission is counted at its platform boundary.
function exposeGame() {
 return {panelHtml,selectRuleMode,syncAdventureMapForMode,quitToMenu,inputEvent,act,startMatch,beginRound,endMatch,
  pause,resume,tryFire,startReload,setWeapon,hurtPlayer,scene,camera,P,key:action=>BIND[action][0],
  get map(){return CURMAP.id},get state(){return state},get zoom(){return scoped},get clock(){return OB.t},get hasSoloFFA(){return typeof SOLO_FFA!=='undefined'},get mode(){return ruleModeKey(R)},
  get weapon(){return {cur,name:el.wname.textContent,visible:Object.keys(guns).filter(k=>guns[k].visible),ammo:ammo[cur]}},
  get stats(){return {units:units.length,records:ADVINF.records.length,saveError:ADVINF.saveError,
   ledgerElapsed:ADVINF.elapsed,posts:kingdomGarrisonRefs().map(r=>r._logicalPostStatus),
   horde:HORDEVIEW.list.length,scheduled:HORDEVIEW.scheduled,nav:NAV.nodes.length,
   navBuilds:window.SightlineAdventureWorldDev17.streamStats().navBuilds,objective:ADV.hud&&!ADV.hud.hidden?ADV.hud.textContent:null}}
 };
}
function play(modes, storage = new Map(), coldRestore = false) {
const timeoutJobs=new Map();let geometriesDisposed=0,materialsDisposed=0,saveWrites=0;
let now=1000, submitted=0, mainScene, lastCamera, listeners=0, timers=0, queued=[], writes=0, faults=[];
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
const c={console:{...console,error:(...args)=>{const msg=args.map(String).join(' '); faults.push(msg);if(faults.length<5)console.error(msg,new Error().stack.split('\n').slice(2,7).join('\n'))}},document,location:{search:'',protocol:'http:',hostname:'localhost',origin:'http://localhost:8080',href:'http://localhost:8080/'},
 localStorage:{getItem:k=>storage.get(k)??null,setItem(k,v){storage.set(k,String(v));writes++;if(String(k).startsWith('sightline.adventure.outbreak.'))saveWrites++},removeItem:k=>storage.delete(k)},navigator:{userAgent:'Node fixture',maxTouchPoints:0,getGamepads:()=>[]},
 performance:{now:()=>now},requestAnimationFrame(fn){queued.push(fn);return queued.length},cancelAnimationFrame:noop,
 setTimeout(fn,ms=0){const id=++timers;timeoutJobs.set(id,{fn,at:now+ms});return id},clearTimeout:id=>timeoutJobs.delete(id),setInterval(){return ++timers},clearInterval:noop,
 fetch:async()=>({ok:true,json:async()=>({})}),innerWidth:1280,innerHeight:720,devicePixelRatio:1,addEventListener(){listeners++},removeEventListener:noop,matchMedia:()=>({matches:false,addEventListener:noop,addListener:noop}),
 getComputedStyle:()=>({getPropertyValue:()=>'',display:'block'}),URL,URLSearchParams,Image:function(){},Audio:function(){return element('audio')},MutationObserver:class{observe(){}disconnect(){}},TextDecoder,TextEncoder,atob,btoa};
c.window=c;c.self=c;vm.createContext(c);
vm.runInContext('let rng=42;Math.random=()=>((rng=(Math.imul(1664525,rng)+1013904223)>>>0)/4294967296)',c);
const page=fs.readFileSync(path.join(root,'index.html'),'utf8');
for(const m of page.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)){
 const src=m[1].match(/\bsrc="([^"]+)"/)?.[1];let js=src?fs.readFileSync(path.join(root,src),'utf8'):m[2];
 if (js.includes('function updatePlayer(dt)')) {
   const marker='idleCamera(0);';
   assert.ok(js.includes(marker),'missing page initialization hook');
   js=js.replace(marker,()=> 'window.testGame = ('+exposeGame.toString()+')();'+marker);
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
let saved;
const ledgerKey='sightline.adventure.outbreak.dev1749.v1.ashen_kingdom';
for(const mode of modes){
 game.selectRuleMode(mode);game.syncAdventureMapForMode();const rules=game.panelHtml('rules');
 if(['tactical','outbreak','adventure'].includes(mode))assert.deepEqual([...rules.matchAll(/data-k="mode" data-v="([^"]+)" aria-pressed="true"/g)].map(m=>m[1]),[mode]);
 lookup('#btn-start').emit('click',{});if(game.state==='buy')lookup('#btn-go').emit('click',{});assert.equal(game.state,'live');assert.equal(game.mode,mode);
 if (mode==='adventure' && coldRestore) {assert.equal(game.stats.records,JSON.parse(storage.get(ledgerKey)).records.length);assert.ok(game.stats.ledgerElapsed>=8);}
 const frames=mode==='adventure'&&!coldRestore?460:mode==='ffa' && game.hasSoloFFA?350:165;
 let maxScheduled=0, maxJump=0, crouched=false;
 const oldListeners=listeners, initialClock=game.clock;
 const startX=game.P.x, startZ=game.P.z;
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
   if(i===153)game.setWeapon('pistol');
   if(i===160 && mode==='ffa' && game.hasSoloFFA){
     game.hurtPlayer(200,null);assert.equal(game.P.alive,false);assert.deepEqual(Array.from(game.weapon.visible),[]);
   }
   now+=20;for(const [id,job] of [...timeoutJobs]){if(job.at<=now){timeoutJobs.delete(id);job.fn()}}
   const batch=queued;queued=[];batch.forEach(f=>f(now));
   maxScheduled=Math.max(maxScheduled,game.stats.scheduled||0);maxJump=Math.max(maxJump,game.P.y);crouched ||= game.P.crouch>.1;
   if(i===149){assert.deepEqual(Array.from(game.weapon.visible),['knife']);}
 }
 assert.ok(Math.hypot(game.P.x-startX,game.P.z-startZ)>.01,'production input moved player');
 const territory=lookup('#hud').children.filter(n=>n.hasAttribute('data-dev17-world'));
 assert.equal(territory.length,mode==='adventure'?1:0,'territory panels in '+mode);
 if(territory.length)assert.match(territory[0].textContent,/TERRITORIAL OUTBREAK/);
 if(mode==='adventure'){assert.equal(game.map,'ashen_kingdom');assert.ok(game.stats.objective);assert.equal(game.stats.saveError,'');}
 else assert.notEqual(game.map,'ashen_kingdom');
 assert.ok(crouched,'crouch input changed stance');assert.ok(maxJump>.5,'jump height');
 if(mode==='outbreak')assert.ok(game.clock>initialClock+2,'standard Outbreak wave clock advances');
 if(mode==='ffa'&&game.hasSoloFFA)assert.equal(game.P.alive,true,'FFA scheduled player respawn');
 assert.equal(game.weapon.name.toLowerCase(),'sidewinder');assert.ok(maxScheduled<=24);assert.equal(listeners,oldListeners);assert.equal(submitted,frames);
 if(mode==='adventure'){assert.ok(saveWrites>0||coldRestore);assert.ok(game.stats.posts.every(p=>p.validated===p.expected));}
 console.log(JSON.stringify({target,mode,coldRestore,soloFfaRespawnExercised:mode==='ffa'&&game.hasSoloFFA,maxScheduled,maxJump,crouched,submitted,weapon:game.weapon,stats:game.stats,attempted:frames,listeners,timers,pendingTimeouts:timeoutJobs.size,writes,saveWrites,geometriesDisposed,materialsDisposed,faults:faults.length}));
 assert.equal(lastCamera,game.camera);assert.ok(submitted>0);assert.deepEqual(Array.from(game.weapon.visible),[game.weapon.cur]);
 game.pause();assert.equal(game.state,'paused');game.resume();assert.equal(game.state,'live');game.endMatch();if(mode==='adventure')saved=new Map(storage);game.quitToMenu();assert.equal(game.state,'idle');submitted=0;
}
assert.deepEqual(faults,[]);
return saved;
}
const modes=process.argv.slice(3);
const saved=play(modes.length?modes:['adventure','adventure','outbreak','infection','tactical','ffa','bomb']);
if(saved)play(['adventure'],saved,true);
