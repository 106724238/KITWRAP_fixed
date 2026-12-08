'use strict';
/** GET /api/alerts — authenticated. The caller's 20 most recent alerts. */
const { handler, allow, fail, send } = require('../lib/http');
const { requireUser } = require('../lib/supabase');

module.exports = handler(async (req, res) => {
  if (!allow(req, res, ['GET'])) return;
  const auth = await requireUser(req, res);
  if (!auth) return;
  const { data, error } = await auth.db.from('alerts')
    .select('id,alert_type,bpm,latitude,longitude,sent_count,failed_count,demo,created_at')
    .eq('user_id', auth.user.id)
    .order('created_at', { ascending: false })
    .limit(20);
  if (error) return fail(res, 500, 'Could not load alert history.', 'DB_READ');
  return send(res, 200, (data || []).map((a) => ({
    id: a.id,
    type: a.alert_type,
    bpm: a.bpm,
    loc: a.latitude == null ? null : { lat: a.latitude, lng: a.longitude },
    sent: a.sent_count,
    failed: a.failed_count,
    demo: a.demo,
    at: a.created_at,
  })));
});
