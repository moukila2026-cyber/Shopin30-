import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { PlaceOrderSchema } from '../server/validation.js';
import {
  createJekoPaymentRequest,
  fetchJekoPaymentRequest,
  isJekoCheckoutEnabled,
  verifyJekoWebhookSignature,
} from '../server/automation.js';

const envNames = ['JEKO_ENABLED', 'JEKO_API_KEY', 'JEKO_API_KEY_ID', 'JEKO_STORE_ID', 'JEKO_WEBHOOK_SECRET'];
function saveEnv() {
  return Object.fromEntries(envNames.map((name) => [name, process.env[name]]));
}
function restoreEnv(saved) {
  for (const name of envNames) {
    if (saved[name] === undefined) delete process.env[name];
    else process.env[name] = saved[name];
  }
}
function configureJeko(enabled = true) {
  process.env.JEKO_ENABLED = String(enabled);
  process.env.JEKO_API_KEY = 'unit-test-key';
  process.env.JEKO_API_KEY_ID = 'unit-test-key-id';
  process.env.JEKO_STORE_ID = 'store-test-123';
  process.env.JEKO_WEBHOOK_SECRET = 'unit-test-webhook-secret';
}

const orderPayload = (paymentMethod) => ({
  requestId: 'checkout-request-123',
  customerName: 'Awa Test',
  customerPhone: '0701234567',
  cityZoneId: 'daloa-commune',
  neighborhood: 'Lobia',
  deliverySlot: 'matin',
  paymentMethod,
  items: [{ productId: 'article-test', quantity: 1 }],
});

test('Validation commande : Wave est accepté par Jèko avec les autres moyens pris en charge', () => {
  const saved = saveEnv();
  try {
    configureJeko(false);
    assert.equal(isJekoCheckoutEnabled(), false);
    assert.equal(PlaceOrderSchema.safeParse(orderPayload('orange')).success, true);
    assert.equal(PlaceOrderSchema.safeParse(orderPayload('wave')).success, true);
    assert.equal(PlaceOrderSchema.safeParse(orderPayload('invented-provider')).success, false);

    configureJeko(true);
    assert.equal(isJekoCheckoutEnabled(), true);
    for (const method of ['wave', 'orange', 'mtn', 'moov', 'djamo']) {
      assert.equal(PlaceOrderSchema.safeParse(orderPayload(method)).success, true, method);
    }
    assert.equal(PlaceOrderSchema.safeParse(orderPayload('wave')).success, true, 'Wave passe par Jèko, jamais par un flux direct');
  } finally {
    restoreEnv(saved);
  }
});

test('Création checkout Jèko : requête API simulée, XOF en centimes, URL HTTPS vérifiée', async () => {
  const savedEnv = saveEnv();
  const originalFetch = globalThis.fetch;
  configureJeko(true);
  let captured;
  globalThis.fetch = async (url, options) => {
    captured = { url: String(url), options, body: JSON.parse(options.body) };
    return new Response(JSON.stringify({
      id: 'request-uuid-test',
      storeId: 'store-test-123',
      reference: 'PKD-UNIT-001',
      status: 'pending',
      redirectUrl: 'https://pay.jeko.africa/pay_request/pr/request-uuid-test',
    }), { status: 201, headers: { 'Content-Type': 'application/json' } });
  };
  try {
    const created = await createJekoPaymentRequest({
      amount: 1234,
      reference: 'PKD-UNIT-001',
      paymentMethod: 'wave',
      trackingToken: 'tracking-token-unit-test',
      origin: 'https://www.perokado.com/',
    });
    assert.equal(captured.url, 'https://api.jeko.africa/partner_api/payment_requests');
    assert.equal(captured.body.storeId, 'store-test-123');
    assert.equal(captured.body.amountCents, 123400);
    assert.equal(captured.body.currency, 'XOF');
    assert.equal(captured.body.paymentDetails.type, 'redirect');
    assert.equal(captured.body.paymentDetails.data.paymentMethod, 'wave');
    assert.match(captured.body.paymentDetails.data.successUrl, /payment_return=success/);
    assert.equal(captured.options.headers['X-API-KEY'], 'unit-test-key');
    assert.equal(created.paymentRequestId, 'request-uuid-test');
    assert.equal(created.redirectUrl, 'https://pay.jeko.africa/pay_request/pr/request-uuid-test');
  } finally {
    globalThis.fetch = originalFetch;
    restoreEnv(savedEnv);
  }
});

test('Lecture du statut et webhook Jèko : appels simulés et signature HMAC sur le corps brut', async () => {
  const savedEnv = saveEnv();
  const originalFetch = globalThis.fetch;
  configureJeko(true);
  let requestedUrl = '';
  globalThis.fetch = async (url) => {
    requestedUrl = String(url);
    return new Response(JSON.stringify({
      id: 'request-uuid-test',
      storeId: 'store-test-123',
      reference: 'PKD-UNIT-002',
      paymentMethod: 'wave',
      status: 'success',
      transaction: { id: 'transaction-test', amount: { amount: 25000, currency: 'XOF' }, status: 'success' },
    }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  };
  try {
    const payment = await fetchJekoPaymentRequest('request-uuid-test');
    assert.equal(requestedUrl, 'https://api.jeko.africa/partner_api/payment_requests/request-uuid-test');
    assert.equal(payment.transaction.amount.amount, 25000);

    const rawBody = Buffer.from('{"status":"success","id":"transaction-test"}');
    const signature = crypto.createHmac('sha256', process.env.JEKO_WEBHOOK_SECRET).update(rawBody).digest('hex');
    assert.equal(verifyJekoWebhookSignature(rawBody, signature), true);
    assert.equal(verifyJekoWebhookSignature(rawBody, `${signature.slice(0, -1)}0`), false);
    assert.equal(verifyJekoWebhookSignature(Buffer.from('{}'), signature), false);
  } finally {
    globalThis.fetch = originalFetch;
    restoreEnv(savedEnv);
  }
});
