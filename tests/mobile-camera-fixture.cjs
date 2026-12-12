'use strict';

const fs = require('node:fs');
const path = require('node:path');
const {webcrypto} = require('node:crypto');
const {play} = require('./adventure-page-simulation.cjs');
const {decodeAtlas} = require('../tools/render-riptide-glb-review.cjs');

function expose() {
  return {
    scene, camera, stage, renderer, resize, setVal, loadCtl, updatePlayer, groundAt,
    ready: () => rosterLoads,
    get rosterState() { return operatorRosterState; },
    get fov() { return baseFov; },
    get fovSetting() { return ITEMS['S.fov']; },
    get maps() { return MAPS; },
    get map() { return CURMAP; },
    get boxes() { return BOXES; },
    get assets() { return rivetRuntime; },
    get weapon() { return gunFor(cur); },
    get optic() { return opticFov(cur); },
    view(x, z, yaw, key = 'carbine') {
      state = 'live';
      cur = key;
      fillAmmo();
      P.x = x; P.z = z; P.y = groundAt(x,z,Infinity);
      P.vx = P.vy = P.vz = P.bob = P.punch = P.pitch = 0;
      P.crouch = P.prone = 0;
      P.alive = P.onGround = true;
      P.yaw = yaw;
      drawT = reloading = adsT = 0;
      scoped = proneOn = false;
      const gun = gunFor(key);
      Object.keys(guns).forEach(id => { guns[id].visible = guns[id] === gun; });
      updatePlayer(0);
    },
    aim(on, key = cur) { cur = key; scoped = on; gunFor(cur); return opticFov(cur); },
    stance(type) { S.toggleCrouch = true; crouchTog = type === 'crouch'; proneOn = type === 'prone'; },
    loadMap(id, x, z) {
      const map = MAPS.find(entry => entry.id === id);
      if (!map) throw Error('Unknown map ' + id);
      selectRuleMode(map.adventureOnly ? 'adventure' : 'tactical');
      P.x = x ?? map.spawn.x;
      P.z = z ?? map.spawn.z;
      applyMapData(map);
      buildWorld(map);
    },
    actor(id, x, z, yaw) {
      const op = opById(id);
      const actor = makeUnit(x,z,op);
      ensureWorldWeapon(actor,'carbine');
      actor.g.position.set(x, groundAt(x,z,Infinity), z);
      actor.g.rotation.y = yaw;
      for (let i=0; i<24; i++) {
        rivetRuntime.setLegPose(actor,0,0,0,0,1/60,0,.35,0,0);
        poseWorldArms(actor);
      }
      actor.g.updateMatrixWorld(true);
      return actor;
    }
  };
}

function prepare(context, lookup, root) {
  lookup('.keys').parentNode = lookup('.keys-container');
  const blobs = new Map();
  const asBuffer = bytes => bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength);
  Object.assign(context, {
    Blob, AbortController, crypto: webcrypto,
    matchMedia: query => ({matches:query==='(pointer: coarse)',addEventListener(){},addListener(){}}),
    URL: class extends URL {
      static createObjectURL(blob) {
        const name = 'blob:' + webcrypto.randomUUID();
        blobs.set(name,blob);
        return name;
      }
      static revokeObjectURL(name) { blobs.delete(name); }
    },
    Image: class {
      set src(name) {
        const blob = blobs.get(name);
        if (!blob) {
          queueMicrotask(() => this.onerror?.());
          return;
        }
        blob.arrayBuffer().then(buffer => {
          const bytes = Buffer.from(buffer);
          this.width = bytes.readUInt32BE(16);
          this.height = bytes.readUInt32BE(20);
          this.reviewAtlas = decodeAtlas({bytes,width:this.width,height:this.height});
          this.pixels = this.reviewAtlas.pixels;
          this.onload?.();
        }).catch(error => this.onerror?.(error));
      }
    },
    async fetch(name) {
      const relative = new URL(name,context.location.href).pathname.replace(/^\//,'');
      const requested = path.resolve(root,relative);
      if (!requested.startsWith(root + path.sep) || !fs.existsSync(requested) || !fs.statSync(requested).isFile())
        return {ok:false,status:404};
      const bytes = fs.readFileSync(requested);
      return {ok:true,status:200,arrayBuffer:async()=>asBuffer(bytes),json:async()=>JSON.parse(bytes)};
    }
  });
  if (root.endsWith(path.sep+'www')) {
    const origin = 'https://appassets.androidplatform.net';
    Object.assign(context.location,{protocol:'https:',hostname:'appassets.androidplatform.net',origin,href:origin+'/'});
  }
  const create = context.document.createElement;
  // Preserve the procedural material's base paint in the Node canvas fixture.
  // An offline review uses the real GLB atlases and simplified map shading.
  context.document.createElement = id => {
    const element = create(id);
    if (id !== 'canvas') return element;
    const brush = Object.create(element.getContext('2d'));
    brush.fillRect = function(x,y,w,h) {
      if (x===0 && y===0 && w===element.width && h===element.height)
        element.reviewPaint = typeof this.fillStyle==='string' ? this.fillStyle : this.fillStyle?.base;
    };
    brush.createLinearGradient = brush.createRadialGradient = () => ({
      addColorStop(at,color) { if(this.base===undefined || at<.5) this.base=color; }
    });
    element.getContext = () => brush;
    return element;
  };
}

async function cameraFixture(tree, storage = new Map()) {
  const fixture = play([],storage,false,{tree,prepare,expose});
  await fixture.game.ready();
  return fixture;
}

module.exports = {cameraFixture};
