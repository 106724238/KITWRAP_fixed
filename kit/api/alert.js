const { supabase, requireUser, methodNotAllowed } = require('../lib/supabase');

const LABELS = {
  SOS:'Người dùng nhấn nút SOS', FALL:'Phát hiện té ngã',
  HR_HIGH:'Nhịp tim quá nhanh', HR_LOW:'Nhịp tim quá chậm',
  HR_IRREGULAR:'Nhịp tim không đều',
  HR_REPORT:'Báo cáo nhịp tim', LOCATION:'Chia sẻ vị trí GPS'
};
const INFO = ['HR_REPORT','LOCATION'];
const DEVICES = { pendant:'Mặt dây chuyền', wristband:'Vòng đeo tay' };
const nowVN = () => new Date().toLocaleString('vi-VN', { timeZone:'Asia/Ho_Chi_Minh' });
const validLoc = (lat,lng) => Number.isFinite(lat) && Number.isFinite(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180;

async function sendTelegram(method, payload) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) return { demo:true };
  const response = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(payload)
  });
  const result = await response.json();
  if (!result.ok) throw new Error(result.description || 'Telegram error');
  return result;
}

module.exports = async (req, res) => {
  const user = await requireUser(req, res);
  if (!user) return;
  if (req.method !== 'POST') return methodNotAllowed(res, ['POST']);

  const { type, lat, lng, device } = req.body || {};
  const bpm = Math.round(Number(req.body?.bpm)) || null; // 0/null = chưa có dữ liệu
  if (!LABELS[type]) return res.status(400).json({ error:'Loại cảnh báo không hợp lệ.' });
  if (bpm != null && (bpm < 1 || bpm > 250)) return res.status(400).json({ error:'Giá trị nhịp tim không hợp lệ.' });

  const [{ data:profile }, { data:contacts, error:cErr }] = await Promise.all([
    supabase.from('profiles').select('display_name,last_alert_at').eq('id',user.id).maybeSingle(),
    supabase.from('emergency_contacts').select('display_name,telegram_chat_id').eq('user_id',user.id)
  ]);
  if (cErr) return res.status(500).json({ error:'Không thể tải danh sách người liên hệ.' });
  if (!contacts?.length) return res.status(400).json({ error:'Bạn chưa thêm người liên hệ khẩn cấp.' });

  const last = profile?.last_alert_at ? new Date(profile.last_alert_at).getTime() : 0;
  if (Date.now() - last < 3000) return res.status(429).json({ error:'Vui lòng đợi vài giây trước khi gửi tiếp.' });

  const { error:upErr } = await supabase.from('profiles').upsert({id:user.id, display_name:profile?.display_name || '', last_alert_at:new Date().toISOString()});
  if (upErr) return res.status(500).json({ error:'Không thể cập nhật trạng thái cảnh báo.' });

  const loc = validLoc(lat,lng) ? {lat,lng} : null;
  const lines = INFO.includes(type)
    ? ['ℹ️ KITWRAP — THÔNG BÁO', `${profile?.display_name || 'Người dùng'} — ${LABELS[type]}`]
    : ['🚨 KITWRAP — CẢNH BÁO KHẨN CẤP', `${profile?.display_name || 'Người dùng'} có thể cần trợ giúp.`, `Lý do: ${LABELS[type]}`];
  if (DEVICES[device]) lines.push(`Thiết bị: ${DEVICES[device]}`);
  if (bpm) lines.push(`Nhịp tim gần nhất: ${bpm} bpm`);
  lines.push(loc ? `Vị trí: https://maps.google.com/?q=${lat},${lng}` : 'Không có dữ liệu vị trí.');
  lines.push(`Thời gian: ${nowVN()}`);

  const outcomes = await Promise.allSettled(contacts.map(async c => {
    await sendTelegram('sendMessage',{chat_id:c.telegram_chat_id,text:lines.join('\n')});
    if (loc && process.env.TELEGRAM_BOT_TOKEN) await sendTelegram('sendLocation',{chat_id:c.telegram_chat_id,latitude:lat,longitude:lng});
  }));
  const sent = outcomes.filter(x=>x.status==='fulfilled').length;
  const failed = outcomes.length - sent;
  const demo = !process.env.TELEGRAM_BOT_TOKEN;
  const { error:saveErr } = await supabase.from('alerts').insert({
    user_id:user.id, alert_type:type, bpm:bpm || null, latitude:loc?.lat ?? null, longitude:loc?.lng ?? null,
    sent_count:sent, failed_count:failed, demo
  });
  if (saveErr) console.error('alerts insert:', saveErr.message);
  return res.json({ok:true,sent,failed,demo,saved:!saveErr});
};
