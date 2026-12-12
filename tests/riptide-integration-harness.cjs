'use strict';

const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { decodeAtlas } = require('../tools/render-riptide-glb-review.cjs');
const {createHash,webcrypto} = require('node:crypto');
const {currentRig,importReview} = require('../tools/review-riptide-glb.cjs');

const assetRoot = path.resolve(__dirname, '../AndroidProject/app/src/main/assets');
const approvedSha256 = '23760f65a95891b788ddf06d638fd4b73e281d8ea6dcbd99a72863d13796b94e';
const stagedWeapon = 'carbine';
const bundleName = 'riptide-stylized.glb';

function slice(html, start, end) {
  const begin = html.indexOf(start);
  const finish = html.indexOf(end, begin + start.length);
  if (begin < 0 || finish < 0) throw Error('Missing game source block: ' + start);
  return html.slice(begin, finish);
}

function makeCanvas() {
  // The legacy character's paint is irrelevant to collision. Rendering uses
  // an optional real canvas backend when one is available to the caller.
  const context = new Proxy({}, {
    get(target, key) {
      return target[key] || (String(key).startsWith('create') ? () => ({addColorStop() {}}) : () => {});
    }
  });
  return {getContext() {return context;}};
}

function armature(tree, {createCanvas = makeCanvas, groundAt = () => 0, pageSource, readAsset, privateRoster = false, saved = []} = {}) {
  const assetDir = path.join(assetRoot, tree);
  const read = readAsset ?? (name => fs.readFileSync(path.join(assetDir, name), 'utf8'));
  const THREE = require(path.join(assetDir, 'three.min.js'));
  const html = pageSource ?? read('index.html');
  const appearance = [];
  const saves = new Map(saved);
  const scene = new THREE.Group();
  const context = vm.createContext({
    THREE, scene, console, groundAt,
    location:{search:''},
    document:{createElement:createCanvas},
    localStorage:{setItem:(id, value)=>saves.set(id,value),getItem:id=>saves.get(id)},
    SL_PLAY_BUILD:false,touchMode:false, canPick:()=>true, renderOps:()=>appearance.push(context.ME?.id),
    menuOpen:()=>false, mobileCharacterAtlasScale:()=>.55, mobileSurfaceTexture:()=>{},
    mSleeve:new THREE.MeshLambertMaterial(), mGlove:new THREE.MeshLambertMaterial(),
    colorTexture:texture=>texture,
    visualModelFault(kind,operator,error){throw Error(kind+': '+operator,{cause:error});},
    SOLO_INF:{}, soloInfectionPlayer:()=>false, obstacles:[], obstacleMeshes:[],
    bots:[], mates:[], units:[], specCur:null,
    TEAMKEY:['red','blue'], MP:{mode:'versus',myTeam:0,net:{ema:40},puppets:{},zombies:{}},
    WEAPONS:{carbine:{mag:30,reload:2}}, WEAPON_PROFILES:{},
    hitMeshes:[], targets:[],
    WORLD_MAT:new THREE.MeshPhongMaterial(),
    worldWeaponShape:()=>new THREE.BoxGeometry(.048,.12,.64)
  });
  context.window = context;
  for (const name of ['character-animation-foundation.js','character-realism-v12.js','character-poses.js','character-skins.js','thirdperson-hands.js']) {
    vm.runInContext(read(name),context,{filename:name});
  }
  if (privateRoster) {
    Object.assign(context.location,tree==='www'?
      {protocol:'https:',hostname:'appassets.androidplatform.net'}:{protocol:'http:',hostname:'localhost',port:'8193'});
    vm.runInContext(read('rivet-skeletal-runtime.js'),context,{filename:'rivet-skeletal-runtime.js'});
  }
  const starts = [
    ['var TEAMS = {','var opCamoCache'],
    ['function setOp(id)', 'document.addEventListener'],
    ['function rebuildTargets()', '/* VISUAL-REWORK'],
    ['var fpSleeveTexture =', 'function bx('],
    ['function fpGripClass(', 'var qaHideFPViewmodel'],
    ['function unitBase(', '/* legacy per-part rig'],
    ['var BAKED = {},','function atlasTex('],
    ['function bakeOp(', '/* World weapons:'],
    ['var WORLD_WEAPON_PRESENTATION=', 'function buildWorldSourceWeapon('],
    ['function poseWorldArms(', 'function worldWeaponShape('],
    ['function ensureWorldWeapon(', '/* ---------- squads:'],
    ['function mpTeamOps(', 'var WORLD_FINISH_MATS='],
    ['function mpPuppetStep(', 'function mpEnsureZombie(']
  ];
  if (/var\s+riptideAsset\s*=\s*null\s*,/.test(html)) {
    starts.splice(starts.findIndex(([start])=>start==='function poseWorldArms('),0,
      ['var riptideAsset=null,', 'function poseWorldArms(']);
  }
  for (const [start,end] of starts) vm.runInContext(slice(html,start,end),context,{filename:tree+': '+start});
  if(privateRoster)vm.runInContext(slice(html,'function opSvg(o, s)','function pips('),context);
  context.WORLD_WEAPON_META[stagedWeapon]={rightGrip:[0,0,0],leftGrip:[.03,0,-.29],muzzle:[0,.01,-.58]};
  // The production socket solver and weapon transforms receive deterministic
  // socket offsets. Live firearm mesh, UI, input and browser are out of scope.
  return {tree,assetDir,read,context,THREE,scene,html,saves,appearance};
}

function loadRuntime(lab,bytes=fs.readFileSync(path.join(lab.assetDir,bundleName)),status=200,
  source=lab.read('riptide-stylized-runtime.js'), file=bundleName) {
  // Same bundled GLB in both page origins. Only browser I/O is replaced.
  // Use the Node rasterizer's PNG decoder to inspect the actual texture
  // supplied to Three.js without a WebView or a GPU.
  const urls=new Map();
  let fetches=0, revoked=0;
  Object.assign(lab.context,{
    AbortController,Blob,TextDecoder,setTimeout,clearTimeout,crypto:webcrypto,
    fetch(url) {
      if(url!==file)throw Error('Unexpected character request: '+url);
      fetches++;
      return Promise.resolve({status,ok:status===200,arrayBuffer:()=>bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length)});
    },
    URL:{
      createObjectURL(blob){const key='blob:headless-riptide-'+urls.size;urls.set(key,blob);return key;},
      revokeObjectURL(key){if(urls.delete(key)) revoked++;}
    },
    Image:class {
      set src(key){
        urls.get(key).arrayBuffer().then(buffer=>{
          const png=Buffer.from(buffer);
          const image=decodeAtlas({bytes:png,width:png.readUInt32BE(16),height:png.readUInt32BE(20)});
          this.width=image.width;
          this.height=image.height;
          this.pixels=image.pixels;
          this.onload();
        }).catch(()=>this.onerror());
      }
    }
  });
  vm.runInContext(source,lab.context,{filename:lab.tree+'/riptide-stylized-runtime.js'});
  return {runtime:file===bundleName?lab.context.SightlineRiptideVisual:lab.context.SightlineAshfallVisual,bytes,io:()=>({fetches,revoked,liveUrls:urls.size})};
}

async function loadCandidate(lab){
  const {runtime,bytes}=loadRuntime(lab);
  lab.context.riptideAsset=await runtime.load(lab.THREE);
  return bytes;
}
function hashGeometry(geometry) {
  const hash=createHash('sha256');
  for(const attribute of ['position','normal','uv','index']){
    const values=(attribute==='index'?geometry.index:geometry.attributes[attribute]).array;
    hash.update(Buffer.from(values.buffer,values.byteOffset,values.byteLength));
  }
  return hash.digest('hex');
}

function assetParts(unit,reference) {
  const expected=new Map(reference.group.children.map(mesh=>[hashGeometry(mesh.geometry),mesh.name]));
  const parts = new Map();
  const collect = node=>{
    if(!node.visible)return;
    if(node.isMesh && node.geometry.index && node.geometry.attributes.uv && node.geometry.attributes.normal){
      const label=expected.get(hashGeometry(node.geometry));
      if(label){
        if(parts.has(label))throw Error('Duplicate visible approved '+label);
        parts.set(label,node);
      }
    }
    node.children.forEach(collect);
  };
  collect(unit.g);
  return parts;
}

function visiblePartBounds(THREE,mesh) {
  const bounds=new THREE.Box3(), point=new THREE.Vector3();
  const positions=mesh.geometry.attributes.position;
  for(let vertex=0;vertex<positions.count;vertex++){
    point.fromBufferAttribute(positions,vertex);
    if(mesh.isSkinnedMesh)mesh.boneTransform(vertex,point);
    bounds.expandByPoint(point.applyMatrix4(mesh.matrixWorld));
  }
  return bounds;
}

function fromAsset(bytes) {
  return importReview(bytes,currentRig());
}

function decodedTexture(THREE, pngBytes) {
  const bytes = Buffer.from(pngBytes);
  const info=decodeAtlas({bytes,width:bytes.readUInt32BE(16),height:bytes.readUInt32BE(20)});
  const rgba=new Uint8Array(info.width*info.height*4);
  for(let i=0;i<info.width*info.height;i++) {
    const source=i*info.bpp, target=i*4;
    rgba[target]=info.pixels[source];
    rgba[target+1]=info.pixels[source+1];
    rgba[target+2]=info.pixels[source+2];
    rgba[target+3]=info.bpp===4?info.pixels[source+3]:255;
  }
  const texture=new THREE.DataTexture(rgba,info.width,info.height);
  texture.needsUpdate=true;
  return texture;
}

const poseSamples = Object.freeze({
  stand:{}, walk:{x:.12}, run:{x:.31}, crouch:{cr:1}, prone:{pr:1},
  jump:{y:.25}, aim:{pitch:.34,yaw:.22}, reload:{rl:.5}
});

function poseActor(lab,u,state,frames=40,sampleOverrides=poseSamples[state]) {
  const {context,scene}=lab;
  const sample=Object.assign({t:0,x:0,y:0,z:0,yaw:0,pitch:0,cr:0,pr:0,al:true,rl:0},sampleOverrides);
  u.buf=[Object.assign({},sample,{t:1000,x:0,y:0}),Object.assign({},sample,{t:1050})];
  u.x=0;u.z=0;u.y=0;u.yaw=0;u.phase=.18;u.alive=true;u.wasAlive=false;
  for(let i=0;i<frames;i++){
    context.mpPuppetStep(u,.05,1050);
    if(state==='walk'||state==='run'){
      u.buf.forEach(v=>{v.x+=sample.x;v.z+=sample.z;});
    }
  }
  scene.updateMatrixWorld(true);
}

module.exports={approvedSha256,armature,loadRuntime,loadCandidate,assetParts,visiblePartBounds,fromAsset,decodedTexture,poseActor,poseSamples,slice};
