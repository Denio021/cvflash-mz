const { findOrder, verifyKivoraPayment, updateOrder } = require('../lib/kivora');

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const event = req.body || {};
    const type = String(event.type || '');
    const data = event.data || {};

    // Eventos de criação/pendência nunca desbloqueiam um PDF.
    if (type === 'payment.created' || type === 'payment.pending') {
      return res.status(200).json({ received: true });
    }

    if (!['payment.completed', 'payment.failed'].includes(type)) {
      return res.status(200).json({ received: true, ignored: true });
    }

    const reference = String(data.reference || '');
    const paymentId = String(data.id || '');
    if (!reference || !paymentId) return res.status(400).json({ error: 'Invalid payment event' });

    const order = await findOrder(reference);
    if (!order || order.kivora_payment_id !== paymentId) {
      return res.status(200).json({ received: true, ignored: true });
    }

    // A documentação da Kivora não descreve assinatura criptográfica do webhook.
    // Por isso, nunca confiamos no payload: consultamos a API autenticada da Kivora.
    const payment = await verifyKivoraPayment(paymentId, reference);
    if (!payment) return res.status(400).json({ error: 'Payment could not be verified' });

    if (payment.status === 'paid') {
      await updateOrder(reference, { status: 'paid', paid_at: new Date().toISOString() });
    } else if (payment.status === 'failed') {
      await updateOrder(reference, { status: 'failed' });
    }

    return res.status(200).json({ received: true });
  } catch (error) {
    console.error('CVFLASH Kivora webhook error:', error.message);
    return res.status(500).json({ error: 'Webhook processing failed' });
  }
};
