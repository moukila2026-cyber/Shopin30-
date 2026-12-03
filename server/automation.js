// ==============================================================================
// PÈRÔKADÔ — Checkout Jèko côté serveur, webhooks signés et alertes de commande.
// ==============================================================================
import crypto from 'node:crypto';
import { formatFcfa } from '../shared/catalog.js';

export const JEKO_PAYMENT_METHODS = Object.freeze(['wave', 'orange', 'mtn', 'moov', 'djamo']);

function env(name) {
  return String(process.env[name] || '').trim();
}

export function isJekoCheckoutRequested() {
  return env('JEKO_ENABLED').toLowerCase() === 'true';
}

export function isJekoCheckoutConfigured() {
  return Boolean(
    env('JEKO_API_KEY') &&
    env('JEKO_API_KEY_ID') &&
    env('JEKO_STORE_ID') &&
    env('JEKO_WEBHOOK_SECRET')
  );
}

export function isJekoCheckoutEnabled() {
  return isJekoCheckoutRequested() && isJekoCheckoutConfigured();
}

export function getCheckoutProvider() {
  // Le checkout client a désormais un seul prestataire, même si ses secrets
  // manquent : l'API répond alors indisponible au lieu de réactiver Wave.
  return 'jeko';
}

export function getPaymentIntegrationStatus(origin = '') {
  const cleanOrigin = origin ? origin.replace(/\/+$/, '') : '';
  return {
    checkoutProvider: getCheckoutProvider(),
    jekoEnabled: isJekoCheckoutEnabled(),
    jekoRequested: isJekoCheckoutRequested(),
    jekoConfigured: isJekoCheckoutConfigured(),
    jekoWebhookUrl: cleanOrigin ? `${cleanOrigin}/api/webhooks/jeko` : '/api/webhooks/jeko',
    telegramConfigured: Boolean(env('TELEGRAM_BOT_TOKEN') && env('TELEGRAM_CHAT_ID')),
  };
}

export async function createJekoPaymentRequest({ amount, reference, paymentMethod, trackingToken, origin }) {
  if (!isJekoCheckoutEnabled()) {
    throw new Error('JEKO_CHECKOUT_NOT_CONFIGURED');
  }
  if (!JEKO_PAYMENT_METHODS.includes(paymentMethod)) {
    throw new Error('JEKO_PAYMENT_METHOD_UNSUPPORTED');
  }
  const amountCents = Math.round(Number(amount) * 100);
  if (!Number.isSafeInteger(amountCents) || amountCents < 100 || amountCents % 100 !== 0) {
    throw new Error('JEKO_AMOUNT_INVALID');
  }

  const cleanOrigin = String(origin || '').replace(/\/+$/, '');
  const safeReference = String(reference || '').trim();
  if (!cleanOrigin || !safeReference || safeReference.length < 5 || safeReference.length > 100) {
    throw new Error('JEKO_PAYMENT_ARGUMENT_INVALID');
  }
  const query = new URLSearchParams({ track: safeReference, token: String(trackingToken || '') });
  const body = {
    storeId: env('JEKO_STORE_ID'),
    amountCents,
    currency: 'XOF',
    reference: safeReference,
    paymentDetails: {
      type: 'redirect',
      data: {
        paymentMethod,
        successUrl: `${cleanOrigin}/?${query.toString()}&payment_return=success`,
        errorUrl: `${cleanOrigin}/?${query.toString()}&payment_return=error`,
      },
    },
  };

  const response = await fetch('https://api.jeko.africa/partner_api/payment_requests', {
    method: 'POST',
    headers: {
      'X-API-KEY': env('JEKO_API_KEY'),
      'X-API-KEY-ID': env('JEKO_API_KEY_ID'),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(12_000),
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    const providerError = String(payload?.id || payload?.message || `HTTP_${response.status}`).slice(0, 120);
    const error = new Error(`JEKO_API_ERROR:${providerError}`);
    error.status = response.status;
    throw error;
  }

  let redirect;
  try {
    redirect = new URL(payload?.redirectUrl);
  } catch {
    throw new Error('JEKO_REDIRECT_URL_INVALID');
  }
  if (
    payload?.storeId !== env('JEKO_STORE_ID') ||
    payload?.reference !== safeReference ||
    !payload?.id ||
    redirect.protocol !== 'https:' ||
    redirect.hostname !== 'pay.jeko.africa'
  ) {
    throw new Error('JEKO_RESPONSE_INVALID');
  }
  return {
    provider: 'jeko',
    paymentRequestId: String(payload.id),
    reference: safeReference,
    storeId: String(payload.storeId),
    status: String(payload.status || '').toLowerCase(),
    redirectUrl: redirect.toString(),
    paymentMethod,
  };
}

export async function fetchJekoPaymentRequest(paymentRequestId) {
  if (!isJekoCheckoutEnabled() || !paymentRequestId) return null;
  const response = await fetch(
    `https://api.jeko.africa/partner_api/payment_requests/${encodeURIComponent(paymentRequestId)}`,
    {
      headers: {
        'X-API-KEY': env('JEKO_API_KEY'),
        'X-API-KEY-ID': env('JEKO_API_KEY_ID'),
      },
      signal: AbortSignal.timeout(8_000),
    }
  );
  if (!response.ok) return null;
  return response.json().catch(() => null);
}

export function verifyJekoWebhookSignature(rawBodyBuffer, signatureHeader) {
  const secret = env('JEKO_WEBHOOK_SECRET');
  const received = String(signatureHeader || '').trim().toLowerCase();
  if (!secret || !Buffer.isBuffer(rawBodyBuffer) || !/^[0-9a-f]{64}$/.test(received)) return false;
  const expected = crypto.createHmac('sha256', secret).update(rawBodyBuffer).digest();
  const actual = Buffer.from(received, 'hex');
  return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
}

/**
 * Envoie automatiquement une alerte instantanée à l'équipe / livreurs à Daloa
 * via Telegram Bot (100% gratuit) et/ou un Webhook externe (Make, Zapier, WhatsApp Cloud API).
 * N'interrompt jamais la commande du client même si le réseau tiers ne répond pas.
 */
export async function dispatchOrderAlert(order, eventType = 'order.created') {
  const tgToken = (process.env.TELEGRAM_BOT_TOKEN || '').trim();
  const tgChatId = (process.env.TELEGRAM_CHAT_ID || '').trim();
  const customWebhook = (process.env.ORDER_ALERT_WEBHOOK_URL || '').trim();

  if (!tgToken && !customWebhook) return;

  const header =
    eventType === 'payment.confirmed'
      ? `✅ PAIEMENT JÈKO CONFIRMÉ — ${order.reference}`
      : `🛒 NOUVELLE COMMANDE PÈRÔKADÔ — ${order.reference}`;

  const lines = [
    header,
    `👤 Client : ${order.customerName} (${order.customerPhone})`,
    `📍 Zone : ${order.cityZoneName} — ${order.neighborhood}`,
    `🕒 Créneau : ${order.deliverySlot}`,
    `💳 Montant total : ${formatFcfa(order.total)} (dont livraison ${formatFcfa(order.deliveryFee)})`,
    order.jekoTransactionId ? `🧾 Réf Jèko : ${order.jekoTransactionId}` : null,
    `📦 Articles :`,
    ...(order.items || []).map((i) => `  • ${i.quantity}× ${i.name} (${formatFcfa(i.lineTotal)})`),
    order.customerNote ? `📝 Note : ${order.customerNote}` : null,
  ].filter(Boolean);

  const tasks = [];

  if (tgToken && tgChatId) {
    tasks.push(
      fetch(`https://api.telegram.org/bot${tgToken}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: tgChatId,
          text: lines.join('\n'),
        }),
      }).catch(() => {})
    );
  }

  if (customWebhook) {
    tasks.push(
      fetch(customWebhook, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ event: eventType, order }),
      }).catch(() => {})
    );
  }

  await Promise.allSettled(tasks);
}
