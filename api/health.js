'use strict';
/**
 * GET /api/health — public deployment check.
 * Reports which integrations are configured (true/false) and whether the
 * database answers. Never returns any secret or environment value.
 */
const { handler, allow, send } = require('../lib/http');
const { getAdmin, isConfigured } = require('../lib/supabase');
const { call, hasToken } = require('../lib/telegram');

module.exports = handler(async (req, res) => {
  if (!allow(req, res, ['GET'])) return;
  const env = (k) => Boolean(process.env[k]);
  let database = 'not_configured';
  let databaseError;
  if (isConfigured()) {
    const { error } = await getAdmin().from('profiles').select('id').limit(1);
    database = error ? 'error' : 'ok';
    // Only the error code / short reason (never a value) to make misconfiguration diagnosable.
    if (error) databaseError = String(error.code || error.message || error.status || 'unknown').slice(0, 80);
  }
  // Ask Telegram who the bot is (public info only) so a wrong token is obvious.
  let telegram = 'not_configured';
  if (hasToken()) {
    try {
      const me = await call('getMe', {});
      telegram = me && me.username ? `ok (@${me.username})` : 'ok';
    } catch (err) {
      telegram = err && (err.status === 404 || err.status === 401) ? 'invalid_token' : `error (${String(err && err.message || '').slice(0, 60)})`;
    }
  }
  send(res, 200, {
    ok: true,
    service: 'kitwrap-api',
    time: new Date().toISOString(),
    config: {
      supabaseUrl: env('SUPABASE_URL'),
      supabaseAnonKey: env('SUPABASE_ANON_KEY'),
      supabaseServiceRole: env('SUPABASE_SERVICE_ROLE_KEY'),
      telegramBotToken: env('TELEGRAM_BOT_TOKEN'),
      telegramChatId: env('TELEGRAM_CHAT_ID'),
    },
    database,
    telegram,
    ...(databaseError ? { databaseError } : {}),
  });
});
