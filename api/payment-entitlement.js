const { getConfig, findOrder, safeTokenMatch } = require('../lib/kivora');

module.exports = async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Method not allowed' });
  }
  try {
    getConfig();
    const reference = String(req.query && req.query.reference || '');
    const token = String(req.query && req.query.token || '');
    const model = String(req.query && req.query.model || '');
    if (!/^CVF-[0-9a-f-]{36}$/i.test(reference) || !/^[0-9a-f]{64}$/i.test(token) ||
        !['classic', 'executive', 'corporate'].includes(model)) {
      return res.status(400).json({ error: 'Pedido inválido.' });
    }
    const order = await findOrder(reference);
    if (!order || !safeTokenMatch(order.access_token, token) || order.cv_model !== model || order.status !== 'paid' || !order.paid_at) {
      return res.status(200).json({ valid: false });
    }
    const expiresAt = new Date(new Date(order.paid_at).getTime() + 72 * 60 * 60 * 1000);
    const valid = Number.isFinite(expiresAt.getTime()) && Date.now() < expiresAt.getTime();
    return res.status(200).json({ valid, model, expiresAt: expiresAt.toISOString() });
  } catch (error) {
    console.error('CVFLASH entitlement check failed:', error.message);
    return res.status(503).json({ error: 'Não foi possível validar o acesso.' });
  }
};
