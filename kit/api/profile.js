const { supabase, requireUser, methodNotAllowed } = require('../lib/supabase');

module.exports = async (req, res) => {
  const user = await requireUser(req, res);
  if (!user) return;

  if (req.method === 'GET') {
    const [{ data: profile, error: pErr }, { data: contacts, error: cErr }] = await Promise.all([
      supabase.from('profiles').select('display_name').eq('id', user.id).maybeSingle(),
      supabase.from('emergency_contacts').select('id,display_name,telegram_chat_id').eq('user_id', user.id).order('created_at')
    ]);
    if (pErr || cErr) return res.status(500).json({ error: 'Không thể tải hồ sơ.' });
    return res.json({ name: profile?.display_name || '', contacts: (contacts || []).map(c => ({ id:c.id, name:c.display_name, chatId:c.telegram_chat_id })) });
  }

  if (req.method === 'PUT') {
    const name = String(req.body?.name || '').trim().slice(0, 60);
    const raw = Array.isArray(req.body?.contacts) ? req.body.contacts.slice(0, 5) : [];
    const contacts = raw.map(c => ({
      user_id: user.id,
      display_name: String(c.name || '').trim().slice(0, 60),
      telegram_chat_id: String(c.chatId || '').trim()
    })).filter(c => /^-?[0-9]{5,20}$/.test(c.telegram_chat_id));

    const { error: pErr } = await supabase.from('profiles').upsert({ id:user.id, display_name:name, updated_at:new Date().toISOString() });
    if (pErr) return res.status(500).json({ error: 'Không thể lưu hồ sơ.' });

    const { error: dErr } = await supabase.from('emergency_contacts').delete().eq('user_id', user.id);
    if (dErr) return res.status(500).json({ error: 'Không thể cập nhật người liên hệ.' });
    if (contacts.length) {
      const { error: iErr } = await supabase.from('emergency_contacts').insert(contacts);
      if (iErr) return res.status(500).json({ error: 'Không thể lưu người liên hệ.' });
    }
    return res.json({ ok:true, contacts:contacts.length });
  }

  return methodNotAllowed(res, ['GET','PUT']);
};
