/* Shared, renderer-agnostic animation math. Units are metres; +Y is up. */
(function (root, factory) {
  'use strict';
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.SightlineAnimationFoundation = api;
})(typeof window !== 'undefined' ? window : typeof globalThis !== 'undefined' ? globalThis : null, function () {
  'use strict';
  var EPS = 1e-8;
  function value(v, key, index) { return Array.isArray(v) ? v[index] : v[key]; }
  function set(v, x, y, z) {
    if (Array.isArray(v)) { v[0] = x; v[1] = y; v[2] = z; }
    else { v.x = x; v.y = y; v.z = z; }
    return v;
  }
  function normalizeStance(crouch, prone, out) {
    if (!Number.isFinite(crouch) || !Number.isFinite(prone)) throw new TypeError('Stance weights must be finite');
    out = out || {};
    out.prone = Math.max(0, Math.min(1, prone));
    out.crouch = Math.min(Math.max(0, Math.min(1, crouch)), 1 - out.prone);
    out.stand = 1 - out.crouch - out.prone;
    return out;
  }
  function gaitSwing(speed, phase, amplitude, threshold) {
    if (!Number.isFinite(speed) || !Number.isFinite(phase) || Math.abs(speed) <= (threshold === undefined ? .4 : threshold)) return 0;
    return Math.sin(phase) * (amplitude === undefined ? .55 : amplitude);
  }
  function smooth01(x) { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); }

  // Analytic two-bone IK. Output buffers may be retained by the caller to
  // avoid frame-time allocations. Segment lengths are inputs, never outputs.
  function solveTwoBone(origin, target, pole, upperLength, lowerLength, out) {
    if (!origin || !target || !pole || !out || !out.elbow || !out.end ||
        !Number.isFinite(upperLength) || !Number.isFinite(lowerLength) || upperLength <= 0 || lowerLength <= 0) {
      throw new TypeError('Invalid two-bone IK contract');
    }
    var ox = value(origin, 'x', 0), oy = value(origin, 'y', 1), oz = value(origin, 'z', 2);
    var dx = value(target, 'x', 0) - ox, dy = value(target, 'y', 1) - oy, dz = value(target, 'z', 2) - oz;
    var requested = Math.hypot(dx, dy, dz);
    var minReach = Math.abs(upperLength - lowerLength) + .0001;
    var maxReach = upperLength + lowerLength - .0001;
    var reach = Math.max(minReach, Math.min(maxReach, requested));
    if (requested < EPS) { dx = 0; dy = -1; dz = 0; }
    else { dx /= requested; dy /= requested; dz /= requested; }
    var px = value(pole, 'x', 0), py = value(pole, 'y', 1), pz = value(pole, 'z', 2);
    var projection = px * dx + py * dy + pz * dz;
    px -= projection * dx; py -= projection * dy; pz -= projection * dz;
    var poleLength = Math.hypot(px, py, pz);
    if (poleLength < EPS) {
      if (Math.abs(dx) < .8) { px = 1; py = 0; pz = 0; }
      else { px = 0; py = -1; pz = 0; }
      projection = px * dx + py * dy + pz * dz;
      px -= projection * dx; py -= projection * dy; pz -= projection * dz;
      poleLength = Math.hypot(px, py, pz);
    }
    px /= poleLength; py /= poleLength; pz /= poleLength;
    var along = (reach * reach + upperLength * upperLength - lowerLength * lowerLength) / (2 * reach);
    var bend = Math.sqrt(Math.max(0, upperLength * upperLength - along * along));
    var ex = ox + dx * along + px * bend, ey = oy + dy * along + py * bend, ez = oz + dz * along + pz * bend;
    set(out.elbow, ex, ey, ez);
    set(out.end, ox + dx * reach, oy + dy * reach, oz + dz * reach);
    out.requested = requested;
    out.reach = reach;
    out.residual = Math.abs(requested - reach);
    out.upperError = Math.abs(Math.hypot(ex - ox, ey - oy, ez - oz) - upperLength);
    out.lowerError = Math.abs(Math.hypot(value(out.end, 'x', 0) - ex, value(out.end, 'y', 1) - ey, value(out.end, 'z', 2) - ez) - lowerLength);
    return out;
  }

  function scratch(out, name) {
    return out[name] || (out[name] = [0, 0, 0]);
  }
  function projectBall(x, cx, cy, cz, radius, result) {
    var dx = x[0] - cx, dy = x[1] - cy, dz = x[2] - cz, d = Math.hypot(dx, dy, dz);
    if (d <= radius || d < EPS) { result[0] = x[0]; result[1] = x[1]; result[2] = x[2]; }
    else { var k = radius / d; result[0] = cx + dx * k; result[1] = cy + dy * k; result[2] = cz + dz * k; }
    return result;
  }
  function lengthFrom(point, x, y, z) {
    return Math.hypot(x - value(point, 'x', 0), y - value(point, 'y', 1), z - value(point, 'z', 2));
  }

  // Finds the smallest shared translation of a weapon root that puts its grip
  // sockets inside both arm reach spheres. Weapon orientation and gameplay
  // aim remain untouched. Set leftActive=false for a deliberate reload release.
  function fitWeaponRoot(rootPosition, rightOffset, leftOffset, rightShoulder, leftShoulder,
    rightReach, leftReach, options, out) {
    options = options || {}; out = out || {};
    var margin = Number.isFinite(options.margin) ? options.margin : .005;
    var maxShift = Number.isFinite(options.maxShift) ? options.maxShift : .18;
    var iterations = Number.isInteger(options.iterations) ? options.iterations : 80;
    var tolerance = Number.isFinite(options.tolerance) ? options.tolerance : 1e-7;
    var leftActive = options.leftActive !== false;
    var rr = rightReach - margin, lr = leftReach - margin;
    var rcx = value(rightShoulder, 'x', 0) - value(rightOffset, 'x', 0);
    var rcy = value(rightShoulder, 'y', 1) - value(rightOffset, 'y', 1);
    var rcz = value(rightShoulder, 'z', 2) - value(rightOffset, 'z', 2);
    var lcx = value(leftShoulder, 'x', 0) - value(leftOffset, 'x', 0);
    var lcy = value(leftShoulder, 'y', 1) - value(leftOffset, 'y', 1);
    var lcz = value(leftShoulder, 'z', 2) - value(leftOffset, 'z', 2);
    var sx = value(rootPosition, 'x', 0), sy = value(rootPosition, 'y', 1), sz = value(rootPosition, 'z', 2);
    var x = scratch(out, '_x'), p = scratch(out, '_p'), q = scratch(out, '_q');
    var y = scratch(out, '_y'), z = scratch(out, '_z');
    x[0] = sx; x[1] = sy; x[2] = sz; p[0] = p[1] = p[2] = q[0] = q[1] = q[2] = 0;
    var centersDistance = Math.hypot(rcx - lcx, rcy - lcy, rcz - lcz);
    var possible = rr >= 0 && (!leftActive || lr >= 0) && (!leftActive || centersDistance <= rr + lr + 1e-9);
    var iterationsUsed = 0;
    if (possible) {
      for (var i = 0; i < iterations; i++) {
        var oldX = x[0], oldY = x[1], oldZ = x[2];
        y[0] = x[0] + p[0]; y[1] = x[1] + p[1]; y[2] = x[2] + p[2];
        projectBall(y, rcx, rcy, rcz, rr, z);
        p[0] = y[0] - z[0]; p[1] = y[1] - z[1]; p[2] = y[2] - z[2];
        if (leftActive) {
          y[0] = z[0] + q[0]; y[1] = z[1] + q[1]; y[2] = z[2] + q[2];
          projectBall(y, lcx, lcy, lcz, lr, x);
          q[0] = y[0] - x[0]; q[1] = y[1] - x[1]; q[2] = y[2] - x[2];
        } else { x[0] = z[0]; x[1] = z[1]; x[2] = z[2]; }
        iterationsUsed = i + 1;
        var movement = Math.hypot(x[0] - oldX, x[1] - oldY, x[2] - oldZ);
        var rightResidual = Math.max(0, Math.hypot(x[0] - rcx, x[1] - rcy, x[2] - rcz) - rr);
        var leftResidual = leftActive ? Math.max(0, Math.hypot(x[0] - lcx, x[1] - lcy, x[2] - lcz) - lr) : 0;
        if (movement <= tolerance && rightResidual <= tolerance && leftResidual <= tolerance) break;
      }
    }
    var shift = Math.hypot(x[0] - sx, x[1] - sy, x[2] - sz);
    var shiftLimited = shift > maxShift;
    if (shiftLimited && shift > EPS) {
      var scale = maxShift / shift;
      x[0] = sx + (x[0] - sx) * scale; x[1] = sy + (x[1] - sy) * scale; x[2] = sz + (x[2] - sz) * scale;
    }
    out.x = x[0]; out.y = x[1]; out.z = x[2];
    out.shift = Math.hypot(x[0] - sx, x[1] - sy, x[2] - sz);
    out.rightError = Math.max(0, lengthFrom(rightShoulder, x[0] + value(rightOffset, 'x', 0), x[1] + value(rightOffset, 'y', 1), x[2] + value(rightOffset, 'z', 2)) - rightReach);
    out.leftError = leftActive ? Math.max(0, lengthFrom(leftShoulder, x[0] + value(leftOffset, 'x', 0), x[1] + value(leftOffset, 'y', 1), x[2] + value(leftOffset, 'z', 2)) - leftReach) : 0;
    out.possible = possible;
    out.feasible = possible && !shiftLimited && out.rightError <= .001 && out.leftError <= .001;
    out.leftActive = leftActive;
    out.iterations = iterationsUsed;
    return out;
  }

  return {normalizeStance: normalizeStance, gaitSwing: gaitSwing, smooth01: smooth01,
    solveTwoBone: solveTwoBone, fitWeaponRoot: fitWeaponRoot};
});
