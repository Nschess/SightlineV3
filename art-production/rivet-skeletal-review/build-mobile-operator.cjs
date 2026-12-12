'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const {createHash} = require('node:crypto');
const {unpack, shells} = require('./inspect-operator-shells.cjs');
const {encodePng} = require('../../tools/render-riptide-glb-review.cjs');

const baseline = '215a52c51e357b1ea6daa014755eb99b8a795832685f640476b92fab8a148edb';
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const sat = x => Math.max(0, Math.min(1, x));
const fade = x => { const t = sat(x); return t * t * (3 - 2 * t); };
const ridge = (d, width) => Math.exp(-((d / width) ** 2));
const mix = (a, b, t) => a.map((value, i) => value + (b[i] - value) * t);

// Local UV space is normalized after a guard strip. Padding extends the
// nearest authored edge into the strip at both resolutions.
const tiles = [
  'jacket', 'trousers', 'sleeve', 'helmet',
  'carrier', 'yoke', 'pouch', 'hardplate',
  'glove', 'boot', 'webbing', 'skin',
  'lips', 'rubber', 'equipment', 'blank'
];
const palette = {
  jacket:[80,91,103], trousers:[67,78,89], sleeve:[82,103,126],
  helmet:[84,114,144], carrier:[56,69,85], yoke:[94,130,159],
  pouch:[89,109,125], hardplate:[107,125,143], glove:[47,57,65],
  boot:[66,72,75], webbing:[106,116,117], skin:[205,158,123],
  lips:[160,101,84], rubber:[42,49,54], equipment:[61,79,95], blank:[255,255,255]
};
const cobalt = [37,163,221];
const gutter = .16;

// The existing helmet, body bind and equipment silhouette identify each
// operator. Only Vesper uses the separately approved silhouette changes.
const operators = {
  rivet: ['3835c36c78f25dd1f817b6b7d02f41c8913359d0e07f3ff5899e6dfbfb2c9d7a', [64,83,110], [80,100,118], cobalt, 0.0, 'center'],
  tarn: ['ccc3958f816172cce2f9130ef234e56d0dca0950a46bac78b1f2a9bd6e94f762', [94,107,117], [59,78,91], cobalt, 0.14, 'angled'],
  quill: ['38ac7d1d25d4ad5d57f99b0732e615b8a6a9bc01df7ec7c10f9a798f0ee59bb6', [72,102,116], [90,111,128], cobalt, -0.10, 'edge'],
  cinder: ['eb99741b2e4fdce943a4d626a27080ec2b38c0aa6fe95e4a9ad3dc882e42dd65', [111,72,60], [79,63,59], [227,99,42], 0.11, 'angled'],
  moss: ['e024f8d5ae3c3069250a9dcde047d064d09cda68add40dd91c2c8050b860715c', [106,111,75], [93,92,64], [225,120,41], -0.08, 'edge'],
  brick: ['fa1a3a83dbde1357ddc3fc69ce7348d0d67129c6cfd98b185be8c7d8a1e90bba', [94,77,68], [116,90,76], [222,98,46], 0.0, 'crossbar'],
  dune: ['e7470a1fc990c8dd420b14ec811f1b3b948c5481a2a2eb7ad0c3697f9df3f34a', [151,121,86], [98,78,62], [221,107,48], 0.07, 'center']
};

function painted(tile, u, v, profile) {
  const edge = Math.min(u, 1-u, v, 1-v);
  const width = Math.abs(u-.5);
  const lay = profile?.[4] ?? 0;
  const folds = -.13*ridge(u-.29-.11*Math.sin(v*8)-lay*(v-.5),.033)
    +.10*ridge(u-.35-.11*Math.sin(v*8)-lay*(v-.5),.055)
    -.075*ridge(v-.67-.25*(u-.5),.029);
  const weave = .024*Math.cos(u*280)*Math.cos(v*270);
  const top = .08*(1-v);
  const faction = profile?.[3] ?? cobalt;
  let color = palette[tile], shade = 1;
  if (profile) {
    const [,cloth,plate] = profile;
    if (tile==='jacket' || tile==='trousers' || tile==='sleeve') color=mix(cloth,plate,tile==='sleeve'?.2:.12);
    if (tile==='helmet' || tile==='yoke' || tile==='hardplate') color=plate;
    if (tile==='carrier') color=plate.map(c=>c*.76);
    if (tile==='pouch' || tile==='equipment') color=mix(plate,cloth,.37);
    if (tile==='webbing') color=mix(plate,[126,118,102],.44);
  }
  switch(tile) {
    case 'jacket':
    case 'trousers':
    case 'sleeve':
      shade = 1+folds+weave+top-.21*ridge(width-.405,.026);
      if (tile === 'trousers') {
        // Front and rear textile panels, knees remain hard protective gear.
        color = mix(color,profile ? profile[2] : [90,111,128],.5*fade((.31-width)/.10));
        shade -= .13*ridge(v-.49-.12*(u-.5),.027);
      }
      if (tile === 'sleeve') {
        const cuff = fade((v-.21)/.055)*fade((.47-v)/.06);
        color = mix(color,faction,.55*cuff);
      }
      break;
    case 'helmet':
      // Crown, visor lip, and a broad painted center channel.
      color = mix(color,profile?faction:[71,150,193],.72*fade((.15-width)/.04));
      shade = 1+top-.26*ridge(v-.68,.032)-.31*fade((v-.83)/.10)
        +.08*ridge(width-.177,.024);
      break;
    case 'carrier': {
      const stripeHeight=v+lay*(u-.5);
      const bars={
        center:fade((.22-width)/.05),
        angled:1,
        edge:fade((width-.20)/.07),
        crossbar:1
      };
      const stripe=fade((stripeHeight-.12)/.04)*fade((.32-stripeHeight)/.04);
      color = mix(color,faction,.92*stripe*(profile?bars[profile[5]]:1));
      shade = .88+.14*fade(edge/.12)+.12*ridge(v-.34,.018);
      break;
    }
    case 'yoke':
      shade = .86+.22*fade(edge/.14)+.08*ridge(v-.22,.031);
      color = mix(color,faction,.8*fade((.36-v)/.07));
      break;
    case 'pouch':
      shade = .79+.20*fade(edge/.12)+top-.24*ridge(v-.37,.040);
      shade += .16*ridge(v-.31,.024)*fade((.42-width)/.08);
      break;
    case 'hardplate':
    case 'equipment':
      shade = .70+.24*fade(edge/.11)+top+.095*ridge(v-.23-.22*width,.047);
      break;
    case 'boot':
    case 'glove':
    case 'webbing':
      shade = 1+top-.18*ridge(v-.62,.06)-.14*ridge(width-.38,.03)+weave;
      break;
    case 'skin':
      shade = 1-.10*ridge(v-.46,.05)*ridge(width-.24,.11)
        +.07*ridge(v-.61,.10)*ridge(width-.23,.14)
        -.08*fade((width-.27)/.20)+.08*ridge(width,.09)*ridge(v-.58,.09);
      break;
  }
  return color.map(value => value*shade);
}

function atlas(size, profile) {
  const rgb = Buffer.alloc(size*size*3), stride = size/4;
  for (let y=0; y<size; y++) for (let x=0; x<size; x++) {
    const tile = tiles[Math.floor(y/stride)*4+Math.floor(x/stride)];
    const uv = [x,y].map(value => sat(((value%stride+.5)/stride-gutter)/(1-2*gutter)));
    rgb.set(painted(tile,...uv,profile).map(value => Math.round(255*sat(value/255))), (y*size+x)*3);
  }
  return encodePng(size,size,rgb);
}

function panel(name, shell) {
  const id = shell.first;
  if (name === 'camo') return id < 1320 ? 'jacket' : id < 2856 ? 'trousers' : 'sleeve';
  if (name === 'gear') {
    if (id < 576) return 'glove';
    if (id < 1332) return 'boot';
    if (id === 1332) return 'helmet';
    if (id === 3966 || id === 4062) return 'carrier';
    if (id >= 4158 && id <= 4350) return 'pouch';
    if (id === 4446 || id === 4542) return 'yoke';
    return 'equipment';
  }
  if (name === 'armor') return id < 192 ? 'boot' : id >= 336 && id <= 624 ? 'yoke' : 'hardplate';
  if (name === 'under') return 'pouch';
  return name;
}

function rosterPanel(name, {lo,hi}) {
  const [w,h,d]=hi.map((v,i)=>v-lo[i]);
  const middleX=(hi[0]+lo[0])/2;
  if (name==='camo') {
    if (Math.abs(middleX)>.22 && hi[1]>1.23) return 'sleeve';
    return hi[1]<1.08 && lo[1]<.62?'trousers':'jacket';
  }
  if (name==='gear') {
    if (hi[1]<.23) return 'boot';
    if (lo[1]>1.58 && w>.14 && h>.08 && d>.12) return 'helmet';
    if (lo[1]>1.12 && h>.24 && w>.20) return 'carrier';
    if (lo[1]>1.45 && lo[1]<1.58 && Math.abs(middleX)>.05) return 'yoke';
    if (lo[1]>.78 && hi[1]<1.04 && Math.abs(middleX)>.35) return 'glove';
    return 'equipment';
  }
  if (name==='armor') return hi[1]<.22?'boot':lo[1]>1.35?'yoke':'hardplate';
  return name==='under'?'pouch':name;
}

function shape(tile, point) {
  const [x,y,z] = point;
  if (tile === 'carrier') {
    const shoulder = sat((y-1.13)/.36);
    return [x*(.86+.14*shoulder),y,z*(1-.10*(x/.18)**2)];
  }
  if (tile === 'helmet') {
    return [x*(1+.035*ridge(y-1.69,.049)),y,z];
  }
  if (tile === 'yoke' && Math.abs(x) > .165) {
    return [x,y-.017*fade((Math.abs(x)-.20)/.13),z*.95];
  }
  return point;
}

function normalFor(tile, point, normal) {
  // J^-T transfers the source normals with the changed continuous surface.
  // These edits have positive Jacobians, so the cofactor product only needs
  // to be normalized. Undeformed geometry retains the exact original normal.
  const moved = shape(tile,point);
  if (moved === point) return normal;
  const basis = point.map((_, axis) => {
    const target = point.slice();
    target[axis] += .0001;
    return shape(tile,target).map((value,i) => (value-moved[i])/.0001);
  });
  const cross = ([a,b,c],[x,y,z]) => [b*z-c*y,c*x-a*z,a*y-b*x];
  const cofactors = [cross(basis[1],basis[2]),cross(basis[2],basis[0]),cross(basis[0],basis[1])];
  const transformed = point.map((_,axis) => cofactors.reduce((sum,c,i) => sum+c[axis]*normal[i],0));
  const length = Math.hypot(...transformed);
  return transformed.map(value => value/length);
}

function uvFor(tile, shell, p) {
  const [x,y,z] = p;
  const coord = (v,i) => (v-shell.lo[i])/Math.max(.001,shell.hi[i]-shell.lo[i]);
  let u = coord(x,0), v = 1-coord(y,1);
  if (tile === 'boot') u = coord(z,2);
  if (tile === 'sleeve') u = coord(z,2);
  if (tile === 'skin') {
    u = .5 + x/.18;
    v = 1-(y-1.55)/.21;
  }
  const id = tiles.indexOf(tile);
  assert.ok(id >= 0, tile);
  const guarded = q => gutter+sat(q)*(1-2*gutter);
  return [(id%4+guarded(u))/4,(Math.floor(id/4)+guarded(v))/4];
}

function build(input, output, size, id='vesper') {
  const profile=operators[id];
  assert.ok(id==='vesper'||profile,'Unknown roster operator '+id);
  assert.equal(hash(fs.readFileSync(input)),profile?.[0]??baseline,'Use the exact R7 asset for '+id);
  assert.ok([128,256].includes(size),'Compare 128 or 256 square atlases');
  const asset = unpack(input), {doc,bin} = asset;
  const chunks = doc.bufferViews.map(v => bin.subarray(v.byteOffset??0,(v.byteOffset??0)+v.byteLength));
  const attributes = {
    POSITION:[Float32Array,3,5126,'VEC3'], NORMAL:[Float32Array,3,5126,'VEC3'],
    TEXCOORD_0:[Float32Array,2,5126,'VEC2'], JOINTS_0:[Uint8Array,4,5121,'VEC4'],
    WEIGHTS_0:[Uint8Array,4,5121,'VEC4']
  };
  function emit(key, values) {
    const [Type,width,componentType,type] = attributes[key]??[Uint16Array,1,5123,'SCALAR'];
    const bufferView = chunks.length, array = Type.from(values);
    const bytes = Buffer.from(array.buffer);
    chunks.push(bytes);
    doc.bufferViews.push({buffer:0,byteLength:bytes.length,target:key==='indices'?34963:34962});
    const a = {bufferView, type, componentType, count:array.length/width};
    if (key === 'WEIGHTS_0') a.normalized = true;
    if (key === 'POSITION') {
      a.min = Array(width).fill(Infinity);
      a.max = Array(width).fill(-Infinity);
      for (let i=0; i<array.length; i++) {
        const axis = i%width;
        a.min[axis] = Math.min(a.min[axis],array[i]);
        a.max[axis] = Math.max(a.max[axis],array[i]);
      }
    }
    return doc.accessors.push(a)-1;
  }
  for (const primitive of doc.meshes[0].primitives) {
    const material = doc.materials[primitive.material], name = material.name;
    if (['accent','metal','lens','hair','eye','iris'].includes(name) ||
        profile&&['skin','lips','paint','cloth','shades'].includes(name)) continue;
    const materialData = material.pbrMetallicRoughness;
    materialData.baseColorTexture = {index:0};
    materialData.baseColorFactor = [1,1,1,1];
    const out = Object.fromEntries(Object.keys(attributes).map(k=>[k,[]])), indices = [];
    const src = Object.fromEntries(Object.entries(primitive.attributes).map(([k,i])=>[k,asset.array(i)]));
    for (const shell of shells(asset,primitive)) {
      const tile = profile?rosterPanel(name,shell):panel(name,shell), ids = new Map();
      for (const i of shell.indices) {
        if (!ids.has(i)) {
          ids.set(i,out.POSITION.length/3);
          const p = Array.from(src.POSITION.subarray(i*3,i*3+3));
          const n = Array.from(src.NORMAL.subarray(i*3,i*3+3));
          out.POSITION.push(...(profile?p:shape(tile,p)));
          out.NORMAL.push(...(profile?n:normalFor(tile,p,n)));
          out.TEXCOORD_0.push(...uvFor(tile,shell,p));
          for (const k of ['JOINTS_0','WEIGHTS_0']) out[k].push(...src[k].subarray(i*4,i*4+4));
        }
        indices.push(ids.get(i));
      }
    }
    primitive.indices = emit('indices',indices);
    primitive.attributes = Object.fromEntries(Object.entries(out).map(([k,data])=>[k,emit(k,data)]));
  }
  chunks[doc.images[0].bufferView] = atlas(size,profile);
  pack(doc,chunks,output);
}

function pack(doc, chunks, output) {
  const primitives = doc.meshes[0].primitives;
  const all = [...new Set([...primitives.flatMap(p=>[p.indices,...Object.values(p.attributes)]),
    ...doc.skins.map(s=>s.inverseBindMatrices),
    ...doc.animations.flatMap(a=>a.samplers.flatMap(s=>[s.input,s.output]))])];
  const slots = new Map(all.map((v,i)=>[v,i]));
  doc.accessors = all.map(i=>doc.accessors[i]);
  for (const p of primitives) {
    p.indices = slots.get(p.indices);
    for (const k of Object.keys(p.attributes)) p.attributes[k] = slots.get(p.attributes[k]);
  }
  for (const skin of doc.skins) skin.inverseBindMatrices = slots.get(skin.inverseBindMatrices);
  for (const a of doc.animations) for (const s of a.samplers) {
    s.input = slots.get(s.input);
    s.output = slots.get(s.output);
  }
  const owners = [...doc.accessors,...doc.images];
  const views = [...new Set(owners.map(x=>x.bufferView))];
  const remap = new Map(views.map((v,i)=>[v,i]));
  let size = 0;
  const binary = [];
  doc.bufferViews = views.map(index => {
    const bytes = chunks[index], padded = Buffer.alloc((bytes.length+3)&~3);
    bytes.copy(padded);
    binary.push(padded);
    const view = {...doc.bufferViews[index],byteOffset:size,byteLength:bytes.length};
    size += padded.length;
    return view;
  });
  for (const owner of owners) owner.bufferView = remap.get(owner.bufferView);
  doc.buffers[0].byteLength = size;
  const json = Buffer.from(JSON.stringify(doc)), aligned = Buffer.alloc((json.length+3)&~3,32);
  json.copy(aligned);
  const header = Buffer.alloc(20), binHeader = Buffer.alloc(8);
  header.write('glTF'); header.writeUInt32LE(2,4);
  header.writeUInt32LE(28+aligned.length+size,8); header.writeUInt32LE(aligned.length,12);
  header.write('JSON',16); binHeader.writeUInt32LE(size); binHeader.write('BIN\0',4);
  const file = Buffer.concat([header,aligned,binHeader,...binary]);
  fs.writeFileSync(output,file,{flag:'wx'});
  console.log(JSON.stringify({atlasSize:chunks[views[doc.images[0].bufferView]].readUInt32BE(16),sha256:hash(file),bytes:file.length}));
}

if (require.main === module) {
  const [input,output,size,id] = process.argv.slice(2);
  assert.ok(input&&output,'Usage: build-mobile-operator.cjs R7_OPERATOR.glb OUT.glb 128|256 [operatorId]');
  build(input,output,Number(size),id);
}

module.exports={build,pack};
