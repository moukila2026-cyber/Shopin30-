// ==============================================================================
// PÈRÔKADÔ — ESPACE VENDEUR (Marketplace)
// Console autonome du commerçant partenaire : inscription, publication des
// articles, suivi des commandes et des gains (commission plateforme 10 %).
// Accessible depuis le bouton « Espace vendeur » en haut à droite du site.
// ==============================================================================
import React from 'react';
import {
  Store,
  LogOut,
  LayoutDashboard,
  Package,
  ShoppingBag,
  Wallet,
  Settings2,
  Plus,
  Trash2,
  Edit3,
  Upload,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Clock,
  Eye,
  EyeOff,
  Copy,
  Check,
  Phone,
  MessageCircle,
  TrendingUp,
  Percent,
  ArrowLeft,
  Image as ImageIcon,
} from 'lucide-react';
import { CATEGORIES, formatFcfa } from '../../shared/catalog.js';
import { apiFetch, setStoredVendorToken } from '../lib/api.js';

const RAYONS = CATEGORIES.filter((c) => c.id !== 'all');

const PAYOUT_STATUS = {
  pending: { label: 'En attente (commande non livrée)', badge: 'bg-slate-100 text-slate-700', Icon: Clock },
  due: { label: 'À vous reverser', badge: 'bg-amber-100 text-amber-900', Icon: Wallet },
  paid: { label: 'Reversé (payé)', badge: 'bg-emerald-100 text-emerald-900', Icon: CheckCircle2 },
  cancelled: { label: 'Annulé (commande annulée)', badge: 'bg-red-100 text-red-800', Icon: XCircle },
};

const ORDER_STATUS = {
  pending: { label: 'Nouvelle (paiement à vérifier)', badge: 'bg-amber-100 text-amber-900' },
  preparing: { label: 'En préparation', badge: 'bg-blue-100 text-blue-900' },
  shipped: { label: 'Expédiée / En livraison', badge: 'bg-indigo-100 text-indigo-900' },
  delivered: { label: 'Livrée', badge: 'bg-emerald-100 text-emerald-900' },
  cancelled: { label: 'Annulée', badge: 'bg-red-100 text-red-800' },
};

const EMPTY_PRODUCT_FORM = {
  id: '',
  name: '',
  category: RAYONS[0]?.id || 'mode',
  price: '',
  compareAtPrice: '',
  stock: '1',
  shortDescription: '',
  description: '',
  specs: '',
  active: true,
};

export default function VendorApp() {
  // ---------------------------------------------------------------------------
  // État global
  // ---------------------------------------------------------------------------
  const [authState, setAuthState] = React.useState({ loading: true, authenticated: false, vendor: null });
  const [tab, setTab] = React.useState('dashboard');
  const [stats, setStats] = React.useState(null);
  const [products, setProducts] = React.useState([]);
  const [orders, setOrders] = React.useState([]);
  const [payouts, setPayouts] = React.useState([]);
  const [loadingData, setLoadingData] = React.useState(false);
  const [toast, setToast] = React.useState('');
  const [error, setError] = React.useState('');

  // Formulaires
  const [productForm, setProductForm] = React.useState(null); // null = fermé
  const [productBusy, setProductBusy] = React.useState(false);
  const [profileForm, setProfileForm] = React.useState(null);
  const [passwordForm, setPasswordForm] = React.useState({ currentPassword: '', newPassword: '' });
  const [uploadingId, setUploadingId] = React.useState('');

  function showToast(msg) {
    setToast(msg);
    window.setTimeout(() => setToast(''), 3500);
  }

  // ---------------------------------------------------------------------------
  // Session : restauration automatique au chargement
  // ---------------------------------------------------------------------------
  React.useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const data = await apiFetch('/api/vendor/session');
        if (cancelled) return;
        setAuthState({
          loading: false,
          authenticated: Boolean(data.authenticated),
          vendor: data.vendor || null,
        });
      } catch {
        if (!cancelled) setAuthState({ loading: false, authenticated: false, vendor: null });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Chargement des données métier dès qu'un vendeur est connecté
  React.useEffect(() => {
    if (authState.authenticated) loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authState.authenticated]);

  async function loadAll() {
    setLoadingData(true);
    setError('');
    try {
      const [s, p, o, pay] = await Promise.all([
        apiFetch('/api/vendor/stats'),
        apiFetch('/api/vendor/products'),
        apiFetch('/api/vendor/orders'),
        apiFetch('/api/vendor/payouts'),
      ]);
      setStats(s);
      setProducts(p.products || []);
      setOrders(o.orders || []);
      setPayouts(pay.payouts || []);
      if (s?.vendor) setAuthState((prev) => ({ ...prev, vendor: s.vendor }));
    } catch (err) {
      if (err?.status === 401) {
        setStoredVendorToken('');
        setAuthState({ loading: false, authenticated: false, vendor: null });
      } else {
        setError(err.message || 'Impossible de charger vos données.');
      }
    } finally {
      setLoadingData(false);
    }
  }

  async function handleLogout() {
    try {
      await apiFetch('/api/vendor/logout', { method: 'POST' });
    } catch {
      // même en cas d'échec réseau, on nettoie la session locale
    }
    setStoredVendorToken('');
    setAuthState({ loading: false, authenticated: false, vendor: null });
    setTab('dashboard');
  }

  // ---------------------------------------------------------------------------
  // Articles
  // ---------------------------------------------------------------------------
  async function handleSaveProduct(e) {
    e?.preventDefault?.();
    if (!productForm) return;
    setProductBusy(true);
    setError('');
    try {
      const payload = {
        name: productForm.name.trim(),
        category: productForm.category,
        price: Number(productForm.price),
        compareAtPrice: productForm.compareAtPrice
          ? Number(productForm.compareAtPrice)
          : null,
        stock: Number(productForm.stock || 0),
        shortDescription: productForm.shortDescription?.trim() || '',
        description: productForm.description?.trim() || '',
        specs: String(productForm.specs || '')
          .split('\n')
          .map((s) => s.trim())
          .filter(Boolean)
          .slice(0, 10),
        active: productForm.active !== false,
      };
      const isNew = !productForm.id;
      const data = isNew
        ? await apiFetch('/api/vendor/products', { method: 'POST', body: payload })
        : await apiFetch(`/api/vendor/products/${encodeURIComponent(productForm.id)}`, {
            method: 'PUT',
            body: payload,
          });
      showToast(isNew ? 'Article publié sur la Marketplace !' : 'Article mis à jour.');
      setProductForm(null);
      await loadAll();
      if (isNew && data.product?.id) {
        // Proposer immédiatement la photo (indispensable pour vendre)
        setProductForm({ ...EMPTY_PRODUCT_FORM, ...data.product, id: data.product.id, __justCreated: true });
        setProductForm(null);
      }
    } catch (err) {
      setError(err.message || 'Enregistrement impossible.');
    } finally {
      setProductBusy(false);
    }
  }

  async function handleToggleActive(product) {
    setError('');
    try {
      await apiFetch(`/api/vendor/products/${encodeURIComponent(product.id)}`, {
        method: 'PUT',
        body: {
          name: product.name,
          category: product.category,
          price: product.price,
          compareAtPrice: product.compareAtPrice,
          stock: product.stock,
          shortDescription: product.shortDescription,
          description: product.description,
          specs: product.specs || [],
          active: !product.active,
        },
      });
      showToast(product.active ? 'Article retiré de la vente.' : 'Article remis en vente.');
      await loadAll();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleDeleteProduct(product) {
    if (!window.confirm(`Supprimer définitivement « ${product.name} » de votre boutique ?`)) return;
    setError('');
    try {
      await apiFetch(`/api/vendor/products/${encodeURIComponent(product.id)}`, { method: 'DELETE' });
      showToast('Article supprimé.');
      await loadAll();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handlePhotoUpload(product, file, slot = 1) {
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      window.alert('Format accepté : JPG, PNG ou WebP uniquement.');
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      window.alert('Photo trop lourde (maximum 4 Mo).');
      return;
    }
    setUploadingId(`${product.id}-${slot}`);
    setError('');
    try {
      const buf = await file.arrayBuffer();
      await apiFetch(
        `/api/vendor/products/${encodeURIComponent(product.id)}/photo?slot=${slot}`,
        { method: 'PUT', headers: { 'Content-Type': file.type }, body: buf }
      );
      showToast('Photo enregistrée : elle apparaît immédiatement sur le site.');
      await loadAll();
    } catch (err) {
      setError(err.message || 'Téléversement de la photo impossible.');
    } finally {
      setUploadingId('');
    }
  }

  // ---------------------------------------------------------------------------
  // Boutique
  // ---------------------------------------------------------------------------
  async function handleSaveProfile(e) {
    e?.preventDefault?.();
    if (!profileForm) return;
    setError('');
    try {
      const data = await apiFetch('/api/vendor/profile', {
        method: 'PUT',
        body: {
          shopName: profileForm.shopName.trim(),
          ownerName: profileForm.ownerName.trim(),
          phone: profileForm.phone.trim(),
          city: profileForm.city?.trim() || 'Daloa',
          country: profileForm.country?.trim() || 'CI',
          email: profileForm.email?.trim() || '',
          description: profileForm.description?.trim() || '',
          payoutPhone: profileForm.payoutPhone?.trim() || '',
        },
      });
      setAuthState((prev) => ({ ...prev, vendor: data.vendor }));
      setProfileForm(null);
      showToast('Boutique mise à jour.');
      await loadAll();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleChangePassword(e) {
    e?.preventDefault?.();
    setError('');
    try {
      await apiFetch('/api/vendor/password', {
        method: 'PUT',
        body: {
          currentPassword: passwordForm.currentPassword,
          newPassword: passwordForm.newPassword,
        },
      });
      setPasswordForm({ currentPassword: '', newPassword: '' });
      showToast('Mot de passe modifié.');
    } catch (err) {
      setError(err.message);
    }
  }

  // ---------------------------------------------------------------------------
  // Rendu
  // ---------------------------------------------------------------------------
  if (authState.loading) return <FullPageLoader text="Chargement de votre Espace vendeur…" />;

  if (!authState.authenticated) {
    return <AuthScreen onAuthenticated={(vendor, token) => {
      setStoredVendorToken(token || '');
      setAuthState({ loading: false, authenticated: true, vendor });
    }} />;
  }

  const vendor = authState.vendor || stats?.vendor || {};
  const sales = stats?.sales || {};
  const productStats = stats?.products || {};
  const commissionPercent =
    Math.round((vendor.commissionBps ?? stats?.marketplaceCommissionBps ?? 1000) / 100) / 100;
  const shopUrl = vendor.slug ? `${window.location.origin}/boutique/${vendor.slug}` : '';

  const TABS = [
    { id: 'dashboard', label: 'Tableau de bord', Icon: LayoutDashboard },
    { id: 'products', label: `Mes articles${productStats.total ? ` (${productStats.total})` : ''}`, Icon: Package },
    { id: 'orders', label: `Commandes${orders.length ? ` (${orders.length})` : ''}`, Icon: ShoppingBag },
    { id: 'earnings', label: 'Mes gains', Icon: Wallet },
    { id: 'shop', label: 'Ma boutique', Icon: Settings2 },
  ];

  return (
    <div className="min-h-screen bg-[#EAEDED] text-[#0F1111]">
      {/* Bandeau supérieur */}
      <header className="bg-[#131921] text-white sticky top-0 z-40 shadow-md">
        <div className="max-w-[1400px] mx-auto px-3 sm:px-5 py-2.5 flex items-center gap-3">
          <a href="/" className="flex items-center gap-2 shrink-0" title="Retour à la boutique Pèrokadô">
            <img src="/images/icon-512.png" alt="" className="w-8 h-8 rounded-md object-contain" />
            <span className="hidden sm:block leading-tight">
              <span className="block text-sm font-bold">Pèrokadô</span>
              <span className="block text-[10px] text-[#FF9900] font-semibold">Espace vendeur</span>
            </span>
          </a>

          <div className="hidden md:flex items-center gap-2 px-3 py-1 rounded-md bg-[#232F3E] text-xs">
            <Store className="w-4 h-4 text-[#FF9900] shrink-0" />
            <span className="font-bold">{vendor.shopName || 'Ma boutique'}</span>
            <span
              className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                vendor.status === 'active'
                  ? 'bg-emerald-500/20 text-emerald-300'
                  : vendor.status === 'pending'
                    ? 'bg-amber-500/20 text-amber-300'
                    : 'bg-red-500/20 text-red-300'
              }`}
            >
              {vendor.status === 'active' ? 'Boutique active' : vendor.status === 'pending' ? 'En attente de validation' : 'Suspendue'}
            </span>
          </div>

          <div className="ml-auto flex items-center gap-2">
            <a
              href="/"
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-white/25 hover:border-white text-xs font-semibold"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Voir le site
            </a>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#FF9900] text-[#131921] text-xs font-bold hover:bg-[#FA8900] cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Déconnexion
            </button>
          </div>
        </div>

        {/* Onglets */}
        <nav className="bg-[#232F3E] border-t border-white/10">
          <div className="max-w-[1400px] mx-auto px-2 sm:px-5 flex items-center gap-1 overflow-x-auto no-scrollbar">
            {TABS.map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`inline-flex items-center gap-1.5 px-3 py-2.5 text-xs font-semibold whitespace-nowrap border-b-2 transition cursor-pointer ${
                  tab === id
                    ? 'border-[#FF9900] text-white bg-white/5'
                    : 'border-transparent text-white/70 hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4" />
                {label}
              </button>
            ))}
          </div>
        </nav>
      </header>

      {/* Alertes & messages */}
      <div className="max-w-[1400px] mx-auto px-3 sm:px-5 pt-4 space-y-3">
        {error && (
          <div className="flex items-start gap-2 px-4 py-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800">
            <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
            <span>{error}</span>
            <button type="button" onClick={() => setError('')} className="ml-auto text-red-500 hover:text-red-700 cursor-pointer">
              ✕
            </button>
          </div>
        )}

        {vendor.status === 'pending' && (
          <div className="flex items-start gap-2.5 px-4 py-3 rounded-lg bg-amber-50 border border-amber-300 text-sm text-amber-900">
            <Clock className="w-4 h-4 mt-0.5 shrink-0" />
            <div>
              <p className="font-bold">Votre boutique est en cours de validation par l’équipe Pèrokadô.</p>
              <p className="text-xs mt-0.5">
                Vous pouvez déjà ajouter vos articles et leurs photos : ils seront publiés automatiquement dès la
                validation (généralement sous 24 h).
              </p>
            </div>
          </div>
        )}

        {vendor.status === 'suspended' && (
          <div className="flex items-start gap-2.5 px-4 py-3 rounded-lg bg-red-50 border border-red-300 text-sm text-red-900">
            <XCircle className="w-4 h-4 mt-0.5 shrink-0" />
            <div>
              <p className="font-bold">Votre boutique est suspendue : vos articles ne sont plus visibles sur le site.</p>
              <p className="text-xs mt-0.5">
                Contactez Pèrokadô sur WhatsApp au +225 05 01 30 33 43 pour régulariser la situation.
              </p>
            </div>
          </div>
        )}
      </div>

      <main className="max-w-[1400px] mx-auto px-3 sm:px-5 py-4 pb-16">
        {loadingData && (
          <div className="flex items-center gap-2 text-xs text-[#565959] mb-3">
            <RefreshCw className="w-3.5 h-3.5 animate-spin" /> Mise à jour…
          </div>
        )}

        {tab === 'dashboard' && (
          <DashboardTab
            vendor={vendor}
            sales={sales}
            productStats={productStats}
            products={products}
            orders={orders}
            commissionPercent={commissionPercent}
            shopUrl={shopUrl}
            onGoTo={setTab}
            onNewProduct={() => setProductForm({ ...EMPTY_PRODUCT_FORM })}
            onRefresh={loadAll}
          />
        )}

        {tab === 'products' && (
          <ProductsTab
            products={products}
            vendor={vendor}
            commissionPercent={commissionPercent}
            uploadingId={uploadingId}
            onNew={() => setProductForm({ ...EMPTY_PRODUCT_FORM })}
            onEdit={(p) =>
              setProductForm({
                ...EMPTY_PRODUCT_FORM,
                ...p,
                specs: Array.isArray(p.specs) ? p.specs.join('\n') : '',
              })
            }
            onToggleActive={handleToggleActive}
            onDelete={handleDeleteProduct}
            onPhoto={handlePhotoUpload}
            onRefresh={loadAll}
          />
        )}

        {tab === 'orders' && <OrdersTab orders={orders} onRefresh={loadAll} />}

        {tab === 'earnings' && (
          <EarningsTab
            sales={sales}
            payouts={payouts}
            vendor={vendor}
            commissionPercent={commissionPercent}
            onRefresh={loadAll}
          />
        )}

        {tab === 'shop' && (
          <ShopTab
            vendor={vendor}
            shopUrl={shopUrl}
            commissionPercent={commissionPercent}
            profileForm={profileForm}
            setProfileForm={setProfileForm}
            passwordForm={passwordForm}
            setPasswordForm={setPasswordForm}
            onSaveProfile={handleSaveProfile}
            onChangePassword={handleChangePassword}
          />
        )}
      </main>

      {/* Formulaire article (création / modification) */}
      {productForm && (
        <ProductFormModal
          form={productForm}
          setForm={setProductForm}
          busy={productBusy}
          commissionPercent={commissionPercent}
          onSave={handleSaveProduct}
          onClose={() => setProductForm(null)}
        />
      )}

      {toast && (
        <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-lg bg-[#131921] text-white text-sm font-semibold shadow-xl flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          {toast}
        </div>
      )}
    </div>
  );
}

// ==============================================================================
// ÉCRAN DE CONNEXION / INSCRIPTION
// ==============================================================================
function AuthScreen({ onAuthenticated }) {
  const [mode, setMode] = React.useState('login'); // 'login' | 'register'
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState('');
  const [info, setInfo] = React.useState('');

  const [login, setLogin] = React.useState({ phone: '', password: '' });
  const [register, setRegister] = React.useState({
    shopName: '',
    ownerName: '',
    phone: '',
    password: '',
    confirmPassword: '',
    city: 'Daloa',
    country: 'CI',
    email: '',
    description: '',
  });

  async function handleLogin(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const data = await apiFetch('/api/vendor/login', { method: 'POST', body: login });
      onAuthenticated(data.vendor, data.token);
    } catch (err) {
      setError(err.message || 'Connexion impossible.');
    } finally {
      setBusy(false);
    }
  }

  async function handleRegister(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    setInfo('');
    if (register.password !== register.confirmPassword) {
      setError('Les deux mots de passe ne correspondent pas.');
      setBusy(false);
      return;
    }
    try {
      const data = await apiFetch('/api/vendor/register', {
        method: 'POST',
        body: {
          shopName: register.shopName,
          ownerName: register.ownerName,
          phone: register.phone,
          password: register.password,
          city: register.city,
          country: register.country,
          email: register.email,
          description: register.description,
          payoutPhone: register.phone,
        },
      });
      setInfo(data.message || '');
      onAuthenticated(data.vendor, data.token);
    } catch (err) {
      setError(err.message || 'Inscription impossible.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#131921] flex flex-col">
      <div className="bg-[#232F3E] px-4 py-3 flex items-center gap-2">
        <a href="/" className="flex items-center gap-2 text-white">
          <img src="/images/icon-512.png" alt="" className="w-8 h-8 rounded-md object-contain" />
          <span className="text-sm font-bold">Pèrokadô</span>
        </a>
        <span className="text-[11px] font-bold text-[#FF9900] border-l border-white/20 pl-2 ml-1">
          MARKETPLACE — ESPACE VENDEUR
        </span>
      </div>

      <div className="flex-1 flex items-start justify-center px-3 py-8">
        <div className="w-full max-w-4xl grid lg:grid-cols-2 gap-6">
          {/* Argumentaire commercial */}
          <div className="bg-[#232F3E] rounded-xl p-6 text-white order-2 lg:order-1">
            <h1 className="text-2xl font-extrabold leading-tight">
              Vendez vos articles sur Pèrokadô,
              <span className="text-[#FF9900]"> sans payer de publicité.</span>
            </h1>
            <p className="text-sm text-white/80 mt-3">
              Vous publiez vos produits, nous les montrons aux clients de Daloa, des villes voisines et de toute la
              Côte d’Ivoire. Vous gardez <strong className="text-white">90 %</strong> de chaque vente.
            </p>

            <ul className="mt-5 space-y-3 text-sm">
              {[
                { Icon: Percent, txt: 'Commission unique de 10 % par vente — aucun abonnement, aucun frais caché.' },
                { Icon: Store, txt: 'Votre boutique en ligne avec votre nom, vos photos et vos prix.' },
                { Icon: Package, txt: 'Publication illimitée d’articles : stock, prix et photos modifiables à tout moment.' },
                { Icon: ShoppingBag, txt: 'Vos commandes et vos clients suivis par Pèrokadô (livraison + paiement Wave).' },
                { Icon: Wallet, txt: 'Vos gains calculés automatiquement et reversés sur votre numéro Wave.' },
              ].map(({ Icon, txt }) => (
                <li key={txt} className="flex items-start gap-2.5">
                  <Icon className="w-4 h-4 text-[#FF9900] mt-0.5 shrink-0" />
                  <span className="text-white/90">{txt}</span>
                </li>
              ))}
            </ul>

            <div className="mt-6 p-4 rounded-lg bg-[#131921] border border-[#FF9900]/30">
              <p className="text-xs font-bold text-[#FF9900] uppercase tracking-wide">Exemple concret</p>
              <p className="text-sm mt-1.5 text-white/90">
                Un article vendu 25 000 F → Pèrokadô garde <strong>2 500 F</strong> (10 %), vous recevez{' '}
                <strong className="text-emerald-400">22 500 F</strong>.
              </p>
            </div>
          </div>

          {/* Formulaire */}
          <div className="bg-white rounded-xl p-6 shadow-2xl order-1 lg:order-2">
            <div className="flex gap-2 mb-5">
              <button
                type="button"
                onClick={() => { setMode('login'); setError(''); }}
                className={`flex-1 py-2 rounded-md text-sm font-bold transition cursor-pointer ${
                  mode === 'login' ? 'bg-[#131921] text-white' : 'bg-[#EAEDED] text-[#0F1111] hover:bg-[#d5d9d9]'
                }`}
              >
                Se connecter
              </button>
              <button
                type="button"
                onClick={() => { setMode('register'); setError(''); }}
                className={`flex-1 py-2 rounded-md text-sm font-bold transition cursor-pointer ${
                  mode === 'register' ? 'bg-[#FF9900] text-[#131921]' : 'bg-[#EAEDED] text-[#0F1111] hover:bg-[#d5d9d9]'
                }`}
              >
                Créer ma boutique
              </button>
            </div>

            {error && (
              <div className="mb-4 flex items-start gap-2 px-3 py-2.5 rounded-md bg-red-50 border border-red-200 text-xs text-red-800">
                <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
                <span>{error}</span>
              </div>
            )}
            {info && (
              <div className="mb-4 flex items-start gap-2 px-3 py-2.5 rounded-md bg-emerald-50 border border-emerald-200 text-xs text-emerald-900">
                <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />
                <span>{info}</span>
              </div>
            )}

            {mode === 'login' ? (
              <form onSubmit={handleLogin} className="space-y-4">
                <Field label="Numéro de téléphone" hint="Celui utilisé lors de votre inscription">
                  <input
                    type="tel"
                    required
                    value={login.phone}
                    onChange={(e) => setLogin({ ...login, phone: e.target.value })}
                    placeholder="05 01 30 33 43"
                    className={INPUT}
                  />
                </Field>
                <Field label="Mot de passe">
                  <input
                    type="password"
                    required
                    value={login.password}
                    onChange={(e) => setLogin({ ...login, password: e.target.value })}
                    placeholder="••••••••"
                    className={INPUT}
                  />
                </Field>
                <button type="submit" disabled={busy} className={BTN_PRIMARY}>
                  {busy ? 'Connexion…' : 'Accéder à mon espace vendeur'}
                </button>
                <p className="text-[11px] text-[#565959] text-center">
                  Pas encore de boutique ? Cliquez sur « Créer ma boutique ».
                </p>
              </form>
            ) : (
              <form onSubmit={handleRegister} className="space-y-4">
                <Field label="Nom de la boutique" hint="Affiché publiquement sur le site">
                  <input
                    required
                    value={register.shopName}
                    onChange={(e) => setRegister({ ...register, shopName: e.target.value })}
                    placeholder="Ex. : Boutique Aya Fashion"
                    className={INPUT}
                  />
                </Field>
                <Field label="Votre nom complet">
                  <input
                    required
                    value={register.ownerName}
                    onChange={(e) => setRegister({ ...register, ownerName: e.target.value })}
                    placeholder="Ex. : Aya Kouassi"
                    className={INPUT}
                  />
                </Field>
                <div className="grid sm:grid-cols-2 gap-4">
                  <Field label="Téléphone (identifiant)">
                    <input
                      type="tel"
                      required
                      value={register.phone}
                      onChange={(e) => setRegister({ ...register, phone: e.target.value })}
                      placeholder="05 01 30 33 43"
                      className={INPUT}
                    />
                  </Field>
                  <Field label="Ville">
                    <input
                      value={register.city}
                      onChange={(e) => setRegister({ ...register, city: e.target.value })}
                      placeholder="Daloa"
                      className={INPUT}
                    />
                  </Field>
                </div>
                <div className="grid sm:grid-cols-2 gap-4">
                  <Field label="Mot de passe">
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={register.password}
                      onChange={(e) => setRegister({ ...register, password: e.target.value })}
                      placeholder="6 caractères minimum"
                      className={INPUT}
                    />
                  </Field>
                  <Field label="Confirmer le mot de passe">
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={register.confirmPassword}
                      onChange={(e) => setRegister({ ...register, confirmPassword: e.target.value })}
                      placeholder="••••••••"
                      className={INPUT}
                    />
                  </Field>
                </div>
                <Field label="E-mail (facultatif)">
                  <input
                    type="email"
                    value={register.email}
                    onChange={(e) => setRegister({ ...register, email: e.target.value })}
                    placeholder="boutique@exemple.com"
                    className={INPUT}
                  />
                </Field>
                <Field label="Décrivez votre activité (facultatif)">
                  <textarea
                    rows={3}
                    value={register.description}
                    onChange={(e) => setRegister({ ...register, description: e.target.value })}
                    placeholder="Ex. : Mèches, perruques et produits de beauté livrés à Daloa…"
                    className={INPUT}
                  />
                </Field>

                <div className="p-3 rounded-md bg-[#FFF8EF] border border-[#FF9900]/40 text-[11px] text-[#0F1111]">
                  <p className="font-bold flex items-center gap-1.5">
                    <Percent className="w-3.5 h-3.5 text-[#FF9900]" /> Commission Pèrokadô : 10 % par vente
                  </p>
                  <p className="mt-1 text-[#565959]">
                    Vous recevez 90 % du prix de chaque article vendu, reversés sur ce numéro (modifiable ensuite
                    dans « Ma boutique »).
                  </p>
                </div>

                <button type="submit" disabled={busy} className={BTN_PRIMARY}>
                  {busy ? 'Création…' : 'Créer ma boutique gratuitement'}
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

// ==============================================================================
// ONGLETS
// ==============================================================================
function DashboardTab({ vendor, sales, productStats, products, orders, commissionPercent, shopUrl, onGoTo, onNewProduct, onRefresh }) {
  const recent = orders.slice(0, 5);
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <div>
          <h2 className="text-xl font-extrabold">Bonjour {vendor.ownerName || vendor.shopName} 👋</h2>
          <p className="text-xs text-[#565959]">
            Voici l’activité de votre boutique {vendor.city ? `à ${vendor.city}` : ''}.
          </p>
        </div>
        <div className="ml-auto flex gap-2">
          <button type="button" onClick={onRefresh} className={BTN_SECONDARY}>
            <RefreshCw className="w-3.5 h-3.5" /> Actualiser
          </button>
          <button type="button" onClick={onNewProduct} className={BTN_PRIMARY}>
            <Plus className="w-4 h-4" /> Publier un article
          </button>
        </div>
      </div>

      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <KpiCard
          Icon={TrendingUp}
          label="Vendu sur Pèrokadô"
          value={formatFcfa(sales.grossAmount || 0)}
          hint={`${sales.ordersCount || 0} commande(s) · ${sales.unitsSold || 0} article(s)`}
          tone="navy"
        />
        <KpiCard
          Icon={Wallet}
          label="À vous recevoir"
          value={formatFcfa(sales.balanceToReceive || 0)}
          hint={`dont ${formatFcfa(sales.dueAmount || 0)} exigibles (livrées)`}
          tone="amber"
        />
        <KpiCard
          Icon={Percent}
          label={`Commission Pèrokadô (${commissionPercent} %)`}
          value={formatFcfa(sales.commissionAmount || 0)}
          hint={`Vous gardez ${formatFcfa(sales.earnedAmount || 0)}`}
          tone="slate"
        />
        <KpiCard
          Icon={CheckCircle2}
          label="Déjà reversé"
          value={formatFcfa(sales.paidAmount || 0)}
          hint={`${productStats.live || 0} article(s) en ligne sur ${productStats.total || 0}`}
          tone="emerald"
        />
      </div>

      {productStats.pendingModeration > 0 && (
        <div className="flex items-start gap-2 px-4 py-3 rounded-lg bg-amber-50 border border-amber-300 text-sm text-amber-900">
          <Clock className="w-4 h-4 mt-0.5 shrink-0" />
          <span>
            <strong>{productStats.pendingModeration}</strong> article(s) en attente de validation par Pèrokadô. Ils
            apparaîtront sur le site dès approbation.
          </span>
        </div>
      )}

      {productStats.outOfStock > 0 && (
        <div className="flex items-start gap-2 px-4 py-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800">
          <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
          <span>
            <strong>{productStats.outOfStock}</strong> article(s) en rupture de stock : pensez à réapprovisionner
            dans « Mes articles ».
          </span>
        </div>
      )}

      <div className="grid lg:grid-cols-2 gap-4">
        <Panel
          title="Vos dernières commandes"
          action={<button type="button" onClick={() => onGoTo('orders')} className={BTN_LINK}>Tout voir</button>}
        >
          {recent.length === 0 ? (
            <EmptyState
              Icon={ShoppingBag}
              title="Aucune commande pour l’instant"
              text="Publiez des articles avec de belles photos : ils apparaîtront dans le Marché des vendeurs et dans les rayons du site."
            />
          ) : (
            <div className="divide-y divide-[#EAEDED]">
              {recent.map((o) => (
                <div key={o.reference} className="py-2.5 flex items-start gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold">{o.reference}</p>
                    <p className="text-[11px] text-[#565959] truncate">
                      {o.customerName} · {o.zone} {o.neighborhood}
                    </p>
                    <p className="text-[11px] text-[#565959]">
                      {o.lines.length} article(s) — {new Date(o.createdAt).toLocaleDateString('fr-FR')}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-xs font-bold text-emerald-700">{formatFcfa(o.vendorAmount)}</p>
                    <span className={`inline-block mt-1 px-1.5 py-0.5 rounded text-[10px] font-bold ${ORDER_STATUS[o.status]?.badge || 'bg-slate-100 text-slate-700'}`}>
                      {ORDER_STATUS[o.status]?.label || o.status}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Panel>

        <Panel
          title="Votre boutique en ligne"
          action={<button type="button" onClick={() => onGoTo('shop')} className={BTN_LINK}>Gérer</button>}
        >
          <div className="space-y-3 text-sm">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-lg bg-[#232F3E] flex items-center justify-center shrink-0">
                <Store className="w-6 h-6 text-[#FF9900]" />
              </div>
              <div className="min-w-0">
                <p className="font-bold truncate">{vendor.shopName}</p>
                <p className="text-[11px] text-[#565959] truncate">
                  {vendor.city} · {products.length} article(s) publié(s)
                </p>
              </div>
            </div>
            {shopUrl && (
              <div className="p-3 rounded-md bg-[#F7F8F8] border border-[#EAEDED]">
                <p className="text-[11px] font-bold text-[#565959] uppercase tracking-wide mb-1">
                  Lien public de votre boutique
                </p>
                <CopyableText value={shopUrl} />
                <a
                  href={shopUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 mt-2 text-xs font-bold text-[#007185] hover:text-[#C7511F]"
                >
                  <Eye className="w-3.5 h-3.5" /> Voir ma boutique sur le site
                </a>
              </div>
            )}
            <div className="p-3 rounded-md bg-[#FFF8EF] border border-[#FF9900]/40 text-[11px]">
              Partagez ce lien sur WhatsApp, Facebook ou TikTok : vos clients arrivent directement sur votre boutique
              Pèrokadô, et la commande est gérée par la plateforme.
            </div>
          </div>
        </Panel>
      </div>
    </div>
  );
}

function ProductsTab({ products, vendor, commissionPercent, uploadingId, onNew, onEdit, onToggleActive, onDelete, onPhoto, onRefresh }) {
  const [query, setQuery] = React.useState('');
  const fileRefs = React.useRef({});

  const filtered = products.filter((p) =>
    `${p.name} ${p.category} ${p.badge || ''}`.toLowerCase().includes(query.toLowerCase())
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <div>
          <h2 className="text-xl font-extrabold">Mes articles</h2>
          <p className="text-xs text-[#565959]">
            Prix en F CFA · commission Pèrokadô {commissionPercent} % déduite à chaque vente.
          </p>
        </div>
        <div className="ml-auto flex flex-wrap gap-2">
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filtrer mes articles…"
            className="px-3 py-2 rounded-md border border-[#D5D9D9] text-sm focus:outline-none focus:ring-2 focus:ring-[#FF9900]"
          />
          <button type="button" onClick={onRefresh} className={BTN_SECONDARY}>
            <RefreshCw className="w-3.5 h-3.5" /> Actualiser
          </button>
          <button type="button" onClick={onNew} className={BTN_PRIMARY}>
            <Plus className="w-4 h-4" /> Nouvel article
          </button>
        </div>
      </div>

      {vendor.status !== 'active' && (
        <div className="px-4 py-3 rounded-lg bg-amber-50 border border-amber-300 text-xs text-amber-900">
          Vos articles sont enregistrés mais ne seront visibles sur le site qu’après validation de votre boutique.
        </div>
      )}

      {filtered.length === 0 ? (
        <EmptyState
          Icon={Package}
          title={products.length === 0 ? 'Aucun article publié' : 'Aucun article ne correspond au filtre'}
          text={
            products.length === 0
              ? 'Ajoutez votre premier produit : nom, prix, stock et une photo. Il est en ligne en moins d’une minute.'
              : 'Modifiez votre recherche pour retrouver un article.'
          }
          action={
            products.length === 0 ? (
              <button type="button" onClick={onNew} className={BTN_PRIMARY}>
                <Plus className="w-4 h-4" /> Publier mon premier article
              </button>
            ) : null
          }
        />
      ) : (
        <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-3">
          {filtered.map((p) => {
            const live = p.active && p.vendorStatus === 'approved';
            const net = Math.round(p.price * (1 - commissionPercent / 100));
            return (
              <article key={p.id} className="bg-white rounded-lg border border-[#EAEDED] overflow-hidden flex flex-col">
                <div className="relative h-40 bg-[#F7F8F8] flex items-center justify-center">
                  {p.hasUploadedPhoto ? (
                    <img src={p.imageUrl} alt={p.name} className="w-full h-full object-cover" loading="lazy" />
                  ) : (
                    <ImageIcon className="w-10 h-10 text-[#D5D9D9]" />
                  )}
                  <div className="absolute top-2 left-2 flex flex-col gap-1">
                    {live ? (
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-600 text-white flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3" /> En ligne
                      </span>
                    ) : p.vendorStatus !== 'approved' ? (
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-500 text-white flex items-center gap-1">
                        <Clock className="w-3 h-3" /> En validation
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-500 text-white flex items-center gap-1">
                        <EyeOff className="w-3 h-3" /> Masqué
                      </span>
                    )}
                    {p.stock === 0 && (
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-red-600 text-white">Rupture</span>
                    )}
                  </div>
                  <label className="absolute bottom-2 right-2 px-2 py-1 rounded bg-white/95 text-[11px] font-bold text-[#0F1111] flex items-center gap-1 cursor-pointer shadow hover:bg-white">
                    <Upload className="w-3.5 h-3.5" />
                    {uploadingId?.startsWith(p.id) ? 'Envoi…' : 'Photo'}
                    <input
                      ref={(el) => { fileRefs.current[p.id] = el; }}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) onPhoto(p, file, 1);
                        if (fileRefs.current[p.id]) fileRefs.current[p.id].value = '';
                      }}
                    />
                  </label>
                </div>

                <div className="p-3 flex-1 flex flex-col">
                  <h3 className="text-sm font-bold leading-snug line-clamp-2">{p.name}</h3>
                  <p className="text-[11px] text-[#565959] mt-0.5">
                    {RAYONS.find((r) => r.id === p.category)?.shortLabel || p.category}
                  </p>

                  <div className="mt-2 flex items-end gap-2">
                    <span className="text-lg font-extrabold text-[#B12704]">{formatFcfa(p.price)}</span>
                    <span className="text-[11px] text-[#565959] pb-0.5">
                      vous recevez <strong className="text-emerald-700">{formatFcfa(net)}</strong>
                    </span>
                  </div>
                  <p className="text-[11px] text-[#565959] mt-1">Stock : {p.stock}</p>

                  <div className="mt-3 pt-3 border-t border-[#EAEDED] flex flex-wrap gap-1.5">
                    <button type="button" onClick={() => onEdit(p)} className={BTN_SMALL}>
                      <Edit3 className="w-3.5 h-3.5" /> Modifier
                    </button>
                    <button type="button" onClick={() => onToggleActive(p)} className={BTN_SMALL}>
                      {p.active ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      {p.active ? 'Retirer' : 'Remettre'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onDelete(p)}
                      className="inline-flex items-center gap-1 px-2 py-1.5 rounded-md border border-red-200 text-red-700 text-[11px] font-semibold hover:bg-red-50 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Supprimer
                    </button>
                    {live && p.slug && (
                      <a
                        href={`/produit/${p.slug}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-2 py-1.5 rounded-md border border-[#D5D9D9] text-[11px] font-semibold hover:bg-[#F7F8F8]"
                      >
                        <Eye className="w-3.5 h-3.5" /> Voir la fiche
                      </a>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

function OrdersTab({ orders, onRefresh }) {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <div>
          <h2 className="text-xl font-extrabold">Commandes contenant mes articles</h2>
          <p className="text-xs text-[#565959]">
            La livraison et le paiement sont gérés par Pèrokadô. Préparez vos articles dès la confirmation.
          </p>
        </div>
        <button type="button" onClick={onRefresh} className={`${BTN_SECONDARY} ml-auto`}>
          <RefreshCw className="w-3.5 h-3.5" /> Actualiser
        </button>
      </div>

      {orders.length === 0 ? (
        <EmptyState Icon={ShoppingBag} title="Aucune commande" text="Vos ventes apparaîtront ici dès la première commande." />
      ) : (
        <div className="space-y-3">
          {orders.map((o) => (
            <div key={o.reference} className="bg-white rounded-lg border border-[#EAEDED] overflow-hidden">
              <div className="px-4 py-3 bg-[#F7F8F8] border-b border-[#EAEDED] flex flex-wrap items-center gap-3">
                <div>
                  <p className="text-sm font-extrabold">{o.reference}</p>
                  <p className="text-[11px] text-[#565959]">
                    {new Date(o.createdAt).toLocaleString('fr-FR')} · {o.paymentMethod}
                  </p>
                </div>
                <span className={`px-2 py-1 rounded text-[11px] font-bold ${ORDER_STATUS[o.status]?.badge || 'bg-slate-100 text-slate-700'}`}>
                  {ORDER_STATUS[o.status]?.label || o.status}
                </span>
                <div className="ml-auto text-right">
                  <p className="text-[11px] text-[#565959]">Total commande client</p>
                  <p className="text-sm font-bold">{formatFcfa(o.orderTotal)}</p>
                </div>
              </div>

              <div className="p-4 grid lg:grid-cols-3 gap-4">
                <div className="lg:col-span-2">
                  <p className="text-[11px] font-bold uppercase tracking-wide text-[#565959] mb-2">Mes articles vendus</p>
                  <div className="space-y-2">
                    {o.lines.map((l) => (
                      <div key={l.productId} className="flex items-start gap-3 text-sm border-b border-[#F0F2F2] pb-2 last:border-0">
                        <span className="font-bold text-[#B12704] shrink-0">{l.quantity}×</span>
                        <div className="min-w-0 flex-1">
                          <p className="font-semibold truncate">{l.productName}</p>
                          <p className="text-[11px] text-[#565959]">
                            {formatFcfa(l.grossAmount)} · commission déduite ·{' '}
                            <strong className="text-emerald-700">{formatFcfa(l.vendorAmount)}</strong> pour vous
                          </p>
                        </div>
                        <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold shrink-0 ${PAYOUT_STATUS[l.payoutStatus]?.badge || 'bg-slate-100 text-slate-700'}`}>
                          {PAYOUT_STATUS[l.payoutStatus]?.label || l.payoutStatus}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wide text-[#565959] mb-2">Client & livraison</p>
                  <dl className="text-xs space-y-1.5">
                    <Row label="Client" value={o.customerName} />
                    <Row label="Téléphone" value={o.customerPhone} />
                    <Row label="Zone" value={`${o.zone || ''} ${o.neighborhood || ''}`.trim()} />
                    <Row label="Créneau" value={o.deliverySlot} />
                  </dl>
                  <div className="mt-3 p-3 rounded-md bg-[#F7F8F8] border border-[#EAEDED] text-right">
                    <p className="text-[11px] text-[#565959]">Vendu</p>
                    <p className="text-sm font-bold">{formatFcfa(o.grossAmount)}</p>
                    <p className="text-[11px] text-[#565959] mt-1">Commission</p>
                    <p className="text-xs font-semibold text-[#B12704]">−{formatFcfa(o.commissionAmount)}</p>
                    <p className="text-[11px] text-[#565959] mt-1 border-t border-[#EAEDED] pt-1">Vous recevez</p>
                    <p className="text-base font-extrabold text-emerald-700">{formatFcfa(o.vendorAmount)}</p>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function EarningsTab({ sales, payouts, vendor, commissionPercent, onRefresh }) {
  const [filter, setFilter] = React.useState('all');
  const shown = filter === 'all' ? payouts : payouts.filter((p) => p.status === filter);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <div>
          <h2 className="text-xl font-extrabold">Mes gains</h2>
          <p className="text-xs text-[#565959]">
            Commission Pèrokadô : {commissionPercent} % par vente — vous gardez {100 - commissionPercent} %.
          </p>
        </div>
        <button type="button" onClick={onRefresh} className={`${BTN_SECONDARY} ml-auto`}>
          <RefreshCw className="w-3.5 h-3.5" /> Actualiser
        </button>
      </div>

      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <KpiCard Icon={TrendingUp} label="Ventes brutes" value={formatFcfa(sales.grossAmount || 0)} tone="navy" />
        <KpiCard Icon={Percent} label="Commission plateforme" value={`−${formatFcfa(sales.commissionAmount || 0)}`} tone="slate" />
        <KpiCard Icon={Wallet} label="À recevoir" value={formatFcfa(sales.balanceToReceive || 0)} tone="amber" />
        <KpiCard Icon={CheckCircle2} label="Déjà reversé" value={formatFcfa(sales.paidAmount || 0)} tone="emerald" />
      </div>

      <Panel
        title="Numéro de reversement (Wave)"
        subtitle="Pèrokadô vous reverse vos gains sur ce numéro après livraison de la commande."
      >
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <span className="inline-flex items-center gap-2 px-3 py-2 rounded-md bg-[#F7F8F8] border border-[#EAEDED] font-bold">
            <Phone className="w-4 h-4 text-[#009EE3]" />
            {vendor.payoutPhone || vendor.phone || '—'}
          </span>
          <span className="text-xs text-[#565959]">Modifiable dans l’onglet « Ma boutique ».</span>
        </div>
      </Panel>

      <Panel title="Détail des reversements">
        <div className="flex flex-wrap gap-2 mb-3">
          {[
            { id: 'all', label: 'Tout' },
            { id: 'pending', label: 'En attente' },
            { id: 'due', label: 'À reverser' },
            { id: 'paid', label: 'Reversé' },
            { id: 'cancelled', label: 'Annulé' },
          ].map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilter(f.id)}
              className={`px-3 py-1.5 rounded-md text-xs font-bold transition cursor-pointer ${
                filter === f.id ? 'bg-[#131921] text-white' : 'bg-[#EAEDED] text-[#0F1111] hover:bg-[#d5d9d9]'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        {shown.length === 0 ? (
          <EmptyState Icon={Wallet} title="Aucun reversement" text="Chaque vente générera une ligne ici avec le détail de la commission." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-left text-[#565959] border-b border-[#EAEDED]">
                  <th className="py-2 pr-3 font-bold">Date</th>
                  <th className="py-2 pr-3 font-bold">Commande</th>
                  <th className="py-2 pr-3 font-bold">Article</th>
                  <th className="py-2 pr-3 font-bold text-right">Vendu</th>
                  <th className="py-2 pr-3 font-bold text-right">Commission</th>
                  <th className="py-2 pr-3 font-bold text-right">Pour vous</th>
                  <th className="py-2 font-bold">Statut</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0F2F2]">
                {shown.map((p) => {
                  const S = PAYOUT_STATUS[p.status] || PAYOUT_STATUS.pending;
                  return (
                    <tr key={p.id}>
                      <td className="py-2 pr-3 whitespace-nowrap">{new Date(p.createdAt).toLocaleDateString('fr-FR')}</td>
                      <td className="py-2 pr-3 font-bold whitespace-nowrap">{p.orderReference}</td>
                      <td className="py-2 pr-3">
                        <span className="line-clamp-1 max-w-[220px]">{p.quantity}× {p.productName}</span>
                      </td>
                      <td className="py-2 pr-3 text-right whitespace-nowrap">{formatFcfa(p.grossAmount)}</td>
                      <td className="py-2 pr-3 text-right whitespace-nowrap text-[#B12704]">−{formatFcfa(p.commissionAmount)}</td>
                      <td className="py-2 pr-3 text-right whitespace-nowrap font-bold text-emerald-700">{formatFcfa(p.vendorAmount)}</td>
                      <td className="py-2">
                        <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold whitespace-nowrap ${S.badge}`}>
                          <S.Icon className="w-3 h-3" /> {S.label}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  );
}

function ShopTab({ vendor, shopUrl, commissionPercent, profileForm, setProfileForm, passwordForm, setPasswordForm, onSaveProfile, onChangePassword }) {
  const form = profileForm || vendor;
  return (
    <div className="space-y-4">
      <h2 className="text-xl font-extrabold">Ma boutique</h2>

      <div className="grid lg:grid-cols-2 gap-4">
        <Panel
          title="Informations publiques"
          subtitle="Ce que les clients voient sur le Marché des vendeurs et sur vos fiches articles."
          action={
            profileForm ? null : (
              <button type="button" onClick={() => setProfileForm({ ...vendor })} className={BTN_SECONDARY}>
                <Edit3 className="w-3.5 h-3.5" /> Modifier
              </button>
            )
          }
        >
          {profileForm ? (
            <form onSubmit={onSaveProfile} className="space-y-3">
              <Field label="Nom de la boutique">
                <input required value={form.shopName || ''} onChange={(e) => setProfileForm({ ...form, shopName: e.target.value })} className={INPUT} />
              </Field>
              <Field label="Votre nom">
                <input required value={form.ownerName || ''} onChange={(e) => setProfileForm({ ...form, ownerName: e.target.value })} className={INPUT} />
              </Field>
              <div className="grid sm:grid-cols-2 gap-3">
                <Field label="Téléphone (identifiant)">
                  <input required value={form.phone || ''} onChange={(e) => setProfileForm({ ...form, phone: e.target.value })} className={INPUT} />
                </Field>
                <Field label="Ville">
                  <input value={form.city || ''} onChange={(e) => setProfileForm({ ...form, city: e.target.value })} className={INPUT} />
                </Field>
              </div>
              <Field label="E-mail">
                <input type="email" value={form.email || ''} onChange={(e) => setProfileForm({ ...form, email: e.target.value })} className={INPUT} />
              </Field>
              <Field label="Description de votre activité">
                <textarea rows={3} value={form.description || ''} onChange={(e) => setProfileForm({ ...form, description: e.target.value })} className={INPUT} />
              </Field>
              <div className="flex gap-2">
                <button type="submit" className={BTN_PRIMARY}>Enregistrer</button>
                <button type="button" onClick={() => setProfileForm(null)} className={BTN_SECONDARY}>Annuler</button>
              </div>
            </form>
          ) : (
            <dl className="text-sm space-y-2">
              <Row label="Boutique" value={vendor.shopName} />
              <Row label="Responsable" value={vendor.ownerName} />
              <Row label="Téléphone" value={vendor.phone} />
              <Row label="Ville" value={vendor.city} />
              <Row label="E-mail" value={vendor.email || '—'} />
              <Row label="Activité" value={vendor.description || '—'} />
            </dl>
          )}
        </Panel>

        <div className="space-y-4">
          <Panel title="Reversement de vos gains">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                onSaveProfile(e);
              }}
              className="space-y-3"
            >
              <Field label="Numéro Wave pour recevoir vos gains" hint="Utilisé par Pèrokadô pour vous payer">
                <input
                  value={form.payoutPhone || ''}
                  onChange={(e) => setProfileForm({ ...form, payoutPhone: e.target.value })}
                  placeholder="05 01 30 33 43"
                  className={INPUT}
                />
              </Field>
              {!profileForm && (
                <button type="button" onClick={() => setProfileForm({ ...vendor })} className={BTN_SECONDARY}>
                  <Edit3 className="w-3.5 h-3.5" /> Modifier mes informations
                </button>
              )}
              {profileForm && <button type="submit" className={BTN_PRIMARY}>Enregistrer</button>}
            </form>
          </Panel>

          <Panel title="Mot de passe">
            <form onSubmit={onChangePassword} className="space-y-3">
              <Field label="Mot de passe actuel">
                <input
                  type="password"
                  required
                  value={passwordForm.currentPassword}
                  onChange={(e) => setPasswordForm({ ...passwordForm, currentPassword: e.target.value })}
                  className={INPUT}
                />
              </Field>
              <Field label="Nouveau mot de passe">
                <input
                  type="password"
                  required
                  minLength={6}
                  value={passwordForm.newPassword}
                  onChange={(e) => setPasswordForm({ ...passwordForm, newPassword: e.target.value })}
                  className={INPUT}
                />
              </Field>
              <button type="submit" className={BTN_PRIMARY}>Changer mon mot de passe</button>
            </form>
          </Panel>

          <Panel title="Lien de votre boutique">
            {shopUrl ? (
              <>
                <CopyableText value={shopUrl} />
                <p className="text-[11px] text-[#565959] mt-2">
                  Commission appliquée à votre boutique : <strong>{commissionPercent} %</strong> par vente.
                </p>
              </>
            ) : (
              <p className="text-xs text-[#565959]">Lien disponible après validation de votre boutique.</p>
            )}
          </Panel>
        </div>
      </div>

      <Panel title="Besoin d’aide ?">
        <div className="flex flex-wrap gap-2">
          <a
            href="https://wa.me/2250501303343?text=Bonjour%20P%C3%A8rokad%C3%B4%2C%20j%27ai%20une%20question%20sur%20mon%20espace%20vendeur%20Marketplace."
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 px-3 py-2 rounded-md bg-[#25D366] text-white text-xs font-bold hover:bg-[#1EBE5A]"
          >
            <MessageCircle className="w-4 h-4" /> WhatsApp Pèrokadô
          </a>
          <a href="/" className={BTN_SECONDARY}>
            <ArrowLeft className="w-3.5 h-3.5" /> Retour à la boutique
          </a>
        </div>
      </Panel>
    </div>
  );
}

// ==============================================================================
// FORMULAIRE ARTICLE (modale)
// ==============================================================================
function ProductFormModal({ form, setForm, busy, commissionPercent, onSave, onClose }) {
  const price = Number(form.price || 0);
  const net = price > 0 ? Math.round(price * (1 - commissionPercent / 100)) : 0;
  const commission = price > 0 ? price - net : 0;
  const isEdit = Boolean(form.id);

  return (
    <div className="fixed inset-0 z-50 bg-black/60 flex items-start justify-center p-3 overflow-y-auto">
      <div className="bg-white rounded-xl w-full max-w-2xl my-6 shadow-2xl">
        <div className="px-5 py-4 bg-[#131921] text-white rounded-t-xl flex items-center gap-3 sticky top-0">
          <Package className="w-5 h-5 text-[#FF9900]" />
          <h3 className="font-bold">{isEdit ? 'Modifier mon article' : 'Publier un nouvel article'}</h3>
          <button type="button" onClick={onClose} className="ml-auto p-1 hover:text-[#FF9900] cursor-pointer" aria-label="Fermer">
            ✕
          </button>
        </div>

        <form onSubmit={onSave} className="p-5 space-y-4">
          <Field label="Nom de l’article" hint="Clair et précis : il apparaît tel quel sur le site">
            <input
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="Ex. : Mèche brésilienne 20 pouces"
              className={INPUT}
            />
          </Field>

          <div className="grid sm:grid-cols-2 gap-4">
            <Field label="Rayon">
              <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className={INPUT}>
                {RAYONS.map((r) => (
                  <option key={r.id} value={r.id}>{r.shortLabel || r.label}</option>
                ))}
              </select>
            </Field>
            <Field label="Stock disponible">
              <input
                type="number"
                min="0"
                max="100000"
                required
                value={form.stock}
                onChange={(e) => setForm({ ...form, stock: e.target.value })}
                className={INPUT}
              />
            </Field>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <Field label="Prix de vente (F CFA)">
              <input
                type="number"
                min="100"
                max="50000000"
                required
                value={form.price}
                onChange={(e) => setForm({ ...form, price: e.target.value })}
                placeholder="25000"
                className={INPUT}
              />
            </Field>
            <Field label="Prix barré (facultatif)" hint="Pour afficher une promotion">
              <input
                type="number"
                min="0"
                value={form.compareAtPrice || ''}
                onChange={(e) => setForm({ ...form, compareAtPrice: e.target.value })}
                placeholder="30000"
                className={INPUT}
              />
            </Field>
          </div>

          {price > 0 && (
            <div className="p-3 rounded-md bg-[#FFF8EF] border border-[#FF9900]/40 text-xs">
              <div className="flex flex-wrap gap-x-6 gap-y-1">
                <span>Prix affiché au client : <strong>{formatFcfa(price)}</strong></span>
                <span className="text-[#B12704]">Commission Pèrokadô ({commissionPercent} %) : <strong>−{formatFcfa(commission)}</strong></span>
                <span className="text-emerald-700">Vous recevez : <strong>{formatFcfa(net)}</strong></span>
              </div>
            </div>
          )}

          <Field label="Description courte" hint="Une phrase accrocheuse (affichée dans les listes)">
            <input
              maxLength={260}
              value={form.shortDescription}
              onChange={(e) => setForm({ ...form, shortDescription: e.target.value })}
              placeholder="Ex. : Cheveux naturels 100 %, livraison rapide à Daloa."
              className={INPUT}
            />
          </Field>

          <Field label="Description détaillée">
            <textarea
              rows={4}
              maxLength={2500}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="Matière, tailles disponibles, couleurs, garantie, délai de préparation…"
              className={INPUT}
            />
          </Field>

          <Field label="Caractéristiques (une par ligne, 10 maximum)">
            <textarea
              rows={3}
              value={form.specs}
              onChange={(e) => setForm({ ...form, specs: e.target.value })}
              placeholder={'Longueur : 20 pouces\nCouleur : noir naturel\nOrigine : Brésil'}
              className={INPUT}
            />
          </Field>

          <label className="flex items-center gap-2 text-sm cursor-pointer">
            <input
              type="checkbox"
              checked={form.active !== false}
              onChange={(e) => setForm({ ...form, active: e.target.checked })}
              className="w-4 h-4 accent-[#FF9900]"
            />
            <span>Disponible à la vente immédiatement</span>
          </label>

          {!isEdit && (
            <p className="text-[11px] text-[#565959] flex items-start gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0 text-[#FF9900]" />
              Après publication, ajoutez la photo de l’article depuis la liste « Mes articles » (bouton Photo) : une
              fiche avec photo se vend beaucoup mieux.
            </p>
          )}

          <div className="flex gap-2 pt-2 border-t border-[#EAEDED]">
            <button type="submit" disabled={busy} className={BTN_PRIMARY}>
              {busy ? 'Enregistrement…' : isEdit ? 'Enregistrer les modifications' : 'Publier sur la Marketplace'}
            </button>
            <button type="button" onClick={onClose} className={BTN_SECONDARY}>Annuler</button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ==============================================================================
// COMPOSANTS D'INTERFACE
// ==============================================================================
const INPUT =
  'w-full px-3 py-2 rounded-md border border-[#D5D9D9] text-sm focus:outline-none focus:ring-2 focus:ring-[#FF9900] focus:border-[#FF9900] bg-white';
const BTN_PRIMARY =
  'inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-[#FF9900] text-[#131921] text-sm font-bold hover:bg-[#FA8900] disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer';
const BTN_SECONDARY =
  'inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-[#D5D9D9] bg-white text-sm font-semibold hover:bg-[#F7F8F8] cursor-pointer';
const BTN_SMALL =
  'inline-flex items-center gap-1 px-2 py-1.5 rounded-md border border-[#D5D9D9] text-[11px] font-semibold hover:bg-[#F7F8F8] cursor-pointer';
const BTN_LINK = 'text-xs font-bold text-[#007185] hover:text-[#C7511F] cursor-pointer';

function Field({ label, hint, children }) {
  return (
    <label className="block">
      <span className="block text-xs font-bold text-[#0F1111] mb-1">{label}</span>
      {children}
      {hint && <span className="block text-[11px] text-[#565959] mt-1">{hint}</span>}
    </label>
  );
}

function Row({ label, value }) {
  return (
    <div className="flex gap-2">
      <dt className="w-32 shrink-0 text-[#565959]">{label}</dt>
      <dd className="font-semibold min-w-0 break-words">{value || '—'}</dd>
    </div>
  );
}

function Panel({ title, subtitle, action, children }) {
  return (
    <section className="bg-white rounded-lg border border-[#EAEDED] overflow-hidden">
      <div className="px-4 py-3 border-b border-[#EAEDED] flex flex-wrap items-center gap-2">
        <div>
          <h3 className="text-sm font-extrabold">{title}</h3>
          {subtitle && <p className="text-[11px] text-[#565959] mt-0.5">{subtitle}</p>}
        </div>
        {action && <div className="ml-auto">{action}</div>}
      </div>
      <div className="p-4">{children}</div>
    </section>
  );
}

function KpiCard({ Icon, label, value, hint, tone = 'navy' }) {
  const tones = {
    navy: 'border-[#131921]/10 bg-white',
    amber: 'border-amber-200 bg-amber-50',
    emerald: 'border-emerald-200 bg-emerald-50',
    slate: 'border-slate-200 bg-slate-50',
  };
  const iconTones = {
    navy: 'text-[#131921]',
    amber: 'text-amber-600',
    emerald: 'text-emerald-600',
    slate: 'text-slate-600',
  };
  return (
    <div className={`rounded-lg border p-4 ${tones[tone]}`}>
      <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wide text-[#565959]">
        <Icon className={`w-4 h-4 ${iconTones[tone]}`} />
        <span className="line-clamp-2">{label}</span>
      </div>
      <p className="text-2xl font-extrabold mt-1.5 leading-none">{value}</p>
      {hint && <p className="text-[11px] text-[#565959] mt-1.5">{hint}</p>}
    </div>
  );
}

function EmptyState({ Icon, title, text, action }) {
  return (
    <div className="text-center py-10 px-4">
      <Icon className="w-10 h-10 text-[#D5D9D9] mx-auto" />
      <p className="mt-3 font-bold text-sm">{title}</p>
      <p className="text-xs text-[#565959] mt-1 max-w-md mx-auto">{text}</p>
      {action && <div className="mt-4 flex justify-center">{action}</div>}
    </div>
  );
}

function CopyableText({ value }) {
  const [copied, setCopied] = React.useState(false);
  return (
    <div className="flex items-center gap-2">
      <code className="flex-1 min-w-0 truncate text-xs px-2 py-1.5 rounded bg-white border border-[#D5D9D9]">{value}</code>
      <button
        type="button"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(value);
            setCopied(true);
            window.setTimeout(() => setCopied(false), 2000);
          } catch {
            window.prompt('Copiez ce lien :', value);
          }
        }}
        className="p-1.5 rounded-md border border-[#D5D9D9] hover:bg-[#F7F8F8] cursor-pointer shrink-0"
        title="Copier le lien"
      >
        {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
      </button>
    </div>
  );
}

function FullPageLoader({ text }) {
  return (
    <div className="min-h-screen bg-[#131921] flex flex-col items-center justify-center gap-4 text-white">
      <img src="/images/icon-512.png" alt="" className="w-16 h-16 rounded-xl object-contain animate-pulse" />
      <p className="text-sm font-semibold flex items-center gap-2">
        <RefreshCw className="w-4 h-4 animate-spin text-[#FF9900]" /> {text}
      </p>
    </div>
  );
}
