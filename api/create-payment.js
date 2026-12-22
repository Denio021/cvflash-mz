const { getConfig, supabaseRequest, kivoraRequest, normalizePhone, findOrder, safeTokenMatch } = require('../lib/kivora');

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    getConfig();
    const body = req.body || {};
    const phone = normalizePhone(body.phone);
    const reference = String(body.reference || '');
    const accessToken = String(body.token || '');
    const cvModel = String(body.model || '');
    if (!['classic', 'executive', 'corporate'].includes(cvModel)) return res.status(400).json({ error: 'Modelo de currículo inválido.' });
    if (!phone) return res.status(400).json({ error: 'Introduz um número moçambicano válido com 9 dígitos.' });
    if (!/^CVF-[0-9a-f-]{36}$/i.test(reference) || !/^[0-9a-f]{64}$/i.test(accessToken)) {
      return res.status(400).json({ error: 'Pedido de pagamento inválido. Actualiza a página e tenta novamente.' });
    }

    // A mesma referência é reutilizada em cada tentativa: a Kivora trata-a como chave idempotente.
    let order = await findOrder(reference);
    if (order) {
      if (!safeTokenMatch(order.access_token, accessToken) || order.cv_model !== cvModel) {
        return res.status(409).json({ error: 'Este pedido não pode ser reutilizado.' });
      }
      if (order.status === 'paid') {
        return res.status(200).json({ reference, token: accessToken, status: 'paid' });
      }
      if (order.status === 'failed') {
        return res.status(409).json({ error: 'Este pedido foi recusado. Inicia um novo pedido.' });
      }
      if (order.kivora_payment_id) {
        const existingPayment = await kivoraRequest('/v1/c2b/' + encodeURIComponent(order.kivora_payment_id));
        if (
          existingPayment.id !== order.kivora_payment_id ||
          existingPayment.reference !== reference ||
          Number(existingPayment.amount) !== 40 ||
          existingPayment.currency !== 'MZN'
        ) throw new Error('Existing Kivora payment could not be verified');
        if (existingPayment.status === 'paid') {
          // A primeira confirmação define o início das 72 horas. Repetições
          // nunca prolongam o prazo de um pagamento já confirmado.
          if (order.status !== 'paid') {
            await supabaseRequest('cvflash_payments?reference=eq.' + encodeURIComponent(reference), {
              method: 'PATCH',
              body: JSON.stringify({ status: 'paid', paid_at: order.paid_at || new Date().toISOString(), updated_at: new Date().toISOString() })
            });
          }
          return res.status(200).json({ reference, token: accessToken, status: 'paid' });
        }
        return res.status(200).json({ reference, token: accessToken, status: 'pending' });
      }
    } else {
      try {
        await supabaseRequest('cvflash_payments', {
          method: 'POST',
          headers: { Prefer: 'return=minimal' },
          body: JSON.stringify({
            reference,
            access_token: accessToken,
            amount: 40,
            currency: 'MZN',
            cv_model: cvModel,
            status: 'creating'
          })
        });
      } catch (insertError) {
        // Uma repetição concorrente pode ter criado a mesma referência primeiro.
        if (insertError.status !== 409) throw insertError;
        order = await findOrder(reference);
        if (!order || !safeTokenMatch(order.access_token, accessToken) || order.cv_model !== cvModel) throw insertError;
      }
    }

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
      // Não marcamos como failed: uma falha de rede pode ocorrer depois de a Kivora aceitar a cobrança.
      // A próxima tentativa reutiliza a mesma referência idempotente.
      console.error('Kivora charge creation uncertain:', error.details || error.message);
      return res.status(502).json({ error: 'Não foi possível obter a resposta da Kivora. Não faças outro pagamento; tenta verificar novamente.' });
    }

    if (!payment || !payment.id || payment.reference !== reference || Number(payment.amount) !== 40 || payment.currency !== 'MZN') {
      console.error('Unexpected Kivora payment response:', payment);
      return res.status(502).json({ error: 'A resposta do serviço de pagamento não pôde ser validada. Não repitas o pagamento.' });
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
    const details = error && error.details && typeof error.details === 'object'
      ? error.details
      : {};
    console.error('CVFLASH payment setup error:', {
      message: String(error && error.message || 'Unknown error').slice(0, 300),
      status: Number.isInteger(error && error.status) ? error.status : null,
      supabaseCode: typeof details.code === 'string' ? details.code.slice(0, 80) : null,
      supabaseMessage: typeof details.message === 'string' ? details.message.slice(0, 300) : null,
      supabaseDetails: typeof details.details === 'string' ? details.details.slice(0, 300) : null,
      supabaseHint: typeof details.hint === 'string' ? details.hint.slice(0, 300) : null
    });
    return res.status(503).json({ error: 'O serviço de pagamento ainda não está configurado.' });
  }
};
