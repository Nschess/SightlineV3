'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {currentRig, importReview} = require('../../tools/review-riptide-glb.cjs');
const contract = require('../riptide-blender-starter/rig/riptide-bind-contract.json');

function verify(directory) {
  const liveRig = currentRig();
  for (const [name, pivot] of Object.entries(contract.parts)) {
    assert.deepEqual(liveRig.parts[name], pivot, name + ' frozen pivot');
  }
  for (const side of ['left', 'right']) {
    for (const key of ['offset', 'direction', 'lateral', 'normal']) {
      assert.deepEqual(Array.from(liveRig.grip[side][key]), contract.grip[side][key], side + ' ' + key);
    }
  }
  const result = importReview(fs.readFileSync(path.join(directory, 'riptide.glb')), liveRig);
  assert.deepEqual(result.image.bytes, fs.readFileSync(path.join(directory, 'riptide-atlas.png')));
  return verifyGeometry(result,liveRig);
}

function verifyGeometry(result,liveRig) {
  assert.ok(result.report.triangles <= 11000, 'triangle budget');
  const minimum = [Infinity, Infinity, Infinity], maximum = minimum.map(() => -Infinity);
  const parts = [];
  for (const mesh of result.group.children) {
    const {position, normal, uv} = mesh.geometry.attributes;
    const indices = mesh.geometry.index.array;
    const xyz = i => [position.getX(i), position.getY(i), position.getZ(i)];
    const anchor = liveRig.parts[mesh.name];
    let gripDistance = Infinity;
    for (let i = 0; i < position.count; i++) {
      const v = xyz(i);
      for (let k = 0; k < 3; k++) {
        const world = v[k] * liveRig.scale[k] + anchor[k];
        minimum[k] = Math.min(minimum[k], world);
        maximum[k] = Math.max(maximum[k], world);
      }
      if (mesh.name.endsWith('arm')) {
        const hand = liveRig.grip[mesh.name.split(' ')[0].toLowerCase()].offset;
        gripDistance = Math.min(gripDistance, Math.hypot(...v.map((x,k) => (x-hand[k])*liveRig.scale[k])));
      }
      assert.ok(Math.abs(Math.hypot(normal.getX(i),normal.getY(i),normal.getZ(i))-1)<1e-5,'unit normal');
      assert.ok([uv.getX(i),uv.getY(i)].every(x => x>=0 && x<=1),'UV outside atlas');
    }
    let minimumTwiceArea = Infinity;
    for (let i=0; i<indices.length; i+=3) {
      const a=xyz(indices[i]), b=xyz(indices[i+1]), c=xyz(indices[i+2]);
      const u=b.map((x,k)=>(x-a[k])*liveRig.scale[k]), v=c.map((x,k)=>(x-a[k])*liveRig.scale[k]);
      const cross=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];
      minimumTwiceArea=Math.min(minimumTwiceArea,Math.hypot(...cross));
      for (const vertex of [indices[i],indices[i+1],indices[i+2]]) {
        const alignment=cross[0]*normal.getX(vertex)/liveRig.scale[0]+
          cross[1]*normal.getY(vertex)/liveRig.scale[1]+cross[2]*normal.getZ(vertex)/liveRig.scale[2];
        assert.ok(alignment>0,mesh.name+' winding opposes an exported normal');
      }
    }
    assert.ok(minimumTwiceArea>0, mesh.name+' contains a degenerate exported triangle');
    if(Number.isFinite(gripDistance)) assert.ok(gripDistance<.036,mesh.name+' misses the hand anchor');
    parts.push({name:mesh.name,triangles:indices.length/3,vertices:position.count,
      ...(Number.isFinite(gripDistance)?{closestVertexToGripMm:+(gripDistance*1000).toFixed(2)}:{})});
  }
  return {sha256:result.report.sha256,minimum,maximum,parts};
}
if(require.main===module) console.log(JSON.stringify(verify(process.argv[2]),null,2));
module.exports={verify,verifyGeometry};
