'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {encodePng} = require('../../tools/render-riptide-glb-review.cjs');

const out = process.argv[2];
if (!out) throw Error('Usage: node prepare.cjs <working-directory>');
fs.mkdirSync(out,{recursive:true});

const size=256;
const maps=Object.fromEntries(['color','finish','normal'].map(key=>[key,Buffer.alloc(size*size*3)]));
const clamp=(n)=>Math.max(0,Math.min(1,n));
const smooth=(n,a,b)=>{const t=clamp((n-a)/(b-a));return t*t*(3-2*t);};
const band=(n,a,b,edge)=>smooth(n,a-edge,a)*(1-smooth(n,b,b+edge));
const line=(n,w)=>Math.exp(-((n/w)**2));
const byte=(n)=>Math.round(clamp(n/255)*255);
const base=(color,rough,metal,h=0)=>({color,rough,metal,h});
const regions=[
  {rect:[4,4,248,59],bounds:[-188,49,10,55],paint:slide},
  {rect:[4,71,248,155],bounds:[-175,68,-135,17],paint:frame},
  {rect:[4,233,72,19],paint:(x,y)=>base([204,209,213].map(v=>v+3*Math.sin(y*7)),146,91)},
  {rect:[84,233,56,19],paint:()=>base([167,170,163],219,3)},
  {rect:[148,233,40,19],paint:()=>base([134,143,151],197,26)},
  {rect:[196,233,56,19],paint:(x,y)=>base([154,160,152].map(v=>v+3*Math.sin(x*15)*Math.sin(y*19)),233,0)}
];

function slide(z,y){
  const cheeks=band(z,-111,-20,3);
  const rail=band(y,22.9,24.3,.65);
  const inlay=band(z,-108,-84,1.4)*band(y,28.8,31.1,.8);
  // Paired chevrons echo the original maker panel without mirrored lettering.
  const zig=(center)=>line(z-center-.90*Math.abs(y-34.1),1.2)*band(y,29,39,1.1);
  const mark=zig(-108)+zig(-102);
  const texture=Math.sin(y*4.1+z*.025)+.46*Math.sin(y*12.6+z*.081);
  const brightness=192+texture*2+17*rail-15*inlay+36*mark;
  return base([brightness-6,brightness,brightness+5],148+10*cheeks,64+11*rail,
    .08*rail-.10*inlay);
}

function frame(z,y){
  const shift=z+.21*(y+82);
  const grip=band(shift,14,46,4)*band(y,-118,-59,3);
  const rib=(center)=>band(y+.13*(z-28),center,center+3.3,.9)*grip;
  const relief=rib(-111)+rib(-100)+rib(-89)+rib(-78)+rib(-67);
  const micro=(Math.cos(shift*2.1)*Math.sin(y*1.9))*(2+4*grip);
  const rail=band(z,-161,-75,2)*line(y-1.0-.055*(z+145),1.0);
  const channel=band(z,-153,-89,2)*line(y-7.1-.055*(z+145),1.9);
  const shoulder=band(z,-29,40,3)*line(y+2+.027*z,1.35);
  const pad=band(z,-5,20,2)*band(y,-21,-6,2);
  const ring=line(Math.hypot(1.06*(z-11),y+10)-3.55,.68);
  const head=1-smooth(Math.hypot(1.06*(z-11),y+10),2.4,3.05);
  const ceramic=band(z,26,38,1)*band(y,-7,-4.1,.7);
  const v=167+micro-24*grip+38*relief+25*rail-28*channel+17*shoulder-24*pad-46*ring+30*head;
  return base([v+3+49*ceramic,v+1-21*ceramic,v-7-32*ceramic],
    215+17*grip-27*relief-22*head,9*head,.35*relief+.19*rail-.25*channel-.05*pad-.24*ring);
}

const put=(target,index,r,g,b)=>{
  target[index]=byte(r);
  target[index+1]=byte(g);
  target[index+2]=byte(b);
};
for(const {rect:[u,v,w,h],bounds,paint} of regions){
  const [z0,z1,y0,y1]=bounds||[0,100,0,100];
  const dx=(z1-z0)/(w-1),dy=(y1-y0)/(h-1);
  for(let j=-3;j<h+3;j++){
    for(let i=-3;i<w+3;i++){
      const z=z0+dx*Math.min(w-1,Math.max(0,i)),y=y1-dy*Math.min(h-1,Math.max(0,j));
      const index=((v+j)*size+u+i)*3;
      const {color,rough,metal}=paint(z,y);
      const sx=(paint(z+dx,y).h-paint(z-dx,y).h)/(2*dx);
      const sy=(paint(z,y+dy).h-paint(z,y-dy).h)/(2*dy);
      const length=Math.hypot(sx,sy,1);
      put(maps.color,index,...color);
      put(maps.finish,index,255,rough,metal);
      put(maps.normal,index,128-127*sx/length,128-127*sy/length,128+127/length);
    }
  }
}
for(const [key,pixels] of Object.entries(maps))
  fs.writeFileSync(path.join(out,key+'.png'),encodePng(size,size,pixels));
