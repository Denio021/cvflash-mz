const crypto = require('crypto');
const { getConfig, supabaseRequest, kivoraRequest, normalizePhone } = require('../lib/kivora');

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    getConfig();
    const phone = normalizePhone(req.body && req.body.phone);
    if (!phone) return res.status(400).json({ error: 'Introduz um número moçambicano válido com 9 dígitos.' });

    const reference = 'CVF-' + crypto.randomUUID();
    const accessToken = crypto.randomBytes(32).toString('hex');

    await supabaseRequest('cvflash_payments', {
      method: 'POST',
      headers: { Prefer: 'return=minimal' },
      body: JSON.stringify({
        reference,
        access_token: accessToken,
        amount: 40,
        currency: 'MZN',
        status: 'creating'
      })
    });

    let payment;
    try {
      payment = await kivoraRequest('/v1/c2b', {
        method: 'POST',
        body: JSON.stringify({
          phone,
          amount: 40,
          currency: 'MZN',
          reference,
          description: 'Descarregamento de currículo CVFLASH'
        })
      });
    } catch (error) {
      await supabaseRequest('cvflash_payments?reference=eq.' + encodeURIComponent(reference), {
        method: 'PATCH',
        body: JSON.stringify({ status: 'failed', updated_at: new Date().toISOString() })
      }).catch(() => {});
      console.error('Kivora charge creation failed:', error.details || error.message);
      return res.status(502).json({ error: 'Não foi possível iniciar o pagamento. Confirma o número e tenta novamente.' });
    }

    if (!payment || !payment.id || payment.reference !== reference || Number(payment.amount) !== 40 || payment.currency !== 'MZN') {
      console.error('Unexpected Kivora payment response:', payment);
      return res.status(502).json({ error: 'A resposta do serviço de pagamento não pôde ser validada.' });
    }

    await supabaseRequest('cvflash_payments?reference=eq.' + encodeURIComponent(reference), {
      method: 'PATCH',
      body: JSON.stringify({
        kivora_payment_id: payment.id,
        status: payment.status === 'paid' ? 'paid' : 'pending',
        updated_at: new Date().toISOString(),
        ...(payment.status === 'paid' ? { paid_at: new Date().toISOString() } : {})
      })
    });

    return res.status(201).json({
      reference,
      token: accessToken,
      status: payment.status === 'paid' ? 'paid' : 'pending',
      message: 'Pedido de pagamento enviado. Autoriza a operação no teu telemóvel.'
    });
  } catch (error) {
    console.error('CVFLASH payment setup error:', error.message);
    return res.status(503).json({ error: 'O serviço de pagamento ainda não está configurado.' });
  }
};
