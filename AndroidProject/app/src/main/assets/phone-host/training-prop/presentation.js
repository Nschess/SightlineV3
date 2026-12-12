// The training prop is a cosmetic inspect action. Gameplay retains the equipped item.
window.SightlineTrainingProp=(function(T){
'use strict';
const character=window.SightlineFirstPersonCharacter;
// Blink-independent playback of Blender's sampled arm, contact pivot and wrist.
function makeInspectPlayer(T,asset,samples,fps,binding) {
 const {group,nodes}=asset, wrist=nodes.find(n=>n.name==='wrist.L');
 const propNames=['Laminated field blank','Continuous charcoal head and top edge','Recessed canvas side pad'];
 const props=propNames.map(name=>nodes.find(n=>n.name===name));
 const propBase=props.map(n=>n.matrix.clone());
 group.parent.updateMatrixWorld(true);
 const rootInverse=group.matrixWorld.clone().invert();
 const parentLocal=rootInverse.clone().multiply(wrist.parent.matrixWorld);
 const wristLocal=rootInverse.clone().multiply(wrist.matrixWorld);
 const parentInverse=parentLocal.clone().invert();
 const anchor=new T.Matrix4().fromArray(binding);
 const positions=samples.map(frame=>frame.map(t=>new T.Vector3(...t.slice(0,3))));
 const rotations=samples.map(frame=>frame.map(t=>new T.Quaternion(...t.slice(3))));
 const unit=new T.Vector3(1,1,1), pos=new T.Vector3(), rot=new T.Quaternion(), matrices=[new T.Matrix4(),new T.Matrix4(),new T.Matrix4()];
 return seconds=>{
   const t=Math.min(samples.length-1,Math.max(0,seconds*fps));
   const lo=Math.floor(t),hi=Math.min(lo+1,samples.length-1);
   for(let i=0;i<3;i++)matrices[i].compose(pos.lerpVectors(positions[lo][i],positions[hi][i],t-lo),rot.copy(rotations[lo][i]).slerp(rotations[hi][i],t-lo),unit);
   group.matrix.copy(anchor).multiply(matrices[0]);group.matrixWorldNeedsUpdate=true;
   for(let i=0;i<props.length;i++){
     props[i].matrixAutoUpdate=false;props[i].matrix.multiplyMatrices(matrices[1],propBase[i]);props[i].matrixWorldNeedsUpdate=true;
   }
   wrist.matrixAutoUpdate=false;wrist.matrix.copy(parentInverse).multiply(matrices[2]).multiply(wristLocal);wrist.matrixWorldNeedsUpdate=true;
 };
}

// First-person PBR shares the legacy linear canvas with the arenas. Keep its
// dark cloth readable and roll off the brightest inlays without shifting hue.
// x enables the two reviewed maps, y follows the existing roof transition.
const response={value:new T.Vector2()};
function compileResponse(shader){
 // Keep a small directional component for form between the overhead lamps.
 const directional='getDirectionalDirectLightIrradiance( directionalLight, geometry, directLight );';
 const lights=T.ShaderChunk.lights_fragment_begin.replace(directional,
   directional+'\n directLight.color *= 1.0 - .80 * foregroundResponse.y;');
 shader.uniforms.foregroundResponse=response;
 shader.fragmentShader='uniform vec2 foregroundResponse;\n'+shader.fragmentShader
   .replace('#include <lights_fragment_begin>',lights)
   .replace('#include <tonemapping_fragment>',`
     float peak = max(gl_FragColor.r, max(gl_FragColor.g, gl_FragColor.b));
     float gain = 1.36 / (1.0 + .67 * peak);
     gl_FragColor.rgb *= mix(1.0, gain, foregroundResponse.x);
     #include <tonemapping_fragment>
   `);
}
function bindResponse(mesh){
 const mat=mesh.material;
 if(!mat?.isMeshStandardMaterial || mat.onBeforeCompile===compileResponse)return;
 mat.onBeforeCompile=compileResponse;
 mat.needsUpdate=true;
}
function makeFalconHand(source,pose){
 const {group,clothPose}=character.createInstance(source,{
   name:'Falcon anatomical support hand',gloveName:'Falcon articulated glove',garmentPose:pose
 });
 group.traverse(bindResponse);
 const frames=[pose.mount,pose.reloadMount,pose.chargeMount].map(values=>{
   const position=new T.Vector3(),rotation=new T.Quaternion(),scale=new T.Vector3();
   new T.Matrix4().fromArray(values).decompose(position,rotation,scale);
   return {position,rotation};
 });
 group.matrixAutoUpdate=false;group.matrix.fromArray(pose.mount);
 const bones=pose.joints.map(name=>group.getObjectByName(name));
 const quats=keys=>keys.map(v=>new T.Quaternion().fromArray(v));
 const ready=quats(pose.ready),reload=quats(pose.reload),charge=quats(pose.charge);
 const handFromWorld=new T.Matrix4(),socket=new T.Matrix4().fromArray(pose.magazineContact);
 const contactPosition=new T.Vector3(),contactRotation=new T.Quaternion(),contactScale=new T.Vector3();
 let previous=-1,previousReach=-1;
 return {group,apply(arm){
   const weight=arm.glove.morphTargetInfluences[0],reach=arm.actionReach||0;
   if(weight!==previous||reach!==previousReach){
     for(let i=0;i<bones.length;i++){
       bones[i].quaternion.copy(ready[i]).slerp(reload[i],weight).slerp(charge[i],reach);
     }
     previous=weight;previousReach=reach;
   }
   group.position.lerpVectors(frames[0].position,frames[1].position,weight).lerp(frames[2].position,reach);
   group.quaternion.copy(frames[0].rotation).slerp(frames[1].rotation,weight).slerp(frames[2].rotation,reach);

   const carry=arm.carryWeight||0;
   if(carry>0 && arm.magazine){
     arm.glove.parent.updateWorldMatrix(true,false);
     arm.magazine.updateWorldMatrix(true,false);
     handFromWorld.copy(arm.glove.parent.matrixWorld).invert().multiply(arm.magazine.matrixWorld).multiply(socket);
     handFromWorld.decompose(contactPosition,contactRotation,contactScale);
     group.position.lerp(contactPosition,carry);
     group.quaternion.slerp(contactRotation,carry);
   }
   group.updateMatrix();
   clothPose(arm,weight);
 }};
}
let handLoad=null,handModel=null,currentArm=null;
function showFalcon(camera,gun,human){
 const arm=gun&&human?gun.userData.falconArm:null;
 if(currentArm!==arm){
   if(currentArm){currentArm.glove.visible=true;currentArm.sleeve.visible=true;}
   if(handModel)handModel.group.visible=false;
   currentArm=arm;
   if(!arm)return;
   gun.traverse(mesh=>{if(mesh.material?.map?.name==='falconfp-albedo')bindResponse(mesh);});
   if(!handModel&&!handLoad){
     prepare(camera); // Keep Inspect warm without making the Falcon rig depend on its motion clip.
     handLoad=Promise.all([character.load(),character.readJSON('falcon-contact.json')])
       .then(([asset,pose])=>{
         if(!asset)throw Error('Missing glove source');
         handModel=makeFalconHand(asset,pose);
       }).catch(e=>console.warn('Falcon using fallback hand:',e))
       .finally(()=>{handLoad=null;});
   }
 }
 if(!arm||!handModel)return;
 if(handModel.group.parent!==arm.glove.parent)arm.glove.parent.add(handModel.group);
 if(gun.visible)handModel.apply(arm);
 handModel.group.visible=true;arm.glove.visible=false;arm.sleeve.visible=false;
}

let pending=null, presentation=null,active=false,elapsed=0;
function prepare(camera){
 if(pending)return pending;
 pending=Promise.all([character.load(),character.readJSON('motion.json'),character.readJSON('binding.json')])
 .then(([source,motion,binding])=>{
   const inspect=character.createInstance(source,{name:'Balanced training prop',includeProps:true});
   inspect.group.matrix.fromArray(binding);inspect.group.visible=false;camera.add(inspect.group);
   inspect.group.updateMatrixWorld(true);
   presentation={group:inspect.group,play:makeInspectPlayer(T,inspect,motion.samples,motion.fps,binding),duration:(motion.samples.length-1)/motion.fps};
 }).catch(e=>{pending=null;active=false;console.warn('Training prop unavailable',e);});
 return pending;
}
function cancel(){active=false;if(presentation)presentation.group.visible=false;}
return {
 showFalcon,
 setResponse(enabled,shelter){response.value.set(enabled?1:0,enabled?shelter:0);},
 start(camera){if(active){cancel();return;}active=true;elapsed=0;prepare(camera);},
 cancel,
 frame(dt,allowed,gun){
   if(!active)return false;
   if(!allowed){cancel();return false;}
   if(!presentation||!gun||!gun.visible)return false;
   elapsed+=dt;
   if(elapsed>presentation.duration+.7){cancel();return false;}
   presentation.play(Math.max(0,elapsed-.35));presentation.group.visible=true;return true;
 }
};
})(THREE);
