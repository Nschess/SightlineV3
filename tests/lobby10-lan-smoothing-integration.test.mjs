import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const assets = path.join(root, 'AndroidProject/app/src/main/assets');
const pages = Object.fromEntries(['www', 'phone-host'].map(name => [name,
  fs.readFileSync(path.join(assets, name, 'index.html'), 'utf8')]));

function between(source, start, end, label) {
  const a = source.indexOf(start);
  assert.ok(a >= 0, `${label}: start marker is missing`);
  const b = source.indexOf(end, a + start.length);
  assert.ok(b > a, `${label}: end marker is missing`);
  return source.slice(a, b);
}

test('Offline and phone-host have the same single Lobby 10 visual layer and feature block', () => {
  const offlineCss = between(pages.www, '<style id="sightline-lobby-10-premium">', '</style>', 'Offline lobby CSS');
  const hostCss = between(pages['phone-host'], '<style id="sightline-lobby-10-premium">', '</style>', 'host lobby CSS');
  const featureStart = '/* ===== Lobby 10 features (runs inside the game closure:';
  const featureEnd = '\nidleCamera(0);';
  const offlineFeatures = between(pages.www, featureStart, featureEnd, 'Offline lobby features');
  const hostFeatures = between(pages['phone-host'], featureStart, featureEnd, 'host lobby features');
  assert.equal((pages.www.match(/id="sightline-lobby-10-premium"/g) || []).length, 1);
  assert.equal((pages['phone-host'].match(/id="sightline-lobby-10-premium"/g) || []).length, 1);
  assert.equal(offlineCss, hostCss);
  assert.equal(offlineFeatures, hostFeatures);
  assert.equal(offlineCss.includes('@PL@'), false, 'generated CSS has no unresolved template selectors');
  assert.match(offlineFeatures, /function slRenderV8\(\)/);
  assert.match(offlineFeatures, /#btn-start/);
  assert.match(offlineFeatures, /#sl-matchfound/);
});

test('Lobby 10 keeps the existing theme asset and game-owned music lifecycle', () => {
  for (const [name, page] of Object.entries(pages)) {
    assert.match(page, /el\.src='sightline-theme\.mp3'/, `${name}: original theme asset route`);
    assert.match(page, /function setLobbyMusicActive\(active\)/, `${name}: original music lifecycle`);
    assert.match(page, /setLobbyMusicActive\(id === '#ov-start'\)/, `${name}: music follows lobby visibility`);
    assert.match(page, /setLobbyMusicActive\(false\)/, `${name}: music stops when overlays close`);
  }
});

test('All inline scripts still parse after the overlay integration', () => {
  for (const [name, page] of Object.entries(pages)) {
    const scripts = [...page.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)]
      .map(match => match[1]).filter(source => source.trim());
    assert.ok(scripts.length >= 2, `${name}: expected game and intro scripts`);
    scripts.forEach((source, index) => new vm.Script(source, { filename: `${name}:inline-${index}` }));
  }
});

// The historical lobby-only drop predates the weapon atlas, Android v15 and
// Uptown. Reconstruct the accepted parent inventory, allowing only the two
// mirrored native costume imports and the resulting host-manifest digest.
test('Android pins and both pages reconstruct the approved pre-repair inventory', () => {
  const hash = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
  const android = path.join(root, 'AndroidProject');
  const load = f => fs.readFileSync(path.join(android,f));
  const manifest = 'app/src/main/assets/phone-host/SHA256SUMS';
  const runtime = 'rivet-skeletal-runtime.js';
  const before = {
    "commit": "c6e50adba784b67cae2a76b0e2ba9dc7d6ce9860",
    "runtime": "5c706ca41fd73ab3fdcd35410738901ea54f5251b3841461df949807980471ec",
    "activity": "c3f6daf08148bf424742beb8ded91f24edec8ba30e6838d8db8f25a8536615dc",
    "www": "a115ecab9d485e65f72cb225ae5ab2743e5c9878b22b116ae77f57dd687e042c",
    "phone-host": "fdff2b4c92060de1a052153d53c3178dc8b33cd802e905a9189e59862b4a17ea",
    "app/src/main/assets/phone-host/SHA256SUMS": "d62da86d836aa16161f30ae0f297e4d3ef74d832fbee923fab03080c48da8083",
    "CURRENT-SOURCE-SHA256.txt": "3f13fd1d540e68e663088d26525f6053d5090fef8a70527438a1069c85914f83"
  };
  function previousInventory(file, rows) {
    const lines = load(file).toString('utf8').trimEnd().split('\n');
    const seen = new Set();
    const restored = lines.map(line => {
      const match = line.match(/^([a-f0-9]{64})  (.+)$/);
      assert.ok(match, 'invalid inventory row in '+file);
      const [,digest,name] = match;
      assert.ok(!seen.has(name) && !name.includes('..') && !path.isAbsolute(name));
      seen.add(name);
      if (!Object.hasOwn(rows,name)) return line;
      const target = file === manifest ? path.join(path.dirname(file),name) : name;
      assert.equal(hash(load(target)),digest,target);
      return rows[name]+'  '+name;
    });
    for (const name of Object.keys(rows)) assert.ok(seen.has(name),name);
    assert.equal(hash(restored.join('\n')+'\n'),before[file],file+' had unexpected changes');
  }
  previousInventory(manifest,{[runtime]:before.runtime});
  previousInventory('CURRENT-SOURCE-SHA256.txt',{
    [manifest]:before[manifest],
    ['app/src/main/assets/www/'+runtime]:before.runtime,
    ['app/src/main/assets/phone-host/'+runtime]:before.runtime
  });
  for (const tree of ['www','phone-host']) assert.equal(hash(pages[tree]),before[tree],tree+' page');
  const activity = load('app/src/main/java/com/sightline/v3/MainActivity.java');
  assert.equal(hash(activity),before.activity);
  const pin = activity.toString('utf8').match(/HOST_BUNDLE_SHA256\s*=\s*"([a-f0-9]{64})"/);
  assert.ok(pin);
  assert.equal(pin[1],hash(pages['phone-host']));
  assert.deepEqual(load('app/src/main/assets/www/'+runtime),load('app/src/main/assets/phone-host/'+runtime));
});
