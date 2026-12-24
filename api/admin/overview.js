const { getAdminUser } = require('../../lib/admin-auth');

const serviceHeaders = key => ({
  apikey: key,
  Authorization: `Bearer ${key}`
});

async function countRows(url, headers) {
  const response = await fetch(url, {
    headers: { ...headers, Prefer: 'count=exact', Range: '0-0' }
  });
  if (!response.ok) throw new Error('Não foi possível contar os registos.');
  const range = response.headers.get('content-range') || '';
  const total = Number(range.split('/')[1]);
  if (!Number.isFinite(total)) throw new Error('Contagem indisponível.');
  return total;
}

async function getRevenue(base, headers) {
  let offset = 0;
  let revenue = 0;
  const pageSize = 1000;
  while (true) {
    const response = await fetch(
      `${base}?select=amount&status=eq.paid&order=created_at.asc&limit=${pageSize}&offset=${offset}`,
      { headers }
    );
    if (!response.ok) throw new Error('Não foi possível calcular a receita.');
    const rows = await response.json();
    for (const row of rows) revenue += Number(row.amount) || 0;
    if (rows.length < pageSize) break;
    offset += pageSize;
    if (offset >= 100000) throw new Error('Limite de cálculo atingido.');
  }
  return revenue;
}

module.exports = async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });
  const auth = await getAdminUser(req);
  if (!auth.ok) return res.status(auth.status).json({ error: auth.error });

  const dbReady = Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);
  let metrics = { total: null, success: null, errors: null, recent: [] };
  let metricsReady = false;
  let payments = {
    configured: false,
    total: null,
    paid: null,
    pending: null,
    failed: null,
    revenue: null,
    recent: []
  };

  if (dbReady) {
    const baseUrl = process.env.SUPABASE_URL.replace(/\/$/, '') + '/rest/v1/';
    const headers = serviceHeaders(process.env.SUPABASE_SERVICE_ROLE_KEY);

    try {
      const aiBase = baseUrl + 'cvflash_ai_events';
      const [total, success, errors, recent] = await Promise.all([
        countRows(`${aiBase}?select=id`, headers),
        countRows(`${aiBase}?select=id&status=eq.success`, headers),
        countRows(`${aiBase}?select=id&status=eq.error`, headers),
        fetch(`${aiBase}?select=event,model,status,duration_ms,created_at&order=created_at.desc&limit=12`, { headers })
      ]);
      if (!recent.ok) throw new Error('Não foi possível carregar a actividade da IA.');
      metrics = { total, success, errors, recent: await recent.json() };
      metricsReady = true;
    } catch (error) {
      console.error('CVFLASH admin AI metrics:', error.message);
    }

    try {
      const paymentBase = baseUrl + 'cvflash_payments';
      const [total, paid, pending, failed, revenue, recentResponse, chartResponse] = await Promise.all([
        countRows(`${paymentBase}?select=id`, headers),
        countRows(`${paymentBase}?select=id&status=eq.paid`, headers),
        countRows(`${paymentBase}?select=id&status=eq.pending`, headers),
        countRows(`${paymentBase}?select=id&status=eq.failed`, headers),
        getRevenue(paymentBase, headers),
        fetch(`${paymentBase}?select=reference,amount,currency,status,model,created_at,paid_at&order=created_at.desc&limit=20`, { headers }),
        fetch(`${paymentBase}?select=amount,paid_at,created_at&status=eq.paid&order=paid_at.desc&limit=1000`, { headers })
      ]);
      if (!recentResponse.ok || !chartResponse.ok) throw new Error('Não foi possível carregar os pagamentos recentes.');
      const chartRows = await chartResponse.json();
      const now = new Date();
      const daily = Array.from({length: 14}, (_, i) => { const d = new Date(now); d.setDate(d.getDate() - (13-i)); return { label: d.toISOString().slice(0,10), amount: 0, count: 0 }; });
      const weekly = Array.from({length: 8}, (_, i) => { const d = new Date(now); d.setDate(d.getDate() - (7-i)*7); const start = new Date(d); start.setDate(start.getDate()-6); return { label: start.toISOString().slice(0,10), amount: 0, count: 0 }; });
      const monthly = Array.from({length: 12}, (_, i) => { const d = new Date(now.getFullYear(), now.getMonth()-(11-i), 1); return { label: d.toISOString().slice(0,7), amount: 0, count: 0 }; });
      for (const row of chartRows) { const date = new Date(row.paid_at || row.created_at); const day = date.toISOString().slice(0,10); const month = day.slice(0,7); const amount = Number(row.amount)||0; const di=daily.find(x=>x.label===day); if(di){di.amount+=amount;di.count++;} const wi=weekly.find(x=>{const start=new Date(x.label+'T00:00:00Z');const end=new Date(start);end.setDate(end.getDate()+7);return date>=start&&date<end;});if(wi){wi.amount+=amount;wi.count++;} const mi=monthly.find(x=>x.label===month);if(mi){mi.amount+=amount;mi.count++;} }
      payments = {
        configured: true,
        total,
        paid,
        pending,
        failed,
        revenue,
        recent: await recentResponse.json(), charts: { daily, weekly, monthly }
      };
    } catch (error) {
      console.error('CVFLASH admin payment metrics:', error.message);
    }
  }

  return res.status(200).json({
    adminEmail: auth.user.email,
    aiConfigured: Boolean(process.env.GEMINI_API_KEY),
    supabaseConfigured: Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_ANON_KEY),
    metricsConfigured: dbReady && metricsReady,
    payments,
    metrics,
    generatedAt: new Date().toISOString()
  });
};
