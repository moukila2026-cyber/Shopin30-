// ==============================================================================
// PÈRÔKADÔ — Client HTTP sécurisé, Liens de suivi QR en direct & Messages WhatsApp
// ==============================================================================

const TOKEN_KEY = 'pkd_admin_token';
const VENDOR_TOKEN_KEY = 'pkd_vendor_token';

export function getStoredAdminToken() {
  try {
    return sessionStorage.getItem(TOKEN_KEY) || '';
  } catch {
    return '';
  }
}

export function setStoredAdminToken(token) {
  try {
    if (token) sessionStorage.setItem(TOKEN_KEY, token);
    else sessionStorage.removeItem(TOKEN_KEY);
  } catch {
    // ignore
  }
}

/** Jeton de session d'un commerçant partenaire (Espace vendeur /vendeur). */
export function getStoredVendorToken() {
  try {
    return sessionStorage.getItem(VENDOR_TOKEN_KEY) || '';
  } catch {
    return '';
  }
}

export function setStoredVendorToken(token) {
  try {
    if (token) sessionStorage.setItem(VENDOR_TOKEN_KEY, token);
    else sessionStorage.removeItem(VENDOR_TOKEN_KEY);
  } catch {
    // ignore
  }
}

export async function apiFetch(path, options = {}) {
  const headers = new Headers(options.headers || {});
  // Jeton admin (/api/admin) ou jeton vendeur Marketplace (/api/vendor) : le
  // cookie HttpOnly pkd_session suffit, l'en-tête est un renfort explicite.
  if (path.startsWith('/api/admin')) {
    const token = getStoredAdminToken();
    if (token) headers.set('Authorization', `Bearer ${token}`);
  } else if (path.startsWith('/api/vendor')) {
    const vendorToken = getStoredVendorToken();
    if (vendorToken) headers.set('Authorization', `Bearer ${vendorToken}`);
  }
  if (
    options.body &&
    typeof options.body === 'object' &&
    !(options.body instanceof ArrayBuffer) &&
    !(options.body instanceof Blob)
  ) {
    headers.set('Content-Type', 'application/json');
    options = { ...options, body: JSON.stringify(options.body) };
  }

  const res = await fetch(path, {
    credentials: 'same-origin',
    ...options,
    headers,
  });

  const contentType = res.headers.get('content-type') || '';
  const data = contentType.includes('application/json')
    ? await res.json().catch(() => ({}))
    : {};

  if (!res.ok) {
    const err = new Error(data.error || `Erreur réseau (${res.status})`);
    err.status = res.status;
    err.code = data.code;
    throw err;
  }
  return data;
}

/**
 * Une redirection de paiement ne doit JAMAIS pouvoir quitter le domaine Jèko.
 * Le serveur le garantit déjà ; ce garde-fou côté navigateur protège aussi
 * contre une donnée altérée en base ou un ancien enregistrement.
 */
export function isSafeJekoCheckoutUrl(url) {
  try {
    const parsed = new URL(String(url || ''));
    return (
      parsed.protocol === 'https:' &&
      (parsed.hostname === 'pay.jeko.africa' || parsed.hostname === 'api.jeko.africa')
    );
  } catch {
    return false;
  }
}

export function buildOrderTrackingUrl(order, originOverride) {
  let origin =
    originOverride ||
    (typeof window !== 'undefined' && window.location.origin ? window.location.origin : '');
  // Si généré depuis un sous-domaine admin.* ou perokado-admin.*, pointer vers le domaine boutique client
  if (!originOverride && typeof window !== 'undefined') {
    const h = window.location.hostname.toLowerCase();
    if (h.startsWith('admin.')) {
      origin = `${window.location.protocol}//${window.location.host.slice(6)}`;
    }
  }
  const params = new URLSearchParams({ track: order.reference });
  if (order.trackingToken) {
    params.set('token', order.trackingToken);
  }
  return `${origin}/?${params.toString()}`;
}

export function buildWhatsappServiceUrl(whatsappNumber, customMessage) {
  const cleanNum = String(whatsappNumber || '2250501303343').replace(/\D/g, '');
  const text =
    customMessage ||
    'Bonjour Pèrôkadô ! Je souhaite avoir des précisions sur les frais de livraison / d’expédition selon la taille et le poids de ma marchandise.';
  return `https://wa.me/${cleanNum}?text=${encodeURIComponent(text)}`;
}

export function buildWhatsappOrderUrl(whatsappNumber, order) {
  const cleanNum = String(whatsappNumber || '2250501303343').replace(/\D/g, '');
  const trackingUrl = buildOrderTrackingUrl(order);
  const lines = [
    `Bonjour *Pèrôkadô* ! Je viens de passer commande :`,
    ``,
    `*Référence :* ${order.reference}`,
    `*Client :* ${order.customerName} (${order.customerPhone})`,
    `*Zone / Expédition :* ${order.cityZoneName} — ${order.neighborhood}`,
    order.addressDetails ? `*Repère :* ${order.addressDetails}` : null,
    order.mapsUrl ? `*Position Google Maps :* ${order.mapsUrl}` : null,
    `*Créneau :* ${order.deliverySlot}`,
    order.paymentMethod === 'especes-livraison'
      ? `*Paiement :* espèces à la livraison`
      : `*Paiement :* ${order.paymentProvider === 'jeko' ? 'Mobile Money' : 'en ligne'} — référence ${order.jekoTransactionId || 'confirmée par le prestataire'}`,
    ``,
    `*Articles :*`,
    ...order.items.map(
      (i) => `• ${i.quantity}× ${i.name} (${i.lineTotal.toLocaleString('fr-FR')} FCFA)`
    ),
    ``,
    order.discountAmount > 0
      ? `*Remise (${order.promoCode}) :* -${order.discountAmount.toLocaleString('fr-FR')} FCFA`
      : null,
    `*Livraison / Expédition (base) :* ${order.deliveryFee.toLocaleString('fr-FR')} FCFA`,
    order.paymentMethod === 'especes-livraison'
      ? `*TOTAL À RÉGLER AU LIVREUR :* *${order.total.toLocaleString('fr-FR')} FCFA*`
      : `*TOTAL PAYÉ :* *${order.total.toLocaleString('fr-FR')} FCFA*`,
    order.customerNote ? `\n*Note :* ${order.customerNote}` : null,
    ``,
    `*Lien de suivi en direct :* ${trackingUrl}`,
  ].filter(Boolean);

  return `https://wa.me/${cleanNum}?text=${encodeURIComponent(lines.join('\n'))}`;
}

export function buildCustomerWhatsappLink(customerPhone, order) {
  let digits = String(customerPhone || '').replace(/\D/g, '');
  if (digits.length === 10 && /^0[157]/.test(digits)) digits = '225' + digits;
  const statusLabels = {
    pending: 'reçue (paiement mobile en cours de vérification)',
    preparing: 'confirmée et en cours de préparation à Daloa',
    shipped: 'expédiée / en cours de livraison vers vous',
    delivered: 'livrée. Merci pour votre confiance',
    cancelled: 'annulée',
  };
  const trackingUrl = buildOrderTrackingUrl(order);
  const msg = `Bonjour ${order.customerName}, ici l'équipe *Pèrôkadô* (Daloa). Votre commande *${order.reference}* (${order.total.toLocaleString('fr-FR')} FCFA) est ${statusLabels[order.status] || order.status}.\n\nSuivez votre marchandise en direct ici : ${trackingUrl}`;
  return `https://wa.me/${digits}?text=${encodeURIComponent(msg)}`;
}
