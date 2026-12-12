'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

function glbChunks(bytes) {
  assert.equal(bytes.toString('ascii',0,4),'glTF');
  assert.equal(bytes.readUInt32LE(4),2);
  assert.equal(bytes.readUInt32LE(8),bytes.length);
  const jsonSize=bytes.readUInt32LE(12);
  const doc=JSON.parse(bytes.toString('utf8',20,20+jsonSize));
  const bin=bytes.subarray(28+jsonSize);
  assert.equal(bytes.toString("ascii",16,20),"JSON");
  assert.equal(bytes.readUInt32LE(20+jsonSize),bin.length);
  assert.equal(bytes.toString("ascii",24+jsonSize,27+jsonSize),"BIN");
  return {doc,bin};
}

function readBlenderParts({doc,bin}) {
  function accessor(index,type,width,compact=false) {
    const info=doc.accessors[index],view=doc.bufferViews[info.bufferView];
    const start=(view.byteOffset||0)+(info.byteOffset||0),short=type===5123;
    const count=width===3&&info.type==='VEC4'?4:width;
    const stride=view.byteStride||count*(short?2:4);
    assert.equal(info.componentType,type);
    assert.ok(!info.sparse&&view.buffer===0&&info.count>0);
    assert.ok(start>=0&&start+stride*info.count<=bin.length);
    const array=compact?new Uint16Array(info.count*width):new Float32Array(info.count*width);
    for(let i=0;i<info.count;i++) for(let j=0;j<width;j++){
      const offset=start+i*stride+j*(short?2:4);
      const v=short?bin.readUInt16LE(offset):bin.readFloatLE(offset);
      assert.ok(Number.isFinite(v));
      array[i*width+j]=info.normalized&&!compact?v/65535:v;
    }
    return array;
  }
  function morphDelta(index){
    const info=doc.accessors[index];
    if(!info.sparse)return accessor(index,5126,3);
    assert.equal(info.type,'VEC3');
    assert.equal(info.componentType,5126);
    assert.equal(info.bufferView,undefined);
    const {count,indices,values}=info.sparse;
    const indexView=doc.bufferViews[indices.bufferView],valueView=doc.bufferViews[values.bufferView];
    assert.equal(indices.componentType,5123);
    assert.equal(indexView.buffer,0);
    assert.equal(valueView.buffer,0);
    const indexStart=(indexView.byteOffset||0)+(indices.byteOffset||0);
    const valueStart=(valueView.byteOffset||0)+(values.byteOffset||0);
    assert.ok(count<=info.count&&indexStart+count*2<=bin.length&&valueStart+count*12<=bin.length);
    const output=new Float32Array(info.count*3);
    let previous=-1;
    for(let i=0;i<count;i++){
      const target=bin.readUInt16LE(indexStart+i*2);
      assert.ok(target>previous&&target<info.count);
      previous=target;
      for(let j=0;j<3;j++){
        const value=bin.readFloatLE(valueStart+i*12+j*4);
        assert.ok(Number.isFinite(value));
        output[target*3+j]=value;
      }
    }
    return output;
  }
  assert.ok(!doc.extensionsRequired?.length);
  return Object.fromEntries(doc.nodes.map(node=>{
    assert.ok(node.mesh!==undefined&&!node.matrix&&!node.translation&&!node.rotation&&!node.scale,node.name);
    const {primitives}=doc.meshes[node.mesh];
    assert.equal(primitives.length,1,node.name);
    const {attributes:a,indices:i,targets}=primitives[0];
    const position=accessor(a.POSITION,5126,3);
    const normal=accessor(a.NORMAL,5126,3);
    const color=a.COLOR_0===undefined?worldTint(node,position.length):accessor(a.COLOR_0,5123,3,true);
    const uv=accessor(a.TEXCOORD_0,5126,2);
    const indices=accessor(i,5123,1,true);
    const n=position.length/3;
    assert.ok(indices.length%3===0&&indices.every(i=>i<n),node.name);
    assert.ok(uv.length===n*2&&uv.every(x=>x>=0&&x<=1),node.name);
    assert.equal(normal.length,position.length,node.name);
    assert.equal(color.length,position.length,node.name);
    for(let i=0;i<normal.length;i+=3){
      assert.ok(Math.abs(Math.hypot(normal[i],normal[i+1],normal[i+2])-1)<.002,node.name);
      const fullViewmodel=node.name.startsWith('falconfp_');
      assert.ok(Math.abs(position[i])<.08&&Math.abs(position[i+1])<(fullViewmodel?.19:.156)&&
        Math.abs(position[i+2])<(fullViewmodel?.73:.6),node.name);
    }
    let grip;
    if(targets?.length){
      assert.equal(node.name,'falconfp_left_glove');
      assert.equal(targets.length,1);
      const {POSITION,NORMAL}=targets[0];
      grip=[morphDelta(POSITION),morphDelta(NORMAL)];
      assert.equal(grip[0].length,position.length);
      assert.equal(grip[1].length,normal.length);
    }
    return [node.name,{position,normal,uv,color,indices,grip}];
  }));
}

function worldTint(node,length){
  const tint=node.extras?.worldTint;
  assert.ok(tint?.length===3&&tint.every(n=>n>=0&&n<=1),node.name);
  const rgb=tint.map(value=>Math.round(value*65535));
  const output=new Uint16Array(length);
  for(let i=0;i<length;i+=3)output.set(rgb,i);
  return output;
}

function finishImages({doc,bin}){
  assert.equal(doc.materials.length,1);
  const material=doc.materials[0],pbr=material.pbrMetallicRoughness;
  const targets={albedo:pbr.baseColorTexture,finish:pbr.metallicRoughnessTexture,normal:material.normalTexture};
  return Object.fromEntries(Object.entries(targets).map(([name,target])=>{
    const file=doc.images[doc.textures[target.index].source];
    const buffer=doc.bufferViews[file.bufferView],start=buffer.byteOffset||0;
    assert.equal(file.mimeType,"image/png");
    assert.ok(buffer.buffer===0&&start>=0&&start+buffer.byteLength<=bin.length);
    const png=bin.subarray(start,start+buffer.byteLength);
    assert.equal(png.subarray(0,8).toString("hex"),"89504e470d0a1a0a");
    const size=png.readUInt32BE(16);
    assert.ok(size>0&&size<=512&&(size&(size-1))===0&&png.readUInt32BE(20)===size);
    return [name,png];
  }));
}

const designs=JSON.parse(fs.readFileSync(path.join(__dirname,'designs.json'),'utf8'));
const parts={};
for(const family of ['support','shotgun']){
  const batch=readBlenderParts(glbChunks(fs.readFileSync(path.join(__dirname,family+'.glb'))));
  assert.deepEqual(Object.keys(batch).sort(),Object.keys(designs[family]).sort());
  Object.assign(parts,batch);
}
const textured={};
for(const asset of ["mistral","hawk","smg","kestrel","mako","needle","switchback","stinger","aurora","falcon","rampart","ranger","tide","pinion","vantage","longbow","falconfp"]){
  const chunks=glbChunks(fs.readFileSync(path.join(__dirname,"hard-surface",asset+".glb")));
  for(const [key,part] of Object.entries(readBlenderParts(chunks))){
    assert.ok(key.startsWith(asset+"_"),key);
    parts[key]=part;
    textured[key]=asset;
  }
  const images=finishImages(chunks);
  for(const tree of ["www","phone-host"]){
    const directory=path.resolve(__dirname,"../../AndroidProject/app/src/main/assets",tree,"arsenal-maps");
    fs.mkdirSync(directory,{recursive:true});
    for(const [role,png] of Object.entries(images))fs.writeFileSync(path.join(directory,asset+"-"+role+".png"),png);
  }
}
const encode=array=>Buffer.from(array.buffer,array.byteOffset,array.byteLength).toString('base64');
const authoredDesigns=Object.assign({},designs.support,designs.shotgun);
const packed=Object.fromEntries(Object.entries(parts).map(([key,part])=>[key,[
  encode(part.position),encode(part.normal),encode(part.uv),encode(part.color),encode(part.indices),
  authoredDesigns[key]?.[1]==="wood",textured[key]||null,
  ...(part.grip?[part.grip.map(encode)]:[])
]]));
const template=fs.readFileSync(path.join(__dirname,'runtime.js'),'utf8').replace(/\r\n/g,'\n');
const js=template.replace('__ARSENAL_BLENDER_PARTS__',JSON.stringify(packed));
assert.notEqual(js,template);
for(const tree of ['www','phone-host']){
  const target=path.resolve(__dirname,'../../AndroidProject/app/src/main/assets',tree,'arsenal-blender-surfaces.js');
  fs.writeFileSync(target,js);
}
console.log(Object.keys(parts).length+' Blender meshes compiled, '+
  Object.values(parts).reduce((sum,part)=>sum+part.indices.length/3,0)+' authored triangles');
