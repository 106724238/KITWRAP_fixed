'use strict';
/**
 * GET /api/config — public browser configuration.
 * Only the Supabase URL and the *anon* key are returned; both are designed to
 * be public and are protected by Row Level Security. Secrets are never sent.
 */
const { handler, allow, fail, send } = require('../lib/http');

module.exports = handler(async (req, res) => {
  if (!allow(req, res, ['GET'])) return;
  const missing = ['SUPABASE_URL', 'SUPABASE_ANON_KEY'].filter((k) => !process.env[k]);
  if (missing.length) {
    return fail(res, 503, `Sign-in is not configured on the server (missing ${missing.join(', ')}).`, 'AUTH_NOT_CONFIGURED');
  }
  return send(res, 200, { ok: true, supabaseUrl: process.env.SUPABASE_URL, supabaseAnonKey: process.env.SUPABASE_ANON_KEY });
});
