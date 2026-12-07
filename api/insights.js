const { exampleRecords, names, sampleIndicators } = require('../gem-example');
const { compare } = require('./compare');
const { insightSections, insightTopics, insightCards, sectionCandidates, validateInsightSelection } = require('../insight-rules');

const exampleMetadata = {
 'GHG emissions': 'Environmental', 'System energy cost': 'Economic', 'Real GDP': 'Economic', Employment: 'Social'
};

function prepare(body) {
 const keys = ['scenarioIds','indicatorIds','year','startYear','endYear','topic'];
 const years = ['2030','2035'];
 const indices = (value, count, min) => Array.isArray(value) && value.length >= min && value.length <= count &&
   new Set(value).size === value.length && value.every(i => Number.isInteger(i) && i >= 0 && i < count);
 if (!body || typeof body !== 'object' || Object.keys(body).some(key => !keys.includes(key)) ||
     !indices(body.scenarioIds, names.length, 2) || !indices(body.indicatorIds, sampleIndicators.length, 1) ||
     ![body.year, body.startYear, body.endYear].every(year => years.includes(year)) ||
     (body.topic !== undefined && !insightTopics.includes(body.topic))) throw Error('Unsupported illustrative evidence selection.');
 const result = compare({
  records: exampleRecords(), scenarios: body.scenarioIds.map(id => names[id]),
  indicators: body.indicatorIds.map(id => sampleIndicators[id][0]),
  year: body.year, startYear: body.startYear, endYear: body.endYear
 });
 const sections = body.topic ? [body.topic] : insightSections.map(([id]) => id);
 const cards = insightCards(result, name => ({
  name, group: exampleMetadata[name], definition: sampleIndicators.find(item => item[0] === name)[3]
 }));
 return { sections, cards, result };
}

async function modelSelection({ sections, cards, result }, env = process.env, runtimeToken = '') {
 const token = env.AI_GATEWAY_API_KEY || runtimeToken || env.VERCEL_OIDC_TOKEN;
 if (!token || env.GEM_ILLUSTRATIVE_AI !== 'enabled') throw Error('Insights service not configured');
 const allowed = Object.fromEntries(sections.map(section => [
  section, sectionCandidates(section, cards, result.year).map(card => card.id)
 ]));
 if (Object.values(allowed).every(ids => !ids.length)) return Object.fromEntries(sections.map(section => [section, []]));
 const reply = await fetch('https://ai-gateway.vercel.sh/v1/chat/completions', {
  method: 'POST', redirect: 'error', signal: AbortSignal.timeout(12000),
  headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
  body: JSON.stringify({
   model: 'openai/gpt-4.1-mini', temperature: 0, max_tokens: 400,
   response_format: { type: 'json_object' },
   messages: [
    { role: 'system', content: 'You organise evidence for Malaysian policy officers reviewing illustrative modelling. Return a single JSON object with exactly the requested keys. Each value is an array of one or two distinct evidence IDs taken only from that key’s allowed list. If a list is empty return []. Prioritise decision relevance, cover different objectives in tradeoffs, and prefer both earlier and later evidence for time horizons when available. Output no prose or rankings. Scenario assumptions are context, not proven causes.' },
    { role: 'user', content: JSON.stringify({ dataset: 'Illustrative GEM renewable energy pathways', version: 'built-in-v1',
       scenarios: result.scenarios, period: [result.startYear, result.endYear], reportingYear: result.year, allowed, cards }) }
   ]
  })
 });
 if (!reply.ok) throw Error('Gateway HTTP ' + reply.status);
 const data = await reply.json();
 const choice = data.choices?.[0];
 if (choice?.finish_reason !== 'stop' || typeof choice.message?.content !== 'string') throw Error('No complete evidence selection');
 return validateInsightSelection(JSON.parse(choice.message.content), sections, cards, result.year);
}

module.exports = async function handler(req, res) {
 res.setHeader('Cache-Control', 'private, no-store');
 if (req.method !== 'POST') {
  res.setHeader('Allow', 'POST');
  return res.status(405).json({ error: 'Use POST.' });
 }
 if (req.headers.origin !== 'https://' + req.headers.host ||
     !/^application\/json(?:;|$)/i.test(req.headers['content-type'] || '')) {
  return res.status(403).json({ error: 'Use the toolkit to request insights.' });
 }
 let input;
 try { input = prepare(req.body); }
 catch { return res.status(400).json({ error: 'Only built-in illustrative evidence selections are accepted.' }); }
 try { return res.status(200).json({ selection: await modelSelection(input, process.env, req.headers['x-vercel-oidc-token']) }); }
 catch (error) {
  console.warn('Illustrative insights unavailable', /^Gateway HTTP \d{3}$/.test(error.message) ? error.message : error.message === 'Insights service not configured' ? 'missing server credentials or preview flag' : 'provider output did not pass validation');
  return res.status(503).json({ error: 'AI selection is unavailable. The deterministic summary remains available.' });
 }
};
module.exports.prepare = prepare;
module.exports.modelSelection = modelSelection;
