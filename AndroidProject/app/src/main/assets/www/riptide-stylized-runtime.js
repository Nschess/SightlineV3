/* Private visual-integration candidate. This asset shares existing gameplay pivots. */
(function (root) {
  'use strict';
  const animation = root.SightlineAnimationFoundation;
  function createVisualRuntime(profile) {
    const {id, team, file, sha256, byteLength, bindings, scale, wrists, elbows, armSections, thigh, shin, ankleHeight, kneeTransition} = profile;
    let loading, cached, closed = false;
    const activeSkeletons = new Set();

    function requireAsset(condition, message) {
      if (!condition) throw new Error(file + ': ' + message);
    }

    function decode(THREE, buffer) {
      const bytes = new DataView(buffer);
      const word = offset => bytes.getUint32(offset, true);
      requireAsset(bytes.byteLength === byteLength && word(0) === 0x46546c67 &&
        word(4) === 2 && word(8) === bytes.byteLength, 'unexpected header or length');
      const end = 20 + word(12);
      requireAsset(end % 4 === 0 && end + 8 < bytes.byteLength && word(16) === 0x4e4f534a &&
        word(end + 4) === 0x004e4942 && end + 8 + word(end) === bytes.byteLength, 'unexpected chunks');
      const doc = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 20, end - 20)));
      const binStart = end + 8, binSize = word(end);
      requireAsset(doc.asset?.version === '2.0' && doc.nodes?.length === 5 && doc.meshes?.length === 5 &&
        doc.images?.length === 1 && doc.textures?.length === 1 && doc.materials?.length === 1 &&
        !doc.extensionsUsed?.length && !doc.skins?.length && !doc.animations?.length &&
        doc.buffers?.length === 1 && !doc.buffers[0].uri &&
        binSize - doc.buffers[0].byteLength >= 0 && binSize - doc.buffers[0].byteLength <= 3, 'unexpected asset layout');
      const material = doc.materials[0].pbrMetallicRoughness;
      const sampler = doc.samplers?.[0];
      requireAsset(material?.metallicFactor === .03 && material.roughnessFactor === .83 &&
        material.baseColorTexture?.index === 0 && doc.textures[0].source === 0 &&
        doc.textures[0].sampler === 0 && sampler?.magFilter === 9729 && sampler.minFilter === 9987 &&
        sampler.wrapS === 33071 && sampler.wrapT === 33071 && doc.images[0].mimeType === 'image/png', 'unexpected atlas material');

      function view(index) {
        const region = doc.bufferViews?.[index];
        requireAsset(region?.buffer === 0 && !region.byteStride &&
          Number.isInteger(region.byteOffset) && Number.isInteger(region.byteLength) &&
          region.byteOffset >= 0 && region.byteLength > 0 &&
          region.byteOffset + region.byteLength <= doc.buffers[0].byteLength, 'invalid buffer view');
        return region;
      }
      function values(index, type, size, integer = false) {
        const accessor = doc.accessors?.[index];
        requireAsset(accessor?.type === type && !accessor.byteOffset && !accessor.sparse &&
          !accessor.normalized && accessor.componentType === (integer ? 5123 : 5126) &&
          Number.isInteger(accessor.count) && accessor.count > 0, 'invalid accessor');
        const section = view(accessor.bufferView);
        const ArrayType = integer ? Uint16Array : Float32Array;
        const width = ArrayType.BYTES_PER_ELEMENT;
        requireAsset(section.byteOffset % width === 0 && accessor.count * size * width === section.byteLength, 'invalid accessor bounds');
        const data = new ArrayType(buffer, binStart + section.byteOffset, accessor.count * size);
        requireAsset(integer || data.every(Number.isFinite), 'non-finite vertex channel');
        return data.slice(); // Release the source GLB once loading finishes.
      }
      const png = view(doc.images[0].bufferView);
      const textureBytes = new Uint8Array(buffer, binStart + png.byteOffset, png.byteLength).slice();
      const header = new DataView(textureBytes.buffer);
      requireAsset(header.getUint32(0) === 0x89504e47 &&
        header.getUint32(16) === 256 && header.getUint32(20) === 128, 'incorrect atlas dimensions');

      const parts = [], meshIds = new Set();
      try {
        for (const [name, , pivot] of bindings) {
          const node = doc.nodes.find(item => item.name === name);
          requireAsset(node && !node.matrix && !node.rotation && !node.children?.length && node.skin === undefined &&
            !meshIds.has(node.mesh) && pivot.every((value, index) => value === node.translation?.[index]) &&
            scale.every((value, index) => value === node.scale?.[index]), 'unexpected bind for ' + name);
          meshIds.add(node.mesh);
          const primitives = doc.meshes[node.mesh]?.primitives;
          const primitive = primitives?.[0];
          requireAsset(primitives?.length === 1 && primitive.material === 0 &&
            (primitive.mode ?? 4) === 4 && !primitive.targets?.length, 'unexpected primitive for ' + name);
          const position = values(primitive.attributes.POSITION, 'VEC3', 3);
          const normal = values(primitive.attributes.NORMAL, 'VEC3', 3);
          const uv = values(primitive.attributes.TEXCOORD_0, 'VEC2', 2);
          const indices = values(primitive.indices, 'SCALAR', 1, true);
          const vertices = position.length / 3;
          requireAsset(normal.length === position.length && uv.length === vertices * 2 &&
            indices.length % 3 === 0 && indices.every(index => index < vertices), 'invalid geometry for ' + name);
          const geometry = new THREE.BufferGeometry();
          geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
          geometry.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
          geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
          geometry.setIndex(new THREE.BufferAttribute(indices, 1));
          geometry.computeBoundingSphere();
          parts.push(geometry);
        }
      } catch (error) {
        parts.forEach(part => part.dispose());
        throw error;
      }
      return {parts, textureBytes};
    }

    function encodeForLegacyOutput(THREE, shader, renderer) {
      const target = renderer.getRenderTarget();
      const encoding = target ? target.texture.encoding : renderer.outputEncoding;
      if (encoding !== THREE.LinearEncoding) return;
      // The game sends r128's linear output straight to the display, and its
      // preview target is also copied straight into a display canvas. Decode
      // the GLB atlas normally, light it in linear space, then encode only
      // these materials at the stock output stage, before scene-colored fog.
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <encodings_fragment>', 'gl_FragColor = LinearTosRGB( gl_FragColor );');
    }

    function create(THREE, decoded, texture) {
      texture.flipY = false;
      texture.encoding = THREE.sRGBEncoding;
      texture.magFilter = THREE.LinearFilter;
      texture.minFilter = THREE.LinearMipmapLinearFilter;
      texture.needsUpdate = true;
      const mat = new THREE.MeshStandardMaterial({map: texture, roughness: .83, metalness: .03});
      const hurt = mat.clone();
      hurt.emissive.setHex(0x992211);
      const skinMat = mat.clone(), skinHurt = hurt.clone();
      skinMat.skinning = skinHurt.skinning = true;
      const encode = (shader, renderer) => encodeForLegacyOutput(THREE, shader, renderer);
      for (const material of [mat, hurt, skinMat, skinHurt]) material.onBeforeCompile = encode;
      for (const index of [1, 2]) bindLegWeights(THREE, decoded.parts[index]);
      const armRigs = wrists.map((offset, side) => {
        const elbow = new THREE.Vector3().fromArray(elbows[side]);
        const wrist = new THREE.Vector3().fromArray(offset);
        const upper = elbow.clone(), lower = wrist.clone().sub(elbow);
        const upperLength = upper.length(), lowerLength = lower.length();
        const rig = {elbow, wrist, upperLength, lowerLength, upperAxis: upper.normalize(), lowerAxis: lower.normalize()};
        bindArmWeights(THREE, decoded.parts[side + 3], rig, armSections[side]);
        return rig;
      });
      return {
        parts: decoded.parts, mat, hurt, skinMat, skinHurt, armRigs, runtime: api,
        bind: {id, bindings, scale, thigh, shin},
        dispose() {
          decoded.parts.forEach(part => part.dispose());
          mat.dispose();
          hurt.dispose();
          skinMat.dispose();
          skinHurt.dispose();
          texture.dispose();
        }
      };
    }

    function mix(a, b, t) { return a + (b - a) * t; }
    function clamp(x, lo, hi) { return Math.min(hi, Math.max(lo, x)); }
    function smooth(x) { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); }

    function bindLegWeights(THREE, geometry) {
      const positions = geometry.attributes.position;
      const indices = new Uint16Array(positions.count * 4), weights = new Float32Array(indices.length);
      for (let vertex = 0; vertex < positions.count; vertex++) {
        const depth = -positions.getY(vertex), index = vertex * 4;
        const boot = smooth((depth - .62) / .067);
        // Keep the rigid knee pad together and put the narrow flex strip just
        // above it. Repeated seam vertices receive identical weights.
        const knee = smooth((depth - .298) / .075);
        indices.set([0, 1, 2, 0], index);
        weights.set([(1 - knee) * (1 - boot), knee * (1 - boot), boot, 0], index);
      }
      geometry.setAttribute('skinIndex', new THREE.BufferAttribute(indices, 4));
      geometry.setAttribute('skinWeight', new THREE.BufferAttribute(weights, 4));
    }

    function makeLeg(THREE, geometry, material) {
      const mesh = new THREE.SkinnedMesh(geometry, material);
      const hip = new THREE.Bone(), knee = new THREE.Bone(), ankle = new THREE.Bone();
      mesh.add(hip); hip.add(knee); knee.add(ankle);
      knee.position.y = -thigh;
      ankle.position.y = -shin;
      // Bind at identity before the actor applies its existing root scale.
      mesh.bind(new THREE.Skeleton([hip, knee, ankle]));
      activeSkeletons.add(mesh.skeleton);
      // Three r128 uses the geometry's static sphere. Enclose the leg's full
      // local reach so crouch/air swing cannot be incorrectly culled.
      geometry.boundingSphere.center.set(0, -.21, .16);
      geometry.boundingSphere.radius = 1.15;
      return mesh;
    }

    function bindArmWeights(THREE, geometry, rig, [upperEnd, forearmEnd, total]) {
      const positions = geometry.attributes.position;
      const indices = new Uint16Array(positions.count * 4), weights = new Float32Array(indices.length);
      // The pinned GLB follows limbs.cjs emission order: upper sleeve and
      // armor, forearm, then glove. The bent upper sleeve passes close to the
      // wrist in bind pose, so a nearest-bone test would misbind some armor.
      const triangles = geometry.index.array;
      requireAsset(triangles.length === total * 3, 'unexpected approved arm topology');
      const sections = new Uint8Array(positions.count);
      for (let i = upperEnd * 3; i < forearmEnd * 3; i++) sections[triangles[i]] = 1;
      for (let i = forearmEnd * 3; i < triangles.length; i++) sections[triangles[i]] = 2;
      const vertex = new THREE.Vector3(), fromElbow = new THREE.Vector3();
      for (let i = 0; i < positions.count; i++) {
        vertex.fromBufferAttribute(positions, i);
        fromElbow.copy(vertex).sub(rig.elbow);
        const upper = vertex.dot(rig.upperAxis), forearm = fromElbow.dot(rig.lowerAxis);
        const section = sections[i];
        // Give the cloth a short blend on either side of the authored elbow.
        // The glove and the rigid shoulder panels stay weighted to one joint.
        const elbowSide = section === 0 ? upper - rig.upperLength : forearm;
        const belowElbow = section === 2 ? 1 : smooth((elbowSide + .038) / .076);
        const hand = section === 2 ? 1 : section === 1 ? belowElbow * smooth((forearm - rig.lowerLength + .026) / .04) : 0;
        indices.set([0, 1, 2, 0], i * 4);
        weights.set([1 - belowElbow, belowElbow - hand, hand, 0], i * 4);
      }
      geometry.setAttribute('skinIndex', new THREE.BufferAttribute(indices, 4));
      geometry.setAttribute('skinWeight', new THREE.BufferAttribute(weights, 4));
    }

    function makeArm(THREE, geometry, material, rig) {
      const mesh = new THREE.SkinnedMesh(geometry, material);
      const shoulder = new THREE.Bone(), elbow = new THREE.Bone(), wrist = new THREE.Bone();
      // Sibling joints use the common shoulder-local space. The solver below
      // builds their positions from two fixed segment lengths.
      elbow.position.copy(rig.elbow);
      wrist.position.copy(rig.wrist);
      mesh.add(shoulder, elbow, wrist);
      mesh.bind(new THREE.Skeleton([shoulder, elbow, wrist]));
      activeSkeletons.add(mesh.skeleton);
      geometry.boundingSphere.center.set(0, 0, 0);
      geometry.boundingSphere.radius = rig.upperLength + rig.lowerLength + .16;
      return mesh;
    }

    function atlasImage(bytes, signal) {
      const url = URL.createObjectURL(new Blob([bytes], {type: 'image/png'}));
      const image = new Image();
      return new Promise((resolve, reject) => {
        const abort = () => reject(new Error('Riptide atlas load timed out'));
        signal.addEventListener('abort', abort, {once: true});
        image.onload = () => resolve(image);
        image.onerror = () => reject(new Error('Riptide atlas decode failed'));
        if (signal.aborted) abort();
        else image.src = url;
      }).finally(() => {
        image.onload = image.onerror = null;
        URL.revokeObjectURL(url);
      });
    }

    function load(THREE) {
      if (closed) return Promise.resolve(null);
      if (loading) return loading;
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 6000);
      loading = (async () => {
        const response = await fetch(file, {signal: controller.signal, credentials: 'same-origin'});
        // A release-mode host deliberately omits this private candidate.
        if (response.status === 404) return null;
        if (!response.ok) throw new Error('Riptide candidate unavailable (' + response.status + ')');
        const bytes = await response.arrayBuffer();
        if (globalThis.crypto?.subtle) {
          const digest = new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256', bytes));
          requireAsset(Array.from(digest, n => n.toString(16).padStart(2, '0')).join('') === sha256, 'unexpected SHA-256');
        }
        const decoded = decode(THREE, bytes);
        try {
          const png = await atlasImage(decoded.textureBytes, controller.signal);
          if (closed) {
            decoded.parts.forEach(part => part.dispose());
            return null;
          }
          cached = create(THREE, decoded, new THREE.Texture(png));
          return cached;
        } catch (error) {
          decoded.parts.forEach(part => part.dispose());
          throw error;
        }
      })().finally(() => clearTimeout(timeout));
      return loading;
    }

    function dispose() {
      closed = true;
      activeSkeletons.forEach(skeleton => skeleton.dispose());
      activeSkeletons.clear();
      cached?.dispose();
      cached = null;
    }

    function eligible(op) {
      return op?.id === id && op.team === team && !op.zombie &&
        op.w === scale[0] && op.h === scale[1];
    }

    function apply(unit, asset, THREE) {
      if (!unit.tpl || (!asset && !unit.riptideVisual) || unit.riptideVisual?.asset === asset) return;
      if (unit.riptideVisual) {
        unit.riptideVisual.meshes.forEach(mesh => {
          if (mesh.skeleton) {
            activeSkeletons.delete(mesh.skeleton);
            mesh.skeleton.dispose();
          }
          unit.g.remove(mesh);
        });
        if (unit.animationRig === unit.riptideVisual) unit.animationRig = null;
        unit.riptideVisual = null;
      }
      const enabled = !!asset && bindings.every(([, key, pivot]) => {
        const part = unit[key];
        // Body and legs inherit their current animation. Check authored arm pivots
        // against metadata rather than the actor's current pose.
        const shoulder = key === 'armR' ? unit.armRShoulder : unit.armLShoulder;
        return part && (key !== 'armR' && key !== 'armL' || shoulder &&
          Math.abs(shoulder.x * scale[0] - pivot[0]) < .0001 &&
          Math.abs(shoulder.y * scale[1] - pivot[1]) < .0001 &&
          Math.abs(shoulder.z * scale[2] - pivot[2]) < .0001);
      });
      if (asset && !enabled) throw new Error(file + ": actor bind does not match the authored rig");
      if (!enabled) {
        for (const [, key] of bindings) if (unit[key]) unit[key].visible = true;
        return;
      }
      const meshes = bindings.map(([name, key], index) => {
        const hitPart = unit[key];
        hitPart.visible = false; // r128 still raycasts explicitly supplied invisible meshes.
        const mesh = index >= 3 ? makeArm(THREE, asset.parts[index], asset.skinMat, asset.armRigs[index - 3]) :
          index > 0 ? makeLeg(THREE, asset.parts[index], asset.skinMat) :
          new THREE.Mesh(asset.parts[index], asset.mat);
        mesh.name = (id === 'riptide' ? 'Riptide' : 'Ashfall') + ' visual ' + name;
        mesh.castShadow = hitPart.castShadow;
        unit.g.add(mesh);
        return mesh;
      });
      unit.riptideVisual = {
        weaponFitBase: id === 'ashfall' ? new THREE.Vector3() : null, weaponFitApplied: false,
      version: 1, runtime: api, armRigs: asset.armRigs, preparePose: preparePose, poseArms: posePrepared,
        asset, meshes, direction: new THREE.Vector3(), pole: new THREE.Vector3(),
        armAxis: new THREE.Vector3(), quaternion: new THREE.Quaternion(),
        stance: {gait: 0, stand: 1, crouch: 0, prone: 0, air: 0}, targetStance: {},
        armOrigin: new THREE.Vector3(), armSolutions: [
          {elbow: [0, 0, 0], end: [0, 0, 0]}, {elbow: [0, 0, 0], end: [0, 0, 0]}
        ], legSolutions: [
          {elbow: [0, 0, 0], end: [0, 0, 0]}, {elbow: [0, 0, 0], end: [0, 0, 0]}
        ], armMetrics: [{residual: 0, upperError: 0, lowerError: 0}, {residual: 0, upperError: 0, lowerError: 0}],
        legMetrics: [{residual: 0, upperError: 0, lowerError: 0}, {residual: 0, upperError: 0, lowerError: 0}],
        hip: new THREE.Vector3(), ankle: new THREE.Vector3(), knee: new THREE.Vector3(),
        down: new THREE.Vector3(0, -1, 0), bend: new THREE.Vector3(), legLine: new THREE.Vector3(),
        thighTurn: new THREE.Quaternion(), shinTurn: new THREE.Quaternion(),
        torsoEuler: new THREE.Euler(0, 0, 0)
      };
      // The gameplay-facing animation contract is appearance-agnostic. A
      // compatible human visual supplies arm segment lengths and this adapter;
      // the weapon and combat systems consume only that shared contract.
      unit.animationRig = unit.riptideVisual;
      syncLimbs(unit);
    }

    function syncLimbs(unit) {
      const visual = unit.riptideVisual, meshes = visual.meshes;
      for (let index = 0; index < 3; index++) {
        const pose = unit[bindings[index][1]];
        meshes[index].position.copy(pose.position);
        meshes[index].quaternion.copy(pose.quaternion);
        meshes[index].scale.copy(pose.scale);
      }
      const {prone} = visual.stance;
      if (prone > 0) poseProneTorso(visual, unit.body);
      poseLeg(visual, meshes[1], -1);
      poseLeg(visual, meshes[2], 1);
    }

    function poseProneTorso(visual, previous) {
      const mesh = visual.meshes[0], amount = visual.stance.prone;
      visual.torsoEuler.copy(previous.rotation);
      // Lean about the pelvis. Retain the legacy low profile and stay close to
      // the existing weapon origin. Never shift the actor's root or hit meshes.
      visual.torsoEuler.x = mix(previous.rotation.x, -.62, amount);
      mesh.quaternion.setFromEuler(visual.torsoEuler);
      const hip = visual.hip.set(0, .85, 0);
      visual.knee.copy(hip).applyQuaternion(previous.quaternion).add(previous.position);
      // The stock torso already subtracts its prone drop. Interpolating that
      // result a second time makes the hip dip underground mid-transition.
      const upright = .85 * Math.cos(previous.rotation.x + .21 * amount) - .26 * visual.stance.crouch +
        Math.max(0, visual.stance.air) * .028;
      visual.knee.y = mix(upright, .155, amount);
      visual.knee.z = mix(visual.knee.z, .17, amount);
      mesh.position.copy(visual.knee).sub(hip.applyQuaternion(mesh.quaternion));
    }

    function poseLeg(visual, mesh, side) {
      const {gait, crouch, prone, air} = visual.stance;
      const [hipBone, kneeBone, ankleBone] = mesh.skeleton.bones;
      const body = visual.meshes[0];
      // Start at the torso's animated socket, which keeps the upper leg inside
      // the belt instead of moving a whole rigid leg upwards to fake contact.
      const hip = visual.hip.set(side * .14, .85, 0).applyQuaternion(body.quaternion).add(body.position);
      const step = gait * -side;
      // Local forward is -Z. A positive stock X swing moves the ankle
      // forward; preserve that phase and reach while articulating the knee.
      // Bound the step to the authored chain. The legacy .55-radian swing
      // exceeded this asset's 690 mm hip-to-ankle reach and used to stretch both
      // bones to hide the error. A 0.42 stride factor preserves the same phase
      // while keeping the foot trajectory inside the fixed-length envelope.
      const stride = -(thigh + shin) * Math.sin(step) * .38 * (1 - .68 * crouch) * (1 - prone);
      const lift = Math.max(0, step) * .085 * (1 - .7 * crouch) * (1 - prone);
      const ankle = visual.ankle.set(side * mix(.14, .16, prone),
        ankleHeight + .02 + lift + Math.max(0, -side * air) * .087 * (1 - prone),
        stride - side * air * .13 * (1 - prone) - .11 * crouch * (1 - prone) -
        side * .08 * crouch * (1 - prone) + .69 * prone);

      // The same analytic solver serves all compatible visual rigs. If a future
      // pose asks for an unreachable foot, its reported residual is explicit;
      // the chain itself is never lengthened to conceal that authoring error.
      const bend = visual.bend.set(side * .22, mix(.09, 1, prone) + kneeTransition * prone * (1 - prone), mix(-1, -.12, prone));
      const solutionIndex = side < 0 ? 0 : 1, solution = visual.legSolutions[solutionIndex];
      if (!animation) throw new Error('Shared animation foundation was not loaded before the Riptide visual runtime');
      animation.solveTwoBone(hip, ankle, bend, thigh, shin, solution);
      const knee = visual.knee.set(solution.elbow[0], solution.elbow[1], solution.elbow[2]);
      ankle.set(solution.end[0], solution.end[1], solution.end[2]);
      const metric = visual.legMetrics[solutionIndex];
      metric.residual = solution.residual; metric.upperError = solution.upperError; metric.lowerError = solution.lowerError;
      const upper = visual.thighTurn.setFromUnitVectors(visual.down, bend.copy(knee).sub(hip).normalize());
      const lower = visual.shinTurn.setFromUnitVectors(visual.down, bend.copy(ankle).sub(knee).normalize());
      // The shin and upper leg rotate independently. Counter-rotate the boot
      // around its actual hinge so the sole stays flat through stance changes.
      mesh.position.copy(hip);
      mesh.quaternion.identity();
      hipBone.quaternion.copy(upper);
      kneeBone.position.copy(knee).sub(hip).applyQuaternion(visual.quaternion.copy(upper).invert());
      kneeBone.quaternion.copy(visual.quaternion).multiply(lower);
      ankleBone.position.copy(ankle).sub(knee).applyQuaternion(visual.quaternion.copy(lower).invert());
      ankleBone.quaternion.copy(visual.quaternion);
    }

    function setLegPose(unit, gait, crouch, prone, air, dt) {
      const visual = unit.riptideVisual;
      if (!visual) return;
      if (!animation) throw new Error('Shared animation foundation was not loaded before the Riptide visual runtime');
      const blend = Math.min(1, Math.max(0, dt) * 15);
      const stance = visual.stance;
      stance.gait = mix(stance.gait, gait, blend);
      // Normalize before interpolation so simultaneous legacy flags do not
      // produce a pose that neither Offline nor phone-host can reproduce.
      animation.normalizeStance(crouch, prone, visual.targetStance);
      stance.crouch = mix(stance.crouch, visual.targetStance.crouch, blend);
      stance.prone = mix(stance.prone, visual.targetStance.prone, blend);
      stance.stand = 1 - stance.crouch - stance.prone;
      stance.air = mix(stance.air, air, blend);
    }

    function preparePose(unit) {
      if (unit && unit.riptideVisual) syncLimbs(unit);
    }

    // Ashfall's authored arm lengths require a small visual weapon adjustment.
    // Hit proxies keep their original weapon targets, computed by the caller first.
    let weaponFitScratch;
    const weaponFitOptions = {margin: .005, maxShift: .14, leftActive: true};
    function fitWeapon(unit, rightTarget, leftTarget, THREE) {
      const visual = unit.riptideVisual, gun = unit.worldGun, torso = visual.meshes[0];
      const scratch = weaponFitScratch ||= {
        right: new THREE.Vector3(), left: new THREE.Vector3(),
        rightOffset: new THREE.Vector3(), leftOffset: new THREE.Vector3(), result: {}
      };
      scratch.right.copy(unit.armRShoulder).applyQuaternion(torso.quaternion).add(torso.position);
      scratch.left.copy(unit.armLShoulder).applyQuaternion(torso.quaternion).add(torso.position);
      scratch.rightOffset.copy(rightTarget).sub(gun.position);
      scratch.leftOffset.copy(leftTarget).sub(gun.position);
      const [right, left] = visual.armRigs;
      const fit = animation.fitWeaponRoot(gun.position, scratch.rightOffset, scratch.leftOffset,
        scratch.right, scratch.left, right.upperLength + right.lowerLength,
        left.upperLength + left.lowerLength, weaponFitOptions, scratch.result);
      if (!fit.feasible) return;
      visual.weaponFitBase.copy(gun.position);
      visual.weaponFitApplied = true;
      gun.position.set(fit.x, fit.y, fit.z);
      rightTarget.copy(scratch.rightOffset).add(gun.position);
      leftTarget.copy(scratch.leftOffset).add(gun.position);
    }

    function posePrepared(unit, rightTarget, leftTarget) { return pose(unit, rightTarget, leftTarget, true); }

    function pose(unit, rightTarget, leftTarget, prepared) {
      const visual = unit.riptideVisual;
      if (!visual) return;
      if (!prepared) syncLimbs(unit);
      for (let i = 0; i < 2; i++) {
        const mesh = visual.meshes[i + 3], rig = visual.asset.armRigs[i];
        const shoulder = i === 0 ? unit.armRShoulder : unit.armLShoulder;
        const target = i === 0 ? rightTarget : leftTarget;
        const torso = visual.meshes[0];
        mesh.position.copy(shoulder).applyQuaternion(torso.quaternion).add(torso.position);
        const ray = visual.direction.copy(target).sub(mesh.position);
        const distance = ray.length();
        if (!Number.isFinite(distance)) continue;
        const {upperLength, lowerLength} = rig;
        const pole = visual.pole.copy(rig.elbow).applyQuaternion(torso.quaternion);
        const targetLocal = visual.direction.copy(target).sub(mesh.position);
        const solution = visual.armSolutions[i];
        animation.solveTwoBone(visual.armOrigin, targetLocal, pole, upperLength, lowerLength, solution);
        const elbowX = solution.elbow[0], elbowY = solution.elbow[1], elbowZ = solution.elbow[2];
        const endX = solution.end[0], endY = solution.end[1], endZ = solution.end[2];
        const metric = visual.armMetrics[i];
        metric.residual = solution.residual; metric.upperError = solution.upperError; metric.lowerError = solution.lowerError;
        const [upper, lower, hand] = mesh.skeleton.bones;
        lower.position.set(elbowX, elbowY, elbowZ);
        hand.position.set(endX, endY, endZ);
        upper.quaternion.setFromUnitVectors(rig.upperAxis, visual.armAxis.set(elbowX, elbowY, elbowZ).normalize());
        lower.quaternion.setFromUnitVectors(rig.lowerAxis, visual.armAxis.set(endX - elbowX, endY - elbowY, endZ - elbowZ).normalize());
        // Rotate the painted glove with the forearm. The fixed fingers remain
        // a visual approximation of contact on individual firearm grips.
        hand.quaternion.copy(lower.quaternion);
      }
    }

    function preview(THREE, asset) {
      const group = new THREE.Group();
      bindings.forEach(([name, , pivot], index) => {
        const mesh = new THREE.Mesh(asset.parts[index], asset.mat);
        mesh.name = name;
        mesh.position.set(pivot[0] / scale[0], pivot[1] / scale[1], pivot[2] / scale[2]);
        group.add(mesh);
      });
      return group;
    }

    function hitEffect(unit, on) {
      const {asset, meshes} = unit.riptideVisual;
      meshes.forEach(mesh => {
        mesh.material = mesh.isSkinnedMesh ? (on ? asset.skinHurt : asset.skinMat) : (on ? asset.hurt : asset.mat);
      });
    }

    const api = {decode, create, load, dispose, eligible, apply, preparePose, posePrepared, pose, preview, setLegPose, hitEffect, fitWeapon: id === 'ashfall' ? fitWeapon : null, sha256};
    return api;
  }

  const file = 'riptide-stylized.glb';
  const sha256 = '23760f65a95891b788ddf06d638fd4b73e281d8ea6dcbd99a72863d13796b94e';
  const bindings = [
    ['Body', 'body', [0, 0, 0]],
    ['Left leg', 'legs', [-.14, .867, 0]],
    ['Right leg', 'legR', [.14, .867, 0]],
    ['Right arm', 'armR', [.21716707675962152, 1.458200547516355, .02364241782552316]],
    ['Left arm', 'armL', [-.21716707675962152, 1.458200547516355, .02364241782552316]]
  ];
  const scale = [1, 1.02, 1];
  // Exact hand centers from the approved bind, in the arm's unscaled coordinates.
  const rightWrist = [.004180681514028783, -.19429567884996568, -.33186679871101415];
  const leftWrist = [.3343235315245498, -.14635509962695248, -.4452391335041047];
  // The authored elbows from limbs.cjs converted to shoulder-local GLB units.
  const elbows = [
    [.08783292324037847, -.2747064191336815, -.08064241782552316],
    [-.07283292324037846, -.2345103407023088, -.16764241782552314]
  ];
  // Bind-space distances measured from the frozen hip, through the knee pad,
  // to the boot hinge. The lowest vertex of a flat foot is .84 below the hip.
  const thigh = .397, shin = .293, ankleHeight = .153;
  const riptide = createVisualRuntime({id: 'riptide', team: 'blue', file, sha256, byteLength: 461104,
    bindings, scale, wrists: [rightWrist, leftWrist], elbows, armSections: [[276, 476, 852], [276, 476, 852]],
    thigh, shin, ankleHeight, kneeTransition: .6});
  // Authored bind and triangle sections exported by the 64cbd51 Ashfall build.
  const ashfall = createVisualRuntime({
    "id": "ashfall",
    "team": "red",
    "file": "ashfall-stylized.glb",
    "sha256": "72882060354fde34602a0c966e2d5483fa4488e958a0094698aacd66be65d983",
    "byteLength": 402808,
    "bindings": [
      [
        "Body",
        "body",
        [
          0,
          0,
          0
        ]
      ],
      [
        "Left leg",
        "legs",
        [
          -0.15120000000000003,
          0.867,
          0
        ]
      ],
      [
        "Right leg",
        "legR",
        [
          0.15120000000000003,
          0.867,
          0
        ]
      ],
      [
        "Right arm",
        "armR",
        [
          0.26960054676407225,
          1.4587280550036361,
          -0.0035668576125626175
        ]
      ],
      [
        "Left arm",
        "armL",
        [
          -0.26960054676407225,
          1.4587280550036361,
          -0.0035668576125626175
        ]
      ]
    ],
    "scale": [
      1.08,
      1.02,
      1.08
    ],
    "wrists": [
      [
        -0.023708215211616646,
        -0.19317041618589958,
        -0.30606645108007924
      ],
      [
        0.3636954152322319,
        -0.14681248198136876,
        -0.4208058161955977
      ]
    ],
    "elbows": [
      [
        0.10053442439101226,
        -0.29671140941343777,
        -0.05596308279803039
      ],
      [
        0.14546497755231824,
        -0.17752874330965063,
        -0.22045449236656467
      ]
    ],
    "armSections": [
      [
        278,
        506,
        882
      ],
      [
        278,
        506,
        882
      ]
    ],
    "thigh": 0.4088235294117647,
    "shin": 0.29411764705882354,
    "ankleHeight": 0.14705882352941177,
    "kneeTransition": 1.65
  });
  root.SightlineAshfallVisual = ashfall;
  if (typeof module === 'object' && module.exports) module.exports = riptide;
  else root.SightlineRiptideVisual = riptide;
})(typeof window === 'undefined' ? globalThis : window);
