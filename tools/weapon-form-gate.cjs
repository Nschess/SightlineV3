'use strict';
// Offline only. Check the evidence bound to a form, never infer approval.
const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');
const root = path.resolve(__dirname, '..');
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const slots = ['desktop','touch'].flatMap(layout =>
  ['hip','aim','mid','shade'].map(pose => layout+'-'+pose)
).concat('roster','centered','motion');

// Validate the recorded decision offline. Never fetch a reference or try to
// infer whether artwork is credible from a URL, capture count or mesh hash.
function verifyStudy(review) {
  const sources = ['counterStrike', 'afph'];
  if (review.referenceStudy?.exterior !== undefined) sources.push('exterior');
  for (const key of sources) {
    const entry = review.referenceStudy?.[key];
    for (const field of ['source', 'view', 'observation']) {
      if (typeof entry?.[field] !== 'string' || !entry[field].trim())
        throw Error('Missing reference study ' + key + '.' + field);
    }
  }
  if (review.ownerForm !== 'approved')
    throw Error('Finish blocked until owner approves this form');
}

// A manually played preview can have no frame exports. Never fall back to
// this route when the recorded screenshot set is incomplete or changed.
function verifyManualGameplay(review,folder) {
  if (review.frames !== undefined || slots.some(s=>fs.existsSync(path.join(folder,s+'.png'))))
    throw Error('Preserve recorded form frames');
  const raw=fs.readFileSync(path.join(folder,'manual-gameplay.json'));
  if (digest(raw)!==review.manualGameplaySha256) throw Error('Manual gameplay evidence changed');
  const decision=JSON.parse(raw);
  if (decision.id!==review.id || decision.ownerForm!=='approved' ||
      typeof decision.ownerFeedback!=='string' || !decision.ownerFeedback.trim())
    throw Error('Missing manual owner decision');
  for (const field of ['sha256','preview','desktop','touch']) {
    if (typeof review[field]!=='string' || !/^[a-f0-9]{64}$/.test(review[field]) ||
        decision[field]!==review[field]) throw Error('Manual review mismatch: '+field);
  }
  let played=false;
  for (const layout of ['desktop','touch']) {
    const poses=decision.views?.[layout];
    if (poses==='unverified') continue;
    if (!Array.isArray(poses) || !poses.length ||
        poses.some(p=>typeof p!=='string' || !p.trim() || p.trim().toLowerCase()==='unverified'))
      throw Error('Missing manual views for '+layout);
    played=true;
  }
  if (!played) throw Error('No gameplay views reviewed');
}

function verifyForm(id, form, project = root) {
  if (!/^[a-z0-9_-]+$/.test(id)) throw Error('Invalid artwork ID');
  const folder = path.join(project, 'art-production', id, 'review');
  const file = path.join(folder,'form.json');
  if (!fs.existsSync(file)) throw Error('Finish blocked until form review is recorded');
  const review = JSON.parse(fs.readFileSync(file,'utf8'));
  if (review.id !== id || review.sha256 !== digest(form)) throw Error('Unreviewed geometry');
  if (review.credibility !== 'pass' || review.recognition !== 'pass' ||
      !review.rationale?.trim() || new Set(review.neighbors).size < 2 ||
      review.neighbors.includes(id)) throw Error('Incomplete visual decision');
  const rows = fs.readFileSync(path.join(project,'docs/WEAPON-ARSENAL-TRACKER.md'),'utf8')
    .split('\n').map(line => /^\| `([a-z0-9_]+)` \| [^|]+ \| (Active|Review|Reference|Preserve) \|/.exec(line))
    .filter(Boolean);
  const roster = rows.filter(r => r[2] === 'Reference' || r[2] === 'Preserve').map(r => r[1]);
  const state = rows.find(r => r[1] === id)?.[2];
  // Preserve pre-study checkpoints. A newly active slot always needs evidence.
  const manual=review.manualGameplaySha256!==undefined;
  const blender=review.blenderArt!==undefined;
  if (manual || blender || state === 'Active' || state === 'Review' || review.referenceStudy !== undefined)
    verifyStudy(review);
  // A later approval must not invalidate a historical checkpoint.
  if (!state || !review.roster.includes(id) ||
      (state === 'Active' && roster.some(k => !review.roster.includes(k))) ||
      review.neighbors.some(k => !roster.includes(k) || !review.comparison.includes(k)))
    throw Error('Incomplete roster comparison');
  // Blender can establish an artistic decision only. Keep each evidence
  // route explicit and never silently replace damaged gameplay evidence.
  if (blender) {
    const art=review.blenderArt;
    if (manual || review.frames !== undefined || slots.some(s=>fs.existsSync(path.join(folder,s+'.png'))) ||
        fs.existsSync(path.join(folder,'manual-gameplay.json'))) throw Error('Conflicting form evidence');
    if (art?.gameplay !== 'unverified' || typeof art.ownerFeedback !== 'string' || !art.ownerFeedback.trim() ||
        art.scene !== digest(fs.readFileSync(path.join(folder,'form.blend'))))
      throw Error('Incomplete Blender art decision or changed scene');
  } else if (manual) {
    verifyManualGameplay(review,folder);
    return review;
  }
  const seen = new Set();
  const views=blender ? ['art-ready','art-profile','art-shade','art-motion','art-roster'] : slots;
  const frames=blender ? review.blenderArt.frames : review.frames;
  for (const slot of views) {
    const hash = frames?.[slot];
    if (!hash || seen.has(hash)) throw Error('Missing or reused frame '+slot);
    const image = fs.readFileSync(path.join(folder,slot+'.png'));
    if (image.length < 24 || image.readUInt32BE(0)!==0x89504e47 || digest(image)!==hash)
      throw Error('Frame changed '+slot);
    seen.add(hash);
  }
  return review;
}

if (require.main === module) {
  const [, , id, filename] = process.argv;
  const review = verifyForm(id, fs.readFileSync(filename));
  console.log('Form review matched', id, review.sha256);
}
module.exports = {verifyForm};
