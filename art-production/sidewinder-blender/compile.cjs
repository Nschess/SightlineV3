
'use strict';
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const {decodeAtlas}=require('../../tools/render-riptide-glb-review.cjs');
const {createHash}=require('node:crypto');

function importWeapon(bytes){
  assert.equal(bytes.toString('ascii',0,4),'glTF');
  assert.equal(bytes.readUInt32LE(4),2);
  assert.equal(bytes.readUInt32LE(8),bytes.length);
  const len=bytes.readUInt32LE(12);
  assert.equal(bytes.toString('ascii',16,20),'JSON');
  assert.equal(bytes.readUInt32LE(20+len)+28+len,bytes.length);
  assert.equal(bytes.toString('ascii',24+len,27+len),'BIN');
  const gltf=JSON.parse(bytes.toString('utf8',20,20+len));
  const bin=bytes.subarray(28+len);
  assert.equal(gltf.asset.version,'2.0');
  assert.ok(!gltf.extensionsRequired?.length);
  assert.equal(gltf.buffers.length,1);

  function view(index){
    const v=gltf.bufferViews[index];
    const start=v.byteOffset||0;
    assert.equal(v.buffer,0);
    assert.ok(start>=0&&v.byteLength>=0&&start+v.byteLength<=bin.length);
    return bin.subarray(start,start+v.byteLength);
  }

  function accessor(index,width,isIndex){
    const a=gltf.accessors[index];
    const sizes={SCALAR:1,VEC2:2,VEC3:3,VEC4:4};
    const readers={5121:['readUInt8',1,255],5123:['readUInt16LE',2,65535],
      5125:['readUInt32LE',4,4294967295],5126:['readFloatLE',4,1]};
    assert.ok(!a.sparse&&a.count>0);
    const values=sizes[a.type];
    assert.ok(values===width||width===3&&values===4);
    const [read,step,max]=readers[a.componentType];
    const source=view(a.bufferView),stride=gltf.bufferViews[a.bufferView].byteStride||values*step;
    const start=a.byteOffset||0;
    assert.ok(start+(a.count-1)*stride+values*step<=source.length);
    const output=isIndex?new Uint16Array(a.count):new Float32Array(a.count*width);
    for(let i=0;i<a.count;i++)for(let j=0;j<width;j++){
      let v=source[read](start+i*stride+j*step);
      if(a.normalized)v/=max;
      assert.ok(Number.isFinite(v));
      if(isIndex)assert.ok(Number.isInteger(v)&&v>=0&&v<65535);
      output[i*width+j]=v;
    }
    return output;
  }

  const required=['frame','slide','magazine'];
  const parts={};
  let materialId;
  for(const key of required){
    const nodes=gltf.nodes.filter(node=>node.name===key&&node.mesh!==undefined);
    assert.equal(nodes.length,1,key);
    const node=nodes[0];
    assert.ok(!node.matrix&&!node.translation?.some(x=>Math.abs(x)>1e-7)&&
      !node.rotation?.some((x,i)=>Math.abs(x-(i===3?1:0))>1e-7)&&
      !node.scale?.some(x=>Math.abs(x-1)>1e-7),key+' has an unexpected node transform');
    const mesh=gltf.meshes[node.mesh];
    assert.equal(mesh.primitives.length,1,key+' must preserve its one material batch');
    const draw=mesh.primitives[0],a=draw.attributes;
    assert.equal(draw.mode??4,4);
    materialId??=draw.material;
    assert.equal(draw.material,materialId);
    const part={position:accessor(a.POSITION,3),normal:accessor(a.NORMAL,3),
      uv:accessor(a.TEXCOORD_0,2),color:accessor(a.COLOR_0,3),indices:accessor(draw.indices,1,true)};
    const vertices=part.position.length/3;
    assert.equal(part.normal.length,part.position.length);
    assert.equal(part.color.length,part.position.length);
    assert.equal(part.uv.length,vertices*2);
    assert.ok(part.uv.every(v=>v>=-1e-6&&v<=1+1e-6));
    assert.ok(part.indices.length%3===0&&part.indices.every(i=>i<vertices));
    for(let i=0;i<part.normal.length;i+=3)
      assert.ok(Math.abs(Math.hypot(part.normal[i],part.normal[i+1],part.normal[i+2])-1)<.002,key+' malformed normal');
    parts[key]=part;
  }

  // Validate visual coordinates before binding to the existing animation
  // groups. An axis swap or un-applied Blender scale fails here.
  for(const [key,part] of Object.entries(parts)){
    const limits={frame:[-.175,.065,-.136,.018],slide:[-.188,.050,.010,.055],magazine:[-.010,.062,-.146,-.038]}[key];
    for(let i=0;i<part.position.length;i+=3){
      const [x,y,z]=part.position.subarray(i,i+3);
      assert.ok(Math.abs(x)<.024&&z>=limits[0]&&z<=limits[1]&&y>=limits[2]&&y<=limits[3],key+' outside visual bind envelope');
    }
  }

  const material=gltf.materials[materialId],pbr=material.pbrMetallicRoughness;
  const maps={color:pbr.baseColorTexture,finish:pbr.metallicRoughnessTexture,normal:material.normalTexture};
  const atlas={};
  for(const [key,info] of Object.entries(maps)){
    const meta=gltf.images[gltf.textures[info.index].source];
    assert.equal(meta.mimeType,'image/png');
    const png=view(meta.bufferView);
    const width=png.readUInt32BE(16),height=png.readUInt32BE(20);
    assert.ok(width===height&&width<=512&&(width&(width-1))===0);
    if(atlas.size)assert.equal(atlas.size,width);else atlas.size=width;
    const {pixels,bpp}=decodeAtlas({bytes:png,width,height});
    assert.ok(bpp===3||bpp===4);
    const rgba=new Uint8Array(width*height*4).fill(255);
    for(let i=0;i<width*height;i++)rgba.set(pixels.subarray(i*bpp,i*bpp+bpp),i*4);
    atlas[key]=Buffer.from(rgba).toString('base64');
  }
  return {parts,atlas};
}

function encode(array){
  return Buffer.from(array.buffer,array.byteOffset,array.byteLength).toString('base64');
}

function compile(infile){
  const bytes=fs.readFileSync(infile),asset=importWeapon(bytes),counts={};
  const parts=Object.fromEntries(Object.entries(asset.parts).map(([key,part])=>{
    counts[key]={vertices:part.position.length/3,triangles:part.indices.length/3};
    return [key,Object.fromEntries(Object.entries(part).map(([key,a])=>[key,encode(a)]))];
  }));
  const template=fs.readFileSync(path.join(__dirname,'runtime.js'),'utf8').replace(/\r\n/g,'\n');
  const script=template.replace('__SIDEWINDER_DATA__',JSON.stringify({parts,atlas:asset.atlas}))+'\n';
  assert.notEqual(script,template);
  const root=path.resolve(__dirname,'../../AndroidProject/app/src/main/assets');
  for(const tree of ['www','phone-host'])fs.writeFileSync(path.join(root,tree,'sidewinder-surface.js'),script);
  console.log(JSON.stringify({glbSha256:createHash('sha256').update(bytes).digest('hex'),counts,atlasSize:asset.atlas.size}));
}

if(require.main===module)compile(process.argv[2]||path.join(__dirname,'sidewinder.glb'));
module.exports={importWeapon,compile};
