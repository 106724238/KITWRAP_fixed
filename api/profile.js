'use strict';
/**
 * GET /api/profile — authenticated. Display name + emergency contacts.
 * PUT /api/profile — authenticated. Replaces name and contacts (max 5).
 */
const { handler, allow, body, fail, send, cleanText } = require('../lib/http');
const { requireUser } = require('../lib/supabase');

const CHAT_ID = /^-?[0-9]{5,20}$/;
const MAX_CONTACTS = 5;

module.exports = handler(async (req, res) => {
  if (!allow(req, res, ['GET', 'PUT'])) return;
  const auth = await requireUser(req, res);
  if (!auth) return;
  const { user, db } = auth;

  if (req.method === 'GET') {
    const [{ data: profile, error: pErr }, { data: contacts, error: cErr }] = await Promise.all([
      db.from('profiles').select('display_name').eq('id', user.id).maybeSingle(),
      db.from('emergency_contacts').select('id,display_name,telegram_chat_id').eq('user_id', user.id).order('created_at'),
    ]);
    if (pErr || cErr) return fail(res, 500, 'Could not load your profile.', 'DB_READ');
    return send(res, 200, {
      email: user.email,
      name: (profile && profile.display_name) || '',
      contacts: (contacts || []).map((c) => ({ id: c.id, name: c.display_name, chatId: c.telegram_chat_id })),
    });
  }

  // PUT
  const input = body(req);
  const name = cleanText(input.name, 60);
  const raw = Array.isArray(input.contacts) ? input.contacts : [];
  if (raw.length > MAX_CONTACTS) return fail(res, 400, `You can save up to ${MAX_CONTACTS} contacts.`, 'TOO_MANY_CONTACTS');

  const contacts = [];
  for (let i = 0; i < raw.length; i++) {
    const c = raw[i] || {};
    const chatId = cleanText(c.chatId, 21).replace(/\s/g, '');
    const cname = cleanText(c.name, 60);
    if (!chatId && !cname) continue;
    if (!CHAT_ID.test(chatId)) return fail(res, 400, `Contact ${i + 1}: Telegram chat ID must be 5–20 digits (groups start with "-").`, 'INVALID_CHAT_ID');
    if (!cname) return fail(res, 400, `Contact ${i + 1}: please enter a name.`, 'INVALID_CONTACT_NAME');
    if (contacts.some((x) => x.telegram_chat_id === chatId)) return fail(res, 400, `Contact ${i + 1}: this chat ID is already in the list.`, 'DUPLICATE_CHAT_ID');
    contacts.push({ user_id: user.id, display_name: cname, telegram_chat_id: chatId });
  }

  const { error: pErr } = await db.from('profiles').upsert({ id: user.id, display_name: name, updated_at: new Date().toISOString() });
  if (pErr) return fail(res, 500, 'Could not save your profile.', 'DB_WRITE');

  // Insert the new set first, then remove the old rows, so a failed insert never wipes contacts.
  const { data: existing, error: eErr } = await db.from('emergency_contacts').select('id').eq('user_id', user.id);
  if (eErr) return fail(res, 500, 'Could not update your contacts.', 'DB_READ');
  if (contacts.length) {
    const { error: iErr } = await db.from('emergency_contacts').insert(contacts);
    if (iErr) return fail(res, 500, 'Could not save your contacts.', 'DB_WRITE');
  }
  const oldIds = (existing || []).map((r) => r.id);
  if (oldIds.length) {
    const { error: dErr } = await db.from('emergency_contacts').delete().eq('user_id', user.id).in('id', oldIds);
    if (dErr) return fail(res, 500, 'Could not remove old contacts.', 'DB_WRITE');
  }
  return send(res, 200, { ok: true, contacts: contacts.length });
});
