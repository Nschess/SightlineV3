// Detached loader for the static Tileworks export and the bundled Three.js r128.
// The caller owns the returned environment for the lifetime of a single map.
(function (scope) {
  'use strict';

  // Coordinates of the authored pier in the untransformed West south brick batch, in metres.
  // Long backing faces have only corner vertices. Evaluate the smooth reach within each face.
  function westPierMaterial(brick) {
    const local = brick.clone();
    local.name = 'West drying range / sheltered pier';
    local.customProgramCacheKey = () => 'west-pier-fill-v1/' + brick.customProgramCacheKey();
    local.onBeforeCompile = (shader, renderer) => {
      brick.onBeforeCompile(shader, renderer);
      shader.vertexShader = 'varying vec3 vPierPosition;\n' + shader.vertexShader.replace(
        '#include <begin_vertex>', '#include <begin_vertex>\nvPierPosition = position;');
      shader.fragmentShader = 'varying vec3 vPierPosition;\n' + shader.fragmentShader.replace(
        '#include <aomap_fragment>', `#include <aomap_fragment>
          float reach = 1.0 - smoothstep(0.25, 1.85, abs(vPierPosition.z - 15.0));
          float inset = smoothstep(0.05, 0.29, -30.0 - vPierPosition.x);
          float toe = 1.0 - smoothstep(0.05, 1.25, vPierPosition.y);
          float topFade = 1.0 - smoothstep(4.8, 5.65, vPierPosition.y);
          reflectedLight.indirectDiffuse *= 1.0 - reach * topFade *
            (0.46 * inset + toe * (0.26 - 0.12 * inset));`);
    };
    return local;
  }

  const scriptURL = scope.document?.currentScript?.src;
  const shelterURL = scriptURL ? new URL('tileworks-shelter.png', scriptURL).href : 'scene-art/tileworks-shelter.png';

  // Matches the ten elevation strips in bake_shelter.py. Loft, hall, canopy and
  // corner returns instead use their roof profiles and inward-facing surfaces.
  const sectors = new Map(Object.entries({
    North: 0, East: 1, South: 2, West: 3, 'Cover 00': 4, 'Cover 01': 5,
    'Cover 03': 6, 'Cover 04': 7, 'Cover 18': 8, 'Cover 19': 9,
    'Drying loft': 10, 'Dispatch hall': 11, 'Packing floor': 12, Corner: 13
  }));
  function shelterSector(name) {
    const sector = name.split(' / ')[0];
    return sectors.get(sector) ?? sectors.get(sector.split(' ')[0]);
  }

  function applyCourtShelter(material, mask) {
    const display = material.onBeforeCompile;
    const previousKey = material.customProgramCacheKey();
    material.customProgramCacheKey = () => 'tileworks-shelter-v2/' + previousKey;
    material.onBeforeCompile = (shader, renderer) => {
      display.call(material, shader, renderer);
      shader.uniforms.courtShelter = {value: mask};
      const varyings = 'varying vec4 vCourtCoord;\nvarying float vCourtUp;\n';
      shader.vertexShader = varyings + 'attribute float shelterSector;\n' + shader.vertexShader.replace(
        '#include <begin_vertex>', `#include <begin_vertex>
          vec4 site = vec4(position,1.0);
          vec3 face = normal;
          #ifdef USE_INSTANCING
            site = instanceMatrix * site;
            face = mat3(instanceMatrix) * face;
          #endif
          vec3 p = (modelMatrix * site).xyz;
          vCourtUp = normalize(mat3(modelMatrix) * face).y;
          float id = shelterSector;
          vec3 coord = p;
          if (id < 4.0) {
            float station, span, depth;
            if (id < 0.5) { station=p.x; span=30.0; depth=-40.0-p.z; }
            else if (id < 1.5) { station=p.z; span=40.0; depth=p.x-30.0; }
            else if (id < 2.5) { station=-p.x; span=30.0; depth=p.z-40.0; }
            else { station=-p.z; span=40.0; depth=-30.0-p.x; }
            coord=vec3(0.5+station/(2.0*span),p.y/6.0,(depth-0.05)/0.24);
          } else if (id < 10.0) {
            // Read the approved wall envelope: length, half width and height in metres.
            float length, halfWidth, height, along, across;
            if (id < 6.0) {
              length=20.0; halfWidth=1.0; height=4.5;
              along=p.z-(id<4.5 ? -4.0 : 4.0); across=p.x-(id<4.5 ? -12.0 : 12.0);
            } else if (id < 8.0) {
              length=11.0; halfWidth=0.75; height=4.0;
              along=p.x-(id<6.5 ? -8.5 : 8.5); across=p.z+16.0;
            } else {
              length=6.0; halfWidth=1.0; height=3.0;
              along=p.z-(id<8.5 ? 4.0 : -4.0); across=p.x-(id<8.5 ? 23.0 : -23.0);
            }
            coord=vec3(0.5+along/length,p.y/height,(halfWidth-abs(across))/0.17);
          }
          vCourtCoord=vec4(coord,id);`);
      shader.fragmentShader = varyings + 'uniform sampler2D courtShelter;\n' + shader.fragmentShader.replace(
        '#include <aomap_fragment>', `#include <aomap_fragment>
          vec3 c = vCourtCoord.xyz;
          float id = vCourtCoord.w, loss = 0.0;
          if (id < 9.5) {
            vec2 uv=(vec2(0.5)+vec2(clamp(c.x,0.0,1.0)*319.0,id*32.0+clamp(c.y,0.0,1.0)*31.0))/320.0;
            vec2 field=texture2D(courtShelter,uv).rg;
            loss=mix(field.r,field.g,smoothstep(0.0,1.0,c.z));
            // Keep the accepted west pier's continuous profile at its original location.
            float pierDistance=abs(80.0*c.x-40.0+15.0);
            if (id>2.5 && id<3.5 && pierDistance<1.85) {
              float inset=smoothstep(0.0,1.0,c.z);
              float toe=1.0-smoothstep(0.05,1.25,6.0*c.y);
              loss=(1.0-smoothstep(0.25,1.85,pierDistance))*(1.0-smoothstep(4.8,5.65,6.0*c.y))*
                (0.46*inset+toe*(0.26-0.12*inset));
            }
          } else if (id < 10.5) {
            // Under the pitched drying roof. Leave sky-facing tiles and exterior return clear.
            float roof=11.10-0.57*abs(c.x+35.5);
            float inside=(1.0-smoothstep(2.55,3.22,abs(c.x+35.5)))*
                         (1.0-smoothstep(4.85,5.4,abs(c.z+36.05)));
            loss=0.46*inside*smoothstep(5.95,6.65,c.y)*(1.0-smoothstep(roof-0.24,roof+0.04,c.y));
          } else if (id < 11.5) {
            // Sashes sit behind the segmental brick openings below the dispatch hall eaves.
            float edge=abs(mod(c.x+28.8,4.8)-2.4);
            float arch=8.68+0.76*sqrt(max(0.0,1.0-pow(edge/1.69,2.0)));
            loss=0.42*smoothstep(41.78,42.50,-c.z)*(1.0-smoothstep(42.65,43.05,-c.z))*
                 smoothstep(6.55,6.96,c.y)*(1.0-smoothstep(arch-0.10,arch+0.24,c.y))*
                 (1.0-smoothstep(1.59,1.87,edge));
          } else if (id < 12.5) {
            // Packing canopy: a bright open lip and increasingly sheltered posts and back wall.
            float run=-c.z-43.68;
            float roof=7.99+0.235*clamp(run,0.0,4.47);
            loss=(0.16+0.35*smoothstep(0.0,4.35,run))*smoothstep(-0.2,0.42,run)*
                 (1.0-smoothstep(4.6,5.0,run))*(1.0-smoothstep(roof-0.18,roof+0.05,c.y));
          } else {
            loss=0.13*(1.0-smoothstep(0.05,1.25,c.y));
          }
          // Sky-facing caps remain open. The two-sided lane wall footings share no cast shadow.
          reflectedLight.indirectDiffuse *= 1.0-loss*(1.0-smoothstep(0.20,0.75,vCourtUp));`);
    };
  }
  async function prepare(THREE, buffer, {legacyDisplay = true} = {}) {
    const header = new DataView(buffer);
    if (header.getUint32(0, true) !== 0x46546c67 || header.getUint32(4, true) !== 2 ||
        header.getUint32(8, true) !== buffer.byteLength || header.getUint32(16, true) !== 0x4e4f534a) {
      throw new Error('Invalid Tileworks GLB header');
    }
    const jsonLength = header.getUint32(12, true);
    const doc = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 20, jsonLength)));
    const start = 28 + jsonLength;
    if (header.getUint32(start - 4, true) !== 0x004e4942 ||
        start + header.getUint32(start - 8, true) !== buffer.byteLength ||
        doc.buffers.length !== 1 || doc.extras?.role?.startsWith('visual environment;') !== true) {
      throw new Error('Unexpected static environment format');
    }

    const group = new THREE.Group();
    group.name = doc.extras.role === 'visual environment; Courtyard cover' ? 'Tileworks / cover' : 'Tileworks / visual environment';
    const textures = [], materials = [], geometries = [], instances = [];
    function dispose() {
      group.clear();
      for (const resources of [instances, geometries, materials, textures]) {
        for (const item of resources) item.dispose();
        resources.length = 0;
      }
    }
    function bytes(index) {
      const view = doc.bufferViews[index];
      const offset = view.byteOffset || 0;
      if (view.buffer !== 0 || offset + view.byteLength > doc.buffers[0].byteLength) {
        throw new Error('Invalid Tileworks buffer view');
      }
      return new Uint8Array(buffer, start + offset, view.byteLength);
    }
    function attribute(id) {
      const a = doc.accessors[id], slice = bytes(a.bufferView);
      const Type = {5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array}[a.componentType];
      const width = {SCALAR: 1, VEC2: 2, VEC3: 3}[a.type];
      if (!Type || !width || a.byteOffset || doc.bufferViews[a.bufferView].byteStride ||
          a.sparse || slice.length !== a.count * width * Type.BYTES_PER_ELEMENT) {
        throw new Error('Unexpected static geometry accessor');
      }
      return new THREE.BufferAttribute(new Type(buffer, slice.byteOffset, a.count * width), width);
    }
    try {
      const colorMaps = new Set(doc.materials.map(m => m.pbrMetallicRoughness.baseColorTexture?.index));
      const wrapping = {10497: THREE.RepeatWrapping, 33648: THREE.MirroredRepeatWrapping, 33071: THREE.ClampToEdgeWrapping};
      for (const [i, t] of doc.textures.entries()) {
        const im = doc.images[t.source], sampler = doc.samplers[t.sampler];
        const url = URL.createObjectURL(new Blob([bytes(im.bufferView)], {type: im.mimeType}));
        try {
          const texture = await new THREE.TextureLoader().loadAsync(url);
          textures.push(texture);
          texture.name = im.name;
          texture.flipY = false;
          texture.encoding = colorMaps.has(i) ? THREE.sRGBEncoding : THREE.LinearEncoding;
          texture.wrapS = wrapping[sampler.wrapS];
          texture.wrapT = wrapping[sampler.wrapT];
          texture.needsUpdate = true;
        } finally {
          URL.revokeObjectURL(url);
        }
      }
      let shelter = null;
      if (group.name === 'Tileworks / visual environment') {
        try {
          shelter = await new THREE.TextureLoader().loadAsync(shelterURL);
          shelter.name = 'Tileworks / indirect fill';
          shelter.flipY = false;
          shelter.generateMipmaps = false;
          shelter.minFilter = shelter.magFilter = THREE.LinearFilter;
          textures.push(shelter);
        } catch (error) {
          console.warn('Courtyard shelter field unavailable; retaining the accepted west pier.', error);
        }
      }
      for (const record of doc.materials) {
        const pbr = record.pbrMetallicRoughness;
        const response = textures[pbr.metallicRoughnessTexture?.index] || null;
        const material = new THREE.MeshStandardMaterial({
          name: record.name, map: textures[pbr.baseColorTexture?.index] || null,
          vertexColors: doc.meshes.some(m => m.primitives[0].material === materials.length && m.primitives[0].attributes.COLOR_0 !== undefined),
          normalMap: textures[record.normalTexture?.index] || null,
          normalScale: new THREE.Vector2(1, -1), // glTFLoader r128 uses a flipped Y without explicit tangents
          metalness: pbr.metallicFactor, roughness: pbr.roughnessFactor,
          metalnessMap: response, roughnessMap: response,
          side: record.doubleSided ? THREE.DoubleSide : THREE.FrontSide
        });
        if (pbr.baseColorFactor) material.color.fromArray(pbr.baseColorFactor);
        // Same isolated display transfer used by riptide-stylized-runtime.js on this game canvas.
        if (legacyDisplay) material.onBeforeCompile = (shader, renderer) => {
          const target = renderer.getRenderTarget();
          const encoding = target ? target.texture.encoding : renderer.outputEncoding;
          if (encoding === THREE.LinearEncoding) {
            shader.fragmentShader = shader.fragmentShader.replace('#include <encodings_fragment>',
              'gl_FragColor = LinearTosRGB( gl_FragColor );');
          }
        };
        if (shelter && record.name !== 'ground') applyCourtShelter(material, shelter);
        materials.push(material);
      }
      const placements = doc.meshes.map(() => []);
      for (const id of doc.scenes[doc.scene].nodes) {
        const node = doc.nodes[id];
        const matrix = new THREE.Matrix4();
        if (node.matrix) matrix.fromArray(node.matrix);
        placements[node.mesh].push(matrix);
      }
      for (const [i, mesh] of doc.meshes.entries()) {
        const p = mesh.primitives[0], matrices = placements[i];
        const g = new THREE.BufferGeometry();
        geometries.push(g);
        g.setAttribute('position', attribute(p.attributes.POSITION));
        g.setAttribute('normal', attribute(p.attributes.NORMAL));
        g.setAttribute('uv', attribute(p.attributes.TEXCOORD_0));
        if (p.attributes.COLOR_0 !== undefined) g.setAttribute('color', attribute(p.attributes.COLOR_0));
        g.setIndex(attribute(p.indices));
        g.computeBoundingBox();
        let draw;
        if (matrices.length === 1) {
          draw = new THREE.Mesh(g, materials[p.material]);
          draw.applyMatrix4(matrices[0]);
          g.computeBoundingSphere();
        } else {
          draw = new THREE.InstancedMesh(g, materials[p.material], matrices.length);
          instances.push(draw);
          const bounds = new THREE.Box3(), box = new THREE.Box3();
          matrices.forEach((m, j) => {
            draw.setMatrixAt(j, m);
            bounds.union(box.copy(g.boundingBox).applyMatrix4(m));
          });
          // r128 frustum tests consult geometry.boundingSphere. Each sector owns its geometry.
          g.boundingSphere = bounds.getBoundingSphere(new THREE.Sphere());
          draw.frustumCulled = true;
        }
        const zone = shelterSector(mesh.name);
        if (shelter && zone !== undefined) {
          const ids = new Uint8Array(g.attributes.position.count).fill(zone);
          g.setAttribute('shelterSector', new THREE.BufferAttribute(ids, 1));
        } else if (!shelter && mesh.name === 'West south / brick') {
          draw.material = westPierMaterial(draw.material);
          materials.push(draw.material);
        }
        draw.name = mesh.name;
        draw.matrixAutoUpdate = false;
        group.add(draw);
      }
      group.updateMatrixWorld(true);
      return {group, dispose};
    } catch (error) {
      dispose();
      throw error;
    }
  }
  scope.SightlineTileworksAsset = {prepare};
})(globalThis);
