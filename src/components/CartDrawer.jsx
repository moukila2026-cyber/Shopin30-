import React from 'react';
import QRCode from 'qrcode';
import {
  X,
  Trash2,
  ShoppingCart,
  Tag,
  Truck,
  CheckCircle2,
  MessageCircle,
  Copy,
  Check,
  AlertCircle,
  ArrowLeft,
  QrCode,
  Download,
  Info,
  Lock,
  LocateFixed,
  MapPin,
} from 'lucide-react';
import {
  formatFcfa,
  DELIVERY_SLOTS,
  BRAND,
  getPaymentMethod,
  computeZoneDeliveryFee,
  inferHeavyShipping,
  isValidIvorianPhone,
} from '../../shared/catalog.js';
import { MIN_ORDER_QUANTITIES } from '../../shared/teeShirtsBoutons.js';
import {
  apiFetch,
  buildOrderTrackingUrl,
  buildWhatsappOrderUrl,
  buildWhatsappServiceUrl,
  isSafeJekoCheckoutUrl,
} from '../lib/api.js';

function makeRequestId() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return 'req_' + Date.now() + '_' + Math.random().toString(36).slice(2, 10);
}

export function CartDrawer({
  open,
  initialStep = 'cart',
  onClose,
  cartItems,
  productsMap,
  onUpdateQty,
  onRemoveItem,
  onClearCart,
  settings,
  selectedZoneId,
  onSelectZone,
  onOrderSuccess,
  onOpenDirectTrack,
  customer = null,
}) {
  const [step, setStep] = React.useState('cart'); // 'cart' | 'checkout' | 'confirmed'
  const [promoInput, setPromoInput] = React.useState('');
  const [appliedPromo, setAppliedPromo] = React.useState(null);
  const [promoError, setPromoError] = React.useState('');
  const [promoLoading, setPromoLoading] = React.useState(false);

  const zones = settings?.deliveryZones || [];
  const availablePaymentMethods = Array.isArray(settings?.paymentMethods) ? settings.paymentMethods : [];
  const automaticJekoCheckout = settings?.checkoutProvider === 'jeko' && settings?.jekoCheckoutEnabled === true;
  const automaticPaymentCheckout = automaticJekoCheckout;
  const [customerName, setCustomerName] = React.useState('');
  const [customerPhone, setCustomerPhone] = React.useState('');
  const [cityZoneId, setCityZoneId] = React.useState(
    selectedZoneId || zones[0]?.id || 'daloa-commune'
  );
  const [neighborhood, setNeighborhood] = React.useState('');
  const [addressDetails, setAddressDetails] = React.useState('');
  const [customerLocation, setCustomerLocation] = React.useState(null);
  const [locationBusy, setLocationBusy] = React.useState(false);
  const [locationError, setLocationError] = React.useState('');
  const [deliverySlot, setDeliverySlot] = React.useState(DELIVERY_SLOTS[0].id);

  const [paymentMethodId, setPaymentMethodId] = React.useState('orange');
  const [customerNote, setCustomerNote] = React.useState('');

  const [requestId, setRequestId] = React.useState(() => makeRequestId());
  const [submitting, setSubmitting] = React.useState(false);
  const [submitError, setSubmitError] = React.useState('');
  const [confirmedData, setConfirmedData] = React.useState(null);
  const [qrDataUrl, setQrDataUrl] = React.useState('');
  const [copiedRef, setCopiedRef] = React.useState(false);

  // Synchroniser avec la zone choisie dans le Header Amazon
  React.useEffect(() => {
    if (selectedZoneId && zones.some((z) => z.id === selectedZoneId)) {
      setCityZoneId(selectedZoneId);
    } else if (zones.length > 0 && !zones.some((z) => z.id === cityZoneId)) {
      setCityZoneId(zones[0].id);
    }
  }, [selectedZoneId, zones, cityZoneId]);

  React.useEffect(() => {
    if (open) {
      if (step !== 'confirmed') {
        setStep(initialStep === 'checkout' ? 'checkout' : 'cart');
      }
    } else {
      if (step === 'confirmed') {
        setStep('cart');
        setConfirmedData(null);
        setQrDataUrl('');
      }
      setSubmitError('');
    }
  }, [open, initialStep]);

  // Compte client connecté : pré-remplissage des coordonnées. Les champs
  // restent entièrement modifiables et la commande sans compte n'est jamais
  // bloquée — c'est un confort, pas une obligation.
  React.useEffect(() => {
    if (!customer) return;
    const fullName =
      [customer.firstName, customer.lastName].filter(Boolean).join(' ').trim() ||
      customer.name ||
      '';
    setCustomerName((prev) => (prev.trim() ? prev : fullName));
    setCustomerPhone((prev) => (prev.trim() ? prev : customer.phone || ''));
    setNeighborhood((prev) => (prev.trim() ? prev : customer.neighborhood || ''));
  }, [customer]);

  // ---------------------------------------------------------------------------
  // RELANCE PANIER ABANDONNÉ
  // Dès qu'un numéro valide est saisi à l'étape commande, on l'enregistre avec le
  // contenu du panier. Si la commande n'aboutit pas, la relance apparaît dans
  // l'admin avec un message WhatsApp prêt à envoyer.
  // ---------------------------------------------------------------------------
  React.useEffect(() => {
    if (!open || step === 'confirmed') return undefined;
    if (!isValidIvorianPhone(customerPhone)) return undefined;
    const timer = setTimeout(() => {
      const itemsForReminder = cartItems
        .map((ci) => {
          const prod = productsMap.get(ci.productId);
          if (!prod) return null;
          return {
            productId: prod.id,
            name: prod.name,
            quantity: ci.quantity,
            lineTotal: prod.price * ci.quantity,
          };
        })
        .filter(Boolean);
      if (!itemsForReminder.length) return;
      apiFetch('/api/cart-abandonment', {
        method: 'POST',
        body: {
          customerPhone,
          customerName,
          items: itemsForReminder,
          subtotal: itemsForReminder.reduce((acc, i) => acc + i.lineTotal, 0),
        },
      }).catch(() => {});
    }, 2500);
    return () => clearTimeout(timer);
  }, [open, step, customerPhone, customerName, cartItems, productsMap]);

  // Génération locale du Code QR haute précision pointant vers le lien de suivi en direct
  React.useEffect(() => {
    if (!confirmedData?.order) {
      setQrDataUrl('');
      return;
    }
    const url = buildOrderTrackingUrl(confirmedData.order);
    QRCode.toDataURL(url, {
      width: 280,
      margin: 2,
      color: { dark: '#252820', light: '#FFFFFF' },
      errorCorrectionLevel: 'M',
    })
      .then((dataUrl) => setQrDataUrl(dataUrl))
      .catch(() => setQrDataUrl(''));
  }, [confirmedData]);

  if (!open) return null;

  const detailedItems = cartItems
    .map((ci) => {
      const prod = productsMap.get(ci.productId);
      if (!prod) return null;
      return {
        ...ci,
        product: prod,
        lineTotal: prod.price * ci.quantity,
      };
    })
    .filter(Boolean);

  const subtotal = detailedItems.reduce((acc, item) => acc + item.lineTotal, 0);
  // Assiette des codes promo : les articles Pèrokadô uniquement. Ceux des
  // commerçants partenaires sont vendus au prix fixé par le vendeur et ne sont
  // jamais remisés (sinon le vendeur serait payé moins que son prix).
  const promoEligibleSubtotal = detailedItems
    .filter((item) => !item.product?.vendorId)
    .reduce((acc, item) => acc + item.lineTotal, 0);
  const hasPartnerItems = detailedItems.some((item) => Boolean(item.product?.vendorId));
  const discountAmount = appliedPromo ? Math.min(appliedPromo.discountAmount, subtotal) : 0;
  const netSubtotal = Math.max(0, subtotal - discountAmount);
  const hasHeavyItem = detailedItems.some((item) => inferHeavyShipping(item.product));
  const selectedZone =
    zones.find((z) => z.id === cityZoneId) ||
    zones[0] || { id: 'daloa-commune', fee: 1000, shortName: 'Daloa Commune' };
  const deliveryFee = computeZoneDeliveryFee(selectedZone, { hasHeavyItem, neighborhood });
  const grandTotal = netSubtotal + deliveryFee;
  const hasValidDeliveryLocation = neighborhood.trim().length >= 2 || (
    Number.isFinite(customerLocation?.latitude) && Number.isFinite(customerLocation?.longitude)
  );
  const orderBlockers = [];
  if (detailedItems.length === 0 || grandTotal <= 0) orderBlockers.push('un panier avec des articles');
  if (customerName.trim().length < 2) orderBlockers.push('un nom complet');
  if (!isValidIvorianPhone(customerPhone)) orderBlockers.push('un téléphone ivoirien valide');
  if (!zones.some((zone) => zone.id === cityZoneId)) orderBlockers.push('une zone de livraison');
  if (!hasValidDeliveryLocation) orderBlockers.push('un quartier ou une position GPS');
  if (!DELIVERY_SLOTS.some((slot) => slot.id === deliverySlot)) orderBlockers.push('un créneau de livraison');
  if (!availablePaymentMethods.some((method) => method.id === paymentMethodId)) orderBlockers.push('un moyen de paiement disponible');
  if (settings?.checkoutProvider === 'jeko' && !automaticJekoCheckout) {
    orderBlockers.push('la configuration du paiement en ligne du magasin');
  }
  const canSubmitOrder = !submitting && orderBlockers.length === 0;

  const shippingDisclaimer = settings?.shippingDisclaimer || BRAND.shippingDisclaimer;

  async function handleApplyPromo(e) {
    e.preventDefault();
    if (!promoInput.trim()) return;
    setPromoLoading(true);
    setPromoError('');
    try {
      const res = await apiFetch('/api/promos/validate', {
        method: 'POST',
        body: { code: promoInput.trim(), subtotal, eligibleSubtotal: promoEligibleSubtotal },
      });
      setAppliedPromo(res.promo);
    } catch (err) {
      setAppliedPromo(null);
      setPromoError(err.message || 'Code promo invalide.');
    } finally {
      setPromoLoading(false);
    }
  }

  function handleUseMyLocation() {
    setLocationError('');
    if (!navigator.geolocation) {
      setLocationError('La géolocalisation n’est pas disponible sur cet appareil. Vous pouvez saisir votre quartier manuellement.');
      return;
    }
    setLocationBusy(true);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setCustomerLocation({ latitude: coords.latitude, longitude: coords.longitude });
        setLocationBusy(false);
      },
      (error) => {
        setLocationBusy(false);
        setLocationError(error.code === error.PERMISSION_DENIED
          ? 'Autorisez la localisation dans votre navigateur, ou indiquez votre quartier manuellement.'
          : 'Position introuvable. Réessayez ou indiquez votre quartier manuellement.');
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 }
    );
  }

  async function handleSubmitOrder(e) {
    e.preventDefault();
    setSubmitError('');
    if (orderBlockers.length > 0) {
      setSubmitError(`Complétez correctement les champs requis : ${orderBlockers.join(', ')}.`);
      return;
    }
    if (!isValidIvorianPhone(customerPhone)) {
      setSubmitError('Le numéro du destinataire doit être un mobile ivoirien valide à 10 chiffres (01, 05 ou 07).');
      return;
    }
    if (!neighborhood.trim() && !customerLocation) {
      setSubmitError('Utilisez « Partager ma position » ou indiquez votre quartier / gare.');
      return;
    }
    setSubmitting(true);
    setSubmitError('');
    try {
      const res = await apiFetch('/api/orders', {
        method: 'POST',
        body: {
          requestId,
          customerName,
          customerPhone,
          cityZoneId,
          neighborhood,
          addressDetails,
          latitude: customerLocation?.latitude,
          longitude: customerLocation?.longitude,
          deliverySlot,
          paymentMethod: paymentMethodId,
          customerNote,
          promoCode: appliedPromo?.code || '',
          items: detailedItems.map((i) => ({
            productId: i.productId,
            quantity: i.quantity,
          })),
        },
      });
      onClearCart();
      setAppliedPromo(null);
      setPromoInput('');
      setRequestId(makeRequestId());
      if (onOrderSuccess) onOrderSuccess();

      // Le paiement client passe exclusivement par la page sécurisée Mobile Money.
      const redirectUrl = res.jekoCheckoutUrl || res.checkoutUrl;
      if (redirectUrl && typeof window !== 'undefined' && isSafeJekoCheckoutUrl(redirectUrl)) {
        window.location.href = redirectUrl;
        return;
      }
      setConfirmedData(res);
      setStep('confirmed');
    } catch (err) {
      setSubmitError(err.message || 'Impossible de valider la commande.');
    } finally {
      setSubmitting(false);
    }
  }

  function copyReference(ref) {
    navigator.clipboard?.writeText(ref);
    setCopiedRef(true);
    setTimeout(() => setCopiedRef(false), 2000);
  }


  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/60 overscroll-contain"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Panier et commande Pèrôkadô"
      style={{ height: '100dvh' }}
    >
      <div
        className="w-full max-w-lg bg-[#F6F3EC] h-full min-h-0 flex flex-col shadow-2xl border-l border-[#E6DFD2]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* En-tête sombre #41463A style Amazon Checkout */}
        <div className="flex-none px-4 sm:px-5 py-3 sm:py-3.5 bg-[#41463A] text-white flex items-center justify-between">
          <div className="flex items-center gap-2 min-w-0">
            {step === 'checkout' && (
              <button
                type="button"
                onClick={() => setStep('cart')}
                className="p-1.5 rounded hover:bg-[#59614C] text-white cursor-pointer"
                aria-label="Retour au panier"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}
            <ShoppingCart className="w-5 h-5 text-[#C6743B]" />
            <h2 className="text-sm sm:text-lg font-bold truncate leading-tight">
              <span className="sm:hidden">
                {step === 'cart' && 'Panier'}
                {step === 'checkout' && 'Votre commande'}
                {step === 'confirmed' && 'Commande confirmée'}
              </span>
              <span className="hidden sm:inline">
                {step === 'cart' && 'Panier Pèrôkadô'}
                {step === 'checkout' && 'Passer la commande'}
                {step === 'confirmed' && 'Confirmation & Code QR de suivi'}
              </span>
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded hover:bg-[#59614C] text-white cursor-pointer"
            aria-label="Fermer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* ÉTAPE 1 : PANIER */}
        {step === 'cart' && (
          <>
            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-3.5 sm:p-4 space-y-3.5">
              {detailedItems.length === 0 ? (
                <div className="bg-white rounded-md p-8 border border-[#E6DFD2] text-center space-y-3">
                  <div className="w-16 h-16 mx-auto rounded-full bg-[#F8F5EE] border border-[#E6DFD2] flex items-center justify-center">
                    <ShoppingCart className="w-7 h-7 text-[#565959]" />
                  </div>
                  <p className="font-bold text-lg text-[#0F1111]">Votre panier Pèrôkadô est vide</p>
                  <p className="text-xs sm:text-sm text-[#565959] max-w-xs mx-auto">
                    Découvrez nos Ventes Flash du jour et parcourez les rayons High-Tech, Mode,
                    Beauté et Maison.
                  </p>
                </div>
              ) : (
                <>
                  {/* Encadré Tarifs Livraison sans gratuité (Standard vs Produit Lourd) */}
                  <div className="bg-white rounded-md p-3.5 border border-[#E6DFD2] text-xs space-y-1.5">
                    <p className="font-bold text-[#0F1111] flex items-center gap-1.5">
                      <Truck className="w-4 h-4 text-[#A94E35]" />
                      <span>Livraison & Expédition (aucune livraison gratuite)</span>
                    </p>
                    <p className="text-[#333333] leading-relaxed">
                      • <strong>Colis standards :</strong> Daloa Commune 1 000 F · Périphérie 1 500 F · Expédition 2 000 F
                      <br />• <strong>Produits lourds (lave-linge, gazinières, frigos…) :</strong>{' '}
                      <strong>2 500 FCFA</strong> dans Daloa · <strong>5 000 FCFA</strong> hors Daloa
                    </p>
                    {hasHeavyItem && (
                      <p className="text-[11px] font-bold text-[#B12704] bg-[#FEF8F2] px-2.5 py-1.5 rounded border border-[#F5D3B3]">
                        ✓ Votre panier contient un produit lourd/volumineux : le tarif spécial
                        manutention ({formatFcfa(deliveryFee)} pour {selectedZone.shortName}) est appliqué automatiquement.
                      </p>
                    )}
                    <p className="text-[11px] text-[#565959]">
                      Besoin d’un renseignement transport ?{' '}
                      <a
                        href={buildWhatsappServiceUrl(settings?.whatsappNumber)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[#1F7055] hover:text-[#A94E35] font-semibold underline"
                      >
                        Contactez le service client
                      </a>
                      .
                    </p>
                  </div>

                  {/* Liste des articles style Amazon Cart */}
                  <div className="bg-white rounded-md border border-[#E6DFD2] divide-y divide-[#F6F3EC]">
                    {detailedItems.map(({ product, quantity, lineTotal }) => (
                      <div key={product.id} className="flex gap-3 sm:gap-3.5 p-3 sm:p-3.5">
                        <div className="w-16 h-16 sm:w-20 sm:h-20 rounded bg-[#F6F3EC] border border-[#F6F3EC] p-1.5 flex items-center justify-center shrink-0">
                          <img
                            src={product.imageUrl.replace(
                              /^(.*\/)products\/([^/]+)\.(jpe?g|png)$/i,
                              '$1products/webp/$2-400.webp'
                            )}
                            alt={product.name}
                            loading="lazy"
                            decoding="async"
                            width="80"
                            height="80"
                            onError={(e) => {
                              e.currentTarget.onerror = null;
                              e.currentTarget.src = '/images/products/placeholder.svg';
                            }}
                            className="max-w-full max-h-full object-contain"
                          />
                        </div>
                        <div className="flex-1 min-w-0 flex flex-col justify-between">
                          <div>
                            <h3 className="text-xs sm:text-sm font-medium text-[#0F1111] line-clamp-2">
                              {product.name}
                            </h3>
                            <p className="text-[11px] text-[#007600] font-semibold mt-0.5">
                              En stock
                            </p>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                            <div className="flex items-center gap-2">
                              <div className="inline-flex items-center rounded-full border-2 border-[#E8BD69] bg-[#F8F5EE] shadow-2xs">
                                <button
                                  type="button"
                                  onClick={() => onUpdateQty(product.id, quantity - 1)}
                                  className="px-2.5 py-0.5 text-sm font-bold text-[#0F1111] cursor-pointer"
                                >
                                  −
                                </button>
                                <span className="px-2 text-xs font-bold text-[#0F1111]">
                                  {quantity}
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    onUpdateQty(product.id, Math.min(product.stock, quantity + 1))
                                  }
                                  disabled={quantity >= product.stock}
                                  className="px-2.5 py-0.5 text-sm font-bold text-[#0F1111] disabled:opacity-40 cursor-pointer"
                                >
                                  +
                                </button>
                              </div>
                              <button
                                type="button"
                                onClick={() => onRemoveItem(product.id)}
                                className="text-[11px] text-[#1F7055] hover:text-[#A94E35] hover:underline cursor-pointer"
                              >
                                Supprimer
                              </button>
                            </div>
                            <span className="text-sm font-bold text-[#0F1111]">
                              {formatFcfa(lineTotal)}
                            </span>
                          </div>
                          {(MIN_ORDER_QUANTITIES[product.id] || 1) > quantity && (
                            <p className="text-[11px] font-semibold text-[#B12704] pt-1">
                              Commande minimum de {MIN_ORDER_QUANTITIES[product.id]} pièces pour la
                              livraison : ajoutez-en {MIN_ORDER_QUANTITIES[product.id] - quantity} de plus.
                            </p>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Code Promo */}
                  <form
                    onSubmit={handleApplyPromo}
                    className="bg-white p-3.5 rounded-md border border-[#E6DFD2]"
                  >
                    <label className="text-xs font-bold text-[#0F1111] flex items-center gap-1.5 mb-2">
                      <Tag className="w-3.5 h-3.5 text-[#A94E35]" />
                      <span>Chèque-cadeau ou code promotionnel</span>
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={promoInput}
                        onChange={(e) => setPromoInput(e.target.value.toUpperCase())}
                        placeholder="Ex: BIENVENUE10"
                        className="flex-1 px-3 py-1.5 rounded border border-[#888C8C] text-xs uppercase font-semibold focus:outline-none focus:ring-2 focus:ring-[#1F7055]"
                      />
                      <button
                        type="submit"
                        disabled={promoLoading}
                        className="px-4 py-1.5 rounded-full bg-white hover:bg-[#F8F5EE] border border-[#E6DFD2] text-[#0F1111] text-xs font-medium shadow-2xs cursor-pointer"
                      >
                        {promoLoading ? '...' : 'Appliquer'}
                      </button>
                    </div>
                    {promoError && <p className="text-xs text-[#CC0C39] mt-1.5">{promoError}</p>}
                    {hasPartnerItems && (
                      <p className="text-[11px] text-[#565959] mt-1.5">
                        Les codes promo s’appliquent aux articles Pèrôkadô. Les articles vendus par
                        un commerçant partenaire sont au prix fixé par le vendeur
                        ({formatFcfa(promoEligibleSubtotal)} éligibles dans ce panier).
                      </p>
                    )}
                    {appliedPromo && (
                      <div className="mt-2 flex items-center justify-between text-xs text-[#007600] bg-[#F2FBF2] px-3 py-1.5 rounded border border-[#B7E4B7]">
                        <span>
                          ✓ Code <strong>{appliedPromo.code}</strong> appliqué (−
                          {formatFcfa(discountAmount)})
                        </span>
                        <button
                          type="button"
                          onClick={() => setAppliedPromo(null)}
                          className="underline font-semibold cursor-pointer"
                        >
                          Retirer
                        </button>
                      </div>
                    )}
                  </form>
                </>
              )}
            </div>

            {detailedItems.length > 0 && (
              <div className="flex-none p-3.5 sm:p-4 bg-white border-t border-[#E6DFD2] space-y-2.5 sm:space-y-3 pb-[max(0.875rem,env(safe-area-inset-bottom))]">
                <div className="space-y-1 text-sm">
                  <div className="flex justify-between text-[#0F1111]">
                    <span>
                      Sous-total ({detailedItems.reduce((s, i) => s + i.quantity, 0)} article
                      {detailedItems.reduce((s, i) => s + i.quantity, 0) > 1 ? 's' : ''}) :
                    </span>
                    <strong className="font-bold">{formatFcfa(subtotal)}</strong>
                  </div>
                  {discountAmount > 0 && (
                    <div className="flex justify-between text-[#007600] font-semibold text-xs">
                      <span>Remise ({appliedPromo?.code})</span>
                      <span>−{formatFcfa(discountAmount)}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-xs text-[#565959]">
                    <span>
                      Livraison ({selectedZone.shortName}
                      {hasHeavyItem ? ' · Colis lourd' : ''})
                    </span>
                    <span>+{formatFcfa(deliveryFee)}</span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setStep('checkout');
                  }}
                  className="w-full py-2.5 px-5 rounded-full bg-[#E8BD69] hover:bg-[#D7A74F] border border-[#D5A34A] text-[#0F1111] font-bold text-sm shadow-2xs transition cursor-pointer"
                >
                  Passer la commande ({formatFcfa(grandTotal)})
                </button>
              </div>
            )}
          </>
        )}

        {/* ÉTAPE 2 : LIVRAISON & PAIEMENT EN LIGNE MOBILE MONEY */}
        {step === 'checkout' && (
          <form onSubmit={handleSubmitOrder} className="flex-1 min-h-0 flex flex-col overflow-hidden">
            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-3.5 sm:p-4 space-y-3.5">
              {submitError && (
                <div className="flex items-start gap-2 p-3 rounded-md bg-[#FCF4F4] border border-[#CC0C39] text-xs text-[#CC0C39]">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{submitError}</span>
                </div>
              )}

              {/* Bloc 1 : Adresse de livraison */}
              <div className="bg-white rounded-md border border-[#E6DFD2] p-4 space-y-3">
                <h3 className="text-sm font-bold text-[#0F1111] border-b border-[#F6F3EC] pb-2">
                  1. Adresse de livraison ou d’expédition
                </h3>

                <div className="rounded-md border border-[#E6DFD2] bg-[#F8F5EE] p-3 space-y-1">
                  <p className="text-xs font-semibold text-[#0F1111]">Commande sans compte</p>
                  <p className="text-[11px] text-[#565959]">
                    Aucune connexion Google ni aucun mot de passe requis. Renseignez simplement les coordonnées nécessaires à la livraison.
                  </p>
                  {customer ? (
                    <p className="text-[11px] text-[#007600] font-semibold">
                      ✓ Compte connecté : coordonnées pré-remplies (modifiables).
                    </p>
                  ) : (
                    <p className="text-[11px] text-[#565959]">
                      Astuce : créez un compte depuis « Mon compte » pour pré-remplir vos
                      coordonnées à chaque visite — la commande sans compte reste disponible.
                    </p>
                  )}
                </div>

                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-[#0F1111] mb-1">
                      Nom complet *
                    </label>
                    <input
                      type="text"
                      required
                      minLength={2}
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder="Ex: Kouamé Yao Jean"
                      className="w-full px-3 py-2 rounded border border-[#888C8C] text-sm focus:outline-none focus:ring-2 focus:ring-[#1F7055]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-[#0F1111] mb-1">
                      Téléphone destinataire *
                    </label>
                    <input
                      type="tel"
                      required
                      inputMode="tel"
                      autoComplete="tel-national"
                      maxLength={20}
                      value={customerPhone}
                      onChange={(e) => {
                        setCustomerPhone(e.target.value);
                      }}
                      placeholder="07 00 00 00 00"
                      aria-invalid={customerPhone.length > 0 && !isValidIvorianPhone(customerPhone)}
                      className="w-full px-3 py-2 rounded border border-[#888C8C] text-sm focus:outline-none focus:ring-2 focus:ring-[#1F7055]"
                    />
                    {customerPhone.length > 0 && !isValidIvorianPhone(customerPhone) && (
                      <p className="text-[11px] text-red-700 mt-1">Mobile ivoirien requis : 10 chiffres, préfixe 01, 05 ou 07 (ex. 07 08 09 10 11).</p>
                    )}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#0F1111] mb-1">
                    Zone de livraison / Ville d’expédition *
                  </label>
                  <select
                    value={cityZoneId}
                    onChange={(e) => {
                      setCityZoneId(e.target.value);
                      onSelectZone?.(e.target.value);
                    }}
                    className="w-full px-3 py-2 rounded bg-[#EEE9DF] border border-[#888C8C] text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-[#1F7055]"
                  >
                    {zones.map((z) => {
                      const effectiveFee = computeZoneDeliveryFee(z, { hasHeavyItem, neighborhood });
                      return (
                        <option key={z.id} value={z.id}>
                          {z.shortName} — {formatFcfa(effectiveFee)}
                          {hasHeavyItem ? ' (tarif colis lourd)' : ''}
                        </option>
                      );
                    })}
                  </select>
                  {selectedZone?.eta && (
                    <p className="text-[11px] text-[#007600] mt-1 font-medium">
                      ✓ {selectedZone.eta}
                    </p>
                  )}

                  <div className="mt-2 p-2.5 rounded bg-[#FEF8F2] border border-[#F5D3B3] text-[11px] text-[#0F1111] flex items-start gap-2">
                    <Info className="w-4 h-4 text-[#A94E35] shrink-0 mt-0.5" />
                    <div>
                      <p>{shippingDisclaimer}</p>
                      <a
                        href={buildWhatsappServiceUrl(settings?.whatsappNumber)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-bold text-[#1F7055] hover:text-[#A94E35] underline mt-0.5"
                      >
                        <MessageCircle className="w-3 h-3 text-[#25D366]" />
                        <span>Contacter le service client (colis volumineux/lourd)</span>
                      </a>
                    </div>
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-[#0F1111] mb-1">
                      Localisation de livraison
                    </label>
                    <div className="flex flex-wrap items-center gap-2 mb-2">
                      <button
                        type="button"
                        onClick={handleUseMyLocation}
                        disabled={locationBusy}
                        className="inline-flex items-center gap-1.5 rounded-md border border-[#1F7055] px-3 py-2 text-xs font-bold text-[#1F7055] hover:bg-[#EAF6F7] disabled:opacity-60"
                      >
                        {locationBusy ? <LocateFixed className="w-4 h-4 animate-pulse" /> : <MapPin className="w-4 h-4" />}
                        {locationBusy ? 'Localisation…' : customerLocation ? 'Actualiser ma position' : 'Partager ma position GPS'}
                      </button>
                      {customerLocation && (
                        <a
                          href={`https://www.google.com/maps?q=${customerLocation.latitude},${customerLocation.longitude}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-xs font-semibold text-[#1F7055] underline"
                        >
                          Vérifier sur Google Maps
                        </a>
                      )}
                    </div>
                    {customerLocation && (
                      <p className="text-[11px] text-emerald-700 mb-2">✓ Position enregistrée pour aider le livreur. Votre navigateur peut demander l’autorisation GPS.</p>
                    )}
                    {locationError && <p className="text-[11px] text-amber-800 mb-2">{locationError}</p>}
                    <input
                      type="text"
                      maxLength={140}
                      value={neighborhood}
                      onChange={(e) => setNeighborhood(e.target.value)}
                      placeholder="Quartier, gare ou localité (facultatif si GPS partagé)"
                      className="w-full px-3 py-2 rounded border border-[#888C8C] text-sm focus:outline-none focus:ring-2 focus:ring-[#1F7055]"
                    />
                    <p className="text-[11px] text-[#565959] mt-1">Choisissez quand même votre ville / zone ci-dessus pour calculer les frais de livraison. Le quartier manuel est facultatif si vous partagez votre position.</p>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[#0F1111] mb-1">
                      Créneau souhaité *
                    </label>
                    <select
                      value={deliverySlot}
                      onChange={(e) => setDeliverySlot(e.target.value)}
                      className="w-full px-3 py-2 rounded bg-[#EEE9DF] border border-[#888C8C] text-xs sm:text-sm focus:outline-none"
                    >
                      {DELIVERY_SLOTS.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#0F1111] mb-1">
                    Point de repère / Compagnie de transport (facultatif)
                  </label>
                  <input
                    type="text"
                    value={addressDetails}
                    onChange={(e) => setAddressDetails(e.target.value)}
                    placeholder="Ex: Près pharmacie Lobia, ou expédition par UTB / AVS…"
                    className="w-full px-3 py-1.5 rounded border border-[#888C8C] text-sm focus:outline-none"
                  />
                </div>
              </div>

              {/* Bloc 2 : paiement sécurisé Mobile Money */}
              <div className="bg-white rounded-md border-2 border-[#347C88] p-4 space-y-3">
                <div className="flex items-center justify-between border-b border-[#F6F3EC] pb-2">
                  <h3 className="text-sm font-bold text-[#0F1111] flex items-center gap-2">
                    <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-[#347C88] text-white font-extrabold text-xs">
                      2
                    </span>
                    <span>Paiement</span>
                  </h3>
                  <Lock className="w-4 h-4 text-[#347C88]" />
                </div>

                {/* Choix des réseaux disponibles selon le prestataire configuré */}
                {settings?.checkoutProvider === 'jeko' && !automaticJekoCheckout ? (
                  <p role="alert" className="rounded border border-red-300 bg-red-50 p-3 text-xs text-red-800">
                    Le paiement en ligne est en cours de configuration. La commande en ligne est temporairement indisponible; réessayez plus tard.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {availablePaymentMethods.map((method) => {
                      const selected = paymentMethodId === method.id;
                      return (
                        <label
                          key={method.id}
                          className={`flex items-start gap-2.5 p-2.5 rounded-md border text-xs cursor-pointer transition ${
                            selected
                              ? 'border-[#347C88] bg-[#EBF8FF] ring-1 ring-[#347C88]'
                              : 'border-[#E6DFD2] hover:border-[#888C8C]'
                          }`}
                        >
                          <input
                            type="radio"
                            name="pkd-payment-method"
                            value={method.id}
                            checked={selected}
                            onChange={() => setPaymentMethodId(method.id)}
                            className="mt-0.5 accent-[#347C88]"
                          />
                          <span className="min-w-0">
                            <span className="block font-bold text-[#0F1111]">{method.label}</span>
                            <span className="block text-[11px] text-[#565959] mt-0.5">{method.description}</span>
                          </span>
                        </label>
                      );
                    })}
                  </div>
                )}

                {automaticJekoCheckout && (
                  <div className="rounded border border-[#B3E5FC] bg-[#EBF8FF] p-3 text-xs text-[#053B54]">
                    Après validation de votre commande, vous serez redirigé vers une page sécurisée pour terminer le paiement avec {getPaymentMethod(paymentMethodId).label}. Le statut sera confirmé par notification serveur; le retour sur le site seul ne confirme pas le paiement.
                  </div>
                )}


                <div>
                  <label className="block text-xs font-bold text-[#0F1111] mb-1">
                    Note (pointure, couleur, instruction livreur…)
                  </label>
                  <input
                    type="text"
                    value={customerNote}
                    onChange={(e) => setCustomerNote(e.target.value)}
                    placeholder="Facultatif…"
                    className="w-full px-3 py-1.5 rounded border border-[#888C8C] text-xs sm:text-sm focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {/* Récapitulatif final style Amazon */}
            <div className="flex-none p-3.5 sm:p-4 bg-white border-t border-[#E6DFD2] space-y-2.5 pb-[max(0.875rem,env(safe-area-inset-bottom))]">
              <div className="space-y-1 text-xs text-[#565959]">
                <div className="flex justify-between">
                  <span>Articles :</span>
                  <span>{formatFcfa(subtotal)}</span>
                </div>
                {discountAmount > 0 && (
                  <div className="flex justify-between text-[#007600] font-semibold">
                    <span>Code promo ({appliedPromo?.code}) :</span>
                    <span>−{formatFcfa(discountAmount)}</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span>Livraison ({selectedZone?.shortName}) :</span>
                  <span>{formatFcfa(deliveryFee)}</span>
                </div>
                <div className="flex justify-between text-base font-bold text-[#B12704] pt-1 border-t border-[#F6F3EC]">
                  <span>Montant total :</span>
                  <span>{formatFcfa(grandTotal)}</span>
                </div>
              </div>

              <p className="text-[11px] text-[#565959] leading-relaxed">
                Statut de commande : <strong>reçue → préparation → expédiée → livrée</strong>,
                suivie en direct par référence et Code QR. Retours et échanges selon nos{' '}
                <a
                  href="/legal/conditions.html#retours"
                  className="text-[#1F7055] font-semibold underline"
                >
                  conditions de vente
                </a>
                .
              </p>

              {!canSubmitOrder && !submitting && (
                <p role="status" className="text-[11px] text-[#8A4B00] bg-[#FFF7E6] border border-[#F5D3B3] rounded-md p-2">
                  Le bouton reste bloqué. À compléter ou corriger : {orderBlockers.join(', ')}.
                </p>
              )}

              <button
                type="submit"
                disabled={!canSubmitOrder}
                aria-disabled={!canSubmitOrder}
                className="w-full py-2.5 px-5 rounded-full bg-[#E8BD69] hover:bg-[#D7A74F] border border-[#D5A34A] disabled:bg-[#E7E9EC] disabled:border-[#ADB1B8] disabled:text-[#565959] disabled:opacity-80 disabled:cursor-not-allowed text-[#0F1111] font-bold text-sm shadow-2xs transition cursor-pointer inline-flex items-center justify-center gap-2"
              >
                <QrCode className="w-4 h-4" />
                <span>
                  {submitting
                    ? 'Validation & création du Code QR…'
                    : automaticJekoCheckout
                      ? 'Continuer vers le paiement sécurisé'
                      : 'Paiement en ligne indisponible'}
                </span>
              </button>
            </div>
          </form>
        )}

        {/* ÉTAPE 3 : CONFIRMATION AVEC RÉFÉRENCE + CODE QR DE SUIVI EN DIRECT */}
        {step === 'confirmed' && confirmedData?.order && (
          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-3.5 sm:p-5 space-y-4">
            <div className="bg-white rounded-md p-5 border border-[#E6DFD2] text-center space-y-4">
              <div className="w-12 h-12 mx-auto rounded-full bg-[#E8F8E8] text-[#007600] flex items-center justify-center">
                <CheckCircle2 className="w-7 h-7" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-[#007600]">
                  Merci {confirmedData.order.customerName}, votre commande est enregistrée !
                </h3>
                <p className="text-xs text-[#565959] mt-1">
                  Téléchargez ou photographiez votre <strong>Code QR</strong> ci-dessous pour suivre
                  votre marchandise en direct jusqu’à livraison.
                </p>
              </div>

              <div className="bg-[#F8F5EE] rounded p-3 border border-[#E6DFD2] flex items-center justify-between">
                <div className="text-left">
                  <p className="text-[11px] uppercase tracking-wider text-[#565959] font-semibold">
                    N° de commande Pèrôkadô
                  </p>
                  <p className="text-lg font-extrabold text-[#B12704] tracking-wide">
                    {confirmedData.order.reference}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => copyReference(confirmedData.order.reference)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-white border border-[#E6DFD2] text-xs font-semibold text-[#0F1111] cursor-pointer"
                >
                  {copiedRef ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedRef ? 'Copié' : 'Copier'}</span>
                </button>
              </div>

              {/* CODE QR DE SUIVI EN DIRECT */}
              <div className="bg-[#F8F5EE] rounded-md p-4 border border-[#E6DFD2] flex flex-col items-center space-y-3">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0F1111]">
                  <QrCode className="w-4 h-4 text-[#A94E35]" />
                  <span>Code QR de suivi en direct</span>
                </span>
                {qrDataUrl ? (
                  <img
                    src={qrDataUrl}
                    alt={`Code QR de suivi ${confirmedData.order.reference}`}
                    className="w-48 h-48 rounded bg-white p-2 border border-[#E6DFD2]"
                  />
                ) : (
                  <div className="w-48 h-48 rounded bg-white animate-pulse" />
                )}

                <div className="flex flex-wrap items-center justify-center gap-2 w-full">
                  {qrDataUrl && (
                    <a
                      href={qrDataUrl}
                      download={`Perokado-${confirmedData.order.reference}-QR.png`}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#E8BD69] hover:bg-[#D7A74F] border border-[#D5A34A] text-[#0F1111] text-xs font-bold"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Télécharger le Code QR</span>
                    </a>
                  )}
                  {onOpenDirectTrack && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenDirectTrack({
                          reference: confirmedData.order.reference,
                          token: confirmedData.order.trackingToken,
                        });
                      }}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white hover:bg-[#F8F5EE] text-[#0F1111] border border-[#E6DFD2] text-xs font-semibold cursor-pointer"
                    >
                      <span>Ouvrir le suivi en direct</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="text-left text-xs space-y-1 bg-[#F8F5EE] p-3 rounded border border-[#F6F3EC]">
                <p>
                  <strong>Destination :</strong> {confirmedData.order.cityZoneName}
                  {confirmedData.order.neighborhood ? ` — ${confirmedData.order.neighborhood}` : ''}
                </p>
                {confirmedData.order.mapsUrl && (
                  <p className="text-xs mt-1"><a className="text-[#1F7055] underline font-semibold" href={confirmedData.order.mapsUrl} target="_blank" rel="noopener noreferrer">Ouvrir la position dans Google Maps</a></p>
                )}
                <p>
                  <strong>{getPaymentMethod(confirmedData.order.paymentMethod).shortLabel} :</strong>{' '}
                  Paiement sécurisé — {formatFcfa(confirmedData.order.total)}
                </p>
              </div>
            </div>

            <a
              href={buildWhatsappOrderUrl(confirmedData.whatsappNumber, confirmedData.order)}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full inline-flex items-center justify-center gap-2 py-3 px-5 rounded-full bg-[#25D366] hover:bg-[#1EBE5D] text-white font-bold text-sm shadow-xs transition"
            >
              <MessageCircle className="w-5 h-5" />
              <span>Envoyer ma confirmation sur WhatsApp</span>
            </a>

            <button
              type="button"
              onClick={onClose}
              className="w-full py-2.5 px-5 rounded-full bg-white border border-[#E6DFD2] text-[#0F1111] font-medium text-xs sm:text-sm hover:bg-[#F8F5EE] cursor-pointer"
            >
              Continuer mes achats sur Pèrôkadô
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
