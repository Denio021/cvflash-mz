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

    if (payment.status === 'paid' && order.status !== 'paid') {
      await updateOrder(reference, { status: 'paid', paid_at: new Date().toISOString() });
    } else if (payment.status === 'failed' && order.status !== 'paid') {
      // Um evento atrasado não pode revogar um pagamento já confirmado.
      await updateOrder(reference, { status: 'failed' });
    }

    return res.status(200).json({ received: true });
  } catch (error) {
    const details = error && error.details && typeof error.details === 'object'
      ? error.details
      : {};
    console.error('CVFLASH Kivora webhook error:', {
      message: String(error && error.message || 'Unknown error').slice(0, 300),
      status: Number.isInteger(error && error.status) ? error.status : null,
      supabaseCode: typeof details.code === 'string' ? details.code.slice(0, 80) : null,
      supabaseMessage: typeof details.message === 'string' ? details.message.slice(0, 300) : null
    });
    return res.status(500).json({ error: 'Webhook processing failed' });
  }
};
