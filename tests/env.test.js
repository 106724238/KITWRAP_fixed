'use strict';
const test = require('node:test');
const assert = require('node:assert');

test('configuration values are trimmed of invisible whitespace', () => {
  process.env.TELEGRAM_BOT_TOKEN = '123456:ABCdef\r';
  process.env.TELEGRAM_CHAT_ID = ' 987654321\r\n';
  process.env.SUPABASE_URL = '   ';
  delete require.cache[require.resolve('../lib/env')];
  require('../lib/env');
  assert.strictEqual(process.env.TELEGRAM_BOT_TOKEN, '123456:ABCdef');
  assert.strictEqual(process.env.TELEGRAM_CHAT_ID, '987654321');
  assert.strictEqual(process.env.SUPABASE_URL, undefined);
  delete process.env.TELEGRAM_BOT_TOKEN;
  delete process.env.TELEGRAM_CHAT_ID;
});
