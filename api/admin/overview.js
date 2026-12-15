const { getAdminUser } = require('../../lib/admin-auth');
module.exports = async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });
  const auth = await getAdminUser(req);
  if (!auth.ok) return res.status(auth.status).json({ error: auth.error });
  const dbReady = Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);
  let metrics = { total: null, success: null, errors: null, recent: [] };
  let metricsReady = false;
  if (dbReady) {
    try {
      const base = process.env.SUPABASE_URL.replace(/\/$/, '') + '/rest/v1/cvflash_ai_events';
      const headers = { apikey: process.env.SUPABASE_SERVICE_ROLE_KEY, Authorization: `Bearer ${process.env.SUPABASE_SERVICE_ROLE_KEY}` };
      const [all, ok, failed, recent] = await Promise.all([
        fetch(`${base}?select=id`, { headers: { ...headers, Prefer: 'count=exact', Range: '0-0' } }),
        fetch(`${base}?select=id&status=eq.success`, { headers: { ...headers, Prefer: 'count=exact', Range: '0-0' } }),
        fetch(`${base}?select=id&status=eq.error`, { headers: { ...headers, Prefer: 'count=exact', Range: '0-0' } }),
        fetch(`${base}?select=event,model,status,duration_ms,created_at&order=created_at.desc&limit=12`, { headers })
      ]);
      if ([all, ok, failed, recent].every(r => r.ok)) {
        const count = r => Number((r.headers.get('content-range') || '').split('/')[1] || 0);
        metrics = { total: count(all), success: count(ok), errors: count(failed), recent: await recent.json() };
        metricsReady = true;
      }
    } catch (_) {}
  }
  return res.status(200).json({
    adminEmail: auth.user.email,
    aiConfigured: Boolean(process.env.GEMINI_API_KEY),
    supabaseConfigured: Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_ANON_KEY),
    metricsConfigured: dbReady && metricsReady,
    metrics,
    payments: 'disabled_demo',
    generatedAt: new Date().toISOString()
  });
};
