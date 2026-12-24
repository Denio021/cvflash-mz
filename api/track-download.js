const { getConfig, findOrder, safeTokenMatch, supabaseRequest } = require('../lib/kivora');

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed' });
  }
  try {
    getConfig();
    const body = req.body || {};
    const reference = String(body.reference || '');
    const token = String(body.token || '');
    const model = String(body.model || '');
    if (!/^CVF-[0-9a-f-]{36}$/i.test(reference) ||
        !/^[0-9a-f]{64}$/i.test(token) ||
        !['classic', 'executive', 'corporate'].includes(model)) {
      return res.status(400).json({ error: 'Pedido inválido.' });
    }
    const order = await findOrder(reference);
    if (!order || order.status !== 'paid' || !safeTokenMatch(order.access_token, token)) {
      return res.status(403).json({ error: 'Acesso não autorizado.' });
    }
    await supabaseRequest('cvflash_download_events', {
      method: 'POST',
      headers: { Prefer: 'return=minimal' },
      body: JSON.stringify({ reference, model })
    });
    return res.status(201).json({ recorded: true });
  } catch (error) {
    console.error('CVFLASH download tracking error:', error.message);
    return res.status(503).json({ error: 'Não foi possível registar o download.' });
  }
};
