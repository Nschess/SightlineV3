'use strict';

// Offline review import only. The production game never calls this module.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const {createHash} = require('node:crypto');
const root = path.resolve(__dirname, '..');
const offline = path.join(root, 'AndroidProject/app/src/main/assets/www');
const three = require(path.join(offline, 'three.min.js'));
const names = ['Body', 'Left leg', 'Right leg', 'Left arm', 'Right arm'];
const channels = {POSITION: ['VEC3', 3], NORMAL: ['VEC3', 3], TEXCOORD_0: ['VEC2', 2], COLOR_0: ['VEC3', 3]};
const MAX_FILE_BYTES = 16 * 1024 * 1024;

function requireThat(ok, message) {
  if (!ok) throw new Error(message);
}
function at(items, i, label) {
  requireThat(Array.isArray(items) && Number.isInteger(i) && i >= 0 && i < items.length, 'Invalid ' + label);
  return items[i];
}
function decodeGlb(bytes) {
  requireThat(Buffer.isBuffer(bytes) && bytes.length >= 28 && bytes.length <= MAX_FILE_BYTES, 'Unsupported GLB size');
  requireThat(bytes.toString('ascii', 0, 4) === 'glTF' && bytes.readUInt32LE(4) === 2 &&
    bytes.readUInt32LE(8) === bytes.length, 'Invalid GLB 2.0 header');
  const jsonLength = bytes.readUInt32LE(12);
  requireThat(jsonLength % 4 === 0 && 28 + jsonLength <= bytes.length &&
    bytes.toString('ascii', 16, 20) === 'JSON', 'Invalid GLB JSON chunk');
  const binStart = 20 + jsonLength;
  const binLength = bytes.readUInt32LE(binStart);
  requireThat(binLength % 4 === 0 && binStart + 8 + binLength === bytes.length &&
    bytes.toString('ascii', binStart + 4, binStart + 8) === 'BIN\0', 'Expected one embedded binary chunk');
  const doc = JSON.parse(bytes.toString('utf8', 20, binStart));
  requireThat(doc.asset?.version === '2.0' && doc.buffers?.length === 1 &&
    !doc.buffers[0].uri && Number.isInteger(doc.buffers[0].byteLength) &&
    doc.buffers[0].byteLength > 0 && binLength >= doc.buffers[0].byteLength &&
    binLength - doc.buffers[0].byteLength <= 3, 'Expected one embedded glTF 2.0 buffer');
  for (const field of ['extensionsUsed','extensionsRequired','skins','animations','cameras']) {
    requireThat(!doc[field]?.length, 'Review import does not support ' + field);
  }
  return {doc, bin:bytes.subarray(binStart + 8, binStart + 8 + doc.buffers[0].byteLength)};
}
function bufferView(doc, bin, i) {
  const view = at(doc.bufferViews, i, 'buffer view');
  const start = view.byteOffset ?? 0, size = view.byteLength;
  requireThat(view.buffer === 0 && Number.isInteger(start) && start >= 0 &&
    Number.isInteger(size) && size > 0 && size <= bin.length - start, 'Buffer view escapes binary data');
  return {view, bytes:bin.subarray(start, start + size), start};
}
function readAccessor(doc, bin, index, type, width, isIndex = false) {
  const row = at(doc.accessors,index,'accessor');
  requireThat(row.type === type && !row.sparse && !row.normalized &&
    Number.isInteger(row.count) && row.count > 0, 'Unsupported accessor layout');
  const fmt = row.componentType;
  requireThat(isIndex ? fmt===5123 || fmt===5125 : fmt===5126, 'Expected floats or unsigned indices');
  const size = fmt===5123 ? 2 : 4, step = size*width;
  const {view,bytes,start} = bufferView(doc,bin,row.bufferView);
  const stride = view.byteStride ?? step, offset = row.byteOffset ?? 0;
  requireThat(Number.isInteger(offset) && offset >= 0 && (start+offset)%size===0 &&
    Number.isInteger(stride) && stride >= step && stride <= 252 && stride%size===0 &&
    (row.count-1)*stride + offset + step <= bytes.length, 'Accessor escapes buffer view');
  const values = new (isIndex ? Uint32Array : Float32Array)(row.count*width);
  for (let i=0;i<row.count;i++) for (let j=0;j<width;j++) {
    const p = offset + i*stride + j*size;
    values[i*width+j] = isIndex ? (size===2 ? bytes.readUInt16LE(p):bytes.readUInt32LE(p)) : bytes.readFloatLE(p);
  }
  requireThat(values.every(Number.isFinite), 'Non-finite vertex data');
  return values;
}
function currentRig() {
  const page = fs.readFileSync(path.join(offline,'index.html'),'utf8');
  const start = page.indexOf('var OPS = [');
  requireThat(start >= 0, 'Operator catalog unavailable');
  const op = vm.runInNewContext(page.slice(start,page.indexOf('];',start)+2)+'\nOPS').find(o=>o.id==='riptide');
  requireThat(op, 'Riptide operator unavailable');
  const noOp = () => {};
  const ctx = new Proxy({}, {get(_o,k) {return String(k).startsWith('create') ? () => ({addColorStop:noOp}) : noOp;}});
  const env = {document:{createElement(){return {getContext(){return ctx;}};}}};
  env.window=env;
  vm.runInNewContext(fs.readFileSync(path.join(offline,'character-realism-v12.js'),'utf8'),env,{timeout:3000});
  const builder=env.SightlineClaudeCharacterV128;
  builder.setQuality(.55);
  const base=builder.bake(op,three,1.5);
  const scale=[op.w,op.h,op.w];
  const anchors=[[0,0,0],[-.14,.85,0],[.14,.85,0],base.armLAnchor,base.armRAnchor];
  return {
    scale,
    parts:Object.fromEntries(names.map((name,i)=>[name, Array.from(anchors[i], (x,k)=>x*scale[k])])),
    grip:{left:base.handL,right:base.handR,leftRestDirection:base.armLDefault,rightRestDirection:base.armRDefault}
  };
}
function reviewArgs(args) {
  if(args[0]!=='--bind')return {rig:currentRig(),args};
  requireThat(typeof args[1]==='string' && fs.statSync(args[1]).size<65536,'Expected the exported Riptide bind JSON');
  const rig=JSON.parse(fs.readFileSync(args[1],'utf8'));
  const vector=v=>Array.isArray(v) && v.length===3 && v.every(Number.isFinite);
  requireThat(vector(rig.scale) && rig.scale.every(v=>v>0 && v<=2) &&
    names.every(n=>vector(rig.parts?.[n])) && vector(rig.grip?.left?.offset) &&
    vector(rig.grip?.right?.offset), 'Invalid Riptide bind JSON');
  return {rig,args:args.slice(2)};
}
function atlas(doc,bin) {
  requireThat(doc.images?.length===1 && doc.textures?.length===1 && doc.materials?.length===1,
    'Review budget allows one material and one embedded base-color atlas');
  const image=doc.images[0], material=doc.materials[0], pbr=material.pbrMetallicRoughness;
  requireThat(!image.uri && image.mimeType==='image/png' && doc.textures[0].source===0 &&
    pbr?.baseColorTexture?.index===0 && (pbr.baseColorTexture.texCoord??0)===0 &&
    !pbr.metallicRoughnessTexture && !material.normalTexture && !material.emissiveTexture &&
    !material.occlusionTexture && (material.alphaMode??'OPAQUE')==='OPAQUE',
    'Expected one opaque material using TEXCOORD_0 and an embedded PNG');
  const {bytes}=bufferView(doc,bin,image.bufferView);
  requireThat(bytes.length>=33 && bytes.subarray(0,8).toString('hex')==='89504e470d0a1a0a' &&
    bytes.readUInt32BE(8)===13 && bytes.toString('ascii',12,16)==='IHDR', 'Malformed embedded PNG header');
  const width=bytes.readUInt32BE(16),height=bytes.readUInt32BE(20);
  requireThat(width>0 && height>0 && width<=1024 && height<=1024 && bytes[24]===8 &&
    [2,6].includes(bytes[25]) && bytes[26]===0 && bytes[27]===0 && bytes[28]===0,
    'Expected a non-interlaced RGB/RGBA atlas of at most 1024 × 1024');
  return {bytes,width,height,material};
}
function importReview(bytes, rig = currentRig(), family = 'riptide') {
  const partNamesExpected = ['walker','brute','sprinter','spitter'].includes(family) ? ['Body','Left leg','Right leg'] : names;
  const {doc,bin}=decodeGlb(bytes);
  const scene=at(doc.scenes,doc.scene??0,'scene');
  requireThat(scene.nodes?.length===partNamesExpected.length && doc.nodes?.length===partNamesExpected.length &&
    doc.meshes?.length===partNamesExpected.length, 'Expected '+partNamesExpected.length+' named, independent rig parts');
  const image=atlas(doc,bin), group=new three.Group();
  let triangles=0,vertices=0,geometryBytes=0;
  const meshIds=new Set(), partNames=new Set();
  const near=(a,b)=>Array.isArray(a) && a.length===3 && a.every((x,i)=>Number.isFinite(x)&&Math.abs(x-b[i])<.001);
  for (const nodeId of scene.nodes) {
    const node=at(doc.nodes,nodeId,'node');
    requireThat(partNamesExpected.includes(node.name) && !partNames.has(node.name) && !meshIds.has(node.mesh) &&
      !node.children?.length && !node.matrix && node.skin===undefined &&
      (!node.rotation || (node.rotation.length===4 && node.rotation.every((x,i)=>x===(i===3?1:0)))) &&
      near(node.translation??[0,0,0],rig.parts[node.name]) && near(node.scale??[1,1,1],rig.scale),
      'Part names, pivots and scale must match the review rig: '+node.name);
    const list=at(doc.meshes,node.mesh,'mesh').primitives;
    requireThat(list?.length===1, 'Each part must have exactly one primitive');
    const p=list[0];
    requireThat((p.mode??4)===4 && p.material===0 && !p.targets?.length &&
      p.attributes && Object.keys(p.attributes).every(k=>Object.hasOwn(channels,k)),
      'Expected plain indexed triangles with the shared review material');
    const g=new three.BufferGeometry();
    for(const [semantic,[type,width]] of Object.entries(channels)){
      if(semantic==='COLOR_0' && p.attributes[semantic]===undefined) continue;
      const vals=readAccessor(doc,bin,p.attributes[semantic],type,width);
      if(semantic==='POSITION')requireThat(vals.every(x=>Math.abs(x)<3), 'Geometry outside the review scale');
      const attr={POSITION:'position',NORMAL:'normal',TEXCOORD_0:'uv',COLOR_0:'color'}[semantic];
      g.setAttribute(attr,new three.BufferAttribute(vals,width));geometryBytes+=vals.byteLength;
    }
    const pos=g.attributes.position.count;
    requireThat(Object.values(g.attributes).every(a=>a.count===pos), 'Vertex channel count mismatch');
    const raw=readAccessor(doc,bin,p.indices,'SCALAR',1,true);
    requireThat(raw.length%3===0 && raw.every(x=>x<pos) && pos<=65535, 'Invalid triangle indices or 16-bit vertex budget');
    const indices=Uint16Array.from(raw);
    g.setIndex(new three.BufferAttribute(indices,1));g.computeBoundingBox();
    const mesh=new three.Mesh(g,null);
    mesh.name=node.name;mesh.position.fromArray(node.translation??[0,0,0]);mesh.scale.fromArray(node.scale??[1,1,1]);
    group.add(mesh);
    triangles+=indices.length/3;vertices+=pos;geometryBytes+=indices.byteLength;
    partNames.add(node.name);meshIds.add(node.mesh);
  }
  const gpuMips=Math.ceil(image.width*image.height*4*4/3);
  function bindAtlas(texture) {
    requireThat(texture?.isTexture, 'Provide an atlas texture decoded by the offline review renderer');
    texture.flipY=false;texture.encoding=three.sRGBEncoding;texture.needsUpdate=true;
    const pbr=image.material.pbrMetallicRoughness;
    const unitValue=(value, fallback)=>typeof value==='number' && value>=0 && value<=1 ? value : fallback;
    const mat=new three.MeshStandardMaterial({map:texture,vertexColors:true,
      metalness:unitValue(pbr.metallicFactor,0),roughness:unitValue(pbr.roughnessFactor,1)});
    for(const mesh of group.children) mesh.material=mat;
    return mat;
  }
  return {group, image, rig, bindAtlas,
    report:{status:'REVIEW IMPORT OK',operator:family,sha256:createHash('sha256').update(bytes).digest('hex'),
      parts:group.children.map(o=>o.name),triangles,vertices,geometryBytes,
      drawSubmissionsForOneOpaquePass:group.children.length,
      atlas:{width:image.width,height:image.height,compressedBytes:image.bytes.length,estimatedRgba8WithMipmaps:gpuMips},
      notes:'Static rigid-part import. Image decoding and material rendering require an offline renderer. No gameplay, animation, or Android performance verification.'}};
}

module.exports={currentRig, importReview, reviewArgs};
if(require.main===module){
  try {
    if(process.argv[2]==='--rig')process.stdout.write(JSON.stringify(currentRig(),null,2)+'\n');
    else {
      const {args,rig}=reviewArgs(process.argv.slice(2));
      requireThat(args.length===1,'Usage: node tools/review-riptide-glb.cjs [--bind CONTRACT.json] FILE.glb or --rig');
      const file=args[0];
      requireThat(fs.statSync(file).size<=MAX_FILE_BYTES,'Unsupported GLB size');
      console.log(JSON.stringify(importReview(fs.readFileSync(file),rig).report,null,2));
    }
  } catch(err) {console.error(err.message);process.exitCode=1;}
}
