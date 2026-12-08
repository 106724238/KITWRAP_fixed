const { supabase, requireUser, methodNotAllowed } = require('../lib/supabase');

module.exports = async (req,res) => {
  const user = await requireUser(req,res);
  if (!user) return;
  if (req.method !== 'POST') return methodNotAllowed(res,['POST']);
  const [{data:profile},{data:contacts,error}] = await Promise.all([
    supabase.from('profiles').select('display_name').eq('id',user.id).maybeSingle(),
    supabase.from('emergency_contacts').select('telegram_chat_id').eq('user_id',user.id)
  ]);
  if (error) return res.status(500).json({error:'Không thể tải danh sách người liên hệ.'});
  if (!contacts?.length) return res.status(400).json({error:'Bạn chưa thêm người liên hệ.'});
  const token=process.env.TELEGRAM_BOT_TOKEN;
  if (!token) return res.json({ok:true,sent:0,failed:0,demo:true});
  const results=await Promise.allSettled(contacts.map(async c=>{
    const r=await fetch(`https://api.telegram.org/bot${token}/sendMessage`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({chat_id:c.telegram_chat_id,text:`Tin nhắn thử từ KITWRAP. ${profile?.display_name || 'Người dùng'} đã thêm bạn làm liên hệ khẩn cấp.`})});
    const j=await r.json(); if(!j.ok) throw new Error(j.description || 'Telegram error');
  }));
  const sent=results.filter(x=>x.status==='fulfilled').length;
  return res.json({ok:true,sent,failed:results.length-sent,demo:false});
};
