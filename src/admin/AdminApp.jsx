import React from 'react';
import {
  Lock,
  LogOut,
  Package,
  ShoppingBag,
  Tag,
  Users,
  BarChart3,
  Settings,
  RefreshCw,
  Plus,
  Trash2,
  Edit3,
  Upload,
  MessageCircle,
  Phone,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  ArrowLeft,
  Copy,
  Check,
  QrCode,
  Star,
  ShoppingCart,
  Store,
  ShieldCheck,
  Globe,
  LogIn,
} from 'lucide-react';
import { BRAND, CATEGORIES, formatFcfa, inferHeavyShipping } from '../../shared/catalog.js';
import {
  apiFetch,
  buildCustomerWhatsappLink,
  buildOrderTrackingUrl,
  setStoredAdminToken,
} from '../lib/api.js';
import PasswordInput from '../components/PasswordInput.jsx';
import { StatsDashboard, OrdersInsights, ProductsInsights, VisitorsInsights } from './AdminCharts.jsx';

/** Durée d'une connexion : de l'arrivée à la dernière activité ou déconnexion. */
function formatSessionDuration(start, end) {
  const ms = new Date(end) - new Date(start);
  if (!Number.isFinite(ms) || ms < 0) return '—';
  const totalSeconds = Math.round(ms / 1000);
  if (totalSeconds < 60) return `${totalSeconds} s`;
  const minutes = Math.floor(totalSeconds / 60);
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  return `${hours} h ${minutes % 60} min`;
}

/** Statut d'une connexion : déconnectée, en ligne (< 10 min) ou inactive. */
function sessionStatus(session) {
  if (session.loggedOutAt) {
    return { label: 'Déconnecté', cls: 'bg-stone-100 text-stone-600' };
  }
  const lastSeen = new Date(session.lastSeenAt).getTime();
  if (Number.isFinite(lastSeen) && Date.now() - lastSeen < 10 * 60 * 1000) {
    return { label: 'En ligne', cls: 'bg-green-100 text-green-800' };
  }
  return { label: 'Inactive', cls: 'bg-amber-100 text-amber-800' };
}

const ORDER_STATUS_LABELS = {
  pending: { label: 'Paiement mobile à vérifier (nouvelle)', badge: 'bg-amber-100 text-amber-900' },
  preparing: { label: 'Paiement validé · Préparation', badge: 'bg-blue-100 text-blue-900' },
  shipped: { label: 'Expédiée / En livraison', badge: 'bg-indigo-100 text-indigo-900' },
  delivered: { label: 'Livrée', badge: 'bg-emerald-100 text-emerald-900' },
  cancelled: { label: 'Annulée (stock restitué)', badge: 'bg-red-100 text-red-900' },
};

export default function AdminApp() {
  const [authState, setAuthState] = React.useState({
    loading: true,
    authenticated: false,
    configured: true,
    user: null,
    demoHint: null,
    storage: null,
  });
  const [credential, setCredential] = React.useState('');
  const [loginError, setLoginError] = React.useState('');
  const [loginBusy, setLoginBusy] = React.useState(false);

  const [tab, setTab] = React.useState('stats'); // Ouverture sur les Statistiques, puis Commandes, Catalogue, Avis, Paniers, Marketplace, Visiteurs, Connexions, Promos, Équipe, Paramètres
  const [overview, setOverview] = React.useState(null);
  const [loadingData, setLoadingData] = React.useState(false);
  const [toast, setToast] = React.useState('');

  // Avis en modération + relances panier abandonné
  const [reviews, setReviews] = React.useState([]);
  const [abandonments, setAbandonments] = React.useState([]);

  // Filtre commandes
  const [orderFilter, setOrderFilter] = React.useState('all');
  const [orderSearch, setOrderSearch] = React.useState('');

  // Édition produit
  const [editingProduct, setEditingProduct] = React.useState(null);
  const [savingProduct, setSavingProduct] = React.useState(false);

  // Nouveau code promo
  const [promoForm, setPromoForm] = React.useState({
    code: '',
    discountType: 'percent',
    discountValue: 10,
    minSubtotal: 10000,
    maxDiscount: '',
    description: '',
  });

  // Nouvel agent
  const [agentForm, setAgentForm] = React.useState({ name: '', phone: '' });
  const [newAgentSecret, setNewAgentSecret] = React.useState(null);
  const [copiedCode, setCopiedCode] = React.useState(false);

  // Paramètres boutique
  const [settingsForm, setSettingsForm] = React.useState(null);

  // Marketplace : boutiques partenaires, articles à modérer, reversements
  const [marketplace, setMarketplace] = React.useState(null);
  // Posture de sécurité (réservée à l'administrateur principal)
  const [security, setSecurity] = React.useState(null);
  // Journal des visites (onglet « Visiteurs ») : IP + téléphone des visiteurs.
  const [visitors, setVisitors] = React.useState(null);
  const [visitorSearch, setVisitorSearch] = React.useState('');
  // Connexions clients (onglet « Connexions ») : heure, durée, produits vus.
  const [logins, setLogins] = React.useState(null);
  const [loginSearch, setLoginSearch] = React.useState('');
  const [mkBusyId, setMkBusyId] = React.useState('');

  // Catalogue : n'afficher que les articles auxquels il manque des vues, pour
  // pouvoir les compléter sans parcourir les ~300 fiches une à une.
  const [seulementACompleter, setSeulementACompleter] = React.useState(false);

  function showToast(msg) {
    setToast(msg);
    setTimeout(() => setToast(''), 3500);
  }

  const checkSession = React.useCallback(async () => {
    try {
      const s = await apiFetch('/api/admin/session');
      setAuthState({
        loading: false,
        authenticated: Boolean(s.authenticated),
        configured: s.configured !== false,
        user: s.user || null,
        demoHint: s.demoHint || null,
        storage: s.storage || null,
      });
    } catch {
      setAuthState((prev) => ({ ...prev, loading: false }));
    }
  }, []);

  const loadOverview = React.useCallback(async () => {
    setLoadingData(true);
    try {
      const data = await apiFetch('/api/admin/overview');
      setOverview(data);
      if (data.settings) {
        setSettingsForm(data.settings);
      }
    } catch (err) {
      if (err.status === 401) {
        setStoredAdminToken('');
        setAuthState((prev) => ({ ...prev, authenticated: false, user: null }));
      } else {
        showToast(err.message || 'Erreur de chargement.');
      }
    } finally {
      setLoadingData(false);
    }
  }, []);

  const loadModerationData = React.useCallback(async () => {
    try {
      const [rev, carts] = await Promise.all([
        apiFetch('/api/admin/reviews').catch(() => ({ reviews: [] })),
        apiFetch('/api/admin/cart-abandonments').catch(() => ({ abandonments: [] })),
      ]);
      setReviews(rev.reviews || []);
      setAbandonments(carts.abandonments || []);
    } catch {
      // silencieux : les onglets restent vides sans bloquer l'admin
    }
  }, []);

  React.useEffect(() => {
    if (authState.authenticated) loadModerationData();
  }, [authState.authenticated, loadModerationData]);

  // ---------------------------------------------------------------------------
  // MARKETPLACE — boutiques partenaires, modération, reversements (commission)
  // ---------------------------------------------------------------------------
  const loadMarketplace = React.useCallback(async () => {
    try {
      const data = await apiFetch('/api/admin/marketplace');
      setMarketplace(data);
    } catch {
      // silencieux : l'onglet reste vide sans bloquer le reste de la console
    }
  }, []);

  React.useEffect(() => {
    if (authState.authenticated && tab === 'marketplace') loadMarketplace();
  }, [authState.authenticated, tab, loadMarketplace]);

  // Diagnostic de sécurité : chargé une seule fois pour l'administrateur.
  // Aucun secret n'est renvoyé, uniquement des états et des avertissements.
  React.useEffect(() => {
    const adminRole = overview?.user?.role === 'admin' || authState.user?.role === 'admin';
    if (!authState.authenticated || !adminRole) return undefined;
    let cancelled = false;
    apiFetch('/api/admin/security')
      .then((data) => {
        if (!cancelled) setSecurity(data);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authState.authenticated, authState.user, overview?.user?.role]);

  // Onglet « Visiteurs » : journal des visites (IP + téléphone des clients
  // connectés + page consultée), chargé à l'ouverture de l'onglet, admin
  // uniquement (l'API exige le rôle admin).
  const loadVisitors = React.useCallback(async () => {
    try {
      const data = await apiFetch('/api/admin/visitors');
      setVisitors(data);
    } catch {
      // silencieux : l'onglet reste vide sans bloquer la console
    }
  }, []);
  React.useEffect(() => {
    const adminRole = overview?.user?.role === 'admin' || authState.user?.role === 'admin';
    if (!authState.authenticated || !adminRole || tab !== 'visitors') return undefined;
    let cancelled = false;
    apiFetch('/api/admin/visitors')
      .then((data) => {
        if (!cancelled) setVisitors(data);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authState.authenticated, authState.user, overview?.user?.role, tab]);

  // Onglet « Connexions » : téléphone, heure, durée et produits consultés.
  const loadLogins = React.useCallback(async () => {
    try {
      const data = await apiFetch('/api/admin/logins');
      setLogins(data);
    } catch {
      // silencieux : l'onglet reste vide sans bloquer la console
    }
  }, []);
  React.useEffect(() => {
    const adminRole = overview?.user?.role === 'admin' || authState.user?.role === 'admin';
    if (!authState.authenticated || !adminRole || tab !== 'logins') return undefined;
    let cancelled = false;
    apiFetch('/api/admin/logins')
      .then((data) => {
        if (!cancelled) setLogins(data);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authState.authenticated, authState.user, overview?.user?.role, tab]);

  async function handleVendorStatus(vendor, status, commissionPercent) {
    setMkBusyId(vendor.id);
    try {
      await apiFetch(`/api/admin/vendors/${vendor.id}`, {
        method: 'PATCH',
        body: { status, commissionPercent },
      });
      showToast(
        status === 'active'
          ? `Boutique « ${vendor.shopName} » activée : ses articles sont en ligne.`
          : status === 'suspended'
            ? `Boutique « ${vendor.shopName} » suspendue : articles retirés du site.`
            : 'Boutique mise en attente.'
      );
      await Promise.all([loadMarketplace(), loadOverview()]);
    } catch (err) {
      showToast(err.message || 'Action impossible.');
    } finally {
      setMkBusyId('');
    }
  }

  async function handleModerateVendorProduct(product, vendorStatus) {
    setMkBusyId(product.id);
    try {
      await apiFetch(`/api/admin/vendor-products/${encodeURIComponent(product.id)}`, {
        method: 'PATCH',
        body: { vendorStatus },
      });
      showToast(
        vendorStatus === 'approved'
          ? 'Article partenaire publié sur le site.'
          : 'Article partenaire retiré du site.'
      );
      await Promise.all([loadMarketplace(), loadOverview()]);
    } catch (err) {
      showToast(err.message || 'Action impossible.');
    } finally {
      setMkBusyId('');
    }
  }

  async function handlePayoutStatus(payout, status) {
    setMkBusyId(`pay-${payout.id}`);
    try {
      await apiFetch(`/api/admin/payouts/${payout.id}`, { method: 'PATCH', body: { status } });
      showToast(status === 'paid' ? 'Reversement marqué comme payé au vendeur.' : 'Statut mis à jour.');
      await loadMarketplace();
    } catch (err) {
      showToast(err.message || 'Action impossible.');
    } finally {
      setMkBusyId('');
    }
  }

  /**
   * Validation d'un reversement : l'argent du client est-il reçu via le checkout
   * Mobile Money, et le colis du partenaire est-il reçu ? Les deux conditions
   * réunies rendent le reversement exigible (prêt à envoyer au vendeur).
   */
  async function handlePayoutCondition(payout, field, value) {
    setMkBusyId(`cond-${payout.id}`);
    try {
      const updated = await apiFetch(`/api/admin/payouts/${payout.id}/conditions`, {
        method: 'PATCH',
        body: { [field]: value },
      });
      showToast(
        updated.payout?.conditionsMet
          ? 'Reversement validé : prêt à envoyer sur le numéro Wave du vendeur.'
          : 'Condition enregistrée.'
      );
      await loadMarketplace();
    } catch (err) {
      showToast(err.message || 'Action impossible.');
    } finally {
      setMkBusyId('');
    }
  }

  async function handleSettleVendor(vendor) {
    if (
      !window.confirm(
        `Marquer comme payés tous les reversements exigibles de « ${vendor.shopName} » ?`
      )
    ) {
      return;
    }
    setMkBusyId(vendor.id);
    try {
      const res = await apiFetch(`/api/admin/vendors/${vendor.id}/settle`, { method: 'POST' });
      showToast(
        res.settled > 0
          ? `${res.settled} reversement(s) marqué(s) payé(s) — ${formatFcfa(res.total)} au vendeur.`
          : 'Aucun reversement exigible pour cette boutique.'
      );
      await loadMarketplace();
    } catch (err) {
      showToast(err.message || 'Action impossible.');
    } finally {
      setMkBusyId('');
    }
  }

  async function handleModerateReview(id, status) {
    try {
      await apiFetch(`/api/admin/reviews/${id}`, { method: 'PATCH', body: { status } });
      setReviews((prev) => prev.map((r) => (r.id === id ? { ...r, status } : r)));
      showToast(status === 'approved' ? 'Avis publié.' : 'Avis refusé.');
    } catch (err) {
      showToast(err.message || 'Action impossible.');
    }
  }

  async function handleCartStatus(id, status) {
    try {
      await apiFetch(`/api/admin/cart-abandonments/${id}`, { method: 'PATCH', body: { status } });
      setAbandonments((prev) => prev.map((a) => (a.id === id ? { ...a, status } : a)));
    } catch (err) {
      showToast(err.message || 'Action impossible.');
    }
  }

  function buildReminderUrl(cart) {
    let digits = String(cart.customerPhone || '').replace(/\D/g, '');
    if (digits.length === 10 && /^0[157]/.test(digits)) digits = '225' + digits;
    const articles = (cart.items || [])
      .map((i) => `• ${i.quantity}× ${i.name}`)
      .join('\n');
    const msg = `Bonjour${cart.customerName ? ' ' + cart.customerName : ''}, ici Pèrôkadô (Daloa) 👋\n\nVotre panier vous attend :\n${articles}\n\nTotal articles : ${formatFcfa(cart.subtotal)}.\nSouhaitez-vous que nous finalisions la commande ? Répondez à ce message et nous préparons la livraison.`;
    return `https://wa.me/${digits}?text=${encodeURIComponent(msg)}`;
  }

  React.useEffect(() => {
    checkSession();
  }, [checkSession]);

  React.useEffect(() => {
    if (authState.authenticated) {
      loadOverview();
      const timer = setInterval(loadOverview, 45000);
      return () => clearInterval(timer);
    }
  }, [authState.authenticated, loadOverview]);

  async function handleLogin(e) {
    e.preventDefault();
    setLoginBusy(true);
    setLoginError('');
    try {
      const res = await apiFetch('/api/admin/login', {
        method: 'POST',
        body: { credential },
      });
      if (res.token) setStoredAdminToken(res.token);
      setCredential('');
      setAuthState((prev) => ({
        ...prev,
        authenticated: true,
        user: res.user,
      }));
    } catch (err) {
      setLoginError(err.message || 'Accès refusé.');
    } finally {
      setLoginBusy(false);
    }
  }

  async function handleLogout() {
    try {
      await apiFetch('/api/admin/logout', { method: 'POST' });
    } catch {
      // ignore
    }
    setStoredAdminToken('');
    setOverview(null);
    // Effacer les données sensibles chargées en mémoire (poste partagé) :
    // un agent qui se connecte ensuite ne doit rien retrouver du compte admin.
    setMarketplace(null);
    setSecurity(null);
    setAuthState((prev) => ({ ...prev, authenticated: false, user: null }));
  }

  async function handleOrderStatus(reference, status) {
    if (
      status === 'cancelled' &&
      !window.confirm(
        `Confirmer l'annulation de la commande ${reference} ? Le stock réservé sera automatiquement restitué.`
      )
    ) {
      return;
    }
    try {
      await apiFetch(`/api/admin/orders/${encodeURIComponent(reference)}/status`, {
        method: 'PATCH',
        body: { status },
      });
      showToast(`Commande ${reference} mise à jour.`);
      await loadOverview();
    } catch (err) {
      window.alert(err.message);
    }
  }

  function openNewProductModal() {
    setEditingProduct({
      isNew: true,
      name: '',
      category: 'high-tech',
      price: 10000,
      compareAtPrice: '',
      stock: 10,
      badge: '',
      featured: false,
      active: true,
      isHeavy: false,
      isHeavyTouched: false,
      shortDescription: '',
      description: '',
      specsText: '',
      photoLabels: ['', '', ''],
    });
  }

  function openEditProductModal(p) {
    setEditingProduct({
      isNew: false,
      id: p.id,
      name: p.name,
      category: p.category,
      price: p.price,
      compareAtPrice: p.compareAtPrice || '',
      stock: p.stock,
      badge: p.badge || '',
      featured: Boolean(p.featured),
      active: Boolean(p.active),
      isHeavy: inferHeavyShipping(p),
      isHeavyTouched: true,
      shortDescription: p.shortDescription || '',
      description: p.description || '',
      specsText: (p.specs || []).join('\n'),
      // Libellé des trois vues de l'article (trois coloris du même produit).
      photoLabels: Array.isArray(p.photoLabels) ? [...p.photoLabels] : ['', '', ''],
    });
  }

  async function handleSaveProduct(e) {
    e.preventDefault();
    if (!editingProduct) return;
    setSavingProduct(true);
    try {
      const payload = {
        name: editingProduct.name.trim(),
        category: editingProduct.category,
        price: Number(editingProduct.price),
        compareAtPrice: editingProduct.compareAtPrice
          ? Number(editingProduct.compareAtPrice)
          : null,
        stock: Number(editingProduct.stock),
        badge: editingProduct.badge.trim(),
        featured: Boolean(editingProduct.featured),
        active: Boolean(editingProduct.active),
        isHeavy: Boolean(editingProduct.isHeavy),
        shortDescription: editingProduct.shortDescription.trim(),
        description: editingProduct.description.trim(),
        specs: editingProduct.specsText
          .split('\n')
          .map((s) => s.trim())
          .filter(Boolean),
        photoLabels: (editingProduct.photoLabels || ['', '', '']).map((l) => String(l || '').trim()),
      };

      if (editingProduct.isNew) {
        await apiFetch('/api/admin/products', { method: 'POST', body: payload });
        showToast('Nouveau produit ajouté au catalogue !');
      } else {
        await apiFetch(`/api/admin/products/${encodeURIComponent(editingProduct.id)}`, {
          method: 'PUT',
          body: payload,
        });
        showToast('Produit mis à jour.');
      }
      setEditingProduct(null);
      await loadOverview();
    } catch (err) {
      window.alert(err.message);
    } finally {
      setSavingProduct(false);
    }
  }

  async function handleDeleteProduct(p) {
    if (!window.confirm(`Supprimer définitivement « ${p.name} » du catalogue ?`)) return;
    try {
      await apiFetch(`/api/admin/products/${encodeURIComponent(p.id)}`, {
        method: 'DELETE',
      });
      showToast('Produit supprimé.');
      await loadOverview();
    } catch (err) {
      window.alert(err.message);
    }
  }

  async function handleUploadPhoto(productId, file, slot) {
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) {
      window.alert('Image trop lourde (max 4 Mo).');
      return;
    }
    try {
      const buf = await file.arrayBuffer();
      await apiFetch(`/api/admin/products/${encodeURIComponent(productId)}/photo?slot=${slot}`, {
        method: 'PUT',
        headers: { 'Content-Type': file.type || 'image/jpeg' },
        body: buf,
      });
      showToast(`Photo ${slot} enregistrée !`);
      await loadOverview();
    } catch (err) {
      window.alert(err.message);
    }
  }

  async function handleDeletePhoto(productId, slot) {
    if (!window.confirm(`Retirer la photo ${slot} ?`)) return;
    try {
      await apiFetch(`/api/admin/products/${encodeURIComponent(productId)}/photo?slot=${slot}`, { method: 'DELETE' });
      showToast('Photo retirée.');
      await loadOverview();
    } catch (err) { window.alert(err.message); }
  }

  async function handleCreatePromo(e) {
    e.preventDefault();
    try {
      await apiFetch('/api/admin/promos', {
        method: 'POST',
        body: {
          code: promoForm.code,
          discountType: promoForm.discountType,
          discountValue: Number(promoForm.discountValue),
          minSubtotal: Number(promoForm.minSubtotal || 0),
          maxDiscount: promoForm.maxDiscount ? Number(promoForm.maxDiscount) : null,
          description: promoForm.description,
          active: true,
        },
      });
      setPromoForm({
        code: '',
        discountType: 'percent',
        discountValue: 10,
        minSubtotal: 10000,
        maxDiscount: '',
        description: '',
      });
      showToast('Code promo enregistré !');
      await loadOverview();
    } catch (err) {
      window.alert(err.message);
    }
  }

  async function handleDeletePromo(code) {
    if (!window.confirm(`Supprimer le code promo ${code} ?`)) return;
    try {
      await apiFetch(`/api/admin/promos/${encodeURIComponent(code)}`, { method: 'DELETE' });
      showToast('Code promo supprimé.');
      await loadOverview();
    } catch (err) {
      window.alert(err.message);
    }
  }

  async function handleCreateAgent(e) {
    e.preventDefault();
    try {
      const res = await apiFetch('/api/admin/agents', {
        method: 'POST',
        body: agentForm,
      });
      setNewAgentSecret(res.created);
      setAgentForm({ name: '', phone: '' });
      showToast('Code agent généré ! Copiez-le maintenant.');
      await loadOverview();
    } catch (err) {
      window.alert(err.message);
    }
  }

  async function handleRevokeAgent(agent) {
    if (
      !window.confirm(
        `Révoquer immédiatement l'accès de ${agent.name} ? Il sera déconnecté dès sa prochaine action.`
      )
    ) {
      return;
    }
    try {
      await apiFetch(`/api/admin/agents/${encodeURIComponent(agent.id)}`, {
        method: 'DELETE',
      });
      showToast(`Accès de ${agent.name} révoqué.`);
      await loadOverview();
    } catch (err) {
      window.alert(err.message);
    }
  }

  async function handleSaveSettings(e) {
    e.preventDefault();
    if (!settingsForm) return;
    try {
      await apiFetch('/api/admin/settings', {
        method: 'PUT',
        body: {
          whatsappNumber: settingsForm.whatsappNumber,
          shippingDisclaimer: settingsForm.shippingDisclaimer || '',
          announcementBanner: settingsForm.announcementBanner,
          storeOpen: Boolean(settingsForm.storeOpen),
          deliveryZones: settingsForm.deliveryZones,
          // Marketplace des commerçants partenaires
          marketplaceEnabled: settingsForm.marketplaceEnabled !== false,
          marketplaceAutoApproveVendors: settingsForm.marketplaceAutoApproveVendors !== false,
          marketplaceCommissionBps: Number(settingsForm.marketplaceCommissionBps ?? 1000),
        },
      });
      showToast('Paramètres de la boutique mis à jour !');
      await loadOverview();
    } catch (err) {
      window.alert(err.message);
    }
  }

  if (authState.loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#EAEDED] text-[#0F1111] font-semibold">
        Chargement de Pèrôkadô Seller Central…
      </div>
    );
  }

  const storefrontUrl = (() => {
    if (typeof window === 'undefined') return '/';
    const h = window.location.hostname.toLowerCase();
    if (h.startsWith('admin.')) return `${window.location.protocol}//${window.location.host.slice(6)}/`;
    return '/';
  })();

  // ÉCRAN DE CONNEXION SÉCURISÉ — APPLICATION DISTINCTE SELLER CENTRAL
  if (!authState.authenticated) {
    return (
      <div className="min-h-screen bg-[#131921] flex flex-col items-center justify-center p-4">
        <div className="mb-5 flex items-center gap-2.5 text-white">
          <img
            src="/images/icon-512.png"
            alt="Logo Pèrôkadô"
            className="w-11 h-11 rounded-lg object-contain shrink-0"
          />
          <div className="leading-tight">
            <div className="flex items-baseline gap-1">
              <span className="text-xl font-extrabold tracking-tight">pèrôkadô</span>
              <span className="text-xs font-extrabold uppercase tracking-wider text-[#FF9900]">
                seller central
              </span>
            </div>
            <span className="text-[11px] text-[#CCCCCC]">
              Console d’administration indépendante · Daloa & Expéditions
            </span>
          </div>
        </div>

        <div className="w-full max-w-md bg-white rounded-lg p-7 sm:p-8 border border-[#D5D9D9] shadow-2xl space-y-5">
          <div className="border-b border-[#EAEDED] pb-3">
            <h1 className="text-xl font-bold text-[#0F1111] flex items-center gap-2">
              <Lock className="w-5 h-5 text-[#C7511F]" />
              <span>Identification Vendeur / Équipe</span>
            </h1>
            <p className="text-xs text-[#565959] mt-1">
              Accès strictement réservé à l’administrateur et aux agents autorisés Pèrôkadô.
            </p>
          </div>

          {!authState.configured ? (
            <div className="p-4 rounded-md bg-[#FEF8F2] border border-[#F5D3B3] text-xs text-[#0F1111] space-y-2">
              <p className="font-bold flex items-center gap-1.5 text-[#B12704]">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>Activation requise sur Vercel</span>
              </p>
              <p>
                Ajoutez les variables <code>DATABASE_URL</code> (Neon PostgreSQL) et{' '}
                <code>ADMIN_PASSWORD</code> dans Vercel → Settings → Environment Variables, puis
                redéployez.
              </p>
            </div>
          ) : (
            <form onSubmit={handleLogin} className="space-y-4">
              {loginError && (
                <div className="p-3 rounded bg-[#FCF4F4] border border-[#CC0C39] text-xs text-[#CC0C39] font-medium">
                  {loginError}
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-[#0F1111] mb-1.5">
                  Mot de passe Administrateur ou Code Agent (PKD-…)
                </label>
                <PasswordInput
                  
                  required
                  autoFocus
                  value={credential}
                  onChange={(e) => setCredential(e.target.value)}
                  placeholder="••••••••••••••••"
                  className="w-full px-3.5 py-2.5 rounded border border-[#888C8C] text-sm focus:outline-none focus:ring-2 focus:ring-[#007185]"
                />
              </div>

              {authState.demoHint && (
                <p className="text-[11px] text-[#565959] bg-[#F7FAFA] p-2.5 rounded border border-[#D5D9D9]">
                  Mode démo local détecté — Mot de passe par défaut :{' '}
                  <code className="font-bold text-[#0F1111]">{authState.demoHint}</code>
                </p>
              )}

              <button
                type="submit"
                disabled={loginBusy}
                className="w-full py-2.5 rounded-full bg-[#FFD814] hover:bg-[#F7CA00] border border-[#FCD200] text-[#0F1111] font-bold text-sm shadow-2xs transition cursor-pointer"
              >
                {loginBusy ? 'Vérification…' : 'Accéder à Seller Central'}
              </button>
            </form>
          )}

          <div className="pt-3 border-t border-[#EAEDED] text-center">
            <a
              href={storefrontUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#007185] hover:text-[#C7511F] hover:underline"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Ouvrir la boutique client dans un nouvel onglet</span>
            </a>
          </div>
        </div>
      </div>
    );
  }

  const isAdmin = overview?.user?.role === 'admin' || authState.user?.role === 'admin';
  // Lignes de l'onglet « Visiteurs » filtrées par la recherche (IP, téléphone,
  // page ou appareil).
  const visitorRows = (visitors?.events || []).filter((ev) => {
    const query = visitorSearch.trim().toLowerCase();
    if (!query) return true;
    return [ev.ip, ev.phone, ev.path, ev.userAgent].some((value) =>
      String(value || '').toLowerCase().includes(query)
    );
  });
  // Lignes de l'onglet « Connexions » filtrées par la recherche (téléphone, IP).
  const loginRows = (logins?.sessions || []).filter((session) => {
    const query = loginSearch.trim().toLowerCase();
    if (!query) return true;
    return [session.phone, session.ip].some((value) =>
      String(value || '').toLowerCase().includes(query)
    );
  });
  const stats = overview?.stats || {};
  const orders = overview?.orders || [];
  const products = overview?.products || [];
  // Couverture de l'exigence « au moins 3 vues par article ». La définition est
  // exactement celle du statut CI `audit-marketplace` : les URL DISTINCTES vues
  // par le client (image principale + galerie), `galleryUrls` contenant déjà
  // l'image principale — compter les deux reviendrait à compter une vue deux
  // fois. Le nombre de photos TÉLÉVERSÉES est affiché à part : un article peut
  // montrer 3 vues venues du catalogue sans aucun téléversement, et l'inverse
  // serait un faux « 3/3 » dans une console où l'on vient poser ses photos.
  const nbVues = (p) => new Set([p.imageUrl, ...(p.galleryUrls || [])].filter(Boolean)).size;
  const nbTeleversees = (p) => (p.uploadedPhotoSlots || []).filter(Boolean).length;
  const aCompleter = products.filter((p) => nbVues(p) < 3);
  const produitsAffiches = seulementACompleter ? aCompleter : products;
  const promos = overview?.promos || [];
  const agents = overview?.agents || [];

  const filteredOrders = orders.filter((o) => {
    if (orderFilter !== 'all' && o.status !== orderFilter) return false;
    if (orderSearch.trim()) {
      const q = orderSearch.toLowerCase();
      return (
        o.reference.toLowerCase().includes(q) ||
        o.customerName.toLowerCase().includes(q) ||
        o.customerPhone.toLowerCase().includes(q) ||
        (o.waveTransactionRef || '').toLowerCase().includes(q) ||
        o.neighborhood.toLowerCase().includes(q) ||
        o.cityZoneName.toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <div className="min-h-screen overflow-x-hidden bg-[#EAEDED] text-[#0F1111]">
      {/* Barre supérieure Seller Central distincte (#131921) */}
      <header className="sticky top-0 z-30 bg-[#131921] text-white border-b border-[#37475A]">
        <div className="mx-auto flex h-16 w-full max-w-7xl min-w-0 items-center justify-between gap-2 px-3 sm:gap-3 sm:px-6 lg:px-8">
          <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-3">
            <img
              src="/images/icon-512.png"
              alt="Pèrôkadô"
              className="w-10 h-10 rounded-lg object-contain shrink-0"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="shrink-0 text-sm sm:text-base font-extrabold tracking-tight">
                  pèrôkadô
                </span>
                <span className="hidden shrink-0 rounded bg-[#FF9900] px-2 py-0.5 text-[10px] font-extrabold uppercase text-[#131921] min-[420px]:inline-block">
                  Seller Central
                </span>
              </div>
              <span className="block truncate text-[11px] text-[#CCCCCC]">
                {authState.user?.name} ({isAdmin ? 'Administrateur' : 'Agent commandes'}) · Base :{' '}
                {authState.storage?.durable ? 'Neon PostgreSQL (En ligne)' : 'Locale (Démo)'}
              </span>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={loadOverview}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#232F3E] hover:bg-[#37475A] border border-white/15 text-xs font-semibold cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingData ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Actualiser</span>
            </button>
            <a
              href={storefrontUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="hidden md:inline-flex items-center gap-1 px-3 py-1.5 rounded bg-[#232F3E] hover:bg-[#37475A] border border-white/15 text-xs font-semibold"
            >
              Ouvrir la boutique ↗
            </a>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#CC0C39] hover:bg-[#A80A2E] text-xs font-bold cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">Déconnexion</span>
            </button>
          </div>
        </div>
      </header>

      {/* Alerte si base non durable */}
      {authState.storage && !authState.storage.durable && (
        <div className="bg-amber-100 border-b border-amber-300 text-amber-950 text-xs py-2.5 px-4 text-center font-medium">
          Mode base locale PGlite actif (développement). Sur Vercel, connectez <strong>Neon PostgreSQL</strong> via{' '}
          <code>DATABASE_URL</code> pour conserver durablement vos commandes et produits.
        </div>
      )}

      {/* Toast notification */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 px-4 py-3 rounded-2xl bg-[#0F443E] text-white text-xs sm:text-sm font-semibold shadow-xl">
          {toast}
        </div>
      )}

      <main className="mx-auto w-full max-w-7xl min-w-0 px-3 py-4 space-y-4 sm:px-6 sm:py-6 sm:space-y-6 lg:px-8">
        {/* Cartes KPI rapides */}
        <div className="grid grid-cols-2 gap-2.5 sm:gap-4 lg:grid-cols-4">
          <div className="min-w-0 rounded-2xl border border-[#E5DEC9] bg-white p-3 sm:p-4">
            <p className="text-[11px] font-semibold leading-snug text-stone-500 sm:text-xs">À confirmer (Nouvelles)</p>
            <p className="mt-1 break-words text-xl font-extrabold leading-tight text-[#D95D24] sm:text-2xl">
              {stats.pendingOrders ?? 0}
            </p>
          </div>
          <div className="min-w-0 rounded-2xl border border-[#E5DEC9] bg-white p-3 sm:p-4">
            <p className="text-[11px] font-semibold leading-snug text-stone-500 sm:text-xs">En cours / Livraison</p>
            <p className="mt-1 break-words text-xl font-extrabold leading-tight text-[#0F443E] sm:text-2xl">
              {stats.activeOrders ?? 0}
            </p>
          </div>
          <div className="min-w-0 rounded-2xl border border-[#E5DEC9] bg-white p-3 sm:p-4">
            <p className="text-[11px] font-semibold leading-snug text-stone-500 sm:text-xs">Ventes du jour (Daloa & alentours)</p>
            <p className="mt-1 break-words text-lg font-extrabold leading-tight text-[#0F443E] sm:text-2xl">
              {formatFcfa(stats.todayRevenue ?? 0)}
            </p>
          </div>
          <div className="min-w-0 rounded-2xl border border-[#E5DEC9] bg-white p-3 sm:p-4">
            <p className="text-[11px] font-semibold leading-snug text-stone-500 sm:text-xs">Chiffre d’affaires global</p>
            <p className="mt-1 break-words text-lg font-extrabold leading-tight text-emerald-700 sm:text-2xl">
              {formatFcfa(stats.grossRevenue ?? 0)}
            </p>
          </div>
        </div>

        {/* Navigation par onglets : Statistiques d'abord (page d'ouverture), puis Commandes, Catalogue… */}
        <nav
          aria-label="Sections de l'espace administrateur"
          className="-mx-3 flex gap-2 overflow-x-auto px-3 pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:mx-0 sm:px-0 lg:flex-wrap lg:overflow-visible"
        >
          {[
            { id: 'stats', label: 'Statistiques', icon: BarChart3, show: true },
            { id: 'orders', label: `Commandes (${orders.length})`, icon: Package, show: true },
            { id: 'products', label: `Catalogue (${products.length})`, icon: ShoppingBag, show: true },
            {
              id: 'reviews',
              label: `Avis (${reviews.filter((r) => r.status === 'pending').length})`,
              icon: Star,
              show: true,
            },
            {
              id: 'carts',
              label: `Paniers (${abandonments.filter((a) => a.status === 'open').length})`,
              icon: ShoppingCart,
              show: true,
            },
            {
              id: 'marketplace',
              label: `Marketplace${
                marketplace?.vendors?.some((v) => v.status === 'pending') ||
                marketplace?.overview?.products?.pendingModeration > 0
                  ? ` (${
                      marketplace.vendors.filter((v) => v.status === 'pending').length +
                      (marketplace.overview?.products?.pendingModeration || 0)
                    })`
                  : ''
              }`,
              icon: Store,
              show: isAdmin,
            },
            { id: 'visitors', label: 'Visiteurs', icon: Globe, show: isAdmin },
            { id: 'logins', label: 'Connexions', icon: LogIn, show: isAdmin },
            { id: 'promos', label: `Promos (${promos.length})`, icon: Tag, show: isAdmin },
            { id: 'agents', label: `Équipe (${agents.length})`, icon: Users, show: isAdmin },
            { id: 'settings', label: 'Paramètres', icon: Settings, show: isAdmin },
          ]
            .filter((t) => t.show)
            .map((t) => {
              const Icon = t.icon;
              const active = tab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  aria-current={active ? 'page' : undefined}
                  className={`inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-full px-3.5 py-2.5 text-xs font-bold transition cursor-pointer sm:px-4 sm:text-sm lg:shrink ${
                    active
                      ? 'bg-[#0F443E] text-white shadow-xs'
                      : 'bg-white text-stone-700 border border-[#E5DEC9] hover:bg-[#FAF7F0]'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{t.label}</span>
                </button>
              );
            })}
        </nav>

        {/* ONGLET 1 : COMMANDES */}
        {tab === 'orders' && (
          <section className="space-y-4">
            <div className="flex flex-col sm:flex-row gap-3 justify-between bg-white p-4 rounded-2xl border border-[#E5DEC9]">
              <div className="flex flex-wrap gap-1.5">
                {[
                  { id: 'all', label: 'Toutes' },
                  { id: 'pending', label: 'Nouvelles' },
                  { id: 'preparing', label: 'Préparation' },
                  { id: 'shipped', label: 'En route' },
                  { id: 'delivered', label: 'Livrées' },
                  { id: 'cancelled', label: 'Annulées' },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setOrderFilter(f.id)}
                    className={`px-3 py-1.5 rounded-full text-xs font-semibold cursor-pointer ${
                      orderFilter === f.id
                        ? 'bg-[#D95D24] text-white'
                        : 'bg-[#FAF7F0] text-stone-700 hover:bg-[#EFE9D8]'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
              <input
                type="search"
                value={orderSearch}
                onChange={(e) => setOrderSearch(e.target.value)}
                placeholder="Rechercher réf, client, tél, quartier…"
                className="px-3.5 py-1.5 rounded-xl bg-[#FAF7F0] border border-[#DED6C1] text-xs sm:text-sm sm:w-64"
              />
            </div>

            {filteredOrders.length === 0 ? (
              <div className="bg-white rounded-2xl p-10 text-center border border-[#E5DEC9] text-sm text-stone-500">
                Aucune commande dans cette vue pour le moment.
              </div>
            ) : (
              <div className="grid md:grid-cols-2 gap-4">
                {filteredOrders.map((order) => {
                  const st = ORDER_STATUS_LABELS[order.status] || ORDER_STATUS_LABELS.pending;
                  return (
                    <div
                      key={order.reference}
                      className="bg-white rounded-3xl p-5 border border-[#E5DEC9] shadow-2xs space-y-3 flex flex-col justify-between"
                    >
                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <span className="text-base font-extrabold text-[#0F443E]">
                            {order.reference}
                          </span>
                          <span className={`px-2.5 py-1 rounded-full text-xs font-bold ${st.badge}`}>
                            {st.label}
                          </span>
                        </div>

                        <div className="text-xs text-stone-600 space-y-1">
                          <p className="text-sm font-bold text-[#14231F]">
                            {order.customerName} ·{' '}
                            <a
                              href={`tel:${order.customerPhone}`}
                              className="text-[#D95D24] underline"
                            >
                              {order.customerPhone}
                            </a>
                          </p>
                          <p>
                            <strong>Zone :</strong> {order.cityZoneName}
                            {order.neighborhood ? ` — ${order.neighborhood}` : ''}
                            {order.addressDetails ? ` (${order.addressDetails})` : ''}
                          </p>
                          {order.mapsUrl && (
                            <p><a href={order.mapsUrl} target="_blank" rel="noopener noreferrer" className="font-semibold text-[#007185] underline">Voir la position du client sur Google Maps</a></p>
                          )}
                          <p>
                            <strong>Créneau :</strong> {order.deliverySlot} ·{' '}
                            <strong>Paiement :</strong>{' '}
                            <span className="font-bold text-[#007BB5]">
                              Mobile Money · {order.paymentMethod || 'paiement'}
                            </span>
                            {order.jekoTransactionId && (
                              <span className="ml-1 px-2 py-0.5 rounded-md bg-[#E8F7FE] text-[#053B54] font-bold">
                                Réf Mobile Money: {order.jekoTransactionId}
                              </span>
                            )}
                          </p>
                          {order.customerNote && (
                            <p className="bg-amber-50 text-amber-900 p-2 rounded-lg border border-amber-200">
                              <strong>Note client :</strong> {order.customerNote}
                            </p>
                          )}
                        </div>

                        <div className="bg-[#FAF7F0] rounded-2xl p-3 border border-[#EAE2CE] text-xs space-y-1">
                          {order.items.map((item, idx) => (
                            <div key={idx} className="flex justify-between">
                              <span>
                                {item.quantity}× {item.name}
                              </span>
                              <span className="font-semibold">{formatFcfa(item.lineTotal)}</span>
                            </div>
                          ))}
                          {order.discountAmount > 0 && (
                            <div className="flex justify-between text-emerald-700 font-semibold">
                              <span>Code {order.promoCode}</span>
                              <span>−{formatFcfa(order.discountAmount)}</span>
                            </div>
                          )}
                          <div className="flex justify-between text-stone-500">
                            <span>Livraison / Expédition (base)</span>
                            <span>{formatFcfa(order.deliveryFee)}</span>
                          </div>
                          <div className="flex justify-between pt-1 border-t border-[#E5DEC9] text-sm font-extrabold text-[#0F443E]">
                            <span>Total commande</span>
                            <span>{formatFcfa(order.total)}</span>
                          </div>
                        </div>
                      </div>

                      {/* Actions statut & contact */}
                      <div className="pt-2 border-t border-[#EFE9D8] flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap gap-1.5">
                          {order.status === 'pending' && (
                            <button
                              type="button"
                              onClick={() => handleOrderStatus(order.reference, 'preparing')}
                              className="px-3 py-1.5 rounded-full bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold cursor-pointer"
                            >
                              Valider le paiement & Préparer
                            </button>
                          )}
                          {order.status === 'preparing' && (
                            <button
                              type="button"
                              onClick={() => handleOrderStatus(order.reference, 'shipped')}
                              className="px-3 py-1.5 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
                            >
                              Expédier / En livraison
                            </button>
                          )}
                          {(order.status === 'preparing' || order.status === 'shipped') && (
                            <button
                              type="button"
                              onClick={() => handleOrderStatus(order.reference, 'delivered')}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Marquer Livrée</span>
                            </button>
                          )}
                          {(order.status === 'pending' ||
                            order.status === 'preparing' ||
                            order.status === 'shipped') && (
                            <button
                              type="button"
                              onClick={() => handleOrderStatus(order.reference, 'cancelled')}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 text-xs font-semibold cursor-pointer"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              <span>Annuler</span>
                            </button>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard?.writeText(buildOrderTrackingUrl(order));
                              showToast(`Lien de suivi QR (${order.reference}) copié !`);
                            }}
                            className="p-2 rounded-full bg-[#FAF7F0] hover:bg-[#EFE9D8] text-[#0F443E] cursor-pointer"
                            title="Copier le lien de suivi en direct (QR)"
                          >
                            <QrCode className="w-4 h-4" />
                          </button>
                          <a
                            href={`tel:${order.customerPhone}`}
                            className="p-2 rounded-full bg-[#FAF7F0] hover:bg-[#EFE9D8] text-[#0F443E]"
                            title="Appeler le client"
                          >
                            <Phone className="w-4 h-4" />
                          </a>
                          <a
                            href={buildCustomerWhatsappLink(order.customerPhone, order)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#1FAF5A] text-white text-xs font-bold"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                            <span>WhatsApp</span>
                          </a>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* ONGLET 2 : CATALOGUE PRODUITS */}
        {tab === 'products' && (
          <section className="space-y-4">
            <div className="flex items-center justify-between bg-white p-4 rounded-2xl border border-[#E5DEC9]">
              <div>
                <h2 className="text-base font-bold text-[#0F443E]">Gestion du Catalogue</h2>
                <p className="text-xs text-stone-600">
                  {isAdmin
                    ? 'Ajoutez tout type de produit, modifiez vos stocks, promotions et téléversez vos vraies photos.'
                    : 'Mode lecture seule (réservé à l’administrateur pour les modifications).'}
                </p>
                <p className="text-xs font-semibold text-[#0F443E] mt-1">
                  3 vues : {products.length - aCompleter.length}/{products.length} article{products.length > 1 ? 's' : ''}
                  {' '}— {aCompleter.length} à compléter
                </p>
                <button
                  type="button"
                  onClick={() => setSeulementACompleter((v) => !v)}
                  aria-pressed={seulementACompleter}
                  className={`mt-2 px-3 py-1.5 rounded-full text-xs font-bold border cursor-pointer ${
                    seulementACompleter
                      ? 'bg-[#D95D24] border-[#D95D24] text-white'
                      : 'bg-[#FAF7F0] border-[#E5DEC9] text-[#0F443E] hover:bg-[#EFE9D8]'
                  }`}
                >
                  {seulementACompleter
                    ? `Tout afficher (${products.length})`
                    : `Ne montrer que les ${aCompleter.length} articles à compléter`}
                </button>
              </div>
              {isAdmin && (
                <button
                  type="button"
                  onClick={openNewProductModal}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-[#D95D24] hover:bg-[#BF4E1B] text-white text-xs sm:text-sm font-bold cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Nouveau produit</span>
                </button>
              )}
            </div>

            {seulementACompleter && produitsAffiches.length === 0 && (
              <div className="bg-white rounded-2xl border border-[#E5DEC9] p-6 text-center">
                <p className="text-sm font-bold text-[#0F443E]">
                  Tous les {products.length} articles montrent au moins 3 vues.
                </p>
              </div>
            )}

            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {produitsAffiches.map((p) => (
                <div
                  key={p.id}
                  className={`bg-white rounded-3xl p-4 border border-[#E5DEC9] flex flex-col justify-between gap-3 ${
                    !p.active ? 'opacity-60' : ''
                  }`}
                >
                  <div className="flex gap-3.5">
                    <img
                      src={p.imageUrl}
                      alt={p.name}
                      className="w-20 h-24 rounded-2xl object-cover bg-[#FAF7F0] shrink-0 border border-[#EFE9D8]"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[10px] uppercase font-bold text-[#D95D24]">
                          {p.category} {!p.active ? '· MASQUÉ' : ''}
                        </span>
                        {inferHeavyShipping(p) && (
                          <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 text-[10px] font-bold">
                            Colis lourd (2 500 F / 5 000 F)
                          </span>
                        )}
                      </div>
                      <h3 className="text-sm font-bold text-[#14231F] line-clamp-2">{p.name}</h3>
                      <p className="text-base font-extrabold text-[#0F443E] mt-1">
                        {formatFcfa(p.price)}
                      </p>
                      <p
                        className={`text-xs font-semibold mt-0.5 ${
                          p.stock <= 3 ? 'text-red-600' : 'text-stone-600'
                        }`}
                      >
                        Stock : {p.stock} unité{p.stock > 1 ? 's' : ''}
                      </p>
                    </div>
                  </div>

                  {isAdmin && (
                    <div className="pt-2 border-t border-[#EFE9D8] space-y-2">
                      <p className="text-xs text-stone-600">
                        Vues affichées : {nbVues(p)}/3 · téléversées : {nbTeleversees(p)}/3
                        {nbVues(p) >= 3
                          ? ' ✓'
                          : ` — ${3 - nbVues(p)} vue${3 - nbVues(p) > 1 ? 's' : ''} à ajouter`}
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {[1, 2, 3].map((slot) => (
                          <div key={slot} className="flex items-center gap-1">
                            <label className="inline-flex items-center gap-1 px-2 py-1.5 rounded-full bg-[#FAF7F0] hover:bg-[#EFE9D8] text-xs font-semibold text-[#0F443E] cursor-pointer">
                              <Upload className="w-3 h-3" /> Photo {slot}{p.photoSlots?.[slot - 1] ? ' ✓' : ' +'}
                              <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden"
                                onChange={(e) => { handleUploadPhoto(p.id, e.target.files?.[0], slot); e.target.value = ''; }} />
                            </label>
                            {slot > 1 && p.uploadedPhotoSlots?.[slot - 1] && (
                              <button type="button" onClick={() => handleDeletePhoto(p.id, slot)} aria-label={`Retirer la photo ${slot} de ${p.name}`} className="text-red-700 p-1"><XCircle className="w-4 h-4" /></button>
                            )}
                          </div>
                        ))}
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button type="button" onClick={() => openEditProductModal(p)} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#0F443E] text-white text-xs font-semibold cursor-pointer">
                          <Edit3 className="w-3.5 h-3.5" /> Modifier
                        </button>
                        <button type="button" onClick={() => handleDeleteProduct(p)} className="p-1.5 rounded-full text-stone-400 hover:text-red-600 cursor-pointer" title="Supprimer">
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}

        {/* ONGLET 3 : CODES PROMO */}
        {tab === 'promos' && isAdmin && (
          <section className="grid lg:grid-cols-12 gap-6">
            <form
              onSubmit={handleCreatePromo}
              className="lg:col-span-5 bg-white p-5 rounded-3xl border border-[#E5DEC9] space-y-3 h-fit"
            >
              <h2 className="text-base font-bold text-[#0F443E]">Créer ou modifier un code promo</h2>
              <div>
                <label className="block text-xs font-bold mb-1">Code (ex: FETE15) *</label>
                <input
                  type="text"
                  required
                  value={promoForm.code}
                  onChange={(e) =>
                    setPromoForm({ ...promoForm, code: e.target.value.toUpperCase() })
                  }
                  placeholder="FETE15"
                  className="w-full px-3.5 py-2 rounded-xl bg-[#FAF7F0] border border-[#DED6C1] text-sm uppercase font-bold"
                />
              </div>
              {/* Une colonne sur mobile, deux dès sm */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold mb-1">Type de remise</label>
                  <select
                    value={promoForm.discountType}
                    onChange={(e) => setPromoForm({ ...promoForm, discountType: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-[#FAF7F0] border border-[#DED6C1] text-sm"
                  >
                    <option value="percent">Pourcentage (%)</option>
                    <option value="fixed">Montant fixe (FCFA)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Valeur *</label>
                  <input
                    type="number"
                    required
                    min={1}
                    value={promoForm.discountValue}
                    onChange={(e) => setPromoForm({ ...promoForm, discountValue: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-[#FAF7F0] border border-[#DED6C1] text-sm"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold mb-1">Achat min (FCFA)</label>
                  <input
                    type="number"
                    min={0}
                    value={promoForm.minSubtotal}
                    onChange={(e) => setPromoForm({ ...promoForm, minSubtotal: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-[#FAF7F0] border border-[#DED6C1] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Plafond remise (FCFA)</label>
                  <input
                    type="number"
                    min={0}
                    value={promoForm.maxDiscount}
                    onChange={(e) => setPromoForm({ ...promoForm, maxDiscount: e.target.value })}
                    placeholder="Illimité"
                    className="w-full px-3 py-2 rounded-xl bg-[#FAF7F0] border border-[#DED6C1] text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Description courte</label>
                <input
                  type="text"
                  value={promoForm.description}
                  onChange={(e) => setPromoForm({ ...promoForm, description: e.target.value })}
                  placeholder="Ex: Offre spéciale fête des mères"
                  className="w-full px-3.5 py-2 rounded-xl bg-[#FAF7F0] border border-[#DED6C1] text-sm"
                />
              </div>
              <button
                type="submit"
                className="w-full py-2.5 rounded-full bg-[#0F443E] text-white text-sm font-bold cursor-pointer"
              >
                Enregistrer le code promo
              </button>
            </form>

            <div className="lg:col-span-7 space-y-3">
              {promos.map((pr) => (
                <div
                  key={pr.code}
                  className="bg-white p-4 rounded-2xl border border-[#E5DEC9] flex items-center justify-between gap-3"
                >
                  <div>
                    <p className="text-base font-extrabold text-[#D95D24]">{pr.code}</p>
                    <p className="text-xs text-stone-600">
                      {pr.discountType === 'percent'
                        ? `-${pr.discountValue}%`
                        : `-${formatFcfa(pr.discountValue)}`}{' '}
                      · Min {formatFcfa(pr.minSubtotal)} · Utilisé {pr.usedCount} fois
                    </p>
                    {pr.description && (
                      <p className="text-xs text-stone-500 mt-0.5">{pr.description}</p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeletePromo(pr.code)}
                    className="p-2 text-stone-400 hover:text-red-600 cursor-pointer"
                    aria-label="Supprimer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* ONGLET 4 : ÉQUIPE & AGENTS */}
        {tab === 'agents' && isAdmin && (
          <section className="grid lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5 space-y-4">
              <form
                onSubmit={handleCreateAgent}
                className="bg-white p-5 rounded-3xl border border-[#E5DEC9] space-y-3"
              >
                <h2 className="text-base font-bold text-[#0F443E]">Ajouter un agent (vendeur / livreur)</h2>
                <p className="text-xs text-stone-600">
                  Chaque agent reçoit un code personnel <code>PKD-XXXX-XXXX</code> lui permettant
                  de traiter les commandes sans pouvoir modifier vos prix ni supprimer vos produits.
                </p>
                <div>
                  <label className="block text-xs font-bold mb-1">Nom de l’agent *</label>
                  <input
                    type="text"
                    required
                    value={agentForm.name}
                    onChange={(e) => setAgentForm({ ...agentForm, name: e.target.value })}
                    placeholder="Ex: Konan Marc (Livraison Daloa)"
                    className="w-full px-3.5 py-2 rounded-xl bg-[#FAF7F0] border border-[#DED6C1] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Téléphone</label>
                  <input
                    type="tel"
                    value={agentForm.phone}
                    onChange={(e) => setAgentForm({ ...agentForm, phone: e.target.value })}
                    placeholder="07 00 00 00 00"
                    className="w-full px-3.5 py-2 rounded-xl bg-[#FAF7F0] border border-[#DED6C1] text-sm"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full py-2.5 rounded-full bg-[#D95D24] text-white text-sm font-bold cursor-pointer"
                >
                  Générer le code d’accès
                </button>
              </form>

              {newAgentSecret && (
                <div className="bg-emerald-50 border-2 border-emerald-500 rounded-3xl p-5 space-y-2">
                  <p className="text-xs font-bold text-emerald-900 uppercase">
                    Code unique pour {newAgentSecret.name} (affiché une seule fois) :
                  </p>
                  <div className="flex items-center justify-between bg-white p-3 rounded-xl border border-emerald-200">
                    <code className="text-base font-extrabold text-[#0F443E]">
                      {newAgentSecret.plainCode}
                    </code>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(newAgentSecret.plainCode);
                        setCopiedCode(true);
                        setTimeout(() => setCopiedCode(false), 2000);
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-[#0F443E] text-white text-xs font-bold cursor-pointer"
                    >
                      {copiedCode ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedCode ? 'Copié' : 'Copier'}</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="lg:col-span-7 space-y-3">
              {agents.length === 0 ? (
                <div className="bg-white p-8 rounded-2xl border border-[#E5DEC9] text-center text-sm text-stone-500">
                  Aucun code agent créé pour le moment.
                </div>
              ) : (
                agents.map((ag) => (
                  <div
                    key={ag.id}
                    className="bg-white p-4 rounded-2xl border border-[#E5DEC9] flex items-center justify-between"
                  >
                    <div>
                      <p className="text-sm font-bold text-[#14231F]">
                        {ag.name}{' '}
                        <span
                          className={`ml-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            ag.active
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-stone-200 text-stone-600'
                          }`}
                        >
                          {ag.active ? 'Actif' : 'Révoqué'}
                        </span>
                      </p>
                      <p className="text-xs text-stone-500">
                        Code : <code>{ag.codePrefix}</code> {ag.phone ? `· ${ag.phone}` : ''}
                      </p>
                    </div>
                    {ag.active && (
                      <button
                        type="button"
                        onClick={() => handleRevokeAgent(ag)}
                        className="px-3 py-1.5 rounded-full bg-red-50 hover:bg-red-100 text-red-700 text-xs font-bold cursor-pointer"
                      >
                        Révoquer
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          </section>
        )}

        {/* ONGLET 5 : STATISTIQUES & JOURNAL */}
        {/* ONGLET AVIS : modération avant publication */}
        {tab === 'reviews' && (
          <section className="space-y-3">
            <div className="bg-white p-4 rounded-2xl border border-[#E5DEC9] text-xs text-stone-600">
              Aucune note n’est générée automatiquement : seuls les avis clients validés ici
              apparaissent sur la boutique, avec la mention « achat vérifié » lorsqu’une référence
              de commande correspond.
            </div>
            {reviews.length === 0 ? (
              <p className="text-sm text-stone-500 bg-white p-4 rounded-2xl border border-[#E5DEC9]">
                Aucun avis pour le moment.
              </p>
            ) : (
              <div className="space-y-2">
                {reviews.map((r) => (
                  <article
                    key={r.id}
                    className="bg-white p-4 rounded-2xl border border-[#E5DEC9] flex flex-col sm:flex-row sm:items-start gap-3"
                  >
                    <div className="flex-1 min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="flex text-[#FFA41C]">
                          {[1, 2, 3, 4, 5].map((n) => (
                            <Star
                              key={n}
                              className={`w-3.5 h-3.5 ${n <= r.rating ? 'fill-[#FFA41C] text-[#FFA41C]' : 'text-[#DDD]'}`}
                            />
                          ))}
                        </span>
                        <strong className="text-stone-800">{r.authorName}</strong>
                        <span className="text-stone-500">— {r.authorCity}</span>
                        {r.verifiedPurchase && (
                          <span className="text-emerald-700 font-bold">Achat vérifié</span>
                        )}
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            r.status === 'approved'
                              ? 'bg-emerald-100 text-emerald-800'
                              : r.status === 'rejected'
                                ? 'bg-rose-100 text-rose-700'
                                : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {r.status === 'approved' ? 'Publié' : r.status === 'rejected' ? 'Refusé' : 'En attente'}
                        </span>
                      </div>
                      <p className="text-[11px] text-stone-500 font-mono">{r.productId}</p>
                      {r.comment && <p className="text-sm text-stone-700">{r.comment}</p>}
                    </div>
                    <div className="flex gap-2 shrink-0">
                      {r.status !== 'approved' && (
                        <button
                          type="button"
                          onClick={() => handleModerateReview(r.id, 'approved')}
                          className="px-3 py-1.5 rounded-full bg-[#0F443E] text-white text-xs font-bold cursor-pointer"
                        >
                          Publier
                        </button>
                      )}
                      {r.status !== 'rejected' && (
                        <button
                          type="button"
                          onClick={() => handleModerateReview(r.id, 'rejected')}
                          className="px-3 py-1.5 rounded-full bg-stone-100 text-stone-700 text-xs font-bold cursor-pointer"
                        >
                          Refuser
                        </button>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        )}

        {/* ONGLET PANIERS ABANDONNÉS : relance WhatsApp en un clic */}
        {tab === 'carts' && (
          <section className="space-y-3">
            <div className="bg-white p-4 rounded-2xl border border-[#E5DEC9] text-xs text-stone-600">
              Un panier est enregistré dès qu’un client saisit son numéro au moment de commander et
              ne valide pas. Cliquez sur « Relancer sur WhatsApp » : le message part avec le détail
              du panier déjà rédigé.
            </div>
            {abandonments.length === 0 ? (
              <p className="text-sm text-stone-500 bg-white p-4 rounded-2xl border border-[#E5DEC9]">
                Aucun panier abandonné enregistré.
              </p>
            ) : (
              <div className="space-y-2">
                {abandonments.map((a) => (
                  <article key={a.id} className="bg-white p-4 rounded-2xl border border-[#E5DEC9] space-y-2">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <strong className="text-stone-800">{a.customerName || 'Client sans nom'}</strong>
                      <span className="font-mono text-stone-600">{a.customerPhone}</span>
                      <span className="font-bold text-[#0F443E]">{formatFcfa(a.subtotal)}</span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          a.status === 'open'
                            ? 'bg-amber-100 text-amber-800'
                            : a.status === 'reminded'
                              ? 'bg-sky-100 text-sky-800'
                              : a.status === 'converted'
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-stone-100 text-stone-600'
                        }`}
                      >
                        {a.status === 'open'
                          ? 'À relancer'
                          : a.status === 'reminded'
                            ? 'Relancé'
                            : a.status === 'converted'
                              ? 'Commande finalisée'
                              : 'Ignoré'}
                      </span>
                      <span className="text-stone-400">
                        {new Date(a.updatedAt || a.createdAt).toLocaleString('fr-FR')}
                      </span>
                    </div>
                    <ul className="text-[11px] text-stone-600 space-y-0.5">
                      {a.items.slice(0, 6).map((i, idx) => (
                        <li key={idx}>
                          • {i.quantity}× {i.name}
                        </li>
                      ))}
                    </ul>
                    <div className="flex flex-wrap gap-2">
                      <a
                        href={buildReminderUrl(a)}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => handleCartStatus(a.id, 'reminded')}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#25D366] text-white text-xs font-bold"
                      >
                        <MessageCircle className="w-3.5 h-3.5" /> Relancer sur WhatsApp
                      </a>
                      <button
                        type="button"
                        onClick={() => handleCartStatus(a.id, 'converted')}
                        className="px-3 py-1.5 rounded-full bg-stone-100 text-stone-700 text-xs font-bold cursor-pointer"
                      >
                        Marquer finalisé
                      </button>
                      <button
                        type="button"
                        onClick={() => handleCartStatus(a.id, 'ignored')}
                        className="px-3 py-1.5 rounded-full bg-stone-100 text-stone-700 text-xs font-bold cursor-pointer"
                      >
                        Ignorer
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        )}

        {/* ONGLET MARKETPLACE : boutiques partenaires, modération, commission */}
        {tab === 'marketplace' && (
          <section className="space-y-4">
            {(() => {
              const ov = marketplace?.overview;
              const vendors = marketplace?.vendors || [];
              const vendorProducts = marketplace?.vendorProducts || [];
              const payouts = marketplace?.payouts || [];
              const pendingVendors = vendors.filter((v) => v.status === 'pending');
              const pendingProducts = vendorProducts.filter((p) => p.vendorStatus !== 'approved');
              const duePayouts = payouts.filter((p) => p.status === 'due');
              const pendingPayouts = payouts.filter((p) => p.status === 'pending');

              return (
                <>
                  {/* Indicateurs */}
                  <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    {[
                      {
                        label: 'Boutiques partenaires',
                        value: `${ov?.vendors?.active ?? 0} actives`,
                        hint: `${ov?.vendors?.pending ?? 0} en attente · ${ov?.vendors?.suspended ?? 0} suspendues`,
                      },
                      {
                        label: 'Articles partenaires',
                        value: `${ov?.products?.live ?? 0} en ligne`,
                        hint: `${ov?.products?.pendingModeration ?? 0} à modérer`,
                      },
                      {
                        label: 'Commission gagnée (10 % ajoutés)',
                        value: formatFcfa(ov?.money?.commissionEarned ?? 0),
                        hint: `ajoutée au prix des vendeurs · ${formatFcfa(ov?.money?.grossAmount ?? 0)} encaissés`,
                      },
                      {
                        label: 'À reverser aux vendeurs',
                        value: formatFcfa(ov?.money?.dueToVendors ?? 0),
                        hint: `déjà payé : ${formatFcfa(ov?.money?.paidToVendors ?? 0)}`,
                      },
                    ].map((k) => (
                      <div key={k.label} className="bg-white rounded-2xl border border-[#E5DEC9] p-4">
                        <p className="text-[11px] font-bold uppercase tracking-wide text-stone-500">{k.label}</p>
                        <p className="text-xl font-extrabold mt-1">{k.value}</p>
                        <p className="text-[11px] text-stone-500 mt-0.5">{k.hint}</p>
                      </div>
                    ))}
                  </div>

                  {/* Boutiques en attente de validation */}
                  {pendingVendors.length > 0 && (
                    <div className="bg-white rounded-2xl border-2 border-amber-300 p-4">
                      <h3 className="font-extrabold text-sm flex items-center gap-2 text-amber-900">
                        <AlertTriangle className="w-4 h-4" /> {pendingVendors.length} boutique(s) à valider
                      </h3>
                      <p className="text-xs text-stone-600 mt-1">
                        Tant qu’une boutique n’est pas activée, ses articles restent invisibles sur le site.
                      </p>
                      <div className="mt-3 space-y-2">
                        {pendingVendors.map((v) => (
                          <div key={v.id} className="flex flex-wrap items-center gap-3 p-3 rounded-xl bg-amber-50 border border-amber-200">
                            <div className="min-w-0 flex-1">
                              <p className="font-bold text-sm">{v.shopName}</p>
                              <p className="text-[11px] text-stone-600">
                                {v.ownerName} · {v.phone} · {v.city} · {v.productsCount} article(s) préparé(s)
                              </p>
                              {v.description && <p className="text-[11px] text-stone-600 mt-0.5 italic">{v.description}</p>}
                            </div>
                            <button
                              type="button"
                              disabled={mkBusyId === v.id}
                              onClick={() => handleVendorStatus(v, 'active')}
                              className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5 inline mr-1" /> Valider la boutique
                            </button>
                            <button
                              type="button"
                              disabled={mkBusyId === v.id}
                              onClick={() => handleVendorStatus(v, 'suspended')}
                              className="px-3 py-1.5 rounded-lg border border-red-300 text-red-700 text-xs font-bold hover:bg-red-50 disabled:opacity-50 cursor-pointer"
                            >
                              Refuser
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Articles partenaires à modérer */}
                  {pendingProducts.length > 0 && (
                    <div className="bg-white rounded-2xl border border-[#E5DEC9] p-4">
                      <h3 className="font-extrabold text-sm">Articles partenaires à modérer ({pendingProducts.length})</h3>
                      <div className="mt-3 space-y-2">
                        {pendingProducts.map((p) => (
                          <div key={p.id} className="flex flex-wrap items-center gap-3 p-2.5 rounded-xl border border-[#E5DEC9]">
                            <img src={p.imageUrl} alt="" className="w-12 h-12 rounded-lg object-cover bg-stone-100 shrink-0" />
                            <div className="min-w-0 flex-1">
                              <p className="font-bold text-sm truncate">{p.name}</p>
                              <p className="text-[11px] text-stone-600">
                                {p.vendor?.shopName} · {formatFcfa(p.price)} · stock {p.stock} · statut {p.vendorStatus}
                              </p>
                            </div>
                            <button
                              type="button"
                              disabled={mkBusyId === p.id}
                              onClick={() => handleModerateVendorProduct(p, 'approved')}
                              className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                            >
                              Publier
                            </button>
                            <button
                              type="button"
                              disabled={mkBusyId === p.id}
                              onClick={() => handleModerateVendorProduct(p, 'rejected')}
                              className="px-3 py-1.5 rounded-lg border border-red-300 text-red-700 text-xs font-bold hover:bg-red-50 disabled:opacity-50 cursor-pointer"
                            >
                              Retirer
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Toutes les boutiques */}
                  <div className="bg-white rounded-2xl border border-[#E5DEC9] p-4">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-extrabold text-sm">Boutiques partenaires ({vendors.length})</h3>
                      <button
                        type="button"
                        onClick={loadMarketplace}
                        className="ml-auto px-3 py-1.5 rounded-lg border border-[#E5DEC9] text-xs font-bold hover:bg-[#FAF7F0] cursor-pointer"
                      >
                        <RefreshCw className="w-3.5 h-3.5 inline mr-1" /> Actualiser
                      </button>
                    </div>

                    {vendors.length === 0 ? (
                      <p className="text-xs text-stone-500 mt-3">
                        Aucun commerçant inscrit pour l’instant. Le bouton « Espace vendeur » est visible en haut à
                        droite du site, avant le panier : partagez-le pour recruter vos premiers vendeurs.
                      </p>
                    ) : (
                      <div className="mt-3 overflow-x-auto">
                        <table className="w-full text-xs">
                          <thead>
                            <tr className="text-left text-stone-500 border-b border-[#E5DEC9]">
                              <th className="py-2 pr-3 font-bold">Boutique</th>
                              <th className="py-2 pr-3 font-bold">Contact</th>
                              <th className="py-2 pr-3 font-bold text-right">Articles</th>
                              <th className="py-2 pr-3 font-bold text-right">Vendu</th>
                              <th className="py-2 pr-3 font-bold text-right">Commission</th>
                              <th className="py-2 pr-3 font-bold text-right">À reverser</th>
                              <th className="py-2 font-bold">Actions</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#F0EBDD]">
                            {vendors.map((v) => (
                              <tr key={v.id}>
                                <td className="py-2 pr-3">
                                  <p className="font-bold">{v.shopName}</p>
                                  <p className="text-[11px] text-stone-500">
                                    {v.city} ·{' '}
                                    <span
                                      className={
                                        v.status === 'active'
                                          ? 'text-emerald-700 font-bold'
                                          : v.status === 'pending'
                                            ? 'text-amber-700 font-bold'
                                            : 'text-red-700 font-bold'
                                      }
                                    >
                                      {v.status === 'active' ? 'active' : v.status === 'pending' ? 'en attente' : 'suspendue'}
                                    </span>
                                  </p>
                                  <a
                                    href={`/boutique/${v.slug}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="text-[11px] text-[#0F443E] hover:underline"
                                  >
                                    /boutique/{v.slug}
                                  </a>
                                </td>
                                <td className="py-2 pr-3">
                                  <p>{v.ownerName}</p>
                                  <p className="text-[11px] text-stone-500">{v.phone}</p>
                                  <p className="text-[11px] text-stone-500">Reversement : {v.payoutPhone || '—'}</p>
                                </td>
                                <td className="py-2 pr-3 text-right">
                                  {v.productsLive}/{v.productsCount}
                                </td>
                                <td className="py-2 pr-3 text-right font-semibold">{formatFcfa(v.grossTotal)}</td>
                                <td className="py-2 pr-3 text-right">
                                  <input
                                    type="number"
                                    min="0"
                                    max="50"
                                    step="0.5"
                                    defaultValue={v.commissionPercent}
                                    onBlur={(e) => {
                                      const next = Number(e.target.value);
                                      if (Number.isFinite(next) && next !== v.commissionPercent) {
                                        handleVendorStatus(v, v.status, next);
                                      }
                                    }}
                                    className="w-16 px-1.5 py-1 rounded border border-[#E5DEC9] text-right"
                                  />
                                  <span className="text-[11px] text-stone-500"> %</span>
                                  <p className="text-[11px] text-stone-500">
                                    {formatFcfa(v.commissionTotal)} perçus · ajoutés au prix du vendeur
                                  </p>
                                </td>
                                <td className="py-2 pr-3 text-right font-bold text-emerald-700">
                                  {formatFcfa(v.balanceDue)}
                                </td>
                                <td className="py-2">
                                  <div className="flex flex-wrap gap-1.5">
                                    {v.status !== 'active' ? (
                                      <button
                                        type="button"
                                        disabled={mkBusyId === v.id}
                                        onClick={() => handleVendorStatus(v, 'active')}
                                        className="px-2 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-bold hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                                      >
                                        Activer
                                      </button>
                                    ) : (
                                      <button
                                        type="button"
                                        disabled={mkBusyId === v.id}
                                        onClick={() => handleVendorStatus(v, 'suspended')}
                                        className="px-2 py-1 rounded-lg border border-red-300 text-red-700 text-[11px] font-bold hover:bg-red-50 disabled:opacity-50 cursor-pointer"
                                      >
                                        Suspendre
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      disabled={mkBusyId === v.id}
                                      onClick={() => handleSettleVendor(v)}
                                      className="px-2 py-1 rounded-lg border border-[#E5DEC9] text-[11px] font-bold hover:bg-[#FAF7F0] disabled:opacity-50 cursor-pointer"
                                    >
                                      Marquer payé
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>

                  {/* Reversements à valider : argent reçu + colis reçu */}
                  <div className="bg-white rounded-2xl border border-[#E5DEC9] p-4">
                    <h3 className="font-extrabold text-sm">
                      À valider ({pendingPayouts.length}) — {formatFcfa(
                        pendingPayouts.reduce((sum, p) => sum + p.vendorAmount, 0)
                      )}
                    </h3>
                    <p className="text-xs text-stone-600 mt-1">
                      Cochez les deux conditions : le paiement client Mobile Money est reçu par Pèrokadô
                      <strong> ET</strong> le colis du partenaire est reçu (dépôt sous 12 heures après la
                      commande). Le reversement devient alors exigible et peut être envoyé au vendeur.
                    </p>
                    {pendingPayouts.length === 0 ? (
                      <p className="text-xs text-stone-500 mt-3">Aucun reversement en attente de validation.</p>
                    ) : (
                      <div className="mt-3 overflow-x-auto">
                        <table className="w-full text-xs">
                          <thead>
                            <tr className="text-left text-stone-500 border-b border-[#E5DEC9]">
                              <th className="py-2 pr-3 font-bold">Boutique</th>
                              <th className="py-2 pr-3 font-bold">Commande</th>
                              <th className="py-2 pr-3 font-bold">Article</th>
                              <th className="py-2 pr-3 font-bold text-right">Payé par le client</th>
                              <th className="py-2 pr-3 font-bold text-right">Part Pèrokadô</th>
                              <th className="py-2 pr-3 font-bold text-right">Au vendeur</th>
                              <th className="py-2 pr-3 font-bold">Argent reçu</th>
                              <th className="py-2 pr-3 font-bold">Colis reçu</th>
                              <th className="py-2 font-bold">Wave du vendeur</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#F0EBDD]">
                            {pendingPayouts.map((p) => (
                              <tr key={p.id}>
                                <td className="py-2 pr-3 font-bold">{p.vendorShopName}</td>
                                <td className="py-2 pr-3">{p.orderReference}</td>
                                <td className="py-2 pr-3">{p.quantity}× {p.productName}</td>
                                <td className="py-2 pr-3 text-right">{formatFcfa(p.grossAmount)}</td>
                                <td className="py-2 pr-3 text-right text-[#B12704]">{formatFcfa(p.commissionAmount)}</td>
                                <td className="py-2 pr-3 text-right font-bold text-emerald-700">{formatFcfa(p.vendorAmount)}</td>
                                <td className="py-2 pr-3">
                                  <label className="inline-flex items-center gap-1 cursor-pointer font-semibold">
                                    <input
                                      type="checkbox"
                                      className="w-4 h-4 accent-[#0F443E]"
                                      checked={Boolean(p.moneyReceived)}
                                      disabled={mkBusyId === `cond-${p.id}`}
                                      onChange={(e) => handlePayoutCondition(p, 'moneyReceived', e.target.checked)}
                                    />
                                    {p.moneyReceived ? 'Reçu' : 'Non'}
                                  </label>
                                </td>
                                <td className="py-2 pr-3">
                                  <label className="inline-flex items-center gap-1 cursor-pointer font-semibold">
                                    <input
                                      type="checkbox"
                                      className="w-4 h-4 accent-[#0F443E]"
                                      checked={Boolean(p.parcelReceived)}
                                      disabled={mkBusyId === `cond-${p.id}`}
                                      onChange={(e) => handlePayoutCondition(p, 'parcelReceived', e.target.checked)}
                                    />
                                    {p.parcelReceived ? 'Reçu' : 'Non'}
                                  </label>
                                </td>
                                <td className="py-2 font-mono">{p.payoutPhone || '—'}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>

                  {/* Reversements validés, à envoyer par Wave */}
                  <div className="bg-white rounded-2xl border border-[#E5DEC9] p-4">
                    <h3 className="font-extrabold text-sm">
                      Validés, à envoyer ({duePayouts.length}) — {formatFcfa(
                        duePayouts.reduce((s, p) => s + p.vendorAmount, 0)
                      )}
                    </h3>
                    <p className="text-xs text-stone-600 mt-1">
                      Ces reversements ont leurs deux conditions validées (argent reçu + colis reçu).
                      Envoyez le montant par Wave au numéro indiqué, puis cliquez sur « Payé ».
                    </p>
                    {duePayouts.length === 0 ? (
                      <p className="text-xs text-stone-500 mt-3">Aucun reversement à régler pour le moment.</p>
                    ) : (
                      <div className="mt-3 overflow-x-auto">
                        <table className="w-full text-xs">
                          <thead>
                            <tr className="text-left text-stone-500 border-b border-[#E5DEC9]">
                              <th className="py-2 pr-3 font-bold">Boutique</th>
                              <th className="py-2 pr-3 font-bold">Commande</th>
                              <th className="py-2 pr-3 font-bold">Article</th>
                              <th className="py-2 pr-3 font-bold text-right">Vendu</th>
                              <th className="py-2 pr-3 font-bold text-right">Commission</th>
                              <th className="py-2 pr-3 font-bold text-right">À reverser</th>
                              <th className="py-2 pr-3 font-bold">Wave du vendeur</th>
                              <th className="py-2 font-bold">Action</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#F0EBDD]">
                            {duePayouts.map((p) => (
                              <tr key={p.id}>
                                <td className="py-2 pr-3 font-bold">{p.vendorShopName}</td>
                                <td className="py-2 pr-3">{p.orderReference}</td>
                                <td className="py-2 pr-3">{p.quantity}× {p.productName}</td>
                                <td className="py-2 pr-3 text-right">{formatFcfa(p.grossAmount)}</td>
                                <td className="py-2 pr-3 text-right text-[#B12704]">{formatFcfa(p.commissionAmount)}</td>
                                <td className="py-2 pr-3 text-right font-bold text-emerald-700">{formatFcfa(p.vendorAmount)}</td>
                                <td className="py-2 pr-3 font-mono">{p.payoutPhone || '—'}</td>
                                <td className="py-2">
                                  <button
                                    type="button"
                                    disabled={mkBusyId === `pay-${p.id}`}
                                    onClick={() => handlePayoutStatus(p, 'paid')}
                                    className="px-2 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-bold hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                                  >
                                    Payé
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </>
              );
            })()}
          </section>
        )}

        {/* ONGLET : VISITEURS — journal des visites (IP + téléphone) */}
        {tab === 'visitors' && (
          <section className="space-y-4">
            <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4">
              {[
                { label: 'Visites (24 h)', value: visitors?.stats?.today ?? '—' },
                { label: 'IP uniques (24 h)', value: visitors?.stats?.uniqueIpsToday ?? '—' },
                { label: 'Clients connectés (24 h)', value: visitors?.stats?.connectedToday ?? '—' },
                { label: 'Total journalisé', value: visitors?.stats?.total ?? '—' },
              ].map((card) => (
                <div key={card.label} className="min-w-0 rounded-2xl border border-[#E5DEC9] bg-white p-3 break-words sm:p-4">
                  <p className="text-[11px] font-bold text-stone-500 uppercase tracking-wide">
                    {card.label}
                  </p>
                  <p className="text-2xl font-extrabold text-[#0F443E] mt-1">{card.value}</p>
                </div>
              ))}
            </div>

            <div className="flex flex-col sm:flex-row gap-3 justify-between items-stretch sm:items-center bg-white p-4 rounded-2xl border border-[#E5DEC9]">
              <p className="text-xs text-stone-500 max-w-xl">
                Une ligne par page consultée · IP relevée côté serveur · téléphone
                affiché lorsque le client est connecté · rétention 90 jours.
              </p>
              <div className="flex gap-2">
                <input
                  type="search"
                  value={visitorSearch}
                  onChange={(e) => setVisitorSearch(e.target.value)}
                  placeholder="Filtrer par IP, téléphone ou page…"
                  className="flex-1 sm:w-64 px-3.5 py-1.5 rounded-xl bg-[#FAF7F0] border border-[#DED6C1] text-xs sm:text-sm"
                />
                <button
                  type="button"
                  onClick={loadVisitors}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#0F443E] text-white text-xs font-bold hover:bg-[#145C52] cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Actualiser
                </button>
              </div>
            </div>

            {!visitors ? (
              <div className="bg-white rounded-2xl p-10 text-center border border-[#E5DEC9] text-sm text-stone-500">
                Chargement des visites…
              </div>
            ) : visitorRows.length === 0 ? (
              <div className="bg-white rounded-2xl p-10 text-center border border-[#E5DEC9] text-sm text-stone-500">
                {visitorSearch.trim()
                  ? 'Aucune visite ne correspond à ce filtre.'
                  : 'Aucune visite enregistrée pour le moment. Les visites du site apparaîtront ici dès la première page consultée.'}
              </div>
            ) : (
              <div className="bg-white rounded-2xl border border-[#E5DEC9] overflow-x-auto">
                <table className="w-full text-xs min-w-[680px]">
                  <thead>
                    <tr className="text-left text-stone-500 border-b border-[#EFE9D8]">
                      <th className="px-4 py-3 font-bold">Heure</th>
                      <th className="px-4 py-3 font-bold">IP</th>
                      <th className="px-4 py-3 font-bold">Téléphone</th>
                      <th className="px-4 py-3 font-bold">Page</th>
                      <th className="px-4 py-3 font-bold">Appareil</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visitorRows.map((ev) => (
                      <tr
                        key={ev.id}
                        className="border-b border-[#F5F1E7] last:border-0 hover:bg-[#FAF7F0]"
                      >
                        <td className="px-4 py-2.5 whitespace-nowrap text-stone-600">
                          {new Date(ev.createdAt).toLocaleString('fr-FR', {
                            day: '2-digit',
                            month: '2-digit',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </td>
                        <td className="px-4 py-2.5 font-mono text-[#14231F] whitespace-nowrap">
                          {ev.ip || '—'}
                        </td>
                        <td className="px-4 py-2.5 whitespace-nowrap">
                          {ev.phone ? (
                            <a
                              href={`tel:${ev.phone}`}
                              className="font-bold text-[#D95D24] underline"
                            >
                              {ev.phone}
                            </a>
                          ) : (
                            <span className="text-stone-400">Visiteur anonyme</span>
                          )}
                        </td>
                        <td
                          className="px-4 py-2.5 text-stone-600 max-w-[200px] truncate"
                          title={ev.path}
                        >
                          {ev.path}
                        </td>
                        <td
                          className="px-4 py-2.5 text-stone-500 max-w-[220px] truncate"
                          title={ev.userAgent}
                        >
                          {ev.userAgent || '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}

        {/* ONGLET : CONNEXIONS — téléphone, heure, durée et produits vus */}
        {tab === 'logins' && (
          <section className="space-y-4">
            <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4">
              {[
                { label: 'Connexions (24 h)', value: logins?.stats?.today ?? '—' },
                { label: 'En ligne (< 10 min)', value: logins?.stats?.online ?? '—' },
                {
                  label: 'Téléphones uniques (24 h)',
                  value: logins?.stats?.uniquePhonesToday ?? '—',
                },
                { label: 'Total connexions', value: logins?.stats?.total ?? '—' },
              ].map((card) => (
                <div key={card.label} className="min-w-0 rounded-2xl border border-[#E5DEC9] bg-white p-3 break-words sm:p-4">
                  <p className="text-[11px] font-bold text-stone-500 uppercase tracking-wide">
                    {card.label}
                  </p>
                  <p className="text-2xl font-extrabold text-[#0F443E] mt-1">{card.value}</p>
                </div>
              ))}
            </div>

            <div className="flex flex-col sm:flex-row gap-3 justify-between items-stretch sm:items-center bg-white p-4 rounded-2xl border border-[#E5DEC9]">
              <p className="text-xs text-stone-500 max-w-xl">
                Une ligne par connexion (inscription, mot de passe ou Google) ·
                durée = arrivée jusqu’à la dernière page visitée ou déconnexion ·
                produits consultés pendant la session.
              </p>
              <div className="flex gap-2">
                <input
                  type="search"
                  value={loginSearch}
                  onChange={(e) => setLoginSearch(e.target.value)}
                  placeholder="Filtrer par téléphone ou IP…"
                  className="flex-1 sm:w-64 px-3.5 py-1.5 rounded-xl bg-[#FAF7F0] border border-[#DED6C1] text-xs sm:text-sm"
                />
                <button
                  type="button"
                  onClick={loadLogins}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#0F443E] text-white text-xs font-bold hover:bg-[#145C52] cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Actualiser
                </button>
              </div>
            </div>

            {!logins ? (
              <div className="bg-white rounded-2xl p-10 text-center border border-[#E5DEC9] text-sm text-stone-500">
                Chargement des connexions…
              </div>
            ) : loginRows.length === 0 ? (
              <div className="bg-white rounded-2xl p-10 text-center border border-[#E5DEC9] text-sm text-stone-500">
                {loginSearch.trim()
                  ? 'Aucune connexion ne correspond à ce filtre.'
                  : 'Aucune connexion enregistrée pour le moment. Les connexions des clients apparaîtront ici dès la première inscription ou connexion.'}
              </div>
            ) : (
              <div className="bg-white rounded-2xl border border-[#E5DEC9] overflow-x-auto">
                <table className="w-full text-xs min-w-[760px]">
                  <thead>
                    <tr className="text-left text-stone-500 border-b border-[#EFE9D8]">
                      <th className="px-4 py-3 font-bold">Téléphone</th>
                      <th className="px-4 py-3 font-bold">Connexion</th>
                      <th className="px-4 py-3 font-bold">Durée</th>
                      <th className="px-4 py-3 font-bold">Statut</th>
                      <th className="px-4 py-3 font-bold">IP</th>
                      <th className="px-4 py-3 font-bold">Produits vus</th>
                    </tr>
                  </thead>
                  <tbody>
                    {loginRows.map((session) => {
                      const status = sessionStatus(session);
                      return (
                        <tr
                          key={session.id}
                          className="border-b border-[#F5F1E7] last:border-0 hover:bg-[#FAF7F0]"
                        >
                          <td className="px-4 py-2.5 whitespace-nowrap">
                            {session.phone ? (
                              <a
                                href={`tel:${session.phone}`}
                                className="font-bold text-[#D95D24] underline"
                              >
                                {session.phone}
                              </a>
                            ) : (
                              <span className="text-stone-400">—</span>
                            )}
                          </td>
                          <td className="px-4 py-2.5 whitespace-nowrap text-stone-600">
                            {new Date(session.loggedInAt).toLocaleString('fr-FR', {
                              day: '2-digit',
                              month: '2-digit',
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </td>
                          <td className="px-4 py-2.5 whitespace-nowrap font-semibold text-[#14231F]">
                            {formatSessionDuration(
                              session.loggedInAt,
                              session.loggedOutAt || session.lastSeenAt
                            )}
                          </td>
                          <td className="px-4 py-2.5 whitespace-nowrap">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${status.cls}`}
                            >
                              {status.label}
                            </span>
                          </td>
                          <td className="px-4 py-2.5 font-mono text-stone-600 whitespace-nowrap">
                            {session.ip || '—'}
                          </td>
                          <td
                            className="px-4 py-2.5 text-stone-600 max-w-[260px] truncate"
                            title={
                              session.products.length > 0
                                ? session.products.map((p) => p.name).join(' · ')
                                : ''
                            }
                          >
                            {session.products.length === 0 ? (
                              <span className="text-stone-400">Aucun produit</span>
                            ) : (
                              <>
                                <span className="font-semibold text-[#0F443E]">
                                  {session.products.length} produit
                                  {session.products.length > 1 ? 's' : ''}
                                </span>
                                {' — '}
                                {session.products.map((p) => p.name).join(' · ')}
                              </>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}

        {tab === 'stats' && (
          <section className="grid grid-cols-1 gap-4 sm:gap-6 lg:grid-cols-2">
            <StatsDashboard orders={orders} products={products} stats={stats} />
            {isAdmin && security && (
              <div className="lg:col-span-2 bg-white p-5 rounded-3xl border border-[#E5DEC9] space-y-3">
                <h2 className="text-base font-bold text-[#0F443E] flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4" /> Sécurité & configuration du serveur
                </h2>
                {(security.posture?.warnings || []).length === 0 ? (
                  <p className="text-xs font-semibold text-emerald-700">
                    ✓ Aucune faiblesse de configuration détectée : clé de session dédiée et mot de passe
                    administrateur robustes.
                  </p>
                ) : (
                  <ul className="space-y-2">
                    {security.posture.warnings.map((warning) => (
                      <li
                        key={warning}
                        className="text-xs p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 flex items-start gap-2"
                      >
                        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                        <span>{warning}</span>
                      </li>
                    ))}
                  </ul>
                )}
                <div className="grid sm:grid-cols-3 gap-2 text-xs">
                  <div className="p-2.5 rounded-xl bg-[#FAF7F0] border border-[#EAE2CE]">
                    <p className="text-stone-500 font-semibold">Clé de session</p>
                    <p className="font-bold text-[#0F443E] mt-0.5">
                      {security.posture?.sessionSecret === 'dedicated'
                        ? 'Dédiée ✓'
                        : security.posture?.sessionSecret === 'weak'
                          ? 'Trop courte ⚠'
                          : security.posture?.sessionSecret === 'missing'
                            ? 'Absente ✗'
                            : 'Dérivée du mot de passe ⚠'}
                    </p>
                  </div>
                  <div className="p-2.5 rounded-xl bg-[#FAF7F0] border border-[#EAE2CE]">
                    <p className="text-stone-500 font-semibold">Mot de passe admin</p>
                    <p className="font-bold text-[#0F443E] mt-0.5">
                      {security.posture?.adminPassword === 'strong'
                        ? 'Robuste ✓'
                        : security.posture?.adminPassword === 'weak'
                          ? 'Trop court ⚠'
                          : 'Absent ✗'}
                    </p>
                  </div>
                  <div className="p-2.5 rounded-xl bg-[#FAF7F0] border border-[#EAE2CE]">
                    <p className="text-stone-500 font-semibold">Durée de session</p>
                    <p className="font-bold text-[#0F443E] mt-0.5">
                      {security.posture?.sessionTtlHours ?? 12} h
                    </p>
                  </div>
                </div>
                <p className="text-[11px] text-stone-500">
                  Les connexions (réussies et échouées) sont journalisées plus bas. En cas d’échecs
                  répétés inattendus, changez le mot de passe administrateur et révoquez les codes
                  agents depuis l’onglet « Équipe & Codes ».
                </p>
              </div>
            )}
            <div className="bg-white p-5 rounded-3xl border border-[#E5DEC9] space-y-4">
              <h2 className="text-base font-bold text-[#0F443E]">
                Ventes par ville / zone (Daloa & alentours)
              </h2>
              {(stats.salesByZone || []).length === 0 ? (
                <p className="text-xs text-stone-500">Aucune vente enregistrée pour l’instant.</p>
              ) : (
                <div className="space-y-2.5">
                  {stats.salesByZone.map((z) => (
                    <div
                      key={z.zone}
                      className="flex items-center justify-between p-3 rounded-xl bg-[#FAF7F0] text-xs sm:text-sm"
                    >
                      <span className="font-bold text-[#14231F]">{z.zone}</span>
                      <span className="text-[#0F443E] font-extrabold">
                        {z.ordersCount} cmd · {formatFcfa(z.revenue)}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              <h3 className="text-sm font-bold text-[#D95D24] pt-2">Alertes de stock faible (≤ 5)</h3>
              {(stats.lowStockProducts || []).length === 0 ? (
                <p className="text-xs text-emerald-700 font-medium">
                  ✓ Tous vos produits actifs ont un stock confortable.
                </p>
              ) : (
                <div className="space-y-2">
                  {stats.lowStockProducts.map((lp) => (
                    <div
                      key={lp.id}
                      className="flex justify-between text-xs p-2.5 rounded-xl bg-amber-50 border border-amber-200"
                    >
                      <span className="font-semibold">{lp.name}</span>
                      <span className="font-bold text-red-700">{lp.stock} restant(s)</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-white p-5 rounded-3xl border border-[#E5DEC9] space-y-3">
              <h2 className="text-base font-bold text-[#0F443E]">Journal de sécurité & activité</h2>
              <div className="space-y-2 max-h-96 overflow-y-auto">
                {(stats.recentLogs || []).map((log) => (
                  <div
                    key={log.id}
                    className="text-xs p-2.5 rounded-xl bg-[#FAF7F0] border border-[#EAE2CE] flex justify-between gap-2"
                  >
                    <div>
                      <span className="font-bold text-[#0F443E]">{log.actor}</span> →{' '}
                      <code className="text-[#D95D24]">{log.action}</code>{' '}
                      {log.target && <span className="text-stone-600">({log.target})</span>}
                    </div>
                    <span className="text-[11px] text-stone-400 shrink-0">
                      {new Date(log.created_at).toLocaleString('fr-FR')}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* ONGLET 6 : PARAMÈTRES & ZONES */}
        {tab === 'settings' && isAdmin && settingsForm && (
          <form
            onSubmit={handleSaveSettings}
            className="w-full min-w-0 max-w-3xl space-y-5 rounded-3xl border border-[#E5DEC9] bg-white p-4 sm:p-6"
          >
            <h2 className="text-lg font-bold text-[#0F443E]">
              Paramètres de la boutique & Livraison Daloa
            </h2>

            {/* Diagnostic du espace de paiement sécurisé & webhook */}
            {overview?.paymentIntegration && (
              <div className="p-4 rounded-2xl bg-[#EBF8FF] border border-[#B3E5FC] space-y-2.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-extrabold text-[#053B54] text-sm">Paiement sécurisé — encaissement des commandes</p>
                  <span className={`px-2.5 py-1 rounded-full font-bold ${overview.paymentIntegration.jekoEnabled ? 'bg-emerald-600 text-white' : 'bg-amber-100 text-amber-900'}`}>
                    {overview.paymentIntegration.jekoEnabled ? 'Activé' : 'En attente de configuration'}
                  </span>
                </div>
                <p className="text-stone-700 leading-relaxed">
                  Le paiement client passe par un prestataire sécurisé.  Configurez les clés API, le Store ID et le secret du webhook dans les variables serveur Vercel; ne les saisissez jamais dans cette page.
                </p>
                <div className="flex items-center justify-between gap-2 bg-white px-3 py-2 rounded-xl border border-[#B3E5FC] font-mono text-[11px] break-all">
                  <span>{overview.paymentIntegration.jekoWebhookUrl}</span>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(overview.paymentIntegration.jekoWebhookUrl);
                      showToast('URL du webhook copiée.');
                    }}
                    className="px-2.5 py-1 rounded-lg bg-[#009EE3] text-white font-sans font-bold shrink-0 cursor-pointer"
                  >Copier</button>
                </div>
                <p className="text-[11px] text-stone-600">
                  Variables requises : clés API du prestataire, identifiant boutique, secret webhook et activation du paiement. Configurez ces éléments uniquement dans les variables serveur Vercel.
                </p>
              </div>
            )}

            <div className="flex items-center gap-3 p-3.5 rounded-2xl bg-[#FAF7F0] border border-[#E5DEC9]">
              <input
                id="storeOpen"
                type="checkbox"
                checked={Boolean(settingsForm.storeOpen)}
                onChange={(e) => setSettingsForm({ ...settingsForm, storeOpen: e.target.checked })}
                className="w-4 h-4 accent-[#0F443E]"
              />
              <label htmlFor="storeOpen" className="text-sm font-bold text-[#0F443E]">
                Boutique ouverte aux commandes en ligne
              </label>
            </div>

            {/* Marketplace des commerçants partenaires */}
            <div className="p-4 rounded-2xl bg-[#FAF7F0] border border-[#E5DEC9] space-y-3">
              <div className="flex items-center gap-2">
                <Store className="w-4 h-4 text-[#0F443E]" />
                <h3 className="text-sm font-extrabold text-[#0F443E]">
                  Marketplace — commerçants partenaires
                </h3>
              </div>

              <label className="flex items-start gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settingsForm.marketplaceEnabled !== false}
                  onChange={(e) =>
                    setSettingsForm({ ...settingsForm, marketplaceEnabled: e.target.checked })
                  }
                  className="w-4 h-4 accent-[#0F443E] mt-0.5"
                />
                <span className="text-xs">
                  <strong className="block text-sm">Marketplace activée</strong>
                  Le Marché des vendeurs, le bouton « Espace vendeur » et les inscriptions sont
                  ouverts. Désactivez pour fermer la Marketplace sans perdre les données.
                </span>
              </label>

              <label className="flex items-start gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settingsForm.marketplaceAutoApproveVendors !== false}
                  onChange={(e) =>
                    setSettingsForm({
                      ...settingsForm,
                      marketplaceAutoApproveVendors: e.target.checked,
                    })
                  }
                  className="w-4 h-4 accent-[#0F443E] mt-0.5"
                />
                <span className="text-xs">
                  <strong className="block text-sm">Validation automatique des nouvelles boutiques</strong>
                  Activé : un commerçant inscrit peut vendre immédiatement (vous gardez le pouvoir
                  de suspendre une boutique ou de retirer un article à tout moment). Désactivé :
                  chaque inscription attend votre validation dans l’onglet Marketplace.
                </span>
              </label>

              <div className="max-w-xs">
                <label className="block text-xs font-bold mb-1">
                  Commission Pèrokadô par défaut (appliquée aux nouvelles boutiques)
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min="0"
                    max="50"
                    step="0.5"
                    value={Math.round((Number(settingsForm.marketplaceCommissionBps ?? 1000) / 100) * 100) / 100}
                    onChange={(e) =>
                      setSettingsForm({
                        ...settingsForm,
                        marketplaceCommissionBps: Math.round(Number(e.target.value || 0) * 100),
                      })
                    }
                    className="w-24 px-3 py-2 rounded-xl bg-white border border-[#DED6C1] text-sm text-right"
                  />
                  <span className="text-sm font-bold">%</span>
                  <span className="text-xs text-stone-500">
                    Ajoutée au prix fixé par le vendeur.
                  </span>
                </div>
                <p className="text-[11px] text-stone-500 mt-1">
                  La commission de chaque boutique déjà inscrite se règle individuellement dans
                  l’onglet Marketplace.
                </p>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold mb-1">
                Numéro WhatsApp du Service Client (+225 05 01 30 33 43) *
              </label>
              <input
                type="text"
                required
                value={settingsForm.whatsappNumber}
                onChange={(e) => setSettingsForm({ ...settingsForm, whatsappNumber: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF7F0] border border-[#DED6C1] text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold mb-1">
                Mention sur le poids / la taille de la marchandise (affichée au panier & pied de page) *
              </label>
              <textarea
                rows={2}
                required
                value={settingsForm.shippingDisclaimer || ''}
                onChange={(e) =>
                  setSettingsForm({ ...settingsForm, shippingDisclaimer: e.target.value })
                }
                className="w-full px-3.5 py-2 rounded-xl bg-[#FAF7F0] border border-[#DED6C1] text-xs sm:text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold mb-1">Bandeau d’annonce en haut du site</label>
              <input
                type="text"
                value={settingsForm.announcementBanner}
                onChange={(e) =>
                  setSettingsForm({ ...settingsForm, announcementBanner: e.target.value })
                }
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF7F0] border border-[#DED6C1] text-sm"
              />
            </div>

            <div className="space-y-2">
              <p className="text-xs font-bold text-[#0F443E]">
                Tarifs de base Livraison & Expédition (aucune livraison gratuite — minimum 100 F)
              </p>
              <div className="space-y-2">
                {(settingsForm.deliveryZones || []).map((z, idx) => (
                  <div
                    key={z.id}
                    className="grid sm:grid-cols-12 gap-2 items-center bg-[#FAF7F0] p-2.5 rounded-xl border border-[#EAE2CE]"
                  >
                    <span className="sm:col-span-5 text-xs font-bold">{z.shortName}</span>
                    <input
                      type="text"
                      value={z.eta}
                      onChange={(e) => {
                        const copy = [...settingsForm.deliveryZones];
                        copy[idx] = { ...copy[idx], eta: e.target.value };
                        setSettingsForm({ ...settingsForm, deliveryZones: copy });
                      }}
                      className="sm:col-span-4 px-2.5 py-1.5 rounded-lg bg-white border border-[#DED6C1] text-xs"
                    />
                    <div className="sm:col-span-3 flex items-center gap-1">
                      <input
                        type="number"
                        min={100}
                        step={100}
                        value={z.fee}
                        onChange={(e) => {
                          const copy = [...settingsForm.deliveryZones];
                          copy[idx] = { ...copy[idx], fee: Number(e.target.value) };
                          setSettingsForm({ ...settingsForm, deliveryZones: copy });
                        }}
                        className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-[#DED6C1] text-xs font-bold"
                      />
                      <span className="text-xs font-semibold">F</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <button
              type="submit"
              className="px-6 py-3 rounded-full bg-[#0F443E] hover:bg-[#092E2A] text-white text-sm font-bold cursor-pointer"
            >
              Enregistrer les paramètres
            </button>
          </form>
        )}
      </main>

      {/* MODALE AJOUT / ÉDITION PRODUIT */}
      {editingProduct && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
          onClick={() => setEditingProduct(null)}
        >
          <form
            onSubmit={handleSaveProduct}
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-3xl max-w-xl w-full max-h-[90vh] overflow-y-auto p-6 sm:p-7 space-y-4 border border-[#E5DEC9] shadow-2xl"
          >
            <h3 className="text-lg font-bold text-[#0F443E]">
              {editingProduct.isNew ? 'Ajouter un produit' : 'Modifier le produit'}
            </h3>

            <div>
              <label className="block text-xs font-bold mb-1">Nom du produit *</label>
              <input
                type="text"
                required
                value={editingProduct.name}
                onChange={(e) => {
                  const nextName = e.target.value;
                  const autoHeavy = editingProduct.isHeavyTouched
                    ? editingProduct.isHeavy
                    : inferHeavyShipping({ category: editingProduct.category, name: nextName });
                  setEditingProduct({ ...editingProduct, name: nextName, isHeavy: autoHeavy });
                }}
                className="w-full px-3.5 py-2 rounded-xl bg-[#FAF7F0] border border-[#DED6C1] text-sm"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold mb-1">Catégorie *</label>
                <select
                  value={editingProduct.category}
                  onChange={(e) => {
                    const nextCat = e.target.value;
                    const autoHeavy = editingProduct.isHeavyTouched
                      ? editingProduct.isHeavy
                      : inferHeavyShipping({ category: nextCat, name: editingProduct.name });
                    setEditingProduct({ ...editingProduct, category: nextCat, isHeavy: autoHeavy });
                  }}
                  className="w-full px-3 py-2 rounded-xl bg-[#FAF7F0] border border-[#DED6C1] text-sm"
                >
                  {CATEGORIES.filter((c) => c.id !== 'all').map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Badge (ex: Promo, Nouveau)</label>
                <input
                  type="text"
                  value={editingProduct.badge}
                  onChange={(e) => setEditingProduct({ ...editingProduct, badge: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-[#FAF7F0] border border-[#DED6C1] text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-bold mb-1">Prix vente (FCFA) *</label>
                <input
                  type="number"
                  required
                  min={100}
                  value={editingProduct.price}
                  onChange={(e) => setEditingProduct({ ...editingProduct, price: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-[#FAF7F0] border border-[#DED6C1] text-sm font-bold"
                />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Prix barré (FCFA)</label>
                <input
                  type="number"
                  min={0}
                  value={editingProduct.compareAtPrice}
                  onChange={(e) =>
                    setEditingProduct({ ...editingProduct, compareAtPrice: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-xl bg-[#FAF7F0] border border-[#DED6C1] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Stock disponible *</label>
                <input
                  type="number"
                  required
                  min={0}
                  value={editingProduct.stock}
                  onChange={(e) => setEditingProduct({ ...editingProduct, stock: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-[#FAF7F0] border border-[#DED6C1] text-sm font-bold"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold mb-1">Résumé court (carte produit)</label>
              <input
                type="text"
                value={editingProduct.shortDescription}
                onChange={(e) =>
                  setEditingProduct({ ...editingProduct, shortDescription: e.target.value })
                }
                className="w-full px-3.5 py-2 rounded-xl bg-[#FAF7F0] border border-[#DED6C1] text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold mb-1">Description détaillée</label>
              <textarea
                rows={3}
                value={editingProduct.description}
                onChange={(e) =>
                  setEditingProduct({ ...editingProduct, description: e.target.value })
                }
                className="w-full px-3.5 py-2 rounded-xl bg-[#FAF7F0] border border-[#DED6C1] text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold mb-1">
                Les 3 vues de l’article (coloris) — affichées sous chaque photo
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {[0, 1, 2].map((i) => (
                  <input
                    key={i}
                    type="text"
                    maxLength={40}
                    value={(editingProduct.photoLabels || [])[i] || ''}
                    onChange={(e) => {
                      const next = [...(editingProduct.photoLabels || ['', '', ''])];
                      next[i] = e.target.value;
                      setEditingProduct({ ...editingProduct, photoLabels: next });
                    }}
                    placeholder={`Vue ${i + 1} : ex. Rouge`}
                    className="w-full px-3 py-2 rounded-xl bg-[#FAF7F0] border border-[#DED6C1] text-xs"
                  />
                ))}
              </div>
              <p className="text-[11px] text-stone-500 mt-1">
                Les photos se téléversent avec les boutons « Photo 1 / 2 / 3 » sur la fiche produit.
                Trois vues = trois variantes de coloris du même article.
              </p>
            </div>

            <div>
              <label className="block text-xs font-bold mb-1">
                Points forts / Caractéristiques (1 par ligne)
              </label>
              <textarea
                rows={3}
                value={editingProduct.specsText}
                onChange={(e) =>
                  setEditingProduct({ ...editingProduct, specsText: e.target.value })
                }
                placeholder={'Garantie 6 mois\nLivré avec chargeur'}
                className="w-full px-3.5 py-2 rounded-xl bg-[#FAF7F0] border border-[#DED6C1] text-xs"
              />
            </div>

            <div className="flex flex-wrap items-center gap-5 pt-1">
              <label className="inline-flex items-center gap-2 text-xs font-bold">
                <input
                  type="checkbox"
                  checked={editingProduct.active}
                  onChange={(e) =>
                    setEditingProduct({ ...editingProduct, active: e.target.checked })
                  }
                />
                <span>Visible en boutique</span>
              </label>
              <label className="inline-flex items-center gap-2 text-xs font-bold">
                <input
                  type="checkbox"
                  checked={editingProduct.featured}
                  onChange={(e) =>
                    setEditingProduct({ ...editingProduct, featured: e.target.checked })
                  }
                />
                <span>Mettre en avant (Coup de cœur)</span>
              </label>
              <label className="inline-flex items-center gap-2 text-xs font-bold text-amber-900 bg-amber-50 px-3 py-1.5 rounded-xl border border-amber-200">
                <input
                  type="checkbox"
                  checked={Boolean(editingProduct.isHeavy)}
                  onChange={(e) =>
                    setEditingProduct({
                      ...editingProduct,
                      isHeavy: e.target.checked,
                      isHeavyTouched: true,
                    })
                  }
                />
                <span>Produit lourd / volumineux (Livraison Daloa 2 500 F · Expédition 5 000 F)</span>
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-[#EFE9D8]">
              <button
                type="button"
                onClick={() => setEditingProduct(null)}
                className="px-4 py-2 rounded-full bg-stone-100 text-stone-700 text-xs font-bold cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="submit"
                disabled={savingProduct}
                className="px-5 py-2 rounded-full bg-[#0F443E] text-white text-xs font-bold cursor-pointer"
              >
                {savingProduct ? 'Enregistrement…' : 'Enregistrer'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
