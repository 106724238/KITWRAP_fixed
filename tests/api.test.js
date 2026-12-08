'use strict';
// API tests: run with `npm test` (Node's built-in test runner, no extra deps).
// Telegram and Supabase are mocked; no network access or real credentials needed.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const root = path.join(__dirname, '..');
const ENV_KEYS = ['SUPABASE_URL', 'SUPABASE_ANON_KEY', 'SUPABASE_SERVICE_ROLE_KEY', 'TELEGRAM_BOT_TOKEN', 'TELEGRAM_CHAT_ID'];

function fresh(mod) {
  for (const k of Object.keys(require.cache)) if (k.startsWith(path.join(root, 'api')) || k.startsWith(path.join(root, 'lib'))) delete require.cache[k];
  return require(path.join(root, mod));
}
function resetEnv(env = {}) {
  ENV_KEYS.forEach((k) => delete process.env[k]);
  Object.assign(process.env, env);
}
function call(handler, { method = 'POST', body = {}, headers = {} } = {}) {
  return new Promise((resolve) => {
    const req = { method, body, headers: { host: 'kitwrap.test', 'x-forwarded-for': headers.ip || '203.0.113.' + Math.floor(Math.random() * 250), ...headers }, socket: {} };
    const res = {
      statusCode: 200, headers: {},
      setHeader(k, v) { this.headers[k.toLowerCase()] = v; },
      end(data) { resolve({ status: this.statusCode, headers: this.headers, json: data ? JSON.parse(data) : null }); },
    };
    Promise.resolve(handler(req, res));
  });
}
function mockTelegram(impl) {
  const calls = [];
  global.fetch = async (url, opts) => {
    calls.push({ url: String(url), body: JSON.parse(opts.body) });
    return impl ? impl(url, opts) : { status: 200, json: async () => ({ ok: true, result: { message_id: 1 } }) };
  };
  return calls;
}
const realFetch = global.fetch;
test.afterEach(() => { global.fetch = realFetch; resetEnv(); });

const valid = { name: 'Lan Nguyen', contact: 'lan@example.com', topic: 'demo', message: 'Could we see a live demo next week?', elapsedMs: 9000 };

// ------------------------------------------------------------------ contact
test('contact: delivers a formatted, escaped message to TELEGRAM_CHAT_ID', async () => {
  resetEnv({ TELEGRAM_BOT_TOKEN: 'TEST_TOKEN', TELEGRAM_CHAT_ID: '123456789' });
  const calls = mockTelegram();
  const r = await call(fresh('api/contact.js'), { body: { ...valid, name: 'Bob <script>' } });
  assert.equal(r.status, 200);
  assert.match(r.json.reference, /^KW-[0-9A-F]{6}$/);
  assert.equal(calls.length, 1);
  assert.match(calls[0].url, /\/botTEST_TOKEN\/sendMessage$/);
  const msg = calls[0].body;
  assert.equal(msg.chat_id, '123456789');
  assert.equal(msg.parse_mode, 'HTML');
  assert.ok(msg.text.includes('Bob &lt;script&gt;'), 'HTML must be escaped');
  assert.ok(msg.text.includes('Demo / presentation request'));
  assert.ok(msg.text.includes('lan@example.com'));
  assert.ok(/ICT, UTC\+7/.test(msg.text), 'timestamp present');
  assert.ok(!JSON.stringify(r.json).includes('TEST_TOKEN'), 'token never echoed');
});

test('contact: validation errors return 422 with per-field messages', async () => {
  resetEnv({ TELEGRAM_BOT_TOKEN: 't', TELEGRAM_CHAT_ID: '1' });
  const calls = mockTelegram();
  const r = await call(fresh('api/contact.js'), { body: { name: 'A', contact: 'not a contact', message: 'short', elapsedMs: 9000 } });
  assert.equal(r.status, 422);
  assert.ok(r.json.fields.name && r.json.fields.contact && r.json.fields.message);
  assert.equal(calls.length, 0);
});

test('contact: honeypot and too-fast submissions are silently dropped', async () => {
  resetEnv({ TELEGRAM_BOT_TOKEN: 't', TELEGRAM_CHAT_ID: '1' });
  const calls = mockTelegram();
  const h = fresh('api/contact.js');
  assert.equal((await call(h, { body: { ...valid, website: 'spam.example' } })).status, 200);
  assert.equal((await call(h, { body: { ...valid, elapsedMs: 300 } })).status, 200);
  assert.equal(calls.length, 0);
});

test('contact: duplicate message is rejected with 409', async () => {
  resetEnv({ TELEGRAM_BOT_TOKEN: 't', TELEGRAM_CHAT_ID: '1' });
  const calls = mockTelegram();
  const h = fresh('api/contact.js');
  assert.equal((await call(h, { body: valid })).status, 200);
  const r = await call(h, { body: { ...valid, message: '  could WE see a live demo next week?  ' } });
  assert.equal(r.status, 409);
  assert.equal(calls.length, 1);
});

test('contact: rate limit after 5 messages per IP', async () => {
  resetEnv({ TELEGRAM_BOT_TOKEN: 't', TELEGRAM_CHAT_ID: '1' });
  mockTelegram();
  const h = fresh('api/contact.js');
  const statuses = [];
  for (let i = 0; i < 7; i++) statuses.push((await call(h, { headers: { ip: '198.51.100.7' }, body: { ...valid, message: valid.message + ' #' + i } })).status);
  assert.deepEqual(statuses, [200, 200, 200, 200, 200, 429, 429]);
});

test('contact: Telegram failure returns 502 without leaking details', async () => {
  resetEnv({ TELEGRAM_BOT_TOKEN: 't', TELEGRAM_CHAT_ID: '1' });
  mockTelegram(() => ({ status: 400, json: async () => ({ ok: false, error_code: 400, description: 'Bad Request: chat not found' }) }));
  const r = await call(fresh('api/contact.js'), { body: valid });
  assert.equal(r.status, 502);
  assert.equal(r.json.code, 'TELEGRAM_FAILED');
});

test('contact: missing Telegram configuration returns 503', async () => {
  resetEnv({ TELEGRAM_BOT_TOKEN: 't' });
  const r = await call(fresh('api/contact.js'), { body: valid });
  assert.equal(r.status, 503);
  assert.equal(r.json.code, 'CONTACT_NOT_CONFIGURED');
});

test('contact: only POST is allowed', async () => {
  const r = await call(fresh('api/contact.js'), { method: 'GET' });
  assert.equal(r.status, 405);
  assert.equal(r.headers.allow, 'POST');
});

// ------------------------------------------------------- config / auth guard
test('config: exposes only URL + anon key, never the service role key', async () => {
  resetEnv({ SUPABASE_URL: 'https://x.supabase.co', SUPABASE_ANON_KEY: 'anon', SUPABASE_SERVICE_ROLE_KEY: 'SERVICE_SECRET', TELEGRAM_BOT_TOKEN: 'BOT_SECRET' });
  const r = await call(fresh('api/config.js'), { method: 'GET' });
  assert.equal(r.status, 200);
  assert.deepEqual(Object.keys(r.json).sort(), ['ok', 'supabaseAnonKey', 'supabaseUrl']);
  const s = JSON.stringify(r.json);
  assert.ok(!s.includes('SERVICE_SECRET') && !s.includes('BOT_SECRET'));
});

test('config: missing env reports the variable names (503)', async () => {
  resetEnv();
  const r = await call(fresh('api/config.js'), { method: 'GET' });
  assert.equal(r.status, 503);
  assert.match(r.json.error, /SUPABASE_URL, SUPABASE_ANON_KEY/);
});

test('protected routes: misconfigured server is a 503, not a fake "session expired"', async () => {
  resetEnv();
  for (const [file, method] of [['api/profile.js', 'GET'], ['api/alert.js', 'POST'], ['api/alerts.js', 'GET'], ['api/test.js', 'POST'], ['api/cancel.js', 'POST']]) {
    const r = await call(fresh(file), { method, headers: { authorization: 'Bearer x' } });
    assert.equal(r.status, 503, file);
    assert.equal(r.json.code, 'SERVER_NOT_CONFIGURED', file);
  }
});

test('health: reports booleans only', async () => {
  resetEnv({ TELEGRAM_BOT_TOKEN: 'BOT_SECRET' });
  const r = await call(fresh('api/health.js'), { method: 'GET' });
  assert.equal(r.status, 200);
  assert.equal(r.json.config.telegramBotToken, true);
  assert.equal(r.json.config.supabaseUrl, false);
  assert.ok(!JSON.stringify(r.json).includes('BOT_SECRET'));
});

// --------------------------------------------- authenticated routes (mock DB)
function fakeDb(state) {
  // Minimal chainable stand-in for the supabase-js query builder.
  return {
    auth: { getUser: async (t) => (t === 'good' ? { data: { user: { id: 'u1', email: 'u1@example.com' } }, error: null } : { data: {}, error: { status: 401, message: 'bad jwt' } }) },
    from(table) {
      const q = { table, op: 'select', filters: [] };
      const api = {
        select() { return api; }, eq(c, v) { q.filters.push([c, v]); return api; }, in() { return api; }, order() { return api; }, limit() { return api; }, gte() { return api; },
        maybeSingle() { return Promise.resolve({ data: state[table] && state[table][0] || null, error: null }); },
        upsert(row) { state.upserts.push([table, row]); return Promise.resolve({ error: null }); },
        insert(rows) { state.inserts.push([table, rows]); return Promise.resolve({ error: null }); },
        delete() { q.op = 'delete'; state.deletes.push(table); return api; },
        then(res, rej) { return Promise.resolve({ data: state[table] || [], error: null }).then(res, rej); },
      };
      return api;
    },
  };
}
function withDb(state) {
  resetEnv({ SUPABASE_URL: 'https://x.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'k' });
  const sb = fresh('lib/supabase.js');
  const db = fakeDb(state);
  sb.getAdmin = () => db; // handlers call requireUser → getAdmin via module exports below
  const orig = sb.requireUser;
  sb.requireUser = async (req, res) => {
    const token = String(req.headers.authorization || '').replace('Bearer ', '');
    const { data, error } = await db.auth.getUser(token);
    if (error) { res.statusCode = 401; res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify({ ok: false, code: 'SESSION_EXPIRED' })); return null; }
    return { user: data.user, db };
  };
  return orig;
}
function load(file) { return require(path.join(root, file)); }

test('profile: rejects invalid chat IDs and saves valid contacts', async () => {
  const state = { profiles: [], emergency_contacts: [], upserts: [], inserts: [], deletes: [] };
  withDb(state);
  const h = load('api/profile.js');
  const bad = await call(h, { method: 'PUT', headers: { authorization: 'Bearer good' }, body: { name: 'Linh', contacts: [{ name: 'Mum', chatId: 'abc' }] } });
  assert.equal(bad.status, 400);
  assert.equal(bad.json.code, 'INVALID_CHAT_ID');
  const ok = await call(h, { method: 'PUT', headers: { authorization: 'Bearer good' }, body: { name: 'Linh', contacts: [{ name: 'Mum', chatId: '123456789' }, { name: '', chatId: '' }] } });
  assert.equal(ok.status, 200);
  assert.equal(ok.json.contacts, 1);
  assert.equal(state.inserts[0][1][0].user_id, 'u1', 'contacts are always bound to the caller');
});

test('profile: expired token is a 401 SESSION_EXPIRED', async () => {
  withDb({ upserts: [], inserts: [], deletes: [] });
  const r = await call(load('api/profile.js'), { method: 'GET', headers: { authorization: 'Bearer expired' } });
  assert.equal(r.status, 401);
  assert.equal(r.json.code, 'SESSION_EXPIRED');
});

test('alert: sends to every contact, includes location, stores the alert', async () => {
  const state = {
    profiles: [{ display_name: 'Linh <b>', last_alert_at: null }],
    emergency_contacts: [{ display_name: 'Mum', telegram_chat_id: '111111' }, { display_name: 'Dad', telegram_chat_id: '222222' }],
    upserts: [], inserts: [], deletes: [],
  };
  withDb(state);
  process.env.TELEGRAM_BOT_TOKEN = 'T';
  const calls = mockTelegram();
  const r = await call(load('api/alert.js'), { headers: { authorization: 'Bearer good' }, body: { type: 'FALL', bpm: 160, lat: 10.77, lng: 106.7, device: 'wristband' } });
  assert.equal(r.status, 200);
  assert.equal(r.json.sent, 2);
  assert.equal(calls.filter((c) => c.url.endsWith('/sendMessage')).length, 2);
  assert.equal(calls.filter((c) => c.url.endsWith('/sendLocation')).length, 2);
  const text = calls[0].body.text;
  assert.ok(text.includes('Fall detected') && text.includes('160 bpm') && text.includes('KITWRAP Wristband'));
  assert.ok(text.includes('Linh &lt;b&gt;'));
  const saved = state.inserts.find(([t]) => t === 'alerts')[1];
  assert.equal(saved.alert_type, 'FALL');
  assert.equal(saved.user_id, 'u1');
});

test('alert: rejects unknown types and out-of-range heart rate', async () => {
  withDb({ upserts: [], inserts: [], deletes: [] });
  const h = load('api/alert.js');
  assert.equal((await call(h, { headers: { authorization: 'Bearer good' }, body: { type: 'HACK' } })).status, 400);
  assert.equal((await call(h, { headers: { authorization: 'Bearer good' }, body: { type: 'SOS', bpm: 999 } })).status, 400);
});
