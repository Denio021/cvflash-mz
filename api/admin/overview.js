const { getAdminUser } = require('../../lib/admin-auth');

module.exports = async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });
  const auth = await getAdminUser(req);
  if (!auth.ok) return res.status(auth.status).json({ error: auth.error });

  const dbReady = Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);
  let metrics = { total: null, success: null, errors: null, recent: [], recentTokens: 0 };
  let metricsReady = false;

  if (dbReady) {
    try {
      const base = process.env.SUPABASE_URL.replace(/\/$/, '') + '/rest/v1/cvflash_ai_events';
      const headers = {
        apikey: process.env.SUPABASE_SERVICE_ROLE_KEY,
        Authorization: 'Bearer ' + process.env.SUPABASE_SERVICE_ROLE_KEY
      };
      const [all, ok, failed, recent] = await Promise.all([
        fetch(base + '?select=id', { headers: { ...headers, Prefer: 'count=exact', Range: '0-0' } }),
        fetch(base + '?select=id&status=eq.success', { headers: { ...headers, Prefer: 'count=exact', Range: '0-0' } }),
        fetch(base + '?select=id&status=eq.error', { headers: { ...headers, Prefer: 'count=exact', Range: '0-0' } }),
        fetch(base + '?select=event,model,status,duration_ms,prompt_tokens,completion_tokens,total_tokens,created_at&order=created_at.desc&limit=12', { headers })
      ]);

      if ([all, ok, failed, recent].every(response => response.ok)) {
        const count = response => {
          const value = Number((response.headers.get('content-range') || '').split('/')[1]);
          return Number.isFinite(value) ? value : 0;
        };
        const rows = await recent.json();
        metrics = {
          total: count(all),
          success: count(ok),
          errors: count(failed),
          recent: rows,
          recentTokens: rows.reduce((sum, row) => sum + (Number(row.total_tokens) || 0), 0)
        };
        metricsReady = true;
      }
    } catch (error) {
      console.error('CVFLASH admin AI metrics error:', error.message);
    }
  }

  return res.status(200).json({
    adminEmail: auth.user.email,
    aiConfigured: Boolean(process.env.GEMINI_API_KEY),
    supabaseConfigured: Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_ANON_KEY),
    metricsConfigured: dbReady && metricsReady,
    metrics,
    generatedAt: new Date().toISOString()
  });
};
