'use strict';
const { readRun } = require('../gem-reference');

// Server-only seeds for deployments protected by Vercel Authentication.
// Production uses its own opt-in secret. Configure it only while All Deployments
// protection is enabled; never commit source observations or expose development data.
function defaultPacket(env) {
  const json = env.VERCEL_ENV === 'preview' ? env.GEM_DEFAULT_RUN_JSON :
    env.VERCEL_ENV === 'production' ? env.GEM_PROTECTED_PRODUCTION_RUN_JSON : null;
  if (!json) return null;
  const packet = JSON.parse(json);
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
