'use strict';
const fs=require('node:fs');
const assert=require('node:assert/strict');

function unpackBytes(bytes) {
  assert.equal(bytes.toString('ascii',0,4),'glTF');
  assert.equal(bytes.readUInt32LE(4),2);
  assert.equal(bytes.readUInt32LE(8),bytes.length);
  const len=bytes.readUInt32LE(12);
  const doc=JSON.parse(bytes.subarray(20,20+len));
  const bin=bytes.subarray(28+len);
  const array=index=>{
    const a=doc.accessors[index],v=doc.bufferViews[a.bufferView];
    const T={5121:Uint8Array,5123:Uint16Array,5126:Float32Array}[a.componentType];
    const n={SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT4:16}[a.type];
    assert.ok(T&&n&&v.buffer===0&&!a.sparse&&!v.byteStride);
    return new T(bin.buffer,bin.byteOffset+(a.byteOffset||0)+(v.byteOffset||0),a.count*n).slice();
  };
  return {doc,bin,array};
}

function unpack(file) {
  return unpackBytes(fs.readFileSync(file));
}

// Find the authored shells by welding split normals and UV seams only for
// inspection. The re-export retains their original per-face attributes.
function shells(asset,primitive){
  const p=asset.array(primitive.attributes.POSITION),idx=asset.array(primitive.indices);
  const links=new Int32Array(p.length/3).map((_,i)=>i), points=new Map();
  function root(i){while(links[i]!==i){links[i]=links[links[i]];i=links[i];}return i;}
  for(let i=0;i<links.length;i++){
    const k=Array.from(p.subarray(i*3,i*3+3)).map(v=>Math.round(v*1e6)).join(',');
    if(points.has(k))links[i]=points.get(k);else points.set(k,i);
  }
  for(let i=0;i<idx.length;i+=3){
    const r=root(idx[i]); links[root(idx[i+1])]=r;links[root(idx[i+2])]=r;
  }
  const groups=new Map();
  for(let i=0;i<idx.length;i+=3){
    const r=root(idx[i]);
    if(!groups.has(r))groups.set(r,{first:i,indices:[],lo:[Infinity,Infinity,Infinity],hi:[-Infinity,-Infinity,-Infinity]});
    const region=groups.get(r);
    for(let v=i;v<i+3;v++){
      region.indices.push(idx[v]);
      for(let k=0;k<3;k++){const n=p[3*idx[v]+k];region.lo[k]=Math.min(region.lo[k],n);region.hi[k]=Math.max(region.hi[k],n);}
    }
  }
  return [...groups.values()];
}

function inspect(file){
  const asset=unpack(file);
  return asset.doc.meshes[0].primitives.map(p=>{
    const weights=asset.array(p.attributes.WEIGHTS_0), joints=asset.array(p.attributes.JOINTS_0);
    return {name:asset.doc.materials[p.material].name,regions:shells(asset,p).map(({first,indices,lo,hi})=>{
      const bones=new Set();
      for(const vertex of indices)for(let n=vertex*4;n<vertex*4+4;n++)if(weights[n])bones.add(joints[n]);
      return {first,triangles:indices.length/3,bones:[...bones],lo,hi};
    })};
  });
}
if(require.main===module)console.log(JSON.stringify(inspect(process.argv[2]),null,2));
module.exports={unpack,unpackBytes,shells,inspect};
