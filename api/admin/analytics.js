const { getAdminUser } = require('../../lib/admin-auth');

const headersFor = key => ({ apikey: key, Authorization: 'Bearer ' + key });

async function readRows(base, headers, table, params) {
  const rows = [];
  const pageSize = 1000;
  for (let offset = 0; offset < 10000; offset += pageSize) {
    const query = new URLSearchParams({ ...params, limit: String(pageSize), offset: String(offset) });
    const response = await fetch(base + table + '?' + query.toString(), { headers });
    if (!response.ok) throw new Error('Falha ao consultar ' + table);
    const batch = await response.json();
    rows.push(...batch);
    if (batch.length < pageSize) return rows;
  }
  return rows;
}

module.exports = async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });
  const auth = await getAdminUser(req);
  if (!auth.ok) return res.status(auth.status).json({ error: auth.error });

  const days = Number.parseInt(req.query.days || '7', 10);
  if (![7, 30, 90].includes(days)) return res.status(400).json({ error: 'Período inválido.' });
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return res.status(503).json({ error: 'Base de dados não configurada.' });

  const since = new Date(Date.now() - days * 86400000).toISOString();
  const base = url.replace(/\/$/, '') + '/rest/v1/';
  const headers = headersFor(key);

  try {
    const [events, abandoned] = await Promise.all([
      readRows(base, headers, 'cvflash_analytics_events', {
        select: 'event,visitor_id,session_id,device,created_at',
        created_at: 'gte.' + since,
        order: 'created_at.asc'
      }),
      readRows(base, headers, 'cvflash_payments', {
        select: 'reference',
        status: 'in.(creating,pending)',
        created_at: 'lt.' + new Date(Date.now() - 30 * 60000).toISOString()
      })
    ]);

    const visitors = new Set();
    const devices = { mobile: new Set(), tablet: new Set(), desktop: new Set() };
    const daily = new Map();
    let buyClicks = 0;
    let paymentStarts = 0;

    for (const event of events) {
      visitors.add(event.visitor_id);
      if (devices[event.device]) devices[event.device].add(event.visitor_id);
      const date = String(event.created_at).slice(0, 10);
      if (!daily.has(date)) daily.set(date, { date, visitors: new Set(), buyClicks: 0, paymentStarts: 0 });
      const day = daily.get(date);
      day.visitors.add(event.visitor_id);
      if (event.event === 'buy_click') { buyClicks++; day.buyClicks++; }
      if (event.event === 'payment_started') { paymentStarts++; day.paymentStarts++; }
    }

    return res.status(200).json({
      days,
      visitors: visitors.size,
      buyClicks,
      paymentStarts,
      possibleAbandonedPayments: abandoned.length,
      devices: {
        mobile: devices.mobile.size,
        tablet: devices.tablet.size,
        desktop: devices.desktop.size
      },
      daily: Array.from(daily.values()).map(day => ({
        date: day.date,
        visitors: day.visitors.size,
        buyClicks: day.buyClicks,
        paymentStarts: day.paymentStarts
      }))
    });
  } catch (error) {
    console.error('CVFLASH admin analytics:', error.message);
    return res.status(503).json({ error: 'Não foi possível consultar as estatísticas de visitantes.' });
  }
};
