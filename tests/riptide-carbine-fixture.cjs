'use strict';
const vm = require('node:vm');
const {slice} = require('./riptide-integration-harness.cjs');
function createCanvas() {
  const brush = new Proxy({
    createImageData: (width, height) => ({ data: new Uint8ClampedArray(width * height * 4) })
  }, { get: (target, name) => target[name] ?? (() => ({ addColorStop() {} })) });
  return { getContext: () => brush };
}

function useActualCarbine(lab) {
  const { context, html, THREE } = lab;
  context.camera = new THREE.Group();
  context.mobileWeaponProjection = null;
  context.mobileSurfaceTexture = texture => texture;
  context.WORLD_GEO = {};
  context.visualModelFault = (system, key, error) => {
    throw new Error(`Failed to build ${key} from ${system}`, { cause: error });
  };

  // Run the real first-person builder and world bake; only the DOM/canvas is shimmed.
  context.window.atob = value => Buffer.from(value, 'base64').toString('latin1');
  for (const name of ['vr18-v31.js', 'optics-v1.js', 'sidewinder-surface.js', 'arsenal-blender-surfaces.js', 'weapon-realism.js']) {
    vm.runInContext(lab.read(name), context, { filename: name });
  }
  for (const [start, end] of [
    ['function ctex(', 'var TEX ='],
    ['var gunMat =', '/* First-person arms borrow'],
    ['function bx(', '/* ---------- combat knife viewmodel'],
    ['var GUN_V =', '/* Profiled weapons have'],
    ['function buildRealismWeapon(', 'var guns ='],
    ['function installWeaponOptic(', 'function changeWeaponOptic('],
    ['function isUnder(', 'function collectMeshes('],
    ['function buildWorldSourceWeapon(', 'var riptideAsset=null,'],
    ['function worldWeaponShape(', 'function ensureWorldWeapon(']
  ]) {
    vm.runInContext(slice(html, start, end), context, { filename: `${lab.tree}: ${start}` });
  }
}

function lowestWeaponVertex(gun) {
  const positions = gun.geometry.attributes.position;
  const matrix = gun.matrixWorld.elements;
  let lowest = Infinity;
  for (let index = 0; index < positions.count; index++) {
    const y = matrix[1] * positions.getX(index) + matrix[5] * positions.getY(index)
      + matrix[9] * positions.getZ(index) + matrix[13];
    lowest = Math.min(y, lowest);
  }
  return lowest;
}

module.exports = {createCanvas, useActualCarbine, lowestWeaponVertex};
