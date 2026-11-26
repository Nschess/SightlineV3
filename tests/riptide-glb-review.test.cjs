'use strict';
const assert=require('node:assert/strict');
const test=require('node:test');
const fs=require('node:fs');
const path=require('node:path');
const {currentRig,importReview}=require('../tools/review-riptide-glb.cjs');
const root=path.resolve(__dirname,'..');
const rig=currentRig();
const names=Object.keys(rig.parts);

function fixture(edit=()=>{}) {
  const doc={asset:{version:'2.0'},scene:0,scenes:[{nodes:[0,1,2,3,4]}],
    nodes:names.map((name,mesh)=>({name,mesh,translation:[...rig.parts[name]],scale:[...rig.scale]})),
    materials:[{pbrMetallicRoughness:{baseColorTexture:{index:0}}}],textures:[{source:0}],images:[],
    meshes:[],accessors:[],bufferViews:[],buffers:[]};
  let offset=0;
  const binary=[];
  function view(data) {
    const i=doc.bufferViews.length,pad=(4-data.length%4)%4;
    doc.bufferViews.push({buffer:0,byteOffset:offset,byteLength:data.length});
    binary.push(data,Buffer.alloc(pad));offset+=data.length+pad;return i;
  }
  function push(data,type,componentType) {
    const i=doc.accessors.length;
    doc.accessors.push({bufferView:view(Buffer.from(data.buffer)),count:3,type,componentType});
    return i;
  }
  const positions=push(new Float32Array([0,0,0,.08,0,0,0,.08,0]),'VEC3',5126);
  const normals=push(new Float32Array([0,0,1,0,0,1,0,0,1]),'VEC3',5126);
  const uv=push(new Float32Array([0,0,1,0,0,1]),'VEC2',5126);
  const idx=push(new Uint16Array([0,1,2]),'SCALAR',5123);
  for(const name of names)doc.meshes.push({name,primitives:[{attributes:{POSITION:positions,NORMAL:normals,TEXCOORD_0:uv},indices:idx,material:0}]});
  // Real 1 × 1 RGB PNG. The loader reads the header without decoding pixels.
  const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGNgYGAAAAAEAAH2FzhVAAAAAElFTkSuQmCC','base64');
  doc.images=[{mimeType:'image/png',bufferView:view(png)}];
  doc.buffers=[{byteLength:offset}];
  edit(doc,binary);
  const json=Buffer.from(JSON.stringify(doc)), jsonPad=Buffer.alloc((4-json.length%4)%4,32);
  const data=Buffer.concat(binary), header=Buffer.alloc(20), binHeader=Buffer.alloc(8);
  header.write('glTF');header.writeUInt32LE(2,4);header.writeUInt32LE(28+json.length+jsonPad.length+data.length,8);
  header.writeUInt32LE(json.length+jsonPad.length,12);header.write('JSON',16);
  binHeader.writeUInt32LE(data.length);binHeader.write('BIN',4);
  return Buffer.concat([header,json,jsonPad,binHeader,data]);
}

test('embedded rigid mesh parts load with the current Riptide pivots into bundled Three.js',()=>{
  const {group,report,rig:bind,bindAtlas}=importReview(fixture(),rig);
  assert.deepEqual(group.children.map(o=>o.name),names);
  for (const mesh of group.children) {
    assert.deepEqual(mesh.position.toArray(),rig.parts[mesh.name]);
    assert.deepEqual(mesh.scale.toArray(),rig.scale);
    assert.equal(mesh.geometry.index.count,3);
  }
  const arm=group.getObjectByName('Right arm');
  arm.rotation.z=Math.PI/4;group.updateMatrixWorld(true);
  const pivot=arm.position.clone().set(0,0,0);
  assert.deepEqual(arm.localToWorld(pivot).toArray(),rig.parts['Right arm']);
  assert.deepEqual(bind.grip.right,rig.grip.right);
  assert.equal(report.drawSubmissionsForOneOpaquePass,5);
  assert.equal(report.triangles,5);
  assert.equal(report.geometryBytes,510);
  assert.equal(report.atlas.width,1);
  const three=require(path.join(root,'AndroidProject/app/src/main/assets/www/three.min.js'));
  const texture=new three.DataTexture(new Uint8Array([0,0,0,255]),1,1);
  const material=bindAtlas(texture);
  assert.ok(group.children.every(o=>o.material===material));
  assert.equal(material.map.flipY,false);
  assert.equal(material.map.encoding,three.sRGBEncoding);
});

test('review import rejects mismatched origins, external assets, bad indices and unsupported skinning',()=>{
  assert.throws(()=>importReview(fixture(d=>{d.nodes[3].translation[0]+=.04;}),rig),/pivots/);
  assert.throws(()=>importReview(fixture(d=>{d.images[0].uri='external.png';}),rig),/embedded PNG/);
  assert.throws(()=>importReview(fixture((_d,b)=>b[6].writeUInt16LE(3,0)),rig),/triangle indices/);
  assert.throws(()=>importReview(fixture(d=>{d.skins=[{}];}),rig),/skins/);
  assert.throws(()=>importReview(fixture(d=>{d.accessors[0].count=99999999;}),rig),/escapes/);
});

test('both Android game pages keep the offline review loader outside the match and raycast paths',()=>{
  for(const tree of ['www','phone-host']){
    const html=fs.readFileSync(path.join(root,'AndroidProject/app/src/main/assets',tree,'index.html'),'utf8');
    assert.doesNotMatch(html,/review-riptide-glb|importReview|bakeFrontierReview/);
    assert.match(html,/hitMeshes\.push\(b\.body, b\.legs, b\.legR\)/);
    assert.match(html,/raycaster\.intersectObjects\(targets, false\)/);
  }
});
