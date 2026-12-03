// ==============================================================================
// PÈRÔKADÔ — MARCHÉ DES VENDEURS (Marketplace)
// Vitrine publique des commerçants partenaires : /marketplace et /boutique/:slug
// Les articles partenaires vivent dans le même catalogue que les articles de la
// maison Pèrokadô, donc le panier, la livraison et le paiement mobile fonctionnent
// exactement de la même manière pour le client.
// ==============================================================================
import React from 'react';
import {
  Store,
  MapPin,
  Package,
  ShieldCheck,
  Truck,
  Percent,
  Search,
  AlertTriangle,
  ArrowLeft,
  ExternalLink,
} from 'lucide-react';
import { ProductCard } from './ProductCard.jsx';
import { apiFetch } from '../lib/api.js';

/**
 * @param {object} props
 * @param {Array}  props.products   Articles du catalogue (déjà chargés par App)
 * @param {Array}  props.categories Rayons du site
 * @param {string} [props.shopSlug] Si présent : page d'une boutique précise
 */
export function MarketplacePage({
  products = [],
  categories = [],
  shopSlug = null,
  selectedZone,
  favorites = [],
  cartQtyMap,
  onToggleFavorite,
  onAddToCart,
  onBuyNow,
  onOpenDetail,
}) {
  const [vendors, setVendors] = React.useState([]);
  const [shop, setShop] = React.useState(null);
  const [loading, setLoading] = React.useState(true);
  const [notFound, setNotFound] = React.useState(false);
  const [categoryFilter, setCategoryFilter] = React.useState('all');
  const [cityFilter, setCityFilter] = React.useState('all');
  const [query, setQuery] = React.useState('');

  // Articles partenaires uniquement (vendorId renseigné par l'API catalogue)
  const vendorProducts = React.useMemo(
    () => products.filter((p) => p.vendorId && p.vendor?.shopName),
    [products]
  );

  React.useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      setNotFound(false);
      try {
        if (shopSlug) {
          const data = await apiFetch(`/api/marketplace/boutiques/${encodeURIComponent(shopSlug)}`);
          if (cancelled) return;
          setShop(data);
          setVendors([data.vendor]);
          if (!data.vendor) setNotFound(true);
        } else {
          const data = await apiFetch('/api/marketplace/boutiques');
          if (cancelled) return;
          setVendors(data.vendors || []);
        }
      } catch (err) {
        if (!cancelled && err?.status === 404) setNotFound(true);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [shopSlug]);

  // Périmètre affiché : toute la Marketplace, ou une seule boutique
  const scopedProducts = shopSlug
    ? vendorProducts.filter((p) => p.vendor?.slug === shopSlug)
    : vendorProducts;

  const cities = React.useMemo(() => {
    const set = new Set(vendors.map((v) => v.city).filter(Boolean));
    return Array.from(set).sort();
  }, [vendors]);

  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    return scopedProducts.filter((p) => {
      if (categoryFilter !== 'all' && p.category !== categoryFilter) return false;
      if (cityFilter !== 'all' && (p.vendor?.city || '') !== cityFilter) return false;
      if (!q) return true;
      return `${p.name} ${p.shortDescription || ''} ${p.vendor?.shopName || ''}`
        .toLowerCase()
        .includes(q);
    });
  }, [scopedProducts, categoryFilter, cityFilter, query]);

  const rayons = categories.filter((c) => c.id !== 'all');
  const activeVendor = shop?.vendor || null;

  return (
    <main className="flex-1 max-w-[1500px] w-full mx-auto px-2 sm:px-6 pt-4 sm:pt-6 pb-12">
      {/* ---------------------------------------------------------------- */}
      {/* EN-TÊTE                                                           */}
      {/* ---------------------------------------------------------------- */}
      {activeVendor ? (
        <section className="bg-white rounded-lg border border-[#F6F3EC] overflow-hidden shadow-xs">
          <div className="bg-[#41463A] px-4 sm:px-6 py-5 text-white">
            <a href="/marketplace" className="inline-flex items-center gap-1.5 text-xs text-[#C6743B] hover:underline mb-3">
              <ArrowLeft className="w-3.5 h-3.5" /> Tous les commerçants du Marché
            </a>
            <div className="flex flex-wrap items-center gap-4">
              <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-xl bg-[#C6743B] flex items-center justify-center shrink-0">
                <Store className="w-8 h-8 text-[#252820]" />
              </div>
              <div className="min-w-0">
                <h1 className="text-xl sm:text-2xl font-extrabold leading-tight">{activeVendor.shopName}</h1>
                <p className="text-xs sm:text-sm text-white/80 flex items-center gap-1.5 mt-1">
                  <MapPin className="w-3.5 h-3.5 text-[#C6743B] shrink-0" />
                  {activeVendor.city || 'Côte d’Ivoire'}
                  {activeVendor.country && activeVendor.country !== 'CI' ? ` · ${activeVendor.country}` : ''}
                  <span className="px-1.5 py-0.5 rounded bg-[#C6743B] text-[#252820] text-[10px] font-bold ml-1">
                    Commerçant partenaire
                  </span>
                </p>
              </div>
              <div className="ml-auto text-right">
                <p className="text-2xl font-extrabold text-[#C6743B]">{scopedProducts.length}</p>
                <p className="text-[11px] text-white/70">article(s) en vente</p>
              </div>
            </div>
            {activeVendor.description && (
              <p className="text-sm text-white/85 mt-3 max-w-3xl leading-relaxed">{activeVendor.description}</p>
            )}
          </div>
          <div className="px-4 sm:px-6 py-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-[11px] text-[#565959] bg-[#F6F3EC]">
            <span className="inline-flex items-center gap-1.5">
              <Truck className="w-3.5 h-3.5 text-[#1F7055]" /> Livraison Pèrokadô (Daloa & expéditions)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-[#007600]" /> Paiement mobile sécurisé
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Package className="w-3.5 h-3.5 text-[#A94E35]" /> Stock mis à jour par le vendeur
            </span>
          </div>
        </section>
      ) : (
        <section className="bg-[#252820] rounded-lg overflow-hidden shadow-xs text-white">
          <div className="px-4 sm:px-6 py-6 sm:py-8 grid lg:grid-cols-[1.4fr_1fr] gap-6 items-center">
            <div>
              <p className="text-[11px] sm:text-xs font-bold uppercase tracking-widest text-[#C6743B]">
                Marketplace Pèrokadô
              </p>
              <h1 className="text-2xl sm:text-3xl font-extrabold leading-tight mt-2">
                Le Marché des vendeurs : des commerçants de chez nous,
                <span className="text-[#C6743B]"> livrés par Pèrokadô.</span>
              </h1>
              <p className="text-sm text-white/80 mt-3 max-w-2xl leading-relaxed">
                Mèches, alimentation, mode, quincaillerie, high-tech… des boutiques partenaires
                publient leurs articles ici. Vous commandez comme d’habitude : même panier, même
                livraison à Daloa et dans les villes voisines, même paiement mobile sécurisé.
              </p>

              <div className="flex flex-wrap items-center gap-3 mt-5">
                <a
                  href="/vendeur"
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-md bg-[#C6743B] text-[#252820] text-sm font-extrabold hover:bg-[#B85D37]"
                >
                  <Store className="w-4 h-4" />
                  Je veux vendre mes produits
                </a>
                <span className="text-xs text-white/70 inline-flex items-center gap-1.5">
                  <Percent className="w-3.5 h-3.5 text-[#C6743B]" />
                  La commission de 10 % s’ajoute au prix du vendeur, sans diminuer ses gains.
                </span>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3 text-center">
              {[
                { value: vendors.length, label: 'boutiques partenaires', Icon: Store },
                { value: vendorProducts.length, label: 'articles en ligne', Icon: Package },
                { value: cities.length, label: 'villes représentées', Icon: MapPin },
              ].map(({ value, label, Icon }) => (
                <div key={label} className="rounded-lg bg-white/5 border border-white/10 px-2 py-4">
                  <Icon className="w-5 h-5 text-[#C6743B] mx-auto" />
                  <p className="text-2xl font-extrabold mt-1.5">{value}</p>
                  <p className="text-[10px] text-white/70 leading-tight mt-0.5">{label}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* ---------------------------------------------------------------- */}
      {/* ANNUAIRE DES BOUTIQUES (hors page boutique)                       */}
      {/* ---------------------------------------------------------------- */}
      {!shopSlug && vendors.length > 0 && (
        <section className="mt-5">
          <h2 className="text-sm font-extrabold text-[#0F1111] mb-2.5 flex items-center gap-2">
            <Store className="w-4 h-4 text-[#C6743B]" /> Nos commerçants partenaires
          </h2>
          <div className="flex gap-2.5 overflow-x-auto no-scrollbar pb-2">
            {vendors.map((v) => (
              <a
                key={v.id}
                href={`/boutique/${v.slug}`}
                className="shrink-0 w-56 bg-white rounded-lg border border-[#F6F3EC] p-3 hover:border-[#C6743B] hover:shadow-md transition group"
              >
                <div className="flex items-center gap-2.5">
                  <span className="w-9 h-9 rounded-md bg-[#41463A] flex items-center justify-center shrink-0">
                    <Store className="w-4.5 h-4.5 text-[#C6743B]" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-bold truncate group-hover:text-[#A94E35]">{v.shopName}</p>
                    <p className="text-[10px] text-[#565959] truncate flex items-center gap-1">
                      <MapPin className="w-2.5 h-2.5 shrink-0" /> {v.city || '—'}
                    </p>
                  </div>
                </div>
                <p className="text-[11px] text-[#1F7055] font-semibold mt-2 flex items-center gap-1">
                  {v.productsLive || 0} article(s) <ExternalLink className="w-3 h-3" />
                </p>
              </a>
            ))}
          </div>
        </section>
      )}

      {/* ---------------------------------------------------------------- */}
      {/* FILTRES + GRILLE D'ARTICLES                                       */}
      {/* ---------------------------------------------------------------- */}
      <section className="mt-5">
        <div className="bg-white rounded-lg border border-[#F6F3EC] p-3 sm:p-4">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-4 h-4 text-[#565959] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Rechercher un article du Marché des vendeurs…"
                className="w-full pl-9 pr-3 py-2 rounded-md border border-[#E6DFD2] text-sm focus:outline-none focus:ring-2 focus:ring-[#C6743B]"
              />
            </div>
            {!shopSlug && cities.length > 1 && (
              <select
                value={cityFilter}
                onChange={(e) => setCityFilter(e.target.value)}
                className="px-3 py-2 rounded-md border border-[#E6DFD2] text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#C6743B]"
              >
                <option value="all">Toutes les villes</option>
                {cities.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            )}
            <span className="text-xs text-[#565959] font-semibold ml-auto">
              {filtered.length} article(s)
            </span>
          </div>

          <div className="flex gap-1.5 overflow-x-auto no-scrollbar mt-3 pb-1">
            <button
              type="button"
              onClick={() => setCategoryFilter('all')}
              className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-semibold border transition cursor-pointer ${
                categoryFilter === 'all'
                  ? 'bg-[#252820] text-white border-[#252820]'
                  : 'bg-white text-[#0F1111] border-[#E6DFD2] hover:border-[#C6743B]'
              }`}
            >
              Tous les rayons
            </button>
            {rayons.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => setCategoryFilter(r.id)}
                className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-semibold border transition cursor-pointer ${
                  categoryFilter === r.id
                    ? 'bg-[#252820] text-white border-[#252820]'
                    : 'bg-white text-[#0F1111] border-[#E6DFD2] hover:border-[#C6743B]'
                }`}
              >
                {r.shortLabel || r.label}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="py-16 text-center text-sm text-[#565959]">Chargement du Marché des vendeurs…</div>
        ) : notFound ? (
          <div className="mt-4 py-16 text-center">
            <AlertTriangle className="w-10 h-10 text-[#E6DFD2] mx-auto" />
            <p className="mt-3 font-bold">Cette boutique est introuvable ou momentanément fermée.</p>
            <a href="/marketplace" className="inline-block mt-3 text-sm font-bold text-[#1F7055] hover:text-[#A94E35]">
              Voir tous les commerçants partenaires
            </a>
          </div>
        ) : filtered.length === 0 ? (
          <div className="mt-4 py-16 text-center">
            <Package className="w-10 h-10 text-[#E6DFD2] mx-auto" />
            <p className="mt-3 font-bold text-sm">
              {vendorProducts.length === 0
                ? 'Aucun commerçant partenaire n’a encore publié d’article.'
                : 'Aucun article ne correspond à votre recherche.'}
            </p>
            {vendorProducts.length === 0 ? (
              <a
                href="/vendeur"
                className="inline-flex items-center gap-2 mt-4 px-4 py-2.5 rounded-md bg-[#C6743B] text-[#252820] text-sm font-extrabold hover:bg-[#B85D37]"
              >
                <Store className="w-4 h-4" /> Être le premier à vendre ici
              </a>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setCategoryFilter('all');
                  setCityFilter('all');
                }}
                className="mt-4 text-sm font-bold text-[#1F7055] hover:text-[#A94E35] cursor-pointer"
              >
                Réinitialiser les filtres
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-2.5 sm:gap-4 mt-4">
            {filtered.map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                isFavorite={favorites.includes(product.id)}
                onToggleFavorite={onToggleFavorite}
                onAddToCart={onAddToCart}
                onBuyNow={onBuyNow}
                onOpenDetail={onOpenDetail}
                inCartQty={cartQtyMap?.get(product.id) || 0}
                selectedZone={selectedZone}
              />
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
