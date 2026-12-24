const { getAdminUser } = require('../../lib/admin-auth');
const headersFor = key => ({ apikey: key, Authorization: 'Bearer ' + key });

module.exports = async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });
  const auth = await getAdminUser(req);
  if (!auth.ok) return res.status(auth.status).json({ error: auth.error });
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return res.status(503).json({ error: 'Base de dados não configurada.' });
  const q = String(req.query.q || '').trim().slice(0, 80);
  const status = String(req.query.status || '');
  const page = Math.max(0, Math.min(1000, Number.parseInt(req.query.page || '0', 10) || 0));
  const allowed = ['creating', 'pending', 'paid', 'failed'];
  if (status && !allowed.includes(status)) return res.status(400).json({ error: 'Filtro inválido.' });
  const params = new URLSearchParams({
    select: 'reference,amount,currency,status,model,created_at,paid_at',
    order: 'created_at.desc',
    limit: '50',
    offset: String(page * 50)
  });
  if (q) params.set('reference', 'ilike.*' + q.replace(/[%,]/g, '') + '*');
  if (status) params.set('status', 'eq.' + status);
  try {
    const response = await fetch(url.replace(/\/$/, '') + '/rest/v1/cvflash_payments?' + params.toString(), { headers: headersFor(key) });
    if (!response.ok) throw new Error('Payment query failed');
    const rows = await response.json();
    const refs = rows.map(row => row.reference);
    let downloads = {};
    if (refs.length) {
      const d = new URLSearchParams({ select: 'reference,model,created_at', reference: 'in.(' + refs.join(',') + ')' });
      const dr = await fetch(url.replace(/\/$/, '') + '/rest/v1/cvflash_download_events?' + d.toString(), { headers: headersFor(key) });
      if (dr.ok) for (const event of await dr.json()) downloads[event.reference] = (downloads[event.reference] || 0) + 1;
    }
    return res.status(200).json({ rows: rows.map(row => ({ ...row, downloads: downloads[row.reference] || 0 })), page, pageSize: 50 });
  } catch (error) {
    console.error('CVFLASH admin transactions:', error.message);
    return res.status(503).json({ error: 'Não foi possível consultar as transacções.' });
  }
};
