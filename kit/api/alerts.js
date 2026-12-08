const { supabase, requireUser, methodNotAllowed } = require('../lib/supabase');

module.exports = async (req, res) => {
  const user = await requireUser(req, res);
  if (!user) return;
  if (req.method !== 'GET') return methodNotAllowed(res, ['GET']);
  const { data, error } = await supabase.from('alerts')
    .select('id,alert_type,bpm,latitude,longitude,sent_count,failed_count,demo,created_at')
    .eq('user_id', user.id).order('created_at', { ascending:false }).limit(20);
  if (error) return res.status(500).json({ error:'Không thể tải lịch sử cảnh báo.' });
  return res.json((data || []).map(a => ({ type:a.alert_type, bpm:a.bpm, loc:a.latitude == null ? null : {lat:a.latitude,lng:a.longitude}, sent:a.sent_count, failed:a.failed_count, demo:a.demo, at:a.created_at })));
};
