const { neon } = require('@neondatabase/serverless');
const auth = require('../lib/officer-auth');
const { draft, inspect, requireOfficer, fail, versionIdPattern } = require('../lib/catalogue');

function database() {
  const url = process.env.GEM_CATALOGUE_DATABASE_URL;
  if (!url) fail(503, 'The central catalogue is unavailable.');
  return neon(url);
}

async function identity(req) {
  const account = await auth.user(req);
  if (!account) return null;
  const sql = database();
  const [officer] = await sql`SELECT role FROM gem_catalogue.officer WHERE user_id = ${account.id}`;
  return { id: account.id, role: officer?.role || null };
}

async function get(req, res) {
  const action = req.query?.action;
  const officer = await identity(req);
  if (action === 'session') return res.status(200).json({ signedIn: Boolean(officer), role: officer?.role || null });
  if (!officer) fail(401, 'Sign in to access the central catalogue.');
  requireOfficer(officer.role);
  const sql = database();
  const technical = officer.role === 'technical';
  if (action === 'list') {
    const datasets = await sql`
      SELECT id, dataset_key, version, name, source, first_year, last_year, scenarios,
             status, updated_at, approved_at
      FROM gem_catalogue.version
      WHERE status IN ('Approved', 'Illustrative') OR ${technical}
      ORDER BY dataset_key, version DESC`;
    return res.status(200).json({ datasets });
  }
  if (action !== 'dataset' || !versionIdPattern.test(req.query?.id || '')) fail(400, 'Select a valid dataset version.');
  const [dataset] = await sql`
    SELECT id, dataset_key, version, name, source, first_year, last_year, scenarios,
           indicators, mappings, records, status, updated_at, approved_at,
           CASE WHEN ${technical} THEN validation ELSE NULL END AS validation
    FROM gem_catalogue.version WHERE id = ${req.query.id}
    AND (status IN ('Approved', 'Illustrative') OR ${technical})`;
  if (!dataset) fail(404, 'Dataset version not found.');
  if (technical) {
    dataset.history = await sql`SELECT event, occurred_at, details FROM gem_catalogue.audit
      WHERE version_id = ${dataset.id} ORDER BY occurred_at, id`;
  }
  return res.status(200).json({ dataset });
}

async function post(req, res) {
  auth.sameOrigin(req);
  const body = req.body || {};
  if (body.action === 'sign-in') {
    await auth.signIn(req, res);
    return res.status(200).json({ ok: true });
  }
  if (body.action === 'sign-out') {
    await auth.signOut(req, res);
    return res.status(200).json({ ok: true });
  }
  const officer = await identity(req);
  if (!officer) fail(401, 'Sign in to manage datasets.');
  requireOfficer(officer.role, true);
  if (body.action === 'inspect') return res.status(200).json(inspect(body.text).result);

  const sql = database();
  if (body.action === 'submit') {
    const item = draft(body);
    // Serialize version number allocation for this dataset key.
    const [, , [version]] = await sql.transaction([
      sql`INSERT INTO gem_catalogue.dataset(key) VALUES (${item.key}) ON CONFLICT DO NOTHING`,
      sql`SELECT key FROM gem_catalogue.dataset WHERE key = ${item.key} FOR UPDATE`,
      sql`WITH inserted AS (
        INSERT INTO gem_catalogue.version (dataset_key, version, name, source, first_year, last_year,
          scenarios, indicators, mappings, records, validation, created_by)
        SELECT ${item.key}, COALESCE(MAX(version),0) + 1, ${item.name}, ${item.source},
          ${item.firstYear}, ${item.lastYear}, ${JSON.stringify(item.scenarios)}::jsonb,
          ${JSON.stringify(item.indicators)}::jsonb, ${JSON.stringify(item.mappings)}::jsonb,
          ${JSON.stringify(item.records)}::jsonb, ${JSON.stringify(item.validation)}::jsonb, ${officer.id}
        FROM gem_catalogue.version WHERE dataset_key = ${item.key}
        RETURNING id, version, status
      ), logged AS (
        INSERT INTO gem_catalogue.audit(version_id,event,actor,details)
        SELECT id,'validated',${officer.id},${JSON.stringify({ records: item.records.length, warnings: item.validation.warningCount })}::jsonb FROM inserted
        RETURNING version_id
      ) SELECT inserted.* FROM inserted JOIN logged ON logged.version_id = inserted.id`
    ]);
    return res.status(201).json({ version });
  }
  if (body.action !== 'approve' || !versionIdPattern.test(body.id || '') || body.reviewed !== true) {
    fail(400, 'Confirm the review of a valid dataset version before approving.');
  }
  const [version] = await sql`
    WITH approved AS (
      UPDATE gem_catalogue.version SET status = 'Approved', approved_by = ${officer.id},
        approved_at = now(), updated_at = now()
      WHERE id = ${body.id} AND status = 'Unverified'
      AND EXISTS (SELECT 1 FROM gem_catalogue.audit WHERE version_id = ${body.id} AND event = 'validated')
      RETURNING id, version, status
    ), logged AS (
      INSERT INTO gem_catalogue.audit(version_id,event,actor,details)
      SELECT id,'approved',${officer.id},'{"reviewed":true}'::jsonb FROM approved
      RETURNING version_id
    ) SELECT approved.* FROM approved JOIN logged ON logged.version_id = approved.id`;
  if (!version) fail(409, 'Only a validated unverified version can be approved.');
  return res.status(200).json({ version });
}

module.exports = async function officerEndpoint(req, res) {
  res.setHeader('Cache-Control', 'private, no-store');
  try {
    if (req.method === 'GET') return await get(req, res);
    if (req.method === 'POST') return await post(req, res);
    res.setHeader('Allow', 'GET, POST');
    return res.status(405).json({ error: 'Use GET or POST.' });
  } catch (error) {
    if (!error.status) console.error('Officer endpoint failed:', error.code || error.name);
    return res.status(error.status || 503).json({ error: error.status ? error.message : 'The officer service is temporarily unavailable.' });
  }
};
