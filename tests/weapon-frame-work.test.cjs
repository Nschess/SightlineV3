'use strict';
// Real frame branches and r128 matrix propagation, without a browser or GPU.
const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const {armature,slice}=require('./riptide-integration-harness.cjs');
const {createCanvas,useActualCarbine}=require('./riptide-carbine-fixture.cjs');

for(const tree of ['www','phone-host']){
  const lab=armature(tree,{createCanvas}), {html,context:c,THREE:T}=lab;
  test(tree+' waits for the roster, then samples each callback and poses only admitted frames',()=>{
    const prefix=slice(html,'function menuFrameCap(', 'function resetFpsWindow(')
      +slice(html,'function frame(now)','  lastRender = now;')+'}';
    for(const [hz,limit,count] of [[120,30,30],[120,60,60],[60,60,60],[30,60,30]]){
      let scheduled=0,samples=0,updates=0,active;
      const lobby={state:'idle',G:{fpsCap:limit},rafCount:300,rafHzBest:hz,
        operatorRosterState:'loading',window:{SightlineBoot:{pending:true}},
        requestAnimationFrame(){scheduled++},sampleRafCadence(){samples++},fpsWasPlaying:false,
        resetFpsWindow(){},menuOpen:()=>true,updateLobbyPreviewForFrame(a){active=a;updates++}};
      vm.runInNewContext(prefix,lobby);
      lobby.frame(900);
      assert.deepEqual([scheduled,samples,updates],[1,0,0],'keep the loop alive behind the startup screen');
      lobby.operatorRosterState='ready';
      // The cover stays up until the first bound scene is actually submitted.
      lobby.frame(1000);
      assert.deepEqual([scheduled,samples,updates,active],[2,1,1,true]);
      lobby.window.SightlineBoot.pending=false;
      for(let i=1;i<hz;i++)lobby.frame(1000+i*1000/hz);
      assert.deepEqual([samples,updates,active],[hz,count,true]);
      lobby.state='live';
      lobby.frame(2000);
      assert.equal(active,false);
    }
  });

  test(tree+' keeps one live motion preference for the current preview',()=>{
    const motion={matches:false}, g=new T.Group();
    let requests=0;
    const lobby={menuOpen:()=>true,menuTab:'home',CURMAP:{id:'yard'},ME:{id:'a'},
      LOBBY_PREVIEW:{g,baseY:.08,baseYaw:Math.PI},LOBBY_PREVIEW_KEY:'a|yard|carbine',
      window:{matchMedia(){requests++;return motion}},performance:{now:()=>1000},rivetRuntime:null};
    vm.runInNewContext(slice(html,'function lobbyPreviewUpdate(', 'function updateLobbyPreviewForFrame('),lobby);
    lobby.lobbyPreviewUpdate(true);
    assert.notEqual(g.rotation.y,Math.PI);
    motion.matches=true;
    lobby.lobbyPreviewUpdate(true);
    assert.equal(requests,1);
    assert.equal(g.rotation.y,Math.PI);
    lobby.lobbyPreviewUpdate(false);
    assert.equal(g.visible,false);
  });

  test(tree+' skips hidden first-person descendants only during scene submission',()=>{
    useActualCarbine(lab);
    const camera=c.camera=new T.PerspectiveCamera(), scene=new T.Scene();
    scene.add(camera);
    const gun=c.buildGun('carbine'), other=c.buildGun('carbine');
    const child=gun.children[0];
    let visits=0;
    const original=child.updateMatrixWorld;
    child.updateMatrixWorld=function(force){visits++;original.call(this,force)};
    const submit=new vm.Script(slice(html,'  camera.submittingPlayerScene = true;', '  frameStats.renderCpuMs ='));
    Object.assign(c,{scene,renderer:{render(s){s.updateMatrixWorld(true)}},p0Frame:null,capture:null,
      showingProp:false,botVisuals:false,advArmyRender:false});
    other.visible=true;
    submit.runInContext(c);
    assert.equal(visits,0);
    camera.position.x=4;
    camera.updateMatrixWorld(true);
    assert.equal(visits,1,'explicit query while hidden');
    other.visible=false;
    gun.visible=true;
    camera.rotation.y=1;
    submit.runInContext(c);
    assert.equal(visits,2);
    const active=child.matrixWorld.clone();
    scene.updateMatrixWorld(true);
    assert.ok(child.matrixWorld.equals(active),'fresh transform on equip');
    gun.visible=false;
    scene.add(gun);
    submit.runInContext(c);
    assert.equal(visits,4,'world models update normally');
    camera.add(gun);
    c.renderer.render=()=>{throw Error('test fault')};
    assert.throws(()=>submit.runInContext(c),/test fault/);
    camera.updateMatrixWorld(true);
    assert.equal(visits,5,'render failure restored query behavior');
  });
}
