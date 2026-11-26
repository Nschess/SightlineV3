'use strict';

// Orthographic ray samples of the actual staged game pose. These are neither
// server ballistic traces nor a replacement for animated visual acceptance.
const assert = require('node:assert/strict');
const {execFileSync} = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const {createHash} = require('node:crypto');
const {
  approvedSha256, armature, assetParts, fromAsset, loadRuntime, poseActor, poseSamples, slice
} = require('../tests/riptide-integration-harness.cjs');
const {encodePng} = require('./render-riptide-glb-review.cjs');

const viewpoints = [
  ['front', 0], ['front-right', 45], ['right', 90], ['rear-right', 135],
  ['rear', 180], ['rear-left', 225], ['left', 270], ['front-left', 315]
];
const regions = ['head', 'torso', 'arms', 'legs'];
const bakeQuality = {desktop: .85, mobile: .55, 'mobile-low': .35};
const revisions = {
  build21: '5d7e1fd24d291ab1c01bc4ebe3098d71832c0ab8',
  previous: '616abae57b92255dec55544d6f125d863b4a6ed2',
  current: '8cd5af8c5f22b920652de713fc4e27d0a1b1b6d1'
};
const candidates = ['stock', ...Object.keys(revisions), 'corrected'];
// The original eight checkpoints used an isolated prone flag. The local
// player sender actually holds crouch while prone, yielding both flags.
const alignmentPoses = {...poseSamples, 'prone-live': {cr:1,pr:1}};
const grid = {horizontal: [-1.25, 1.25], vertical: [-.5, 2.1], step: .025, setback: 4};
const emptyCounts = () => Object.fromEntries(regions.map(name => [name, 0]));
const fraction = (numerator, denominator) => denominator ? +(numerator / denominator).toFixed(5) : null;
const assetRoot = 'AndroidProject/app/src/main/assets';
const serverFile = 'phone-host/server.js';
const palette = {
  background: [19, 28, 43], matching: [120, 159, 156], region: [201, 142, 221],
  volume: [247, 161, 85], visible: [60, 214, 237]
};

function revisionReader(revision) {
  const cache = new Map();
  return file => {
    if (!cache.has(file)) {
      const name = assetRoot + '/' + file;
      cache.set(file, revision ? execFileSync('git',['show',revision+':'+name],{encoding:'utf8',maxBuffer:4e6}) :
        fs.readFileSync(name,'utf8'));
    }
    return cache.get(file);
  };
}

function authorityRules(server) {
  const shape = server.match(/HALF_W = ([\d.]+), BODY_H = ([\d.]+);/);
  const region = server.match(/const head = hit.rel > ([\d.]+), leg = hit.rel < ([\d.]+);/);
  assert.ok(shape && region, 'server hit envelope or region boundaries changed');
  const halfWidth = +shape[1], bodyHeight = +shape[2], headAbove = +region[1], legsBelow = +region[2];
  // Only evaluate these pure source functions. Never start the host or open a
  // connection from a geometry measurement.
  const rules = vm.runInNewContext(
    slice(server, 'function bodyH(', 'function posAt(') +
    '\n({halfWidth:HALF_W,headAbove,legsBelow,bodyH,rayAabb})',
    {HALF_W: halfWidth, BODY_H: bodyHeight, headAbove, legsBelow}
  );
  return {...rules, sourceSha256:createHash('sha256').update(server).digest('hex')};
}

function stockParts(actor) {
  const meshes = new Map([
    ['Body',actor.body], ['Left leg',actor.legs], ['Right leg',actor.legR],
    ['Left arm',actor.armL], ['Right arm',actor.armR]
  ]);
  // The stock operator also draws hands whose geometry has never been shot
  // separately. Count them in visible coverage, outside the five hit parts.
  for (const [side, arm] of [['Left', actor.armL], ['Right', actor.armR]]) {
    let next = 0;
    for (const child of arm.children) child.traverseVisible(object => {
      if (object.isMesh) meshes.set(side + ' hand ' + next++, object);
    });
  }
  return meshes;
}

function posedMeshes(THREE, parts) {
  return new Map([...parts].map(([label, mesh]) => {
    if (!mesh.isSkinnedMesh) return [label, mesh];
    // r128's Mesh.raycast uses a bind-pose bounding sphere for SkinnedMesh.
    // Snapshot CPU-skinned positions and recompute bounds for this staged pose.
    const geometry = mesh.geometry.clone(), point = new THREE.Vector3();
    const positions = geometry.attributes.position;
    for (let index = 0; index < positions.count; index++) {
      mesh.boneTransform(index, point);
      positions.setXYZ(index, point.x, point.y, point.z);
    }
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
    const posed = new THREE.Mesh(geometry, mesh.material);
    posed.matrixAutoUpdate = false;
    posed.matrix.copy(mesh.matrixWorld);
    posed.updateMatrixWorld(true);
    return [label, posed];
  }));
}

function rayGrid(lab, actor, parts, angle, authority, overlayFile, stock) {
  const {context, THREE} = lab;
  context.mates = [];
  context.bots = [actor];
  context.rebuildTargets();
  const legacy = context.targets;
  assert.equal(legacy.length, 5, 'expected the five actual offline ray targets with no obstacles');
  assert.ok(stock ? parts.size >= 5 : parts.size === 5, 'expected all five main visible parts');
  const visible = [...parts.values()];
  for (const mesh of visible) if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
  const visualLabels = new Map([...parts].map(([name, mesh]) => [mesh, name.toLowerCase()]));
  const legacyLabels = new Map([
    [actor.body, 'body'], [actor.legs, 'left leg'], [actor.legR, 'right leg'],
    [actor.armL, 'left arm'], [actor.armR, 'right arm']
  ]);
  assert.ok(legacy.every(mesh => legacyLabels.has(mesh) && (stock || !visualLabels.has(mesh))),
    'expected stock shot targets and independent approved visuals');
  const ray = new THREE.Raycaster(), origin = new THREE.Vector3(), point = new THREE.Vector3();
  const bearing = actor.g.rotation.y + angle * Math.PI / 180;
  const direction = new THREE.Vector3(-Math.sin(bearing), 0, Math.cos(bearing));
  const across = new THREE.Vector3(direction.z, 0, -direction.x);
  const [left, right] = grid.horizontal, [bottom, top] = grid.vertical;
  const width = Math.ceil((right - left) / grid.step);
  const height = Math.ceil((top - bottom) / grid.step);
  const net = {
    shared: 0, neither: 0, legacyOnly: emptyCounts(), visualOnly: emptyCounts(),
    sharedRegionPairs: Object.fromEntries(regions.map(name => [name, emptyCounts()]))
  };
  const box = {boxOnly:0, visualOnly:0, shared:0, boxRayRegions:{head:0, torso:0, legs:0},
    boxOnlyRegions:{head:0, torso:0, legs:0}, visualOnlyRegions:emptyCounts()};
  const {x:cx, y:cy, z:cz} = actor.g.position;
  const {cr, pr} = actor.buf.at(-1);
  const {halfWidth:half, bodyH, rayAabb, headAbove, legsBelow} = authority;
  const boxHeight = bodyH(cr || 0, pr || 0);
  const depthDeltas = [];
  const shotDigest = createHash('sha256');
  const shotBytes = Buffer.alloc(5);
  const cells = overlayFile ? Buffer.alloc(width * height * 6) : null;
  const realRegion = hit => {
    if (context.isHeadHit(hit.object.userData, hit)) return 'head';
    const label = legacyLabels.get(hit.object);
    return label.endsWith('leg') ? 'legs' : label.endsWith('arm') ? 'arms' : 'torso';
  };
  const visualRegion = hit => {
    const label = visualLabels.get(hit.object);
    if (label.endsWith('leg')) return 'legs';
    if (label.endsWith('arm') || label.includes(' hand ')) return 'arms';
    // Apply the game's usual standing head boundary to the mesh's own
    // coordinates, so a tilted or lowered visible head can still be counted.
    return hit.object.worldToLocal(point.copy(hit.point)).y > (actor.op.headY || 1.56) ? 'head' : 'torso';
  };
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    origin.copy(actor.g.position).addScaledVector(direction, -grid.setback)
      .addScaledVector(across, left + (x + .5) * grid.step);
    origin.y += bottom + (y + .5) * grid.step;
    ray.set(origin, direction);
    const legacyHit = ray.intersectObjects(legacy, false)[0];
    const visualHit = ray.intersectObjects(visible, false)[0];
    const authorityHit = rayAabb(origin.x, origin.y, origin.z, direction.x, direction.y, direction.z,
      cx - half, cx + half, cy, cy + boxHeight, cz - half, cz + half);
    const hitRegion = legacyHit ? realRegion(legacyHit) : null;
    const drawnRegion = visualHit ? visualRegion(visualHit) : null;
    let authorityRegion = null;
    if (authorityHit) {
      const relative = (authorityHit[1] - cy) / boxHeight;
      authorityRegion = relative > headAbove ? 'head' : relative < legsBelow ? 'legs' : 'torso';
      box.boxRayRegions[authorityRegion]++;
      if (visualHit) box.shared++;
      else {
        box.boxOnly++;
        box.boxOnlyRegions[authorityRegion]++;
      }
    } else if (visualHit) {
      box.visualOnly++;
      box.visualOnlyRegions[drawnRegion]++;
    }
    if (legacyHit || visualHit) {
      assert.ok(x > 0 && x < width - 1 && y > 0 && y < height - 1,
        'character touches grid edge; expand measurement bounds');
    }
    if (legacyHit && visualHit) {
      net.shared++;
      net.sharedRegionPairs[hitRegion][drawnRegion]++;
      depthDeltas.push(Math.abs(legacyHit.distance - visualHit.distance));
    } else if (legacyHit) {
      net.legacyOnly[hitRegion]++;
    } else if (visualHit) {
      net.visualOnly[drawnRegion]++;
    } else {
      net.neither++;
    }
    // Compare the same local target ray sequence across revisions. Cancel out
    // floating-point representation below a micrometre in this checksum.
    shotBytes.writeUInt8(hitRegion ? regions.indexOf(hitRegion) + 1 : 0,0);
    shotBytes.writeUInt32LE(legacyHit ? Math.round(legacyHit.distance * 1e6) : 0,1);
    shotDigest.update(shotBytes);
    if (cells) {
      const color = (hit, hitPart) => hit ? (visualHit ? (hitPart === drawnRegion ? palette.matching : palette.region) : palette.volume) :
        (visualHit ? palette.visible : palette.background);
      const first = ((height - 1 - y) * width * 2 + x) * 3;
      cells.set(color(legacyHit,hitRegion),first);
      cells.set(color(authorityHit,authorityRegion),first + width * 3);
    }
  }
  if (cells) saveOverlay(overlayFile,width,height,cells);
  depthDeltas.sort((a, b) => a - b);
  const percentile = rank => depthDeltas.length ?
    +(depthDeltas[Math.ceil(depthDeltas.length * rank) - 1] * 1000).toFixed(1) : null;
  return {
    ...net,
    localShotSequenceSha256: shotDigest.digest('hex'),
    overlap: fraction(net.shared, width * height - net.neither),
    sharedRegionAgreement: fraction(regions.reduce((n, key) => n + net.sharedRegionPairs[key][key], 0), net.shared),
    sharedDepthDeltaMm: {median: percentile(.5), p95: percentile(.95)},
    lanAuthorityEnvelope: {
      ...box, heightM: boxHeight, halfWidthM: half,
      visualOverlap: fraction(box.shared, box.shared + box.boxOnly + box.visualOnly)
    }
  };
}

function saveOverlay(file, width, height, cells) {
  const scale = 3, divider = 4, outputWidth = width * 2 * scale + divider;
  const pixels = Buffer.alloc(outputWidth * height * scale * 3, 45);
  for (let y = 0; y < height * scale; y++) for (let x = 0; x < outputWidth; x++) {
    if (x >= width * scale && x < width * scale + divider) continue;
    const cellX = Math.floor((x < width * scale ? x : x - divider) / scale);
    const source = (Math.floor(y/scale) * width * 2 + cellX) * 3;
    cells.copy(pixels,(y * outputWidth + x)*3,source,source + 3);
  }
  fs.writeFileSync(file,encodePng(outputWidth,height*scale,pixels));
}

async function measure(tree, poses = Object.keys(alignmentPoses), quality = 'desktop', candidate = 'corrected', overlays) {
  assert.ok(candidates.includes(candidate),'expected a known character checkpoint');
  const revision = revisions[candidate], stock = candidate === 'build21' || candidate === 'stock';
  const read = revisionReader(revision), current = revisionReader(), runtime = 'riptide-stylized-runtime.js';
  const lab = armature(tree,{readAsset: name => read(tree + '/' + name)});
  // The harness imports the checked-out Three. Keep the renderer version and
  // binary pinned before interpreting a historical page against that import.
  assert.equal(lab.read('three.min.js'),current(tree+'/three.min.js'),'historical Three.js differs');
  let reference;
  if (!stock) {
    const {runtime: integration, bytes} = loadRuntime(lab,undefined,200,lab.read(runtime));
    lab.context.riptideAsset = await integration.load(lab.THREE);
    assert.equal(createHash('sha256').update(bytes).digest('hex'), approvedSha256, 'approved GLB hash');
    reference = fromAsset(bytes);
  }
  lab.context.SightlineClaudeCharacterV128.setQuality(bakeQuality[quality]);
  const runtimeHash = name => createHash('sha256').update(lab.read(name)).digest('hex');
  const authority = authorityRules(read(serverFile));
  const runtimeFiles = ['index.html','character-poses.js','character-realism-v12.js','character-skins.js','thirdperson-hands.js','three.min.js'];
  if (!stock) runtimeFiles.push(runtime);
  if (overlays) fs.mkdirSync(overlays,{recursive:true});
  const report = {
    candidate, revision: revision ?? null,
    assetSha256: reference?.report.sha256 ?? null,
    sourceSha256: Object.fromEntries(runtimeFiles.map(name => [name, runtimeHash(name)])
      .concat([[serverFile, authority.sourceSha256]])),
    origin: tree, legacyBakeQuality: bakeQuality[quality], grid,
    poseParameters: alignmentPoses,
    overlayLegend: {left:'offline shot meshes',right:'LAN server box',colors:palette},
    lanAuthorityRegions: {headAbove: authority.headAbove, legsBelow: authority.legsBelow},
    scope: 'Actual makeUnit and mpPuppetStep transforms with staged carbine socket offsets. ' +
      'rebuildTargets and Three.js r128 produce offline hit meshes and ray results. ' +
      'Stock and Build 21 include visible hand meshes; those meshes are not their shot targets. ' +
      'Bounds are relative to the actor root. Shared region matrix rows are legacy and columns are visual. ' +
      'A visual arm/leg category is anatomical and does not imply a separate damage class. ' +
      'lanAuthorityEnvelope compares to the server axis-aligned broad shape separately. ' +
      'It evaluates the source bodyH and rayAabb functions for a stationary snapshot with no occlusion. ' +
      'It excludes lag rewind, range, damage, browser projection and device rendering.',
    poses: {}
  };
  for (const pose of poses) {
    const actor = lab.context.makeUnit(0, 0, lab.context.opById('riptide'));
    poseActor(lab, actor, pose, 40, alignmentPoses[pose]);
    const approved = stock ? stockParts(actor) : assetParts(actor, reference);
    const parts = posedMeshes(lab.THREE, approved);
    report.poses[pose] = Object.fromEntries(viewpoints.map(([name, degrees]) =>
      [name, rayGrid(lab,actor,parts,degrees,authority,
        overlays ? path.join(overlays,pose+'-'+name+'.png') : null,stock)]));
    for (const [label, mesh] of parts) if (mesh !== approved.get(label)) mesh.geometry.dispose();
    lab.scene.remove(actor.g);
  }
  lab.context.SightlineRiptideVisual?.dispose();
  return report;
}

async function main(args) {
  const [tree = 'www', ...options] = args;
  const quality = options.find(option => option.startsWith('--quality='))?.slice('--quality='.length) ?? 'desktop';
  const candidate = options.find(option => option.startsWith('--candidate='))?.slice('--candidate='.length) ?? 'corrected';
  const overlays = options.find(option => option.startsWith('--overlays='))?.slice('--overlays='.length);
  const poses = options.filter(option => !/^--(quality|candidate|overlays)=/.test(option));
  if (!['www', 'phone-host'].includes(tree) || !Object.hasOwn(bakeQuality, quality) ||
      !candidates.includes(candidate) || poses.some(pose => !Object.hasOwn(alignmentPoses, pose))) {
    throw Error('Usage: node tools/measure-riptide-alignment.cjs [www|phone-host] [--candidate=stock|build21|previous|current|corrected] [--overlays=DIRECTORY] [--quality=desktop|mobile|mobile-low] [stand walk run crouch prone prone-live jump aim reload]');
  }
  console.log(JSON.stringify(await measure(tree, poses.length ? poses : undefined, quality, candidate, overlays), null, 2));
}

if (require.main === module) main(process.argv.slice(2)).catch(error => {
  console.error(error);
  process.exitCode = 1;
});

module.exports = {authorityRules, measure, rayGrid};
