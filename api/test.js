'use strict';
/** POST /api/test — authenticated. Sends a test message to every saved contact. */
const { handler, allow, fail, send } = require('../lib/http');
const { requireUser } = require('../lib/supabase');
const tg = require('../lib/telegram');

module.exports = handler(async (req, res) => {
  if (!allow(req, res, ['POST'])) return;
  const auth = await requireUser(req, res);
  if (!auth) return;
  const { user, db } = auth;

  const [{ data: profile }, { data: contacts, error }] = await Promise.all([
    db.from('profiles').select('display_name').eq('id', user.id).maybeSingle(),
    db.from('emergency_contacts').select('telegram_chat_id').eq('user_id', user.id),
  ]);
  if (error) return fail(res, 500, 'Could not load your emergency contacts.', 'DB_READ');
  if (!contacts || !contacts.length) return fail(res, 400, 'Add at least one emergency contact first.', 'NO_CONTACTS');
  if (!tg.hasToken()) return send(res, 200, { ok: true, sent: 0, failed: 0, demo: true });

  const name = tg.escapeHtml((profile && profile.display_name) || 'A KITWRAP user');
  const html = [
    '🧪 <b>KITWRAP — Test message</b>',
    `<b>${name}</b> added you as an emergency contact.`,
    'If they ever need help, alerts will arrive in this chat.',
    '<i>Tin nhắn thử: bạn đã được thêm làm người liên hệ khẩn cấp.</i>',
    `<b>Time:</b> ${tg.timestamp()}`,
  ].join('\n');
  const r = await tg.broadcast(contacts.map((c) => c.telegram_chat_id), html);
  if (r.sent === 0) return fail(res, 502, `Telegram rejected the test message: ${r.errors[0] || 'unknown error'}`, 'TELEGRAM_FAILED');
  return send(res, 200, { ok: true, sent: r.sent, failed: r.failed, demo: false, errors: r.errors });
});
