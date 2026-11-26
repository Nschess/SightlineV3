'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');

for (const target of ['phone-host', 'www']) {
  const dir = path.resolve(__dirname, '../AndroidProject/app/src/main/assets', target);
  const page = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
  function bind(name, ctx) {
    const source = page.match(new RegExp('^function ' + name + '\\([^\\n]*?\\) *\\{[\\s\\S]*?^\\}', 'm'));
    assert.ok(source, name);
    return vm.runInNewContext('(' + source[0] + ')', ctx);
  }

  test(target + ' deployment shows the current refuge objective before its first garrison tick', () => {
    const THREE = require(path.join(dir,'three.min.js'));
    const ref = {name:'Ridgewatch Fort'};
    const ctx = {THREE, R:{royale:false}, ADVINF:{aliveCount:0}, ADVOUT:{origins:[]}, ADV:{},
      CURMAP:{advRefuges:[ref]}, REF:{i:0}, refList:()=>[ref], FF:{d:[50]}, NAV:{nodes:[{x:0,y:0,z:0}]},
      scene:new THREE.Scene(), el:{hud:{appendChild(){}}}, document:{createElement:()=>({style:{},setAttribute(){},textContent:''})},
      initCastleSoldierRecords(){}, outbreakEnabled:()=>true, invasionResetActors(){}, invasionLoad(){}, ffUpdate(){}, refMoveBeacon(){}};
    const start = bind('advStart',ctx);
    start();
    assert.equal(ctx.ADV.hud.hidden,false);
    assert.match(ctx.ADV.hud.textContent,/RIDGEWATCH FORT/i);
    ctx.ADV.hud.textContent = 'last session';
    start();
    assert.match(ctx.ADV.hud.textContent,/RIDGEWATCH FORT/i);
  });

  test(target + ' restore tries the valid IndexedDB ledger after unreadable local storage', () => {
    for (const denied of [false,true]) {
      const map = 'ashen_kingdom';
      const ctx = {CURMAP:{id:map}, R:{adv:true,mode:'outbreak'}, ADVOUT:{ready:false},
        ADVINF:{dbPack:{v:1,map,elapsed:42,records:[]}}, invasionTargets:()=>[], invasionSites:()=>[],
        outbreakEnabled:()=>true, outbreakReset:()=>true,
        localStorage:{getItem(){if(denied) throw Error('denied');return '{';}}};
      ctx.invasionApplyPack = bind('invasionApplyPack',ctx);
      bind('invasionLoad',ctx)();
      assert.equal(ctx.ADVINF.loadFailed,false);
      assert.equal(ctx.ADVINF.elapsed,42);
      // Neither unreadable source authorizes saving over both copies.
      ctx.ADVINF.loadedMap=''; ctx.ADVINF.dbPack=null;
      bind('invasionLoad',ctx)();
      assert.equal(ctx.ADVINF.loadFailed,true);
    }
  });

  test(target + ' save retains retry state after unavailable or aborted storage writes', () => {
    const map='ashen_kingdom';
    let available=false, tx;
    const ctx={R:{adv:true,mode:'outbreak'}, CURMAP:{id:map}, ADVOUT:{ready:true},
      ADVINF:{dirty:true,activeIds:[],records:[],added:0,elapsed:10,growthProgress:0,loadedMap:map,
        db:{transaction(){if(!available)throw Error('closed');return tx={objectStore:()=>({put(){}})};}}},
      outbreakEnabled:()=>true, outbreakArmySyncLogical(){},outbreakPack:()=>({}),kingdomGarrisonRefs:()=>[],
      SightlineCastleSoldierState:{snapshot:()=>({records:[{}]})}, localStorage:{setItem(){throw Error('quota');}}};
    const save=bind('invasionPersist',ctx);
    assert.equal(save(true),false);
    assert.equal(ctx.ADVINF.dirty,true);
    available=true;
    assert.equal(save(true),true);
    tx.onabort();
    assert.equal(ctx.ADVINF.dirty,true);
    assert.ok(ctx.ADVINF.saveError);
    assert.equal(save(true),true);
    // A newer simulation tick is still dirty when an older transaction commits.
    ctx.ADVINF.dirty=true;
    tx.oncomplete();
    assert.equal(ctx.ADVINF.saveError,'');
    assert.equal(ctx.ADVINF.dirty,true);
  });
}
