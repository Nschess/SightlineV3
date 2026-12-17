'use strict';
// Offline only. Assemble the renderer's geometry block after form and response
// verification. An individual packer still owns its relief, materials and targets.
const {verifyForm} = require('./weapon-form-gate.cjs');

function decode(encoded, name) {
  const bytes = Buffer.from(encoded,'base64');
  if (bytes.toString('base64') !== encoded) throw Error('Invalid base64 in '+name);
  return bytes;
}

function packReviewed(id, rawForm, rawResponse) {
  const review = verifyForm(id,rawForm);
  const form = JSON.parse(rawForm);
  const {form:hash, fields} = JSON.parse(rawResponse);
  if (hash !== review.sha256) throw Error('Response was baked for a different mesh');
  const keys = Object.keys(form);
  if (!keys.length || !fields || Object.keys(fields).length !== keys.length)
    throw Error('Incomplete response');
  const data = keys.map(key => {
    if (!/^[a-z][a-z0-9_]*$/.test(key) || !Object.hasOwn(fields,key))
      throw Error('Invalid or missing batch '+key);
    const [n,encoded] = form[key];
    const bytes = decode(encoded,key);
    const offset = n*20;
    if (!Number.isSafeInteger(n) || n<3 || n>65535 ||
        bytes.length<=offset || (bytes.length-offset)%6)
      throw Error('Invalid geometry format in '+key);
    for (let j=0;j<12*n;j+=4)
      if (!Number.isFinite(bytes.readFloatLE(j))) throw Error('Invalid position in '+key);
    for (let j=offset;j<bytes.length;j+=2)
      if (bytes.readUInt16LE(j)>=n) throw Error('Index out of bounds in '+key);
    if (decode(fields[key],key).length !== n*2) throw Error('Invalid response length in '+key);
    return '    '+key+': ['+n+', "'+encoded+'"]';
  }).join(',\n');
  return {data,fields};
}
module.exports = {packReviewed};
