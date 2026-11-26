'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { encodePng } = require('../../tools/render-riptide-glb-review.cjs');
const { importReview } = require('../../tools/review-riptide-glb.cjs');
const contract = require('../riptide-blender-starter/rig/riptide-bind-contract.json');
const {glb} = require('./encode.cjs');

const minus = (a,b) => a.map((v,k)=>v-b[k]);
const dot = (a,b) => a.reduce((sum,v,k)=>sum+v*b[k],0);
const cross = ([a,b,c],[d,e,f]) => [b*f-c*e,c*d-a*f,a*e-b*d];
const normalized = a => a.map(v=>v/Math.hypot(...a));
const key = point => point.map(v=>v.toFixed(6)).join(',');

// Pigment boundaries on the continuous face do not imply a hard edge.
function isSkin(face) {
  if (face.vertices[0][1] < 1.57) return false;
  const [r,g,b]=face.color.slice(1).match(/../g).map(n=>parseInt(n,16));
  return r>104 && r>1.22*g && g>1.1*b;
}
class Part {
  constructor(name) {this.name=name; this.faces=[];}
  tri(a,b,c,color,outward) {this.poly([a,b,c],color,outward);}
  poly(points,color,outward) {
    if (!/^#[0-9a-f]{6}$/i.test(color) || points.length<3 ||
      points.some(p=>p.length!==3 || !p.every(Number.isFinite))) throw Error('Invalid face in '+this.name+' '+color);
    for(let i=1;i+1<points.length;i++){
      let vertices=[points[0],points[i],points[i+1]];
      let normal=cross(minus(vertices[1],vertices[0]),minus(vertices[2],vertices[0]));
      if(Math.hypot(...normal)<1e-11) continue;
      if(outward && dot(normal,outward)<0){ vertices=[vertices[0],vertices[2],vertices[1]]; normal=normal.map(v=>-v); }
      this.faces.push({vertices,normal:normalized(normal),color:color.toLowerCase()});
    }
  }
  bake(patches, bind = contract) {
    const position=[],normal=[],uv=[],indices=[],lookup=new Map(),neighbours=new Map();
    for(const face of this.faces) for(const p of face.vertices){
      const id=key(p)+(isSkin(face)?'skin':face.color);
      if(!neighbours.has(id)) neighbours.set(id,[]);
      neighbours.get(id).push(face.normal);
    }
    for(const face of this.faces){
      const n=face.normal, axis=n.map(Math.abs).indexOf(Math.max(...n.map(Math.abs)));
      for(const p of face.vertices){
        const skin=isSkin(face);
        const close=neighbours.get(key(p)+(skin?'skin':face.color)).filter(other=>dot(n,other)>(skin?.35:.87));
        const smooth=normalized(n.map((_,k)=>close.reduce((sum,other)=>sum+other[k],0)));
        const tex=patches.coords(face.color,p,axis,this.name);
        const id=key(p)+'/'+key(smooth)+'/'+key(tex);
        if(!lookup.has(id)){
          lookup.set(id,position.length/3);
          position.push(...p.map((v,k)=>(v-bind.parts[this.name][k])/bind.scale[k]));
          normal.push(...normalized(smooth.map((v,k)=>v*bind.scale[k])));
          uv.push(...tex);
        }
        indices.push(lookup.get(id));
      }
    }
    if (position.length/3>65535 || !position.length) throw Error('Invalid part size '+this.name);
    return {name:this.name,position:Float32Array.from(position),normal:Float32Array.from(normal),
      uv:Float32Array.from(uv),indices:Uint16Array.from(indices)};
  }
}

// Four dyes share the same print layout, so the pattern meets across sewn
// panels. All other materials use solid swatches. Borders protect mip levels.
function riptideClothDye(px,py) {
  const cx=Math.floor(px/2),cy=Math.floor(py/2);
  const band=Math.sin(cx*.62+cy*.48+1.3*Math.sin(cy*.59))+
    .69*Math.cos(cx*.42-cy*.9)+.46*Math.sin(cx*1.28+cy*.75);
  return (band>.95?1.22:band>.05?1:band>-.91?.83:.67)+((px+py*2)%5===0?.027:0);
}
function paletteAtlas(parts, printed = ['#263d55','#354c61','#465e70','#354859'], clothDye = riptideClothDye, equipmentDye, surfaces = {}) {
  const colors=[...new Set(parts.flatMap(p=>p.faces.map(f=>f.color)))].sort();
  if (printed.length !== 4 || new Set(printed).size !== 4) throw Error('The atlas needs four distinct cloth dyes');
  const panels=colors.filter(c=>Object.hasOwn(surfaces,c));
  const solids=colors.filter(c=>!printed.includes(c)&&!panels.includes(c));
  const width=256,height=128,rgb=Buffer.alloc(width*height*3),patches=new Map();
  if(solids.length>(panels.length?128:256)||panels.length>8||panels.some(c=>printed.includes(c)))
    throw Error('Pigments exceed the atlas layout');
  for(const color of colors){
    const index=printed.indexOf(color), solid=solids.indexOf(color), panel=panels.indexOf(color);
    const tile=panel>=0?32:index<0?8:64;
    const x0=panel>=0?panel*tile:index<0?solid%32*tile:index*tile;
    const y0=panel>=0?96:index<0?64+Math.floor(solid/32)*tile:0;
    patches.set(color,[x0,y0,tile]);
    const [r,g,b]=color.slice(1).match(/../g).map(n=>parseInt(n,16));
    for(let y=0;y<tile;y++)for(let x=0;x<tile;x++){
      const px=Math.min(tile-3,Math.max(2,x)),py=Math.min(tile-3,Math.max(2,y));
      const dye=panel>=0?surfaces[color].dye(px,py):index>=0?clothDye(px,py):equipmentDye?.(color,px,py)??1;
      [r,g,b].forEach((v,k)=>{rgb[((y0+y)*width+x0+x)*3+k]=Math.max(0,Math.min(255,Math.round(v*dye)));});
    }
  }
  return {image:encodePng(width,height,rgb),coords(color,p,axis,part){
    const [x,y,tile]=patches.get(color);
    if(tile===32){
      const [u,v]=surfaces[color].project(p,axis);
      const fit=n=>2.5+27*Math.max(0,Math.min(1,n));
      return [(x+fit(u))/width,(y+fit(v))/height];
    }
    if(tile===8){
      if(!equipmentDye)return [(x+4)/width,(y+4)/height];
      const u=axis===0?p[2]:p[0], v=axis===1?p[2]:p[1];
      const fit=(value,offset)=>2.5+3*Math.max(0,Math.min(1,(value+offset)*2.5));
      return [(x+fit(u,.25))/width,(y+fit(v,axis===1?.25:0))/height];
    }
    const leg=part.endsWith('leg'),arm=part.endsWith('arm');
    const u=axis===0?(p[2]+.53)/.76:(p[0]+.40)/.8;
    const v=axis===1?(p[2]+.53)/.76:leg?(1-p[1]):arm?(1.56-p[1])/.55:(1.56-p[1])/.81;
    return [(x+2.5+59*Math.max(0,Math.min(1,u)))/width,(y+2.5+59*Math.max(0,Math.min(1,v)))/height];
  }};
}
function createAsset(elbowsLocal) {
  const parts=Object.fromEntries(Object.keys(contract.parts).map(name=>[name,new Part(name)]));
  require('./carrier.cjs')(parts.Body);
  require('./portrait.cjs')(parts.Body);
  const armBinds = {};
  if (elbowsLocal !== undefined) {
    for (const side of ['Left', 'Right']) {
      const name = side + ' arm', elbow = elbowsLocal?.[name];
      if (!Array.isArray(elbow) || elbow.length !== 3 || !elbow.every(Number.isFinite)) {
        throw Error('Expected a finite shoulder-local elbow in metres for ' + name);
      }
      armBinds[name] = {elbow, wrist:contract.grip[side.toLowerCase()].offset};
    }
  }
  require('./limbs.cjs')(parts,contract,armBinds);
  const ordered=Object.values(parts),atlas=paletteAtlas(ordered);
  const bytes=glb(ordered.map(p=>p.bake(atlas)),atlas.image,contract,armBinds);
  return {bytes, image:atlas.image};
}
function build(out, elbowsLocal) {
  const {bytes, image} = createAsset(elbowsLocal);
  const {report} = importReview(bytes,contract);
  fs.mkdirSync(out,{recursive:true});
  fs.writeFileSync(path.join(out,'riptide.glb'),bytes);
  fs.writeFileSync(path.join(out,'riptide-atlas.png'),image);
  fs.writeFileSync(path.join(out,'model.json'),JSON.stringify(report,null,2)+'\n');
  return report;
}
if (require.main === module) {
  const [out = '.tmp/riptide-stylized', flag, bindPath, ...extra] = process.argv.slice(2);
  if (extra.length || (flag !== undefined && (flag !== '--arm-bind' || !bindPath))) {
    throw Error('Usage: node build.cjs OUTPUT_DIRECTORY [--arm-bind ELBOWS.json]');
  }
  const elbowsLocal = bindPath ? JSON.parse(fs.readFileSync(bindPath, 'utf8')) : undefined;
  console.log(JSON.stringify(build(path.resolve(out), elbowsLocal), null, 2));
}
module.exports={build, createAsset, Part, paletteAtlas};
