'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const test = require('node:test');
const {labFor, actors} = require('./professional-handling.test.cjs');

test('operators keep a steadier upper body in a fast strafe while retaining forward sprint lean', async () => {
  const root = process.env.SIGHTLINE_TEST_ROOT || path.resolve(__dirname, '..');
  const lab = await labFor(root, 'phone-host');
  const {context, THREE} = lab;
  const operators = actors(lab, Array.from(context.OPS, op => op.id));
  const pelvis = new THREE.Vector3();
  const chest = new THREE.Vector3();
  const dt = 1/60;
  const radToDeg = 180/Math.PI;
  assert.equal(operators.length,10);

  for (const [vx,vz] of [[4.78,0],[0,-5]]) {
    let x=0,z=0,t=1000;
    const pitches = operators.map(() => []);
    const leans = operators.map(() => []);
    for (let i=0;i<100;i++) {
      const a = {x,y:0,z,yaw:0,pitch:0,cr:0,pr:0,rl:0,al:true,t};
      x+=vx*dt; z+=vz*dt; t+=dt*1000;
      for (const [j,u] of operators.entries()) {
        u.buf=[a,{...a,x,z,t}];
        context.mpPuppetStep(u,dt,t);
        if(i<40)continue;
        u.riptideVisual.bones[0].getWorldPosition(pelvis);
        u.riptideVisual.bones[2].getWorldPosition(chest);
        pitches[j].push(Math.atan2(pelvis.z-chest.z,chest.y-pelvis.y)*radToDeg);
        leans[j].push(Math.atan2(chest.x-pelvis.x,chest.y-pelvis.y)*radToDeg);
      }
    }
    for (const [j,u] of operators.entries()) {
      const mean=pitches[j].reduce((sum,val)=>sum+val,0)/pitches[j].length;
      const span=Math.max(...leans[j])-Math.min(...leans[j]);
      if (vx) {
        assert.ok(Math.abs(mean)<5, u.op.name+' retains sprint pitch in a lateral strafe: '+mean);
        assert.ok(span<1.7, u.op.name+' lateral sway: '+span);
      } else {
        assert.ok(mean>2 && mean<10, u.op.name+' forward sprint pitch: '+mean);
      }
    }
  }
});
