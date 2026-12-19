'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

function load(tree, boxes) {
  const page = fs.readFileSync(path.join(__dirname, '../AndroidProject/app/src/main/assets', tree, 'index.html'), 'utf8');
  const start = page.indexOf('function resolve(pos, r, feetY, diag)');
  const end = page.indexOf('function insideBox(', start);
  assert.ok(start > 0 && end > start, tree);
  const context = {Math, BOXES: boxes, PR: .4, AREA:{x0:-100,x1:100,z0:-100,z1:100}};
  vm.runInNewContext(page.slice(start,end),context);
  return context;
}

// Independent narrow phase. Deliberately visit every box in authored order,
// including boxes that become relevant only after an earlier displacement.
function fullScan(boxes,x,z,y,r) {
  let floor = 0, ceiling = Infinity;
  const pos = {x,z};
  const clamp = (n,a,b)=>n<a?a:n>b?b:n;
  for (const b of boxes) {
    const dx = x-clamp(x,b.minx,b.maxx), dz = z-clamp(z,b.minz,b.maxz);
    const d2 = dx*dx + dz*dz;
    if (b.walkable !== false && b.top <= y+.35 && d2 < (.4+.06)**2) floor = Math.max(floor,b.top);
    if (b.bottom > y+.1 && d2 < .4**2) ceiling = Math.min(ceiling,b.bottom);
    if (b.top <= y+.35 || b.bottom >= y+1.8) continue;
    const vx = pos.x-clamp(pos.x,b.minx,b.maxx), vz = pos.z-clamp(pos.z,b.minz,b.maxz);
    const length2 = vx*vx + vz*vz;
    if (length2 >= r*r) continue;
    if (length2 > 1e-8) {
      const length = Math.sqrt(length2);
      pos.x += vx/length * (r-length);
      pos.z += vz/length * (r-length);
    } else {
      const sides = [pos.x-b.minx,b.maxx-pos.x,pos.z-b.minz,b.maxz-pos.z];
      switch (sides.indexOf(Math.min(...sides))) {
        case 0: pos.x=b.minx-r; break;
        case 1: pos.x=b.maxx+r; break;
        case 2: pos.z=b.minz-r; break;
        case 3: pos.z=b.maxz+r; break;
      }
    }
  }
  pos.x=clamp(pos.x,-100+r,100-r);
  pos.z=clamp(pos.z,-100+r,100-r);
  return {pos,floor,ceiling};
}

test('broadphase preserves ordered collision, floor and ceiling results',()=>{
  let seed=147;
  const rnd=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32);
  const boxes=Array.from({length:300},()=>{
    const x=rnd()*140-70,z=rnd()*140-70;
    return {minx:x,maxx:x+.1+rnd()*8,minz:z,maxz:z+.1+rnd()*8,bottom:rnd()<.25?1+rnd()*3:0,top:1+rnd()*8};
  });
  boxes.push({minx:0,maxx:2,minz:0,maxz:2,bottom:0,top:2},{minx:2,maxx:4,minz:0,maxz:2,bottom:0,top:2});
  const pts=[[0,0,0,.4],[2,1,0,.4],[-.4,1,0,.4],[4.4,1,0,.4],[1,1,2,.4]];
  for(let i=0;i<12000;i++)pts.push([rnd()*160-80,rnd()*160-80,rnd()*7,.1+rnd()]);
  pts.push([101,-102,0,.4],[1,1,1.65,.4],[.5,1,1.6499,.4]);
  const targets=['www','phone-host'].map(tree=>load(tree,boxes));
  for(const [x,z,y,r] of pts){
    const expected=fullScan(boxes,x,z,y,r);
    for(const target of targets){
      const p={x,z};
      target.resolve(p,r,y);
      assert.deepEqual(p,expected.pos);
      assert.equal(target.groundAt(x,z,y),expected.floor);
      assert.equal(target.ceilingAt(x,z,y),expected.ceiling);
    }
  }
});
