'use strict';

const assert=require('node:assert/strict');
const fs=require('node:fs');
const {createHash}=require('node:crypto');
const {unpackBytes,shells}=require('./inspect-operator-shells.cjs');
const {decodeAtlas,encodePng}=require('../../tools/render-riptide-glb-review.cjs');
const {pack}=require('./build-mobile-operator.cjs');

const sourceHashes={
  rivet:'bdab5d9c73715d50d835de30b551fad775885cc939da95686eeb876e469ec642',
  tarn:'35cd3a06717fceb96bbf7a1d44f971134e25bbe689d63449162c930d5e9cbb0f'
};
const tiles={cloth:0,trouser:1,liner:2,crown:3,carrier:4,pad:5,web:6,signal:7,
  boot:10,glove:11,reinforced:12,stitch:13,hardware:14,forearm:15};
const cobalt=[30,172,230];
const palettes={
  rivet:[[78,83,88],[68,74,80],[45,49,52],[47,52,56],[51,55,59],[106,111,115],
    [84,88,90],cobalt,[70,73,76],[59,64,68],[63,66,69],[78,81,83],[74,78,84],[55,57,61],[34,37,40],null],
  tarn:[[89,108,61],[79,100,55],[157,151,98],[100,118,58],[100,112,69],[97,106,67],
    [123,111,79],cobalt,[108,104,69],[73,82,52],[83,87,56],[115,106,76],[95,111,62],[58,62,43],[91,80,54],[108,67,41]]
};
const sum=(a,b)=>a.map((v,i)=>v+b[i]);
const delta=(a,b)=>a.map((v,i)=>v-b[i]);
const scale=(a,t)=>a.map(v=>v*t);
const mix=(a,b,t)=>sum(scale(a,1-t),scale(b,t));
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
const cross=([a,b,c],[x,y,z])=>[b*z-c*y,c*x-a*z,a*y-b*x];
const normal=a=>scale(a,1/Math.hypot(...a));
const rigid=(bone)=>[[bone,255]];
const seam=(a,b,w)=>[[a,255-w],[b,w]];
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const ridge=(distance,width)=>Math.exp(-((distance/width)**2));
const xy=(u,v,tile)=>{
  const i=tiles[tile];
  return [(i%4+.15+.7*clamp(u))/4,(Math.floor(i/4)+.15+.7*clamp(v))/4];
};

function paint(id,original,uniform){
  const {doc,bin}=original, view=doc.bufferViews[doc.images[0].bufferView];
  const at=view.byteOffset??0, bytes=bin.subarray(at,at+view.byteLength);
  const {pixels,bpp}=decodeAtlas({bytes,width:128,height:128});
  const rgb=Buffer.alloc(128*128*3), palette=uniform?.palette??palettes[id], urban=id==='rivet';
  for(let y=0;y<128;y++)for(let x=0;x<128;x++){
    const i=y*128+x, column=x%32, row=y%32, tile=Math.floor(y/32)*4+Math.floor(x/32);
    const preservedTile=uniform?.preservedTiles?.[tile];
    if(preservedTile!==undefined){
      const source=((Math.floor(preservedTile/4)*32+row)*128+(preservedTile%4)*32+column)*bpp;
      rgb.set(pixels.subarray(source,source+3),i*3);
      continue;
    }
    if(!palette[tile]){
      rgb.set(pixels.subarray(i*bpp,i*bpp+3),i*3);
      continue;
    }
    const u=clamp((column+.5-4.8)/22.4),v=clamp((row+.5-4.8)/22.4);
    let s=1,pigment=palette[tile];
    if(uniform?.pattern&&(tile===0||tile===1||tile===12)){
      pigment=uniform.pattern(u,v,tile);
      s=.97+.07*ridge(u-.43+.11*v,.15)-.13*ridge(u-.13,.025);
    }else if(tile===0||tile===1||(!urban&&tile===12)){
      if(urban){
        // Stepped slate fragments follow two diagonal grids with different
        // scales. Smaller graphite chips interrupt the long pale facets.
        const a=Math.floor((u+.34*v)*7), b=Math.floor((v-.18*u)*9), c=Math.floor((u-v*.5)*12);
        const phase=((a*13+b*7+((c+16)%5)*11)%17+17)%17;
        pigment=phase<5?[48,53,59]:phase<9?[102,112,121]:phase<12?[65,74,83]:pigment;
      }else{
        // Fictional tropical canopy pattern. Broad curved leaf groupings
        // survive mip filtering and bark cuts across them at a smaller scale.
        const canopy=Math.sin(15*u+3*Math.sin(v*16))+Math.sin(19*v-8*u)+.42*Math.sin((u+v)*38);
        const bark=Math.sin(33*(u-.48*v)+1.7*Math.sin(v*11));
        pigment=canopy<-.80?[46,69,47]:canopy>.97?[125,137,72]:
          bark>.76&&canopy<.35?[92,81,54]:palette[tile];
        s=1-.11*ridge(u-.31-.12*v,.028)+.07*ridge(u-.39-.12*v,.044);
      }
    }
    if(tile===4||tile===5||tile===6||tile===10||tile===11||tile===12){
      const edge=Math.min(u,v,1-u,1-v);
      s=.78+.24*clamp(edge/.13)+.11*(1-v);
      if(tile===10||tile===11)s-=.15*ridge(v-.38,.065);
    }
    if(tile===3)s=.84+.22*(1-v)-.17*ridge(u-.48,.035);
    if(uniform&&tile===7){
      // Wide colored field with a light internal bar, bordered by dark webbing.
      const edge=Math.min(u,v,1-u,1-v);
      s=edge<.075?.55:1;
      if(v>.47&&v<.61&&u>.13&&u<.86)pigment=pigment.map(c=>Math.round(.61*c+99));
    }
    rgb.set(pigment.map(c=>Math.round(clamp(c*s,0,255))),i*3);
  }
  return encodePng(128,128,rgb);
}

class Mesh {
  constructor(){
    this.attributes={POSITION:[],NORMAL:[],TEXCOORD_0:[],JOINTS_0:[],WEIGHTS_0:[]};
    this.index=[];
    this.cache=new Map();
  }
  vertex(p,n,uv,w){
    const key=[...p,...n,...uv,...w.flat()].join(',');
    if(this.cache.has(key))return this.cache.get(key);
    const a=this.attributes,index=a.POSITION.length/3;
    a.POSITION.push(...p);a.NORMAL.push(...n);a.TEXCOORD_0.push(...uv);
    for(let k=0;k<4;k++){
      a.JOINTS_0.push(w[k]?.[0]??0);
      a.WEIGHTS_0.push(w[k]?.[1]??0);
    }
    this.cache.set(key,index);
    return index;
  }
  tri(a,b,c,uv,weights,out,normals){
    const raw=cross(delta(b,a),delta(c,a));
    assert.ok(Math.hypot(...raw)>1e-7,'degenerate authored garment or armor face');
    const n=normal(dot(raw,out)>0?raw:scale(raw,-1));
    const ids=[a,b,c].map((p,i)=>this.vertex(p,normals?.[i]??n,uv[i],weights[i]));
    if(dot(raw,out)<0)[ids[1],ids[2]]=[ids[2],ids[1]];
    this.index.push(...ids);
  }
}

// Each station is a measured center with lateral and front/back garment
// radii and authored joint influences. Angular samples form one continuous
// weighted shell across the elbow or knee.
function garment(mesh,rows,tile,{sides=12,box=1,detail,closed=true}={}){
  const section=rows.map(([p,w,d],row)=>{
    const axis=normal(delta(rows[Math.min(row+1,rows.length-1)][0],rows[Math.max(row-1,0)][0]));
    const depth=normal(delta([0,0,1],scale(axis,dot(axis,[0,0,1]))));
    const side=normal(cross(axis,depth));
    return Array.from({length:sides},(_,i)=>{
      const t=i/sides*Math.PI*2, c=Math.cos(t),s=Math.sin(t);
      const sc=Math.sign(c)*Math.abs(c)**box, ss=Math.sign(s)*Math.abs(s)**box;
      const r=sum(scale(side,sc*w),scale(depth,ss*d));
      return {p:sum(p,r),n:normal(sum(scale(side,sc/w),scale(depth,ss/d)))};
    });
  });
  for(let row=0;row<section.length-1;row++)for(let i=0;i<sides;i++){
    const j=(i+1)%sides, a=section[row][i],b=section[row][j],c=section[row+1][j],d=section[row+1][i];
    const v0=row/(rows.length-1),v1=(row+1)/(rows.length-1);
    const material=detail?.(row,i)??tile;
    const uv=[[i/sides,v0],[(i+1)/sides,v0],[(i+1)/sides,v1],[i/sides,v1]].map(([u,v])=>xy(u,v,material));
    const w0=rows[row][3],w1=rows[row+1][3], out=sum(a.n,b.n);
    mesh.tri(a.p,b.p,c.p,[uv[0],uv[1],uv[2]],[w0,w0,w1],out,[a.n,b.n,c.n]);
    mesh.tri(a.p,c.p,d.p,[uv[0],uv[2],uv[3]],[w0,w1,w1],out,[a.n,c.n,d.n]);
  }
  if(closed)for(const row of [0,rows.length-1]){
    const [center,,,w]=rows[row], ring=section[row];
    const out=delta(center,rows[row===0?1:row-1][0]);
    for(let i=0;i<sides;i++)mesh.tri(center,ring[i].p,ring[(i+1)%sides].p,
      [xy(.5,.5,tile),xy(.26,.74,tile),xy(.74,.74,tile)],[w,w,w],out);
  }
}

// Fitted gear panels use matched inner and outer rings and a beveled face.
// UV bounds are local to the actual panel, independent of the garment UV.
function panel(mesh,outline,depth,bone,tile,bevel=.10,direction=1){
  const center=scale(outline.reduce(sum,[0,0,0]),1/outline.length), weights=rigid(bone);
  const front=outline.map(p=>{
    const nested=mix(p,center,bevel);
    return [nested[0],nested[1],nested[2]+depth*direction];
  });
  const middle=outline.map(p=>sum(p,[0,0,depth*.40*direction]));
  const [minX,maxX,minY,maxY]=[
    Math.min(...outline.map(p=>p[0])),Math.max(...outline.map(p=>p[0])),
    Math.min(...outline.map(p=>p[1])),Math.max(...outline.map(p=>p[1]))
  ];
  const uv=p=>xy((p[0]-minX)/(maxX-minX),1-(p[1]-minY)/(maxY-minY),tile);
  const tri=(a,b,c,out)=>mesh.tri(a,b,c,[uv(a),uv(b),uv(c)],[weights,weights,weights],out);
  const cap=[center[0],center[1],center[2]+depth*direction];
  for(let i=0;i<outline.length;i++){
    const j=(i+1)%outline.length, out=delta(mix(outline[i],outline[j],.5),center);
    tri(cap,front[i],front[j],[0,0,direction]);
    tri(front[i],middle[i],middle[j],sum(out,[0,0,.1*direction]));
    tri(front[i],middle[j],front[j],sum(out,[0,0,.1*direction]));
    tri(middle[i],outline[i],outline[j],out);
    tri(middle[i],outline[j],middle[j],out);
    tri(center,outline[i],outline[j],[0,0,-direction]);
  }
}

const rowsAt=(coordinates,weights)=>coordinates.map(([y,x,w,d,z=0],i)=>[[x,y,z],w,d,weights[i]]);
const torso=(shapes)=>rowsAt(shapes,[rigid(0),rigid(0),seam(0,1,122),seam(1,2,178),rigid(2),rigid(2)]);
const waist=(mesh,c,w,h,z,bone,tile,depth=.02)=>{
  const [x,y]=c;
  panel(mesh,[[x-w*.42,y+h*.5,z],[x+w*.42,y+h*.5,z],[x+w*.5,y+h*.35,z],
    [x+w*.48,y-h*.39,z],[x+w*.34,y-h*.5,z],[x-w*.38,y-h*.5,z],[x-w*.5,y-h*.30,z],
    [x-w*.5,y+h*.31,z]],depth,bone,tile);
};
const face=(coords,z)=>coords.map(([x,y])=>[x,y,z]);

function thighMark(gear,side,leg,z){
  panel(gear,face([[side*.070,.660],[side*.146,.722],[side*.156,.703],
    [side*.083,.645]],z),.006,leg,'signal',.09);
}

function feetAndHands(mesh,urban,production){
  for(const sign of [-1,1]){
    const hand=sign>0?8:12, foot=sign>0?15:19, shin=foot-1;
    const hx=sign*.472, fx=sign*.105;
    if(urban){
      panel(mesh,face([[hx-.036,.902],[hx-.019,.944],[hx+.025,.944],[hx+.036,.918],
        [hx+.020,.886],[hx-.018,.884]],.037),.016,hand,'pad',.14);
      garment(mesh,rowsAt([[.191,fx,.057,.064,.007],[.20,fx,.069,.071,.005],
        [.242,fx,.068,.073,.003],[.29,fx,.060,.066,.002]],
      production?Array(4).fill(rigid(shin)):[rigid(foot),seam(foot,shin,90),rigid(shin),rigid(shin)]),
      'boot',{sides:10,box:.66,closed:false});
    }else{
      panel(mesh,face([[hx-.018,.894],[hx-.026,.927],[hx+.016,.944],[hx+.028,.92],
        [hx+.018,.893]],.036),.008,hand,'liner',.17);
      garment(mesh,rowsAt([[.191,fx,.051,.058,.002],[.205,fx,.053,.06,.001],
        [.261,fx,.055,.062,.004],[.321,fx,.064,.071,.004]],
      production?Array(4).fill(rigid(shin)):[rigid(foot),seam(foot,shin,100),rigid(shin),rigid(shin)]),
      'liner',{sides:10,closed:false,
        detail:i=>i===1?'web':'liner'});
    }
  }
}

function breacher(fabric,gear,armor,production){
  garment(fabric,torso([[.872,0,.177,.104],[.97,0,.187,.115],[1.11,0,.172,.127],
    [1.36,0,.214,.125],[1.483,0,.212,.092],[1.535,0,.090,.062]]),'cloth',
  {box:.66,detail:(i,j)=>(i===1&&j>=4&&j<=7)?'reinforced':null});
  garment(gear,rowsAt([[1.492,0,.078,.063,.004],[1.545,0,.078,.066,.006],[1.579,0,.072,.058,.007]],
    [rigid(2),rigid(2),rigid(2)]),'liner',{sides:10,closed:false});
  panel(armor,face([[-.156,1.435],[.145,1.435],[.19,1.36],[.164,1.135],[.105,1.083],
    [-.106,1.083],[-.16,1.115],[-.19,1.36]],.109),.05,2,'carrier');
  for(const [y,w,h,z] of [[1.381,.334,.077,.159],[1.293,.341,.073,.158],[1.207,.292,.068,.154]]){
    waist(armor,[0,y],w,h,z,2,'pad',.033);
  }
  waist(gear,[.079,1.416],.118,.049,.190,2,'signal',.004);
  waist(gear,[-.102,1.095],.089,.092,.179,2,'web',.022);
  waist(gear,[.041,1.098],.134,.089,.177,2,'liner',.023);
  panel(armor,face([[-.173,1.385],[.172,1.385],[.193,1.286],[.164,1.117],[-.143,1.113],
    [-.193,1.245]],-.101),.085,2,'carrier',.10,-1);
  panel(gear,face([[-.163,1.241],[.166,1.241],[.149,1.122],[-.145,1.12]],-.183),.023,2,'pad',.10,-1);
  panel(gear,face([[-.156,1.322],[.156,1.322],[.142,1.262],[-.140,1.262]],-.195),.006,2,'signal',.07,-1);
  garment(armor,rowsAt([[1.692,0,.113,.123,.004],[1.735,0,.122,.122,.004],[1.77,0,.115,.113,-.004],
    [1.812,0,.100,.093,-.010],[1.834,0,.082,.076,-.012],[1.841,0,.044,.045,-.012]],
    Array(6).fill(rigid(4))),'crown',{sides:12,box:.64});
  panel(armor,face([[-.093,1.741],[.092,1.741],[.095,1.714],[.071,1.696],[-.073,1.696],[-.098,1.71]],.109),
    .028,4,'hardware');
  panel(gear,face([[-.040,1.748],[.040,1.748],[.035,1.718],[-.035,1.718]],-.118),.008,4,'signal',.09,-1);
  for(const side of [-1,1]){
    const up=side>0?6:10, elbow=up+1, leg=side>0?13:17, knee=leg+1;
    garment(fabric,rowsAt([[1.492,side*.135,.075,.076],[1.451,side*.197,.080,.084],[1.421,side*.242,.084,.083],
      [1.319,side*.294,.077,.074],[1.233,side*.345,.065,.068],[1.192,side*.365,.059,.06],
      [1.14,side*.385,.066,.063],[1.037,side*.431,.054,.05],[.955,side*.462,.044,.044]],
    [rigid(up-1),seam(up-1,up,196),rigid(up),rigid(up),seam(up,elbow,70),seam(up,elbow,126),seam(up,elbow,218),rigid(elbow),rigid(elbow)]),
    'cloth',{box:.76,closed:false,detail:i=>i===2?'signal':i===5||i===6?'reinforced':null});
    const shoulder=up-1;
    panel(armor,face([[side*.174,1.495],[side*.21,1.56],[side*.298,1.545],[side*.324,1.477],
      [side*.286,1.415],[side*.224,1.431]],.044),.042,shoulder,'pad');
    panel(gear,face([[side*.191,1.540],[side*.292,1.525],[side*.313,1.481],
      [side*.198,1.487]],.085),.008,shoulder,'signal',.09);
    panel(armor,face([[side*.214,1.433],[side*.297,1.46],[side*.321,1.397],
      [side*.29,1.365],[side*.223,1.382]],.055),.029,up,'carrier');
    garment(fabric,rowsAt([[1.00,side*.090,.082,.096],[.895,side*.097,.105,.109],
      [.79,side*.103,.098,.104],[.66,side*.104,.082,.09],[.545,side*.104,.071,.079,.006],
      [.497,side*.105,.074,.075,.012],[.445,side*.105,.081,.073,.01],[.349,side*.105,.077,.068],
      [.245,side*.105,.059,.063],[.192,side*.105,.049,.062]],
    [seam(0,leg,75),seam(0,leg,163),rigid(leg),rigid(leg),seam(leg,knee,68),
      seam(leg,knee,126),seam(leg,knee,203),rigid(knee),rigid(knee),seam(knee,knee+1,94)]),
    'trouser',{box:.73,closed:false,detail:(i,j)=>i===5||i===6||i===7&&j<4?'reinforced':null});
    waist(gear,[side*.161,.758],.122,.157,.078,leg,'web',.042);
    thighMark(gear,side,leg,.094);
    panel(armor,face([[side*.053,.548],[side*.151,.553],[side*.184,.49],[side*.149,.407],
      [side*.071,.415],[side*.044,.463]],.073),.053,knee,'pad',.17);
    waist(armor,[side*.105,.349],.125,.138,.061,knee,'reinforced',.033);
  }
  feetAndHands(gear,true,production);
}

function reconnaissance(fabric,gear,armor,production){
  garment(fabric,torso([[.832,0,.168,.105],[.963,0,.157,.103],[1.11,0,.149,.110],
    [1.331,0,.177,.103],[1.466,0,.178,.080],[1.53,0,.082,.062]]),'cloth',
  {sides:14,detail:(i,j)=>i===0&&(j<3||j>10)?'reinforced':null});
  garment(gear,rowsAt([[1.482,0,.083,.064,.002],[1.514,0,.077,.062,.004],
    [1.556,0,.071,.057,.005]],Array(3).fill(rigid(2))),'liner',{sides:14,closed:false});
  // The scout's carrier ends above the jacket hem and leaves the shoulder
  // free. The bias webbing and front map pocket sit on the fabric shell.
  panel(armor,face([[-.121,1.36],[-.059,1.399],[.102,1.387],[.125,1.252],
    [.094,1.158],[-.103,1.184],[-.136,1.277]],.099),.026,2,'carrier',.16);
  panel(gear,face([[-.144,1.478],[-.11,1.499],[.102,1.196],[.071,1.184]],.123),.011,2,'web');
  panel(gear,face([[.103,1.498],[.141,1.47],[.101,1.365],[.069,1.388]],.098),.013,2,'web');
  panel(gear,face([[-.137,1.008],[-.025,1.019],[-.018,.873],[-.151,.86]],.091),.010,0,'reinforced');
  panel(gear,face([[.022,1.002],[.137,1.015],[.154,.872],[.032,.862]],.091),.011,0,'cloth');
  waist(gear,[.065,1.24],.118,.105,.13,2,'liner',.021);
  waist(gear,[-.071,1.372],.112,.043,.130,2,'signal',.009);
  garment(gear,rowsAt([[1.186,-.023,.087,.041,-.139],[1.285,-.020,.090,.043,-.143],
    [1.372,-.015,.073,.034,-.128],[1.435,-.006,.063,.026,-.106]],Array(4).fill(rigid(2))),
  'carrier',{sides:10,detail:i=>i===2?'web':null});
  panel(gear,face([[-.102,1.391],[.065,1.405],[.071,1.352],[-.094,1.34]],-.171),.006,2,'signal',.1,-1);
  garment(gear,rowsAt([[1.711,0,.107,.110,.003],[1.739,0,.116,.116,.003],[1.782,0,.111,.107,-.006],
    [1.807,0,.094,.090,-.011],[1.814,0,.034,.032,-.012]],Array(5).fill(rigid(4))),
    'crown',{sides:14,box:.78,detail:i=>i===0?'web':null});
  panel(gear,[[-.098,1.751,.087],[.098,1.751,.087],[.111,1.741,.137],[.081,1.727,.180],
    [-.081,1.727,.18],[-.111,1.741,.137]],.014,4,'hardware',.13);
  waist(gear,[.025,1.747],.044,.019,.114,4,'signal',.004);
  for(const side of [-1,1]){
    const up=side>0?6:10, elbow=up+1, leg=side>0?13:17, knee=leg+1;
    garment(fabric,rowsAt([[1.474,side*.118,.067,.065],[1.449,side*.180,.065,.068],
      [1.419,side*.23,.065,.064],[1.385,side*.255,.064,.065],
      [1.311,side*.300,.061,.063],[1.25,side*.337,.060,.063],[1.213,side*.355,.051,.052],
      [1.138,side*.384,.048,.053],[1.048,side*.427,.043,.046],[.982,side*.453,.040,.043],[.95,side*.464,.047,.046]],
    [rigid(up-1),seam(up-1,up,102),rigid(up),rigid(up),rigid(up),seam(up,elbow,70),seam(up,elbow,126),seam(up,elbow,224),
      rigid(elbow),rigid(elbow),rigid(elbow)]),'cloth',{sides:12,closed:false,
      detail:i=>i===3?'signal':i===5?'liner':i>=6&&i<=8?'forearm':i===9?'web':null});
    garment(fabric,rowsAt([[.99,side*.087,.079,.088],[.885,side*.097,.085,.096],
      [.783,side*.101,.083,.088],[.664,side*.105,.069,.075],[.545,side*.105,.060,.066,.01],
      [.497,side*.105,.064,.063,.011],[.44,side*.105,.063,.065,.009],[.348,side*.105,.061,.067],
      [.308,side*.105,.053,.057,.003]],
    [seam(0,leg,67),seam(0,leg,147),rigid(leg),rigid(leg),seam(leg,knee,65),seam(leg,knee,126),
      seam(leg,knee,204),rigid(knee),rigid(knee)]),
    'trouser',{sides:12,closed:false,detail:(i,j)=>(i===4||i===5)&&j>=1&&j<=5?'reinforced':null});
    panel(armor,face([[side*.070,.525],[side*.145,.535],[side*.162,.49],[side*.130,.437],
      [side*.078,.443],[side*.061,.483]],.064),.011,knee,'reinforced',.27);
    thighMark(gear,side,leg,.083);
    if(side<0){
      waist(gear,[-.147,.725],.105,.152,.080,leg,'reinforced',.022);
      waist(gear,[-.147,.778],.102,.041,.105,leg,'web',.009);
    }
  }
  feetAndHands(gear,false,production);
}

const types={POSITION:[Float32Array,3,5126,'VEC3'],NORMAL:[Float32Array,3,5126,'VEC3'],
  TEXCOORD_0:[Float32Array,2,5126,'VEC2'],JOINTS_0:[Uint8Array,4,5121,'VEC4'],
  WEIGHTS_0:[Uint8Array,4,5121,'VEC4'],indices:[Uint16Array,1,5123,'SCALAR']};

function retained(asset,primitive,id) {
  const name=asset.doc.materials[primitive.material].name;
  const joints=asset.array(primitive.attributes.JOINTS_0), weights=asset.array(primitive.attributes.WEIGHTS_0);
  const preserveFace=['skin','hair','eye','iris','lips'].includes(name);
  return shells(asset,primitive).flatMap(shell=>{
    const ids=new Set();
    for(const v of new Set(shell.indices))for(let i=v*4;i<v*4+4;i++)if(weights[i])ids.add(joints[i]);
    const fist=[...ids].every(i=>i===8||i===12);
    const boot=[...ids].every(i=>[14,15,16,18,19,20].includes(i))&&shell.lo[1]<.195;
    const grip=ids.size===1&&ids.has(21);
    const goggles=name==='lens'&&ids.has(4)&&id==='rivet'&&shell.lo[1]>=1.70;
    return preserveFace||fist||boot||grip||goggles?shell.indices:[];
  });
}

function build(file,output,id,uniform){
  const bytes=fs.readFileSync(file), expected=uniform?.sha256??sourceHashes[id];
  assert.ok(expected,'Missing R11 source digest');
  assert.equal(createHash('sha256').update(bytes).digest('hex'),expected,'R11 source hash');
  const asset=unpackBytes(bytes), {doc,bin}=asset;
  const views=doc.bufferViews.map(v=>bin.subarray(v.byteOffset??0,(v.byteOffset??0)+v.byteLength));
  views[doc.images[0].bufferView]=paint(id,asset,uniform);
  function emit(name,data) {
    const [Type,width,componentType,type]=types[name], values=Type.from(data);
    const bufferView=views.length, buffer=Buffer.from(values.buffer);
    views.push(buffer);
    doc.bufferViews.push({buffer:0,byteLength:buffer.length,target:name==='indices'?34963:34962});
    const accessor={bufferView,count:values.length/width,componentType,type};
    if(name==='WEIGHTS_0')accessor.normalized=true;
    if(name==='POSITION'){
      accessor.min=[Infinity,Infinity,Infinity];accessor.max=[-Infinity,-Infinity,-Infinity];
      values.forEach((v,i)=>{
        const axis=i%3;
        accessor.min[axis]=Math.min(accessor.min[axis],v);
        accessor.max[axis]=Math.max(accessor.max[axis],v);
      });
    }
    return doc.accessors.push(accessor)-1;
  }
  const model=doc.meshes[0];
  model.primitives=model.primitives.flatMap(primitive=>{
    const list=retained(asset,primitive,id);
    if(!list.length)return [];
    const used=[...new Set(list)], remap=new Map(used.map((source,i)=>[source,i]));
    const attributes=Object.fromEntries(Object.entries(primitive.attributes).map(([name,accessor])=>{
      const source=asset.array(accessor), [,width]=types[name];
      if(name==='TEXCOORD_0'&&uniform?.preservedTiles){
        const material=doc.materials[primitive.material].name;
        const position=asset.array(primitive.attributes.POSITION);
        for(let i=0;i<source.length;i+=2){
          const x=Math.floor(source[i]*4), y=Math.floor(source[i+1]*4);
          const tile=4*y+x;
          const target=material==='skin'||material==='lips'?
            Object.keys(uniform.preservedTiles).find(key=>uniform.preservedTiles[key]===tile):
            Object.hasOwn(uniform.preservedTiles,tile)?(position[i*3/2+1]<.195?10:13):undefined;
          if(target!==undefined){
            source[i]+=(target%4-x)/4;
            source[i+1]+=(Math.floor(target/4)-y)/4;
          }
        }
      }
      const values=used.flatMap(i=>Array.from(source.subarray(i*width,(i+1)*width)));
      return [name,emit(name,values)];
    }));
    return [{...primitive,attributes,indices:emit('indices',list.map(i=>remap.get(i)))}];
  });
  const fabric=new Mesh(), gear=new Mesh(), armor=new Mesh();
  const author=uniform?.author??(id==='rivet'?breacher:reconnaissance);
  author(fabric,gear,armor,!!uniform);
  uniform?.mark?.(gear);
  for(const [mesh,material] of [[fabric,0],[gear,2],[armor,3]]){
    model.primitives.push({mode:4,material,indices:emit('indices',mesh.index),
      attributes:Object.fromEntries(Object.entries(mesh.attributes).map(([name,data])=>[name,emit(name,data)]))});
  }
  assert.ok(model.primitives.length>=12&&model.primitives.length<=doc.materials.length,'runtime primitive limit');
  console.log(JSON.stringify({id,authoredTriangles:(fabric.index.length+gear.index.length+armor.index.length)/3}));
  pack(doc,views,output);
}

module.exports={build,breacher,reconnaissance,garment,panel,waist,face,rowsAt,torso,rigid,seam,sourceHashes};

if(require.main===module){
  const [file,output,id]=process.argv.slice(2);
  assert.ok(file&&output&&id,'Usage: build-two-uniform-proof.cjs R11_OPERATOR.glb PROOF.glb rivet|tarn');
  build(file,output,id);
}
