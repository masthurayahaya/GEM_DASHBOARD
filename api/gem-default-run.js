'use strict';
const { readRun } = require('../gem-reference');

// The private seed is configured server-side for the protected preview branch.
// Do not return it from production or put source observations in Git.
function defaultPacket(env) {
  if (env.VERCEL_ENV !== 'preview' || !env.GEM_DEFAULT_RUN_JSON) return null;
  const packet = JSON.parse(env.GEM_DEFAULT_RUN_JSON);
  readRun(packet);
  return packet;
}
module.exports = function handler(req, res) {
  res.setHeader('Cache-Control', 'private, no-store');
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({error:'Use GET.'});
  }
  try {
    const packet = defaultPacket(process.env);
    if (!packet) return res.status(404).json({error:'No default GEM run is configured for this deployment.'});
    return res.status(200).json(packet);
  } catch {
    return res.status(500).json({error:'The configured GEM run could not be validated.'});
  }
};
module.exports.defaultPacket = defaultPacket;
