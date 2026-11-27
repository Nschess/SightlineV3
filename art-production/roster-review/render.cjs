'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { createCanvas, loadImage } = require('@napi-rs/canvas');
const { createAshfall } = require('../ashfall-stylized/build.cjs');
const { importReview, currentRig } = require('../../tools/review-riptide-glb.cjs');
const { decodeAtlas, renderFrames } = require('../../tools/render-riptide-glb-review.cjs');

const root = path.resolve(__dirname, '../..');
const before = 'ed2243eb440b0cf38fd26d546a03c25e7f0b169c';
const gameAssets = 'AndroidProject/app/src/main/assets/www';
const names = ['Riptide', 'Ashfall', 'Walker', 'Brute', 'Sprinter', 'Spitter'];
const pivots = [[0,0,0],[-.14,.85,0],[.14,.85,0]];
function hollowedRig(scale) {
  return { scale, parts: Object.fromEntries(['Body','Left leg','Right leg'].map((name, i) =>
    [name, pivots[i].map((value, axis) => value * scale[axis])])) };
}
const sources = [
  ['riptide', gameAssets + '/riptide-stylized.glb', currentRig()],
  ['ashfall', gameAssets + '/ashfall-stylized.glb', createAshfall().bind.rig],
  ['walker', 'art-production/walker-live/walker-0.glb', hollowedRig([1,1,1])],
  ['brute', 'art-production/brute-native/brute-0.glb', hollowedRig([1.4,1.28,1.4])],
  ['sprinter', 'art-production/sprinter-native/sprinter-0.glb', hollowedRig([.9,1,.9])],
  ['spitter', 'art-production/spitter-native/spitter-0.glb', hollowedRig([.88,1.05,.88])]
];
async function render(dest) {
  fs.mkdirSync(dest, { recursive:true });
  const views = [['three-quarter',28,1.12,2.54], ...[10,20,30].map(d => [d+'m',0,1.1,0,d])];
  const faceViews = [[1.65,.55,0],[1.65,.55,0],[1.63,.52,0],[2.1,.62,-.06],[1.54,.52,.025],[1.61,.64,-.025]];
  for (const [index,[family,file,rig]] of sources.entries()) {
    const prior = execFileSync('git', ['show',before+':'+file], { cwd:root,maxBuffer:16e6 });
    const next = fs.readFileSync(path.join(root,file));
    const models = [prior,next].map((bytes,i) => {
      const asset = importReview(bytes,rig,family);
      return { name:i ? 'Roster candidate' : 'Before polish', asset, texture:decodeAtlas(asset.image) };
    });
    const [center,span,x] = faceViews[index];
    renderFrames(path.join(dest,family),models,[...views,['face',10,center,span,0,x]],{
      selfShadow:true,method:'Matched software renders of game-bound GLBs. Distance panels are 1:1 crops.'
    });
  }
  for (const [view,width,height] of [['three-quarter',640,1050],['face',830,1050],
    ['10m',176,244],['20m',126,140],['30m',100,106]]) {
    const scale = view==='face' ? .50 : view==='three-quarter' ? .50 : 1;
    const panelWidth = Math.ceil(width * scale);
    const panelHeight = Math.ceil(height * scale);
    const sheet = createCanvas(104 + names.length * panelWidth, 46 + panelHeight * 2 + 10);
    const ink = sheet.getContext('2d');
    ink.fillStyle='#17202a';ink.fillRect(0,0,sheet.width,sheet.height);
    ink.fillStyle='#f0ece2';ink.font='17px sans-serif';
    ink.fillText('Before',12,69);ink.fillText('After',12,74+panelHeight);
    for (const [index,[family]] of sources.entries()) {
      const x = 104 + index * panelWidth;
      ink.fillText(names[index],x+9,30);
      for (let row=0;row<2;row++) {
        const image = await loadImage(path.join(dest,family,(row+1)+'-'+view+'.png'));
        ink.drawImage(image,Math.floor((image.width-width)/2),Math.floor((image.height-height)/2),
          width,height,x,42+row*(panelHeight+5),panelWidth,panelHeight);
      }
    }
    fs.writeFileSync(path.join(dest,view+'.png'),sheet.toBuffer('image/png'));
  }
}

const dest = process.argv[2];
if (!dest) throw Error('Usage: node art-production/roster-review/render.cjs NEW_OUTPUT_DIRECTORY');
render(dest).catch(error => { console.error(error);process.exitCode=1; });
