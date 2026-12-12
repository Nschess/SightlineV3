'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const {cameraFixture} = require('./mobile-camera-fixture.cjs');

const step = [.016,.05,.033,.011,.067,.022];
const close = (actual,expected,epsilon=1e-8) =>
  assert.ok(Math.abs(actual-expected)<=epsilon,`${actual} != ${expected} within ${epsilon}`);

for (const tree of ['www','phone-host']) test(`${tree} mobile projection, settings and settled ADS use the real gameplay camera`, async () => {
  const storage = new Map();
  const {game:g,context:c,lookup,faults} = await cameraFixture(tree,storage);
  const {camera,stage} = g, T = c.THREE;
  assert.equal(g.rosterState,'ready');
  assert.deepEqual(faults,[]);
  assert.equal(g.fov,72);
  assert.equal(g.fovSetting.l,'Vertical field of view');
  assert.equal(g.fovSetting.min,50);
  assert.equal(g.fovSetting.max,100);

  stage.clientWidth=780; stage.clientHeight=360;
  c.innerWidth=960; c.innerHeight=540; c.devicePixelRatio=3;
  let ratio, surface;
  g.renderer.setPixelRatio = value => { ratio=value; };
  g.renderer.setSize = (...args) => { surface=args; };
  g.resize();
  assert.deepEqual(surface,[780,360,false]);
  close(camera.aspect,13/6);
  const projection = camera.projectionMatrix.elements.slice();
  const originalRatio=ratio;
  c.devicePixelRatio=1;
  g.resize();
  assert.ok(ratio<originalRatio);
  assert.deepEqual(camera.projectionMatrix.elements,projection);

  g.view(-21,33,0);
  function axis() {
    camera.updateMatrixWorld(true);
    const point=camera.position.clone().addScaledVector(camera.getWorldDirection(new T.Vector3()),10);
    const center=point.project(camera);
    close(center.x,0); close(center.y,0);
  }
  function settle() { for(let i=0;i<54;i++)g.updatePlayer(step[i%step.length]); }
  function drag(aimed) {
    g.aim(aimed,'carbine'); settle();
    const before=camera.rotation.y;
    const zone=lookup('#tz-look'),touch={identifier:7,clientX:100,clientY:120};
    const event={changedTouches:[touch],preventDefault(){}};
    zone.emit('touchstart',event);
    touch.clientX+=10;
    zone.emit('touchmove',event);
    zone.emit('touchend',event);
    g.updatePlayer(0);
    return before-camera.rotation.y;
  }
  for (const fov of [50,55,60,72]) {
    g.setVal('S','fov',fov,true);
    g.loadCtl();
    assert.equal(g.fov,fov);
    g.aim(false,'carbine'); settle();
    close(camera.fov,fov,.015);
    const e=camera.projectionMatrix.elements;
    close(e[5],1/Math.tan(camera.fov*Math.PI/360));
    close(e[5]/e[0],13/6);
    axis();
    assert.equal(g.weapon.parent,camera);
    assert.equal(g.weapon.visible,true);
    for (const gun of ['pistol','carbine','longbow']) {
      const aim = g.aim(true,gun); settle();
      if(gun==='pistol')assert.equal(aim,58);
      close(camera.fov,Math.min(fov,aim),.018);
      axis();
      g.aim(false,gun); settle();
      close(camera.fov,fov,.015);
    }
    close(drag(false),.06);
    close(drag(true),.042);
    g.view(-21,33,0);
  }
  g.view(-21,33,0);
  for (const [stance,expected] of [['stand',1.65],['crouch',1.15],['prone',.45],['stand',1.65]]) {
    g.stance(stance); settle();
    close(camera.position.y,expected,.001);
    axis();
  }
  storage.set('sightline.controls.v2','{"opts":{"fov":1e999,"adsSens":0.8}}');
  g.loadCtl();
  assert.equal(g.fov,72);
  assert.deepEqual(faults,[]);
});
