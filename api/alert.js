'use strict';
/**
 * POST /api/alert — authenticated.
 * Sends an emergency (or informational) alert to the signed-in user's
 * emergency contacts on Telegram and stores it in `alerts`.
 */
const { handler, allow, body, fail, send } = require('../lib/http');
const { requireUser } = require('../lib/supabase');
const tg = require('../lib/telegram');
const { ALERT_TYPES, DEVICES, validLocation } = require('../lib/alerts');

const COOLDOWN_MS = 3000;

module.exports = handler(async (req, res) => {
  if (!allow(req, res, ['POST'])) return;
  const auth = await requireUser(req, res);
  if (!auth) return;
  const { user, db } = auth;
  const input = body(req);

  const type = String(input.type || '');
  const meta = ALERT_TYPES[type];
  if (!meta) return fail(res, 400, 'Unknown alert type.', 'INVALID_TYPE');

  let bpm = null;
  if (input.bpm != null && input.bpm !== '' && Number(input.bpm) !== 0) {
    bpm = Math.round(Number(input.bpm));
    if (!Number.isFinite(bpm) || bpm < 1 || bpm > 250) return fail(res, 400, 'Heart rate must be between 1 and 250 bpm.', 'INVALID_BPM');
  }
  const lat = typeof input.lat === 'number' ? input.lat : null;
  const lng = typeof input.lng === 'number' ? input.lng : null;
  const loc = validLocation(lat, lng) ? { lat, lng } : null;
  const device = DEVICES[input.device] || null;

  const [{ data: profile, error: pErr }, { data: contacts, error: cErr }] = await Promise.all([
    db.from('profiles').select('display_name,last_alert_at').eq('id', user.id).maybeSingle(),
    db.from('emergency_contacts').select('display_name,telegram_chat_id').eq('user_id', user.id),
  ]);
  if (pErr || cErr) return fail(res, 500, 'Could not load your emergency contacts.', 'DB_READ');
  if (!contacts || !contacts.length) return fail(res, 400, 'Add at least one emergency contact before sending alerts.', 'NO_CONTACTS');

  const last = profile && profile.last_alert_at ? Date.parse(profile.last_alert_at) : 0;
  if (Date.now() - last < COOLDOWN_MS) {
    res.setHeader('Retry-After', '3');
    return fail(res, 429, 'Please wait a few seconds before sending another alert.', 'COOLDOWN');
  }
  const { error: upErr } = await db.from('profiles').upsert({
    id: user.id, display_name: (profile && profile.display_name) || '', last_alert_at: new Date().toISOString(),
  });
  if (upErr) return fail(res, 500, 'Could not update alert state.', 'DB_WRITE');

  const name = tg.escapeHtml((profile && profile.display_name) || user.email || 'A KITWRAP user');
  const lines = meta.urgent
    ? ['🚨 <b>KITWRAP — EMERGENCY ALERT</b>', `<b>${name}</b> may need help.`, '', `<b>Reason:</b> ${meta.en}`, `<i>${meta.vi}</i>`]
    : ['ℹ️ <b>KITWRAP — Status update</b>', `<b>${name}</b> — ${meta.en}`, `<i>${meta.vi}</i>`];
  if (device) lines.push(`<b>Device:</b> ${device}`);
  if (bpm) lines.push(`<b>Heart rate:</b> ${bpm} bpm`);
  lines.push(loc
    ? `<b>Location:</b> <a href="https://maps.google.com/?q=${loc.lat},${loc.lng}">${loc.lat.toFixed(5)}, ${loc.lng.toFixed(5)}</a>`
    : '<b>Location:</b> not available');
  lines.push(`<b>Time:</b> ${tg.timestamp()}`);
  if (meta.urgent) lines.push('', 'Please try to contact them immediately.');

  const demo = !tg.hasToken();
  const result = demo
    ? { sent: 0, failed: 0 }
    : await tg.broadcast(contacts.map((c) => c.telegram_chat_id), lines.join('\n'), loc);

  const { error: saveErr } = await db.from('alerts').insert({
    user_id: user.id, alert_type: type, bpm, latitude: loc ? loc.lat : null, longitude: loc ? loc.lng : null,
    sent_count: result.sent, failed_count: result.failed, demo,
  });
  if (saveErr) console.error('[alert] insert failed:', saveErr.message);

  if (!demo && result.sent === 0) {
    return fail(res, 502, `Telegram rejected the alert: ${result.errors[0] || 'unknown error'}`, 'TELEGRAM_FAILED', { saved: !saveErr });
  }
  return send(res, 200, { ok: true, sent: result.sent, failed: result.failed, demo, saved: !saveErr });
});
