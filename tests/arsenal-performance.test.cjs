'use strict';
// Exercise the shipping branches without a DOM, GPU, server or physical input.
const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const {slice} = require('./riptide-integration-harness.cjs');

for (const tree of ['www', 'phone-host']) {
  const dir = path.join(__dirname, '../AndroidProject/app/src/main/assets', tree);
  const html = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');

  test(tree+' admits 75 Hz when requested and keeps 30, 60 and menu behavior', () => {
    assert.ok(html.includes("[75, '75']"));
    const c = {};
    vm.runInNewContext(slice(html,'function menuFrameCap(', 'function resetFpsWindow('), c);
    for (const [hz,target,expected] of [[75,75,75],[60,75,60],[120,60,60],[120,30,30],[60,60,60]]) {
      const cap = c.effectiveRenderCap(target,hz,30);
      let n = 0;
      for (let i=0;i<hz;i++) if (c.renderCapAllows(1000+i*1000/hz,cap)) n++;
      assert.equal(n,expected);
    }
    assert.equal(c.menuFrameCap(75),60);
    assert.equal(c.menuFrameCap(30),30);
  });

  test(tree+' keeps the first hidden winner, visible fallback, occupancy and RNG stream', () => {
    const nodes = [18,25,26,21,27,30].map(x=>({x,y:0,z:0}));
    const c = {P:{alive:true,x:0,y:0,z:0}, mates:[{alive:true,x:1,y:0,z:0}],
      bots:[],NAV:{nodes},FF:{d:nodes.map(p=>p.x)}, Math:Object.create(Math)};
    vm.runInNewContext(slice(html,'function zSpot()', 'function scheduleSoloInfectedPlayerRespawn('), c);
    function pick(hidden, expected) {
      let calls=0,rays=0;
      c.Math.random = () => ((calls++ % nodes.length)+.5)/nodes.length;
      c.losClear = (x,y,z,x1) => { rays++; return !hidden.includes(x1); };
      assert.equal(c.zSpot()?.x,expected);
      assert.equal(calls,120);
      return rays;
    }
    assert.equal(pick([],26),120);
    assert.ok(pick([25,27],25)<120);
    assert.ok(pick([26],26)<10);
    c.bots=[{alive:true,zombie:true,x:26,y:0,z:0}];
    pick([25,26,27],18);
    c.FF.d.fill(Infinity);
    assert.equal(pick([],undefined),0);
    c.FF.d=null;
    assert.equal(c.zSpot(),null);
  });

  test(tree+' queues a single offline deployment and drops superseded work', () => {
    const prepare = slice(html,'var prewarmQ =', 'function showBuy()');
    const gate = slice(html,'function beginRound()', '  var ob = R.mode')+'deploy();}';
    for(const mode of ['outbreak','infection']) {
      const tasks=[],cooked=[],built=[];
      let starts=0,tm=0;
      const actor={id:'z1',zombie:true,ztype:'walker'};
      const c = {state:'buy',MP:{on:false},R:{mode},ROSTER:{blue:[{id:'ally'}]},ME:{team:'blue'},
        ZOPS:{sprinter:[{id:'z2',zombie:true,ztype:'sprinter'}],walker:[actor,actor]},
        allZOps:()=>[actor,actor,{id:'brute'}],BAKED:{},THREE:{},performance:{now:()=>tm},
        audio(){},showMsg(){},deploy(){starts++;c.state='live';},
        visualModelFault(kind,id,err){throw err;},setTimeout(fn){tasks.push(fn);},
        bakeOp(op){assert.equal(c.state,'buy');built.push(op.id);tm+=19;return c.BAKED[op.id]=op;},
        rivetRuntime:{cookHollowed(t,tpl,type){cooked.push([tpl.id,type]);}}};
      vm.runInNewContext(prepare+gate,c);
      c.prewarmBakes(); c.beginRound();
      c.prewarmBakes(); c.beginRound(); c.beginRound();
      tasks.shift()();
      assert.deepEqual(built,[]);
      assert.equal(starts,0);
      while(tasks.length) tasks.shift()();
      assert.equal(starts,1);
      assert.deepEqual(built,mode==='infection'?['z2','z1','ally']:['z1','brute','ally']);
      assert.deepEqual(cooked,mode==='outbreak'?[['z1','walker']]:[]);
      c.state='buy'; c.prewarmBakes(); c.beginRound();
      assert.equal(starts,2,'cached deploy stays immediate');
      c.BAKED={}; c.state='buy'; c.prewarmBakes(); c.beginRound();
      c.state='idle'; while(tasks.length) tasks.shift()();
      assert.equal(starts,2);
      c.state='buy';c.MP.on=true;c.prewarmQ=[actor];c.beginRound();
      assert.equal(starts,3,'the local gate cannot delay the network path');
    }
  });
}

// Compare the indexed corners in chassis coordinates before and after batching.
// The same material objects must drive every triangle, including Factory tint.
for (const tree of ['www','phone-host']) {
  const {armature} = require('./riptide-integration-harness.cjs');
  const {createCanvas,useActualCarbine} = require('./riptide-carbine-fixture.cjs');
  const lab=armature(tree,{createCanvas}), {context:c, THREE:T}=lab;
  useActualCarbine(lab);
  for (const key of ['stinger','aurora']) test(tree+' '+key+' trim preserves materials, ordered corners and moving parts',()=>{
    const batch=c.batchPlayerTrim;
    let saved;
    function capture(group){
      const result=new Map();
      for(const part of group.children) {
        if(!part.isMesh || (part.name && part.name!=='fixed-chassis-trim') || !part.frustumCulled) continue;
        if(!result.has(part.material))result.set(part.material,[]);
        const out=result.get(part.material),geo=part.geometry,a=geo.attributes;
        part.updateMatrix();
        const normal=new T.Matrix3().getNormalMatrix(part.matrix),v=new T.Vector3();
        for(let i=0;i<(geo.index||a.position).count;i++){
          const k=geo.index?geo.index.getX(i):i;
          v.fromBufferAttribute(a.position,k).applyMatrix4(part.matrix);
          out.push(v.x,v.y,v.z);
          v.fromBufferAttribute(a.normal,k).applyNormalMatrix(normal);
          out.push(v.x,v.y,v.z,a.uv.getX(k),a.uv.getY(k));
        }
      }
      return result;
    }
    c.batchPlayerTrim=root=>{
      const before=capture(root), count=root.children.length;
      const keep=root.children.filter(o=>o.name||!o.frustumCulled);
      batch(root);
      const after=capture(root);
      assert.equal(before.size,after.size);
      for(const [material,values] of before){
        const merged=after.get(material);
        assert.equal(merged.length,values.length);
        assert.ok(values.every((value,i)=>Math.abs(value-merged[i])<1e-6));
      }
      assert.ok(keep.every(o=>o.parent===root));
      saved=count-root.children.length;
    };
    const model=c.buildVariant(key,false);
    assert.ok(model.userData.fieldArm && model.userData.mag);
    assert.ok(saved>0);
    const world=c.buildWorldSourceWeapon(key);
    assert.equal(world.getObjectByName('fixed-chassis-trim'),undefined);
    c.batchPlayerTrim=batch;
  });
}
