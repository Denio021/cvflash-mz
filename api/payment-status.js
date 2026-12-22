const {
  getConfig, findOrder, safeTokenMatch, verifyKivoraPayment, updateOrder
} = require('../lib/kivora');

module.exports = async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    getConfig();
    const reference = String(req.query && req.query.reference || '');
    const token = String(req.query && req.query.token || '');
    const cvModel = String(req.query && req.query.model || '');
    if (!/^CVF-[0-9a-f-]{36}$/i.test(reference) || !/^[0-9a-f]{64}$/i.test(token) || !['classic', 'executive', 'corporate'].includes(cvModel)) {
      return res.status(400).json({ error: 'Pedido inválido.' });
    }

    const order = await findOrder(reference);
    if (!order || !safeTokenMatch(order.access_token, token) || order.cv_model !== cvModel) {
      return res.status(404).json({ error: 'Pedido não encontrado.' });
    }
    if (order.status === 'paid') return res.status(200).json({ status: 'paid' });
    if (order.status === 'failed') return res.status(200).json({ status: 'failed' });
    if (!order.kivora_payment_id) return res.status(200).json({ status: 'pending' });

    const payment = await verifyKivoraPayment(order.kivora_payment_id, reference);
    if (!payment) return res.status(502).json({ error: 'Não foi possível validar o estado do pagamento.' });

    if (payment.status === 'paid') {
      await updateOrder(reference, { status: 'paid', paid_at: new Date().toISOString() });
      return res.status(200).json({ status: 'paid' });
    }
    if (payment.status === 'failed') {
      await updateOrder(reference, { status: 'failed' });
      return res.status(200).json({ status: 'failed' });
    }
    return res.status(200).json({ status: 'pending' });
  } catch (error) {
    console.error('CVFLASH payment status error:', error.message);
    return res.status(503).json({ error: 'Não foi possível consultar o pagamento.' });
  }
};
