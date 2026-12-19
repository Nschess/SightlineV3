import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import {once} from 'node:events';
import {setTimeout as delay} from 'node:timers/promises';
import test from 'node:test';
import launcher from '../tools/lan-launcher.cjs';
import discovery from '../tools/lan-discovery.cjs';
import {observeProtocolV2, protocolHello, sendProtocolV2} from './lib/mp-protocol-v2-client.mjs';

const createPath = '/__sightline/lan/create';
const localHeaders = {host:'127.0.0.1:8090',origin:'http://127.0.0.1:8090','x-sightline-launcher':'1'};
const launchers = new Set();
const sockets = new Set();

function request(port,path,method='GET',headers={}) {
  return new Promise((resolve,reject)=>{
    const req=http.request({hostname:'127.0.0.1',port,path,method,headers},res=>{
      let body='';
      res.setEncoding('utf8');
      res.on('data',chunk=>{body+=chunk;});
      res.on('end',()=>resolve({code:res.statusCode,json:body?JSON.parse(body):null}));
    });
    req.setTimeout(8000,()=>req.destroy(new Error('HTTP timed out')));
    req.on('error',reject);
    req.end();
  });
}

async function until(fn, message) {
  const end=Date.now()+5000;
  while(Date.now()<end){const found=await fn();if(found)return found;await delay(30);}
  assert.fail(message);
}

async function launch() {
  const local=launcher.createLocalLauncher();
  launchers.add(local);
  local.server.listen(0,'127.0.0.1');
  await once(local.server,'listening');
  const port=local.server.address().port;
  const rejectSite=await request(port,createPath,'POST',{...localHeaders,origin:'http://untrusted.test'});
  const rejectVerb=await request(port,createPath,'GET',localHeaders);
  assert.equal(rejectSite.code,403);
  assert.equal(rejectVerb.code,403);
  const first=await request(port,createPath,'POST',localHeaders);
  assert.equal(first.code,200);
  const game=first.json.port;
  assert.ok(game>0 && game!==port);
  assert.equal((await request(port,createPath,'POST',localHeaders)).json.port,game);
  return {game,port};
}

async function join(port,name,address='127.0.0.1',unsupported=false,identity={}) {
  const ws=new WebSocket('ws://'+address+':'+port+'/ws');
  sockets.add(ws);
  const peer={ws,session:'',actionSeq:0,ep:null,events:[],closed:false,
    last(type){return this.events.findLast(x=>x.t===type);}};
  ws.addEventListener('close',()=>{peer.closed=true;});
  ws.addEventListener('message',e=>{
    const m=JSON.parse(e.data);
    observeProtocolV2(peer,m);
    peer.events.push(m);
    if(m.t==='ping')ws.send(JSON.stringify({t:'pong',s:m.s}));
  });
  await once(ws,'open');
  const hello={...protocolHello(name),...identity};
  if(unsupported)hello.v=999;
  ws.send(JSON.stringify(hello));
  await until(()=>(peer.last('err')||peer.last('welcome')),name+' did not receive handshake');
  return peer;
}

test('private launcher and production WebSocket run the complete managed waiting-room lifecycle', {timeout:30000}, async t=>{
  t.after(()=>{
    for(const ws of sockets)ws.close();
    for(const instance of launchers){instance.stop();instance.server.close();}
  });
  const a=await launch(), b=await launch();
  assert.notEqual(a.game,b.game);
  const assets = new URL('../AndroidProject/app/src/main/assets/phone-host/', import.meta.url);
  const atlasFiles = await readdir(new URL('arsenal-maps/', assets));
  assert.equal(atlasFiles.length, 58);
  for (const name of ['breacher-sorrel.png','scatter-hornet.png','ember-mariner.png','falcon-limestone.png','falcon-graphite.png']) {
    assert.ok(atlasFiles.includes(name), 'Missing first-person texture '+name);
  }
  const presentationFiles = ['sidewinder-surface.js', 'arsenal-blender-surfaces.js',
    ...atlasFiles.map(file => 'arsenal-maps/' + file)];
  for (const dir of ['scene-art','training-prop']) {
    for (const name of await readdir(new URL(dir+'/',assets))) presentationFiles.push(dir+'/'+name);
  }
  const types={js:'application/javascript',png:'image/png',jpg:'image/jpeg',glb:'model/gltf-binary',json:'application/json'};
  for (const file of presentationFiles) {
    const response = await fetch('http://127.0.0.1:' + a.game + '/' + file);
    assert.equal(response.status, 200, file);
    assert.equal(response.headers.get('content-type').split(';')[0], types[file.split('.').pop()],file);
    assert.deepEqual(Buffer.from(await response.arrayBuffer()), await readFile(new URL(file, assets)), file);
  }
  t.diagnostic('Production host served all atlas, environment and character files byte-for-byte.');
  assert.equal((await request(a.game,'/status')).json.hostName,'');
  let host=await join(a.game,'Host A','127.0.0.1',false,{lobbyName:'QA <Courtyard & Co>'}), hostB=await join(b.game,'Host B');
  assert.equal(host.last('welcome').host,true);
  assert.equal((await request(a.game,'/status')).json.lobbyName,'QA <Courtyard & Co>');
  assert.equal(hostB.last('welcome').host,true);
  const version=await join(a.game,'Old client','127.0.0.1',true);
  assert.equal(version.last('err').code,'protocol_unsupported');
  const peerKey='d'.repeat(32);
  const peer=await join(a.game,'Guest','127.0.0.1',false,{lobbyPeer:peerKey});
  const duplicate=await join(a.game,'Guest tab','127.0.0.1',false,{lobbyPeer:peerKey});
  assert.equal(duplicate.last('err').code,'lobby_already_open');
  sendProtocolV2(hostB,{t:'cfg',maxPlayers:2});
  await until(()=>hostB.last('lobby')?.max===2,'second room cap');
  const racers=await Promise.all([join(b.game,'Race A'),join(b.game,'Race B')]);
  assert.equal(racers.filter(p=>p.last('welcome')).length,1);
  assert.equal(racers.filter(p=>p.last('err')?.code==='lobby_full').length,1);
  assert.equal(peer.last('welcome').host,false);
  const send=sendProtocolV2;
  send(peer,{t:'close-lobby'});
  send(peer,{t:'start'});
  send(host,{t:'cfg',maxPlayers:4,bots:{skill:'veteran'}});
  const lobby=await until(()=>{const l=peer.last('lobby');return l?.max===4?l:null;},'lobby cap and difficulty were not synced');
  assert.equal(lobby.hostName,'Host A');
  assert.equal(lobby.bots.skill,'veteran');
  assert.equal(lobby.players.find(p=>p.name==='Guest').ready,false);
  assert.ok(!peer.last('start'));
  send(host,{t:'start'});
  await until(()=>host.last('err')?.msg.includes('Ready'),'host start must wait for ready guests');

  const settings={name:'LAN & Friends',mode:'versus',map:'courtyard',skill:'elite',maxPlayers:2};
  send(peer,{t:'ready',ready:true});
  await until(()=>host.last('lobby')?.players.some(p=>p.name==='Guest'&&p.ready),'initial Ready');
  send(peer,{t:'cfg',settings:{...settings,name:'Unauthorized'}});
  send(host,{t:'cfg',settings:{...settings,name:'Should not apply',maxPlayers:1}});
  await until(()=>host.last('lobby-settings')?.ok===false,'invalid cfg accepted');
  assert.equal((await request(a.game,'/status')).json.lobbyName,'QA <Courtyard & Co>');
  assert.ok(host.last('lobby').players.find(p=>p.name==='Guest').ready);
  send(host,{t:'cfg',settings});
  await until(()=>peer.last('lobby')?.lobbyName===settings.name&&host.last('lobby-settings')?.ok,'accepted settings did not propagate');
  assert.equal(peer.last('lobby').players.find(p=>p.name==='Guest').ready,false);
  assert.equal(peer.last('lobby').bots.skill,'elite');
  const status=await request(a.game,'/status'), other=await request(b.game,'/status');
  const allowed = new Set([status.json.discoveryId,other.json.discoveryId]);
  let scan;
  const ip=Object.values(os.networkInterfaces()).flat().find(n=>n.family==='IPv4'&&!n.internal&&discovery.isPrivateIPv4(n.address));
  if(ip){
    const interfaces=()=>({lan:[ip]});
    scan=discovery.createLanDiscoveryClient({interfaces,verify:host=>allowed.has(host.id)?discovery.verifyHostStatus(host,650,status.json.bundle):null});
    const results=await scan.scan();
    const discovered=results.hosts.filter(h=>allowed.has(h.id));
    assert.ok(discovered.length>0,'no real UDP broadcast response from managed hosts on the local interface');
    assert.ok(discovered.some(h=>h.name===settings.name&&h.maxPlayers===2));
    assert.ok(discovered.every(h=>h.verified&&h.compatible&&[a.game,b.game].includes(h.port)));
    t.diagnostic('Same-machine directed broadcast verified '+discovered.length+' live managed lobby endpoint(s).');
    const wrongBuild=await discovery.verifyHostStatus(discovered[0],650,'a'.repeat(64));
    assert.equal(wrongBuild.compatible,false);
  } else t.diagnostic('UNVERIFIED real UDP broadcast on private IPv4. No eligible interface.');

  send(peer,{t:'ready',ready:true});
  await until(()=>host.last('lobby')?.players.some(p=>p.name==='Guest'&&p.ready),'ready flag did not propagate');
  send(host,{t:'start'});
  send(host,{t:'start'});
  await until(()=>host.last('start')&&peer.last('start'),'authoritative start was not shared');
  assert.deepEqual(host.last('start'),peer.last('start'));
  assert.equal(host.events.filter(x=>x.t==='start').length,1);
  send(host,{t:'endmatch'});
  await until(()=>peer.last('lobby')?.phase==='lobby'&&peer.last('lobbyreset'),'did not return to lobby');
  assert.equal(peer.last('lobby').players.find(p=>p.name==='Guest').ready,false);
  peer.ws.close();
  await until(()=>host.last('lobby')?.players.filter(p=>!p.bot).length===1,'disconnected guest remained in lobby');
  const rejoin=await join(a.game,'Guest','127.0.0.1',false,{lobbyPeer:peerKey});
  assert.equal(rejoin.last('welcome').host,false);
  host.ws.close();
  await until(async()=>(await request(a.game,'/status')).json.hostName==='', 'owner loss must hide lobby while reconnecting');
  assert.equal(rejoin.last('lobby').players.find(p=>p.name==='Guest').host,false,'guest must not inherit ownership');
  host=await join(a.game,'Host A');
  assert.equal(host.last('welcome').host,true);
  send(host,{t:'close-lobby'});
  await until(()=>rejoin.closed,'host shutdown did not close the guest connection');
  await until(async()=>{try{await request(a.game,'/status');return false;}catch{return true;}},'host remained reachable after closing the lobby');
  assert.equal((await request(b.game,'/status')).json.hostName,'Host B');
  if(scan) {
    const refreshed=await scan.scan();
    assert.ok(refreshed.hosts.some(h=>h.id===other.json.discoveryId),'the second room should remain available');
    assert.ok(!refreshed.hosts.some(h=>h.id===status.json.discoveryId),'closed room should disappear on a fresh scan');
  }
  send(hostB,{t:'close-lobby'});
});
