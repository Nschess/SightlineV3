'use strict';

const path = require('node:path');
const fs = require('node:fs');
const crypto = require('node:crypto');
const {fork, spawn} = require('node:child_process');
const {createOfflineServer} = require('./offline-static-server.cjs');
const {createLanDiscoveryClient} = require('./lan-discovery.cjs');

const assets = path.resolve(__dirname, '../AndroidProject/app/src/main/assets');
const page = path.join(assets, 'phone-host', 'index.html');

function createLocalLauncher() {
  const expectedBundle = crypto.createHash('sha256').update(fs.readFileSync(page)).digest('hex');
  const discovery = createLanDiscoveryClient({expectedBundle});
  let child, pending;
  function createLobby() {
    if (pending) return pending;
    pending = new Promise((resolve, reject) => {
      let host;
      let timer;
      const fail = error => {
        clearTimeout(timer);
        if (child === host) child = null;
        if (host?.connected) host.disconnect();
        reject(error);
      };
      if (child?.gamePort && child.connected) {
        resolve(child.gamePort);
        return;
      }
      host = fork(path.join(assets,'phone-host','server.js'),
        ['--transport','dev','--managed-lan','--discover-lan','--port','0','--max','32','--bots','0'],
        {stdio:['ignore','inherit','inherit','ipc'],windowsHide:true});
      child = host;
      timer = setTimeout(() => fail(new Error('Lobby startup timed out. Refresh and try again.')),7000);
      host.on('error',fail);
      host.once('exit', () => fail(new Error('The local host stopped. Check private network and firewall access.')));
      host.on('message', msg => {
        if (msg?.type !== 'lobby-listening' || !Number.isInteger(msg.port) || msg.port < 1 || msg.port > 65535) return;
        host.gamePort = msg.port;
        clearTimeout(timer);
        resolve(msg.port);
      });
    }).finally(() => {pending = null;});
    return pending;
  }
  const server = createOfflineServer(path.join(assets,'www'), {discovery, createLobby});
  const stop = () => { if (child?.connected) child.disconnect(); };
  server.once('close',stop);
  return {server,stop};
}

if (require.main === module) {
  const {server,stop} = createLocalLauncher();
  const url = 'http://127.0.0.1:8090/?lan=1';
  server.on('error', error => {
    if (error.code === 'EADDRINUSE') {
      console.error('The Sightline launcher port is already in use. Close the other launcher and try again.');
    } else console.error(error.message);
    process.exitCode = 1;
  });
  server.listen(8090,'127.0.0.1',() => {
    console.log('Sightline private LAN launcher is ready. Closing this window ends any lobby you host.');
    if (!process.argv.includes('--no-open')) {
      spawn('rundll32.exe',['url.dll,FileProtocolHandler',url],{stdio:'ignore',windowsHide:true})
        .on('error',() => console.log('Could not open the default browser. Restart the launcher after checking Windows default apps.'));
    }
  });
  for (const signal of ['SIGINT','SIGTERM']) process.once(signal,() => {stop(); server.close();});
}

module.exports = {createLocalLauncher};
