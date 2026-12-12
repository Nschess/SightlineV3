'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname,'..');
const read = file => fs.readFileSync(path.join(root,file),'utf8');

test('the starter opens a loopback launcher and the host advertises on development transport only', () => {
  const launcher=read('tools/lan-launcher.cjs');
  const bridge=read('tools/offline-static-server.cjs');
  const host=read('AndroidProject/app/src/main/assets/phone-host/server.js');
  const discovery=read('AndroidProject/app/src/main/assets/phone-host/lan-discovery.cjs');
  assert.match(read('PLAY-SIGHTLINE.bat'),/tools\\lan-launcher\.cjs/);
  assert.match(launcher,/server\.listen\(8090,'127\.0\.0\.1'/);
  assert.match(launcher,/'--managed-lan','--discover-lan','--port','0'/);
  assert.match(launcher,/expectedBundle/);
  assert.match(bridge,/req\.headers\.origin !== 'http:\/\/' \+ host/);
  assert.match(bridge,/req\.headers\['x-sightline-launcher'\] !== '1'/);
  assert.match(host,/if \(MANAGED_LAN && RELEASE_TLS\) throw/);
  assert.match(host,/if \(RELEASE_TLS\)[\s\S]*?else \{[\s\S]*?if \(argv\.includes\('--discover-lan'\)\)/);
  assert.match(host,/if \(MANAGED_LAN && !summary\.hostName\) return null/);
  assert.match(discovery,/socket\.bind\(DISCOVERY_PORT, '0\.0\.0\.0'/);
});

for (const tree of ['www','phone-host']) {
  test(tree+' list presents lobby status and disables mismatched builds and full lobbies', () => {
    const page=read('AndroidProject/app/src/main/assets/'+tree+'/index.html');
    const effects={state:{},list:{}};
    const c=vm.createContext({
      $:id=>effects[id.endsWith('state')?'state':'list'],
      esc:value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;'),
      document:{addEventListener(){}},setInterval(){},MP:{id:2}
    });
    const a=page.indexOf('var MP_LAN_DISCOVERY'),b=page.indexOf('function mpAction(b)',a);
    vm.runInContext(page.slice(a,b),c);
    c.MP_LAN_DISCOVERY.hosts=[
      {id:'one',name:'<Test lobby>',hostName:'Host A',players:1,maxPlayers:4,mode:'versus',map:'Courtyard',phase:'lobby',compatible:true},
      {id:'two',name:'Other',hostName:'Host B',players:2,maxPlayers:4,mode:'ffa',map:'Courtyard',phase:'live',compatible:false},
      {id:'three',name:'Full',hostName:'Host C',players:2,maxPlayers:2,mode:'versus',map:'Courtyard',phase:'lobby',compatible:true}
    ];
    c.mpDrawLanHosts();
    assert.match(effects.list.innerHTML,/&lt;Test lobby&gt;.*Host A.*Tactical.*Courtyard.*1\/4.*Waiting.*>Join</);
    assert.match(effects.list.innerHTML,/data-v="two" disabled>Different version/);
    assert.match(effects.list.innerHTML,/data-v="three" disabled>Full/);
    assert.match(page,/document\.hidden\|\|.*menuTab!==['"]net['"]/);
    assert.match(page,/inactive|8000/);
    assert.match(page,/location\.assign\('http:\/\/'\+host\.address\+':\x27\+host\.port/);

    const people=[{id:1,host:true},{id:2,ready:false}];
    const lobby={managed:true,phase:'lobby',players:people,lobbyName:'Test room',hostName:'Host A'};
    assert.match(c.mpWaitingActions(lobby,people[1],true),/data-net="ready".*>Ready</);
    assert.match(c.mpWaitingActions(lobby,people[0],true),/data-net="start" disabled/);
    people[1].ready=true;
    assert.match(c.mpWaitingActions(lobby,people[0],true),/data-net="start">Start Match/);
    assert.match(c.mpWaitingActions(lobby,people[1],true),/>Cancel Ready</);
  });
}

test('Android verifies the advertised port and build on the selected private origin', () => {
  const folder='AndroidProject/app/src/main/java/com/sightline/v3/';
  const activity=read(folder+'MainActivity.java');
  const service=read(folder+'LanHostService.java');
  assert.match(activity,/new java\.net\.URL\("http:\/\/"\+candidate\.address\+":"\+candidate\.port\+"\/status"\)/);
  assert.match(activity,/setInstanceFollowRedirects\(false\)/);
  assert.match(activity,/candidate\.compatible=HOST_BUNDLE_SHA256\.equals\(status\.optString\("bundle"\)\)/);
  assert.match(activity,/openGame\(host\.address,true,host\.port\)/);
  assert.match(activity,/uri\.getPort\(\) == chosenLanPort/);
  assert.match(activity,/query\.equals\("join=1&android=1"\)/);
  assert.match(activity,/status\.postDelayed\(lanRefresh, 8000\)/);
  assert.match(activity,/if \(status == null \|\| !lanForeground \|\| lanScanning\) return/);
  assert.match(service,/"--managed-lan","--discover-lan","--bind",ip/);
  assert.match(service,/!hashes\.containsKey\("lan-discovery\.cjs"\)/);
});
