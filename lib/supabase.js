'use strict';
/**
 * Server-side Supabase access.
 *
 * The service-role client is created lazily and only when both
 * SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are present. A missing
 * variable is reported as a 503 configuration error, never disguised as
 * an expired session (the previous code silently created a client with a
 * placeholder key, so misconfiguration surfaced as "invalid session").
 */
const { createClient } = require('@supabase/supabase-js');
const { HttpError, fail } = require('./http');

let admin = null;

function missingSupabaseEnv() {
  return ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY'].filter((k) => !process.env[k]);
}

function isConfigured() {
  return missingSupabaseEnv().length === 0;
}

function getAdmin() {
  const missing = missingSupabaseEnv();
  if (missing.length) {
    throw new HttpError(503, `Server is not configured: missing ${missing.join(', ')}.`, 'SERVER_NOT_CONFIGURED');
  }
  if (!admin) {
    admin = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
      auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
    });
  }
  return admin;
}

/**
 * Validates the caller's Supabase access token (Authorization: Bearer ...).
 * Returns { user, db } or writes an error response and returns null.
 */
async function requireUser(req, res) {
  const db = getAdmin();
  const header = String(req.headers.authorization || '');
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (!token) {
    fail(res, 401, 'Please sign in to continue.', 'AUTH_REQUIRED');
    return null;
  }
  const { data, error } = await db.auth.getUser(token);
  if (error || !data || !data.user) {
    const status = error && error.status >= 500 ? 502 : 401;
    fail(res, status,
      status === 401 ? 'Your session has expired. Please sign in again.' : 'Authentication service is unavailable.',
      status === 401 ? 'SESSION_EXPIRED' : 'AUTH_UPSTREAM');
    return null;
  }
  return { user: data.user, db };
}

module.exports = { getAdmin, requireUser, isConfigured, missingSupabaseEnv };
