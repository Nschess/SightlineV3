'use strict';

// Ashfall's construction is independent of Riptide's parts. Dimensions are
// world metres. Retain stock Ashfall's shoulder, elbow, wrist and hip frames.
const cloth='#594b40', seam='#3e322b', ash='#706050', darkCloth='#302925';
const ink='#252629', steel='#45484b', edge='#70695f', clay='#70422e', signal='#d26432';
const skin='#93664c', shade='#754f40';
const canvas='#91704b', shadowCanvas='#795d40', lightCanvas='#a4855e';
const shellBrown='#504036', shellLight='#675142', shellDark='#3a302b';
const fabricBlack='#262725', fabricLight='#30312e', dullOrange='#a14d27', carrierFace='#41403a';
const clothDyes=[cloth,seam,ash,darkCloth];
function fieldClothDye(px,py){
  const x=Math.floor(px/2), y=Math.floor(py/3);
  const dye=Math.sin(x*.41+y*.74)+.58*Math.cos(x*.91-y*.3)+.38*Math.sin(y*.96-x*.16);
  const thread=(px+py*3)%7===0?.033:0;
  return (dye>.79?1.16:dye>.03?1.04:dye>-.83?.91:.80)+thread;
}
function equipmentDye(color, px, py){
  if(![steel,edge,ink,'#3b3a37','#4d4a45','#666562',fabricLight].includes(color))return 1;
  const wear=(px===2||px===5)&&py>=3&&py<=4;
  return (wear?1.10:.97)+(px===py?.036:0)-(py===5?.035:0);
}
const fibre=(x,y)=>((x+y)%3===0?1.023:.991)+.012*Math.sin((x-y)*1.8);
const surfaces={
  [fabricBlack]:{project:p=>[.5+p[0]/.19,(1.718-p[1])/.15],dye:(x,y)=>fibre(x,y)*(.96+.055*Math.sin(.43*x+.80*y))},
  [canvas]:{project:(p,axis)=>[.5+p[axis===0?2:0]/.29,(1.626-p[1])/.24],dye:(x,y)=>fibre(x,y)*(.97+.035*Math.sin(.38*y+.55*x))},
  [shellBrown]:{project:(p,axis)=>[.5+p[axis===0?2:0]/.24,axis===1?.5+p[2]/.24:(1.863-p[1])/.23],
    dye:(x,y)=>.99+.026*Math.sin(x*.62+y*.36)+.022*Math.cos(y*1.9-x*.55)},
  [carrierFace]:{project:p=>[.5+p[0]/.35,(1.432-p[1])/.24],
    dye:(x,y)=>.97+(x===4||x===27?.075:0)+.025*Math.sin(x*1.6+y*.57)}
};
const add=(a,b)=>a.map((n,i)=>n+b[i]);
const sub=(a,b)=>a.map((n,i)=>n-b[i]);
const mul=(a,k)=>a.map(n=>n*k);
const dot=(a,b)=>a.reduce((sum,n,i)=>sum+n*b[i],0);
const cross=([a,b,c],[x,y,z])=>[b*z-c*y,c*x-a*z,a*y-b*x];
const unit=a=>mul(a,1/Math.hypot(...a));
const mix=(a,b,t)=>add(a,mul(sub(b,a),t));
const average=points=>points.reduce((a,b)=>add(a,mul(b,1/points.length)),[0,0,0]);
const sp=(v,p)=>Math.sign(v)*Math.abs(v)**p;
const front=[0,0,-1], rear=[0,0,1];

function skinRings(mesh,rings,centers,paint,{cap=true}={}){
  const n=rings[0].length;
  for(let i=0;i<rings.length-1;i++)for(let j=0;j<n;j++){
    const k=(j+1)%n, face=[rings[i][j],rings[i][k],rings[i+1][k],rings[i+1][j]];
    mesh.poly(face,paint(i,j),sub(average(face),mix(centers[i],centers[i+1],.5)));
  }
  if(cap){
    for(const end of [0,rings.length-1]){
      const other=end===0?1:end-1, outward=sub(centers[end],centers[other]);
      for(let j=0;j<n;j++) mesh.tri(centers[end],rings[end][j],rings[end][(j+1)%n],paint(Math.max(0,end-1),j),outward);
    }
  }
}
function envelope(mesh,sections,n,paint,power=.78){
  const centers=sections.map(([y,x,z])=>[x,y,z]);
  const rings=sections.map(([y,x,z,rx,rz,fold=0],i)=>Array.from({length:n},(_,j)=>{
    const a=2*Math.PI*j/n, ridge=1+fold*Math.cos(3*a+i*.85);
    return [x+rx*sp(Math.sin(a),power)*ridge,y,z-rz*sp(Math.cos(a),power)*ridge];
  }));
  skinRings(mesh,rings,centers,paint);
  return rings;
}
function sleeve(mesh,centers,axes,count,lateral,paint){
  const rings=centers.map((c,i)=>{
    const axis=unit(sub(centers[Math.min(i+1,centers.length-1)],centers[Math.max(0,i-1)]));
    const x=unit(sub(lateral,mul(axis,dot(lateral,axis)))), y=unit(cross(axis,x));
    return Array.from({length:count},(_,j)=>{
      const angle=j/count*Math.PI*2, fold=axes[i][2]??0, irregular=1+fold*Math.cos(angle*3+i*.6);
      return add(c,add(mul(x,axes[i][0]*sp(Math.cos(angle),.83)*irregular),mul(y,axes[i][1]*sp(Math.sin(angle),.83)*irregular)));
    });
  });
  skinRings(mesh,rings,centers,paint);
  return rings;
}
function plate(mesh,outline,normal,thickness,color,lip=edge,domed=0){
  const center=average(outline), faceCenter=add(center,mul(normal,thickness+domed));
  const inset=outline.map(p=>add(mix(p,center,.16),mul(normal,thickness)));
  for(let i=0;i<outline.length;i++){
    const j=(i+1)%outline.length;
    const outward=add(normal,unit(sub(mix(outline[i],outline[j],.5),center)));
    mesh.poly([outline[i],outline[j],inset[j],inset[i]],lip,outward);
    mesh.tri(faceCenter,inset[i],inset[j],color,normal);
  }
}
function tailoredCloth(i,j){return (j===3||j===8)?seam:(i+j)%5===0?ash:cloth;}

function gatheredCowl(body){
  // Three sloped folds sag between the higher side gathers. The radius
  // changes through each crease, so the shadows come from the drape.
  const courses=[
    [1.438,.106,.105,.040],[1.450,.124,.126,.043],[1.472,.128,.137,.047],
    [1.484,.122,.133,.052],[1.496,.111,.120,.055],[1.512,.116,.136,.055],
    [1.526,.113,.130,.052],[1.540,.101,.110,.049],[1.554,.103,.119,.047],
    [1.571,.095,.105,.041],[1.585,.089,.093,.036],[1.598,.082,.084,.032],
    [1.600,.072,.073,.031],[1.589,.068,.069,.022]
  ];
  const rings=courses.map(([y,rx,rz,sag],row)=>Array.from({length:26},(_,j)=>{
    const a=j*Math.PI/13, s=Math.sin(a), c=Math.cos(a), f=Math.max(0,c);
    const gather=Math.sin(3*a-row*.25)*(.002+.0025*Math.abs(s));
    const slope=.011*s*(.35+.65*f)*(1-row/courses.length);
    const pleat=(row===5||row===8?.005:0)*Math.sin(a+.66)**2;
    return [(rx+gather)*s,y-sag*f**1.55+slope+gather,-.013-(rz+pleat+gather)*c];
  }));
  skinRings(body,rings,courses.map(([y])=>[0,y,-.013]),
    (row,j)=>row===12?shadowCanvas:row===2&&j>8&&j<15?lightCanvas:canvas,{cap:false});
}

function jacket(body){
  envelope(body,[
    [.765,0,.01,.182,.111],[.83,0,.009,.213,.125],[.90,0,.008,.222,.126],
    [.964,0,.014,.218,.114],[1.018,0,.016,.204,.106,.015],[1.064,0,.012,.194,.106,.035],
    [1.125,0,.011,.203,.114,.022],[1.20,0,.016,.218,.124],[1.27,0,.018,.230,.13],
    [1.36,0,.023,.235,.130],[1.428,0,.011,.245,.115],[1.463,0,.007,.232,.093],
    [1.493,0,0,.175,.073],[1.514,0,-.007,.105,.067]
  ],14,tailoredCloth);
  envelope(body,[[1.48,0,0,.086,.069],[1.527,0,-.005,.069,.063],
    [1.563,0,-.009,.062,.060],[1.605,0,-.01,.065,.060]],12,()=>skin,1);
  gatheredCowl(body);

  // The angled front shell sits on a wraparound carrier. Two courses on the
  // lower ribs make room for hip movement without a huge rigid abdominal slab.
  envelope(body,[
    [1.045,0,.014,.192,.116],[1.071,0,.013,.205,.123],[1.17,0,.019,.226,.137],
    [1.28,0,.018,.239,.142],[1.377,0,.021,.234,.142],[1.421,0,.012,.216,.122],
    [1.454,0,.006,.181,.101]],12,(i,j)=>j<3||j>9?darkCloth:i===5?seam:ink);
  plate(body,[[-.164,1.218,-.134],[.166,1.222,-.134],[.197,1.276,-.126],
    [.194,1.365,-.121],[.145,1.425,-.112],[.080,1.435,-.111],
    [-.086,1.437,-.111],[-.147,1.421,-.112],[-.197,1.362,-.121],[-.198,1.276,-.126]],
    front,.039,'#383737',ink,.009);
  plate(body,[[-.137,1.270,-.162],[.133,1.270,-.161],[.158,1.328,-.153],
    [.121,1.387,-.145],[.079,1.402,-.144],[-.091,1.402,-.145],
    [-.130,1.387,-.145],[-.163,1.328,-.153]],front,.029,carrierFace,'#58534c',.009);
  plate(body,[[-.153,1.207,-.153],[.154,1.208,-.155],[.161,1.235,-.153],[-.157,1.235,-.153]],front,.014,ink,edge);
  for(const side of [-1,1]){
    plate(body,[[side*.124,1.383,-.119],[side*.193,1.397,-.106],[side*.180,1.488,.008],
      [side*.143,1.503,.012],[side*.112,1.454,-.066]],[side*.15,.58,-.8],.012,darkCloth,seam);
    plate(body,[[side*.112,1.360,-.146],[side*.150,1.361,-.142],[side*.174,1.437,-.113],
      [side*.167,1.460,-.102],[side*.141,1.465,-.104]],[side*.06,.28,-.96],.012,'#47433d',ink);
    for(let buckle=0;buckle<3;buckle++){
      const y=1.381+buckle*.022,x=side*(.130+buckle*.007),z=-.159+buckle*.008;
      plate(body,[[x-.018,y,z],[x+.018,y,z],[x+.018,y+.009,z+.003],[x-.018,y+.009,z+.003]],
        front,.003,buckle===1?ink:'#62594c',ink);
    }
    plate(body,[[side*.214,1.375,-.016],[side*.212,1.381,.032],[side*.235,1.214,.083],
      [side*.236,1.191,-.065]],[side,0,0],.012,steel,ink);
  }
  plate(body,[[.046,1.358,-.184],[.101,1.358,-.175],[.101,1.370,-.175],[.046,1.370,-.184]],
    front,.005,signal,clay);
  for(const y of [1.290,1.315,1.340]){
    for(const x of [-.101,-.032,.037]){
      plate(body,[[x,y,-.183],[x+.040,y,-.183],[x+.037,y+.006,-.183],[x+.003,y+.006,-.183]],
        front,.005,ink,'#45433d');
    }
  }
  for(const [i,x] of [-.118,0,.118].entries()){
    envelope(body,[[1.025,x,-.135,.040,.032],[1.046,x,-.153,.046,.042],
      [1.098,x,-.154,.048,.043],[1.131,x,-.152,.047,.042],[1.155,x,-.151,.047,.040],[1.173,x,-.142,.041,.034]],
      8,(j,k)=>j===3?'#55534c':k<2||k>5?'#3c3b38':darkCloth,.43);
    plate(body,[[x-.033,1.135,-.193],[x+.033,1.135,-.193],[x+.037,1.163,-.187],
      [x+.024,1.174,-.180],[x-.031,1.171,-.185]],front,.006,steel,ink);
    const tab=x+(i===1?-.012:.014);
    plate(body,[[tab-.006,1.113,-.195],[tab+.005,1.113,-.195],[tab+.005,1.140,-.200],
      [tab-.006,1.140,-.200]],front,.003,i===1?dullOrange:signal,clay);
    plate(body,[[x-.031,1.039,-.174],[x+.030,1.039,-.174],[x+.033,1.055,-.187],
      [x-.034,1.055,-.187]],front,.004,ink,steel);
    plate(body,[[x-.010,1.082,-.196],[x+.010,1.082,-.196],[x+.009,1.105,-.195],
      [x-.010,1.105,-.195]],front,.004,darkCloth,ink);
  }
  envelope(body,[[.901,0,.007,.227,.135],[.929,0,.008,.224,.134],[.972,0,.008,.220,.132]],
    12,(i,j)=>i===0?darkCloth:ink,.59);
  plate(body,[[-.031,.917,-.123],[.035,.917,-.123],[.037,.958,-.123],[-.035,.958,-.123]],front,.016,steel,edge);
  for(const side of [-1,1]){
    const sx=side*.187;
    envelope(body,[[.901,sx,-.011,.037,.044],[.932,sx,-.019,.048,.060],
      [.988,sx,-.019,.048,.060],[1.014,sx,-.012,.038,.048]],8,
      (i,j)=>i===2?steel:j<3||j>5?ink:darkCloth,.56);
    const z=side<0?-.060:-.052;
    plate(body,[[side*.205,.946,z],[side*.224,.946,z],[side*.222,.998,z+.005],
      [side*.205,.998,z+.005]],[side*.68,0,-.73],.012,side<0?signal:steel,ink);
  }
  plate(body,[[-.142,1.087,.134],[.154,1.087,.135],[.203,1.236,.132],[.176,1.393,.121],
    [.105,1.441,.094],[-.116,1.437,.092],[-.187,1.361,.123],[-.199,1.216,.136]],
    rear,.076,ink,steel,.007);
  plate(body,[[-.155,1.146,.206],[.123,1.166,.219],[.151,1.309,.219],
    [.112,1.366,.202],[-.104,1.379,.205],[-.159,1.320,.215]],rear,.010,'#43403a',edge,.01);
  for(const side of [-1,1]){
    const x=side*.096;
    plate(body,[[x-.016,1.105,.217],[x+.017,1.116,.217],[x+.017,1.369,.215],[x-.016,1.374,.215]],
      rear,.022,steel,ink);
    plate(body,[[x-.020,1.121,.220],[x+.019,1.121,.220],[x+.019,1.153,.221],[x-.020,1.153,.221]],
      rear,.027,darkCloth,steel);
    plate(body,[[x-.006,1.132,.246],[x+.006,1.132,.246],[x+.006,1.150,.247],[x-.006,1.150,.247]],
      rear,.003,signal,clay);
    plate(body,[[side*.122,1.363,.160],[side*.149,1.347,.151],[side*.180,1.453,.088],
      [side*.156,1.470,.074],[side*.136,1.446,.106]],[side*.13,.27,.94],.010,steel,ink);
  }
  plate(body,[[-.042,1.268,.234],[.042,1.268,.234],[.048,1.282,.235],[-.035,1.282,.235]],
    rear,.004,dullOrange,clay);
}

function portrait(body){
  // Hand placed chin, jaw, cheek, eye socket, brow and temple profile.
  const rows=[
    [1.578,.038,-.067,-.055,-.024,.041],[1.591,.054,-.083,-.068,-.026,.049],
    [1.610,.067,-.098,-.078,-.022,.063],[1.634,.078,-.101,-.087,-.018,.078],
    [1.654,.083,-.101,-.094,-.017,.087],[1.668,.087,-.116,-.098,-.016,.092],
    [1.682,.089,-.125,-.097,-.016,.094],[1.692,.088,-.117,-.096,-.015,.096],
    [1.700,.087,-.112,-.088,-.014,.097],[1.708,.088,-.107,-.089,-.013,.096],
    [1.717,.089,-.105,-.096,-.011,.094],[1.727,.087,-.100,-.092,-.009,.084],
    [1.753,.079,-.083,-.073,-.005,.073],[1.783,.067,-.071,-.065,.000,.067],
    [1.801,.044,-.028,-.023,.002,.040]
  ];
  const sections=rows.map(([y,w,mid,cheek,temple,back])=>{
    const half=[[0,mid],[.26*w,mid*.85+cheek*.15],[.49*w,cheek],[.73*w,cheek*.67+temple*.33],
      [.91*w,temple*.60+cheek*.40],[w,temple],[.87*w,back*.61],[.49*w,back*.91],[0,back]];
    return [...half,...half.slice(1,-1).reverse().map(([x,z])=>[-x,z])].map(([x,z])=>[x,y,z]);
  });
  skinRings(body,sections,rows.map(([y])=>[0,y,0]),(i,j)=>i<2||j===6||j===10?shade:skin);
  function surfaceZ(x,y){
    const upper=Math.min(rows.length-1,rows.findIndex(row=>row[0]>=y));
    assertEyeRow(upper);
    const low=upper-1;
    function at(section){
      const half=section.slice(0,6), absX=Math.abs(x);
      const k=half.findIndex(p=>p[0]>=absX);
      if(k<=0)return half[k===0?0:5][2];
      return mix(half[k-1],half[k],(absX-half[k-1][0])/(half[k][0]-half[k-1][0]))[2];
    }
    const t=(y-rows[low][0])/(rows[upper][0]-rows[low][0]);
    return at(sections[low])*(1-t)+at(sections[upper])*t;
  }
  function assertEyeRow(row){if(row<1)throw Error('Eye patch outside authored face sections');}
  for(const s of [-1,1]){
    const along=(u,v,relief)=>{
      const x=.037+u*.018, y=1.700+v+.0026*u;
      return [s*x,y,surfaceZ(x,y)-relief];
    };
    const eyeLoop=(rx,upper,lower,relief)=>Array.from({length:16},(_,i)=>{
      const a=i*Math.PI/8,t=Math.sin(a);
      return along(rx*Math.cos(a),t*(t>0?upper:lower),relief);
    });
    const socket=eyeLoop(1.31,.014,.0094,.003);
    const crease=eyeLoop(1.10,.0092,.0064,.0044);
    const lid=eyeLoop(.94,.0051,.0037,.0075);
    const cornea=along(-.065,.0003,.0105);
    for(let i=0;i<lid.length;i++){
      const j=(i+1)%lid.length, upper=i<8;
      body.poly([socket[i],socket[j],crease[j],crease[i]],upper?'#997051':'#9d7155',front);
      body.poly([crease[i],crease[j],lid[j],lid[i]],upper?'#57382d':'#855943',front);
      body.tri(cornea,lid[i],lid[j],upper?'#948478':'#aa9a8b',front);
    }
    const iris=(radius,relief)=>Array.from({length:14},(_,i)=>{
      const a=i*Math.PI/7;
      return along(-.065+radius/.018*Math.cos(a),.00055+radius*.67*Math.sin(a),relief);
    });
    const irisRim=iris(.0058,.0128), irisCore=iris(.0046,.0138), pupil=iris(.0031,.0145);
    const point=along(-.065,.0005,.0150);
    for(let i=0;i<irisRim.length;i++){
      const j=(i+1)%irisRim.length;
      body.poly([irisRim[i],irisRim[j],irisCore[j],irisCore[i]],'#44291d',front);
      body.poly([irisCore[i],irisCore[j],pupil[j],pupil[i]],i>7?'#754730':'#573427',front);
      body.tri(point,pupil[i],pupil[j],'#241a17',front);
    }
    body.poly([along(-.14,.0018,.0155),along(-.071,.0018,.0155),along(-.06,.0028,.0155),along(-.13,.0028,.0155)],
      '#afa398',front);
    const brow=[[.016,1.718],[.027,1.724],[.040,1.726],[.054,1.722],[.066,1.715]];
    for(let i=0;i<brow.length-1;i++){
      const a=brow[i],b=brow[i+1];
      const set=([x,y],drop)=>[s*x,y-drop,surfaceZ(x,y-drop)-.0048];
      body.poly([set(a,0),set(b,0),set(b,.0032),set(a,.004)],i===0?'#513a30':'#443027',front);
    }
  }
  // The helmet starts with a seam where the separate rim meets its crown.
  // Fixed transverse courses give a squat, flat-faced profile and a low
  // stepped rear cut. The broad front is independent of the head loft.
  const shell=[
    [1.720,0,.009,.102,.101],[1.723,0,.007,.114,.122],[1.731,0,.007,.118,.123],
    [1.746,0,.008,.116,.118],[1.751,0,.009,.108,.108],[1.766,0,.009,.109,.108],
    [1.791,0,.012,.102,.104],[1.814,0,.017,.083,.091],[1.833,0,.021,.059,.069],
    [1.843,0,.023,.030,.044],[1.846,0,.025,.010,.019]
  ];
  const shellRings=shell.map(([y,x,z,rx,rz],row)=>Array.from({length:16},(_,j)=>{
    const a=j*Math.PI/8, c=Math.cos(a), s=Math.sin(a);
    const rimSweep=row<4&&c>=0?.041*(1-row/4)*s*s:0;
    const raisedBridge=row<3?.004*Math.max(0,c)**8:0;
    const dip=(row<5?.037-row*.0055:0)*(1-Math.max(0,c))+.009*Math.max(0,-c)+rimSweep;
    const templeBreak=(j===3||j===13)&&row<5?.003:0;
    return [x+(rx+templeBreak)*sp(s,.76),y-dip+raisedBridge,z-rz*sp(c,.76)];
  }));
  skinRings(body,shellRings,shell.map(([y,x,z])=>[x,y,z]),
    (i,j)=>i===0?ink:i===3?shellDark:i===7&&(j===2||j===13)?shellLight:shellBrown);
  // Raised stitched panel along the crown, with a taper where it merges
  // into the brow rim. Its edges sit on the adjacent shell facets.
  for(let row=4;row<shellRings.length-1;row++){
    const edges=r=>{
      const ring=shellRings[r], scale=r>7?.23:.29;
      const lift=[0,r>7?.0026:.0008,-(r>7?.0008:.0030)];
      return [15,1].map(j=>add(mix(ring[0],ring[j],scale),lift));
    };
    const a=edges(row),b=edges(row+1);
    body.poly([a[0],a[1],b[1],b[0]],'#5d493b',[0,.4,-1]);
  }
  // Drape a soft mask across the existing facial landmarks. Each row
  // follows the face and the folds keep the seam off the nose and chin.
  const maskX=[-.092,-.085,-.073,-.061,-.050,-.039,-.027,-.015,-.007,0,.007,.015,.027,.039,.050,.061,.073,.085,.092];
  const eyeEdge=[1.709,1.707,1.698,1.688,1.681,1.680,1.683,1.690,1.700,1.709];
  const mask=Array.from({length:9},(_,i)=>maskX.map((x,j)=>{
    const t=i/8, cheek=Math.min(1,Math.abs(x)/.089);
    const chin=1.582+.030*cheek**1.9;
    const high=eyeEdge[Math.abs(j-9)];
    const y=chin+(high-chin)*t+.0025*Math.sin(x*76)*Math.sin(Math.PI*t);
    x*=.66+.34*t**.60;
    const bridge=.010*Math.exp(-((x/.027)**2))*Math.sin(Math.PI*t*.90);
    const fold=.0037*Math.sin(3.5*Math.PI*t+x*45)*Math.sin(Math.PI*t);
    const lift=(.009+bridge+fold)*(1-.27*cheek);
    return [x,y,surfaceZ(x,y)-lift];
  }));
  for(let i=0;i<mask.length-1;i++)for(let j=0;j<maskX.length-1;j++){
    body.poly([mask[i][j],mask[i][j+1],mask[i+1][j+1],mask[i+1][j]],
      fabricBlack,front);
  }
  for(let j=0;j<maskX.length-1;j++){
    const lip=mask.at(-1), inner=mask.at(-2);
    const outer0=add(lip[j],[0,0,-.0012]),outer1=add(lip[j+1],[0,0,-.0012]);
    const inner0=add(mix(lip[j],inner[j],.27),[0,0,-.002]);
    const inner1=add(mix(lip[j+1],inner[j+1],.27),[0,0,-.002]);
    body.poly([outer0,outer1,inner1,inner0],fabricLight,front);
  }
  for(const s of [-1,1]){
    plate(body,[[s*.082,1.636,-.018],[s*.096,1.645,.018],[s*.105,1.663,.040],
      [s*.108,1.706,.052],[s*.112,1.725,.038],[s*.112,1.720,-.016],
      [s*.109,1.702,-.045],[s*.096,1.666,-.038]],[s,0,0],.012,shellBrown,ink,.003);
    plate(body,[[s*.079,1.646,-.041],[s*.084,1.653,-.051],[s*.097,1.688,-.016],[s*.095,1.678,.008]],
      [s*.88,0,-.31],.004,fabricBlack,ink);
  }
}

function arm(mesh,side,rig,bind){
  const s=side==='left'?-1:1, name=s<0?'Left arm':'Right arm';
  const shoulder=rig.parts[name], grip=rig.grip[side];
  const world=p=>add(shoulder,p.map((v,i)=>v*rig.scale[i]));
  const elbow=world(bind.elbow), wrist=world(bind.wrist);
  const upper=[...[-.15,0,.19,.34,.48,.59,.76,.92,1].map(t=>mix(shoulder,elbow,t))];
  const upperRings=sleeve(mesh,upper,[[.064,.069],[.085,.086],[.092,.090],[.087,.084],
    [.080,.077,.024],[.074,.072,.042],[.065,.066,.034],[.058,.061,.021],[.059,.057]],12,[s,0,0],
    (i,j)=>i===4?signal:i===5?clay:tailoredCloth(i,j));
  // Stitch fitted plates to the sleeve's own contour. The left shield is
  // lower and longer while the right is cut back at the upper arm.
  for(const [start,end,paint] of [[.39,1.82,steel],[1.90,2.75,'#514b45'],[2.83,s<0?3.92:3.74,'#51463d']]){
    const stations=[start,...[1,2,3].filter(j=>j>start&&j<end),end];
    const columns=[9,10,11,0,1,2];
    function fitted(station,col,depth){
      const r=Math.floor(station), t=station-r, j=columns[col];
      const center=mix(upper[r],upper[r+1],t);
      const surface=mix(upperRings[r][j],upperRings[r+1][j],t);
      return add(surface,mul(unit(sub(surface,center)),depth));
    }
    const panels=stations.map((station,i)=>columns.map((j,col)=>{
      const sweep=(col===0||col===5?.13:0)*(i===0?1:-.45);
      return fitted(station+sweep,col,.004+(i===0||i===stations.length-1?0:.008)*(col===0||col===5?.4:1));
    }));
    for(let row=0;row<panels.length-1;row++)for(let col=0;col<columns.length-1;col++){
      const corners=[panels[row][col],panels[row+1][col],panels[row+1][col+1],panels[row][col+1]];
      const outward=[s,.25,-.14];
      const lip=col===0||col===columns.length-2;
      mesh.poly(corners,lip?ink:row===0&&col===2?'#675d50':paint,outward);
    }
    if(start===1.90){
      const tab=[fitted(2.05,1,.010),fitted(2.48,1,.010),fitted(2.48,2,.010),fitted(2.05,2,.010)];
      mesh.poly(tab,dullOrange,[s,.25,-.14]);
    }
  }
  const upperEnd=mesh.faces.length;
  const fore=[elbow,...[.12,.22,.38,.58,.73,.86,.94,1.04].map(t=>mix(elbow,wrist,t))];
  const foreRings=sleeve(mesh,fore,[[.057,.054],[.065,.061],[.064,.059,.049],[.059,.056],[.052,.049],
    [.045,.043],[.041,.037],[.043,.038],[.034,.032]],12,[s,0,0],
    (i,j)=>i>5?ink:tailoredCloth(i,j));
  for(const [lo,hi] of [[2,4],[4,6]]){
    const nodes=[8,9,10,11];
    for(let j=0;j<nodes.length-1;j++){
      const p=nodes[j],q=nodes[j+1], raised=(k,v)=>add(foreRings[k][v],mul(unit(sub(foreRings[k][v],fore[k])),.004));
      const corners=[raised(lo,p),raised(hi,p),raised(hi,q),raised(lo,q)];
      mesh.poly(corners,j===1?steel:edge,sub(average(corners),mix(fore[lo],fore[hi],.5)));
    }
  }
  const foreEnd=mesh.faces.length;
  const frame=(length,width,height)=>add(wrist,add(mul(grip.direction,length),add(mul(grip.lateral,width),mul(grip.normal,height))));
  sleeve(mesh,[frame(-.011,0,0),frame(.015,0,0),frame(.041,0,0),frame(.065,0,-.002)],
    [[.034,.026],[.042,.026],[.045,.025],[.036,.019]],10,grip.lateral,(i,j)=>j<3?steel:ink);
  for(let i=0;i<4;i++){
    const offset=(i-1.5)*.018, length=[.047,.049,.043,.034][i];
    sleeve(mesh,[frame(.054,offset,.004),frame(.060+length*.23,offset,.005),frame(.062+length*.4,offset,.002),
      frame(.065+length*.56,offset,-.018),frame(.054+length*.50,offset,-.028)],
      [[.009,.008],[.010,.010],[.009,.009],[.008,.008],[.007,.007]],6,grip.lateral,(row,col)=>
        row<2&&[0,1,2].includes(col)?(row===1?steel:edge):ink);
  }
  sleeve(mesh,[frame(.013,-.03,.007),frame(.031,-.047,.002),frame(.050,-.049,-.010),frame(.062,-.037,-.021)],
    [[.015,.014],[.015,.013],[.011,.012],[.009,.010]],7,grip.normal,()=>ink);
  return [upperEnd,foreEnd,mesh.faces.length];
}

function leg(mesh,x,side){
  const s=side==='left'?-1:1;
  const sections=[
    [.164,x,.006,.076,.074],[.203,x+s*.003,.009,.079,.077,.038],[.231,x+s*.004,.010,.083,.080,.055],
    [.281,x+s*.007,.013,.091,.095,.033],[.331,x+s*.008,.009,.092,.092,.035],
    [.377,x+s*.007,-.011,.088,.083,.027],[.415,x+s*.006,-.021,.082,.085,.025],
    [.459,x+s*.004,-.026,.085,.094],[.495,x+s*.003,-.010,.090,.102,.032],
    [.526,x+s*.002,-.011,.095,.110,.028],[.557,x+s*.002,-.004,.102,.112],
    [.649,x,.005,.110,.122],[.737,x-s*.005,.012,.117,.132,.029],
    [.832,x-s*.009,.012,.120,.125],[.902,x-s*.018,.009,.111,.111]
  ];
  const trouser=envelope(mesh,sections,12,tailoredCloth);
  // Fit straps to the upper thigh cross section. The angled courses follow
  // the garment instead of crossing the hip or bridging the two legs.
  for(const station of [11.22,12.12]){
    const strapRows=[-.06,.12].map(offset=>Array.from({length:12},(_,j)=>{
      const t=station+offset+.20*s*Math.sin(j*Math.PI/6);
      const row=Math.floor(t), f=t-row;
      const a=mix(trouser[row][j],trouser[row+1][j],f);
      const centerA=sections[row].slice(0,3), centerB=sections[row+1].slice(0,3);
      const center=mix([centerA[1],centerA[0],centerA[2]],[centerB[1],centerB[0],centerB[2]],f);
      return add(a,mul(unit(sub(a,center)),.003));
    }));
    for(let j=0;j<12;j++){
      const k=(j+1)%12;
      const outline=[strapRows[0][j],strapRows[0][k],strapRows[1][k],strapRows[1][j]];
      const p=average(outline);
      mesh.poly(outline,j===2||j===8?steel:ink,[p[0]-x,0,p[2]-.01]);
    }
  }
  // An asymmetric bellowed thigh pocket follows the outer quadriceps.
  const pocket=x+s*.093, depth=s<0?.037:.024;
  plate(mesh,[[pocket,.599,-.049],[pocket,.602,.054],[pocket,.748,.066],
    [pocket,.771,.025],[pocket,.743,-.058]],[s,0,0],depth,seam,ink,.004);
  plate(mesh,[[pocket+s*depth,.707,-.052],[pocket+s*depth,.711,.048],
    [pocket+s*depth,.750,.047],[pocket+s*depth,.755,-.049]],[s,0,0],.005,ash,seam);
  const clip=pocket+s*(depth+.004);
  plate(mesh,[[clip,.630,-.048],[clip,.632,-.028],[clip,.728,-.028],[clip,.732,-.047]],
    [s,0,0],.006,s<0?signal:dullOrange,ink);
  plate(mesh,[[x-.060,.376,-.102],[x+.050,.372,-.103],[x+.076,.450,-.113],
    [x+.050,.532,-.101],[x-.051,.534,-.100],[x-.077,.463,-.118]],front,.026,steel,ink,.006);
  plate(mesh,[[x-.036,.402,-.131],[x+.037,.399,-.132],[x+.051,.422,-.138],[x+.051,.467,-.140],
    [x+.032,.499,-.134],[x-.033,.498,-.133],[x-.051,.471,-.138],[x-.050,.426,-.134]],front,.010,'#666562',edge,.006);
  for(const side of [-1,1]){
    const u=x+side*.042;
    plate(mesh,[[u-.003,.472,-.137],[u+.003,.472,-.137],[u+.003,.481,-.132],[u-.003,.481,-.132]],
      front,.006,edge,steel);
  }

  // The boot is shaped along the foot axis, using a taller heel cup and
  // lowered toe box. The separate tread follows the same perimeter.
  const boot=[
    [[x,.089,.106],[.052,.070]],[[x,.100,.069],[.066,.089]],[[x,.094,.018],[.074,.088]],
    [[x,.074,-.037],[.073,.063]],[[x,.054,-.093],[.069,.046]],[[x,.044,-.151],[.067,.033]],
    [[x,.039,-.189],[.056,.027]],[[x,.036,-.204],[.043,.021]]
  ];
  const centers=boot.map(([p])=>p), outline=boot.map(([[cx,y,z],[rx,h]])=>Array.from({length:12},(_,j)=>{
    const t=j*Math.PI/6, v=sp(Math.sin(t),.55);
    return [cx+rx*sp(Math.cos(t),.64),v>=0?y+h*v:y+(y-.019)*v,z];
  }));
  skinRings(mesh,outline,centers,(i,j)=>i>=5?(j>0&&j<6?'#4d4a45':ink):j<2||j>4?darkCloth:steel);
  // Stitch the toe bumper into the actual boot perimeter.
  for(let k=5;k<outline.length-1;k++)for(let c=0;c<6;c++){
    const a=outline[k],b=outline[k+1];
    const raised=p=>add(p,[0,.003,-.001]);
    mesh.poly([raised(a[c]),raised(b[c]),raised(b[c+1]),raised(a[c+1])],
      c===0||c===5?ink:k===5?edge:'#4d4a45',[0,.8,-.36]);
  }
  for(const [i,j] of [[2,3],[3,4],[4,5]]){
    const p=outline[i],q=outline[j], gap=(a,b)=>add(mix(a,b,.08),[0,.002,0]);
    const corners=[gap(p[1],q[1]),gap(p[5],q[5]),gap(q[5],p[5]),gap(q[1],p[1])];
    const midA=mix(corners[0],corners[3],.42), midB=mix(corners[1],corners[2],.42);
    mesh.poly([midA,midB,mix(corners[1],corners[2],.66),mix(corners[0],corners[3],.66)],edge,[0,1,-.22]);
  }
  envelope(mesh,[[.155,x,.009,.076,.073],[.170,x,.009,.081,.079],[.197,x+s*.002,.009,.084,.079],
    [.214,x+s*.003,.011,.082,.076]],12,(i,j)=>i===2?seam:ink);
  const tread=[
    [x-.048,.014,.103],[x+.048,.014,.103],[x+.071,.014,.061],[x+.071,.014,-.156],
    [x+.044,.014,-.204],[x-.045,.014,-.204],[x-.067,.014,-.164],[x-.067,.014,.056]
  ];
  plate(mesh,tread,[0,-1,0],.009,ink,darkCloth);
  plate(mesh,tread.map(([a,,z])=>[a,.014,z]),[0,1,0],.017,darkCloth,steel);
}

function sculpt(parts,rig,arms){
  jacket(parts.Body);
  portrait(parts.Body);
  const armTriangles={};
  for(const side of ['left','right']){
    const name=side==='left'?'Left':'Right';
    leg(parts[name+' leg'],rig.parts[name+' leg'][0],side);
    armTriangles[name+' arm']=arm(parts[name+' arm'],side,rig,arms[name+' arm']);
  }
  return {armTriangles};
}

module.exports={sculpt,clothDyes,fieldClothDye,equipmentDye,surfaces};
