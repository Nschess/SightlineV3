'use strict';

const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {Part,paletteAtlas,createAsset:createRiptide}=require('../riptide-stylized/build.cjs');
const {glb}=require('../riptide-stylized/encode.cjs');
const {validateHuman}=require('./validate.cjs');
const {readBind}=require('./bind.cjs');
const {sculpt,clothDyes,fieldClothDye,equipmentDye,surfaces}=require('./sculpt.cjs');
const approved=path.resolve(__dirname,'../../AndroidProject/app/src/main/assets/www/riptide-stylized.glb');

function createAshfall(){
  const expected=fs.readFileSync(approved);
  // The frozen sculpt precedes both approved uniform passes.
  const {createUniform}=require('../rivet-skeletal-review/build-individual-uniform.cjs');
  const {buildNativeUniform}=require('../rivet-skeletal-review/build-military-roster.cjs');
  const frozen='da546c34f4880b659e049f3afcbfce7c207dca8850535126d7667d55f4c8e0bf';
  const sculptBytes=createRiptide().bytes;
  assert.equal(require('node:crypto').createHash('sha256').update(sculptBytes).digest('hex'),frozen);
  const uniform=createUniform(sculptBytes,'riptide',frozen);
  assert.ok(buildNativeUniform(uniform.bytes,'riptide').equals(expected),'Riptide uniform differs from deployed bytes');
  const bind=readBind('www');
  assert.deepEqual(bind,readBind('phone-host'),'Ashfall bind differs between Android origins');
  const {rig,armBinds}=bind;
  const parts=Object.fromEntries(Object.keys(rig.parts).map(name=>[name,new Part(name)]));
  bind.visual=sculpt(parts,rig,armBinds);
  const ordered=Object.values(parts),atlas=paletteAtlas(ordered,clothDyes,fieldClothDye,equipmentDye,surfaces);
  const bytes=glb(ordered.map(part=>part.bake(atlas,rig)),atlas.image,rig,armBinds,
    {generator:'Sightline Ashfall sculpt',material:'Cinder Pact anchor kit'});
  const report=validateHuman(bytes,rig);
  assert.ok(report.triangles<=10414 && report.checked.parts.length===5,'Ashfall exceeds the mobile visual budget');
  return {bytes,atlas:atlas.image,bind,report};
}
module.exports={createAshfall};
if(require.main===module){
  const [, , output]=process.argv;
  assert.ok(output,'Usage: node art-production/ashfall-stylized/build.cjs NEW_OUTPUT_DIR');
  const {bytes,atlas,bind,report}=createAshfall();
  fs.mkdirSync(output);
  for(const [file,data] of Object.entries({
    'ashfall.glb':bytes,'ashfall-atlas.png':atlas,
    'ashfall-bind.json':JSON.stringify(bind,null,2)+'\n','ashfall-model.json':JSON.stringify(report,null,2)+'\n'
  })) fs.writeFileSync(path.join(output,file),data,{flag:'wx'});
  console.log(JSON.stringify(report,null,2));
}
