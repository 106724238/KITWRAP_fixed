module.exports = (req,res) => {
  res.setHeader('Cache-Control','no-store');
  const url=process.env.SUPABASE_URL || '';
  const anon=process.env.SUPABASE_ANON_KEY || '';
  if(!url || !anon) return res.status(503).json({error:'Supabase chưa được cấu hình.'});
  return res.json({url,anonKey:anon});
};
