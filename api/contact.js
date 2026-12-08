'use strict';
/**
 * POST /api/contact — public website form → KITWRAP owner's Telegram.
 *
 * Flow: validate + sanitise → honeypot/timing bot checks → rate limit
 * (per instance + persistent via Supabase when configured) → duplicate check
 * → Telegram sendMessage to TELEGRAM_CHAT_ID → log outcome.
 */
const crypto = require('crypto');
const { handler, allow, body, fail, send, cleanText, clientIp, rateLimit } = require('../lib/http');
const { getAdmin, isConfigured } = require('../lib/supabase');
const tg = require('../lib/telegram');

const TOPICS = {
  general: 'General enquiry',
  demo: 'Demo / presentation request',
  collaboration: 'Collaboration',
  feedback: 'Product feedback',
  support: 'Technical support',
};
const LIMIT = { perIp: 5, windowMs: 10 * 60 * 1000 };
const DUPLICATE_WINDOW_MS = 10 * 60 * 1000;
const MIN_FILL_MS = 2500; // humans need more than ~2.5 s to fill the form
const recent = new Map(); // fingerprint -> timestamp (per-instance duplicate guard)

const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');
const ipHash = (ip) => sha(`${process.env.SUPABASE_URL || 'kitwrap'}|${ip}`).slice(0, 32);

function validate(input) {
  const errors = {};
  const name = cleanText(input.name, 80);
  const contact = cleanText(input.contact, 120);
  const message = cleanText(input.message, 2000, { multiline: true });
  const topic = Object.prototype.hasOwnProperty.call(TOPICS, input.topic) ? input.topic : 'general';

  if (name.length < 2) errors.name = 'Please enter your name (at least 2 characters).';
  if (message.length < 10) errors.message = 'Please write a message of at least 10 characters.';
  if (String(input.message || '').length > 2000) errors.message = 'Messages are limited to 2000 characters.';
  if (contact) {
    const email = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(contact);
    const phone = /^\+?[0-9 ().-]{7,20}$/.test(contact);
    const handle = /^@[A-Za-z0-9_]{4,32}$/.test(contact);
    if (!email && !phone && !handle) errors.contact = 'Enter an email, phone number or Telegram @username — or leave it empty.';
  }
  if (/(https?:\/\/[^\s]+[\s\S]*){4,}/i.test(message)) errors.message = 'Too many links in the message.';
  return { errors, value: { name, contact, message, topic } };
}

module.exports = handler(async (req, res) => {
  if (!allow(req, res, ['POST'])) return;
  const input = body(req);

  // 1. Bot traps: hidden "website" field must stay empty; form must not be submitted instantly.
  const elapsed = Number(input.elapsedMs);
  if (input.website || (Number.isFinite(elapsed) && elapsed < MIN_FILL_MS)) {
    return send(res, 200, { ok: true, reference: 'KW-' + crypto.randomBytes(3).toString('hex').toUpperCase() });
  }

  // 2. Validation.
  const { errors, value } = validate(input);
  if (Object.keys(errors).length) return fail(res, 422, 'Please correct the highlighted fields.', 'VALIDATION', { fields: errors });

  // 3. Delivery must be configured — report exactly which variable is missing.
  const missing = ['TELEGRAM_BOT_TOKEN', 'TELEGRAM_CHAT_ID'].filter((k) => !process.env[k]);
  if (missing.length) {
    console.error('[contact] not configured, missing:', missing.join(', '));
    return fail(res, 503, 'Message delivery is temporarily unavailable. Please try again later.', 'CONTACT_NOT_CONFIGURED');
  }

  // 4. Rate limiting (instance memory first, then shared Supabase log).
  const ip = clientIp(req);
  const ipKey = ipHash(ip);
  const local = rateLimit('contact:' + ipKey, LIMIT.perIp, LIMIT.windowMs);
  if (!local.ok) {
    res.setHeader('Retry-After', String(local.retryAfter));
    return fail(res, 429, `Too many messages. Please try again in ${Math.ceil(local.retryAfter / 60)} minute(s).`, 'RATE_LIMITED');
  }

  const fingerprint = sha([value.name.toLowerCase(), value.contact.toLowerCase(), value.message.toLowerCase().replace(/\s+/g, ' ')].join('|'));
  const now = Date.now();
  for (const [k, t] of recent) if (now - t > DUPLICATE_WINDOW_MS) recent.delete(k);
  if (recent.has(fingerprint)) return fail(res, 409, 'This message was already sent. We have received it.', 'DUPLICATE');

  const db = isConfigured() ? getAdmin() : null;
  if (db) {
    const since = new Date(now - LIMIT.windowMs).toISOString();
    const [byIp, dup] = await Promise.all([
      db.from('contact_messages').select('id', { count: 'exact', head: true }).eq('ip_hash', ipKey).gte('created_at', since),
      db.from('contact_messages').select('id', { count: 'exact', head: true }).eq('fingerprint', fingerprint).eq('status', 'sent')
        .gte('created_at', new Date(now - DUPLICATE_WINDOW_MS).toISOString()),
    ]);
    if (byIp.error || dup.error) {
      // Table missing or DB down: keep working with the in-memory guards only.
      console.error('[contact] persistent guard unavailable:', (byIp.error || dup.error).message);
    } else {
      if (byIp.count >= LIMIT.perIp) return fail(res, 429, 'Too many messages. Please try again later.', 'RATE_LIMITED');
      if (dup.count > 0) return fail(res, 409, 'This message was already sent. We have received it.', 'DUPLICATE');
    }
  }

  // 5. Deliver.
  const reference = 'KW-' + crypto.randomBytes(3).toString('hex').toUpperCase();
  const e = tg.escapeHtml;
  const origin = String(req.headers['x-forwarded-host'] || req.headers.host || '').replace(/[^a-z0-9.:-]/gi, '');
  const html = [
    '📨 <b>KITWRAP — New website message</b>',
    '━━━━━━━━━━━━━━━━',
    `<b>From:</b> ${e(value.name)}`,
    `<b>Contact:</b> ${value.contact ? e(value.contact) : '<i>not provided</i>'}`,
    `<b>Topic:</b> ${TOPICS[value.topic]}`,
    '',
    '<b>Message:</b>',
    `<blockquote>${e(value.message)}</blockquote>`,
    '━━━━━━━━━━━━━━━━',
    `🕒 ${tg.timestamp()}`,
    `🌐 Source: ${e(origin || 'KITWRAP website')} · contact form`,
    `🆔 Ref: <code>${reference}</code>`,
  ].join('\n');

  let status = 'sent';
  let deliveryError = null;
  try {
    await tg.sendMessage(process.env.TELEGRAM_CHAT_ID, html);
  } catch (err) {
    status = 'failed';
    deliveryError = err;
    console.error('[contact] Telegram delivery failed:', err.message);
  }

  if (db) {
    const { error } = await db.from('contact_messages').insert({
      reference, name: value.name, contact: value.contact || null, topic: value.topic, message: value.message,
      ip_hash: ipKey, fingerprint, status, error: deliveryError ? deliveryError.message.slice(0, 300) : null,
    });
    if (error) console.error('[contact] log insert failed:', error.message);
  }

  if (deliveryError) {
    if (deliveryError.retryAfter) res.setHeader('Retry-After', String(deliveryError.retryAfter));
    return fail(res, 502, 'We could not deliver your message right now. Please try again in a moment.', 'TELEGRAM_FAILED');
  }
  recent.set(fingerprint, now);
  return send(res, 200, { ok: true, reference, sentAt: new Date(now).toISOString() });
});
