const { getAdminUser } = require('../../lib/admin-auth');

module.exports = async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const auth = await getAdminUser(req);
  if (!auth.ok) return res.status(auth.status).json({ error: auth.error });

  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    return res.status(200).json({
      configured: false,
      summary: { total: null, paid: null, pending: null, failed: null, revenue: null },
      recent: []
    });
  }

  try {
    const base = url.replace(/\/$/, '') + '/rest/v1/cvflash_payments';
    const headers = {
      apikey: key,
      Authorization: 'Bearer ' + key,
      Prefer: 'count=exact'
    };
    const count = async (filter = '') => {
      const response = await fetch(base + '?select=id' + filter, {
        method: 'HEAD',
        headers: { ...headers, Range: '0-0' }
      });
      if (!response.ok) throw new Error('Could not read payment totals');
      const range = response.headers.get('content-range') || '';
      const total = Number(range.split('/')[1]);
      return Number.isFinite(total) ? total : 0;
    };

    const [total, paid, pending, failed] = await Promise.all([
      count(),
      count('&status=eq.paid'),
      count('&status=in.(creating,pending)'),
      count('&status=eq.failed')
    ]);

    const recentResponse = await fetch(
      base + '?select=reference,amount,currency,status,paid_at,created_at,updated_at&order=created_at.desc&limit=25',
      { headers: { apikey: key, Authorization: 'Bearer ' + key } }
    );
    if (!recentResponse.ok) throw new Error('Could not read recent payments');
    const recent = await recentResponse.json();

    return res.status(200).json({
      configured: true,
      summary: { total, paid, pending, failed, revenue: paid * 40 },
      recent
    });
  } catch (error) {
    console.error('CVFLASH admin payments error:', error.message);
    return res.status(503).json({ error: 'Não foi possível carregar os pagamentos.' });
  }
};
