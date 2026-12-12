// Shared local character source and independently poseable first-person instances.
window.SightlineFirstPersonCharacter=(function(T){
'use strict';
async function resource(name,format){
 const response=await fetch('training-prop/'+name);
 if(!response.ok)throw Error('Training prop '+name+' '+response.status);
 return response[format]();
}
function unpack(buffer){
 const data=new DataView(buffer), length=data.getUint32(12,true), start=28+length;
 const doc=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,20,length)));
 const types={5126:Float32Array,5123:Uint16Array,5121:Uint8Array}, widths={VEC2:2,VEC3:3,VEC4:4,MAT4:16,SCALAR:1};
 const arrays=doc.accessors.map(a=>{
   const v=doc.bufferViews[a.bufferView],Type=types[a.componentType];
   if(!Type||!widths[a.type]||v.byteStride||a.sparse)throw Error('Unsupported prop data');
   const raw=new Type(buffer,start+(v.byteOffset||0)+(a.byteOffset||0),a.count*widths[a.type]);
   return a.normalized?Float32Array.from(raw,x=>x/(2**(8*Type.BYTES_PER_ELEMENT)-1)):raw;
 });
 const urls=doc.images.map(im=>{
   const v=doc.bufferViews[im.bufferView];
   return URL.createObjectURL(new Blob([new Uint8Array(buffer,start+(v.byteOffset||0),v.byteLength)],{type:im.mimeType}));
 });
 return {doc,arrays,urls};
}
async function loadCharacterSource({doc,arrays,urls}){
 const texCache=new Map();
 async function tex(info,color=false){
  if(!info)return null;
  if((info.texCoord||0)!==0||info.extensions)throw Error('Unsupported texture coordinates or transform');
  const index=info.index,key=index+'-'+color;
  if(texCache.has(key))return texCache.get(key);
  const record=doc.textures[index],sam=(doc.samplers||[])[record.sampler]||{};
  const t=await new Promise((ok,fail)=>new T.TextureLoader().load(urls[record.source],ok,undefined,fail));
  t.flipY=false;t.encoding=color?T.sRGBEncoding:T.LinearEncoding;
  const wraps={33071:T.ClampToEdgeWrapping,10497:T.RepeatWrapping,33648:T.MirroredRepeatWrapping};
  const filters={9728:T.NearestFilter,9729:T.LinearFilter,9984:T.NearestMipmapNearestFilter,9985:T.LinearMipmapNearestFilter,9986:T.NearestMipmapLinearFilter,9987:T.LinearMipmapLinearFilter};
  t.wrapS=wraps[sam.wrapS||10497];t.wrapT=wraps[sam.wrapT||10497];
  t.magFilter=filters[sam.magFilter||9729];t.minFilter=filters[sam.minFilter||9987];
  texCache.set(key,t);return t;
 }
 const skin=doc.skins[0];
 const primitives=doc.nodes.map(()=>[]);
 const inverseBinds=skin.joints.map((_,i)=>new T.Matrix4().fromArray(arrays[skin.inverseBindMatrices],16*i));
 for(const [i,n] of doc.nodes.entries())if(n.mesh!=null)for(const p of doc.meshes[n.mesh].primitives){
  const a=p.attributes,g=new T.BufferGeometry();
  for(const [attr,key,width] of [['position','POSITION',3],['normal','NORMAL',3],['uv','TEXCOORD_0',2],['tangent','TANGENT',4],['skinIndex','JOINTS_0',4],['skinWeight','WEIGHTS_0',4]])if(a[key]!=null)g.setAttribute(attr,new T.BufferAttribute(key==='JOINTS_0'?Uint16Array.from(arrays[a[key]]):Float32Array.from(arrays[a[key]]),width));
  g.setIndex(new T.BufferAttribute(arrays[p.indices],1));const m=doc.materials[p.material],pbr=m.pbrMetallicRoughness||{};
  const mr=await tex(pbr.metallicRoughnessTexture),ao=await tex(m.occlusionTexture);
  if(ao&&g.attributes.uv)g.setAttribute('uv2',g.attributes.uv);
  const mat=new T.MeshStandardMaterial({name:m.name,color:new T.Color(...(pbr.baseColorFactor||[1,1,1]).slice(0,3)),metalness:pbr.metallicFactor??1,roughness:pbr.roughnessFactor??1,map:await tex(pbr.baseColorTexture,true),roughnessMap:mr,metalnessMap:mr,aoMap:ao,aoMapIntensity:m.occlusionTexture?.strength??1,normalMap:await tex(m.normalTexture),normalScale:new T.Vector2(m.normalTexture?.scale??1,m.normalTexture?.scale??1),skinning:n.skin!=null});
  primitives[i].push({geometry:g,material:mat});
 }
 return {layout:doc.nodes,roots:doc.scenes[doc.scene||0].nodes,joints:skin.joints,inverseBinds,primitives};
}

// A presentation owns its hierarchy and skeleton. Only immutable bind data,
// geometry, textures and source materials are borrowed from the page's asset cache.
function createInstance(source,{name,gloveName,garmentPose,includeProps=false}){
 const jointIds=new Set(source.joints);
 const nodes=source.layout.map((entry,i)=>{
   const node=jointIds.has(i)?new T.Bone():new T.Group();
   node.name=entry.name;
   if(entry.matrix)new T.Matrix4().fromArray(entry.matrix).decompose(node.position,node.quaternion,node.scale);
   else{
     if(entry.translation)node.position.fromArray(entry.translation);
     if(entry.rotation)node.quaternion.fromArray(entry.rotation);
     if(entry.scale)node.scale.fromArray(entry.scale);
   }
   return node;
 });
 for(const [i,entry] of source.layout.entries())for(const child of entry.children||[])nodes[i].add(nodes[child]);
 const group=new T.Group();group.name=name;
 for(const root of source.roots)group.add(nodes[root]);
 const skeleton=new T.Skeleton(source.joints.map(j=>nodes[j]),source.inverseBinds);
 const bind=new T.Matrix4();
 for(const [i,parts] of source.primitives.entries()){
   const isGarment=nodes[i].name==='Gathered range sleeve' || nodes[i].name==='Turned wrist cuff';
   for(const {geometry,material} of parts){
     if(source.layout[i].skin!=null){
       const hand=new T.SkinnedMesh(geometry,material);
       if(gloveName)hand.name=gloveName;
       nodes[i].add(hand);hand.bind(skeleton,bind);hand.frustumCulled=false;
     }else if((isGarment && !garmentPose) || (!isGarment && includeProps)){
       // Inspect retains its authored prop, cuff and sleeve in their original hierarchy.
       nodes[i].add(new T.Mesh(geometry,material));
     }
   }
 }
 group.matrixAutoUpdate=false;group.updateMatrixWorld(true);
 const garment=garmentPose?makeGarment(source,nodes,garmentPose,group):null;
 let disposed=false;
 return {group,nodes,clothPose:garment?.apply,dispose(){
   if(disposed)return;
   disposed=true;
   if(group.parent)group.parent.remove(group);
   if(garment)garment.dispose();
   skeleton.dispose();
 }};
}

function makeGarment(source,nodes,pose,group){
 const sleeve=nodes.findIndex(n=>n.name==='Gathered range sleeve');
 const cuff=nodes.findIndex(n=>n.name==='Turned wrist cuff');
 const frame=nodes[sleeve],fixed=new T.Bone(),moving=new T.Bone();
 frame.add(fixed,moving);
 const skin=new T.Skeleton([fixed,moving],[new T.Matrix4(),new T.Matrix4()]);
 const pivot=new T.Vector3().fromArray(pose.cuffPivot), axis=new T.Vector3().fromArray(pose.sleeveAxis);
 const vertex=new T.Vector3(),radial=new T.Vector3();
 const ownedMeshes=[];
 let endDistance=0,recoveryCloth=null;
 const rim=new T.Vector3().fromArray(pose.cuffRim),normal=new T.Vector3().fromArray(pose.rimNormal).normalize();
 for(const n of [sleeve,cuff])for(const [partIndex,part] of source.primitives[n].entries()){
   const geom=part.geometry.clone(), pos=geom.attributes.position;
   const indices=new Uint16Array(pos.count*4),weights=new Float32Array(pos.count*4);
   // The fitted sleeve curves out of the cuff. Its authored flex percentages
   // follow whole fabric loops so opposite sides of a fold move together.
   const flex=n===sleeve && pose.garmentFit?.sleeveFlex;
   if(flex && flex.length!==pos.count)throw Error('Sleeve flex size mismatch');
   for(let i=0;i<pos.count;i++){
     vertex.fromBufferAttribute(pos,i);
     const distance=radial.copy(vertex).sub(pivot).dot(axis);
     if(n===sleeve){
       endDistance=Math.max(endDistance,distance);
       // Shape the concealed insert against the actual cuff opening. Keep the entire
       // overlap on the wrist bone; forearm flex starts beyond the seam.
       radial.copy(vertex).sub(rim);
       const depth=radial.dot(normal);
       radial.addScaledVector(normal,-depth);
       const radius=radial.length();
       const blend=1-T.MathUtils.smoothstep(distance,.052,.120);
       if(radius>.029 && blend>0){
         vertex.addScaledVector(radial,-blend*(1-.029/radius));
         pos.setXYZ(i,vertex.x,vertex.y,vertex.z);
       }
     }
     const t=n===cuff?0:flex?flex[i]*.01:T.MathUtils.smoothstep(distance,.040,.095);
     indices[4*i+1]=1;weights[4*i]=1-t;weights[4*i+1]=t;
   }
   // Apply the Blender fit after computing bind weights in the original garment space.
   // Each offset is in tenths of a millimetre. The showcase keeps its shared source mesh.
   const fittedParts=pose.garmentFit?.[n===sleeve?'sleeve':'cuff'];
   if(fittedParts){
     const offset=fittedParts[partIndex];
     if(offset?.length!==pos.array.length)throw Error('Falcon garment fit size mismatch');
     for(let i=0;i<offset.length;i++)pos.array[i]+=offset[i]*.0001;
   }
   if(n===sleeve || fittedParts)geom.computeVertexNormals();
   geom.setAttribute('skinIndex',new T.BufferAttribute(indices,4));
   geom.setAttribute('skinWeight',new T.BufferAttribute(weights,4));
   const material=part.material.clone();material.skinning=true;
   if(n===sleeve){
     // The Blender corrective follows the original cloth loops. Its zero weight
     // leaves the existing cuff seat and all non-recovery poses exact.
     const delta=pose.recoverySleeveDelta;
     if(!delta || delta.length!==pos.array.length)throw Error('Falcon sleeve corrective size mismatch');
     const target=new T.BufferGeometry();
     target.setIndex(geom.index);
     const targetPosition=pos.clone();
     for(let i=0;i<delta.length;i++)targetPosition.array[i]+=delta[i];
     target.setAttribute('position',targetPosition);target.computeVertexNormals();
     geom.morphAttributes.position=[targetPosition];
     geom.morphAttributes.normal=[target.attributes.normal];
     material.morphTargets=true;material.morphNormals=true;
   }
   const cloth=new T.SkinnedMesh(geom,material);
   if(n===sleeve)recoveryCloth=cloth;cloth.name=nodes[n].name;
   frame.add(cloth);cloth.bind(skin,new T.Matrix4());cloth.frustumCulled=false;
   ownedMeshes.push(cloth);
 }
 // Fit the cloth between the rendered cuff and the animated elbow. A direction-only
 // fit leaves the 477 mm showcase sleeve extending past the in-game elbow on reload.
 const inverse=new T.Matrix4(),elbow=new T.Vector3(),inverseHand=new T.Quaternion();
 const hinge=rim.clone(),along=new T.Vector3(),mappedHinge=new T.Vector3();
 const span=endDistance-hinge.clone().sub(pivot).dot(axis);
 const stretch=new T.Matrix4(),elements=stretch.elements;
 const components=axis.toArray();
 moving.matrixAutoUpdate=false;
 frame.updateMatrix();
 function apply(arm,weight){
   recoveryCloth.morphTargetInfluences[0]=arm.actionReach||0;
   const hand=arm.glove.parent;
   elbow.copy(arm.elbow).lerp(arm.actionElbow,weight).sub(hand.position);
   elbow.applyQuaternion(inverseHand.copy(hand.quaternion).invert());
   inverse.multiplyMatrices(group.matrix,frame.matrix).invert();
   elbow.applyMatrix4(inverse);
   along.subVectors(elbow,hinge);
   const length=along.length();
   if(length<1e-6)return;
   moving.quaternion.setFromUnitVectors(axis,along.multiplyScalar(1/length));
   // Scale only the longitudinal axis. Preserve the original section across the sleeve.
   const change=length/span-1;
   for(let row=0;row<3;row++)for(let col=0;col<3;col++){
     elements[col*4+row]=(row===col?1:0)+change*components[row]*components[col];
   }
   moving.matrix.makeRotationFromQuaternion(moving.quaternion).multiply(stretch);
   mappedHinge.copy(hinge).applyMatrix4(moving.matrix);
   moving.matrix.setPosition(mappedHinge.sub(hinge).negate());
   moving.matrixWorldNeedsUpdate=true;
 }
 return {apply,dispose(){
   for(const mesh of ownedMeshes){mesh.geometry.dispose();mesh.material.dispose();}
   skin.dispose();
 }};
}

// The page owns a single source. Each consumer owns the returned instance and its pose.
let pending=null;
function load(){
 if(!pending){
   pending=resource('Balanced.glb','arrayBuffer').then(unpack).then(async data=>{
     try{return await loadCharacterSource(data);}
     finally{data.urls.forEach(url=>URL.revokeObjectURL(url));}
   }).catch(error=>{pending=null;throw error;});
 }
 return pending;
}
return {load,createInstance,readJSON:name=>resource(name,'json')};
})(THREE);
