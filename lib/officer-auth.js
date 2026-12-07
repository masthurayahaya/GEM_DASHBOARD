const { fail } = require('./catalogue');

const cookieName = '__Host-gem_session';

function sameOrigin(req) {
  const origin = req.headers.origin;
  const expected = 'https://' + req.headers.host;
  if (origin !== expected || req.headers['sec-fetch-site'] === 'cross-site') {
    fail(403, 'Use the toolkit to submit this request.');
  }
  if (!/^application\/json(?:;|$)/i.test(req.headers['content-type'] || '')) {
    fail(415, 'Use a JSON request.');
  }
}

function authURL() {
  if (!process.env.GEM_NEON_AUTH_URL) fail(503, 'Officer sign-in is unavailable.');
  return new URL(process.env.GEM_NEON_AUTH_URL);
}

function sessionCookie(req) {
  const value = (req.headers.cookie || '').split(/;\s*/).find(cookie => cookie.startsWith(cookieName + '='));
  if (!value) return '';
  try {
    const managed = decodeURIComponent(value.slice(cookieName.length + 1));
    return /^(?:__Secure-)?[\w.-]+\.session_token=[\w.%+\-/=]+$/.test(managed) ? managed : '';
  } catch {
    return '';
  }
}

async function upstream(path, options = {}) {
  const base = authURL();
  return fetch(base.href.replace(/\/$/, '') + '/' + path, {
    method: options.body ? 'POST' : 'GET',
    cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(10000),
    headers: { Origin: base.origin, ...(options.cookie ? { Cookie: options.cookie } : {}),
      ...(options.body ? { 'Content-Type': 'application/json' } : {}) },
    body: options.body && JSON.stringify(options.body)
  });
}

async function user(req) {
  const cookie = sessionCookie(req);
  if (!cookie) return null;
  const reply = await upstream('get-session?disableCookieCache=true', { cookie });
  if (!reply.ok) return null;
  const session = await reply.json();
  return typeof session?.user?.id === 'string' ? session.user : null;
}

function writeCookie(res, value) {
  // The provider controls the underlying session's authoritative expiry.
  res.setHeader('Set-Cookie', cookieName + '=' + encodeURIComponent(value) +
    '; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=' + (value ? 604800 : 0));
}

async function signIn(req, res) {
  const { email, password } = req.body || {};
  if (typeof email !== 'string' || !email.trim() || email.length > 254 ||
      typeof password !== 'string' || !password || password.length > 512) {
    fail(400, 'Enter an officer email and password.');
  }
  const reply = await upstream('sign-in/email', { body: { email: email.trim(), password } });
  if (reply.status === 429) fail(429, 'Too many sign-in attempts. Try again shortly.');
  if (!reply.ok) fail(reply.status >= 500 ? 503 : 401, reply.status >= 500 ?
    'Officer sign-in is temporarily unavailable.' : 'Sign-in failed. Check your email and password.');
  const cookie = reply.headers.getSetCookie().map(value => value.split(';')[0])
    .find(value => /^(?:__Secure-)?[\w.-]+\.session_token=[\w.%+\-/=]+$/.test(value));
  if (!cookie) fail(503, 'The identity provider did not return a session.');
  writeCookie(res, cookie);
}

async function signOut(req, res) {
  const cookie = sessionCookie(req);
  writeCookie(res, '');
  if (cookie) await upstream('sign-out', { body: {}, cookie });
}

module.exports = { user, signIn, signOut, sameOrigin };
