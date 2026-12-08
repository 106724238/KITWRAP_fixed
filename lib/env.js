'use strict';
/**
 * Normalise configuration values once per cold start.
 *
 * Values pasted into a dashboard or piped into a CLI on Windows can pick up
 * invisible whitespace (a trailing "\r", a space or a newline). A token with a
 * trailing "\r" makes Telegram answer 404 "Not Found" and Supabase reject the
 * key, which looks like a wrong credential even though the visible text is
 * correct. Trimming here makes every route see the clean value.
 */
const KEYS = [
  'SUPABASE_URL',
  'SUPABASE_ANON_KEY',
  'SUPABASE_SERVICE_ROLE_KEY',
  'TELEGRAM_BOT_TOKEN',
  'TELEGRAM_CHAT_ID',
];

for (const key of KEYS) {
  const value = process.env[key];
  if (typeof value === 'string') {
    const clean = value.trim();
    if (clean) process.env[key] = clean;
    else delete process.env[key];
  }
}

module.exports = { KEYS };
