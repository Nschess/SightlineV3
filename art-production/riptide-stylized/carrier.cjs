'use strict';

// Riptide's vest follows the rib cage. All dimensions below are authored in
// metres. The front and rear patterns use the same fitted cross-sections as
// the shell underneath, including their clipped corners.
module.exports = function buildCarrier(body) {
  const cloth = '#354859', seam = '#22303b', charcoal = '#27343d';
  const undercut = '#18242c', web = '#415662', webEdge = '#596c77';
  const graphite = '#394b59', slate = '#526777', lip = '#768895';
  const blue = '#148ac2', glass = '#48c9e8';
  const outline = [[0, -1], [.50, -.965], [.84, -.76], [1, -.32],
    [1, .34], [.84, .79], [.5, .95], [0, 1], [-.5, .95],
    [-.84, .79], [-1, .34], [-1, -.32], [-.84, -.76], [-.5, -.965]];
  const mix = (a, b, t) => a + (b - a) * t;
  const mean = points => points[0].map((_, k) => points.reduce((s, p) => s + p[k], 0) / points.length);

  // A station contains height, half breadth, front reach and back reach.
  function section(stations, y) {
    for (let i = 1; i < stations.length; i++) {
      if (y > stations[i][0]) continue;
      const lo = stations[i - 1], hi = stations[i];
      const t = Math.max(0, (y - lo[0]) / (hi[0] - lo[0]));
      return lo.map((v, k) => mix(v, hi[k], t));
    }
    return stations.at(-1);
  }
  function envelope(stations, fabric, hem = fabric) {
    const rings = stations.map(([y, w, f, b]) =>
      outline.map(([x, z]) => [x * w, y, z * (z < 0 ? f : b)]));
    for (let row = 1; row < rings.length; row++) {
      for (let i = 0; i < outline.length; i++) {
        const k = (i + 1) % outline.length;
        const quad = [rings[row-1][i], rings[row-1][k], rings[row][k], rings[row][i]];
        const mid = mean(quad);
        body.poly(quad, row === 1 ? hem : fabric, [mid[0], 0, mid[2]]);
      }
    }
    body.poly(rings[0], hem, [0, -1, 0]);
    body.poly(rings.at(-1), fabric, [0, 1, 0]);
  }
  function skinZ(stations, x, y, side) {
    const [, w, f, b] = section(stations, y);
    const alpha = Math.min(1, Math.abs(x / w));
    const points = side < 0 ? [[0,1],[.5,.965],[.84,.76],[1,.32]] :
      [[0,1],[.5,.95],[.84,.79],[1,.34]];
    for (let i = 1; i < points.length; i++) {
      if (alpha > points[i][0]) continue;
      const [ax,az] = points[i-1], [bx,bz] = points[i];
      return side * (side < 0 ? f : b) * mix(az,bz,(alpha-ax)/(bx-ax));
    }
  }
  // Pattern outlines are convex. Each cut piece has its own rolled seam,
  // front plane and depth. Top rims catch the key light, lower rims recede.
  function patch(stations, side, pattern, depths, colors) {
    const [floor, rim, peak] = depths, [faceColor, edgeColor, edgeLight = edgeColor] = colors;
    const c = mean(pattern);
    const xyz = ([x,y], extra) => [x, y, skinZ(stations,x,y,side)+side*extra];
    const base = pattern.map(p=>xyz(p,floor)), outer = pattern.map(p=>xyz(p,rim));
    const inner = pattern.map(p=>xyz([mix(c[0],p[0],.89),mix(c[1],p[1],.89)],peak));
    const center = xyz(c,peak+.001);
    for (let i=0; i<pattern.length; i++) {
      const j=(i+1)%pattern.length, a=pattern[i], b=pattern[j];
      const ox=(a[0]+b[0])*.5-c[0], oy=(a[1]+b[1])*.5-c[1];
      if (rim > floor) body.poly([base[i],base[j],outer[j],outer[i]],edgeColor,[ox,oy,0]);
      body.poly([outer[i],outer[j],inner[j],inner[i]],oy > .001 ? edgeLight : edgeColor,[ox,oy,side*.1]);
      body.tri(inner[i],inner[j],center,faceColor,[0,0,side]);
    }
  }
  function dye(stations, side, pattern, depth, color) {
    const verts = pattern.map(([x,y])=>[x,y,skinZ(stations,x,y,side)+side*depth]);
    body.poly(verts,color,[0,0,side]);
  }
  function clipped(x,y,w,h,bevel) {
    const l=x-w/2,r=x+w/2,t=y+h/2,b=y-h/2,c=bevel;
    return [[l+c,b],[r-c,b],[r,b+c],[r,t-c],[r-c,t],[l+c,t],[l,t-c],[l,b+c]];
  }
  function mirror(pattern, sign) { return pattern.map(([x,y])=>[sign*x,y]); }

  // The trouser seat must taper inside the femoral sections. A broad,
  // horizontal lower ring made a rigid shelf over the thighs in profile.
  const trousers=[[.819,.042,.079,.081],[.850,.114,.102,.111],[.886,.153,.115,.131],
    [.924,.161,.119,.13],[.967,.147,.11,.107]];
  const tunic=[[.916,.156,.109,.112],[.942,.16,.122,.121],[.963,.154,.115,.121],
    [1.018,.153,.112,.118],[1.075,.146,.102,.104],[1.16,.16,.111,.119],
    [1.25,.183,.13,.143],[1.365,.208,.144,.145],[1.435,.217,.119,.129],
    [1.471,.19,.098,.104],[1.506,.116,.069,.074],[1.515,.062,.055,.055]];
  const carrier=[[1.018,.147,.119,.126],[1.03,.161,.131,.145],
    [1.113,.169,.145,.149],[1.22,.19,.152,.164],[1.33,.199,.159,.158],
    [1.394,.186,.151,.141],[1.438,.150,.121,.116],[1.465,.107,.094,.092]];
  const belt=[[.932,.163,.124,.129],[.943,.168,.129,.135],[.989,.163,.124,.126],
    [1.00,.155,.119,.119]];
  envelope(trousers, '#354c61', '#263d55');
  envelope(tunic,cloth,webEdge);
  envelope(carrier,charcoal,graphite);
  envelope(belt,undercut,web);
  envelope([[1.485,.071,.065,.056],[1.525,.063,.062,.062],
    [1.566,.059,.056,.06],[1.597,.060,.056,.06]],'#aa7357');

  // The collar flares into the tunic seam at its root. The opening drops at
  // the throat and wraps closer around the neck, leaving the jaw clear.
  const neckline = [outline[0],[.10,-.99],[.22,-.984],...outline.slice(1),[-.22,-.984],[-.10,-.99]];
  const collar = neckline.map(([x,z])=>{
    const front = Math.max(0,-z), tip = Math.abs(x) < .05 && front > .95;
    const top = 1.582 - .029 * front**3 - (tip ? .008 : 0) - .003*Math.max(0,z);
    return [
      [x*.092,1.481+.011*Math.abs(x),z*.082],
      [x*.076,mix(1.501,top,.48),z*.075],
      [x*.072,top-.005,z*.069],
      [x*.069,top,z*.0665],
      [x*.064,top-.0015,z*.062],
      [x*.056,top-.019,z*.0545]
    ];
  });
  for(let i=0;i<neckline.length;i++){
    const j = (i+1)%neckline.length;
    const [x,z] = mean([neckline[i],neckline[j]]);
    const a=collar[i], b=collar[j], front=z < -.90;
    const colors=[front ? seam : cloth, front ? graphite : '#304353',
      '#3b505d', '#435865', undercut];
    for(let row=0;row<colors.length;row++){
      const inward = row === 4 ? -1 : 1;
      body.poly([a[row],b[row],b[row+1],a[row+1]],colors[row],
        [x*inward, row >= 2 ? 1 : .08, z*inward]);
    }
    // Raised dark closure sewn to the collar's right front panel.
    if(i===0 || i===1){
      const inset = (point,lift) => [point[0],point[1],point[2]-lift];
      body.poly([inset(a[0],.001),inset(b[0],.001),inset(b[1],.001),
        inset(a[1],.001)],undercut,[0,0,-1]);
      body.poly([inset(a[1],.001),inset(b[1],.001),inset(b[2],.001),
        inset(a[2],.001)],i===0 ? '#23323b' : '#304451',[0,0,-1]);
    }
  }

  for(const hand of [-1,1]){
    // Woven shoulder bridge travels completely over the shoulder.
    const strap=[[1.38,-.143,.122],[1.43,-.119,.139],[1.465,-.098,.144],
      [1.485,-.068,.141],[1.497,-.025,.13],[1.49,.031,.134],
      [1.469,.086,.141],[1.427,.127,.135],[1.395,.15,.121]];
    for(let i=1;i<strap.length;i++){
      const a=strap[i-1],b=strap[i];
      const pt=(s,width,drop=0)=>[hand*(s[2]+width),s[0]-drop,s[1]];
      const n=[0,.25,Math.sign(a[1]+b[1])];
      body.poly([pt(a,-.025),pt(a,.026),pt(b,.026),pt(b,-.025)],web,n);
      body.poly([pt(a,.026),pt(b,.026),pt(b,.026,.009),pt(a,.026,.009)],seam,[hand,0,0]);
    }
    patch(carrier,-1,mirror([[.107,1.385],[.154,1.398],[.163,1.417],[.121,1.43]],hand),
      [.002,.009,.014],[webEdge,undercut,lip]);
    dye(carrier,-1,mirror([[.119,1.402],[.143,1.407],[.144,1.414],[.12,1.409]],hand),.019,blue);

    const flank=[[.115,1.197],[.164,1.211],[.181,1.260],[.175,1.307],
      [.138,1.294],[.106,1.252]];
    patch(carrier,-1,mirror(flank,hand),[0,.004,.013],[graphite,seam,webEdge]);
    for(const y of [1.079,1.104,1.133]){
      const band=[[.121,y],[.163,y+.007],[.163,y+.020],[.120,y+.014]];
      dye(carrier,-1,mirror(band,hand),.006,web);
      dye(carrier,1,mirror(band,hand),.006,web);
    }
    // A rear blade tapers toward the lower back. The spine channel between
    // the blades stays clear for drainage and flexion.
    patch(carrier,1,mirror([[.012,1.158],[.058,1.144],[.112,1.183],[.160,1.295],
      [.144,1.37],[.094,1.403],[.018,1.369]],hand),[0,.010,.030],[graphite,undercut,webEdge]);
    patch(carrier,1,mirror([[.023,1.29],[.066,1.308],[.143,1.354],[.104,1.386],
      [.026,1.354]],hand),[.028,.031,.037],[slate,graphite,lip]);
    dye(carrier,1,mirror([[.074,1.338],[.115,1.362],[.108,1.369],[.068,1.346]],hand),.040,blue);
    patch(belt,-1,mirror(clipped(.121,.964,.022,.059,.004),hand),[.001,.004,.009],
      [webEdge,undercut,graphite]);
    // Directional cloth folds run out of the belt at the iliac crest.
    dye(trousers,-1,mirror([[.069,.921],[.137,.896],[.15,.884],[.125,.892]],hand),.002,'#4b6070');
  }

  const plastron=[[-.119,1.20],[-.087,1.177],[.087,1.177],[.119,1.20],[.114,1.285],
    [.084,1.312],[-.084,1.312],[-.114,1.285]];
  patch(carrier,-1,plastron,[.001,.007,.012],[graphite,undercut,webEdge]);
  for(const y of [1.215,1.246,1.277]){
    for(const x of [-.071,0,.071]){
      dye(carrier,-1,clipped(x,y,.057,.011,.002),.016,webEdge);
    }
  }
  // A continuous folded plate, built across the breastbone. The broad
  // centre has a flat face; side returns wrap away from the arm openings.
  const plateStations=[
    [1.312,.126,-.177],[1.319,.149,-.180],[1.337,.162,-.182],
    [1.393,.160,-.177],[1.422,.129,-.158],[1.448,.094,-.138],[1.452,.091,-.134]
  ];
  const plateZ=(x,y)=>{
    const [,width,z]=section(plateStations,y);
    const distance=Math.abs(x)/width;
    return z+.004*Math.max(0,distance-.44)+.061*Math.max(0,distance-.68);
  };
  const span=[-1,-.68,-.44,.44,.68,1];
  const rows=plateStations.map(([y,width])=>span.map(t=>[t*width,y,plateZ(t*width,y)]));
  for(let row=1;row<rows.length;row++){
    for(let column=1;column<span.length;column++){
      const previous=rows[row-1],current=rows[row];
      const edge=column===1||column===span.length-1;
      const tint=row===1?undercut:row===rows.length-1?webEdge:edge?graphite:'#465a68';
      body.poly([previous[column-1],previous[column],current[column],current[column-1]],tint,[0,0,-1]);
    }
    for(const index of [0,span.length-1]){
      const a=rows[row-1][index],b=rows[row][index];
      const back=p=>[p[0],p[1],skinZ(carrier,p[0],p[1],-1)];
      body.poly([a,b,back(b),back(a)],seam,[Math.sign(a[0]),0,0]);
    }
  }
  function plateMark(points,color,offset=.001){
    // Clip paint to the bends in the underlying shell. A single quad over
    // the changing upper-plate slope would disappear behind its own plate.
    const clip=(polygon,height,above)=>{
      const result=[];
      for(let i=0;i<polygon.length;i++){
        const a=polygon[i],b=polygon[(i+1)%polygon.length];
        const inside=p=>above?p[1]>=height:p[1]<=height;
        if(inside(a)) result.push(a);
        if(inside(a)!==inside(b)) result.push([mix(a[0],b[0],(height-a[1])/(b[1]-a[1])),height]);
      }
      return result;
    };
    for(let row=1;row<plateStations.length;row++){
      const segment=clip(clip(points,plateStations[row-1][0],true),plateStations[row][0],false);
      if(segment.length>=3) body.poly(segment.map(([x,y])=>[x,y,plateZ(x,y)-offset]),color,[0,0,-1]);
    }
  }
  // The crest sits inside the upper face, with a shared mitred join at
  // each stroke corner, so the two crests print continuously in silhouette.
  plateMark(clipped(0,1.388,.125,.044,.007),'#24323c');
  const stroke=(points,w,color)=>{
    const normals=points.slice(1).map(([x,y],i)=>{
      const [u,v]=points[i],length=Math.hypot(x-u,y-v);
      return [(v-y)/length,(x-u)/length];
    });
    const rails=points.map(([x,y],i)=>{
      const a=normals[Math.max(0,i-1)],b=normals[Math.min(i,normals.length-1)];
      const scale=w/(1+a[0]*b[0]+a[1]*b[1]),u=(a[0]+b[0])*scale,v=(a[1]+b[1])*scale;
      return [[x-u,y-v],[x+u,y+v]];
    });
    for(let i=1;i<rails.length;i++){
      plateMark([rails[i-1][0],rails[i][0],rails[i][1],rails[i-1][1]],color,.0038);
    }
  };
  stroke([[-.048,1.392],[-.026,1.389],[-.005,1.400],[.012,1.401],[.037,1.393]],.0035,glass);
  stroke([[-.038,1.381],[-.016,1.378],[.008,1.389],[.021,1.390],[.045,1.384]],.0030,blue);
  for(const hand of [-1,1]){
    plateMark(mirror([[.116,1.351],[.145,1.352],[.149,1.358],[.120,1.357]],hand),undercut,.002);
    plateMark(mirror([[.115,1.343],[.138,1.344],[.142,1.348],[.119,1.347]],hand),graphite,.002);
  }

  // Three sewn magazine cells share a backing. An oversailing fabric flap,
  // a gusset shadow and one narrow pull are repeated at the same interval.
  patch(carrier,-1,clipped(0,1.123,.274,.148,.020),[0,.007,.009],[seam,undercut,web]);
  for(const x of [-.088,0,.088]){
    patch(carrier,-1,clipped(x,1.116,.081,.127,.012),[.007,.029,.037],[web,undercut,webEdge]);
    patch(carrier,-1,clipped(x,1.157,.084,.061,.008),[.032,.041,.045],[graphite,seam,webEdge]);
    dye(carrier,-1,clipped(x,1.150,.016,.042,.002),.048,glass);
    dye(carrier,-1,clipped(x,1.078,.058,.005,.001),.039,'#73848a');
  }
  patch(belt,-1,clipped(0,.97,.142,.07,.011),[0,.018,.024],['#a48251','#67553d','#c4a77b']);
  patch(belt,-1,clipped(0,.983,.14,.034,.007),[.022,.026,.029],['#bb9a67','#82704f','#d1b68c']);
  dye(belt,-1,clipped(.036,.97,.013,.047,.002),.032,'#66583e');
  patch(carrier,1,clipped(0,1.116,.197,.062,.015),[0,.008,.015],[web,seam,webEdge]);

  // Split fly and hip gathers connect the two upper trouser legs under the
  // web belt. Follow the front of each hip around to the outside seam.
  patch(trousers,-1,[[-.019,.916],[.022,.917],[.018,.852],[.004,.835],[-.019,.846]],
    [0,.0015,.003],['#394c5a','#2a3945','#495d68']);
  for(const hand of [-1,1]){
    const hipGather=[[.041,.921],[.109,.913],[.147,.896],[.134,.893],[.091,.902]];
    dye(trousers,-1,mirror(hipGather,hand),.004,'#526473');
    dye(trousers,-1,mirror([[.065,.883],[.112,.875],[.144,.859],[.106,.866]],hand),.003,'#25343f');
    dye(trousers,1,mirror([[.002,.888],[.084,.915],[.142,.916],
      [.139,.911],[.082,.910],[.002,.883]],hand),.0035,'#304254');
    dye(trousers,1,mirror([[.005,.849],[.016,.854],[.046,.871],[.026,.862]],hand),.003,'#465e70');
  }
  // One gusseted radio sleeve at the flank. Its back wall is sunk into the
  // belt and carrier side. The collar at its mouth folds over the contents.
  const holsterRows=[[.961,.16,.028,.035],[.974,.17,.035,.038],
    [1.041,.177,.037,.040],[1.087,.181,.032,.039],[1.097,.176,.029,.036]];
  const pocketRings=holsterRows.map(([y,x,w,d])=>
    outline.map(([u,v])=>[-x-u*w,y,-.026+v*d]));
  for(let row=1;row<pocketRings.length;row++) for(let i=0;i<outline.length;i++){
    const j=(i+1)%outline.length;
    body.poly([pocketRings[row-1][i],pocketRings[row-1][j],pocketRings[row][j],pocketRings[row][i]],
      row===3 ? graphite : (row===4 ? webEdge : charcoal),[-outline[i][0],0,outline[i][1]]);
  }
  body.poly(pocketRings[0],undercut,[0,-1,0]);
  body.poly(pocketRings.at(-1),undercut,[0,1,0]);
};
