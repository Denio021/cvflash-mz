module.exports = async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });
  const configured = Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_ANON_KEY);
  return res.status(200).json({ configured, url: configured ? process.env.SUPABASE_URL : '', anonKey: configured ? process.env.SUPABASE_ANON_KEY : '' });
};
