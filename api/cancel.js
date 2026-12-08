'use strict';
/** POST /api/cancel — authenticated. Tells contacts the last alert was a false alarm. */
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

  const { error: upErr } = await db.from('profiles').upsert({
    id: user.id, display_name: (profile && profile.display_name) || '', last_alert_at: null,
  });
  if (upErr) return fail(res, 500, 'Could not update your profile.', 'DB_WRITE');

  if (!tg.hasToken()) return send(res, 200, { ok: true, sent: 0, failed: 0, demo: true });
  const name = tg.escapeHtml((profile && profile.display_name) || 'The KITWRAP user');
  const html = [
    '✅ <b>KITWRAP — False alarm</b>',
    `<b>${name}</b> confirmed they are safe. No action is needed.`,
    '<i>Báo nhầm — người dùng xác nhận đang an toàn.</i>',
    `<b>Time:</b> ${tg.timestamp()}`,
  ].join('\n');
  const r = await tg.broadcast((contacts || []).map((c) => c.telegram_chat_id), html);
  return send(res, 200, { ok: true, sent: r.sent, failed: r.failed, demo: false });
});
