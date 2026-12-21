const crypto = require('crypto');

const KIVORA_API = 'https://www.kivorapayments.com';

function getConfig() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const apiKey = process.env.KIVORA_API_KEY;
  if (!url || !key || !apiKey) throw new Error('Payment service is not configured');
  return { url: url.replace(/\/$/, ''), key, apiKey };
}

async function supabaseRequest(path, options = {}) {
  const { url, key } = getConfig();
  const response = await fetch(url + '/rest/v1/' + path, {
    ...options,
    headers: {
      apikey: key,
      Authorization: 'Bearer ' + key,
      'Content-Type': 'application/json',
      ...(options.headers || {})
    }
  });
  const body = await response.json().catch(() => null);
  if (!response.ok) {
    const error = new Error('Payment storage request failed');
    error.status = response.status;
    error.details = body;
    throw error;
  }
  return body;
}

async function kivoraRequest(path, options = {}) {
  const { apiKey } = getConfig();
  const response = await fetch(KIVORA_API + path, {
    ...options,
    headers: {
      Authorization: 'Bearer ' + apiKey,
      'Content-Type': 'application/json',
      ...(options.headers || {})
    }
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error('Kivora API request failed');
    error.status = response.status;
    error.details = body;
    throw error;
  }
  return body;
}

function normalizePhone(value) {
  let phone = String(value || '').replace(/[\s()-]/g, '');
  if (phone.startsWith('+258')) phone = phone.slice(4);
  else if (phone.startsWith('258') && phone.length === 12) phone = phone.slice(3);
  if (!/^8\d{8}$/.test(phone)) return '';
  return phone;
}

function safeTokenMatch(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && crypto.timingSafeEqual(left, right);
}

async function findOrder(reference) {
  const rows = await supabaseRequest('cvflash_payments?reference=eq.' + encodeURIComponent(reference) + '&select=*');
  return Array.isArray(rows) ? rows[0] || null : null;
}

async function updateOrder(reference, values) {
  return supabaseRequest('cvflash_payments?reference=eq.' + encodeURIComponent(reference), {
    method: 'PATCH',
    headers: { Prefer: 'return=representation' },
    body: JSON.stringify({ ...values, updated_at: new Date().toISOString() })
  });
}

async function verifyKivoraPayment(paymentId, expectedReference) {
  if (!paymentId || typeof paymentId !== 'string' || paymentId.length > 160) return null;
  const payment = await kivoraRequest('/v1/c2b/' + encodeURIComponent(paymentId));
  if (
    payment.id !== paymentId ||
    payment.reference !== expectedReference ||
    Number(payment.amount) !== 40 ||
    payment.currency !== 'MZN'
  ) return null;
  return payment;
}

module.exports = {
  getConfig, supabaseRequest, kivoraRequest, normalizePhone,
  safeTokenMatch, findOrder, updateOrder, verifyKivoraPayment
};
