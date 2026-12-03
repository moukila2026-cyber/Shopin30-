// Configuration et faux transport Jèko pour les tests d'API : aucun appel réel
// au prestataire n'est effectué par les suites automatisées.
process.env.JEKO_ENABLED = 'true';
process.env.JEKO_API_KEY = 'test-jeko-api-key';
process.env.JEKO_API_KEY_ID = 'test-jeko-api-id';
process.env.JEKO_STORE_ID = 'test-jeko-store';
process.env.JEKO_WEBHOOK_SECRET = 'test-jeko-webhook-secret';

const nativeFetch = globalThis.fetch;
globalThis.fetch = async (url, options = {}) => {
  const target = String(url);
  if (target === 'https://api.jeko.africa/partner_api/payment_requests' && options.method === 'POST') {
    const body = JSON.parse(options.body);
    const id = `jeko-test-request-${body.reference}`;
    return new Response(JSON.stringify({
      id,
      storeId: process.env.JEKO_STORE_ID,
      reference: body.reference,
      status: 'pending',
      redirectUrl: `https://pay.jeko.africa/pay_request/pr/${encodeURIComponent(id)}`,
    }), { status: 201, headers: { 'Content-Type': 'application/json' } });
  }
  if (target.startsWith('https://api.jeko.africa/partner_api/payment_requests/')) {
    const id = target.split('/').pop();
    return new Response(JSON.stringify({
      id,
      storeId: process.env.JEKO_STORE_ID,
      reference: '',
      paymentMethod: 'orange',
      status: 'pending',
      transaction: { id: '', status: 'pending', amount: { amount: 0, currency: 'XOF' } },
    }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  }
  return nativeFetch(url, options);
};
