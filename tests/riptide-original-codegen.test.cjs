'use strict';

const assert = require('node:assert/strict');
const {createHash} = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const {createAsset} = require('../art-production/riptide-stylized/build.cjs');
const {createUniform} = require('../art-production/rivet-skeletal-review/build-individual-uniform.cjs');
const {buildNativeUniform} = require('../art-production/rivet-skeletal-review/build-military-roster.cjs');
const {currentRig, importReview} = require('../tools/review-riptide-glb.cjs');

const root = path.resolve(__dirname, '..');
const frozenSha256 = 'da546c34f4880b659e049f3afcbfce7c207dca8850535126d7667d55f4c8e0bf';
const deployed = fs.readFileSync(path.join(root, 'AndroidProject/app/src/main/assets/www/riptide-stylized.glb'));

test('approved Riptide authoring workflow deterministically rebuilds the frozen five-part GLB', () => {
  const generated = createAsset();
  const sha = bytes => createHash('sha256').update(bytes).digest('hex');
  assert.equal(sha(generated.bytes), frozenSha256, 'authoring scripts must reproduce the approved geometry byte-for-byte');
  const r11 = createUniform(generated.bytes,'riptide',frozenSha256);
  const r12 = buildNativeUniform(r11.bytes,'riptide');
  assert.deepEqual(r12, deployed, 'deployed asset follows the deterministic R12 uniform');
  assert.equal(generated.image.readUInt32BE(16), 256);
  assert.equal(generated.image.readUInt32BE(20), 128);

  const imported = importReview(generated.bytes, currentRig());
  assert.deepEqual(imported.report.parts, ['Body', 'Left leg', 'Right leg', 'Left arm', 'Right arm']);
  assert.equal(imported.report.triangles, 9793);
  assert.equal(imported.report.vertices, 12310);
  assert.equal(imported.report.geometryBytes, 452678);
  assert.equal(imported.report.drawSubmissionsForOneOpaquePass, 5);
  assert.deepEqual(imported.image.bytes, generated.image);
});
