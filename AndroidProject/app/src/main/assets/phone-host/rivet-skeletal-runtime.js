/* Private Rivet review. The game owns actor movement, the equipped weapon and hit geometry. */
(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./character-animation-foundation.js'));
  else root.SightlineRivetVisual = factory(root.SightlineAnimationFoundation);
})(typeof globalThis === 'object' ? globalThis : this, function (animation) {
  'use strict';

  const profiles = {
    'rivet-cobalt': {team: 'blue', file: 'rivet-cobalt.glb', length: 544376, hash: '46647cbce8cefc7c4c1470578422ae59cd0e8e5e5d0fdb7afeb9e0c1453e44a0'},
    'rivet-ember': {team: 'red', file: 'rivet-ember.glb', length: 544720, hash: '6afb0129b44c5212efeb70106e25291946a84e0f48eaac102057189647f3f2aa'}
  };
  const rosterProfiles = Object.freeze({
    rivet:  {slot:'undertow',team:'blue',name:'Rivet',length:595264,hash:'5eeb00fbe3d225fbf4061b78be0564a454b385740bb6ac7714e58a8bb008749e'},
    tarn:   {slot:'squall',team:'blue',name:'Tarn',length:548580,hash:'ccc3958f816172cce2f9130ef234e56d0dca0950a46bac78b1f2a9bd6e94f762'},
    quill:  {slot:'skerry',team:'blue',name:'Quill',length:576912,hash:'38ac7d1d25d4ad5d57f99b0732e615b8a6a9bc01df7ec7c10f9a798f0ee59bb6'},
    vesper: {slot:'x-blue-cleat',team:'blue',name:'Vesper',length:541676,hash:'aa016c78130807bd45c9251e6b94ab8a6d9c8b53754311b2547ad4a41b87c982'},
    cinder: {slot:'smolder',team:'red',name:'Cinder',length:588328,hash:'87a4d2c0c2e61fa0ea3561fa7b6b90c1f4c582d81d93323333bdacdb89395322'},
    moss:   {slot:'flint',team:'red',name:'Moss',length:586116,hash:'e024f8d5ae3c3069250a9dcde047d064d09cda68add40dd91c2c8050b860715c'},
    brick:  {slot:'ember',team:'red',name:'Brick',length:540936,hash:'fa1a3a83dbde1357ddc3fc69ce7348d0d67129c6cfd98b185be8c7d8a1e90bba'},
    dune:   {slot:'x-red-rivet',team:'red',name:'Dune',length:567300,hash:'3f5cf61866c964db8977e65b6eff0de5d3b38328da033a889d6e7c55e358127c'}
  });
  const joints = ['hips','spine1','spine2','neck','head',
    'clav_L','upperarm_L','forearm_L','hand_L','clav_R','upperarm_R','forearm_R','hand_R',
    'thigh_L','shin_L','foot_L','toe_L','thigh_R','shin_R','foot_R','toe_R','weapon'];
  const parents = [-1,0,1,2,3,2,5,6,7,2,9,10,11,0,13,14,15,0,17,18,19,2];
  const clipNames = ['A-pose','Ready','Aim','Crouch','Idle','Walk','Run'];
  const pronePitch = {0:1.34, 1:-.08, 2:-.12, 3:-.66, 4:-.45, 13:-.10, 17:.06};
  const approvedPronePitch = {0:1.49,1:-.13,2:-.19,13:-.06,17:.03};
  const parts = ['body','legs','legR','armR','armL'];
  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
  const handles = new Map(), visuals = new Set(), converted = new Map(), nativeCostumes = new Map();
  const hollowedAssets = new Map(), hollowedVisuals = new Set();
  let clipSource;
  let closed = false;

  const check = (ok, label) => { if (!ok) throw new Error('Rivet GLB: ' + label); };
  function decode(THREE, buffer) {
    check(buffer.byteLength >= 28 && buffer.byteLength <= 1_000_000, 'file bounds');
    const bytes = new DataView(buffer);
    const u32 = n => bytes.getUint32(n, true);
    const end = 20 + u32(12), start = end + 8;
    check(u32(0) === 0x46546c67 && u32(4) === 2 && u32(8) === buffer.byteLength &&
      end % 4 === 0 && start < buffer.byteLength && u32(16) === 0x4e4f534a &&
      u32(end + 4) === 0x004e4942 && start + u32(end) === buffer.byteLength, 'invalid chunks');
    const doc = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 20, end - 20)));
    const binLength = doc.buffers?.[0]?.byteLength;
    check(doc.asset?.version === '2.0' && doc.buffers.length === 1 && !doc.buffers[0].uri &&
      Number.isInteger(binLength) && binLength > 0 && u32(end) - binLength >= 0 &&
      u32(end) - binLength <= 3 && !doc.extensionsUsed?.length, 'unsupported container');

    function region(index) {
      const v = doc.bufferViews[index];
      check(v?.buffer === 0 && !v.byteStride && Number.isInteger(v.byteOffset) &&
        Number.isInteger(v.byteLength) && v.byteOffset >= 0 && v.byteLength > 0 &&
        v.byteOffset + v.byteLength <= binLength, 'invalid buffer view');
      return v;
    }
    const access = (index, type, width, ArrayType, componentType, normalized = false) => {
      const a = doc.accessors[index];
      check(a?.type === type && a.componentType === componentType && !a.sparse &&
        !!a.normalized === normalized && !a.byteOffset && Number.isInteger(a.count) && a.count > 0, 'invalid accessor');
      const v = region(a.bufferView);
      check(v.byteOffset % ArrayType.BYTES_PER_ELEMENT === 0 &&
        a.count * width * ArrayType.BYTES_PER_ELEMENT === v.byteLength, 'invalid accessor span');
      const data = new ArrayType(buffer, start + v.byteOffset, a.count * width);
      check(data.every(Number.isFinite), 'non-finite channel');
      return data;
    };
    const float = (i, type, width) => access(i, type, width, Float32Array, 5126);
    const skin = doc.skins?.[0];
    check(doc.skins.length === 1 && skin.skeleton === 0 && skin.joints.length === joints.length &&
      doc.nodes.length === joints.length + 1 && doc.nodes[22].mesh === 0 &&
      doc.nodes[22].skin === 0 && !doc.nodes[22].translation && !doc.nodes[22].rotation &&
      !doc.nodes[22].scale && !doc.nodes[22].matrix, 'invalid skin or mesh node');
    const inverse = float(skin.inverseBindMatrices, 'MAT4', 16);
    check(inverse.length === joints.length * 16, 'wrong bind matrix count');
    const translations = joints.map((name, i) => {
      const n = doc.nodes[i], children = [];
      parents.forEach((parent, child) => { if (parent === i) children.push(child); });
      check(skin.joints[i] === i && n.name === name && !n.scale && !n.matrix &&
        n.translation?.length === 3 && n.translation.every(Number.isFinite) &&
        n.rotation?.join(',') === '0,0,0,1' &&
        (n.children || []).join(',') === children.join(','), 'unexpected bind for ' + name);
      return n.translation;
    });
    const world = translations.map((p, i) => {
      const v = new THREE.Vector3().fromArray(p);
      if (parents[i] >= 0) for (let j = parents[i]; j >= 0; j = parents[j]) v.add(new THREE.Vector3().fromArray(translations[j]));
      const expected = new THREE.Matrix4().makeTranslation(-v.x, -v.y, -v.z).elements;
      check(expected.every((x, k) => Math.abs(x - inverse[i * 16 + k]) < .00001), 'inverse bind mismatch for ' + joints[i]);
      return v;
    });
    const source = doc.images?.[0], sampler = doc.samplers?.[0];
    check(doc.images.length === 1 && doc.textures?.length === 1 &&
      source.mimeType === 'image/png' && !source.uri && doc.textures[0].source === 0 &&
      doc.textures[0].sampler === 0 && sampler.magFilter === 9728 && sampler.minFilter === 9987 &&
      sampler.wrapS === 10497 && sampler.wrapT === 10497, 'unexpected camo texture');
    const image = region(source.bufferView);
    const png = new Uint8Array(buffer, start + image.byteOffset, image.byteLength).slice();
    const header = new DataView(png.buffer);
    const atlasSize = png.length > 24 ? header.getUint32(16) : 0;
    check((atlasSize === 128 || atlasSize === 256) && header.getUint32(0) === 0x89504e47 &&
      header.getUint32(20) === atlasSize, 'unexpected PNG header');

    const materials = doc.materials.map((m, i) => {
      const p = m.pbrMetallicRoughness, textured = p.baseColorTexture?.index === 0;
      const color = p.baseColorFactor, emissive = m.emissiveFactor || [0,0,0];
      check(!m.extensions && (!m.alphaMode || m.alphaMode === 'OPAQUE') && !m.doubleSided &&
        !m.normalTexture && !m.occlusionTexture && !m.emissiveTexture && !p.metallicRoughnessTexture &&
        (textured || i !== 0 && !p.baseColorTexture) &&
        color?.length === 4 && color[3] === 1 && emissive.length === 3 &&
        [...color, ...emissive, p.roughnessFactor, p.metallicFactor].every(x => Number.isFinite(x) && x >= 0 && x <= 1), 'unsupported material');
      return {color: color.slice(0, 3), surface: [p.roughnessFactor, p.metallicFactor, textured ? 1 : 0], emissive};
    });
    const primitives = doc.meshes[0].primitives;
    check(doc.meshes.length === 1 && primitives.length >= 12 && primitives.length <= 17 &&
      materials.length >= primitives.length && materials.length <= 17, 'unexpected primitive count');
    const raw = primitives.map(p => {
      const a = p.attributes;
      check((p.mode ?? 4) === 4 && !p.targets?.length && Number.isInteger(p.material) && !!materials[p.material], 'unsupported primitive');
      const pos = float(a.POSITION,'VEC3',3), count = pos.length / 3;
      const norm = float(a.NORMAL,'VEC3',3), uv = a.TEXCOORD_0 === undefined ? null : float(a.TEXCOORD_0,'VEC2',2);
      const skinIndex = access(a.JOINTS_0,'VEC4',4,Uint8Array,5121);
      const weights = access(a.WEIGHTS_0,'VEC4',4,Uint8Array,5121,true);
      const index = access(p.indices,'SCALAR',1,Uint16Array,5123);
      check(norm.length === pos.length && (!uv || uv.length === count * 2) && (!materials[p.material].surface[2] || !!uv) &&
        skinIndex.length === weights.length && weights.length === count * 4 &&
        index.length % 3 === 0 && index.every(v => v < count) && skinIndex.every(v => v < joints.length), 'invalid mesh channels');
      const weapon = new Uint8Array(count);
      for (let v = 0; v < count; v++) {
        const k = v * 4;
        let sum = 0, weaponWeight = 0;
        for (let q = k; q < k + 4; q++) { sum += weights[q]; if (skinIndex[q] === 21) weaponWeight += weights[q]; }
        check(sum === 255 && (weaponWeight === 0 || weaponWeight === 255), 'invalid or mixed weapon weights');
        const n = v * 3;
        check(Math.abs(Math.hypot(norm[n], norm[n+1], norm[n+2]) - 1) < .004, 'invalid mesh normal');
        weapon[v] = weaponWeight ? 1 : 0;
      }
      return {pos, norm, uv, skinIndex, weights, index, weapon, count, material: materials[p.material]};
    });
    const clips = Object.create(null);
    check(doc.animations?.length === clipNames.length, 'wrong animation count');
    for (const a of doc.animations) {
      check(clipNames.includes(a.name) && !clips[a.name] && a.channels.length === 24, 'invalid animation');
      const rotation = [], position = [];
      let duration = 0;
      for (const c of a.channels) {
        const track = a.samplers[c.sampler], bone = c.target.node, isRotation = c.target.path === 'rotation';
        const channels = isRotation ? rotation : position, size = isRotation ? 4 : 3;
        check(track.interpolation === 'LINEAR' && Number.isInteger(bone) && bone >= 0 && bone < joints.length &&
          !channels[bone] && (isRotation || c.target.path === 'translation' && (bone === 0 || bone === 21)), 'unsupported animation track');
        const times = float(track.input,'SCALAR',1).slice(), values = float(track.output,isRotation?'VEC4':'VEC3',size).slice();
        check(times.length >= 2 && times[0] === 0 && times.every((t,i) => i === 0 || t > times[i-1]) &&
          values.length === times.length * size, 'invalid keyframes');
        for (let i = 0; isRotation && i < values.length; i += 4) {
          check(Math.abs(Math.hypot(values[i],values[i+1],values[i+2],values[i+3]) - 1) < .002, 'invalid keyframe quaternion');
        }
        channels[bone] = {times, values};
        duration = Math.max(duration, times[times.length - 1]);
      }
      check(rotation.filter(Boolean).length === 22 && position[0] && position[21] && duration <= 4, 'incomplete clip');
      clips[a.name] = {rotation, position, duration};
    }
    return {translations, inverse: inverse.slice(), world, raw, png, clips};
  }

  // Rebind the continuous fabric around each knee over an anatomical
  // transition measured from its actual bind. Preserve the original hip,
  // boot and kit influences and leave all authoritative geometry alone.
  function bindJointFabric(geometry,parent,center,halfWidth) {
    const {position,skinIndex,skinWeight}=geometry.attributes;
    const joint=skinIndex.array, weights=skinWeight.array;
    for(let i=0;i<position.count;i++){
      const t=(center+halfWidth-position.getY(i))/(2*halfWidth);
      if(t<=0||t>=1)continue;
      let parentSlot=-1,childSlot=-1,duplicate=false;
      const base=i*4;
      for(let k=base;k<base+4;k++){
        if(joint[k]===parent&&(weights[k]||parentSlot<0)){
          duplicate||=parentSlot>=0&&weights[k]>0&&weights[parentSlot]>0;
          parentSlot=k;
        }else if(joint[k]===parent+1&&(weights[k]||childSlot<0)){
          duplicate||=childSlot>=0&&weights[k]>0&&weights[childSlot]>0;
          childSlot=k;
        }
      }
      if(duplicate||parentSlot<0&&childSlot<0)continue;
      const sum=(parentSlot<0?0:weights[parentSlot])+(childSlot<0?0:weights[childSlot]);
      if(sum<192)continue;
      if(parentSlot<0||childSlot<0){
        let spare=base;
        while(spare<base+4&&(weights[spare]||spare===parentSlot||spare===childSlot))spare++;
        if(spare===base+4)continue;
        if(parentSlot<0){parentSlot=spare;joint[spare]=parent;}
        else{childSlot=spare;joint[spare]=parent+1;}
      }
      const fromSource=weights[childSlot]/sum;
      const influence=animation.smooth01(Math.min(t,1-t)/.16);
      const child=Math.round(sum*(fromSource+(animation.smooth01(t)-fromSource)*influence));
      weights[childSlot]=child;weights[parentSlot]=sum-child;
    }
  }

  function geometry(THREE, raw) {
    const positions = [], normals = [], uv = [], bones = [], weights = [], colors = [],
      surfaces = [], glow = [], indices = [], soles = new Map();
    let originalTriangles = 0, weaponTriangles = 0;
    for (const p of raw) {
      const vertexIds = new Int32Array(p.count).fill(-1);
      originalTriangles += p.index.length / 3;
      for (let i = 0; i < p.index.length; i += 3) {
        const [a,b,c] = p.index.subarray(i, i + 3);
        check(p.weapon[a] === p.weapon[b] && p.weapon[b] === p.weapon[c], 'mixed weapon triangle');
        if (p.weapon[a]) { weaponTriangles++; continue; }
        for (const vertex of [a,b,c]) {
          if (vertexIds[vertex] < 0) {
            const offset = vertex * 3, index = positions.length / 3;
            vertexIds[vertex] = index;
            const x = p.pos[offset], y = p.pos[offset+1], z = p.pos[offset+2];
            positions.push(x,y,z);
            normals.push(...p.norm.subarray(offset, offset+3));
            uv.push(p.uv?.[vertex*2] ?? 0, p.uv?.[vertex*2+1] ?? 0);
            colors.push(...p.material.color);
            surfaces.push(...p.material.surface);
            glow.push(...p.material.emissive);
            for (let j = vertex * 4; j < vertex * 4 + 4; j++) { bones.push(p.skinIndex[j]); weights.push(p.weights[j]); }
            // Prone rotates the boots through a quarter turn. Contact can be
            // at the toe or the exterior edge, so retain the boot points.
            if (y <= .19) soles.set([x,y,z].join(','),index);
          }
          indices.push(vertexIds[vertex]);
        }
      }
    }
    check(positions.length / 3 < 65536 && soles.size > 0 && weaponTriangles > 0, 'invalid assembled character');
    const g = new THREE.BufferGeometry(), buffer = (name, values, width, Type, normalized = false) =>
      g.setAttribute(name, new THREE.BufferAttribute(new Type(values), width, normalized));
    buffer('position',positions,3,Float32Array); buffer('normal',normals,3,Float32Array);
    buffer('uv',uv,2,Float32Array); buffer('skinIndex',bones,4,Uint8Array);
    buffer('skinWeight',weights,4,Uint8Array,true);
    buffer('color',colors,3,Float32Array); buffer('rivetSurface',surfaces,3,Float32Array);
    buffer('rivetGlow',glow,3,Float32Array);
    g.setIndex(new THREE.BufferAttribute(new Uint16Array(indices),1));
    g.computeBoundingSphere();
    g.boundingSphere.center.set(0,.95,0);
    g.boundingSphere.radius = 1.65; // Limits include authored reach and the prone pose.
    return {g, soles: [...soles.values()], originalTriangles, weaponTriangles};
  }

  function create(THREE, decoded, texture) {
    const result = geometry(THREE, decoded.raw);
    for(const joint of [13,17]){
      const [hip,knee,ankle]=decoded.world.slice(joint,joint+3);
      bindJointFabric(result.g,joint,knee.y,.46*Math.min(hip.distanceTo(knee),knee.distanceTo(ankle)));
    }
    texture.flipY = false; texture.encoding = THREE.sRGBEncoding;
    texture.magFilter = THREE.NearestFilter; texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping; texture.needsUpdate = true;
    const mat = new THREE.MeshStandardMaterial({map: texture, color: 0xffffff, vertexColors: true});
    mat.skinning = true;
    const hurt = mat.clone();
    hurt.skinning = true; hurt.emissive.setHex(0x992211);
    function paint(shader, renderer) {
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 rivetSurface; attribute vec3 rivetGlow; varying vec3 vRivetSurface; varying vec3 vRivetGlow;')
        .replace('#include <color_vertex>', '#include <color_vertex>\nvRivetSurface = rivetSurface; vRivetGlow = rivetGlow;');
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vRivetSurface; varying vec3 vRivetGlow;')
        .replace('#include <map_fragment>', 'if (vRivetSurface.z > 0.5) diffuseColor *= mapTexelToLinear(texture2D(map, vUv));')
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vRivetSurface.x;')
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vRivetSurface.y;')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vRivetGlow;');
      const target = renderer.getRenderTarget();
      if ((target ? target.texture.encoding : renderer.outputEncoding) === THREE.LinearEncoding)
        shader.fragmentShader = shader.fragmentShader.replace('#include <encodings_fragment>','gl_FragColor = LinearTosRGB( gl_FragColor );');
    }
    mat.onBeforeCompile = hurt.onBeforeCompile = paint;
    const previewMat=mat.clone();
    previewMat.skinning=false; previewMat.onBeforeCompile=paint;
    const {translations, inverse, clips} = decoded;
    return {...result, translations, inverse, clips, mat, hurt, previewMat, runtime: api, id: null, rootY: translations[0][1],
      dispose() { result.g.dispose(); mat.dispose(); hurt.dispose(); previewMat.dispose(); texture.dispose(); }};
  }

  async function fetchDecoded(THREE, profile) {
    const controller = new AbortController(), timer = setTimeout(() => controller.abort(),8000);
    const bytes = await fetch(profile.file, {credentials:'same-origin', signal:controller.signal})
      .then(response => {
        if (!response.ok) throw new Error('Rivet review asset unavailable (' + response.status + ')');
        return response.arrayBuffer();
      }).finally(() => clearTimeout(timer));
    check(bytes.byteLength === profile.length, 'unrecognized file length');
    if (globalThis.crypto?.subtle) {
      const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
      check(Array.from(hash, n => n.toString(16).padStart(2,'0')).join('') === profile.hash, 'unexpected SHA-256');
    }
    return decode(THREE, bytes);
  }

  function load(THREE, id) {
    const roster = Object.hasOwn(rosterProfiles,id) ? rosterProfiles[id] : null;
    const profile = roster ? {...roster,file:'operators/'+id+'.glb'} : Object.hasOwn(profiles,id) ? profiles[id] : null;
    if (!profile || closed) return Promise.resolve(null);
    if (handles.has(id)) return handles.get(id);
    const pending = (async () => {
      const decoded = await fetchDecoded(THREE, profile);
      const url = URL.createObjectURL(new Blob([decoded.png], {type:'image/png'}));
      try {
        const image = await new Promise((resolve, reject) => {
          const image = new Image(); image.onload = () => resolve(image);
          image.onerror = () => reject(new Error('Rivet camo did not decode'));
          image.src = url;
        });
        if(closed)return null;
        const asset=create(THREE,decoded,new THREE.Texture(image));
        if(roster){asset.id=id;asset.roster=roster;}
        return asset;
      } finally { URL.revokeObjectURL(url); }
    })();
    handles.set(id, pending);
    return pending;
  }

  function eligible(op) {
    const profile = op && Object.hasOwn(profiles, op.id) && profiles[op.id];
    return !!profile && op.team === profile.team && !op.zombie;
  }

  // Keep each part's original vertices, UVs, normals and weave. Only change
  // coordinate basis, re-index the draw and map the existing weight channels.
  function convertApproved(THREE, source, clips, clipRootY) {
    const {id, bindings, scale, thigh, shin} = source.bind;
    check(id === 'riptide' || id === 'ashfall', 'unsupported approved bind');
    const modelPoint = p => [-p[0], p[1], -p[2]];
    const pivot = i => modelPoint(bindings[i][2].map((v, k) => v / scale[k]));
    const [leftHip,rightHip,rightShoulder,leftShoulder] = [1,2,3,4].map(pivot);
    const world = Array.from({length:joints.length}, () => [0,0,0]);
    world[0] = [0,leftHip[1],0];
    world[1] = [0,1.05,0];
    world[2] = [0,1.25,0];
    // The face, helmet and cowl were authored together. Bind the full head
    // assembly with the torso to avoid splitting intersecting garment seams.
    world[3] = [0,1.48,0]; world[4] = [0,1.57,0];
    for (const [side,shoulder,hip,armRig] of [
      [0,leftShoulder,leftHip,source.armRigs[1]], [1,rightShoulder,rightHip,source.armRigs[0]]
    ]) {
      const arm = 6 + 4*side, leg = 13 + 4*side;
      const add = offset => modelPoint(offset.toArray()).map((v,k) => v + shoulder[k]);
      world[arm-1] = [shoulder[0]*.24,shoulder[1],shoulder[2]];
      world[arm] = shoulder; world[arm+1] = add(armRig.elbow); world[arm+2] = add(armRig.wrist);
      world[leg] = hip;
      world[leg+1] = [hip[0],hip[1]-thigh,hip[2]];
      world[leg+2] = [hip[0],hip[1]-thigh-shin,hip[2]];
      world[leg+3] = [hip[0],hip[1]-thigh-shin-.09,hip[2]+.12];
    }
    world[21] = [0,1.27,.2];
    const inverse = Float32Array.from(world.flatMap(p => new THREE.Matrix4().makeTranslation(...p.map(x => -x)).elements));
    const translations = world.map((p,i) => p.map((v,k) => v - (world[parents[i]]?.[k] ?? 0)));
    const map = [[2],[13,14,15],[17,18,19],[10,11,12],[6,7,8]];
    const count = source.parts.reduce((sum,g) => sum+g.attributes.position.count,0);
    check(count < 65536, 'approved model requires 32-bit indices');
    const position = new Float32Array(count*3), normal = new Float32Array(count*3), uv = new Float32Array(count*2);
    const index = new Uint16Array(source.parts.reduce((sum,g) => sum+g.index.count,0));
    const bones = new Uint8Array(count*4), weights = new Uint8Array(count*4), contacts = new Map();
    let offset = 0, indexOffset = 0;
    for (const [part,g] of source.parts.entries()) {
      const {position:p, normal:n, uv:t, skinIndex, skinWeight} = g.attributes;
      const bind = pivot(part);
      for (let i=0;i<p.count;i++) {
        const v = offset+i, x = bind[0]-p.getX(i), y = bind[1]+p.getY(i), z = bind[2]-p.getZ(i);
        position.set([x,y,z],v*3); normal.set([-n.getX(i),n.getY(i),-n.getZ(i)],v*3);
        uv.set([t.getX(i),t.getY(i)],v*2);
        let remaining=255, strongest=0;
        for (let k=0;k<4;k++) {
          const channel = v*4+k, value = part === 0 ? (k===0 ? 1 : 0) : skinWeight.array[i*4+k];
          const weight = Math.floor(255*value);
          if (weight>weights[v*4+strongest]) strongest=k;
          weights[channel]=weight; remaining-=weight;
          bones[channel]=map[part][part===0 ? 0 : skinIndex.array[i*4+k]];
        }
        weights[v*4+strongest]+=remaining;
        // Riptide lower leg fabric can pass below the sole during running.
        if ((part===1||part===2)&&y<=(id==='riptide'?.48:.23)) contacts.set([x,y,z].join(','),v);
      }
      for (const local of g.index.array) index[indexOffset++]=offset+local;
      offset+=p.count;
    }
    const g = new THREE.BufferGeometry();
    for (const [name,data,width,normalized] of [
      ['position',position,3],['normal',normal,3],['uv',uv,2],['skinIndex',bones,4],['skinWeight',weights,4,true]
    ]) g.setAttribute(name,new THREE.BufferAttribute(data,width,normalized));
    g.setIndex(new THREE.BufferAttribute(index,1));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0,.93,0),1.65);
    for(const joint of [13,17]){
      bindJointFabric(g,joint,world[joint+1][1],.46*Math.min(thigh,shin));
      // Soften the pant-to-boot cuff around the ankle. The hard heel and
      // toe stay outside this band and retain their original foot weights.
      bindJointFabric(g,joint+1,world[joint+2][1]+.04,.10);
    }
    return {id,g,soles:[...contacts.values()],translations,inverse,clips,clipRootY,rootY:leftHip[1],
      mat:source.skinMat,hurt:source.skinHurt,runtime:api,source,
      dispose() { g.dispose(); }};
  }

  function donorClips(THREE) {
    return clipSource ||= handles.get('rivet-cobalt')?.then(asset => asset && {clips:asset.clips,rootY:asset.rootY}) ||
      fetchDecoded(THREE, profiles['rivet-cobalt']).then(({clips,translations}) => ({clips,rootY:translations[0][1]}));
  }

  async function upgrade(THREE, source) {
    if (!source?.bind || closed) return null;
    if (converted.has(source)) return converted.get(source);
    const pending = (async () => {
      const donor = await donorClips(THREE);
      return closed || !donor ? null : convertApproved(THREE,source,donor.clips,donor.rootY);
    })();
    converted.set(source,pending);
    return pending;
  }

  function cookCostume(THREE, id, tpl, donor) {
    if (!tpl?.skeletalBind || !donor || closed) return null;
    if (nativeCostumes.has(tpl)) return nativeCostumes.get(tpl);
    const {leftElbow,rightElbow,leg} = tpl.skeletalBind;
    const point = ([x,y,z]) => new THREE.Vector3(-x,y,-z);
    const world = Array.from({length:joints.length},()=>new THREE.Vector3());
    world[0].y = .85; world[1].y = 1.05; world[2].y = 1.25;
    world[3].y = 1.48; world[4].y = 1.57;
    world[21].set(0,1.27,.2);
    const inputs = [{geometry:tpl.body, offset:new THREE.Vector3(), skin:()=>[2,2,0], body:true}];
    for (const [sign,left,shoulder,elbow,hand] of [
      [-1,true,tpl.armLAnchor,leftElbow,tpl.handL],[1,false,tpl.armRAnchor,rightElbow,tpl.handR]
    ]) {
      const arm = left ? 6 : 10, thigh = left ? 13 : 17;
      const hip = point([sign*.14,.85,0]);
      world[thigh].copy(hip).x -= sign*leg.spread;
      world[thigh+1].copy(point(leg.knee)).add(world[thigh]);
      world[thigh+2].copy(point(leg.ankle)).add(world[thigh]);
      world[thigh+3].copy(point(leg.toe)).add(world[thigh]);
      const s = world[arm].copy(point(shoulder)), e = world[arm+1].copy(point(elbow));
      const w = world[arm+2].copy(point(hand.offset)).add(s);
      world[arm-1].set(.24*s.x,s.y,s.z);
      const upper = e.clone().sub(s).normalize(), lower = w.clone().sub(e).normalize();
      const hinge = upper.clone().add(lower).normalize(), relative = new THREE.Vector3();
      // Blend across the authored section planes. Rigid gear follows its
      // tagged joint instead of deforming with nearby cloth.
      inputs.push({geometry:left?tpl.armL:tpl.armR, offset:s, skin:(p,region)=>{
        if (region) return [arm+region-1,arm+region-1,0];
        const fromShoulder = relative.copy(p).sub(s).dot(upper);
        if (fromShoulder < .055) return [2,arm,animation.smooth01((fromShoulder+.04)/.095)];
        const fromElbow = relative.copy(p).sub(e).dot(hinge);
        return [arm,arm+1,animation.smooth01((fromElbow+.055)/.11)];
      }});
      inputs.push({geometry:left?tpl.legL:tpl.legR, offset:hip, ground:true, skin:(p,region)=>{
        if (region) { const joint = thigh+3-region; return [joint,joint,0]; }
        const knee = world[thigh+1].y, ankle = world[thigh+2].y;
        if (p.y < ankle+.05) return [thigh+1,thigh+2,animation.smooth01((ankle+.05-p.y)/.10)];
        if (p.y > hip.y-.09) return [0,thigh,animation.smooth01((hip.y+.025-p.y)/.115)];
        return [thigh,thigh+1,animation.smooth01((knee+.09-p.y)/.18)];
      }});
    }
    const count = inputs.reduce((sum,{geometry})=>sum+geometry.attributes.position.count,0);
    check(count < 65536,'costume requires 32-bit indices');
    const position = new Float32Array(count*3), normal = new Float32Array(count*3), color = new Float32Array(count*3);
    const uv = new Float32Array(count*2), bones = new Uint8Array(count*4), weights = new Uint8Array(count*4);
    const index = new Uint16Array(inputs.reduce((sum,{geometry})=>sum+geometry.index.count,0));
    let offset=0, indexOffset=0;
    const contacts = new Map(), vertex = new THREE.Vector3();
    const shin = joint => joint === 14 || joint === 18;
    for (const {geometry,offset:origin,skin,ground,body} of inputs) {
      const {position:p,normal:n,uv:t,color:c} = geometry.attributes;
      uv.set(t.array,offset*2); color.set(c.array,offset*3);
      for (let i=0;i<p.count;i++) {
        const v=offset+i;
        vertex.set(origin.x-p.getX(i),origin.y+p.getY(i),origin.z-p.getZ(i));
        vertex.toArray(position,v*3);
        normal.set([-n.getX(i),n.getY(i),-n.getZ(i)],v*3);
        const region = geometry.userData.skinRegions?.[i] || 0;
        const [first,second,blend] = skin(vertex,region);
        const jointWeight = Math.round(255*blend);
        bones[v*4]=first; bones[v*4+1]=second;
        weights[v*4]=255-jointWeight; weights[v*4+1]=jointWeight;
        // The retired native uniforms include rigid shin panels. During a run
        // their lower edge can lead the toe even when it binds above the boot.
        if (ground && (vertex.y <= .18 || (shin(first) && jointWeight < 255) || (shin(second) && jointWeight > 0))) {
          contacts.set([vertex.x,vertex.y,vertex.z,first,second,jointWeight].join(','),v);
        }
      }
      const corners=geometry.index.array;
      for (let i=0;i<corners.length;i+=3) {
        const a=corners[i], b=corners[i+1], c=corners[i+2];
        // v12.8 emits two painted lip overlays in head-local Y, beneath
        // the boots. Keep the actual painted face and the original hit mesh.
        if (body && geometry.userData.skinRegions[a] && p.getY(a)<.1) continue;
        index[indexOffset++]=a+offset; index[indexOffset++]=b+offset; index[indexOffset++]=c+offset;
      }
      offset+=p.count;
    }
    const g = new THREE.BufferGeometry();
    for (const [name,data,size,normalized] of [
      ['position',position,3],['normal',normal,3],['uv',uv,2],['color',color,3],
      ['skinIndex',bones,4],['skinWeight',weights,4,true]
    ]) g.setAttribute(name,new THREE.BufferAttribute(data,size,normalized));
    g.setIndex(new THREE.BufferAttribute(index.slice(0,indexOffset),1));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0,.93,0),1.65);
    const inverse = Float32Array.from(world.flatMap(p=>new THREE.Matrix4().makeTranslation(-p.x,-p.y,-p.z).elements));
    const translations = world.map((p,i)=>parents[i]<0?p.toArray():p.clone().sub(world[parents[i]]).toArray());
    const asset = {id,native:true,g,inverse,translations,soles:[...contacts.values()],mat:tpl.mat,hurt:tpl.hurt,
      clips:donor.clips,clipRootY:donor.rootY,rootY:world[0].y,runtime:api};
    nativeCostumes.set(tpl,asset);
    return asset;
  }

  function apply(unit, asset, THREE, handApi) {
    const previous = unit.riptideVisual;
    if (previous?.asset === asset) return;
    if (previous?.runtime === api) {
      for (const {hand,parent,position,rotation} of previous.hands) {
        parent.add(hand);
        hand.position.copy(position); hand.quaternion.copy(rotation);
        unit.g.updateWorldMatrix(true,true);
        previous.handApi.bind(hand);
      }
      unit.g.remove(previous.mesh);
      previous.mesh.skeleton.dispose();
      for (const [mesh, visible] of previous.hidden) mesh.visible = visible;
      visuals.delete(previous);
      if (unit.animationRig === previous) unit.animationRig = null;
      unit.riptideVisual = null;
    }
    if (!asset || !unit.tpl || !(asset.roster ? unit.op.id===asset.roster.slot && unit.op.team===asset.roster.team && !unit.op.zombie :
      asset.native ? !unit.op.zombie && !unit.op.reviewProxy : asset.source ? asset.source.runtime.eligible(unit.op) : eligible(unit.op))) return;
    const contact = asset.contact || (asset.contact = compileSoleContacts(asset));
    const bones = joints.map((name, i) => {
      const bone = new THREE.Bone(); bone.name = name; bone.position.fromArray(asset.translations[i]); return bone;
    });
    for (let i = 1; i < bones.length; i++) bones[parents[i]].add(bones[i]);
    const mesh = new THREE.SkinnedMesh(asset.g, asset.mat);
    mesh.name = (asset.id || 'Rivet') + ' skeletal visual';
    mesh.add(bones[0]); mesh.bind(new THREE.Skeleton(bones,
      bones.map((_,i) => new THREE.Matrix4().fromArray(asset.inverse, i * 16))), new THREE.Matrix4());
    mesh.rotation.y = Math.PI;
    mesh.castShadow = !!unit.body.castShadow;
    mesh.raycast = () => {}; // Geometry is cosmetic even if the scene is traversed recursively.
    const hidden = parts.map(key => unit[key]).filter(Boolean).map(part => [part, part.visible]);
    for (const [part] of hidden) part.visible = false;
    unit.g.add(mesh);
    const scratch = () => new THREE.Vector3(), quat = () => new THREE.Quaternion();
    const visual = {
      asset, mesh, bones, meshes: [mesh], hidden, hands: [], handApi, runtime: api, weaponFitBase: scratch(), weaponFitApplied: false,
      modelToActor: mesh.quaternion.clone(), actorToModel: mesh.quaternion.clone().invert(),
      stance: {stand:1,crouch:0,prone:0}, desired:{},
      motion:{speed:0,aim:0,air:0,reloadRelease:0,crouch:0,prone:0},
      motionKeys:['speed','aim','air','reloadRelease','crouch','prone'],
      clock:0, stride:0, aimPitch:0, pending:true, dirty:false, dt:0,
      a: quat(), b: quat(), c: quat(), q: quat(), parentQ: quat(),
      v: scratch(), temp: scratch(), pole: scratch(), origin: scratch(), elbow: scratch(), end: scratch(),
      wrist: scratch(), right: scratch(), left: scratch(), rightOffset: scratch(), leftOffset: scratch(),
      contact, inverseMesh:new THREE.Matrix4(), soleLocal:new THREE.Matrix4(),
      soleTransforms:bones.map((_,i)=>contact.ancestors.includes(i)?new THREE.Matrix4():null),
      floorRows:new Float64Array(bones.length*4),
      fit:{}, fitOptions:{maxShift:.30, iterations:28}, solution:{elbow:[0,0,0],end:[0,0,0]},
      supportRelease:scratch(), releaseOffset:scratch().set(-.035,-.135,.035),
      armResidual:[0,0], floorOffset:0, plant:-1, plantWeight:0,
      anchor:scratch(), plantedError:0,
      previousRoot:scratch(), hasRoot:false, heading:scratch(), stepDirection:scratch(),
      acceleration:0, gait:{weight:0,jog:0,run:0,stride:1.52,contact:.59,lateral:0,forward:0,hipYaw:0}
    };
    const arm = (start, sign) => {
      const upper = bones[start+1].position.clone(), lower = bones[start+2].position.clone();
      return {upper,lower,upperDir:upper.clone().normalize(),lowerDir:lower.clone().normalize(),
        a:upper.length(),b:lower.length(),start,sign,shoulder:scratch()};
    };
    visual.arms = [arm(10,-1), arm(6,1)];
    visual.legs = [13,17].map(start => {
      const upper=bones[start+1].position.clone(), lower=bones[start+2].position.clone();
      const ankle=upper.clone().add(lower).add(bones[start].position).add(bones[0].position);
      return {upper,lower,upperDir:upper.clone().normalize(),lowerDir:lower.clone().normalize(),
        a:upper.length(),b:lower.length(),start,ankle,anchor:scratch(),liftOff:scratch(),stance:false,locked:false,hasLiftOff:false};
    });
    // Reserve room for hip sway and foot roll inside the IK reach envelope.
    visual.contactLeg=visual.legs.reduce((a,b)=>a.a+a.b<=b.a+b.b?a:b);
    visual.maxContactTravel=1.24*(visual.contactLeg.a+visual.contactLeg.b-.012);
    unit.riptideVisual = visual;
    unit.animationRig = visual;
    if (asset.native && handApi) for (const [side,key,spec,parent,bone] of [
      [1,'handRigR',unit.tpl.handR,unit.armR,bones[12]],[-1,'handRigL',unit.tpl.handL,unit.armL,bones[8]]
    ]) {
      let hand = unit[key];
      if (hand?.userData.sourceSpec !== spec) {
        if (hand) {
          hand.traverse(part=>{if(part.isSkinnedMesh)part.skeleton.dispose();});
          hand.parent?.remove(hand);
        }
        hand = unit[key] = handApi.create(THREE,spec,side,'rifle');
      }
      if (!hand || !parent) continue;
      visual.hands.push({hand,parent,position:hand.position.clone(),rotation:hand.quaternion.clone()});
      bone.add(hand); hand.position.set(0,0,0); hand.quaternion.identity();
      unit.g.updateWorldMatrix(true,true);
      handApi.bind(hand);
    }
    visuals.add(visual);
  }

  // Stride in metres, stance fraction, lift and weight transfer are authored
  // per class. They consume measured actor motion and never advance the actor.
  const hollowedProfiles = Object.freeze({
    walker:   {stride:.96,stance:.68,lift:.098,sink:.055,lean:.085,roll:.095,arm:.25,head:.11,hit:.29,knee:[.474,-.012],ankle:[.183,.009]},
    brute:    {stride:1.45,stance:.69,lift:.13,sink:.083,lean:.04,roll:.078,arm:.34,head:.04,hit:.48,knee:[.505,-.012],ankle:[.167,.008]},
    sprinter: {stride:2.02,stance:.49,lift:.23,sink:.11,lean:.20,roll:.05,arm:.56,head:.07,hit:.23,knee:[.496,-.014],ankle:[.143,.016]},
    spitter:  {stride:.88,stance:.71,lift:.083,sink:.065,lean:.11,roll:.12,arm:.15,head:.10,hit:.31,knee:[.497,-.015],ankle:[.156,.009]}
  });
  const hollowedNames=['hips','chest','neck','head','throat','upper_L','fore_L','claw_L','upper_R','fore_R','claw_R',
    'thigh_L','shin_L','foot_L','thigh_R','shin_R','foot_R'];
  const hollowedParents=[-1,0,1,2,2,1,5,6,1,8,9,0,11,12,0,14,15];

  function cookHollowed(THREE, tpl, type) {
    if (!tpl?.hollowedBind || !Object.hasOwn(hollowedProfiles,type)) return null;
    if (hollowedAssets.has(tpl)) return hollowedAssets.get(tpl);
    const profile=hollowedProfiles[type], bind=tpl.hollowedBind;
    const joints=[[0,.85,0],[0,1.14,0],bind.neck,bind.neck,[0,bind.neck[1]-.115,bind.neck[2]-.11]];
    const arms=bind.arms.slice().sort((a,b)=>a.side-b.side).map((arm,i)=>{
      joints.push(arm.shoulder,arm.elbow,arm.wrist);
      const make=p=>new THREE.Vector3().fromArray(p);
      const s=make(arm.shoulder), e=make(arm.elbow), w=make(arm.wrist);
      const upper=e.clone().sub(s).normalize(), lower=w.clone().sub(e).normalize();
      return {...arm,joint:5+i*3,s,e,w,upper,lower,hinge:upper.clone().add(lower).normalize()};
    });
    const limbY=.85;
    for (const side of [-1,1]) {
      const x=side*.14;
      joints.push([x,limbY,0],[x,profile.knee[0],profile.knee[1]],[x,profile.ankle[0],profile.ankle[1]]);
    }
    const sources=[tpl.body,tpl.legL,tpl.legR], count=sources.reduce((n,g)=>n+g.attributes.position.count,0);
    check(count<65536,'Hollowed visual requires 32-bit indices');
    const channels={position:new Float32Array(count*3),normal:new Float32Array(count*3),uv:new Float32Array(count*2),color:new Float32Array(count*3),
      skinIndex:new Uint8Array(count*4),skinWeight:new Uint8Array(count*4)};
    const index=new Uint16Array(sources.reduce((n,g)=>n+g.index.count,0));
    const pos=new THREE.Vector3(),delta=new THREE.Vector3(),sole=[Infinity,Infinity];
    let offset=0,corner=0;
    for (const [part,source] of sources.entries()) {
      const {position,normal,uv,color}=source.attributes;
      channels.normal.set(normal.array,offset*3); channels.uv.set(uv.array,offset*2); channels.color.set(color.array,offset*3);
      for (let i=0;i<position.count;i++) {
        const v=offset+i;
        pos.fromBufferAttribute(position,i);
        let a=1,b=1,mix=0;
        if (!part) {
          const arm=arms.find(range=>i>=range.start&&i<range.end);
          if (arm) {
            const shoulder=delta.copy(pos).sub(arm.s).dot(arm.upper);
            const wrist=delta.copy(pos).sub(arm.w).dot(arm.lower);
            if(shoulder<.052){a=1;b=arm.joint;mix=animation.smooth01((shoulder+.035)/.087);}
            else if(wrist>-.038){a=arm.joint+1;b=a+1;mix=animation.smooth01((wrist+.038)/.068);}
            else {a=arm.joint;b=a+1;mix=animation.smooth01((delta.copy(pos).sub(arm.e).dot(arm.hinge)+.052)/.104);}
          } else if(i>=bind.headStart&&i<bind.headEnd){a=3;b=3;}
          else if(type==='spitter'&&source.userData.skinRegions[i]&&pos.z<bind.neck[2]-.055&&pos.y>bind.neck[1]-.24){
            a=1;b=4;mix=source.userData.skinRegions[i]===2?.91:animation.smooth01((bind.neck[1]-.075-pos.y)/.19)*.5+.25;
          } else if(pos.y<.98){a=0;b=1;mix=animation.smooth01((pos.y-.81)/.17);}
        } else {
          const thigh=8+part*3, knee=profile.knee[0], ankle=profile.ankle[0];
          pos.x+=part===1?-.14:.14; pos.y+=limbY;
          if(pos.y<ankle+.052){a=thigh+1;b=thigh+2;mix=animation.smooth01((ankle+.052-pos.y)/.09);}
          else {a=thigh;b=thigh+1;mix=animation.smooth01((knee+.087-pos.y)/.174);}
          sole[part-1]=Math.min(sole[part-1],pos.y);
        }
        pos.toArray(channels.position,v*3);
        channels.skinIndex[v*4]=a;channels.skinIndex[v*4+1]=b;
        const amount=Math.round(255*mix);channels.skinWeight[v*4]=255-amount;channels.skinWeight[v*4+1]=amount;
      }
      for(const local of source.index.array)index[corner++]=offset+local;
      offset+=position.count;
    }
    const g=new THREE.BufferGeometry();
    for(const [name,data] of Object.entries(channels))g.setAttribute(name,new THREE.BufferAttribute(data,
      name==='uv'?2:name.startsWith('skin')?4:3,name==='skinWeight'));
    g.setIndex(new THREE.BufferAttribute(index,1));g.boundingSphere=new THREE.Sphere(new THREE.Vector3(0,.92,0),1.8);
    const inverse=joints.map(p=>new THREE.Matrix4().makeTranslation(-p[0],-p[1],-p[2]));
    const translations=joints.map((p,i)=>p.map((v,k)=>v-(joints[hollowedParents[i]]?.[k]||0)));
    const asset={g,inverse,translations,profile,sole,mat:tpl.mat,hurt:tpl.hurt,type};
    hollowedAssets.set(tpl,asset);
    return asset;
  }

  function releaseHollowed(unit) {
    const v=unit.hollowedVisual;
    if(!v)return;
    unit.g.remove(v.mesh);v.mesh.skeleton.dispose();
    for(const [proxy,shown] of v.hidden)proxy.visible=shown;
    hollowedVisuals.delete(v);unit.hollowedVisual=null;
  }

  function hollowedPose(unit, THREE, dt, speed, distance, at, touch, active, source) {
    if(!active || distance>(unit.hollowedVisual?43:38)){releaseHollowed(unit);return;}
    if(!unit.alive){
      const fallen=unit.hollowedVisual, cue=unit.hollowedCue;
      if(!fallen||!cue?.dead)return;
      fallen.mesh.quaternion.identity();
      const progress=animation.smooth01(unit.fall||0);
      if(!fallen.deathPose)fallen.deathPose=fallen.bones.map(bone=>bone.rotation.clone());
      const base=fallen.deathPose,b=fallen.bones, weight=fallen.asset.type==='brute'?.7:1;
      b[1].rotation.set(base[1].x+.29*progress,base[1].y,base[1].z+cue.hitSide*.13*progress);
      b[3].rotation.x=base[3].x-.23*progress*weight;
      b[5].rotation.x=base[5].x+.39*progress*weight;b[8].rotation.x=base[8].x+.33*progress*weight;
      b[6].rotation.x=base[6].x-.40*progress;b[9].rotation.x=base[9].x-.29*progress;
      return;
    }
    if(unit.rise>0)return;
    let rig=unit.hollowedVisual;
    if(!rig){
      const asset=cookHollowed(THREE,unit.tpl,unit.op.ztype);
      if(!asset)return;
      const bones=hollowedNames.map((name,i)=>{const joint=new THREE.Bone();joint.name=name;joint.position.fromArray(asset.translations[i]);return joint;});
      for(let i=1;i<bones.length;i++)bones[hollowedParents[i]].add(bones[i]);
      const mesh=new THREE.SkinnedMesh(asset.g,unit.hurtT>0?asset.hurt:asset.mat);
      mesh.name='Hollowed skeletal visual';mesh.castShadow=!!unit.body.castShadow;mesh.raycast=()=>{};
      mesh.add(bones[0]);mesh.bind(new THREE.Skeleton(bones,asset.inverse),new THREE.Matrix4());
      const hidden=unit.meshes.map(proxy=>[proxy,proxy.visible]);for(const [proxy] of hidden)proxy.visible=false;
      unit.g.add(mesh);
      const vec=()=>new THREE.Vector3(), quat=()=>new THREE.Quaternion();
      rig={unit,asset,mesh,bones,hidden,speed:0,phase:0,at:-Infinity,updates:0,nextAt:0,source:null,lastMelee:-Infinity,lastSpit:-Infinity,
        travelX:unit.g.position.x,travelZ:unit.g.position.z,travelPhase:0,strikePoseAt:-Infinity,travelDirX:0,travelDirZ:-1,spitPoseAt:-Infinity,spitCharge:0,spitChargeAtRelease:0,
        pole:vec(),origin:vec(),wrist:vec(),end:vec(),elbow:vec(),temp:vec(),v:vec(),parentQ:quat(),q:quat(),yaw:quat(),up:vec().set(0,1,0),level:quat(),
        solution:{elbow:[0,0,0],end:[0,0,0]},legs:[11,14].map(start=>{
          const upper=bones[start+1].position.clone(),lower=bones[start+2].position.clone();
          return {upper,lower,start,a:upper.length(),b:lower.length()};
        })};
      unit.hollowedVisual=rig;hollowedVisuals.add(rig);
    }
    const {mesh,bones,asset}=rig, p=asset.profile, walker=asset.type==='walker', sprint=asset.type==='sprinter', brute=asset.type==='brute';
    const spitter=asset.type==='spitter', directional=sprint||brute||spitter, grounded=walker||directional;
    const signal=unit.hollowedCue, reset=rig.source!==source||at<rig.at;
    if(reset){rig.phase=rig.travelPhase=0;rig.strikePoseAt=rig.spitPoseAt=-Infinity;rig.spitCharge=0;rig.speed=0;rig.nextAt=0;rig.source=source;}
    // Legacy lean and sway still drive the original hit proxies. Apply the
    // dedicated spine pose to the visible body in the actor's yaw frame.
    rig.yaw.setFromAxisAngle(rig.up,unit.g.rotation.y);
    mesh.quaternion.copy(unit.g.quaternion).invert().multiply(rig.yaw);
    const elapsed=clamp(dt,0,.10), desired=clamp(speed,0,asset.type==='sprinter'?8:4);
    rig.speed+=(desired-rig.speed)*(1-Math.exp(-elapsed*12));
    let strideLength=p.stride, stance=p.stance, backX=0, backZ=1;
    const run=sprint?clamp(rig.speed/5):0;
    if(grounded){
      // The sole must travel the same distance backwards as the displayed
      // root travels forwards during stance. Use one stride length for both.
      const {x,z}=unit.g.position;
      const dx=x-rig.travelX,dz=z-rig.travelZ,travel=Math.hypot(dx,dz);
      rig.travelX=x;rig.travelZ=z;
      if(directional){
        // The host can circle a target or turn toward a route while still
        // traveling across its facing. Sweep the planted sole along its path.
        if(reset){rig.travelDirX=0;rig.travelDirZ=-1;}
        if(!reset&&travel>.002&&travel<=.75){rig.travelDirX=dx/travel;rig.travelDirZ=dz/travel;}
        const sin=2*rig.yaw.y*rig.yaw.w,cos=1-2*rig.yaw.y*rig.yaw.y;
        backX=rig.travelDirZ*sin-rig.travelDirX*cos;
        backZ=-rig.travelDirX*sin-rig.travelDirZ*cos;
        const length=sprint?.37+.63*run:.56+.44*clamp(rig.speed/(spitter?1.8:2));
        strideLength*=length*(1-.42*Math.abs(backX));
        stance-=.15*run;
      }else strideLength*=.55+.45*clamp(rig.speed/1.8);
      if(!reset&&travel<=.75)rig.travelPhase=(rig.travelPhase+travel/strideLength)%2;
      rig.phase=rig.travelPhase%1;
    }else rig.phase=(rig.phase+elapsed*rig.speed/p.stride)%1;
    const melee=signal && signal.melee<=at ? signal.melee : -Infinity;
    const spit=signal && signal.spit<=at ? signal.spit : -Infinity;
    const event=melee>rig.lastMelee||spit>rig.lastSpit;
    const cadence=touch?(distance<16?1/30:distance<28?1/15:1/9):(distance<20?1/60:distance<34?1/24:1/12);
    if(!event && at+1e-6<rig.nextAt)return;
    rig.deathPose=null;
    const prepared=brute&&melee>-Infinity&&signal?.preparedMelee===melee;
    const easedStrike=((walker||sprint||brute)&&source==='lan')||(brute&&!prepared);
    // The host has already resolved this hit. Catch up by at most one
    // 60 Hz frame so delayed snapshots respond without a sudden pose jump.
    if(easedStrike&&melee>rig.lastMelee&&at-melee<p.hit)rig.strikePoseAt=Math.max(melee,at-1/60);
    if(spitter&&spit>rig.lastSpit&&at-spit<.40){
      rig.spitPoseAt=at-1/120;
      rig.spitChargeAtRelease=rig.spitCharge;
    }
    rig.at=at;rig.nextAt=at+cadence;rig.updates++;rig.lastMelee=melee;rig.lastSpit=spit;
    const amount=animation.smooth01(rig.speed/(asset.type==='sprinter'?4:1.8));
    let release=animation.smooth01(1-(at-spit)/.40);
    let attack=0;
    if(easedStrike){
      const age=at-rig.strikePoseAt;
      if(age>=0&&age<p.hit){
        const contact=brute?.09:.075;
        attack=animation.smooth01(age/contact)*animation.smooth01((p.hit-age)/(p.hit-contact));
      }
    }else attack=animation.smooth01(1-(at-melee)/p.hit);
    // In the scheduled Offline swing, finish the reach on the existing hit
    // frame. LAN and immediate swings observe the cue after damage.
    if(brute&&source!=='lan'&&unit._zhAttackRemaining>0)
      attack=animation.smooth01(1-unit._zhAttackRemaining/.12);
    let charge=0;
    if(spitter){
      const age=at-rig.spitPoseAt, netWind=signal?.wind;
      release=0;
      if(age>=0&&age<.40){
        // Damage and the tracer use the original event. Carry the last rendered
        // charge into the short recoil so the throat never flips in one frame.
        charge=rig.spitChargeAtRelease*animation.smooth01(1-age/.10);
        release=animation.smooth01(age/.07)*animation.smooth01((.40-age)/.33);
      }else if(unit.spitAim?.wait>0){
        charge=animation.smooth01(1-unit.spitAim.wait/.7);
      }else if(netWind>(signal?.spit??-Infinity)){
        // Keep the loaded pose across modest snapshot jitter. Decay it when
        // a warning expires without a projectile event.
        charge=at<netWind?animation.smooth01(1-(netWind-at)/.7):
          animation.smooth01(1-(at-netWind-.10)/.16);
      }
      rig.spitCharge=charge;
    }
    const meleeWind=unit._zhAttackRemaining>0?Math.sin(Math.PI*clamp(1-unit._zhAttackRemaining/unit._zhAttackTotal)):0;
    const age=at-(signal?.hit??-Infinity);
    const hit=age>=0&&age<.31?animation.smooth01(age/.045)*animation.smooth01((.31-age)/.265)*(brute?.56:sprint?.89:1):0;
    const hitSide=hit*(signal?.hitSide||0), hitDepth=hit*(signal?.hitDepth||0);
    const stagger=Math.min(1,(unit.hurtT||0)*6), stride=rig.phase*Math.PI*2;
    const offset=(unit.op.zvar||0)?1.7:0, breath=Math.sin(at*2.8+offset);
    const sway=Math.sin(stride)*(walker?1:.57)+.27*Math.sin(2*stride+offset);
    const walking=grounded?clamp(rig.speed/.3):0;
    // At a slow walk, keep a shallow knee bend so the leg can actually reach
    // the end of its stance without the solver truncating the foot path.
    const bob=.25*Math.cos(2*stride);
    const sink=sprint?p.sink*(.35*walking+amount*(.40+.18*run+bob*(1-.8*run))):
      grounded?p.sink*(.35*walking+amount*(.40+bob)):amount*p.sink*(.75+bob);
    bones[0].position.y=.85-sink-attack*(brute?.095:.025)-charge*.055;
    bones[1].rotation.set(p.lean*amount+attack*(brute?.42:.28)-meleeWind*(brute?.31:.19)-charge*.22+release*.32+breath*.018,
      .045*sway*amount+attack*(brute?.04:.16),p.roll*sway*amount+stagger*.09-hitSide*.23);
    bones[1].rotation.x+=hitDepth*.18;
    bones[2].rotation.set(-charge*.10+release*.16,0,0);
    bones[3].rotation.set(-p.lean*.54*amount+breath*.023-charge*.18+release*.15,p.head*Math.sin((grounded?rig.travelPhase*Math.PI:stride*.5)+offset)*(.45+.55*amount), -p.roll*.62*sway-hitSide*.22);
    bones[3].rotation.y+=hitSide*.24;bones[3].rotation.x-=hitDepth*.15;
    bones[4].position.z=asset.translations[4][2]-.046*charge+.018*release;
    bones[4].rotation.set(-charge*.19+release*.28,0,.035*breath*charge);
    for(let i=0;i<2;i++){
      const sign=i?1:-1, arm=5+i*3, fighting=brute?1:sign===(unit._zhAttackSide||1)?1:.55;
      const armSwing=Math.sin(stride+Math.PI*i+(sprint?.55:0))*p.arm*amount;
      bones[arm].rotation.set(armSwing+attack*.48*fighting-meleeWind*(brute?.54:.31)+charge*.24-release*.30,sign*(attack*.31+meleeWind*.14),sign*(brute?.08:.025)*amount);
      bones[arm+1].rotation.set((sprint?.20:.085)*amount-attack*(brute?.21:.33)*fighting+meleeWind*.28,0,.11*sign*charge);
      bones[arm+2].rotation.set(brute?.06*attack:-.14*attack,0,sign*.05*amount);
    }
    for(let i=0;i<2;i++){
      const chain=rig.legs[i], joint=bones[chain.start], side=i?1:-1;
      const phase=(rig.phase+i*.5+(walker&&i?.08:0))%1;
      const swing=phase>=stance, t=swing?(phase-stance)/(1-stance):phase/stance;
      const reach=strideLength*stance*.5/unit.op.w*(grounded?walking:amount);
      const z=swing?reach*(1-2*animation.smooth01(t)):reach*(2*t-1);
      const lift=swing?Math.sin(t*Math.PI)*p.lift*amount*(walker&&i?.67:1):0;
      rig.origin.copy(bones[0].position).add(joint.position);
      rig.wrist.set(side*.14+backX*z,p.ankle[0]+lift-asset.sole[i],p.ankle[1]+backZ*z);
      const dy=rig.wrist.y-rig.origin.y,len=chain.a+chain.b-.004;
      const limitSq=Math.max(0,len*len-dy*dy);
      if(directional){
        const x=rig.wrist.x-rig.origin.x,z=rig.wrist.z-rig.origin.z,reachSq=x*x+z*z;
        if(reachSq>limitSq){
          const scale=Math.sqrt(limitSq/reachSq);
          rig.wrist.x=rig.origin.x+x*scale;rig.wrist.z=rig.origin.z+z*scale;
        }
      }else{
        const limit=Math.sqrt(limitSq);
        rig.wrist.z=rig.origin.z+clamp(rig.wrist.z-rig.origin.z,-limit,limit);
      }
      rig.pole.set(side*.12,0,-1);solveChain(rig,chain,rig.level);
    }
    // The scene renderer (or Adventure's existing matrix pass) publishes these
    // transforms once. No authority query consumes this cosmetic skeleton.
    mesh.material=unit.hurtT>0?asset.hurt:asset.mat;
  }

  function sample(track, time, size, out, next) {
    const {times, values} = track;
    // Static stance blends always read the first authored key.
    if(time===0 && times[0]===0)return out.fromArray(values,0);
    let k = 1;
    while (k < times.length - 1 && time > times[k]) k++;
    const t = clamp((time - times[k-1]) / (times[k] - times[k-1]));
    out.fromArray(values, (k-1)*size);
    return size === 4 ? out.slerp(next.fromArray(values,k*size), t) : out.lerp(next.fromArray(values,k*size), t);
  }

  function skinVertex(mesh, index, out, matrix, origin, point) {
    // r128's CPU boneTransform reads packed weights as raw bytes. WebGL
    // normalizes them automatically, so normalize explicitly on the CPU.
    const {skinIndex, skinWeight, position} = mesh.geometry.attributes;
    const skeleton = mesh.skeleton, offset = index * 4;
    origin.fromBufferAttribute(position,index).applyMatrix4(mesh.bindMatrix);
    out.set(0,0,0);
    for (let i = offset; i < offset + 4; i++) {
      const amount = skinWeight.array[i];
      if (!amount) continue;
      const bone = skinIndex.array[i];
      matrix.multiplyMatrices(skeleton.bones[bone].matrixWorld,skeleton.boneInverses[bone]);
      out.addScaledVector(point.copy(origin).applyMatrix4(matrix),amount / 255);
    }
    return out.applyMatrix4(mesh.bindMatrixInverse);
  }

  function setLegPose(unit, _swing, crouch, prone, air, dt, speed = 0, aim = 0, reload = 0, pitch = 0) {
    const v = unit.riptideVisual;
    if (!v || dt <= 0) return;
    // Bots may request movement even when collision holds their displayed root.
    // Use the same observed displacement for gait selection and cycle advance.
    v.temp.copy(unit.g.position).sub(v.previousRoot);v.temp.y=0;
    const distance=v.temp.length();
    const repositioned=!v.hasRoot||distance>.75;
    const continuous=!repositioned && speed>0;
    speed=continuous?distance/dt:0;
    // A discontinuity can invalidate both world anchors. Do not use fading
    // pre-correction speed to acquire fresh anchors on the correction frame.
    if(repositioned){v.motion.speed=0;v.acceleration=0;}
    const d = v.desired;
    d.crouch=crouch; d.prone=prone; d.air=air; d.speed=speed; d.aim=aim;
    // Blend the hand pose, not the countdown. A reset must go directly to the
    // grip instead of passing through the release window again.
    d.reloadRelease=reload>0
      ? animation.smooth01((reload-.24)/.14)*animation.smooth01((.85-reload)/.13) : 0;
    v.dt = Math.min(dt,.1);
    const blend = 1 - Math.exp(-v.dt * 13), previousSpeed=v.motion.speed;
    for (const key of v.motionKeys) {
      const easing=key==='speed' ? 1-Math.exp(-v.dt*(speed>previousSpeed?10:15)) :
        key==='prone' ? 1-Math.exp(-v.dt*8.5) : blend;
      v.motion[key] += ((Number(d[key]) || 0)-v.motion[key])*easing;
    }
    animation.normalizeStance(v.motion.crouch, v.motion.prone, v.stance);
    v.aimPitch += (clamp(pitch,-1,1)-v.aimPitch)*blend;
    v.clock += v.dt;
    // Read the displayed root for travel direction. The gait never writes it.
    if(repositioned){
      v.heading.set(0,0,0);
      for(const leg of v.legs)leg.stance=leg.locked=leg.hasLiftOff=false;
    }else if(distance>.002){
      v.heading.lerp(v.temp.multiplyScalar(1/distance),blend);
    }
    const gait=v.gait;
    gait.jog=animation.smooth01((v.motion.speed-1.8)/1.35);
    gait.run=animation.smooth01((v.motion.speed-3.15)/1.45);
    // Side shuffles use shorter steps so the trailing foot never needs a forward stride.
    const body=unit.g.quaternion;
    const facingCos=1-2*body.y*body.y, facingSin=2*body.w*body.y;
    gait.lateral=Math.abs(facingCos*v.heading.x-facingSin*v.heading.z);
    gait.forward=-facingSin*v.heading.x-facingCos*v.heading.z;
    gait.stride=(1.52+.36*gait.jog+.94*gait.run)*(1-.30*gait.lateral)*(1-.23*v.stance.crouch)*unit.g.scale.z;
    gait.contact=Math.min(.55-.09*gait.jog-.06*gait.run,
      v.maxContactTravel*unit.g.scale.z/gait.stride);
    // At speed, release contact at the end of the reachable stride. Gait
    // phase still advances at the same distance-based cadence.
    gait.contact*=1-.16*gait.run*(1-v.stance.crouch)*(1-gait.lateral);
    gait.weight=animation.smooth01((v.motion.speed-.25)/.75)*
      (1-animation.smooth01(v.stance.prone/.35))*(1-animation.smooth01((Math.abs(d.air)-.06)/.20));
    v.previousRoot.copy(unit.g.position);v.hasRoot=true;
    const rate=clamp((v.motion.speed-previousSpeed)/v.dt,-7,7);
    v.acceleration+=(rate-v.acceleration)*blend;
    // Distance advances phase. While stopped, blend to ready at the held phase.
    if(continuous)v.stride=(v.stride+distance/gait.stride)%1;
    v.pending = true;
  }

  function modelDirection(v, joint, out) {
    out.identity();
    for (; joint !== v.mesh; joint = joint.parent) out.premultiply(joint.quaternion);
    return out;
  }

  function modelPoint(v, joint, out) {
    out.copy(joint.position);
    for (let parent=joint.parent;parent!==v.mesh;parent=parent.parent)
      out.applyQuaternion(parent.quaternion).add(parent.position);
    return out;
  }

  function solveChain(v, chain, endRoll) {
    const upper=v.bones[chain.start], lower=v.bones[chain.start+1], end=v.bones[chain.start+2];
    const solution=animation.solveTwoBone(v.origin,v.wrist,v.pole,chain.a,chain.b,v.solution);
    v.elbow.fromArray(solution.elbow); v.end.fromArray(solution.end);
    modelDirection(v,upper.parent,v.parentQ).invert();
    v.temp.copy(v.elbow).sub(v.origin).applyQuaternion(v.parentQ).normalize();
    upper.quaternion.setFromUnitVectors(chain.upperDir||v.v.copy(chain.upper).normalize(),v.temp);
    v.parentQ.premultiply(v.q.copy(upper.quaternion).invert());
    v.temp.copy(v.end).sub(v.elbow).applyQuaternion(v.parentQ).normalize();
    lower.quaternion.setFromUnitVectors(chain.lowerDir||v.v.copy(chain.lower).normalize(),v.temp);
    if (endRoll) {
      v.parentQ.premultiply(v.q.copy(lower.quaternion).invert());
      end.quaternion.copy(v.parentQ).multiply(endRoll);
    } else end.quaternion.identity();
    return solution.residual;
  }

  // Walk, jog and run swing keys use fractions of the stride envelope
  // and foot pitch in radians. The boot path drives the existing knee IK.
  const locomotionKeys=[
    {lift:.083,swing:[[-1,.24],[-.86,.24],[-.44,.11],[.16,-.06],[.72,-.14],[1,-.12]]},
    {lift:.108,swing:[[-1,.23],[-.82,.24],[-.36,.13],[.26,-.03],[.77,-.12],[1,-.08]]},
    {lift:.13,swing:[[-1,.25],[-.79,.26],[-.34,.12],[.23,-.06],[.74,-.10],[1,-.07]]}
  ];

  function locomotionSample(values,t){
    const frame=t*(values.length-1), i=Math.min(values.length-2,Math.floor(frame)), u=frame-i;
    const a=values[i], b=values[i+1];
    const start=i===0?0:(b-values[i-1])*.5;
    const end=i+2===values.length?0:(values[i+2]-a)*.5;
    return a+u*(start+u*(3*(b-a)-2*start-end+u*(2*(a-b)+start+end)));
  }

  const locomotionSamples=64;
  const locomotionTracks=locomotionKeys.map(({lift,swing})=>{
    const reach=swing.map(key=>key[0]), pitch=swing.map(key=>key[1]);
    const stance=new Float32Array((locomotionSamples+1)*3), air=new Float32Array(stance.length);
    for(let i=0;i<=locomotionSamples;i++){
      const t=i/locomotionSamples;
      stance[3*i]=1-2*t;
      air[3*i]=locomotionSample(reach,t);
      const arc=4*t*(1-t);
      air[3*i+1]=lift*arc;
      air[3*i+2]=locomotionSample(pitch,t)*arc*.68;
    }
    return [stance,air];
  });

  function placeFeet(v) {
    const {bones,gait}=v;
    v.plant=-1;v.plantWeight=0;v.plantedError=0;
    if(gait.weight<=0){for(const leg of v.legs)leg.stance=leg.locked=leg.hasLiftOff=false;return;}
    // Preserve blended magnitude. At a reversal the stride contracts through
    // zero instead of flipping a normalized direction mid-swing.
    v.stepDirection.copy(v.heading).transformDirection(v.inverseMesh)
      .multiplyScalar(v.heading.length());
    const span=gait.stride*gait.contact*.5/v.mesh.parent.scale.z;
    const weight=gait.weight*(1-.34*v.stance.crouch);
    const lower=gait.run>0?1:0, mix=lower?gait.run:gait.jog;
    for(let side=0;side<2;side++){
      const leg=v.legs[side], phase=(v.stride+side*.5)%1;
      const support=phase<gait.contact;
      const progress=support?phase/gait.contact:(phase-gait.contact)/(1-gait.contact);
      const frame=progress*locomotionSamples;
      const i=Math.min(locomotionSamples-1,Math.floor(frame));
      const sample=i*3, next=sample+3, t=frame-i;
      const first=locomotionTracks[lower][support?0:1], second=locomotionTracks[lower+1][support?0:1];
      const a=(1-t)*(1-mix), b=t*(1-mix), c=(1-t)*mix, d=t*mix;
      const reach=first[sample]*a+first[next]*b+second[sample]*c+second[next]*d;
      const lift=first[sample+1]*a+first[next+1]*b+second[sample+1]*c+second[next+1]*d;
      const roll=first[sample+2]*a+first[next+2]*b+second[sample+2]*c+second[next+2]*d;
      const upper=bones[leg.start], ankle=bones[leg.start+2];
      v.wrist.copy(leg.ankle).addScaledVector(v.stepDirection,span*reach);
      // Side steps trade forward reach for lateral clearance between boots.
      const inside=side?leg.ankle.x+.065:leg.ankle.x-.065;
      v.wrist.x=side?Math.min(v.wrist.x,inside):Math.max(v.wrist.x,inside);
      v.wrist.y+=lift*(1-.42*v.stance.crouch);
      let releaseWeight=0;
      if(support){
        // An easing-in foot has not yet taken the full weight of the body.
        // Follow its nominal placement until it can actually lock to ground.
        if(!leg.locked||weight<.98)leg.anchor.copy(v.wrist).applyMatrix4(v.mesh.matrixWorld);
        v.temp.copy(leg.anchor).applyMatrix4(v.inverseMesh);
        v.wrist.x=v.temp.x;
        v.wrist.z=v.temp.z;
      } else if(leg.hasLiftOff) {
        // Continue from the solved ankle through the authored lift window.
        const release=animation.smooth01(progress*3);
        if(release===1)leg.hasLiftOff=false;
        else {
          v.temp.copy(leg.liftOff).applyMatrix4(v.inverseMesh);
          releaseWeight=1-release;
          v.wrist.x+=(v.temp.x-v.wrist.x)*releaseWeight;
          v.wrist.z+=(v.temp.z-v.wrist.z)*releaseWeight;
        }
      }
      // Once planted, keep the world contact through lateral weight transfer.
      leg.stance=support;
      leg.locked=support&&weight>=.98;
      if(weight<1)v.wrist.lerp(modelPoint(v,ankle,v.temp),1-weight);
      modelPoint(v,upper,v.origin);
      // Keep both segment lengths fixed, including during a hard stop or turn.
      const dx=v.wrist.x-v.origin.x,dz=v.wrist.z-v.origin.z, limit=leg.a+leg.b-.012;
      // The swing envelope leaves room for lateral clearance. A locked
      // foot may use the full leg reach so a feasible world anchor holds.
      const swingReach=.68-.14*Math.abs(v.stepDirection.x);
      const maxHorizontal=limit*(leg.locked?1:swingReach+(1-swingReach)*releaseWeight);
      const maxHorizontalSq=maxHorizontal*maxHorizontal;
      let offsetSq=dx*dx+dz*dz;
      if(offsetSq>maxHorizontalSq){
        const scale=maxHorizontal/Math.sqrt(offsetSq);
        v.wrist.x=v.origin.x+dx*scale;
        v.wrist.z=v.origin.z+dz*scale;
        offsetSq=maxHorizontalSq;
      }
      // Solve the requested boot arc within the fixed-length segments.
      v.wrist.y=Math.max(v.wrist.y,v.origin.y-Math.sqrt(Math.max(0,limit*limit-offsetSq)));
      // Keep the knee plane aligned with the small pelvis turn during a step.
      v.pole.set((side?-.10:.10)+gait.hipYaw+v.stepDirection.x*.22,-.20,1);
      v.q.setFromAxisAngle(v.temp.set(1,0,0),roll);
      if(weight<1)modelDirection(v,ankle,v.c).slerp(v.q,weight);
      else v.c.copy(v.q);
      const error=solveChain(v,leg,v.c);
      if(support){
        leg.hasLiftOff=leg.locked;
        if(leg.locked)leg.liftOff.copy(v.end).applyMatrix4(v.mesh.matrixWorld);
      }
      if(support && (v.plant<0||progress>=.22&&progress<=.75)){
        v.plant=side;v.plantWeight=weight;v.plantedError=error;v.anchor.copy(leg.anchor);
      }
    }
  }

  function compileSoleContacts(asset) {
    // Identical packed influences give an identical linear height function.
    // Compute it once per group while evaluating every original sole sample.
    const {position,skinIndex,skinWeight}=asset.g.attributes;
    const byWeight=new Map(), bones=new Set();
    for (const vertex of asset.soles) {
      const influence=[];
      for(let k=vertex*4;k<vertex*4+4;k++){
        const weight=skinWeight.array[k];
        if(weight){const bone=skinIndex.array[k];influence.push(bone,weight);bones.add(bone);}
      }
      const key=influence.join(',');
      if(!byWeight.has(key))byWeight.set(key,{influence:Uint8Array.from(influence),offsets:[]});
      byWeight.get(key).offsets.push(vertex*3);
    }
    const groups=Array.from(byWeight.values(),({influence,offsets})=>({influence,offsets:Uint32Array.from(offsets)}));
    const ancestors=new Set();
    for(const joint of bones)for(let n=joint;n>=0;n=parents[n])ancestors.add(n);
    return {positions:position.array,bones:Uint8Array.from(bones),groups,
      ancestors:Uint8Array.from([...ancestors].sort((a,b)=>a-b))};
  }

  function soleContactHeight(v) {
    const {positions,bones,groups,ancestors}=v.contact, {floorRows:rows,soleTransforms:transforms}=v,
      {boneInverses}=v.mesh.skeleton;
    // Contact needs only the Y row of the model-space skin transform. Build
    // the necessary chains without publishing a second complete skeleton.
    for(let n=0;n<ancestors.length;n++){
      const i=ancestors[n];
      const bone=v.bones[i], parent=parents[i];
      v.soleLocal.compose(bone.position,bone.quaternion,bone.scale);
      if(parent<0)transforms[i].copy(v.soleLocal);
      else transforms[i].multiplyMatrices(transforms[parent],v.soleLocal);
    }
    for(let n=0;n<bones.length;n++){
      const i=bones[n];
      const m=transforms[i].elements, bind=boneInverses[i].elements;
      const j=i*4;
      for(let column=0;column<4;column++){
        const k=column*4;
        rows[j+column]=m[1]*bind[k]+m[5]*bind[k+1]+m[9]*bind[k+2]+m[13]*bind[k+3];
      }
    }
    let floor=Infinity;
    for(let n=0;n<groups.length;n++){
      const {influence,offsets}=groups[n];
      let x=0,y=0,z=0,offset=0;
      for(let i=0;i<influence.length;i+=2){
        const j=influence[i]*4, w=influence[i+1];
        x+=rows[j]*w;y+=rows[j+1]*w;z+=rows[j+2]*w;offset+=rows[j+3]*w;
      }
      // No iterator or Math callback per sole vertex. Keep every sample.
      for(let k=0;k<offsets.length;k++){
        const i=offsets[k],height=x*positions[i]+y*positions[i+1]+z*positions[i+2]+offset;
        if(height<floor)floor=height;
      }
    }
    return floor/255;
  }

  function supportLoad(phase, contact) {
    const t=Math.min(1,phase/contact);
    const load=4*t*(1-t);
    return load*load;
  }

  function preparePose(unit) {
    const v = unit.riptideVisual;
    if (!v?.pending) return;
    v.pending = false; v.dirty = true;
    const {bones, asset, motion:m, stance} = v;
    const {Idle,Ready,Aim,Crouch} = asset.clips;
    const travel = animation.smooth01(m.speed/.9), run = v.gait.run;
    const idleTime=v.clock%Idle.duration;
    const blend = stance.crouch;
    for (let i = 0; i < 22; i++) {
      const bone = bones[i];
      if(travel<1)sample(Idle.rotation[i],idleTime,4,bone.quaternion,v.a);
      if(travel===1)sample(Ready.rotation[i],0,4,bone.quaternion,v.a);
      else if(travel)bone.quaternion.slerp(sample(Ready.rotation[i],0,4,v.b,v.a),travel);
      const crouchBlend = i >= 13 && i <= 20 ? blend + stance.prone : blend;
      if (crouchBlend) bone.quaternion.slerp(sample(Crouch.rotation[i],0,4,v.b,v.a),crouchBlend);
      if (m.aim && i >= 1 && i <= 12) {
        sample(Ready.rotation[i],0,4,v.b,v.a);
        sample(Aim.rotation[i],0,4,v.c,v.a);
        bone.quaternion.slerp(v.b.slerp(v.c,m.aim),m.aim*.75);
      }
    }
    const hip = bones[0];
    sample(Idle.position[0],idleTime,3,hip.position,v.v);
    hip.position.lerp(sample(Ready.position[0],0,3,v.temp,v.v),travel);
    hip.position.lerp(sample(Crouch.position[0],0,3,v.temp,v.v),blend);
    if (asset.clipRootY !== undefined) hip.position.y += asset.rootY - asset.clipRootY;
    hip.position.x = hip.position.z = 0;
    if (stance.prone) {
      const retargeted = asset.clipRootY !== undefined;
      const prone=retargeted ? approvedPronePitch : pronePitch;
      hip.position.y += ((retargeted ? .28 : .42)-hip.position.y)*stance.prone;
      for (let i = 0; i < bones.length; i++) if (i <= 4 || i >= 13 && i <= 20) {
        v.q.setFromAxisAngle(v.temp.set(1,0,0),prone[i] || 0);
        bones[i].quaternion.slerp(v.q,stance.prone);
      }
      const crawl=Math.sin(v.stride*2*Math.PI)*travel*stance.prone;
      bones[13].rotateZ(.14*crawl);bones[17].rotateZ(.14*crawl);
      bones[14].rotateX(-.15*Math.max(0,crawl));bones[18].rotateX(-.15*Math.max(0,-crawl));
      bones[2].rotateY(-.07*crawl);
    }
    bones[2].rotateX(v.aimPitch*.26);
    bones[4].rotateX(v.aimPitch*.24);
    if(v.gait.weight){
      const gait=v.gait, cycle=v.stride*2*Math.PI, weight=gait.weight;
      const side=Math.sign(v.legs[0].ankle.x);
      const shift=(supportLoad(v.stride,gait.contact)-supportLoad((v.stride+.5)%1,gait.contact))*weight*side;
      // Let the hip lead the advancing leg, with less turn in a crouch.
      gait.hipYaw=-Math.cos(cycle)*weight*side*gait.forward*(.034+.012*run)*(1-.7*blend);
      const leg=v.contactLeg, reach=leg.a+leg.b-.012;
      // Set pelvis height for the loaded part of the authored step. This
      // leaves room for the trailing leg without pulling the torso toward it.
      const forwardUpright=(1-blend)*(1-gait.lateral);
      const upright=1-blend;
      const loadedSpan=(.56+.24*gait.lateral-.14*forwardUpright)*gait.stride*gait.contact/unit.g.scale.z;
      const supportHip=leg.ankle.y-bones[leg.start].position.y+
        Math.sqrt(reach*reach-loadedSpan*loadedSpan);
      hip.position.x=shift*(.020-.006*run);
      hip.position.y+=weight*(Math.min(-.025,supportHip-hip.position.y)+(.005-.003*upright)*Math.cos(cycle*2))*(1-.80*blend);
      hip.rotateZ(-shift*(.025-.012*upright));
      const stancePitch=.025+.078*run-(.010+.023*run)*forwardUpright+.004*v.acceleration;
      // Forward travel earns the sprint lean. Strafe and braking keep the
      // ready pose with a smaller response to changes in travel speed.
      const uprightPitch=.012+.05*run*Math.max(0,gait.forward)+.0015*v.acceleration;
      hip.rotateX(weight*(stancePitch+(uprightPitch-stancePitch)*upright));
      hip.rotateY(gait.hipYaw);
      bones[1].rotateY(-gait.hipYaw*.8);
      bones[1].rotateZ(shift*(.021-.010*upright));
      const counter=Math.sin(cycle)*weight*(1-.55*m.aim)*(.039+.018*run)*(1-.28*upright);
      bones[2].rotateY(-counter);
      bones[5].rotateZ(counter*.32);bones[9].rotateZ(-counter*.32);
      bones[4].rotateY(counter*.45);
    }
    if (blend && travel) {
      // The package supplies a stationary crouch, so layer short alternating
      // steps over it during real crouched movement.
      const step = Math.sin(v.stride*2*Math.PI), weight = blend*travel*(1-stance.prone);
      bones[13].rotateX(.22*step*weight); bones[17].rotateX(-.22*step*weight);
      bones[14].rotateX(.20*Math.max(0,-step)*weight); bones[18].rotateX(.20*Math.max(0,step)*weight);
    }
    if (m.air) { bones[13].rotateX(-.25*m.air); bones[17].rotateX(.18*m.air); }
    if(v.gait.weight>0){
      v.mesh.updateWorldMatrix(true,false);
      v.inverseMesh.copy(v.mesh.matrixWorld).invert();
    }
    placeFeet(v);
    const floor=soleContactHeight(v);
    // Ground the lowest sole using only the visual pelvis. During a jump the
    // authoritative actor origin still carries the entire visual into the air.
    const grounded = 1-animation.smooth01((Math.abs(v.desired.air||0)-.05)/.24);
    const standWeight = 1-animation.smooth01(stance.prone/.75);
    // The native boot is longer than the GLB sole. During crouch-to-prone its
    // toe can need slightly more lift while the ankle is still pointed down.
    // During toe-off and flight, keep the authored pelvis path. Following
    // the lowest airborne boot here would drop the whole body mid-stride.
    const lowerToSupport=v.plant>=0?1:1-v.gait.weight*(1-blend);
    v.floorOffset = clamp(-floor,0,asset.native?.40:.35) + clamp(-floor,-.13,0)*standWeight*grounded*lowerToSupport;
    hip.position.y += v.floorOffset;
    for(const arm of v.arms)modelPoint(v,bones[arm.start],arm.shoulder);
  }

  function fitWeapon(unit, right, left) {
    const v = unit.riptideVisual, gun = unit.worldGun;
    if (!v?.dirty) return;
    v.right.copy(v.arms[0].shoulder).applyQuaternion(v.modelToActor);
    v.left.copy(v.arms[1].shoulder).applyQuaternion(v.modelToActor);
    v.rightOffset.copy(right).sub(gun.position);
    const release=v.motion.reloadRelease;
    // Fit the actual moving support wrist through release and return. A hard
    // reach on/off switch could move the gun as the hand passed a threshold.
    v.supportRelease.copy(right).lerp(left,.42).add(v.releaseOffset);
    v.supportRelease.lerp(left,1-release);
    const rightReach=v.arms[0].a+v.arms[0].b,leftReach=v.arms[1].a+v.arms[1].b;
    // Most poses already fit. Avoid the iterative solver for an interior
    // target while still publishing the exact wrist and existing muzzle.
    if(v.right.distanceToSquared(right)<(rightReach-.005)**2 &&
       v.left.distanceToSquared(v.supportRelease)<(leftReach-.005)**2){
      left.copy(v.supportRelease);
      v.fit.feasible=true;
      return;
    }
    v.leftOffset.copy(v.supportRelease).sub(gun.position);
    const fit = animation.fitWeaponRoot(gun.position,v.rightOffset,v.leftOffset,v.right,v.left,
      rightReach,leftReach,v.fitOptions,v.fit);
    if (!fit.feasible) return;
    v.weaponFitBase.copy(gun.position); v.weaponFitApplied = true;
    gun.position.set(fit.x,fit.y,fit.z);
    right.copy(v.rightOffset).add(gun.position);
    left.copy(v.leftOffset).add(gun.position);
  }

  function posePrepared(unit, right, left) {
    const v = unit.riptideVisual;
    if (!v?.dirty) return;
    for (let i = 0; i < 2; i++) {
      const arm = v.arms[i];
      v.origin.copy(arm.shoulder);
      v.wrist.copy(i?left:right).applyQuaternion(v.actorToModel);
      v.pole.set(arm.sign*.64,-.55,-.38).applyQuaternion(v.bones[0].quaternion);
      if(v.asset.source && v.stance.prone) v.pole.lerp(v.temp.set(arm.sign*.64,-.58,-.15),v.stance.prone);
      v.armResidual[i] = solveChain(v,arm);
    }
    // Refresh the actor root even for stationary or airborne rigs. The local
    // chain above deliberately doesn't depend on the previous world frame.
    unit.g.updateWorldMatrix(true,false);
    v.mesh.updateMatrixWorld(true);
  }

  function hitEffect(unit, on) {
    const v = unit.riptideVisual;
    if (v?.runtime === api) v.mesh.material = on ? v.asset.hurt : v.asset.mat;
  }
  function preview(THREE, asset) {
    // This preview uses the frozen authored stance and owns no extra skeleton.
    if (asset.source) return asset.source.runtime.preview(THREE,asset.source);
    const group=new THREE.Group(), mesh=new THREE.Mesh(asset.g,asset.previewMat || asset.mat);
    mesh.rotation.y=Math.PI; group.add(mesh);
    return group;
  }
  function dispose() {
    closed = true;
    for (const v of visuals) v.mesh.skeleton.dispose();
    visuals.clear();
    for (const asset of handles.values()) asset.then(result => result?.dispose(), () => {});
    handles.clear();
    for (const asset of converted.values()) asset.then(result => result?.dispose(), () => {});
    converted.clear();
    for (const asset of nativeCostumes.values()) asset.g.dispose();
    nativeCostumes.clear();
    for(const rig of hollowedVisuals)releaseHollowed(rig.unit);
    for(const asset of hollowedAssets.values())asset.g.dispose();
    hollowedAssets.clear();
    clipSource = null;
  }
  const api = {profiles,rosterProfiles, decode, create, convertApproved, cookCostume, donorClips, upgrade, load, eligible, apply, preparePose, posePrepared, fitWeapon, setLegPose, hitEffect, preview, skinVertex, cookHollowed, hollowedPose, releaseHollowed, dispose};
  return api;
});
