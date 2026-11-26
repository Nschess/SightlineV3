'use strict';

// Hand-placed sections measured from the chin. Each column is a landmark
// on the same surface: midline, nasal sidewall, orbit, cheek, arch, temple.
// Forward is negative Z. Dimensions are in metres.
const columns = [0, .115, .235, .435, .65, .83, 1];
const sections = [
  // height, width, then Z at each facial landmark
  [1.578,.033,-.055,-.055,-.054,-.051,-.045,-.036,-.014],
  [1.587,.052,-.082,-.082,-.081,-.075,-.062,-.040,-.006],
  [1.601,.066,-.091,-.091,-.089,-.086,-.078,-.051,-.004],
  [1.615,.074,-.090,-.090,-.090,-.086,-.078,-.055,-.003],
  [1.635,.078,-.095,-.095,-.094,-.089,-.078,-.056,-.004],
  [1.652,.082,-.096,-.096,-.095,-.089,-.079,-.059,-.005],
  [1.662,.084,-.103,-.102,-.098,-.092,-.084,-.065,-.008],
  [1.669,.085,-.113,-.110,-.103,-.093,-.088,-.068,-.010],
  [1.679,.086,-.120,-.116,-.102,-.093,-.090,-.071,-.011],
  [1.692,.086,-.115,-.110,-.098,-.090,-.089,-.071,-.013],
  [1.706,.085,-.110,-.103,-.094,-.088,-.087,-.068,-.014],
  [1.716,.085,-.106,-.101,-.100,-.097,-.091,-.068,-.014],
  [1.727,.086,-.106,-.106,-.105,-.101,-.094,-.073,-.014],
  [1.748,.088,-.102,-.102,-.101,-.098,-.090,-.069,-.010],
  [1.772,.087,-.096,-.096,-.095,-.093,-.084,-.058,-.005],
  [1.802,.078,-.080,-.080,-.079,-.076,-.065,-.048,.001],
  [1.824,.054,-.044,-.044,-.043,-.040,-.034,-.021,.004]
];
function mix(a,b,t){return a+(b-a)*t;}
function interval(array,value,read){
  let i=0;
  while(i+2<array.length&&read(array[i+1])<value)i++;
  return [i,Math.min(1,Math.max(0,(value-read(array[i]))/(read(array[i+1])-read(array[i]))))];
}
// Monotone Hermite interpolation preserves the hand-set projection of the
// bridge, zygoma and chin without a rectangular grid of hard creases between
// landmarks. Tangents vanish at actual extrema so the skin cannot overshoot.
function sampleCurve(xs,ys,x,mirroredStart=false){
  const [i,t]=interval(xs,x,a=>a);
  const secant=k=>(ys[k+1]-ys[k])/(xs[k+1]-xs[k]);
  const tangent=k=>{
    if(k===0)return mirroredStart?0:secant(0);
    if(k===xs.length-1)return secant(k-1);
    const left=secant(k-1), right=secant(k);
    return left*right<=0?0:2*left*right/(left+right);
  };
  const h=xs[i+1]-xs[i],t2=t*t,t3=t2*t;
  return (2*t3-3*t2+1)*ys[i]+(t3-2*t2+t)*h*tangent(i)+
    (3*t2-2*t3)*ys[i+1]+(t3-t2)*h*tangent(i+1);
}
const heights=sections.map(row=>row[0]);
const measurements=sections[0].slice(1).map((_,i)=>sections.map(row=>row[i+1]));
const sectionAt=y=>[y,...measurements.map(values=>sampleCurve(heights,values,y))];
const depthAt=(row,u)=>sampleCurve(columns,row.slice(2),u,true);
function facialDepth(x,y){
  const row=sectionAt(y);
  return depthAt(row,Math.min(1,Math.abs(x)/row[1]));
}
function subdivide(values){
  return values.flatMap((x,i)=>i+1===values.length?[x]:[x,mix(x,values[i+1],.5)]);
}

// Closed-mouth contours below share their perimeter vertices with the face.
// Move from the skin through the lower vermilion, the recessed oral seam,
// and the upper vermilion. Each contour converges at the mouth corner.
const mouthBorder=mix(columns[2],columns[3],.5);
const cheekFade=mix(columns[3],columns[4],.5);
const mouthCornerHeight=1.632;
const mouthContours=[
  {y:1.6235, relief:0, bow:0},
  {y:1.6261, relief:.0005, bow:0, tint:'#bc8668'},
  {y:1.6287, relief:.0034, bow:0, tint:'#b98065'},
  {y:1.6314, relief:.0017, bow:0, tint:'#ae785e'},
  {y:1.6321, relief:.0015, bow:0, tint:'#835849'},
  {y:1.6340, relief:.0032, bow:.0007, tint:'#a86c57'},
  {y:1.6360, relief:.0005, bow:.00125, tint:'#b57c62'},
  {y:1.6400, relief:0, bow:.0005, tint:'#c18a65'}
];
const mouthByHeight=new Map(mouthContours.map(contour=>[contour.y,contour]));
const faceHeights=[...subdivide(heights).filter(y=>y<1.6235||y>1.64),...mouthByHeight.keys()].sort((a,b)=>a-b);

function facePoint(row,u,side){
  const contour=mouthByHeight.get(row[0]);
  if(!contour||u>=cheekFade)return [side*row[1]*u,row[0],depthAt(row,u)];
  const inside=u<=mouthBorder;
  const taper=Math.max(0,1-(u/mouthBorder)**2);
  const falloff=inside?1:(cheekFade-u)/(cheekFade-mouthBorder);
  const convergence=.25+.75*taper;
  const bow=Math.exp(-((u-.125)**2)/.0046);
  const y=mix(row[0],mix(mouthCornerHeight,contour.y,convergence)+contour.bow*bow,falloff);
  return [side*row[1]*u,y,depthAt(sectionAt(y),u)-contour.relief*taper];
}
module.exports=function portrait(body){
  const front=[0,0,-1];
  const poly=(points,color,n=front)=>body.poly(points,color,n);
  const tri=(a,b,c,color,n=front)=>body.tri(a,b,c,color,n);
  const skin='#c18a65', liner='#192834';
  const sphereSide=(s,pt)=>[s*pt[0],pt[1],pt[2]];
  const field=(s,x,y,e)=>[s*x,y,facialDepth(x,y)-e];
  const facePatch=(s,pts,colour)=>poly(pts.map(([x,y,e])=>field(s,x,y,e)),colour);
  for(const side of [-1,1]){
    const rows=faceHeights.map(sectionAt);
    const lateral=subdivide(columns);
    for(let r=0;r<rows.length-1;r++){
      const a=rows[r],b=rows[r+1];
      for(let k=0;k<lateral.length-1;k++){
        const pt=(row,column)=>facePoint(row,lateral[column],side);
        const c1=pt(a,k), c2=pt(a,k+1), c3=pt(b,k+1), c4=pt(b,k);
        const outward=[side*lateral[k]*.55,0,-1];
        const temple=lateral[k]>=.915 && a[0]>=1.669 ||
          lateral[k]>=.83 && a[0]>=1.713;
        const tint=lateral[k+1]<=mouthBorder && mouthByHeight.has(a[0]) ? mouthByHeight.get(b[0])?.tint : null;
        const pigment=temple?'#463e38':tint||skin;
        tri(c1,c2,c3,pigment,outward);tri(c1,c3,c4,pigment,outward);
      }
      // Sagittal sections meet the face at the temple/jaw corners and form
      // the full occipital wrap beneath the cutaway helmet and ear housings.
      const wrap=row=>{
        const radius=row[1],start=row[8];
        return [[radius,row[0],start],[radius*.90,row[0],start+radius*.63],
          [radius*.58,row[0],start+radius*1.09],[0,row[0],start+radius*1.24]]
          .map(p=>sphereSide(side,p));
      };
      const p=wrap(a),q=wrap(b);
      for(let j=0;j<3;j++){
        const corners=[p[j],p[j+1],q[j+1],q[j]], normal=[side*(1-j*.36),0,.3+j*.35];
        const hairline=v=>v[1]-(1.644+.019*Math.pow(Math.abs(v[0])/.086,2));
        const clip=above=>{
          const loop=[];
          for(let n=0;n<4;n++){
            const from=corners[n],to=corners[(n+1)%4];
            const df=hairline(from),dt=hairline(to);
            if((df>=0)===above)loop.push(from);
            if((df<0)!==(dt<0))loop.push(from.map((v,k)=>mix(v,to[k],df/(df-dt))));
          }
          return loop;
        };
        const hair=clip(true),bare=clip(false);
        if(hair.length>=3)poly(hair,'#463e38',normal);
        if(bare.length>=3)poly(bare,skin,normal);
      }
    }
    // The lid outline follows the socket; iris and pupils are tucked inside
    // the almond aperture. Nothing is laid out on a camera-facing billboard.
    const centre=.035, eyeY=1.704, halfWidth=.0165;
    const upperHeight=.0043,lowerHeight=.0037;
    const eyePoint=(x,y,e)=>{
      const u=(x-centre)/halfWidth;
      return [side*x,y,facialDepth(x,y)-.0008-.0016*(1-u*u)+e];
    };
    const eyeLoop=[];
    for(let i=0;i<12;i++){
      const angle=i*Math.PI/6,u=Math.cos(angle),v=Math.sin(angle);
      eyeLoop.push(eyePoint(centre+halfWidth*u,eyeY+.001*u+v*(v>0?upperHeight:lowerHeight),0));
    }
    for(let i=0;i<12;i++){
      tri(eyePoint(centre,eyeY,0),eyeLoop[i],eyeLoop[(i+1)%12],'#d9cebd');
      const socket=(j)=>{
        const a=j*Math.PI/6,u=Math.cos(a),v=Math.sin(a);
        const x=centre+(halfWidth+.0037)*u;
        const y=eyeY+.001*u+v*(v>=0?.009:.0081);
        return field(side,x,y,.00035);
      };
      // Both lids connect to the orbital plane; their rim recedes into the
      // cheek instead of leaving the visible eyeball floating above the face.
      const j=(i+1)%12;
      poly([eyeLoop[i],eyeLoop[j],socket(j),socket(i)],skin);
    }
    const iris=(cx,cy,rx,ry,z,colour)=>{
      const ring=Array.from({length:12},(_,i)=>{
        const a=i*Math.PI/6;
        const x=cx+rx*Math.cos(a),u=(x-centre)/halfWidth;
        const h=Math.sqrt(Math.max(0,1-u*u))*.968;
        const y=Math.max(eyeY+.001*u-lowerHeight*h,
          Math.min(eyeY+.001*u+upperHeight*h,cy+ry*Math.sin(a)));
        return eyePoint(x,y,z);
      });
      for(let i=0;i<ring.length;i++)tri(eyePoint(cx,cy,z),ring[i],ring[(i+1)%ring.length],colour);
    };
    iris(centre,eyeY+.00045,.0062,.0061,-.00075,'#575443');
    iris(centre,eyeY+.0006,.0031,.00365,-.0011,'#28292a');
    iris(centre-.0015,eyeY+.002,.00085,.00085,-.0015,'#ede4d0');
    for(let i=0;i<6;i++){
      const upper=j=>eyeLoop[j], offset=(p,n)=>[p[0],p[1]+n,p[2]-.0012];
      const a=upper(i),b=upper(i+1);
      poly([offset(a,-.00015),offset(b,-.00015),offset(b,.00125),offset(a,.00125)],'#705247');
    }
    const brow=[[.016,1.715,.0024],[.025,1.718,.0042],[.040,1.721,.004],
      [.050,1.720,.0030],[.056,1.718,.0015]];
    for(let i=0;i+1<brow.length;i++){
      const [x0,y0,h0]=brow[i],[x1,y1,h1]=brow[i+1];
      facePatch(side,[[x0,y0,.002],[x1,y1,.002],[x1,y1+h1,.0025],[x0,y0+h0,.0025]],'#583f36');
    }
    // Nasal ala, nostril, vermilion and chin fold follow the underlying
    // nasomaxillary, philtral and mental planes.
    facePatch(side,[[.008,1.666,.001],[.013,1.672,.004],[.019,1.671,.003],
      [.021,1.665,.001],[.016,1.663,.002]],'#bc805e');
    facePatch(side,[[.009,1.666,.003],[.014,1.669,.006],[.018,1.667,.005],[.015,1.665,.005]],'#715147');
  }
  // Each shell band shares perimeter vertices. Lower edge descends around
  // the temples, sweeps up over the ear and lowers again at the nape.
  const courses=[
    [.091,.105,1.746,1],[.098,.109,1.753,1],[.100,.113,1.785,.70],
    [.092,.108,1.814,.30],[.074,.091,1.837,.12],[.043,.065,1.851,0],[.022,.036,1.855,0]];
  const shellPoint=(a,level,relief=0)=>{
    const i=Math.min(Math.floor(level),courses.length-2),t=level-i;
    const [width,depth,height,contour]=courses[i].map((v,k)=>mix(v,courses[i+1][k],t));
    const c=Math.cos(a),sn=Math.sin(a);
    const drop=.028*(1-c)/2+.027*Math.exp(-((Math.abs(c)-.43)**2)/.035);
    return [(width+relief)*sn,height-contour*drop+relief*Math.min(1,level/4),.001-(depth+relief)*c];
  };
  const shell=courses.map((_,j)=>Array.from({length:24},(_,i)=>shellPoint(i*Math.PI/12,j)));
  const shellColors=[liner,'#254b70','#244f76','#345675','#3e5c72','#435a6a'];
  for(let j=0;j<shell.length-1;j++){
    for(let i=0;i<24;i++){
      const next=(i+1)%24,a=(i+.5)*Math.PI/12;
      poly([shell[j][i],shell[j][next],shell[j+1][next],shell[j+1][i]],
        shellColors[j],[Math.sin(a),.17+j*.14,-Math.cos(a)]);
    }
  }
  poly(shell.at(-1),'#496b83',[0,1,0]);
  // Two forward bands and a swept side tile sit proud of the pressed inner
  // shell. Their crenellated lower boundaries and exposed gasket form a
  // continuous temple break. Individual tiles follow the shell's curvature.
  for(const s of [-1,1]){
    const panel=(stations,swatches)=>{
      const bands=stations.map(([angle,low,high])=>{
        const p=(level,relief)=>shellPoint(s*angle,level,relief);
        return [p(low,.0005),p(low+.10,.0044),p(mix(low,high,.57),.0053),
          p(high-.085,.0042),p(high,.0005)];
      });
      for(let j=0;j+1<bands.length;j++)for(let k=0;k<4;k++){
        const angle=(stations[j][0]+stations[j+1][0])*.5;
        poly([bands[j][k],bands[j+1][k],bands[j+1][k+1],bands[j][k+1]],
          swatches[k],[s*Math.sin(angle),.45,-Math.cos(angle)]);
      }
    };
    panel([[.126,2.35,5.12],[.37,2.34,5.35],[.61,2.45,5.25],[.87,2.58,4.97],
      [1.05,2.77,4.75],[1.17,3.13,4.51],[1.34,3.33,4.18]],
      ['#233e53','#2f6e99','#387ca5','#496f86']);
    panel([[.97,2.10,2.45],[1.17,2.05,2.63],[1.41,1.97,3.05],[1.72,1.96,3.59],
      [1.97,1.99,3.77],[2.18,2.07,3.72],[2.39,2.19,3.53]],
      ['#203346','#345570','#3e6986','#46667a']);
    // Forward peak projects 17 mm past the liner and sweeps down at the
    // outer brow, then recedes into a cutaway over the earcup.
    const browStations=[[0,1.750,1.743,.019],[.26,1.748,1.739,.023],[.48,1.744,1.733,.020],
      [.69,1.739,1.722,.015],[.88,1.734,1.713,.010],[1.06,1.730,1.709,.006],
      [1.23,1.726,1.710,.0035],[1.39,1.728,1.719,.002],[1.50,1.732,1.729,.001]];
    const brim=browStations.map(([a,top,bottom,reach])=>{
      const fx=s*Math.sin(a),fz=-Math.cos(a);
      const p=(w,d,y)=>[w*fx,y,.001+d*fz];
      return [p(.094,.109,top+.004),p(.101,.112+reach,top-.001),
        p(.100,.113+reach,bottom+.0015),p(.097,.112+reach,bottom),p(.091,.102,bottom+.003)];
    });
    for(let j=0;j+1<brim.length;j++){
      const a=(browStations[j][0]+browStations[j+1][0])*.5;
      poly([shellPoint(s*browStations[j][0],1.76,.001),shellPoint(s*browStations[j+1][0],1.76,.001),
        brim[j+1][0],brim[j][0]],'#254e71',[s*Math.sin(a),0,-Math.cos(a)]);
      for(let k=0;k<4;k++)
        poly([brim[j][k],brim[j+1][k],brim[j+1][k+1],brim[j][k+1]],
          ['#3f7da2','#285a80','#344657','#1c2a38'][k],[s*Math.sin(a),[1,.15,-.5,-1][k],-Math.cos(a)]);
    }
  }
  // Low-profile composite crown spine. Rails derive from a sagittal
  // section; the cross-section broadens at the crown and tapers at both
  // ends, with rolled bevels instead of an extruded rectangular block.
  const keelStations=[[-.109,1.786,.007],[-.110,1.803,.009],[-.102,1.821,.011],
    [-.087,1.840,.013],[-.065,1.852,.015],[-.035,1.858,.016],[0,1.859,.0165],
    [.038,1.858,.015],[.066,1.849,.013],[.087,1.834,.011],[.102,1.812,.010],
    [.110,1.784,.0075],[.109,1.760,.006]];
  const keel=keelStations.map(([z,y,w],i)=>{
    const p=keelStations[Math.max(0,i-1)],q=keelStations[Math.min(keelStations.length-1,i+1)];
    const len=Math.hypot(q[0]-p[0],q[1]-p[1]),ny=(q[0]-p[0])/len,nz=(p[1]-q[1])/len;
    return [[-1,0],[-.76,.0038],[0,.0046],[.76,.0038],[1,0]].map(([u,r])=>[w*u,y+r*ny,z+r*nz]);
  });
  for(let i=0;i+1<keel.length;i++)for(let k=0;k<4;k++){
    const n=[0,keel[i+1][1][2]-keel[i][1][2],keel[i][1][1]-keel[i+1][1][1]];
    poly([keel[i][k],keel[i+1][k],keel[i+1][k+1],keel[i][k+1]],
      ['#374c5b','#2c3c47','#293943','#394e5b'][k],n);
  }
  for(let i=0;i+1<keel.length;i++)for(const k of [0,4]){
    const join=p=>[p[0],p[1]-.008,p[2]*.965];
    poly([keel[i][k],keel[i+1][k],join(keel[i+1][k]),join(keel[i][k])],
      '#2b3c47',[k===0?-1:1,0,0]);
  }
  // Forehead stow: gasket, bevel and optically split glass on a wrapped
  // frame, leaving space below the frame for the brows and lids.
  for(const s of [-1,1]){
    const faceplate=(outline,zBias,color)=>{
      poly(outline.map(([x,y])=>[s*x,y,-.117+.45*x-.018+zBias]),color,[s*.45,.07,-1]);};
    const frame=[[.004,1.754],[.010,1.788],[.020,1.792],[.068,1.785],
      [.083,1.772],[.077,1.752],[.069,1.748],[.027,1.749],[.018,1.755]];
    const ring=(scale,depth)=>frame.map(([x,y])=>{
      const bx=mix(.043,x,scale),by=mix(1.768,y,scale);
      return [s*bx,by,-.135+.45*bx+depth];
    });
    const seals=[ring(.99,.007),ring(1.02,.001),ring(.96,-.0033),ring(.79,-.0044)];
    for(let k=0;k<seals.length-1;k++)
      for(let j=0;j<frame.length;j++){
        const n=(j+1)%frame.length;
        poly([seals[k][j],seals[k][n],seals[k+1][n],seals[k+1][j]],
          ['#253644','#465663','#1b2935'][k],
          [s*(frame[j][0]-.043)*12,(frame[j][1]-1.768)*30,-.55]);
      }
    const glass=seals.at(-1), peak=[s*.042,1.770,-.135+.45*.042-.008];
    for(let j=0;j<glass.length;j++)tri(peak,glass[j],glass[(j+1)%glass.length],
      ['#347faa','#4194b5','#3e92bb','#347fad','#28618b','#2a5d7e','#2b5574','#2d6284','#317ba6'][j]);
    faceplate([[.025,1.782],[.030,1.783],[.059,1.779],[.053,1.778]],-.0072,'#7dc8d2');
    const temple=[
      [[.079,1.775,-.100],[.084,1.760,-.097]],
      [[.096,1.767,-.062],[.098,1.753,-.060]],
      [[.101,1.762,-.017],[.103,1.747,-.017]],
      [[.096,1.758,.035],[.097,1.744,.036]],
      [[.080,1.748,.068],[.081,1.737,.068]],
      [[.055,1.745,.094],[.055,1.734,.095]],
      [[.027,1.744,.109],[.027,1.733,.110]],
      [[0,1.744,.113],[0,1.733,.114]]
    ].map(pair=>pair.map(p=>sphereSide(s,p)));
    for(let j=0;j+1<temple.length;j++){
      const a=temple[j],b=temple[j+1];
      poly([a[0],b[0],b[1],a[1]],j===1?'#384b5b':'#293642',[s,.15,0]);
      if(j===1){
        const lerpV=(a,b,t)=>a.map((v,k)=>mix(v,b[k],t));
        const edge=lerpV(a[0],a[1],.25),far=lerpV(b[0],b[1],.25);
        poly([a[0],b[0],far,edge].map(p=>[p[0]+s*.0006,p[1],p[2]]),'#566979',[s,0,0]);
      }
    }
    // Earcup and earseal use nested chamfered planes shaped around the jaw
    // hinge. A rear cable inlet and suspension tongue join the shell.
    const shape=[[.013,1.738],[-.026,1.733],[-.043,1.717],[-.042,1.681],
      [-.026,1.662],[.006,1.665],[.027,1.683],[.030,1.711]];
    const cap=(offset,scale)=>shape.map(([z,y])=>[s*offset,1.700+(y-1.700)*scale,-.008+(z+.008)*scale]);
    const rings=[cap(.079,1.02),cap(.096,1.03),cap(.104,.86),cap(.109,.66)];
    for(let j=0;j<3;j++){
      for(let i=0;i<shape.length;i++){
        const k=(i+1)%shape.length;
        poly([rings[j][i],rings[j][k],rings[j+1][k],rings[j+1][i]],
          [liner,'#324759','#41607a'][j],[s*.1,(rings[j][i][1]-1.7)*20,rings[j][i][2]*24]);
      }
    }
    poly(rings[3],'#273d50',[s,0,0]);
    const sideplate=(outline,x,color)=>poly(outline.map(([z,y])=>[s*x,y,z]),color,[s,0,0]);
    sideplate([[-.018,1.713],[.007,1.710],[.010,1.706],[-.019,1.709]],.1096,'#50aecd');
    const strap=[sphereSide(s,[.086,1.688,-.025]),sphereSide(s,[.082,1.664,-.046]),
      sphereSide(s,[.062,1.626,-.075]),sphereSide(s,[.039,1.603,-.078])];
    for(let i=0;i<strap.length-1;i++){
      const p=strap[i],q=strap[i+1];
      poly([p,q,[q[0]+s*.002,q[1]-.005,q[2]+.006],[p[0]+s*.002,p[1]-.005,p[2]+.006]],'#35404a',[s,.1,-.25]);
    }
  }
  poly([[-.013,1.776,-.132],[-.009,1.778,-.139],[.009,1.778,-.139],
    [.013,1.776,-.132],[.008,1.770,-.139],[-.008,1.770,-.139]],'#334857');
  // Enclosed, tapered microphone boom routed from the wearer’s left seal.
  const path=[[-.101,1.685,-.025],[-.100,1.666,-.056],[-.081,1.647,-.083],
    [-.055,1.643,-.108],[-.040,1.645,-.108]];
  for(let i=0;i<path.length-1;i++){
    const r=i===3?.0045:.0027;
    for(let k=0;k<5;k++){
      const corner=(p,n)=>[p[0],p[1]+r*Math.cos(n*Math.PI*.4),p[2]+r*Math.sin(n*Math.PI*.4)];
      const normal=[0,Math.cos((k+.5)*Math.PI*.4),Math.sin((k+.5)*Math.PI*.4)];
      poly([corner(path[i],k),corner(path[i],k+1),corner(path[i+1],k+1),corner(path[i+1],k)],'#26333b',normal);
    }
  }
};
