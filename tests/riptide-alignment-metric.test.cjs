'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const {authorityRules, rayGrid} = require('../tools/measure-riptide-alignment.cjs');
const THREE = require('../AndroidProject/app/src/main/assets/www/three.min.js');

const server = fs.readFileSync(path.join(__dirname,'../AndroidProject/app/src/main/assets/phone-host/server.js'),'utf8');
const authority = authorityRules(server);

function fixture(shift) {
  function mesh(x,width=1) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(width,1,1),new THREE.MeshBasicMaterial());
    mesh.position.set(x,.5,0);
    mesh.updateMatrixWorld(true);
    return mesh;
  }
  const actor = {g:new THREE.Group(), buf:[{cr:0,pr:0}], op:{}, body:mesh(0),
    legs:mesh(3), legR:mesh(3), armL:mesh(3), armR:mesh(3)};
  const visible = new Map([
    ['Body',mesh(shift)],['Left leg',mesh(3)],['Right leg',mesh(3)],
    ['Left arm',mesh(3)],['Right arm',mesh(3)]
  ]);
  const context = {
    rebuildTargets() { this.targets = [actor.body,actor.legs,actor.legR,actor.armL,actor.armR]; },
    isHeadHit() { return false; }
  };
  return rayGrid({THREE,context},actor,visible,0,authority);
}

test('silhouette measures the ray intersection over the union and preserves shot samples', () => {
  const identical = fixture(0), halfOverlap = fixture(.5);
  assert.equal(identical.overlap,1);
  assert.equal(identical.shared,1600);
  assert.equal(halfOverlap.overlap,.33333);
  assert.equal(halfOverlap.shared,800);
  assert.equal(halfOverlap.legacyOnly.torso,800);
  assert.equal(halfOverlap.visualOnly.torso,800);
  assert.equal(halfOverlap.sharedRegionPairs.torso.torso,800);
  assert.equal(halfOverlap.localShotSequenceSha256,identical.localShotSequenceSha256);
  // Actual server dimensions independently give 30 horizontal by 72 vertical
  // grid cells. The meter-square visual intersects 30 by 40 of those cells.
  assert.equal(identical.lanAuthorityEnvelope.heightM,1.8);
  assert.equal(identical.lanAuthorityEnvelope.halfWidthM,.38);
  assert.equal(identical.lanAuthorityEnvelope.shared,1200);
  assert.equal(identical.lanAuthorityEnvelope.boxOnly,960);
  assert.equal(identical.lanAuthorityEnvelope.visualOnly,400);
  assert.equal(authority.bodyH(0,1),.9);
  assert.ok(Math.abs(authority.bodyH(1,1)-.504)<1e-12);
});
