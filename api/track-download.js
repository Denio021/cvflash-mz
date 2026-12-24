const { safeTokenMatch } = require('../lib/kivora');

const headersFor = key => ({
  apikey: key,
  Authorization: 'Bearer ' + key,
  'Content-Type': 'application/json'
});

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return res.status(503).json({ error: 'Base de dados não configurada.' });

  try {
    const body = req.body || {};
    const reference = String(body.reference || '');
    const token = String(body.token || '');
    const model = String(body.model || '');
    if (!/^CVF-[0-9a-f-]{36}$/i.test(reference) ||
        !/^[0-9a-f]{64}$/i.test(token) ||
        !['classic', 'executive', 'corporate'].includes(model)) {
      return res.status(400).json({ error: 'Pedido inválido.' });
    }

    const base = url.replace(/\\/$/, '') + '/rest/v1/';
    const orderResponse = await fetch(base + 'cvflash_payments?reference=eq.' + encodeURIComponent(reference) + '&select=reference,status,access_token,model', {
      headers: headersFor(key)
    });
    if (!orderResponse.ok) throw new Error('Não foi possível validar o pagamento.');
    const orders = await orderResponse.json();
    const order = Array.isArray(orders) ? orders[0] : null;
    if (!order || order.status !== 'paid' || !safeTokenMatch(order.access_token, token) ||
        (order.model && order.model !== model)) {
      return res.status(403).json({ error: 'Acesso não autorizado.' });
    }

    const response = await fetch(base + 'cvflash_download_events', {
      method: 'POST',
      headers: { ...headersFor(key), Prefer: 'return=minimal' },
      body: JSON.stringify({ reference, model })
    });
    if (!response.ok) throw new Error('Não foi possível guardar o download.');
    return res.status(201).json({ recorded: true });
  } catch (error) {
    console.error('CVFLASH download tracking error:', error.message);
    return res.status(503).json({ error: 'Não foi possível registar o download.' });
  }
};
