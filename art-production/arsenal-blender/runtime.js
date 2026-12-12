/* Generated from the Blender exports in art-production/arsenal-blender. */
(function(global){
'use strict';
var assets=__ARSENAL_BLENDER_PARTS__,cache=Object.create(null),material,worldMaterial;
var closeMaterials=Object.create(null);
function unpack(text,Type){
  var raw=global.atob(text),bytes=new Uint8Array(raw.length);
  for(var i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);
  return new Type(bytes.buffer);
}
function finish(T){
  // Eight 1-pixel material bands. Each repeats along the full UV length,
  // so texture lookup costs stay independent of the number of weapons.
  var rough=[.46,.34,.77,.86,.74,.92,.92,.92],metal=[.20,.28,.12,.01,0,0,0,0];
  var data=new Uint8Array(8*4);
  for(var i=0;i<8;i++){
    data.set([255,Math.round(rough[i]*255),Math.round(metal[i]*255),255],i*4);
  }
  var map=new T.DataTexture(data,8,1,T.RGBAFormat);
  map.needsUpdate=true;
  return new T.MeshStandardMaterial({vertexColors:true,roughnessMap:map,metalnessMap:map,metalness:1});
}
function imageMap(T,asset,role){
  var tex=new T.Texture();
  tex.name=asset+"-"+role;
  if(role==="albedo")tex.encoding=T.sRGBEncoding;
  tex.flipY=false;
  if(global.Image){
    var image=new global.Image();
    image.onload=function(){tex.image=image;tex.needsUpdate=true;};
    image.src="arsenal-maps/"+asset+"-"+role+".png";
  }
  return tex;
}
function detailMaterial(T,asset){
  if(!closeMaterials[asset]){
    var packed=imageMap(T,asset,"finish");
    closeMaterials[asset]=new T.MeshStandardMaterial({metalness:1,roughness:1,
      map:imageMap(T,asset,"albedo"),roughnessMap:packed,metalnessMap:packed,
      normalMap:imageMap(T,asset,"normal"),normalScale:new T.Vector2(.70,.70)});
  }
  return closeMaterials[asset];
}
global.SightlineArsenalBlender={
  has:function(key){return !!assets[key];},
  part:function(T,key,world){
    var record=assets[key];
    if(!record)return null;
    if(!cache[key]){
      var geo=new T.BufferGeometry();
      geo.setAttribute('position',new T.BufferAttribute(unpack(record[0],Float32Array),3));
      geo.setAttribute('normal',new T.BufferAttribute(unpack(record[1],Float32Array),3));
      geo.setAttribute('uv',new T.BufferAttribute(unpack(record[2],Float32Array),2));
      // The existing world bake reads linear floating-point vertex tint.
      var color=Float32Array.from(unpack(record[3],Uint16Array),function(n){return n/65535;});
      geo.setAttribute('color',new T.BufferAttribute(color,3));
      geo.setIndex(new T.BufferAttribute(unpack(record[4],Uint16Array),1));
      if(record[7]){
        geo.morphTargetsRelative=true;
        geo.morphAttributes.position=[new T.BufferAttribute(unpack(record[7][0],Float32Array),3)];
        geo.morphAttributes.normal=[new T.BufferAttribute(unpack(record[7][1],Float32Array),3)];
      }
      cache[key]={geometry:geo,wood:record[5]};
    }
    var entry=cache[key],asset=record[6];
    if(asset){
      if(world)entry.material=worldMaterial||(worldMaterial=new T.MeshStandardMaterial({vertexColors:true}));
      else entry.material=detailMaterial(T,asset);
    }else entry.material=material||(material=finish(T));
    return entry;
  }
};
})(window);
