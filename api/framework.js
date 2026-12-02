const catalogue = require('../data/annex-e.json');
module.exports = function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({error: 'Use GET.'});
  }
  res.setHeader('Cache-Control', 'public, max-age=3600');
  return res.status(200).json(catalogue);
};
