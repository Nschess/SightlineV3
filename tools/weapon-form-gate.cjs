'use strict';
// Offline only. A review applies to one exported mesh, two player layouts,
// and the specific frames an artist examined. It grants no owner acceptance.
const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');
const root = path.resolve(__dirname, '..');
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const slots = ['desktop','touch'].flatMap(layout =>
  ['hip','aim','mid','shade'].map(pose => layout+'-'+pose)
).concat('roster','centered','motion');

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
    .split('\n').map(line => /^\| `([a-z0-9_]+)` \| [^|]+ \| (Active|Reference|Preserve) \|/.exec(line))
    .filter(Boolean);
  const roster = rows.filter(r => r[2] !== 'Active').map(r => r[1]);
  // A later approval must not invalidate a historical checkpoint.
  if (!rows.some(r => r[1] === id) || !review.roster.includes(id) ||
      (!roster.includes(id) && roster.some(k => !review.roster.includes(k))) ||
      review.neighbors.some(k => !roster.includes(k) || !review.comparison.includes(k)))
    throw Error('Incomplete roster comparison');
  const seen = new Set();
  for (const slot of slots) {
    const hash = review.frames?.[slot];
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
