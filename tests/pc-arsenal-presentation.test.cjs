'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const path=require('node:path');
const {slice,armature}=require('./riptide-integration-harness.cjs');
const {createCanvas}=require('./riptide-carbine-fixture.cjs');

const dirs=['www','phone-host'];
const root=path.join(__dirname,'../AndroidProject/app/src/main/assets');
function program(tree){
  const html=fs.readFileSync(path.join(root,tree,'index.html'),'utf8');
  const scope=vm.createContext({window:{},module:{exports:{}}});
  vm.runInContext(slice(html,'/* Sightline PC weapon presentation.', 'var PC_ARSENAL_ENABLED='),scope);
  vm.runInContext(slice(html,'var WEAPONS =','/* ---------- map data'),scope);
  vm.runInContext(slice(html,'var RELOAD_PRESENTATION=','function ensureReloadPresentation('),scope);
  return {api:scope.module.exports,weapons:scope.WEAPONS,styles:scope.RELOAD_PRESENTATION};
}
for(const tree of dirs){
  test(tree+' covers the stock roster with the VR-18 and non-PC modes excluded',()=>{
    const {api,weapons,styles}=program(tree);
    assert.equal(Object.keys(weapons).length,32);
    assert.equal(api.profile('carbine',true),null);
    assert.equal(api.profile('hawk',false),null);
    for(const key of Object.keys(weapons).filter(k=>k!=='carbine')){
      const p=api.profile(key,true);
      assert.ok(p,key+' missing');
      const w=weapons[key],style=styles[key];
      assert.ok(style,key+' lacks native reload contract');
      if(w.melee)continue;
      const cues=api.cues(style);
      assert.ok(cues.every(([t],i)=>t>0&&t<1&&(!i||t>cues[i-1][0])),key+' cue time');
      if(api.isMagazine(style)){
        const rest=api.magazine(style,p,0,{});
        const seated=api.magazine(style,p,style.seat[1],{});
        const removed=api.magazine(style,p,style.seat[0]+.16,{});
        assert.ok(rest.shown&&seated.shown&&!removed.shown,key+' magazine exchange');
        assert.ok(Math.hypot(rest.x,rest.y,rest.z)<1e-8&&Math.hypot(seated.x,seated.y,seated.z)<1e-8);
        assert.ok(removed.y<-.07&&removed.hand>.5,key+' feed path');
      }else{
        const one=api.cues(style,1);
        assert.equal(one.filter(e=>e[1]==='shell').length,1);
        assert.equal(api.cues(style,0).filter(e=>e[1]==='shell').length,0);
      }
    }
  });
}

test('grounded distance, terrain variants and weapon foley are deterministic',()=>{
  const {api}=program('www');
  const track={x:0,z:0,distance:0},p=api.profile('hawk',true),smg=api.profile('needle',true);
  assert.equal(api.step(track,.2,0,true,0),false);
  assert.equal(api.step(track,.64,0,true,0),true);
  assert.equal(api.step(track,1,0,false,1),false);
  assert.equal(track.distance,0);
  assert.equal(api.step(track,40,0,true,1),false);
  assert.equal(api.surface('steel_wall'),'metal');
  assert.equal(api.surface('wood'),'wood');
  assert.equal(api.surface('grass'),'soft');
  assert.equal(api.surface('asphalt'),'hard');
  const rate=12000,out=new Float32Array(840),extra=new Float32Array(out.length);
  api.samples(out,rate,'seat',p.tone*p.brightness,0);
  api.samples(extra,rate,'seat',smg.tone*smg.brightness,0);
  assert.ok(out.every(Number.isFinite));
  assert.ok(Math.max(...out)>.03);
  assert.notDeepEqual(out,extra);
});

test('LAN tracer follows the rendered elevated muzzle and preserves the authoritative endpoint',()=>{
  const lab=armature('www',{createCanvas});
  const {context,html,THREE}=lab, gun=new THREE.Group(), parent=new THREE.Group(), flash=new THREE.Mesh();
  const {api}=program('www');
  parent.position.set(1,5,4);parent.rotation.y=.42;
  parent.add(gun);parent.updateMatrixWorld(true);
  gun.position.set(.2,1.4,-.38);
  const muzzle=[0,.02,-.65],hit=[5,4.8,-19],seen=[];
  Object.assign(context,{pcArsenal:k=>api.profile(k,true), tvA:new THREE.Vector3(),tvB:new THREE.Vector3(),
    effects:[], FINISHES:[{}],FLASH_M:flash.material, WORLD_WEAPON_META:{stinger:{muzzle},carbine:{muzzle}},
    P:{x:0,z:0},weaponFinishList:()=>[{}],shotPan:()=>0,playWeaponShotAudio:()=>{},
    addTracer:(a,b,c,t)=>seen.push({origin:a.clone(),endpoint:b.toArray(),ttl:t})});
  const actor={worldGun:gun,worldKey:'stinger',alive:true,x:1,y:5,z:4,flash};
  context.MP.puppets[7]=actor;
  vm.runInContext(slice(html,'function mpFx(','function mpHitConfirm('),context);
  context.mpFx({id:7,w:'stinger',e:hit});
  assert.equal(seen.length,1);
  assert.deepEqual(seen[0].endpoint,hit);
  assert.ok(seen[0].origin.distanceTo(gun.localToWorld(new THREE.Vector3().fromArray(muzzle)))<1e-7);
  actor.worldKey='carbine';
  context.mpFx({id:7,w:'carbine',e:hit});
  assert.equal(seen[1].ttl,.05);
  assert.deepEqual(seen[1].endpoint,hit);
  assert.ok(seen[1].origin.y<2.1);
});

test('ROOK117 retains original world geometry and puts only authored magazine indices in the moving range',()=>{
  const {context,THREE,read}=armature('www',{createCanvas});
  vm.runInContext(read('rook117/rook117-model.js'),context);
  const create=context.SightlineRook117Asset.worldGeometry;
  const stock=create(THREE), candidate=create(THREE,true);
  assert.equal(stock.index.count,candidate.index.count);
  assert.equal(stock.attributes.position.count,candidate.attributes.position.count);
  assert.deepEqual(stock.boundingBox.min.toArray(),candidate.boundingBox.min.toArray());
  assert.deepEqual(stock.boundingBox.max.toArray(),candidate.boundingBox.max.toArray());
  const moved=candidate.userData.magazineRange, vertex=moved.offset/3;
  assert.ok(vertex>0&&vertex<candidate.attributes.position.count);
  assert.ok(candidate.userData.magAnchor.every(Number.isFinite));
  assert.ok(candidate.index.array.slice(0,moved.bodyIndices).every(i=>i<vertex));
  assert.ok(candidate.index.array.slice(moved.bodyIndices).every(i=>i>=vertex));
});

test('mechanism poses have distinct extraction axes and return to the authored seat',()=>{
  const {api,styles}=program('www'), choices=['hawk','needle','stinger','longbow','mistral','forge','cyclone'];
  const paths=choices.map(key=>{
    const p=api.profile(key,true), style=styles[key];
    const extraction=api.magazine(style,p,style.drop+.11,{});
    const seated=api.magazine(style,p,style.seat[1],{});
    assert.ok(Math.hypot(seated.x,seated.y,seated.z,seated.pitch,seated.roll)<1e-7,key);
    return [extraction.x,extraction.y,extraction.z,extraction.pitch,extraction.roll].map(x=>x.toFixed(3)).join(',');
  });
  assert.equal(new Set(paths).size,choices.length);
  const swings=['knife','shiv','machete','cleaver'].map(key=>api.blade(key,.42,false,1,{}));
  assert.equal(new Set(swings.map(JSON.stringify)).size,4);
  assert.ok(Object.values(api.blade('knife',1,false,1,{})).every(v=>v===0));
});

test('first-person contact tracks the recolored operator glove while the wrist rolls',()=>{
  const {context,html,THREE}=armature('www',{createCanvas});
  context.WORLD_ARM_OFFSET=new THREE.Vector3();
  vm.runInContext(slice(html,'function pcPartAnchor(','function pcViewReload('),context);
  const model=new THREE.Group(),support=new THREE.Group();
  const material=new THREE.MeshBasicMaterial();
  material.userData.sightlineFPArmPart='glove';
  const glove=new THREE.Mesh(new THREE.BoxGeometry(.05,.04,.06),material);
  glove.position.set(-.04,-.08,-.27);support.add(glove);model.add(support);
  model.position.set(.2,-.12,-.4);model.rotation.set(.08,.13,.2);
  model.userData.left=support;
  const rig=context.pcViewRig(model),target=new THREE.Vector3(-.04,-.21,-.08);
  assert.ok(rig.palm.distanceTo(glove.position)<1e-7);
  context.pcHandTo(rig,target.x,target.y,target.z,1,.35);
  assert.ok(model.worldToLocal(glove.getWorldPosition(new THREE.Vector3())).distanceTo(target)<1e-7);
});
