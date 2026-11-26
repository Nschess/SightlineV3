'use strict';

// All section dimensions are metres. Form the cloth and guards on the same tailor's
// sections so the knee pad, shoulder and recognition tape follow the volume beneath.
const ink='#202a38', graphite='#354252', slate='#526371', metal='#81939b',
  navy='#263d55', twill='#354c61', storm='#465e70', rubber='#19232d',
  blue='#2289d8', lightBlue='#54b8e9', hem='#657780';
const plus=(a,b)=>a.map((v,i)=>v+b[i]);
const minus=(a,b)=>a.map((v,i)=>v-b[i]);
const times=(a,k)=>a.map(v=>v*k);
const lerp=(a,b,t)=>plus(a,times(minus(b,a),t));
const unit=a=>times(a,1/(Math.hypot(...a)||1));
const dot=(a,b)=>a.reduce((n,v,i)=>n+v*b[i],0);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const avg=list=>times(list.reduce(plus,[0,0,0]),1/list.length);
const signed=(v,p)=>Math.sign(v)*Math.abs(v)**p;

function stitch(mesh,rings,palette){
  for(let i=0;i<rings.length-1;i++){
    const mid=lerp(avg(rings[i]),avg(rings[i+1]),.5);
    for(let j=0;j<rings[i].length;j++){
      const k=(j+1)%rings[i].length;
      const quad=[rings[i][j],rings[i+1][j],rings[i+1][k],rings[i][k]];
      const normal=minus(avg(quad),mid);
      const color=typeof palette==='string'?palette:palette(i,j);
      mesh.tri(quad[0],quad[1],quad[2],color,normal);
      mesh.tri(quad[0],quad[2],quad[3],color,normal);
    }
  }
  for(const end of [0,rings.length-1]){
    const ring=rings[end],mid=avg(ring),toward=minus(mid,avg(rings[end?end-1:1]));
    for(let j=0;j<ring.length;j++)mesh.tri(mid,ring[j],ring[(j+1)%ring.length],
      typeof palette==='string'?palette:palette(end?end-1:0,j),toward);
  }
}

// Front-mounted shield: full perimeter bevel and raised central ridge,
// with explicit normals on the walls. Used on the impact zones only.
function shield(mesh,outline,center,forward,color,edge){
  const inner=outline.map(p=>plus(lerp(center,p,.84),times(forward,.008)));
  const face=outline.map(p=>[lerp(center,p,.61)[0],lerp(center,p,.73)[1],center[2]-.003]);
  for(let i=0;i<outline.length;i++){
    const j=(i+1)%outline.length;
    mesh.poly([outline[i],outline[j],inner[j],inner[i]],edge,forward);
    mesh.poly([inner[i],inner[j],face[j],face[i]],color,forward);
  }
  mesh.poly(face,color,forward);
}

function leg(mesh,s,pivot){
  // One continuous tailored leg. Bias in X and Z places the thigh over the
  // inside knee and the calf mass towards the back of the boot.
  const sections=[
    [.865,.099,.090,.004,-.023],[.809,.105,.107,.008,-.020],
    [.770,.105,.111,.003,-.017],[.723,.109,.109,-.003,-.014],
    [.677,.102,.102,-.005,-.012],[.629,.095,.096,-.008,-.009],
    [.550,.082,.086,-.015,-.005],[.501,.083,.087,-.026,-.005],
    [.464,.078,.081,-.025,-.003],[.428,.071,.070,-.016,0],
    [.403,.074,.076,.003,.004],[.345,.077,.084,.017,.006],
    [.265,.064,.072,.018,.007],[.213,.059,.057,.010,.009],
    [.203,.062,.058,.009,.009],[.185,.053,.054,.009,.009]
  ];
  const makeRings=(rows,steps=12,power=.84)=>rows.map(([y,rx,rz,cz,cx])=>
    Array.from({length:steps},(_,j)=>{
      const a=j*2*Math.PI/steps;
      return [pivot[0]+s*(cx+rx*signed(Math.sin(a),power)),y,cz-rz*signed(Math.cos(a),power)];
    }));
  const cloth=makeRings(sections);
  // The femoral head narrows inside the pelvis. A capped cylinder at pelvis
  // height left a horizontal shelf on either hip in the first front proof.
  const hip=makeRings([[.937,.044,.056,-.005,-.049],[.914,.070,.074,-.014,-.036],
    [.890,.091,.084,-.017,-.030]]);
  stitch(mesh,[...hip,...cloth],(row,j)=>{
    const i=row-hip.length;
    if(i<0)return j<3||j>9?twill:navy;
    const originalRow=i-(i>=2?1:0)-(i>=4?1:0);
    if((j===8||j===9)&&originalRow<=6)return navy;
    if((j===3||j===4)&&originalRow<7)return twill;
    if(originalRow===5||originalRow===10)return navy;
    return [storm,twill,navy,storm,twill][(Math.floor(originalRow/2)+Math.floor(j/2))%5];
  });
  // Lay angular binding & pigment directly on the polygonal trouser shell.
  function surface(y,column,offset=.002){
    let i=1;
    while(i<sections.length-1&&sections[i][0]>y)i++;
    const t=Math.min(1,Math.max(0,(sections[i-1][0]-y)/(sections[i-1][0]-sections[i][0])));
    const j=(column%12+12)%12,k=Math.floor(j);
    const l=j-k,m=(k+1)%12;
    const a=cloth[i-1][k],b=cloth[i][k],c=cloth[i][m],d=cloth[i-1][m];
    // Sample the triangles actually used by the garment, so narrow
    // bindings sit flush instead of crossing the quad's diagonal.
    const point=l<=t?plus(a,plus(times(minus(b,a),t-l),times(minus(c,a),l))):
      plus(a,plus(times(minus(c,a),t),times(minus(d,a),l-t)));
    return plus(point,times(unit([point[0]-pivot[0],0,point[2]-sections[i][3]]),offset));
  }
  function textilePatch(points,color,offset=.0025){
    const p=points.map(([y,c])=>surface(y,c,offset)),m=avg(p);
    mesh.poly(p,color,[m[0]-pivot[0],0,m[2]]);
  }
  // One sewn cargo pocket wraps the outer thigh. The bellows return into the
  // cloth along every edge. The lid tapers around the seam instead of
  // leaving three disconnected plates on the garment.
  const columns=[1.65,2,3,4,4.35];
  const pocketRows=[
    [.737,.722,.004], [.724,.709,.015], [.691,.676,.015],
    [.667,.650,.012], [.584,.572,.010], [.570,.561,.003]
  ];
  const pocket=pocketRows.map(([front,back,depth],row)=>columns.map((j,col)=>{
    const taper=col===0||col===columns.length-1;
    const shift=taper&&(row===0||row===5)?(col===0?.12:-.12):0;
    return surface(front+(back-front)*col/(columns.length-1),j+shift,depth-(taper?depth*.69:0));
  }));
  for(let i=0;i<pocket.length-1;i++)for(let j=0;j<columns.length-1;j++){
    const panel=[pocket[i][j],pocket[i][j+1],pocket[i+1][j+1],pocket[i+1][j]],center=avg(panel);
    const color=[graphite,slate,ink,twill,graphite][i];
    mesh.poly(panel,color,[center[0]-pivot[0],0,center[2]]);
  }
  for(const j of [-.65,.15,.95]){
    const y=.564+(j+.65)*.028;
    textilePatch([[y,j],[y+.0224,j+.8],[y+.0464,j+.8],[y+.024,j]],blue,.005);
  }
  // The keeper tucks into the pocket and runs flush through the front belt
  // guides. Keep the dark diagonal visible without a floating band.
  for(let j=-2;j<5;j++){
    const height=c=>.716+.021*Math.sin(c*Math.PI/6);
    const y=height(j),next=height(j+1);
    textilePatch([[y,j],[next,j+1],[next-.014,j+1],[y-.014,j]],ink,.005);
  }
  // Short darts breaking the upper and lower fold planes, following the seam.
  textilePatch([[.793,-.64],[.771,.25],[.767,.18],[.788,-.60]],navy);
  textilePatch([[.656,-1.04],[.632,-.28],[.627,-.39],[.646,-1.04]],twill);
  for(const j of [0,1,2,3,4,5,6,7,8,9,10,11]){
    textilePatch([[.496,j],[.496,j+1],[.480,j+1],[.480,j]],graphite,.004);
    textilePatch([[.405,j],[.405,j+1],[.391,j+1],[.391,j]],ink,.005);
  }
  const X=pivot[0]+s*.004;
  function pad(outline,center,color,edge){
    shield(mesh,outline.map(([x,y,z])=>[X+s*x,y,z]),[X,...center],[0,0,-1],color,edge);
  }
  pad([[-.043,.509,-.090],[.039,.514,-.091],[.068,.480,-.084],[.060,.414,-.074],
    [.029,.390,-.079],[-.033,.388,-.076],[-.062,.413,-.073],[-.071,.477,-.081]],
    [.452,-.119],graphite,slate);
  pad([[-.032,.387,-.073],[.044,.390,-.070],[.050,.341,-.064],[.023,.235,-.050],
    [-.020,.233,-.052],[-.044,.321,-.063]], [.317,-.081],slate,graphite);
  textilePatch([[.336,1.36],[.358,2.5],[.372,2.5],[.351,1.36]],blue,.004);
  // Shape the foot within the established toe, heel and cuff envelope. The
  // forefoot is broad, the waist is cut away, and the toe springs off the sole.
  const bootSections=[
    [.010,.069,.136,-.042,.009],[.022,.072,.141,-.042,.009],
    [.036,.071,.139,-.042,.009],[.047,.067,.135,-.041,.009],
    [.065,.067,.132,-.039,.009],[.087,.064,.118,-.031,.009],
    [.104,.062,.095,-.016,.009],[.133,.060,.076,.001,.009],
    [.160,.061,.065,.009,.009],[.191,.060,.064,.008,.009],
    [.208,.065,.068,.008,.009],[.220,.065,.067,.008,.009]
  ];
  const soleProfile=[1.005,1.05,1.02,.86,.80,.84,.86,.84,.80,.89,1.01,1.06];
  const boot=makeRings(bootSections,12,.72).map((ring,i)=>ring.map((p,j)=>{
    const [x,y,z]=p, center=pivot[0]+s*bootSections[i][4];
    const rise=i<4 ? (j===0?.008:j===1||j===11?.006:j===3||j===9?.006:0)*(1-i/4) : 0;
    const counter=i===4||i===5 ? .008*Math.max(0,-Math.cos(j*Math.PI/6)) : 0;
    const pressure=1+(soleProfile[j]-1)*Math.max(0,1-i/8);
    return [center+(x-center)*pressure,y+rise+counter,z];
  }));
  stitch(mesh,boot,(i,j)=>{
    const toe=j<2||j>=10,heel=j>=4&&j<=7;
    if(i<2)return rubber;
    if(i===2)return ink;
    if(i===3)return heel?ink:graphite;
    if(i===4)return toe?slate:heel?ink:graphite;
    if(i===5&&heel)return graphite;
    if(i===10)return toe?blue:graphite;
    if(i===9||j===5||j===6||i===6&&heel)return ink;
    return i>=7?navy:graphite;
  });

  // Cut each fitted panel along the boot's triangulation. A patch spanning
  // two bends as one polygon can disappear into the boot (including laces).
  function clipPatch(points,x0,y0,x1,y1){
    const side=([x,y])=>(x1-x0)*(y-y0)-(y1-y0)*(x-x0);
    const result=[];
    for(let i=0;i<points.length;i++){
      const a=points[i],b=points[(i+1)%points.length],da=side(a),db=side(b);
      if(da>=0)result.push(a);
      if((da<0)!==(db<0)) result.push(lerp(a,b,da/(da-db)));
    }
    return result;
  }
  function overlay(outline,color,lift){
    const columns=outline.map(p=>p[0]),heights=outline.map(p=>p[1]);
    for(let i=0;i+1<bootSections.length;i++){
      const y0=bootSections[i][0],y1=bootSections[i+1][0];
      if(y1<Math.min(...heights)||y0>Math.max(...heights))continue;
      for(let j=Math.floor(Math.min(...columns));j<Math.ceil(Math.max(...columns));j++){
        const n=(j+12)%12,k=(n+1)%12;
        const corners=[[j,y0],[j+1,y0],[j+1,y1],[j,y1]];
        const vertices=[boot[i][n],boot[i][k],boot[i+1][k],boot[i+1][n]];
        for(const t of [[0,1,2],[0,2,3]]){
          let patch=outline;
          for(let m=0;m<3;m++) patch=clipPatch(patch,...corners[t[m]],...corners[t[(m+1)%3]]);
          if(patch.length<3)continue;
          const [a,b,c]=t.map(index=>vertices[index]),normal=unit(minus(avg([a,b,c]),
            [pivot[0]+s*.009,(y0+y1)/2,(bootSections[i][3]+bootSections[i+1][3])/2]));
          const points=patch.map(([x,y])=>{
            const u=x-j,v=(y-y0)/(y1-y0);
            const weights=t[1]===1?[1-u,u-v,v]:[1-v,u,v-u];
            const p=a.map((value,axis)=>value*weights[0]+b[axis]*weights[1]+c[axis]*weights[2]);
            // Neighbouring triangles have identical radial offsets at their
            // shared vertices even when their geometric normals differ.
            const depth=bootSections[i][3]*(1-v)+bootSections[i+1][3]*v;
            const radial=unit([p[0]-pivot[0]-s*.009,0,p[2]-depth]);
            return plus(p,times(radial,lift));
          });
          mesh.poly(points,color,normal);
        }
      }
    }
  }
  overlay([[-1,.086],[1,.086],[.81,.113],[.67,.191],[-.67,.191],[-.81,.113]],ink,.0008);
  for(const side of [-1,1]){
    overlay([[side*.90,.086],[side*1.32,.087],[side*1.15,.123],[side*.97,.191],[side*.62,.191]],
      graphite,.0015);
    for(const y of [.117,.142,.166]){
      overlay([[-side*.68,y],[side*.68,y+.010],[side*.68,y+.014],[-side*.68,y+.004]],
        side<0?slate:hem,side<0?.0024:.0031);
    }
  }
}

function arm(mesh,s,shoulder,grip,scale,bind){
  const wrist=plus(shoulder,grip.offset.map((x,i)=>x*scale[i]));
  // A reviewed bind moves the cloth joint and its fitted armor together.
  // Historical elbow positions reproduce the owner's frozen reference.
  const elbow = bind ? plus(shoulder,bind.elbow.map((x,i)=>x*scale[i]))
    : s<0?[-.29,1.219,-.144]:[.305,1.178,-.057];
  const f=unit(grip.direction),right=unit(grip.lateral),up=unit(grip.normal);
  const route=(a,b,t)=>lerp(a,b,t);
  function sleeve(path,axes,paint,across=[s,0,0],count=10){
    const rings=path.map((p,i)=>{
      const t=unit(minus(path[Math.min(i+1,path.length-1)],path[Math.max(i-1,0)]));
      const w=unit(minus(across,times(t,dot(t,across)))),h=unit(cross(t,w));
      return Array.from({length:count},(_,j)=>{
        const a=j*2*Math.PI/count;
        return plus(p,plus(times(w,axes[i][0]*signed(Math.cos(a),.79)),times(h,axes[i][1]*signed(Math.sin(a),.79))));
      });
    });
    stitch(mesh,rings,paint);
    return rings;
  }
  const upper=[plus(shoulder,[-s*.031,.012,0]),route(shoulder,elbow,.11),route(shoulder,elbow,.27),
    route(shoulder,elbow,.45),route(shoulder,elbow,.51),route(shoulder,elbow,.59),
    route(shoulder,elbow,.78),route(shoulder,elbow,.91),elbow];
  const upperRings=sleeve(upper,[[.057,.061],[.085,.086],[.087,.080],[.077,.073],[.075,.072],
    [.069,.068],[.058,.061],[.060,.058],[.055,.056]],(i,j)=>{
    if(i===4)return blue;
    if(i===3)return j%5===1?lightBlue:blue;
    if(i>=6)return j<3?navy:twill;
    return j<2||j>7?slate:j===4?navy:twill;
  });
  // The lower plate tucks behind the crown and flexes at the sleeve. Build
  // both from the cloth sections so the gap is a recessed seam with a back,
  // including where a plate turns out of sight around the shoulder.
  const outer=[7,8,9,0,1,2,3];
  function shoulderPoint(column,station,depth){
    const row=Math.floor(station),t=station-row;
    const near=lerp(upperRings[row][column],upperRings[row+1][column],t);
    const center=lerp(upper[row],upper[row+1],t);
    return plus(near,times(unit(minus(near,center)),depth));
  }
  function shoulderPlate(course,colors){
    const rows=course.map(([station,depth,sweep])=>outer.map((column,i)=>{
      const side=Math.abs(i-3)/3;
      return shoulderPoint(column,station+sweep*side,depth*(1-.47*side));
    }));
    for(let i=0;i<rows.length-1;i++) for(let j=0;j<outer.length-1;j++){
      const face=[rows[i][j],rows[i+1][j],rows[i+1][j+1],rows[i][j+1]];
      const normal=minus(avg(face),upper[2]);
      const centered=j===2||j===3;
      const color=!centered&&colors[i]===blue?graphite:colors[i];
      mesh.poly(face,color,normal);
    }
  }
  shoulderPlate([[1.72,.002,.05],[2.22,.007,.09],[2.74,.007,-.16],[3.06,.001,-.22]],
    [ink,graphite,slate]);
  shoulderPlate([[.05,.002,.47],[.72,.009,.39],[1.58,.012,.22],[2.15,.012,-.02],
    [2.28,.010,-.04],[2.41,.003,-.06]],[graphite,slate,graphite,blue,ink]);
  const fore=[elbow,...[.09,.18,.34,.52,.69,.77,.84,.92,1.01].map(t=>route(elbow,wrist,t))];
  sleeve(fore,[[.054,.053],[.062,.058],[.066,.059],[.063,.054],[.056,.048],
    [.046,.041],[.043,.040],[.040,.037],[.038,.036],[.036,.031]],(i,j)=>{
    if(i===6)return blue;
    if(i===0||i>7)return ink;
    if(i>1&&i<6&&(j===9||j===0||j===1))return i===2?metal:graphite;
    return (i+j)%4===1?storm:twill;
  });
  // Local palm frame comes directly from the grip contract. Separate articulated
  // finger backs follow the same wrist basis; dark recessed gaps read on close-up.
  const at=(along,lat,normal)=>plus(wrist,plus(times(f,along),plus(times(right,lat),times(up,normal))));
  sleeve([at(-.014,0,0),at(.013,0,0),at(.044,0,.002),at(.064,0,0)],
    [[.033,.024],[.039,.026],[.045,.023],[.038,.017]],(i,j)=>j===2||j===3?slate:graphite,right,10);
  for(let i=0;i<4;i++){
    const lateral=(i-1.5)*.018, length=[.041,.046,.042,.032][i];
    sleeve([at(.054,lateral,.006),at(.069,lateral,.005),at(.066+length*.48,lateral,-.004),
      at(.067+length*.50,lateral,-.019),at(.059+length*.45,lateral,-.030)],
      [[.009,.009],[.009,.010],[.009,.008],[.008,.008],[.006,.005]],
      (seg)=>seg===1?slate:seg===2?ink:graphite,right,6);
  }
  sleeve([at(.014,-.024,0),at(.029,-.041,0),at(.053,-.047,-.012),at(.064,-.034,-.024)],
    [[.016,.014],[.014,.013],[.012,.012],[.009,.008]],graphite,up,7);
}

module.exports=function buildLimbs(parts,contract,armBinds={}){
  for(const [name,s] of [['Left',-1],['Right',1]]){
    leg(parts[name+' leg'],s,contract.parts[name+' leg']);
    arm(parts[name+' arm'],s,contract.parts[name+' arm'],contract.grip[name.toLowerCase()],contract.scale,armBinds[name+' arm']);
  }
};
