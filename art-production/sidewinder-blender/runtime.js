
/* Compiled from the Sidewinder direct GLB. Regenerate with its build script. */
(function(global){
'use strict';
var asset=__SIDEWINDER_DATA__,cache;
function bytes(text){
  var raw=global.atob(text),output=new Uint8Array(raw.length);
  for(var i=0;i<output.length;i++)output[i]=raw.charCodeAt(i);
  return output;
}
function texture(T,name){
  var tex=new T.DataTexture(bytes(asset.atlas[name]),asset.atlas.size,asset.atlas.size,T.RGBAFormat);
  if(name==='color')tex.encoding=T.sRGBEncoding;
  tex.magFilter=T.LinearFilter;tex.minFilter=T.LinearMipmapLinearFilter;
  tex.generateMipmaps=true;tex.needsUpdate=true;
  return tex;
}
function build(T,data,material){
  var geo=new T.BufferGeometry(),attrs={position:3,normal:3,uv:2,color:3};
  Object.keys(attrs).forEach(function(key){
    geo.setAttribute(key,new T.BufferAttribute(new Float32Array(bytes(data[key]).buffer),attrs[key]));
  });
  geo.setIndex(new T.BufferAttribute(new Uint16Array(bytes(data.indices).buffer),1));
  return {geometry:geo,material:material};
}
global.SightlineSidewinderSurface={
  parts:function(T){
    if(!cache){
      var finish=texture(T,'finish');
      var material=new T.MeshStandardMaterial({color:0xffffff,vertexColors:true,metalness:1,roughness:1,
        map:texture(T,'color'),metalnessMap:finish,roughnessMap:finish,normalMap:texture(T,'normal'),
        normalScale:new T.Vector2(.65,.65)});
      cache={frame:build(T,asset.parts.frame,material),slide:build(T,asset.parts.slide,material),
        magazine:build(T,asset.parts.magazine,material)};
    }
    return cache;
  }
};
})(window);
