'use strict';
// Deterministic offline comparison. Uses the verified review GLBs, no game runtime.
const fs = require('node:fs');
const path = require('node:path');
const {inflateSync,deflateSync}=require('node:zlib');
const {reviewArgs,importReview}=require('./review-riptide-glb.cjs');
const magic=Buffer.from('89504e470d0a1a0a','hex');
const clamp=(n,min,max)=>Math.min(max,Math.max(min,n));
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const norm=a=>{const len=Math.hypot(...a)||1;return a.map(v=>v/len);};
function crc32(bytes){
  let x=-1;
  for(const byte of bytes){x^=byte;for(let j=0;j<8;j++)x=(x>>>1)^((x&1)?0xedb88320:0);}
  return (x^-1)>>>0;
}
function decodeAtlas({bytes,width,height}){
  const bpp=bytes[25]===6?4:3;
  const chunks=[];
  let end=false;
  for(let p=8;p+12<=bytes.length;){
    const size=bytes.readUInt32BE(p), type=bytes.toString('ascii',p+4,p+8), next=p+12+size;
    if(next>bytes.length || crc32(bytes.subarray(p+4,next-4))!==bytes.readUInt32BE(next-4))
      throw Error('Malformed atlas PNG chunk');
    if(type==='IDAT')chunks.push(bytes.subarray(p+8,next-4));
    if(type==='IEND'){end=true;break;}
    p=next;
  }
  if(!end||!chunks.length)throw Error('Incomplete atlas PNG');
  const stride=width*bpp, max=(stride+1)*height;
  const raw=inflateSync(Buffer.concat(chunks),{maxOutputLength:max});
  if(raw.length!==max)throw Error('Unexpected atlas pixel length');
  const pixels=Buffer.alloc(stride*height);
  for(let y=0;y<height;y++){
    const offset=y*(stride+1), filter=raw[offset];
    if(filter>4)throw Error('Unsupported atlas PNG filter');
    for(let x=0;x<stride;x++){
      const p=y*stride+x, left=x<bpp?0:pixels[p-bpp], up=y?pixels[p-stride]:0,
        corner=y&&x>=bpp?pixels[p-stride-bpp]:0;
      let predict=0;
      if(filter===1)predict=left;
      if(filter===2)predict=up;
      if(filter===3)predict=(left+up)>>1;
      if(filter===4){
        const z=left+up-corner, a=Math.abs(z-left), b=Math.abs(z-up), c=Math.abs(z-corner);
        predict=a<=b&&a<=c?left:b<=c?up:corner;
      }
      pixels[p]=(raw[offset+1+x]+predict)&255;
    }
  }
  return {pixels,width,height,bpp};
}
function chunk(name, bytes){
  const out=Buffer.alloc(bytes.length+12);
  out.writeUInt32BE(bytes.length);out.write(name,4);bytes.copy(out,8);
  out.writeUInt32BE(crc32(out.subarray(4,-4)),out.length-4);
  return out;
}
function encodePng(w,h,rgb){
  const info=Buffer.alloc(13);
  info.writeUInt32BE(w,0);info.writeUInt32BE(h,4);info[8]=8;info[9]=2;
  const scanlines=Buffer.alloc((w*3+1)*h);
  for(let y=0;y<h;y++)rgb.copy(scanlines,y*(w*3+1)+1,y*w*3,(y+1)*w*3);
  return Buffer.concat([magic,chunk('IHDR',info),chunk('IDAT',deflateSync(scanlines)),chunk('IEND',Buffer.alloc(0))]);
}
function savePng(file,w,h,rgb){
  fs.writeFileSync(file,encodePng(w,h,rgb),{flag:'wx'});
}
const views=[
  ['front',0,.96,2.12],['rear',180,.96,2.12],['left',90,.96,2.12],['right',-90,.96,2.12],
  ['face',-17,1.685,.42],['equipment',154,1.25,.82],['silhouette',-16,.96,2.12],
  ['10m',0,.94,0,10],['20m',0,.94,0,20],['30m',0,.94,0,30]
];
const edge=(a,b,x,y)=>(b[0]-a[0])*(y-a[1])-(b[1]-a[1])*(x-a[0]);

// Compare the original and candidate under the same orthographic directional
// light. Only the key light is attenuated; the ambient and sky terms remain.
function directionalDepth(model, light) {
  const size = 1024, span = 2.5, scale = size / span;
  const horiz = norm([light[2], 0, -light[0]]);
  const vert = [light[1] * horiz[2], light[2] * horiz[0] - light[0] * horiz[2], -light[1] * horiz[0]];
  const depth = new Float32Array(size * size).fill(-Infinity);
  const project = p => [
    size / 2 + scale * dot(horiz, p),
    size / 2 + scale * (dot(vert, p) - .95 * vert[1]),
    dot(light, p)
  ];
  for (const mesh of model.group.children) {
    const position = mesh.geometry.attributes.position.array;
    const points = [];
    for (let i = 0; i < position.length; i += 3) {
      points.push(project([
        position[i] * mesh.scale.x + mesh.position.x,
        position[i + 1] * mesh.scale.y + mesh.position.y,
        position[i + 2] * mesh.scale.z + mesh.position.z
      ]));
    }
    const indices = mesh.geometry.index.array;
    for (let i = 0; i < indices.length; i += 3) {
      const a = points[indices[i]], b = points[indices[i + 1]], c = points[indices[i + 2]];
      const area = edge(a,b,c[0],c[1]);
      if (Math.abs(area) < 1e-6) continue;
      const x0 = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0])));
      const x1 = Math.min(size - 1, Math.ceil(Math.max(a[0], b[0], c[0])));
      const y0 = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1])));
      const y1 = Math.min(size - 1, Math.ceil(Math.max(a[1], b[1], c[1])));
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const u = edge(b,c,x+.5,y+.5)/area, v = edge(c,a,x+.5,y+.5)/area, w = 1-u-v;
        if (Math.min(u,v,w) < 0) continue;
        const index = y*size+x, z = u*a[2]+v*b[2]+w*c[2];
        if (z > depth[index]) depth[index] = z;
      }
    }
  }
  // Smooth the nine depth decisions, not the source textures. Bias in model
  // metres keeps steep receivers from shadowing themselves at grazing angles.
  function obscured(x, y, z, ndotl, dzdx, dzdy) {
    const bias = .0025 + .0025 * (1 - ndotl);
    const i = Math.floor(x), j = Math.floor(y);
    if (i < 1 || j < 1 || i + 1 >= size || j + 1 >= size) return 0;
    let covered = 0, total = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const u = i + dx + .5 - x, v = j + dy + .5 - y;
      const weight = (1.5 - Math.abs(u)) * (1.5 - Math.abs(v));
      total += weight;
      if (z + dzdx*u + dzdy*v + bias < depth[(j+dy)*size+i+dx]) covered += weight;
    }
    return covered / total;
  }
  return {project, obscured};
}

function mipSample(texture, level, u, v, channel){
  const mip=texture.mips[level], x=u*mip.width-.5, y=v*mip.height-.5;
  const left=Math.floor(x), top=Math.floor(y), dx=x-left, dy=y-top;
  const wrap=(i,n)=>(i%n+n)%n;
  const texel=(a,b)=>mip.pixels[(wrap(b,mip.height)*mip.width+wrap(a,mip.width))*3+channel];
  return (texel(left,top)*(1-dx)+texel(left+1,top)*dx)*(1-dy)
    +(texel(left,top+1)*(1-dx)+texel(left+1,top+1)*dx)*dy;
}

function draw(model,atlas,[name,angle,focus,span,distance,centerX=0],selfShadow,dimensions,environment){
  const [w,h,verticalFov]=dimensions??(distance?[1280,720]:[900,1050]), size=w*h;
  if(verticalFov!==undefined&&(!Number.isFinite(verticalFov)||verticalFov<=0||verticalFov>=180))
    throw new RangeError('Perspective field of view must be between 0 and 180 degrees');
  const data=Buffer.alloc(size*3), depth=new Float32Array(size);depth.fill(Infinity);
  const yaw=angle*Math.PI/180,c=Math.cos(yaw),s=Math.sin(yaw), right=[c,0,s], forward=[-s,0,c];
  const light=norm(right.map((a,i)=>-.42*a-.48*forward[i]+(i===1?.77:0)));
  const scale=distance
    ? verticalFov===undefined ? w/(2*Math.tan(Math.PI*.2)) : h/(2*Math.tan(verticalFov*Math.PI/360))
    : h/span;
  const silhouette=name==='silhouette';
  const shadow=selfShadow&&!silhouette ? directionalDepth(model,light) : null;
  for(let i=0;i<size;i++){
    const glow=1-Math.min(1,Math.hypot((i%w/w-.5)*1.5,(Math.floor(i/w)/h-.48)));
    const backdrop=environment?.backdrop(i%w/w,Math.floor(i/w)/h,glow);
    data.set(silhouette?[218,226,229]:backdrop??[18+18*glow,25+23*glow,33+24*glow],i*3);
  }
  for(const mesh of model.group.children){
    const texture=mesh.userData.reviewTexture||atlas;
    const p=mesh.geometry.attributes.position.array,n=mesh.geometry.attributes.normal.array,
      tex=mesh.geometry.attributes.uv.array,col=mesh.geometry.attributes.color?.array;
    const transformed=[];
    for(let i=0;i<p.length/3;i++){
      const a=[p[i*3]*mesh.scale.x+mesh.position.x,p[i*3+1]*mesh.scale.y+mesh.position.y,p[i*3+2]*mesh.scale.z+mesh.position.z];
      const z=(distance||5)+dot(forward,a), inv=distance?1/z:1;
      const normal=norm([n[i*3]/mesh.scale.x,n[i*3+1]/mesh.scale.y,n[i*3+2]/mesh.scale.z]);
      const ndotl=Math.max(0,dot(light,normal)), direct=.54*ndotl;
      const shade=(.53+direct+.10*Math.max(0,normal[1]))*(environment?.light??1);
      const point=[w/2+(dot(right,a)-centerX)*scale*inv,h/2-(a[1]-focus)*scale*inv,z,inv,
        tex[i*2],tex[i*2+1],...([0,1,2].map(j=>(col?.[i*3+j]??1)*shade))];
      if(shadow) point.push(...shadow.project(a),ndotl,direct/shade);
      transformed.push(point);
    }
    const indices=mesh.geometry.index.array;
    for(let i=0;i<indices.length;i+=3){
      const a=transformed[indices[i]],b=transformed[indices[i+1]],c=transformed[indices[i+2]];
      const area=edge(a,b,c[0],c[1]);
      if(Math.abs(area)<1e-6)continue;
      let mip=0;
      if(distance&&texture.mips){
        // At these review distances, the projected affine UV gradients
        // approximate the mip selection on the production perspective view.
        const uvGradient=k=>[
          ((b[k]-a[k])*(c[1]-a[1])-(c[k]-a[k])*(b[1]-a[1]))/area,
          ((b[0]-a[0])*(c[k]-a[k])-(c[0]-a[0])*(b[k]-a[k]))/area
        ];
        const [ux,uy]=uvGradient(4), [vx,vy]=uvGradient(5);
        const footprint=Math.max(Math.hypot(ux*texture.width,vx*texture.height),
          Math.hypot(uy*texture.width,vy*texture.height));
        mip=clamp(Math.log2(Math.max(1,footprint)),0,texture.mips.length-1);
      }
      let dzdx=0,dzdy=0;
      if(shadow) {
        const ux=b[9]-a[9],uy=b[10]-a[10],uz=b[11]-a[11];
        const vx=c[9]-a[9],vy=c[10]-a[10],vz=c[11]-a[11];
        const det=ux*vy-uy*vx;
        if(Math.abs(det)>1e-6) {
          dzdx=clamp((uz*vy-uy*vz)/det,-.04,.04);
          dzdy=clamp((ux*vz-uz*vx)/det,-.04,.04);
        }
      }
      const x0=clamp(Math.floor(Math.min(a[0],b[0],c[0])),0,w-1),x1=clamp(Math.ceil(Math.max(a[0],b[0],c[0])),0,w-1);
      const y0=clamp(Math.floor(Math.min(a[1],b[1],c[1])),0,h-1),y1=clamp(Math.ceil(Math.max(a[1],b[1],c[1])),0,h-1);
      for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
        const sa=edge(b,c,x+.5,y+.5)/area,sb=edge(c,a,x+.5,y+.5)/area,sc=1-sa-sb;
        if(Math.min(sa,sb,sc)<0)continue;
        const aa=sa*a[3],bb=sb*b[3],cc=sc*c[3],div=aa+bb+cc;
        const at=j=>(aa*a[j]+bb*b[j]+cc*c[j])/div;
        const z=at(2),pixel=y*w+x;
        if(z>=depth[pixel])continue;
        depth[pixel]=z;
        if(silhouette){data.fill(0,pixel*3,pixel*3+3);continue;}
        const tx=Math.floor(at(4)*texture.width), ty=Math.floor(at(5)*texture.height);
        const u=texture.repeat ? (tx%texture.width+texture.width)%texture.width : clamp(tx,0,texture.width-1);
        const v=texture.repeat ? (ty%texture.height+texture.height)%texture.height : clamp(ty,0,texture.height-1);
        const t=(v*texture.width+u)*texture.bpp;
        const lighting=shadow ? 1-shadow.obscured(at(9),at(10),at(11),at(12),dzdx,dzdy)*at(13)*.82 : 1;
        for(let n=0;n<3;n++){
          let pigment=texture.pixels[t+n];
          if(mip>0){
            const lower=Math.floor(mip), upper=Math.ceil(mip), mix=mip-lower;
            const a=mipSample(texture,lower,at(4),at(5),n), b=mipSample(texture,upper,at(4),at(5),n);
            pigment=255*(a+(b-a)*mix)**(1/2.2);
          }
          data[pixel*3+n]=clamp(Math.round(pigment*at(6+n)*lighting),0,255);
        }
      }
    }
  }
  return {w,h,data};
}
function main(cli, selectedViews=views, {selfShadow=false}={}) {
  const {rig,args:[out,...files]}=reviewArgs(cli);
  if(!out||files.length<2||files.length>3)throw Error('Usage: node tools/render-riptide-glb-review.cjs [--bind CONTRACT.json] NEW_OUTPUT_DIR BASE.glb [PRIOR.glb] CANDIDATE.glb');
  const models=files.map(file=>{
    if(fs.statSync(file).size>16*1024*1024)throw Error('GLB exceeds the review file limit');
    const asset=importReview(fs.readFileSync(file),rig);
    return {name:path.basename(file),asset,texture:decodeAtlas(asset.image)};
  });
  return renderFrames(out,models,selectedViews,{
    selfShadow,
    method:'Offline software render from review GLB geometry and atlas. Matched cameras and lighting with each mesh in its authored bind pose. Distance views use 72-degree horizontal FOV. Static review shading does not reproduce Blender or Android runtime PBR.'
  });
}
function renderFrames(out,models,selectedViews,{selfShadow=false,method}={}) {
  fs.mkdirSync(out);
  const report={columns:models.map((m,i)=>({column:i+1,file:m.name,...m.asset.report})),
    views:selectedViews.map(v=>v[0]),method};
  for(const view of selectedViews){
    const frames=models.map(m=>draw(m.asset,m.texture,view,selfShadow)),{w,h}=frames[0],sw=w*frames.length;
    const strip=Buffer.alloc(sw*h*3);
    frames.forEach(({data},column)=>{
      for(let y=0;y<h;y++)data.copy(strip,(y*sw+column*w)*3,y*w*3,(y+1)*w*3);
      savePng(path.join(out, String(column+1)+'-'+view[0]+'.png'),w,h,data);
    });
    savePng(path.join(out,'comparison-'+view[0]+'.png'),sw,h,strip);
  }
  if(selfShadow) report.method += ' Both meshes cast and receive shadows from the matched key light through a 1024 x 1024 orthographic depth map spanning 2.5 m.';
  fs.writeFileSync(path.join(out,'comparison.json'),JSON.stringify(report,null,2)+'\n',{flag:'wx'});
}
module.exports={decodeAtlas,encodePng,renderFrames,renderComparisons:main,draw,pngChunk:chunk};
if(require.main===module){
  try{main(process.argv.slice(2));}catch(err){console.error(err.message);process.exitCode=1;}
}
