'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {packSelective}=require('../tools/pack-reviewed-weapon.cjs');
const base=path.resolve(__dirname,'../art-production/ranger');
const read=file=>fs.readFileSync(path.join(base,file+'.json'));

test('selective UV packing still requires the form review',()=>{
  assert.throws(()=>packSelective('unreviewed', '{}','{}','{}',[]),/Finish blocked/);
});
test('Ridgeway selective UV slots retain the original reviewed bytes',{
  skip:fs.existsSync(base)?false:'Private artwork absent'
},()=>{
  const raw=read('mesh'), response=read('response'), source=read('uv');
  const pack=(sheet,keys=['bed','pad'])=>packSelective('ranger',raw,response,sheet,keys);
  const {uv,fields}=pack(source);
  assert.deepEqual(uv,JSON.parse(source).uv);
  assert.deepEqual(fields,JSON.parse(response).fields);
  assert.throws(()=>pack(JSON.stringify({...JSON.parse(source),form:'other'})),/Unreviewed/);
  assert.throws(()=>pack(source,['pad','pad']),/selection/);
  assert.throws(()=>pack(source,['bed','optic']),/slot/);
  const short=JSON.parse(source);
  short.uv.bed='AA==';
  assert.throws(()=>pack(JSON.stringify(short)),/slot/);
});
