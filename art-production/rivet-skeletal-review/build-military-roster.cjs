'use strict';

const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {createHash}=require('node:crypto');
const {decodeAtlas,encodePng}=require('../../tools/render-riptide-glb-review.cjs');
const {unpackBytes}=require('./inspect-operator-shells.cjs');
const {build,breacher,reconnaissance,garment,panel,waist,face,rowsAt,torso,rigid,seam,sourceHashes}=require('./build-two-uniform-proof.cjs');

const cobalt=[25,179,235], ember=[240,101,36];
const kits={
  quill:{
    sha256:'6da29514862e19164653f2bd6b472dbb62ff4c8f396f05118e3bbae84af3f0f3',
    dyes:[[110,111,101],[148,146,126],[68,74,73],[87,91,87]],
    layers:[[83,89,83],[154,148,129],[101,105,86],[45,53,55]],
    // High-collar ash-and-lichen shell, with bundled gear in a tall climbing pack.
    jacket:[[.856,.161,.096],[.947,.170,.106],[1.09,.158,.114],[1.315,.192,.111],[1.467,.178,.083],[1.568,.073,.063]],
    cap:[[1.705,.109,.103,.002],[1.741,.120,.113,.009],[1.788,.111,.110,.003],[1.824,.092,.088,-.006],[1.840,.080,.067,-.008]],
    arms:[.063,.069,.068,.059,.056,.059,.052,.045,.044],
    legs:[.071,.092,.085,.077,.072,.067,.068,.061,.059],
    cuffs:[.225,.274,.057,.060], sleeves:'shell', sidePocket:-1,
    vest:[[-.118,1.386],[-.082,1.448],[.068,1.425],[.139,1.362],[.137,1.220],[.078,1.166],[-.107,1.180],[-.143,1.276]],
    pack:[[-.081,1.487],[.053,1.508],[.113,1.447],[.108,1.157],[.061,1.102],[-.092,1.137],[-.111,1.386]],
    load:[[-.061,1.250,.088,.103,.135,'web'],[.070,1.211,.109,.077,.135,'liner']],
    front:.123, back:-.108, packDepth:.120, knees:'wrap', construction:'alpine'
  },
  vesper:{
    sha256:'45d80a3636d1014ee032621c9c01c979f2998957c18bc73d4b50098c663e5515',
    dyes:[[44,52,49],[67,76,71],[32,38,35],[52,62,57]],
    layers:[[38,43,44],[70,76,74],[64,70,68],[29,35,36]],
    jacket:[[.947,.170,.099],[1.018,.160,.103],[1.122,.156,.109],[1.302,.178,.110],[1.470,.179,.091],[1.534,.078,.065]],
    cap:[[1.704,.108,.109,.009],[1.738,.112,.118,.003],[1.784,.102,.108,-.003],[1.817,.091,.078,-.007],[1.829,.050,.058,-.012]],
    arms:[.066,.069,.062,.059,.055,.051,.051,.043,.042],
    legs:[.070,.084,.082,.067,.061,.061,.060,.052,.052],
    cuffs:[.218,.303,.054,.061], sleeves:'soft', sidePocket:1,
    vest:[[-.151,1.432],[.140,1.432],[.161,1.338],[.133,1.204],[-.108,1.176],[-.151,1.219]],
    pack:[[-.121,1.370],[.075,1.425],[.119,1.364],[.091,1.189],[-.093,1.168],[-.122,1.212]],
    load:[[-.053,1.247,.186,.087,.133,'liner'],[.099,1.299,.048,.133,.130,'web']],
    front:.119, back:-.111, packDepth:.068, knees:'inset', construction:'night'
  },
  cinder:{
    sha256:'4c7ad66e63031ea5133000e93a95a48712c70de98e18881f7b04fd0ad77c30df',
    dyes:[[156,132,94],[192,166,115],[120,96,71],[173,147,106]],
    layers:[[139,120,87],[188,169,126],[141,126,99],[75,66,54]],
    jacket:[[.878,.173,.105],[.964,.181,.109],[1.085,.176,.120],[1.32,.196,.119],[1.475,.198,.102],[1.548,.085,.063]],
    cap:[[1.704,.113,.112,.003],[1.744,.124,.124,.007],[1.782,.119,.116,.012],[1.815,.104,.091,.007],[1.842,.063,.059,0]],
    arms:[.074,.078,.074,.067,.062,.061,.060,.050,.046],
    legs:[.082,.097,.096,.086,.074,.074,.069,.064,.060],
    cuffs:[.208,.278,.058,.067], sleeves:'shell', sidePocket:1,
    vest:[[-.174,1.385],[-.120,1.438],[.109,1.438],[.167,1.378],[.150,1.155],[.088,1.111],[-.120,1.112],[-.161,1.173]],
    pack:[[-.140,1.388],[.138,1.367],[.157,1.291],[.124,1.192],[-.130,1.190],[-.158,1.241]],
    load:[[-.107,1.212,.081,.159,.153,'liner'],[0,1.206,.082,.171,.154,'liner'],[.107,1.219,.081,.155,.153,'liner']],
    front:.137, back:-.114, packDepth:.096, knees:'shield', construction:'desert'
  },
  moss:{
    sha256:'c7d73648276c6361907a8d942540d2685037d3b2e06232fced28dd4cda964ae9',
    dyes:[[70,78,48],[112,106,68],[47,57,39],[94,82,52]],
    layers:[[73,79,48],[122,111,68],[104,90,60],[44,53,38]],
    jacket:[[.818,.173,.108],[.931,.173,.104],[1.10,.155,.116],[1.329,.181,.110],[1.453,.179,.089],[1.527,.083,.060]],
    cap:[[1.702,.128,.129,-.003],[1.724,.116,.116,.005],[1.770,.111,.108,.008],[1.807,.092,.093,.003],[1.823,.067,.067,-.004]],
    arms:[.071,.072,.070,.061,.060,.057,.057,.046,.044],
    legs:[.082,.092,.079,.075,.069,.067,.067,.064,.062],
    cuffs:[.224,.317,.065,.071], sleeves:'soft', sidePocket:-1,
    vest:[[-.163,1.304],[-.141,1.401],[-.089,1.390],[-.033,1.275],[.074,1.366],[.142,1.343],[.160,1.137],[-.159,1.093]],
    pack:[[-.140,1.381],[.078,1.409],[.151,1.340],[.139,1.139],[-.082,1.115],[-.150,1.196]],
    load:[[-.094,1.172,.090,.112,.140,'carrier'],[.048,1.201,.154,.118,.143,'liner']],
    front:.121, back:-.108, packDepth:.109, knees:'wrap', construction:'jungle'
  },
  brick:{
    sha256:'d1103a66f4b6595036b389b998af5638b5cf9c2d5b4b8f8b04cb3eb3c8a45a47',
    dyes:[[80,77,69],[111,103,88],[54,55,50],[99,87,74]],
    layers:[[73,70,62],[129,121,104],[89,83,69],[51,47,43]],
    jacket:[[.879,.185,.126],[.958,.198,.123],[1.09,.190,.128],[1.342,.209,.134],[1.476,.210,.103],[1.551,.095,.069]],
    cap:[[1.697,.121,.116,.001],[1.733,.124,.122,.003],[1.773,.122,.121,-.002],[1.814,.106,.092,-.007],[1.850,.076,.072,-.008]],
    arms:[.081,.090,.083,.073,.068,.068,.066,.055,.048],
    legs:[.088,.106,.100,.089,.081,.079,.078,.071,.065],
    cuffs:[.205,.321,.066,.074], sleeves:'heavy', sidePocket:1,
    vest:[[-.181,1.431],[.177,1.431],[.199,1.370],[.174,1.090],[.094,1.033],[-.101,1.033],[-.182,1.105],[-.202,1.348]],
    pack:[[-.159,1.430],[.156,1.432],[.185,1.331],[.160,1.150],[-.167,1.151],[-.180,1.309]],
    load:[[-.112,1.166,.101,.098,.169,'web'],[0,1.149,.120,.095,.179,'liner'],[.118,1.172,.095,.099,.169,'web']],
    front:.139, back:-.119, packDepth:.125, knees:'shield', construction:'heavy'
  },
  dune:{
    sha256:'be97a180b52ee84f035fff601f91e63d69ca839d0305443a2a46ab03cda91166',
    dyes:[[125,112,89],[168,151,116],[86,83,69],[141,129,104]],
    layers:[[105,96,75],[164,149,112],[111,101,80],[64,61,50]],
    jacket:[[.858,.167,.096],[.947,.162,.103],[1.09,.149,.106],[1.325,.172,.106],[1.461,.169,.083],[1.523,.074,.061]],
    cap:[[1.696,.128,.132,-.002],[1.732,.116,.116,.008],[1.766,.111,.113,.006],[1.803,.094,.093,-.002],[1.820,.068,.067,-.006]],
    arms:[.065,.066,.062,.057,.054,.055,.051,.046,.042],
    legs:[.077,.087,.088,.069,.061,.064,.064,.061,.057],
    cuffs:[.233,.294,.058,.064], sleeves:'soft', sidePocket:1,
    vest:[[-.117,1.351],[-.083,1.390],[.048,1.395],[.091,1.348],[.125,1.154],[.064,1.113],[-.120,1.141],[-.136,1.250]],
    pack:[[-.066,1.346],[.091,1.359],[.114,1.297],[.075,1.151],[-.054,1.154],[-.096,1.221]],
    load:[[-.078,1.232,.106,.141,.129,'liner'],[.067,1.199,.104,.103,.133,'web']],
    front:.120, back:-.107, packDepth:.068, knees:'inset', construction:'arid'
  }
};

function pattern(k,u,v){
  const [base,light,dark,middle]=k.dyes, style=k.construction;
  if(style==='alpine'){
    const rock=Math.sin(23*u+16*v+1.8*Math.sin(v*17))+.8*Math.cos(17*u-12*v);
    return rock>.97?light:rock<-.72?dark:base;
  }
  if(style==='night'){
    const seam=Math.abs(u-(.19+v*.52));
    return seam<.09?middle:seam<.10?dark:Math.sin(24*v+4*u)>.91?light:base;
  }
  if(style==='desert'){
    const dune=Math.cos(22*v+4*Math.sin(u*7))+.44*Math.sin(30*u+11*v);
    return dune>.66?light:dune<-.87?dark:base;
  }
  if(style==='jungle'){
    const frond=Math.sin(29*(u-.61*v)+Math.sin(v*15)*2.8)+.67*Math.cos(19*v+7*u);
    return frond>.91?light:frond<-.55?dark:middle;
  }
  if(style==='heavy'){
    const slabs=Math.floor(u*5+v*2)*13+Math.floor(v*8)*7;
    return slabs%9<2?dark:slabs%9<5?middle:base;
  }
  const grit=Math.cos(25*u+12*v)+.73*Math.sin(31*v-7*u);
  return grit>.98?middle:grit<-.98?dark:base;
}

function rectangle(mesh,x,y,w,h,z,bone,tile,depth,direction=1){
  panel(mesh,face([[x-w/2,y-h/2],[x+w/2,y-h/2],[x+w/2,y+h/2],[x-w/2,y+h/2]],z),
    depth,bone,tile,.1,direction);
}

function badges(mesh,front,rear,width=.211){
  rectangle(mesh,0,1.421,width,.057,front,2,'signal',.005);
  rectangle(mesh,0,1.311,width*1.19,.078,rear,2,'signal',.006,-1);
}

function headgear(mesh,k){
  const style=k.construction, soft=style==='jungle'||style==='arid';
  garment(mesh,rowsAt(k.cap.map(([y,w,d,z])=>[y,0,w,d,z]),Array(5).fill(rigid(4))),
    'crown',{sides:14,box:soft?.89:.68,detail:i=>i===0?'web':null});
  if(style==='jungle'){
    garment(mesh,rowsAt([[1.695,0,.148,.148],[1.704,0,.154,.153],[1.725,0,.113,.119]],
      Array(3).fill(rigid(4))),'liner',{sides:14});
  }else if(style==='arid'){
    panel(mesh,[[-.102,1.733,.092],[.105,1.733,.092],[.116,1.710,.154],
      [.070,1.696,.192],[-.078,1.700,.170],[-.112,1.714,.132]],.014,4,'liner');
    panel(mesh,face([[-.119,1.735],[.113,1.734],[.106,1.658],[.060,1.606],[-.101,1.627]],-.100),
      .027,4,'web',.08,-1);
  }else if(style==='night'){
    // Flat helmet skirt and a centered optic bracket above the brow.
    waist(mesh,[0,1.731],.132,.045,.110,4,'hardware',.026);
    for(const side of [-1,1])waist(mesh,[side*.102,1.697],.041,.066,.037,4,'hardware',.036);
  }else if(style==='alpine'){
    panel(mesh,face([[-.113,1.755],[.105,1.755],[.092,1.704],[-.092,1.704]],.108),.029,4,'web');
    for(const side of [-1,1])waist(mesh,[side*.099,1.689],.047,.089,-.022,4,'liner',.029);
  }else {
    waist(mesh,[0,1.743],style==='heavy'?.225:.181,.061,.115,4,style==='heavy'?'hardware':'web',.032);
  }
}

function fieldUniform(fabric,gear,armor,k){
  const style=k.construction;
  const local=(outline,z,bone,tile,depth,dir=1)=>panel(armor,face(outline,z),depth,bone,tile,.12,dir);
  garment(fabric,torso(k.jacket.map(([y,w,d])=>[y,0,w,d])),'cloth',
    {box:style==='heavy'?.65:.86,sides:14,detail:(i,j)=>i===0?'reinforced':i===3&&j>9?'liner':null});
  local(k.vest,k.front,2,'carrier',style==='heavy'?.054:.031);
  local(k.pack,k.back,2,'carrier',k.packDepth,-1);
  for(const [x,y,w,h,z,tile] of k.load)waist(gear,[x,y],w,h,z,2,tile,.030);
  const sign=k.sidePocket;
  if(style==='alpine'){
    // Two compression straps on an offset, tall climbing pack.
    for(const y of [1.205,1.392])rectangle(gear,0,y,.169,.024,-.227,2,'web',.013,-1);
    local([[-.079,1.546],[.067,1.536],[.108,1.462],[-.109,1.448]],-.097,2,'liner',.081,-1);
  }else if(style==='night'){
    local([[-.105,1.342],[.096,1.392],[.095,1.369],[-.099,1.322]],-.177,2,'hardware',.012,-1);
    rectangle(gear,.070,1.203,.085,.060,-.169,2,'web',.016,-1);
  }else if(style==='desert'){
    rectangle(gear,0,1.254,.275,.083,-.198,2,'liner',.027,-1);
    rectangle(gear,0,1.365,.254,.040,-.200,2,'web',.017,-1);
  }else if(style==='jungle'){
    local([[-.142,1.400],[.134,1.418],[.151,1.365],[.093,1.304],[-.109,1.315]],-.202,2,'liner',.024,-1);
    local([[-.143,1.451],[-.107,1.493],[.131,1.161],[.098,1.142]],.150,2,'web',.015);
  }else if(style==='heavy'){
    for(const y of [1.368,1.271,1.179])waist(armor,[0,y],.350,.067,.170,2,'pad',.034);
    rectangle(gear,0,1.190,.291,.079,-.218,2,'hardware',.040,-1);
  }else {
    rectangle(gear,.017,1.161,.190,.056,-.162,2,'web',.026,-1);
    local([[-.133,1.456],[-.107,1.476],[.113,1.181],[.085,1.172]],.149,2,'web',.010);
  }
  headgear(gear,k);
  const badgeRear=style==='jungle'?-.235:k.back-k.packDepth-.011;
  badges(gear,k.front+(style==='heavy'?.071:.044),badgeRear,style==='heavy'?.250:.203);
  for(const side of [-1,1]){
    const up=side>0?6:10, elbow=up+1, leg=side>0?13:17, knee=leg+1;
    const x=[.136,.193,.233,.275,.324,.365,.399,.437,.465];
    const y=[1.486,1.454,1.409,1.345,1.275,1.192,1.110,1.032,.949];
    const w=[rigid(up-1),seam(up-1,up,147),rigid(up),rigid(up),seam(up,elbow,45),seam(up,elbow,128),seam(up,elbow,224),rigid(elbow),rigid(elbow)];
    garment(fabric,rowsAt(k.arms.map((r,i)=>[y[i],side*x[i],r,r*.97]),w),'cloth',
      {box:k.sleeves==='heavy'?.69:.91,closed:false,detail:i=>i===2?'signal':i>=6&&k.sleeves==='soft'?'liner':i===5?'reinforced':null});
    if(style==='heavy'||style==='desert'){
      local([[side*.167,1.503],[side*.239,1.575],[side*.321,1.541],[side*.334,1.488],
        [side*.292,1.404],[side*.224,1.429]],.05,up-1,'pad',style==='heavy'?.049:.027);
      local([[side*.204,1.536],[side*.303,1.529],[side*.313,1.488],[side*.213,1.481]],
        style==='heavy'?.099:.083,up-1,'signal',.007);
    }
    const [ankle,top,width,depth]=k.cuffs;
    const rows=[[.997,.088],[.891,.097],[.785,.102],[.654,.104],[.545,.105],[.505,.105],
      [.440,.105],[.348,.105],[top-.011,.105]];
    const weights=[seam(0,leg,72),seam(0,leg,166),rigid(leg),rigid(leg),seam(leg,knee,68),
      seam(leg,knee,128),seam(leg,knee,205),rigid(knee),rigid(knee)];
    garment(fabric,rowsAt(rows.map(([height,center],i)=>[height,side*center,
      i===8?width*.90:k.legs[i],(i===8?depth*.89:k.legs[i]*1.04),i===5?.011:0]),weights),
      'trouser',{sides:12,box:k.knees==='shield'?.70:.88,closed:false,detail:i=>i===4||i===5?'reinforced':null});
    // R7's retained footwear is already shin-bound at .19 m.
    garment(gear,rowsAt([[.191,side*.105,width*.88,depth*.91],[ankle,side*.105,width,depth],
      [top,side*.105,width,depth]],Array(3).fill(rigid(knee))),
      'boot',{sides:10,closed:false,detail:i=>i===1?'web':'boot'});
    const shield=k.knees==='shield', padX=shield?.066:.046, padY=shield?.073:.049;
    local([[side*(.105-padX),.503+padY*.58],[side*(.105-padX*.70),.503+padY],
      [side*(.105+padX*.67),.503+padY],[side*(.105+padX),.503+.010],
      [side*(.105+padX*.67),.503-padY],[side*(.105-padX*.71),.503-padY]],
      k.legs[5]*1.04+.010,knee,shield?'pad':'web',shield?.041:k.knees==='inset'?.014:.020);
    if(side===sign||style==='heavy')waist(gear,[side*.151,.749],style==='heavy'?.125:.096,
      style==='alpine'?.183:.135,k.legs[2]*.91,leg,'liner',.027);
  }
}

function uniformProfile(id,k){
  const signal=['quill','vesper'].includes(id)?cobalt:ember;
  const [carrier,liner,web,dark]=k.layers;
  return {...k,palette:[k.dyes[0],k.dyes[3],liner,k.dyes[0],carrier,liner,web,signal,
    liner,dark,dark,web,k.dyes[3],dark,dark,null],
    ...(id==='vesper'?{preservedTiles:{8:11,9:12}}:{}),
    pattern:(u,v)=>pattern(k,u,v),author:(f,g,a)=>fieldUniform(f,g,a,k)};
}

const native={
  riptide:{sha256:'bf0c286bb68a0b2fe67ecc7492a27fa0145cd1690c3c4830518e7b7178a257cd',
    dyes:[[44,55,56],[61,74,73],[80,91,88],[54,65,65]],team:cobalt},
  ashfall:{sha256:'af56fabf9a38b88acd0d93a337bd90d316e2689757ee9218ffda90ea60d97402',
    dyes:[[75,72,62],[52,48,42],[99,90,71],[42,42,38]],team:ember}
};

function nativeMarkers(asset,id){
  const primitive=asset.doc.meshes[0].primitives[0];
  const channels={...primitive.attributes,indices:primitive.indices};
  const original=Object.fromEntries(Object.entries(channels).map(([key,index])=>[key,asset.array(index)]));
  const {POSITION:p}=original, {indices}=original;
  const marks={POSITION:[],NORMAL:[],TEXCOORD_0:[],indices:[]};
  function surface(x,y,direction){
    let best=-Infinity;
    for(let i=0;i<indices.length;i+=3){
      const [a,b,c]=indices.subarray(i,i+3).map(index=>3*index);
      const ax=p[a]-p[c], ay=p[a+1]-p[c+1], bx=p[b]-p[c], by=p[b+1]-p[c+1];
      const determinant=ax*by-ay*bx;
      if(Math.abs(determinant)<1e-9)continue;
      const u=((x-p[c])*by-(y-p[c+1])*bx)/determinant;
      const v=(ax*(y-p[c+1])-ay*(x-p[c]))/determinant;
      if(Math.min(u,v,1-u-v)<-1e-7)continue;
      best=Math.max(best,direction*(p[c+2]+u*(p[a+2]-p[c+2])+v*(p[b+2]-p[c+2])));
    }
    assert.ok(best>.10,'no carrier surface under faction marker');
    return (best+.004)*direction;
  }
  for(const [direction,centerY,width,height] of [[-1,id==='ashfall'?1.364:1.386,.148,.043],[1,1.306,.169,.060]]){
    const first=p.length/3+marks.POSITION.length/3, columns=5, rows=4;
    for(let j=0;j<rows;j++)for(let i=0;i<columns;i++){
      const u=i/(columns-1), v=j/(rows-1), x=(u-.5)*width, y=centerY+(v-.5)*height;
      marks.POSITION.push(x,y,surface(x,y,direction));
      marks.NORMAL.push(0,0,direction);
      marks.TEXCOORD_0.push((234+19*u)/256,(113+12*(1-v))/128);
    }
    for(let j=0;j<rows-1;j++)for(let i=0;i<columns-1;i++){
      const a=first+j*columns+i,b=a+1,c=a+columns,d=c+1;
      marks.indices.push(...(direction>0?[a,b,c,b,d,c]:[a,c,b,b,c,d]));
    }
  }
  const replacements=new Map();
  for(const [key,index] of Object.entries(channels)){
    const a=asset.doc.accessors[index], old=original[key], next=new old.constructor(old.length+marks[key].length);
    next.set(old);
    next.set(marks[key],old.length);
    a.count=next.length/(key==='indices'?1:key==='TEXCOORD_0'?2:3);
    if(a.min&&a.max)for(const [i,v] of marks[key].entries()){
      const axis=i%a.min.length;
      a.min[axis]=Math.min(a.min[axis],v);
      a.max[axis]=Math.max(a.max[axis],v);
    }
    replacements.set(a.bufferView,Buffer.from(next.buffer));
  }
  return replacements;
}

function updateNative(bytes,k,id){
  assert.equal(createHash('sha256').update(bytes).digest('hex'),k.sha256);
  const asset=unpackBytes(bytes), {doc,bin}=asset, imageIndex=doc.images[0].bufferView, view=doc.bufferViews[imageIndex];
  const source=bin.subarray(view.byteOffset,view.byteOffset+view.byteLength);
  const {pixels,bpp}=decodeAtlas({bytes:source,width:256,height:128});
  const rgb=Buffer.alloc(256*128*3);
  for(let y=0;y<128;y++)for(let x=0;x<256;x++){
    const i=y*256+x, old=Array.from(pixels.subarray(i*bpp,i*bpp+3));
    let color=old;
    if(x>=232&&y>=112){
      assert.ok(old.every(v=>v===0),id+' badge UV region overlaps authored paint');
      const border=x<234||x>253||y<113||y>125;
      color=k.team.map(c=>border?c*.56:y>=119&&y<=120?c*.61+99:c);
    }else if(y<64){
      const block=Math.floor(x/64), u=Math.floor((x%64)/3), v=Math.floor(y/3);
      const waves=id==='riptide'?Math.sin(u*.81+v*.29+1.9*Math.sin(v*.51))+.57*Math.cos(v*.94-u*.36):
        Math.sin(u*.50-v*.74)+.62*Math.cos(u*.76+v*.61);
      const tone=waves>.78?1.19:waves<-.63?.75:1;
      color=k.dyes[block].map(c=>c*tone);
    }else{
      const [r,g,b]=old, signal=id==='riptide'?
        g>100&&b>130&&g-r>50&&b>r+88:r>152&&r>1.8*g&&g>1.35*b;
      if(signal)color=k.team.map((c,j)=>c*.74+old[j]*.26);
    }
    rgb.set(color.map(Math.round),i*3);
  }
  const image=encodePng(256,128,rgb);
  const replacements=nativeMarkers(asset,id);
  replacements.set(imageIndex,image);
  // Append fitted badges to the existing opaque carrier primitive.
  let size=0;
  const chunks=doc.bufferViews.map((v,i)=>{
    const data=replacements.get(i)??bin.subarray(v.byteOffset,v.byteOffset+v.byteLength);
    const padded=Buffer.alloc((data.length+3)&~3);
    data.copy(padded);
    Object.assign(v,{byteOffset:size,byteLength:data.length});
    size+=padded.length;
    return padded;
  });
  doc.buffers[0].byteLength=size;
  const json=Buffer.from(JSON.stringify(doc)), padded=Buffer.alloc((json.length+3)&~3,32);
  json.copy(padded);
  const head=Buffer.alloc(20), binHead=Buffer.alloc(8);
  head.write('glTF');head.writeUInt32LE(2,4);head.writeUInt32LE(28+padded.length+size,8);
  head.writeUInt32LE(padded.length,12);head.write('JSON',16);
  binHead.writeUInt32LE(size,0);binHead.write('BIN\0',4);
  return Buffer.concat([head,padded,binHead,...chunks]);
}

function main(source,dest){
  assert.ok(source&&dest,'Usage: build-military-roster.cjs R11_ASSET_DIRECTORY NEW_OUTPUT_DIRECTORY');
  fs.mkdirSync(dest);
  for(const [id,k] of Object.entries(kits))build(path.join(source,'operators',id+'.glb'),
    path.join(dest,id+'.glb'),id,uniformProfile(id,k));
  for(const [id,author] of Object.entries({rivet:breacher,tarn:reconnaissance})){
    const [front,rear]=id==='rivet'?[.196,-.204]:[.144,-.183];
    build(path.join(source,'operators',id+'.glb'),path.join(dest,id+'.glb'),id,{
      sha256:sourceHashes[id],author,mark:mesh=>badges(mesh,front,rear,.211)
    });
  }
  for(const id of Object.keys(native)){
    const file=id+'-stylized.glb';
    fs.writeFileSync(path.join(dest,file),buildNativeUniform(fs.readFileSync(path.join(source,file)),id),{flag:'wx'});
  }
}

if(require.main===module)main(...process.argv.slice(2));

function buildNativeUniform(bytes,id){
  assert.ok(Object.hasOwn(native,id),'Unknown native operator');
  return updateNative(bytes,native[id],id);
}

module.exports={buildNativeUniform};
