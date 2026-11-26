'use strict';

// Standalone glTF 2 writer for the five named rigid parts. Store 16-bit
// indices and a single embedded color atlas. All lengths include real bytes.
function glb(parts,image,contract,armBinds={},metadata={}) {
  const chunks=[],views=[],accessors=[];
  let length=0;
  function addBytes(bytes,target){
    const pad=(4-length%4)%4;
    if(pad){chunks.push(Buffer.alloc(pad));length+=pad;}
    const index=views.length;
    views.push({buffer:0,byteOffset:length,byteLength:bytes.length,...(target?{target}:{})});
    chunks.push(bytes);length+=bytes.length;
    return index;
  }
  function attribute(array,width,index=false,bounds=false){
    const bufferView=addBytes(Buffer.from(array.buffer,array.byteOffset,array.byteLength),index?34963:34962);
    const row={bufferView,componentType:index?5123:5126,count:array.length/width,type:['','SCALAR','VEC2','VEC3'][width]};
    if(bounds){
      row.min=Array(width).fill(Infinity);row.max=Array(width).fill(-Infinity);
      array.forEach((v,i)=>{const k=i%width;row.min[k]=Math.min(row.min[k],v);row.max[k]=Math.max(row.max[k],v);});
    }
    return accessors.push(row)-1;
  }
  const meshes=parts.map(p=>({name:p.name,primitives:[{
    attributes:{POSITION:attribute(p.position,3,false,true),NORMAL:attribute(p.normal,3),TEXCOORD_0:attribute(p.uv,2),...(p.color?{COLOR_0:attribute(p.color,3)}:{})},
    indices:attribute(p.indices,1,true),material:0
  }]}));
  const imageView=addBytes(image);
  const doc={asset:{version:'2.0',generator:metadata.generator??'Sightline Riptide stylized study'},scene:0,
    scenes:[{nodes:parts.map((p,i)=>i)}],nodes:parts.map((p,i)=>({mesh:i,name:p.name,translation:contract.parts[p.name],scale:contract.scale,
      ...(armBinds[p.name] ? {extras:{sightlineArmBind:armBinds[p.name]}} : {})})),
    meshes,materials:[{name:metadata.material??'Coastal field kit',pbrMetallicRoughness:{baseColorTexture:{index:0},metallicFactor:0.03,roughnessFactor:0.83}}],
    samplers:[{magFilter:9729,minFilter:9987,wrapS:33071,wrapT:33071}],textures:[{source:0,sampler:0}],
    images:[{bufferView:imageView,mimeType:'image/png'}],buffers:[{byteLength:length}],bufferViews:views,accessors};
  function chunk(type,data,padByte){
    const aligned=(data.length+3)&~3,chunk=Buffer.alloc(8+aligned,padByte);
    chunk.writeUInt32LE(aligned);chunk.write(type,4,4,'ascii');data.copy(chunk,8);return chunk;
  }
  const json=chunk('JSON',Buffer.from(JSON.stringify(doc)),32),binary=chunk('BIN\0',Buffer.concat(chunks),0);
  const header=Buffer.alloc(12); header.write('glTF');header.writeUInt32LE(2,4);header.writeUInt32LE(12+json.length+binary.length,8);
  return Buffer.concat([header,json,binary]);
}
module.exports={glb};
