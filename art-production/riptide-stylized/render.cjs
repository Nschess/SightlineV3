'use strict';
const path=require('node:path');
const {renderComparisons}=require('../../tools/render-riptide-glb-review.cjs');
const starter=path.resolve(__dirname,'../riptide-blender-starter');
const [candidate,out,option,approved]=process.argv.slice(2);
if(!candidate||!out || ![undefined,'--proof','--watchline','--compare-approved'].includes(option) ||
  (option==='--compare-approved'&&!approved))
  throw Error('Usage: node render.cjs MODEL.glb NEW_OUTPUT_DIRECTORY [--proof|--watchline|--compare-approved APPROVED.glb]');
const views=[
  ['front',0,.95,2.04], ['face',-12,1.714,.38], ['three-quarter',-32,.95,2.04],
  ['carrier',-14,1.302,.73], ['side',90,.95,2.04], ['rear',180,.95,2.04],
  ['silhouette',0,.95,2.04], ...[5,10,20,30].map(d=>[d+'m',0,.94,0,d])
];
const refinementViews=[
  ['shoulder',-55,1.408,.52],['lower-kit',-55,.455,1],
  ['boot',-58,.16,.54]
];
renderComparisons(['--bind',path.join(starter,'rig/riptide-bind-contract.json'),out,
  approved||path.join(starter,'references/build21-original-reference.glb'),
  ...(option==='--watchline'?[path.join(starter,'references/watchline-procedural-review.glb')]:[]),candidate],
  option==='--watchline'?[views[0],views[1],views[2]]:option==='--proof'?views.slice(0,4):
    approved?[...views,...refinementViews]:views,
  {selfShadow:true});
