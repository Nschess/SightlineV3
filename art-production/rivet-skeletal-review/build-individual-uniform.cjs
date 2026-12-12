'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');
const {unpackBytes,shells} = require('./inspect-operator-shells.cjs');
const {decodeAtlas,encodePng} = require('../../tools/render-riptide-glb-review.cjs');

const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const clamp = (v,lo=0,hi=1) => Math.max(lo,Math.min(hi,v));
const ramp = v => { const t=clamp(v); return t*t*(3-2*t); };
const length = (shell,axis) => shell.hi[axis]-shell.lo[axis];
const midpoint = (shell,axis) => (shell.hi[axis]+shell.lo[axis])*.5;
const cross = ([a,b,c],[x,y,z]) => [b*z-c*y,c*x-a*z,a*y-b*x];

// Role-specific shape profiles in metres and unitless scale. The pack
// transform includes the closures, faction tab, roll and antenna mount,
// so they move together from the source carrier rather than float apart.
const styles = {
  rivet:  {role:'Urban Breacher',       pack:[1.27,.55,.86,0,1.22,-.058,.055], torso:[1.09,.91], shoulder:[1.17,1.05,.011], sleeve:[1.05,1.11], leg:[1.08,.91], pad:[1.03,.90], boot:1.05, kit:[1.12,.89], pattern:'block'},
  tarn:   {role:'Reconnaissance',       pack:[.64,1.17,.72,.021,1.32,.012,-.045], torso:[.96,.91], shoulder:[.89,.79,-.014], sleeve:[.91,.94], leg:[.91,.98], pad:[.78,.87], boot:.87, kit:[.89,1.12], pattern:'ripstop'},
  quill:  {role:'Precision Marksman',   pack:[.76,1.02,1.03,-.051,1.30,.015,.12], torso:[.97,1.05], shoulder:[.92,.94,-.009], sleeve:[.95,.98], leg:[.97,1.06], pad:[.75,1.1], boot:.96, kit:[.98,1.16], pattern:'angle'},
  vesper: {role:'Night Operations',     pack:[.81,.79,1.37,.017,1.32,.024,.07], torso:[1.04,.94], shoulder:[1.09,.84,-.017], sleeve:[.98,.97], leg:[.94,.87], pad:[.96,.92], boot:.92, kit:[.89,.93], pattern:'seam'},
  cinder: {role:'Desert Assault',        pack:[1.04,1.01,1.07,0,1.33,.019,-.018], torso:[1.08,1.02], shoulder:[1.09,1.12,.004], sleeve:[1.07,1.04], leg:[1.04,1.02], pad:[1.12,.96], boot:1.06, kit:[1.07,1.08], pattern:'sand'},
  moss:   {role:'Woodland Patrol',      pack:[1.13,.82,1.03,0,1.32,.032,-.025], torso:[.99,1.07], shoulder:[.93,.96,-.01], sleeve:[1.02,1.08], leg:[1.03,.99], pad:[.87,.94], boot:1.04, kit:[1.0,.93], pattern:'leaf'},
  brick:  {role:'Heavy Infantry',      pack:[1.14,1.10,1.73,0,1.32,.007,.03], torso:[1.13,1.06], shoulder:[1.19,1.13,.009], sleeve:[1.13,1.07], leg:[1.09,1.04], pad:[1.13,1.09], boot:1.08, kit:[1.08,1.17], pattern:'block'},
  dune:   {role:'Desert Scout',          pack:[1.01,.49,.64,.035,1.18,-.092,-.11], torso:[.94,.94], shoulder:[.87,.88,-.012], sleeve:[.94,1.03], leg:[.96,.98], pad:[.76,.96], boot:.94, kit:[1.05,.88], pattern:'wrap'}
};
const native = {
  riptide: {role:'Maritime Assault', pin:'da546c34f4880b659e049f3afcbfce7c207dca8850535126d7667d55f4c8e0bf',
    shells:[3564,3669,3744,4164,4269,4344,6342]},
  ashfall: {role:'Hazard Assault', pin:'08a97a0296615cdbbe6693a56bc9ab53bc0f2a0965c63d58b295fcf7b975cba2',
    shells:[7053,7125,7179,7215,7251,7332,7368,7404,7485]}
};
// Keep fitted brow edges and eye protection in place. Crown contours above
// the brow vary with the existing shell, soft cap or patrol brim.
const crowns = {
  rivet:[.06,.007,.09], tarn:[.005,.016,.045], quill:[.016,.008,.12],
  vesper:[.04,.003,.095], cinder:[.078,.012,.055], moss:[.046,.008,.03],
  brick:[.042,.015,.08], dune:[.018,.012,.05]
};
const closures = {
  rivet:[.39,.16,.30], tarn:[.29,.08,-.25], quill:[.50,.08,.19], vesper:[.27,.07,-.16],
  cinder:[.45,.13,-.24], moss:[.35,.10,.21], brick:[.54,.16,0], dune:[.32,.13,.33]
};

function packShape(style) {
  const [wide,tall,deep,shift,center,lift,slope]=style.pack;
  return ([x,y,z])=>{
    const t=clamp((y-1.12)/.36), rear=Math.max(0,-z-.102);
    const tiltX=shift*ramp(rear/.07)+slope*(y-center);
    const taper=1+(.36*(t-.6))*Math.sign(slope);
    return [x*wide*taper+tiltX,center+(y-center)*tall+lift,
      -.102+(z+.102)*(z<-.102?deep:1)+(x*x)*.24];
  };
}

function clothing(style, shell, kind) {
  const middle=midpoint(shell,0), sign=Math.sign(middle)||1, zCenter=midpoint(shell,2);
  if(kind==='shoulder'){
    const [scale,depth,drop]=style.shoulder;
    return ([x,y,z])=>[sign*.187+(x-sign*.187)*scale,y+drop*ramp((Math.abs(x)-.18)/.16),z*depth];
  }
  if(kind==='sleeve'){
    return ([x,y,z])=>{
      const upper=ramp((y-1.19)/.25)*ramp((.38-Math.abs(x))/.18);
      return [x+sign*.018*(style.sleeve[0]-1)*upper*6,y,z*(1+(style.sleeve[1]-1)*upper)];
    };
  }
  if(kind==='trousers'){
    return ([x,y,z])=>{
      // Respect the floor samples and keep the cloth taper through the knee
      // and gait blend. Influence, joint channels and knee height are fixed.
      const above=ramp((y-.25)/.13), taper=ramp((y-.60)/.27);
      const scale=1+above*((style.leg[0]-1)*taper+(style.leg[1]-1)*(1-taper));
      return [sign*.105+(x-sign*.105)*scale,y,z*scale];
    };
  }
  if(kind==='pad'){
    const cy=midpoint(shell,1);
    return ([x,y,z])=>[middle+(x-middle)*style.pad[0],cy+(y-cy)*style.pad[1],z];
  }
  if(kind==='boot')return ([x,y,z])=>[middle+(x-middle)*(1+(style.boot-1)*ramp((y-.19)/.055)),y,z];
  if(kind==='torso'){
    return ([x,y,z])=>{
      const t=ramp((y-1.12)/.3);
      const wide=style.torso[1]+(style.torso[0]-style.torso[1])*t;
      return [x*wide,y,z];
    };
  }
  if(kind==='pouch'){
    const cy=midpoint(shell,1);
    return ([x,y,z])=>[middle*style.torso[1]+(x-middle)*style.kit[0],
      cy+(y-cy)*style.kit[1],zCenter+(z-zCenter)*style.kit[0]];
  }
  return null;
}

function region(asset,primitive,shell,name,id) {
  const [lx,ly,lz]=shell.lo, [hx,hy,hz]=shell.hi;
  const middle=midpoint(shell,0), width=length(shell,0), height=length(shell,1);
  const weights=asset.array(primitive.attributes.WEIGHTS_0), joints=asset.array(primitive.attributes.JOINTS_0);
  const used=new Set();
  for(const i of new Set(shell.indices))for(let k=i*4;k<i*4+4;k++)if(weights[k])used.add(joints[k]);
  if(used.has(21))return null;
  if(used.size===1&&used.has(4)&&hy>1.74&&ly>=1.60&&
      ['camo','cloth','gear','paint','metal','rubber','lens','webbing','accent'].includes(name))return 'crown';
  const spine=used.size===1&&used.has(2);
  const rear=spine&&hz<-.085&&lz<-.127&&ly>1.045&&((hy<1.62&&hy>1.235)||ly>1.45);
  if(rear){
    // On these two harness-only kits the original shallow carrier is the
    // back component. Their broader front plate is retained separately.
    const rearPlate=(id==='vesper'||id==='brick')&&name==='gear'&&width>.23&&height>.25;
    if(rearPlate||lz<-.165||name==='accent'&&length(shell,2)<.018)return 'pack';
  }
  const clavicle=used.has(5)||used.has(9)||spine;
  if(clavicle&&ly>1.34&&hy<1.59&&Math.abs(middle)>.068&&
    (name==='armor'||name==='gear'&&ly>1.46))return 'shoulder';
  if(name==='camo'){
    if((used.has(6)||used.has(10))&&Math.abs(middle)>.22)return 'sleeve';
    if((used.has(13)||used.has(17))&&ly<.67)return 'trousers';
    if(ly>.82&&hy>1.24&&width>.24)return 'torso';
  }
  if((used.has(14)||used.has(18))&&ly>.39&&hy<.61&&name==='armor')return 'pad';
  if(ly>=.04&&hy<.22&&(used.has(15)||used.has(19))&&name==='gear')return 'boot';
  if(spine&&lz>.135&&width<.09&&height>.032&&hy<1.23&&(name==='gear'||name==='under'))return 'pouch';
  if(spine&&ly>1.1&&hy<1.52&&lz>.075&&width>.23&&height>.25&&name==='gear')return 'torso';
  return null;
}

function authoredNative(id){
  if(id==='riptide')return ([x,y,z])=>{
    const t=ramp((y-1.10)/.27);
    return [x*(.69+.37*t),y-.026*(1-t),.093+(z-.093)*(.66+.32*t)];
  };
  return ([x,y,z])=>{
    const t=ramp((y-1.08)/.29), wing=ramp((Math.abs(x)-.037)/.135);
    return [x*(1.02+.12*t),y+(t-.27)*.032,z+.026*wing*t];
  };
}

function crown(id) {
  const [width,rise,depth]=crowns[id];
  return ([x,y,z])=>{
    const t=ramp((y-1.727)/.064);
    return [x*(1+width*t),y+t*rise,z*(1+depth*t)];
  };
}

function normalWith(transform,p,n){
  const next=transform(p);
  const basis=p.map((_,i)=>{
    const delta=p.slice();
    delta[i]+=.0001;
    return transform(delta).map((v,k)=>(v-next[k])/.0001);
  });
  const cofactor=[cross(basis[1],basis[2]),cross(basis[2],basis[0]),cross(basis[0],basis[1])];
  const d=p.map((_,axis)=>cofactor.reduce((sum,c,i)=>sum+c[axis]*n[i],0));
  const len=Math.hypot(...d);
  assert.ok(len>1e-6,'vanishing transformed normal');
  return d.map(v=>v/len);
}

function paintAtlas(asset,style,id) {
  const view=asset.doc.bufferViews[asset.doc.images[0].bufferView];
  const bytes=asset.bin.subarray(view.byteOffset??0,(view.byteOffset??0)+view.byteLength);
  const size=bytes.readUInt32BE(16);
  assert.equal(size,128);
  const {pixels,bpp}=decodeAtlas({bytes,width:size,height:size});
  const out=Buffer.alloc(size*size*3);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const tile=Math.floor(y/32)*4+Math.floor(x/32);
    const u=clamp((x%32+.5-5.12)/21.76),v=clamp((y%32+.5-5.12)/21.76);
    let shade=1;
    // The paint follows the existing jacket and trouser UV islands. Large
    // textile panels carry the pattern. Signal colors and face stay intact.
    if(tile===0||tile===1){
      const scallop=.12*Math.sin(v*9+u*12);
      if(style.pattern==='ripstop')shade-=.15*ramp((u-.62+scallop)/.09);
      if(style.pattern==='angle')shade-=.22*ramp((u-.65+.27*v)/.054);
      if(style.pattern==='seam')shade-=.19*ramp((u-.68)/.038)*(1-ramp((v-.75)/.1));
      if(style.pattern==='sand')shade+=.12*ramp((v-.28-.17*u)/.08)*(1-ramp((v-.56-.17*u)/.07));
      if(style.pattern==='leaf')shade-=.24*ramp((.5+scallop+.11*Math.sin(u*16)-u)/.06);
      if(style.pattern==='block')shade-=.24*ramp((u-.60)/.04)*ramp((v-.37)/.045);
      if(style.pattern==='wrap')shade+=.12*ramp((.24-Math.abs(u-.53+.33*v))/.07);
    }
    if(tile===8||tile===9){
      // Distinct knuckle reinforcement and boot closure, painted at grasp
      // and tread safe regions. No vertices on the hand or sole are moved.
      const [position,width,bias]=closures[id], span=tile===8?u:v;
      const center=position+bias*(tile===8?v-.5:u-.5);
      const panel=ramp((width-Math.abs(span-center))/.060);
      const edge=ramp((.033-Math.abs(span-center-width))/.022);
      shade+=.24*panel-.16*edge;
    }
    for(let k=0;k<3;k++)out[(y*size+x)*3+k]=Math.round(pixels[(y*size+x)*bpp+k]*shade);
  }
  return encodePng(size,size,out);
}

function writeAccessor(asset,index,values){
  const a=asset.doc.accessors[index],view=asset.doc.bufferViews[a.bufferView];
  const bytes=Buffer.from(values.buffer,values.byteOffset,values.byteLength);
  bytes.copy(asset.bin,(view.byteOffset??0)+(a.byteOffset??0));
  if(a.min)for(let axis=0;axis<3;axis++){
    let lo=Infinity,hi=-Infinity;
    for(let i=axis;i<values.length;i+=3){lo=Math.min(lo,values[i]);hi=Math.max(hi,values[i]);}
    a.min[axis]=lo;a.max[axis]=hi;
  }
}

function encodeGlb(asset,image){
  const {doc,bin}=asset, buffers=[];
  const imageView=doc.images[0].bufferView;
  let bytes=0;
  for(const [i,v] of doc.bufferViews.entries()){
    const raw=i===imageView&&image?image:bin.subarray(v.byteOffset??0,(v.byteOffset??0)+v.byteLength);
    const padded=Buffer.alloc((raw.length+3)&~3);
    raw.copy(padded);
    buffers.push(padded);
    v.byteOffset=bytes;
    v.byteLength=raw.length;
    bytes+=padded.length;
  }
  doc.buffers[0].byteLength=bytes;
  const json=Buffer.from(JSON.stringify(doc)), aligned=Buffer.alloc((json.length+3)&~3,32);
  json.copy(aligned);
  const header=Buffer.alloc(20), chunk=Buffer.alloc(8);
  header.write('glTF');header.writeUInt32LE(2,4);header.writeUInt32LE(28+aligned.length+bytes,8);
  header.writeUInt32LE(aligned.length,12);header.write('JSON',16);
  chunk.writeUInt32LE(bytes,0);chunk.write('BIN\0',4);
  return Buffer.concat([header,aligned,chunk,...buffers]);
}

function createUniform(input,id,expectedSha){
  assert.match(expectedSha,/^[0-9a-f]{64}$/,'Supply the exact SHA-256 from the preserved R10 source');
  assert.equal(hash(input),expectedSha,'R10 source pin mismatch for '+id);
  const standard=native[id], style=styles[id];
  assert.ok(standard||style,'Unknown operator '+id);
  if(standard)assert.equal(expectedSha,standard.pin,'approved native source');
  const asset=unpackBytes(Buffer.from(input)), report={operator:id,role:(standard||style).role,sourceSha256:expectedSha,regions:{}};
  for(const [mi,mesh] of asset.doc.meshes.entries()){
    if(standard&&mi>0)break;
    for(const primitive of mesh.primitives){
      const name=asset.doc.materials[primitive.material].name;
      const p=asset.array(primitive.attributes.POSITION), n=asset.array(primitive.attributes.NORMAL);
      const regions=shells(asset,primitive), moved=new Set();
      for(const shell of regions){
        const kind=standard?(standard.shells.includes(shell.first)?'pack':null):region(asset,primitive,shell,name,id);
        if(!kind)continue;
        const deform=standard?authoredNative(id):kind==='pack'?packShape(style):
          kind==='crown'?crown(id):clothing(style,shell,kind);
        assert.ok(deform);
        report.regions[kind]=(report.regions[kind]??0)+shell.indices.length/3;
        for(const i of new Set(shell.indices)){
          assert.ok(!moved.has(i),'overlapping authored shells');
          moved.add(i);
          const point=Array.from(p.subarray(i*3,i*3+3)), normal=Array.from(n.subarray(i*3,i*3+3));
          p.set(deform(point),i*3);
          n.set(normalWith(deform,point,normal),i*3);
        }
      }
      if(moved.size){
        writeAccessor(asset,primitive.attributes.POSITION,p);
        writeAccessor(asset,primitive.attributes.NORMAL,n);
      }
    }
  }
  assert.ok(report.regions.pack>0,'role must have an authored rear profile');
  if(style)assert.ok(report.regions.torso&&report.regions.trousers&&report.regions.sleeve,'uniform body panels were not resolved');
  const bytes=encodeGlb(asset,style?paintAtlas(asset,style,id):null);
  return {bytes,report:{...report,byteLength:bytes.length,sha256:hash(bytes)}};
}

if(require.main===module){
  const [input,output,id,expectedSha]=process.argv.slice(2);
  assert.ok(input&&output&&id&&expectedSha,'Usage: build-individual-uniform.cjs R10_GLB OUTPUT_GLB OPERATOR R10_SHA256');
  assert.equal(path.extname(output).toLowerCase(),'.glb');
  const result=createUniform(fs.readFileSync(input),id,expectedSha);
  fs.writeFileSync(output,result.bytes,{flag:'wx'});
  console.log(JSON.stringify(result.report));
}

module.exports={createUniform};
