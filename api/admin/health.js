const { getAdminUser } = require('../../lib/admin-auth');
module.exports = async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });
  const auth = await getAdminUser(req);
  if (!auth.ok) return res.status(auth.status).json({ error: auth.error });
  const base = process.env.SUPABASE_URL && process.env.SUPABASE_URL.replace(/\/$/, '') + '/rest/v1/';
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const checks = { supabase: false, paymentsTable: false, aiEventsTable: false, downloadsTable: false, geminiConfigured: Boolean(process.env.GEMINI_API_KEY), kivoraConfigured: Boolean(process.env.KIVORA_API_KEY) };
  if (base && key) {
    const headers = { apikey: key, Authorization: 'Bearer ' + key, Range: '0-0' };
    for (const [name, table] of [['paymentsTable','cvflash_payments'],['aiEventsTable','cvflash_ai_events'],['downloadsTable','cvflash_download_events'],['analyticsTable','cvflash_analytics_events']]) {
      try {
        const response = await fetch(base + table + '?select=' + (table === 'cvflash_payments' ? 'reference' : 'id'), { headers });
        checks[name] = response.ok;
        if (name === 'paymentsTable') checks.supabase = response.ok;
      } catch (_) {}
    }
  }
  return res.status(200).json({ checks, generatedAt: new Date().toISOString() });
};
