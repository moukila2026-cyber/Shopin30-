import React from 'react';
import {
  SlidersHorizontal,
  Flame,
  AlertTriangle,
  RotateCcw,
  Check,
  ChevronDown,
  Truck,
  QrCode,
  MessageCircle,
} from 'lucide-react';
import {
  CATEGORIES,
  DELIVERY_ZONES,
  BRAND,
  INITIAL_PRODUCTS,
  scoreProductsSearch,
  formatFcfa,
} from '../shared/catalog.js';
import { apiFetch, buildWhatsappServiceUrl } from './lib/api.js';
import { ARRIVAGE_DECEMBRE_2026_PRODUCTS } from '../shared/arrivageDecembre2026.js';
import { orderFestiveCategories } from './lib/featuredCategories.js';
import {
  parseRoute,
  pushRoute,
  replaceRoute,
  productPath,
  rayonPath,
  cityPath,
  searchPath,
  getCity,
  CITIES,
} from './lib/router.js';
import {
  buildProductSchema,
  buildBreadcrumbSchema,
  buildStoreItemListSchema,
  injectJsonLd,
  buildRouteMeta,
  applyRouteMeta,
  inferBrandName,
} from './lib/seo.js';
import { applyTheme, getInitialTheme } from './lib/theme.js';
import { Header } from './components/Header.jsx';
import { Hero } from './components/Hero.jsx';
import { ProductCard, ProductDetailModal } from './components/ProductCard.jsx';
import { CartDrawer } from './components/CartDrawer.jsx';
import { OrderTrackerModal } from './components/OrderTrackerModal.jsx';
import { AccountModal } from './components/AccountModal.jsx';
import { Footer } from './components/Footer.jsx';
import { RayonTour } from './components/RayonTour.jsx';
import { CityPage } from './components/CityPage.jsx';
import { MarketplacePage } from './components/MarketplacePage.jsx';
import { NotFoundPage } from './components/NotFoundPage.jsx';
import {
  CookieConsentBanner,
  LegalModal,
  readCookieConsent,
  saveCookieConsent,
} from './components/LegalAndCookies.jsx';

const CART_STORAGE_KEY = 'pkd_cart_v1';
const FAV_STORAGE_KEY = 'pkd_favs_v1';
const ZONE_STORAGE_KEY = 'pkd_zone_v1';
const PAGE_SIZE = 24;
const ARRIVAGE_IDS = new Set(ARRIVAGE_DECEMBRE_2026_PRODUCTS.map((product) => product.id));

// Titre d'origine de la boutique (index.html) : restauré quand on quitte une
// page Marketplace ou une fiche produit, pour ne pas laisser un titre périmé.
const DEFAULT_DOCUMENT_TITLE =
  'Pèrôkadô : Boutique en ligne à Daloa, Issia, Vavoua & Côte d’Ivoire — High-Tech, Mode, Beauté, Maison';

// Usages courants proposés dans le rayon Quincaillerie/BTP : chaque terme
// renvoie au moins un article réel du catalogue (testé par la suite
// `tests/differentiation.test.js`), ce ne sont pas des suggestions fantaisistes.
const QUINCAILLERIE_USAGES = [
  'perceuse',
  'visseuse',
  'clé à chocs',
  'marteau',
  'peinture',
  'serrure',
  'disjoncteur',
  'pompe',
];

const PRICE_RANGES = [
  { id: 'all', label: 'Tous les prix', min: 0, max: Infinity },
  { id: 'u20', label: 'Moins de 20 000 FCFA', min: 0, max: 20000 },
  { id: '20to100', label: '20 000 F à 100 000 FCFA', min: 20000, max: 100000 },
  { id: '100to400', label: '100 000 F à 400 000 FCFA', min: 100000, max: 400000 },
  { id: '400to900', label: '400 000 F à 900 000 FCFA', min: 400000, max: 900000 },
  { id: 'o900', label: 'Plus de 900 000 FCFA', min: 900000, max: Infinity },
];

function readJsonStorage(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

export default function App() {
  const [catalogData, setCatalogData] = React.useState({
    loading: true,
    error: '',
    // Pré-remplissage instantané avec INITIAL_PRODUCTS pour que le carrousel et la grille s'affichent sans attente ni vide
    products: INITIAL_PRODUCTS,
    categories: CATEGORIES,
    settings: {
      whatsappNumber: BRAND.defaultWhatsapp,
      paymentMethods: [],
      checkoutProvider: 'jeko',
      jekoCheckoutEnabled: false,
      shippingDisclaimer: BRAND.shippingDisclaimer,
      announcementBanner:
        'Livraison Daloa Commune 1 000 F · Périphérie 1 500 F · Expédition dès 2 000 F · Paiement sécurisé en ligne · Suivi QR',
      storeOpen: true,
      deliveryZones: DELIVERY_ZONES,
    },
  });

  const [theme, setTheme] = React.useState(() => getInitialTheme());
  React.useEffect(() => {
    applyTheme(theme);
  }, [theme]);
  const toggleTheme = React.useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  // Visite guidée 3D des rayons (carrousel coverflow plein écran).
  const [rayonTourOpen, setRayonTourOpen] = React.useState(false);

  const [cart, setCart] = React.useState(() => readJsonStorage(CART_STORAGE_KEY, []));
  const [favorites, setFavorites] = React.useState(() => readJsonStorage(FAV_STORAGE_KEY, []));
  const [selectedZoneId, setSelectedZoneId] = React.useState(() =>
    readJsonStorage(ZONE_STORAGE_KEY, DELIVERY_ZONES[0].id)
  );

  const [activeCategory, setActiveCategory] = React.useState('all');
  const [priceRangeId, setPriceRangeId] = React.useState('all');
  const [onlyInStock, setOnlyInStock] = React.useState(false);
  // Compte client FACULTATIF : session récupérée au démarrage (cookie HttpOnly).
  const [customer, setCustomer] = React.useState(null);
  const [accountOpen, setAccountOpen] = React.useState(false);
  const [searchQuery, setSearchQuery] = React.useState(() => {
    if (typeof window === 'undefined') return '';
    return new URLSearchParams(window.location.search).get('q') || '';
  });
  const [sortBy, setSortBy] = React.useState('featured');
  // Filtres de la colonne gauche : repliés par défaut sur mobile, toujours
  // dépliés à partir de lg (la colonne devient pleine largeur sous lg).
  const [mobileFiltersOpen, setMobileFiltersOpen] = React.useState(false);
  // Filtre marque (facette « Marques » de la colonne de filtres).
  const [selectedBrand, setSelectedBrand] = React.useState('');
  const [onlyPromos, setOnlyPromos] = React.useState(false);
  const [onlyFavorites, setOnlyFavorites] = React.useState(false);
  // Pagination : 24 produits par page (chargement progressif des 286 fiches)
  const [visibleCount, setVisibleCount] = React.useState(PAGE_SIZE);

  const [selectedProduct, setSelectedProduct] = React.useState(null);
  const [route, setRoute] = React.useState(() => parseRoute());
  const [cartOpen, setCartOpen] = React.useState(false);
  const [cartInitialStep, setCartInitialStep] = React.useState('cart');
  const [trackOpen, setTrackOpen] = React.useState(false);
  const [initialTrack, setInitialTrack] = React.useState(null);
  const [legalTab, setLegalTab] = React.useState(null);
  const [cookieConsent, setCookieConsent] = React.useState(() => readCookieConsent());
  const [forceCookieBanner, setForceCookieBanner] = React.useState(false);

  // Détection automatique d'un scan de Code QR de suivi en direct (?track=PKD-XXXXXX&token=...)
  React.useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const ref = params.get('track');
    const tok = params.get('token') || '';
    if (ref) {
      setInitialTrack({ reference: ref.trim().toUpperCase(), token: tok.trim() });
      setTrackOpen(true);
      const cleanUrl = window.location.pathname + window.location.hash;
      window.history.replaceState({}, '', cleanUrl);
    }
  }, []);

  const loadCatalog = React.useCallback(async () => {
    try {
      const data = await apiFetch('/api/catalog');
      setCatalogData((prev) => ({
        loading: false,
        error: '',
        products: data.products?.length ? data.products : prev.products,
        categories: data.categories || CATEGORIES,
        settings: data.settings
          ? { ...data.settings, paymentMethods: data.paymentMethods || prev.settings.paymentMethods }
          : prev.settings,
      }));
    } catch (err) {
      setCatalogData((prev) => ({
        ...prev,
        loading: false,
        error: err.message || '',
      }));
    }
  }, []);

  React.useEffect(() => {
    loadCatalog();
  }, [loadCatalog]);

  // ---------------------------------------------------------------------------
  // ROUTAGE URL : /produit/:slug, /rayon/:id, /ville/:slug (liens du sitemap).
  // Le catalogue est pré-chargé depuis INITIAL_PRODUCTS, donc le rendu est
  // immédiat même si /api/catalog n'a pas encore répondu.
  // ---------------------------------------------------------------------------
  const applyRoute = React.useCallback((nextRoute) => {
    setRoute(nextRoute);
    if (nextRoute.name === 'product') {
      const found = INITIAL_PRODUCTS.find(
        (p) => p.slug === nextRoute.param || p.id === nextRoute.param
      );
      if (found) setSelectedProduct(found);
      return;
    }
    // Les autres routes sont de vraies pages : la fiche produit se referme.
    setSelectedProduct(null);
    if (nextRoute.name === 'rayon') {
      setActiveCategory(nextRoute.param);
      setOnlyFavorites(false);
      setSearchQuery('');
      return;
    }
    if (nextRoute.name === 'search') {
      // Recherche partageable : /recherche?q=frigo se comporte comme la barre
      // de recherche, sur tout le catalogue, quel que soit le rayon affiché.
      const params = new URLSearchParams(window.location.search);
      setSearchQuery(params.get('q') || '');
      setActiveCategory('all');
      setOnlyFavorites(false);
    }
  }, []);

  React.useEffect(() => {
    applyRoute(parseRoute());
    const onPop = () => applyRoute(parseRoute());
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [applyRoute]);

  // Journal des visites (console admin → onglet « Visiteurs ») : une balise
  // par page consultée — chargement initial, navigations internes (pushRoute)
  // et retour/avant du navigateur. Les erreurs sont ignorées : le journal ne
  // doit jamais perturber la boutique. Le téléphone n'est jamais envoyé par le
  // client : il est résolu côté serveur depuis la session HttpOnly.
  React.useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    let lastPath = '';
    const sendVisit = () => {
      const path = window.location.pathname || '/';
      if (path === lastPath) return;
      lastPath = path;
      apiFetch('/api/visitors/track', { method: 'POST', body: { path } }).catch(() => {});
    };
    sendVisit();
    window.addEventListener('popstate', sendVisit);
    window.addEventListener('pkd:navigate', sendVisit);
    return () => {
      window.removeEventListener('popstate', sendVisit);
      window.removeEventListener('pkd:navigate', sendVisit);
    };
  }, []);

  // La fiche produit ouverte est TOUJOURS synchronisée sur le catalogue VIVANT
  // (la base de données modifiable depuis l'espace /gestion) : un prix, un
  // stock ou une photo changé dans l'admin s'affiche immédiatement sur le
  // site — y compris sur les fiches ouvertes par URL directe (/produit/:slug),
  // QR code ou lien partagé. Le pré-affichage instantané (INITIAL_PRODUCTS via
  // applyRoute) est remplacé dès que les données serveur sont là, et les
  // produits créés dans /gestion (absents du bundle statique) deviennent
  // ouvrables par URL.
  React.useEffect(() => {
    if (route.name !== 'product') return;
    const found = catalogData.products.find(
      (p) => p.slug === route.param || p.id === route.param
    );
    if (!found) return;
    // Comparaison fonctionnelle par identité : remplace la fiche statique
    // pré-affichée par la fiche vivante, et ne fait rien si la fiche ouverte
    // est déjà l'objet vivant (aucune boucle de rendu).
    setSelectedProduct((current) => (current === found ? current : found));
  }, [route, catalogData.products]);

  // SEO : données structurées Product + fil d'Ariane sur la fiche ouverte
  React.useEffect(() => {
    if (!selectedProduct) {
      document.getElementById('pkd-jsonld-product')?.remove();
      return;
    }
    injectJsonLd('pkd-jsonld-product', buildProductSchema(selectedProduct));
    injectJsonLd(
      'pkd-jsonld-breadcrumb',
      buildBreadcrumbSchema([
        { name: 'Accueil', url: '/' },
        { name: 'Catalogue', url: '/' },
        { name: selectedProduct.name, url: productPath(selectedProduct.slug || selectedProduct.id) },
      ])
    );
    // Le titre, la description, l'URL canonique et les balises Open Graph de la
    // fiche sont publiés par applyRouteMeta (effet centralisé plus bas).
  }, [selectedProduct]);

  // SEO : liste des produits de la page d'accueil (ItemList)
  React.useEffect(() => {
    if (route.name !== 'home' || !catalogData.products.length) return;
    injectJsonLd(
      'pkd-jsonld-itemlist',
      buildStoreItemListSchema(catalogData.products, catalogData.categories)
    );
  }, [route.name, catalogData.products, catalogData.categories]);

  // ---------------------------------------------------------------------------
  // SEO PAR ROUTE : titre, description, URL canonique, Open Graph et robots.
  // La boutique est une application servie par une coquille HTML unique : sans
  // ces balises propres à chaque URL, toutes les fiches produit, tous les
  // rayons et toutes les boutiques partenaires héritent du <link canonical> de
  // l'accueil et sont traités comme des doublons (donc désindexés par Google).
  // Une URL inconnue, une fiche retirée de la vente ou un rayon inexistant
  // affichent une vraie page introuvable, marquée noindex.
  // ---------------------------------------------------------------------------
  const routeContext = React.useMemo(() => {
    const categories = catalogData.categories || CATEGORIES;
    const city = route.name === 'ville' ? getCity(route.param) : null;
    const rawCategory =
      route.name === 'rayon' ? categories.find((c) => c.id === route.param) || null : null;
    const category = rawCategory
      ? {
          ...rawCategory,
          count: catalogData.products.filter((p) => p.category === rawCategory.id).length,
        }
      : null;
    // Une boutique partenaire sans article approuvé reste une page valide :
    // MarketplacePage gère lui-même le cas « boutique inconnue ».
    const shop =
      route.name === 'boutique'
        ? catalogData.products.find((p) => p.vendor?.slug === route.param)?.vendor || null
        : null;
    // Une fiche créée dans /gestion n'existe pas dans le bundle statique :
    // attendre la fin du chargement du catalogue vivant avant de conclure à une
    // page introuvable, sinon un 404 clignote à l'ouverture d'une fiche valide.
    const productMissing =
      route.name === 'product' && !selectedProduct && catalogData.loading === false;
    const missing =
      route.name === 'notFound' ||
      productMissing ||
      (route.name === 'rayon' && route.param !== 'all' && !category) ||
      (route.name === 'ville' && !city);
    return { city, category, shop, missing };
  }, [route, catalogData.products, catalogData.categories, catalogData.loading, selectedProduct]);

  React.useEffect(() => {
    const vendorSlugs = new Set();
    let partnerCount = 0;
    for (const p of catalogData.products) {
      if (p.vendorId) {
        partnerCount += 1;
        if (p.vendor?.slug) vendorSlugs.add(p.vendor.slug);
      }
    }
    applyRouteMeta(
      buildRouteMeta({
        route: routeContext.missing
          ? { name: 'notFound', param: route.param || (typeof window !== 'undefined' ? window.location.pathname : '/') }
          : route,
        product: selectedProduct,
        city: routeContext.city,
        category: routeContext.category,
        shop: routeContext.shop,
        productCount: catalogData.products.length,
        partnerCount,
        vendorCount: vendorSlugs.size,
        query: searchQuery,
      })
    );
  }, [route, routeContext, selectedProduct, catalogData.products, searchQuery]);

  React.useEffect(() => {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // ignore
    }
  }, [cart]);

  React.useEffect(() => {
    try {
      localStorage.setItem(FAV_STORAGE_KEY, JSON.stringify(favorites));
    } catch {
      // ignore
    }
  }, [favorites]);

  React.useEffect(() => {
    try {
      localStorage.setItem(ZONE_STORAGE_KEY, JSON.stringify(selectedZoneId));
    } catch {
      // ignore
    }
  }, [selectedZoneId]);

  const zones = catalogData.settings.deliveryZones || DELIVERY_ZONES;
  const selectedZone = zones.find((z) => z.id === selectedZoneId) || zones[0];
  const productsMap = new Map(catalogData.products.map((p) => [p.id, p]));
  const cartQtyMap = new Map(cart.map((c) => [c.productId, c.quantity]));
  const totalCartItems = cart.reduce((acc, c) => acc + c.quantity, 0);

  function handleAddToCart(product, qty = 1) {
    setCart((prev) => {
      const existing = prev.find((i) => i.productId === product.id);
      if (existing) {
        const nextQty = Math.min(product.stock, existing.quantity + qty);
        return prev.map((i) =>
          i.productId === product.id ? { ...i, quantity: nextQty } : i
        );
      }
      return [...prev, { productId: product.id, quantity: Math.min(product.stock, qty) }];
    });
  }

  // Ouvre une fiche produit et met l'URL à jour (/produit/:slug) pour le partage
  function openProduct(product) {
    setSelectedProduct(product);
    if (product?.slug) pushRoute(productPath(product.slug));
  }

  function closeProduct() {
    setSelectedProduct(null);
    // On revient à la page d'où la fiche a été ouverte (accueil, rayon ou ville)
    if (route.name === 'product') {
      pushRoute('/');
      setRoute({ name: 'home' });
    }
  }

  function handleBuyNow(product, qty = 1) {
    handleAddToCart(product, qty);
    setCartInitialStep('checkout');
    setCartOpen(true);
  }

  function handleUpdateCartQty(productId, nextQty) {
    if (nextQty <= 0) {
      setCart((prev) => prev.filter((i) => i.productId !== productId));
      return;
    }
    setCart((prev) =>
      prev.map((i) => (i.productId === productId ? { ...i, quantity: nextQty } : i))
    );
  }

  function handleRemoveFromCart(productId) {
    setCart((prev) => prev.filter((i) => i.productId !== productId));
  }

  function handleToggleFavorite(productId) {
    setFavorites((prev) =>
      prev.includes(productId) ? prev.filter((id) => id !== productId) : [...prev, productId]
    );
  }

  // Session client : on interroge /api/customer/session au démarrage pour
  // rétablir une éventuelle connexion (cookie HttpOnly, 12 h). Sans session,
  // tout le parcours reste identique à la boutique sans compte.
  React.useEffect(() => {
    let alive = true;
    apiFetch('/api/customer/session')
      .then((res) => {
        if (alive && res?.authenticated && res.customer) setCustomer(res.customer);
      })
      .catch(() => {
        // Aucune session : la commande invité reste le parcours par défaut.
      });
    return () => {
      alive = false;
    };
  }, []);

  // Recherche : l'état vit aussi dans l'URL (?q=...). Un lien de recherche peut
  // donc être partagé sur WhatsApp et le client arrive directement sur ses
  // résultats, sans retaper le mot.
  const handleSearchChange = React.useCallback(
    (value) => {
      setSearchQuery(value);
      if (typeof window === 'undefined') return;
      const q = String(value || '').trim();
      const onSearchRoute = route.name === 'search';
      if (q) {
        window.history.replaceState({}, '', searchPath(q));
        if (!onSearchRoute) applyRoute({ name: 'search' });
      } else if (onSearchRoute) {
        window.history.replaceState({}, '', '/');
        setRoute({ name: 'home' });
        setActiveCategory('all');
      }
    },
    [route.name, applyRoute]
  );

  function resetAllFilters() {
    setSearchQuery('');
    setActiveCategory('all');
    setPriceRangeId('all');
    setOnlyInStock(false);
    setOnlyPromos(false);
    setOnlyFavorites(false);
    setSelectedBrand('');
  }

  const activeRange = PRICE_RANGES.find((r) => r.id === priceRangeId) || PRICE_RANGES[0];
  const hasSearchQuery = Boolean(searchQuery.trim());

  // Scores de recherche (accents, pluriels, synonymes, fautes de frappe).
  // Calculés une seule fois par requête : le filtre et le tri s'appuient dessus.
  const searchScores = React.useMemo(() => {
    const q = searchQuery.trim();
    if (!q) return null;
    return scoreProductsSearch(catalogData.products, q, catalogData.categories);
  }, [catalogData.products, catalogData.categories, searchQuery]);

  // Produits associés de la fiche ouverte : autres articles du même rayon
  // (priorité aux articles mis en avant et en stock).
  const relatedProducts = React.useMemo(() => {
    if (!selectedProduct) return [];
    return catalogData.products
      .filter((p) => p.category === selectedProduct.category && p.id !== selectedProduct.id)
      .sort(
        (a, b) =>
          Number(b.featured) - Number(a.featured) ||
          Number(b.stock > 0) - Number(a.stock > 0) ||
          a.price - b.price
      )
      .slice(0, 4);
  }, [selectedProduct, catalogData.products]);

  // Nombre d'articles par rayon : affiché dans la colonne « Rayons » pour que
  // le commerçant comme le client voient que chaque section est bien remplie.
  const countByCategory = React.useMemo(() => {
    const counts = {};
    for (const p of catalogData.products) {
      counts[p.category || 'autres'] = (counts[p.category || 'autres'] || 0) + 1;
    }
    return counts;
  }, [catalogData.products]);

  // Facette « Marques » : marques réellement présentes dans le périmètre
  // affiché (rayon actif ou catalogue entier), tirées du nom des articles.
  const brandOptions = React.useMemo(() => {
    const scope = catalogData.products.filter(
      (p) => activeCategory === 'all' || p.category === activeCategory
    );
    const counts = new Map();
    for (const p of scope) {
      const brand = inferBrandName(p);
      if (!brand || brand === 'Pèrôkadô') continue;
      counts.set(brand, (counts.get(brand) || 0) + 1);
    }
    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, 12)
      .map(([name, count]) => ({ name, count }));
  }, [catalogData.products, activeCategory]);

  // La marque choisie doit rester disponible dans le rayon affiché : si elle
  // disparaît (changement de rayon), le filtre se relâche tout seul.
  React.useEffect(() => {
    if (selectedBrand && !brandOptions.some((b) => b.name === selectedBrand)) {
      setSelectedBrand('');
    }
  }, [brandOptions, selectedBrand]);

  // Rayons réellement remplis : un rayon vide (aucun article) n'est plus
  // proposé dans les menus, personne ne tombe sur une page sans produit.
  const visibleCategories = React.useMemo(
    () =>
      (catalogData.categories || CATEGORIES).filter(
        (cat) => cat.id === 'all' || (countByCategory[cat.id] || 0) > 0
      ),
    [catalogData.categories, countByCategory]
  );

  // Filtrage multi-critères + recherche multi-mots insensible aux accents sur tous les rayons
  const filteredProducts = catalogData.products
    .filter((p) => {
      if (onlyFavorites && !favorites.includes(p.id)) return false;
      if (!onlyFavorites && !hasSearchQuery && activeCategory !== 'all' && p.category !== activeCategory) {
        return false;
      }
      if (onlyPromos && !(p.compareAtPrice && p.compareAtPrice > p.price)) return false;
      if (onlyInStock && p.stock <= 0) return false;
      if (selectedBrand && inferBrandName(p) !== selectedBrand) return false;
      if (!hasSearchQuery && (p.price < activeRange.min || p.price > activeRange.max)) return false;
      if (hasSearchQuery) {
        return Boolean(searchScores && searchScores.has(p.id));
      }
      return true;
    })
    .sort((a, b) => {
      // Recherche : la pertinence passe devant, sauf si le client choisit un tri.
      if (hasSearchQuery && sortBy === 'featured' && searchScores) {
        const diff = (searchScores.get(b.id) || 0) - (searchScores.get(a.id) || 0);
        if (diff !== 0) return diff;
      }
      if (sortBy === 'price-asc') return a.price - b.price;
      if (sortBy === 'price-desc') return b.price - a.price;
      if (sortBy === 'discount') {
        const da = a.compareAtPrice ? (a.compareAtPrice - a.price) / a.compareAtPrice : 0;
        const db = b.compareAtPrice ? (b.compareAtPrice - b.price) / b.compareAtPrice : 0;
        return db - da;
      }
      return Number(b.featured) - Number(a.featured);
    });

  // Chargement progressif : on n'affiche que les N premiers résultats filtrés
  const arrivageProducts = filteredProducts.filter((product) => ARRIVAGE_IDS.has(product.id));
  const pagedProducts = filteredProducts.slice(0, visibleCount);
  const hasMore = filteredProducts.length > visibleCount;

  // Regroupement par catégorie lorsque la vue « Tous les rayons » est affichée
  const shouldGroupByCategory = activeCategory === 'all' && !hasSearchQuery && !onlyFavorites;
  const groupedCategories = React.useMemo(() => {
    if (!shouldGroupByCategory) return [];
    const cats = orderFestiveCategories(catalogData.categories || CATEGORIES).filter((c) => c.id !== 'all');
    const groups = cats
      .map((cat) => ({
        category: cat,
        items: filteredProducts.filter((p) => p.category === cat.id),
      }))
      .filter((g) => g.items.length > 0);
    const knownIds = new Set(cats.map((c) => c.id));
    const others = filteredProducts.filter((p) => !knownIds.has(p.category));
    if (others.length > 0) {
      groups.push({
        category: { id: 'autres', label: 'Autres produits', shortLabel: 'Autres' },
        items: others,
      });
    }
    return groups;
  }, [shouldGroupByCategory, catalogData.categories, filteredProducts]);

  // Toute modification de filtre ou de tri repart de la première page
  React.useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [activeCategory, priceRangeId, onlyInStock, onlyPromos, onlyFavorites, searchQuery, sortBy, selectedBrand]);

  const isNotFound = routeContext.missing;
  const showHero = !isNotFound && route.name === 'home' && !searchQuery.trim() && !onlyFavorites;
  const currentCity = routeContext.city;

  return (
    <div className="shop-shell min-h-screen flex flex-col bg-[#F6F3EC] text-[#0F1111]">
      <Header
        announcement={catalogData.settings.announcementBanner}
        cartCount={totalCartItems}
        favCount={favorites.length}
        searchQuery={searchQuery}
        onSearchChange={handleSearchChange}
        onOpenCart={() => {
          setCartInitialStep('cart');
          setCartOpen(true);
        }}
        onOpenTrack={() => setTrackOpen(true)}
        activeCategory={activeCategory}
        categories={orderFestiveCategories(visibleCategories)}
        onSelectCategory={(catId) => {
          setOnlyFavorites(false);
          setActiveCategory(catId);
        }}
        onlyFavorites={onlyFavorites}
        onToggleFavorites={(val) =>
          setOnlyFavorites((prev) => (typeof val === 'boolean' ? val : !prev))
        }
        onlyPromos={onlyPromos}
        onTogglePromos={(val) =>
          setOnlyPromos((prev) => (typeof val === 'boolean' ? val : !prev))
        }
        deliveryZones={zones}
        selectedZoneId={selectedZone.id}
        onSelectZone={setSelectedZoneId}
        whatsappNumber={catalogData.settings.whatsappNumber}
        products={catalogData.products}
        onSelectProduct={setSelectedProduct}
        customer={customer}
        onOpenAccount={() => setAccountOpen(true)}
        theme={theme}
        onToggleTheme={toggleTheme}
        onOpenRayonTour={() => setRayonTourOpen(true)}
      />

      {showHero && (
        <Hero
          products={catalogData.products}
          whatsappNumber={catalogData.settings.whatsappNumber}
          onSelectCategory={(catId) => {
            setOnlyFavorites(false);
            setOnlyPromos(false);
            setActiveCategory(catId);
          }}
          onSelectProduct={setSelectedProduct}
          onOpenPromos={() => {
            setOnlyFavorites(false);
            setActiveCategory('all');
            setOnlyPromos(true);
          }}
          onOpenTrack={() => setTrackOpen(true)}
          onOpenRayonTour={() => setRayonTourOpen(true)}
        />
      )}

      {/* PAGE VILLE : /ville/:slug — contenu local SEO + sélection produits */}
      {!isNotFound && route.name === 'ville' && currentCity && (
        <CityPage
          city={currentCity}
          products={catalogData.products}
          categories={catalogData.categories}
          onOpenProduct={openProduct}
          onOpenTrack={() => setTrackOpen(true)}
        />
      )}

      {/* MARCHÉ DES VENDEURS : /marketplace (vitrine) et /boutique/:slug
          (boutique d'un commerçant partenaire). Les articles partenaires sont
          déjà dans le catalogue chargé depuis /api/catalog : même panier,
          même livraison et même parcours de paiement que les articles Pèrôkadô. */}
      {!isNotFound && (route.name === 'marketplace' || route.name === 'boutique') && (
        <MarketplacePage
          products={catalogData.products}
          categories={catalogData.categories}
          shopSlug={route.name === 'boutique' ? route.param : null}
          selectedZone={selectedZone}
          favorites={favorites}
          cartQtyMap={cartQtyMap}
          onToggleFavorite={handleToggleFavorite}
          onAddToCart={handleAddToCart}
          onBuyNow={handleBuyNow}
          onOpenDetail={openProduct}
        />
      )}

      {/* PAGE INTROUVABLE (404) : URL inconnue, fiche retirée de la vente,
          rayon ou ville inexistant. Jamais le catalogue à la place — ce serait
          du contenu dupliqué pour Google et une impasse pour le client. */}
      {isNotFound && (
        <NotFoundPage
          path={typeof window !== 'undefined' ? window.location.pathname : '/'}
          products={catalogData.products}
          categories={catalogData.categories || CATEGORIES}
          whatsappNumber={catalogData.settings.whatsappNumber}
          onOpenTrack={() => setTrackOpen(true)}
        />
      )}

      {/* SECTION CATALOGUE STYLE AMAZON : COLONNE FILTRES À GAUCHE + GRILLE 4 COLONNES */}
      <main
        id="catalogue"
        className={`flex-1 max-w-[1500px] w-full mx-auto px-2 sm:px-6 pt-4 sm:pt-6 pb-10 ${
          isNotFound ||
          route.name === 'ville' ||
          route.name === 'marketplace' ||
          route.name === 'boutique'
            ? 'hidden'
            : ''
        }`}
      >
        {/* Bandeau info si la base de production Vercel attend encore DATABASE_URL */}
        {catalogData.error && (
          <div className="mb-5 p-3.5 rounded-md bg-white border-l-4 border-[#C6743B] shadow-xs flex items-start gap-3 text-xs text-[#0F1111]">
            <AlertTriangle className="w-4 h-4 text-[#A94E35] shrink-0 mt-0.5" />
            <div>
              <span className="font-bold">Mode aperçu catalogue activé :</span>{' '}
              <span className="text-[#565959]">
                Pour enregistrer des commandes réelles sur Vercel, connectez votre base Neon (
                <code>DATABASE_URL</code> + <code>ADMIN_PASSWORD</code>).
              </span>
            </div>
          </div>
        )}

        {/* Barre supérieure de résultats style Amazon ("1-16 sur 16 résultats pour...") */}
        <div className="bg-white border border-[#E6DFD2] rounded-md px-4 py-2.5 mb-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 shadow-2xs">
          <div className="text-xs sm:text-sm text-[#0F1111]">
            <span>
              <strong>{filteredProducts.length}</strong> résultat
              {filteredProducts.length > 1 ? 's' : ''} dans{' '}
              <strong className="text-[#A94E35]">
                {onlyFavorites
                  ? 'Ma liste d’envies'
                  : onlyPromos
                  ? 'Ventes Flash & Promotions'
                  : catalogData.categories.find((c) => c.id === activeCategory)?.label ||
                    'Tous les produits'}
              </strong>
            </span>
            {searchQuery.trim() && (
              <span>
                {' '}
                pour <strong className="text-[#A94E35]">« {searchQuery.trim()} »</strong>
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 self-end sm:self-auto">
            <label
              htmlFor="amz-sort"
              className="text-xs text-[#565959] flex items-center gap-1 font-medium"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Trier par :</span>
            </label>
            <select
              id="amz-sort"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="px-3 py-1 rounded-md bg-[#EEE9DF] hover:bg-[#E7E0D3] border border-[#E6DFD2] text-xs font-medium text-[#0F1111] focus:outline-none cursor-pointer"
            >
              <option value="featured">Mis en avant</option>
              <option value="discount">Meilleures remises</option>
              <option value="price-asc">Prix : par ordre croissant</option>
              <option value="price-desc">Prix : par ordre décroissant</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* COLONNE GAUCHE DE FILTRES FACETTÉS COMME SUR AMAZON (lg:col-span-3 xl:col-span-2) */}
          <aside className="lg:col-span-3 xl:col-span-2 bg-white border border-[#E6DFD2] rounded-md p-4 text-xs">
            {/* Bascule « Filtres & rayons » : visible uniquement sous lg, où
                la colonne de filtres s'affiche au-dessus de la grille. */}
            <button
              type="button"
              onClick={() => setMobileFiltersOpen((open) => !open)}
              aria-expanded={mobileFiltersOpen}
              className="w-full lg:hidden flex items-center justify-between gap-2 py-2 px-3 mb-3 rounded border border-[#E6DFD2] bg-[#F8F5EE] text-[#0F1111] font-bold text-sm cursor-pointer"
            >
              <span className="inline-flex items-center gap-2">
                <SlidersHorizontal className="w-4 h-4 text-[#1F7055]" />
                Filtres &amp; rayons
              </span>
              <ChevronDown
                className={`w-4 h-4 text-[#565959] transition-transform ${
                  mobileFiltersOpen ? 'rotate-180' : ''
                }`}
              />
            </button>
            <div
              className={`${mobileFiltersOpen ? 'block' : 'hidden'} lg:block space-y-5`}
            >
            {/* Rayons */}
            <div>
              <h3 className="font-bold text-sm text-[#0F1111] mb-2">Rayons</h3>
              <ul className="space-y-1.5">
                {catalogData.categories
                  .filter((cat) => cat.id === 'all' || (countByCategory[cat.id] || 0) > 0)
                  .map((cat) => {
                    const active = !onlyFavorites && activeCategory === cat.id;
                    const count =
                      cat.id === 'all'
                        ? catalogData.products.length
                        : countByCategory[cat.id] || 0;
                    return (
                      <li key={cat.id} className="flex items-baseline justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setOnlyFavorites(false);
                            setActiveCategory(cat.id);
                          }}
                          className={`text-left hover:text-[#A94E35] cursor-pointer ${
                            active ? 'font-bold text-[#A94E35]' : 'text-[#0F1111]'
                          }`}
                        >
                          {active ? '› ' : ''}
                          {cat.label}
                        </button>
                        <span className="shrink-0 text-[10px] font-bold text-[#8A8F8F]">
                          {count}
                        </span>
                      </li>
                    );
                  })}
              </ul>
            </div>

            {/* Offres et disponibilité */}
            <div className="pt-4 border-t border-[#F6F3EC] space-y-2">
              <h3 className="font-bold text-sm text-[#0F1111] mb-1">Offres & Stock</h3>
              <label className="flex items-center gap-2 cursor-pointer text-[#0F1111] hover:text-[#A94E35]">
                <input
                  type="checkbox"
                  checked={onlyPromos}
                  onChange={(e) => setOnlyPromos(e.target.checked)}
                  className="rounded border-[#888C8C] accent-[#E67A00]"
                />
                <span className="inline-flex items-center gap-1 font-medium">
                  <Flame className="w-3.5 h-3.5 text-[#CC0C39]" />
                  Ventes Flash & Promos
                </span>
              </label>

              <label className="flex items-center gap-2 cursor-pointer text-[#0F1111] hover:text-[#A94E35]">
                <input
                  type="checkbox"
                  checked={onlyInStock}
                  onChange={(e) => setOnlyInStock(e.target.checked)}
                  className="rounded border-[#888C8C] accent-[#E67A00]"
                />
                <span>En stock immédiat</span>
              </label>

              <label className="flex items-center gap-2 cursor-pointer text-[#0F1111] hover:text-[#A94E35]">
                <input
                  type="checkbox"
                  checked={onlyFavorites}
                  onChange={(e) => setOnlyFavorites(e.target.checked)}
                  className="rounded border-[#888C8C] accent-[#E67A00]"
                />
                <span>Ma liste d’envies ({favorites.length})</span>
              </label>
            </div>

            {/* Facette MARQUES : marque réellement présente dans le rayon */}
            {brandOptions.length > 0 && (
              <div className="pt-4 border-t border-[#F6F3EC]">
                <h3 className="font-bold text-sm text-[#0F1111] mb-2">Marques</h3>
                <ul className="space-y-1.5">
                  {brandOptions.map((brand) => {
                    const active = selectedBrand === brand.name;
                    return (
                      <li key={brand.name} className="flex items-baseline justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => setSelectedBrand(active ? '' : brand.name)}
                          className={`text-left hover:text-[#A94E35] cursor-pointer ${
                            active ? 'font-bold text-[#A94E35]' : 'text-[#0F1111]'
                          }`}
                        >
                          {active ? '✓ ' : ''}
                          {brand.name}
                        </button>
                        <span className="shrink-0 text-[10px] font-bold text-[#8A8F8F]">
                          {brand.count}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}

            {/* QUINCAILLERIE : recherches par usage, conseil WhatsApp et guide local */}
            {activeCategory === 'quincaillerie-btp' && (
              <div className="pt-4 border-t border-[#F6F3EC] space-y-2.5">
                <h3 className="font-bold text-sm text-[#0F1111]">Usages courants</h3>
                <p className="text-[11px] text-[#565959]">
                  Trouvez l’outil ou la pièce adaptée à votre chantier :
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {QUINCAILLERIE_USAGES.map((usage) => (
                    <button
                      key={usage}
                      type="button"
                      onClick={() => {
                        setSelectedBrand('');
                        handleSearchChange(usage);
                        document
                          .getElementById('catalogue')
                          ?.scrollIntoView({ behavior: 'smooth' });
                      }}
                      className="px-2.5 py-1 rounded-full bg-[#F8F5EE] hover:bg-[#EEE9DF] border border-[#E6DFD2] text-[11px] font-semibold text-[#0F1111] cursor-pointer"
                    >
                      {usage}
                    </button>
                  ))}
                </div>
                <a
                  href={buildWhatsappServiceUrl(
                    catalogData.settings.whatsappNumber,
                    'Bonjour Pèrôkadô, je souhaite un conseil avant d’acheter en quincaillerie / BTP (outil, matière ou référence).'
                  )}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-[#1F7055] hover:text-[#A94E35] underline"
                >
                  <MessageCircle className="w-3.5 h-3.5 text-[#25D366]" />
                  <span>Demander conseil (WhatsApp)</span>
                </a>
                <a
                  href="/guides/quincaillerie-daloa.html"
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-[#A94E35] hover:text-[#1F7055] underline"
                >
                  <span>📖 Guide d’achat quincaillerie à Daloa</span>
                </a>
              </div>
            )}

            {/* Tranches de prix */}
            <div className="pt-4 border-t border-[#F6F3EC]">
              <h3 className="font-bold text-sm text-[#0F1111] mb-2">Prix</h3>
              <ul className="space-y-1.5">
                {PRICE_RANGES.map((range) => {
                  const active = priceRangeId === range.id;
                  return (
                    <li key={range.id}>
                      <button
                        type="button"
                        onClick={() => setPriceRangeId(range.id)}
                        className={`text-left hover:text-[#A94E35] cursor-pointer ${
                          active ? 'font-bold text-[#A94E35]' : 'text-[#0F1111]'
                        }`}
                      >
                        {active ? '✓ ' : ''}
                        {range.label}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>

            {/* Rappel Livraison & Paiement */}
            <div className="pt-4 border-t border-[#F6F3EC] space-y-2 text-[11px] text-[#565959]">
              <p className="font-bold text-[#0F1111] flex items-center gap-1.5">
                <Truck className="w-3.5 h-3.5 text-[#A94E35]" />
                <span>Tarifs de base</span>
              </p>
              <p>• Daloa Commune : 1 000 F</p>
              <p>• Daloa Périphérie : 1 500 F</p>
              <p>• Expédition alentours : 2 000 F</p>
              <p className="italic">Aucune livraison gratuite (selon taille et poids).</p>
              <button
                type="button"
                onClick={() => setTrackOpen(true)}
                className="mt-1 inline-flex items-center gap-1 font-semibold text-[#1F7055] hover:text-[#A94E35] hover:underline cursor-pointer"
              >
                <QrCode className="w-3.5 h-3.5" />
                <span>Suivi Colis Code QR</span>
              </button>
            </div>

            {(activeCategory !== 'all' ||
              priceRangeId !== 'all' ||
              onlyPromos ||
              onlyInStock ||
              onlyFavorites ||
              selectedBrand ||
              searchQuery) && (
              <button
                type="button"
                onClick={resetAllFilters}
                className="w-full py-1.5 px-3 rounded-full bg-[#EEE9DF] hover:bg-[#E7E0D3] border border-[#E6DFD2] text-[#0F1111] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Réinitialiser les filtres</span>
              </button>
            )}
            </div>
          </aside>

          {/* GRILLE PRINCIPALE PRODUITS HAUTE DENSITÉ STYLE AMAZON (4 colonnes sur desktop) */}
          <div className="lg:col-span-9 xl:col-span-10">
            {filteredProducts.length === 0 ? (
              <div className="bg-white rounded-md p-12 text-center border border-[#E6DFD2] space-y-3">
                <p className="text-lg font-bold text-[#0F1111]">
                  Aucun article ne correspond aux filtres sélectionnés
                </p>
                <p className="text-xs sm:text-sm text-[#565959]">
                  {hasSearchQuery
                    ? `Aucun article du catalogue ne correspond à « ${searchQuery.trim()} ». Vérifiez l’orthographe, essayez un mot plus court, ou demandez-nous l’article : il peut être commandé sur mesure.`
                    : 'Essayez un terme plus général ou réinitialisez les filtres de rayon et de prix.'}
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={resetAllFilters}
                    className="px-5 py-2 rounded-full bg-[#E8BD69] hover:bg-[#D7A74F] border border-[#D5A34A] text-[#0F1111] text-xs font-bold cursor-pointer"
                  >
                    Voir tout le catalogue
                  </button>
                  <a
                    href={buildWhatsappServiceUrl(
                      catalogData.settings.whatsappNumber,
                      hasSearchQuery
                        ? `Bonjour Pèrôkadô, je cherche : « ${searchQuery.trim()} ». Est-ce disponible ?`
                        : 'Bonjour Pèrôkadô, je cherche un article qui n’est pas sur le site.'
                    )}
                    target="_blank"
                    rel="noreferrer"
                    className="px-5 py-2 rounded-full bg-[#12A150] hover:bg-[#0F8B45] text-white text-xs font-bold cursor-pointer inline-flex items-center gap-1.5"
                  >
                    <MessageCircle className="w-4 h-4" />
                    Demander sur WhatsApp
                  </a>
                </div>
              </div>
            ) : shouldGroupByCategory ? (
              <div className="space-y-8">
                {arrivageProducts.length > 0 && (
                  <section aria-labelledby="nouvel-arrivage-title" className="space-y-3">
                    <div className="bg-white border border-[#E6DFD2] rounded-md px-4 py-3 shadow-2xs">
                      <h3 id="nouvel-arrivage-title" className="text-base sm:text-lg font-extrabold text-[#0F1111]">Nouvel arrivage : chaussures et montres</h3>
                      <p className="text-xs text-[#565959]">Découvrez tous les modèles et coloris de cet arrivage.</p>
                    </div>
                    <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-2.5 sm:gap-4">
                      {arrivageProducts.map((product) => (
                        <ProductCard
                          key={product.id}
                          product={product}
                          isFavorite={favorites.includes(product.id)}
                          onToggleFavorite={handleToggleFavorite}
                          onAddToCart={handleAddToCart}
                          onBuyNow={handleBuyNow}
                          onOpenDetail={openProduct}
                          inCartQty={cartQtyMap.get(product.id) || 0}
                          selectedZone={selectedZone}
                        />
                      ))}
                    </div>
                  </section>
                )}
                {groupedCategories.map(({ category, items }) => (
                  <section key={category.id} id={`cat-${category.id}`} className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 bg-white border border-[#E6DFD2] rounded-md px-4 py-2.5 shadow-2xs">
                      <div className="flex items-center gap-2.5">
                        <h3 className="text-base sm:text-lg font-extrabold text-[#0F1111]">
                          {category.label}
                        </h3>
                        <span className="px-2 py-0.5 rounded-full bg-[#EEE9DF] border border-[#E6DFD2] text-[11px] font-bold text-[#565959]">
                          {items.length} article{items.length > 1 ? 's' : ''}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setOnlyFavorites(false);
                          setActiveCategory(category.id);
                          document.getElementById('catalogue')?.scrollIntoView({ behavior: 'smooth' });
                        }}
                        className="text-xs font-bold text-[#1F7055] hover:text-[#A94E35] hover:underline cursor-pointer"
                      >
                        Voir les {items.length} articles →
                      </button>
                    </div>
                    <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-2.5 sm:gap-4">
                      {items.slice(0, 8).map((product) => (
                        <ProductCard
                          key={product.id}
                          product={product}
                          isFavorite={favorites.includes(product.id)}
                          onToggleFavorite={handleToggleFavorite}
                          onAddToCart={handleAddToCart}
                          onBuyNow={handleBuyNow}
                          onOpenDetail={openProduct}
                          inCartQty={cartQtyMap.get(product.id) || 0}
                          selectedZone={selectedZone}
                        />
                      ))}
                    </div>
                  </section>
                ))}
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-2.5 sm:gap-4">
                  {pagedProducts.map((product) => (
                    <ProductCard
                      key={product.id}
                      product={product}
                      isFavorite={favorites.includes(product.id)}
                      onToggleFavorite={handleToggleFavorite}
                      onAddToCart={handleAddToCart}
                      onBuyNow={handleBuyNow}
                      onOpenDetail={openProduct}
                      inCartQty={cartQtyMap.get(product.id) || 0}
                      selectedZone={selectedZone}
                    />
                  ))}
                </div>

                {/* Pagination : chargement progressif par tranches de 24 */}
                <div className="mt-6 space-y-2">
                  <p className="text-center text-[11px] text-[#565959]">
                    {Math.min(visibleCount, filteredProducts.length)} article
                    {Math.min(visibleCount, filteredProducts.length) > 1 ? 's' : ''} affiché
                    {Math.min(visibleCount, filteredProducts.length) > 1 ? 's' : ''} sur{' '}
                    {filteredProducts.length}
                  </p>
                  {hasMore && (
                    <div className="flex justify-center">
                      <button
                        type="button"
                        onClick={() => setVisibleCount((n) => n + PAGE_SIZE)}
                        className="px-6 py-2.5 rounded-full bg-[#E8BD69] hover:bg-[#D7A74F] border border-[#D5A34A] text-[#0F1111] text-xs font-bold cursor-pointer shadow-2xs"
                      >
                        Afficher {Math.min(PAGE_SIZE, filteredProducts.length - visibleCount)} articles
                        de plus
                      </button>
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      </main>

      <Footer
        whatsappNumber={catalogData.settings.whatsappNumber}
        shippingDisclaimer={catalogData.settings.shippingDisclaimer}
        deliveryZones={zones}
        onOpenTrack={() => setTrackOpen(true)}
        onOpenLegal={(tabId) => setLegalTab(tabId || 'mentions')}
        onManageCookies={() => setForceCookieBanner(true)}
        onSelectCategory={(catId) => {
          setOnlyFavorites(false);
          setOnlyPromos(false);
          setActiveCategory(catId);
        }}
      />

      <LegalModal
        openTab={legalTab}
        onClose={() => setLegalTab(null)}
        onSelectTab={setLegalTab}
        whatsappNumber={catalogData.settings.whatsappNumber}
        onResetCookies={() => setForceCookieBanner(true)}
      />

      <CookieConsentBanner
        visible={!cookieConsent || forceCookieBanner}
        onAcceptAll={() => {
          setCookieConsent(saveCookieConsent('all'));
          setForceCookieBanner(false);
        }}
        onEssentialOnly={() => {
          setCookieConsent(saveCookieConsent('essential'));
          setForceCookieBanner(false);
        }}
        onOpenPolicy={() => setLegalTab('cookies')}
      />

      {/* VISITE GUIDÉE 3D DES RAYONS : carrousel des 13 rayons, entrée directe dans le rayon */}
      {rayonTourOpen && (
        <RayonTour
          products={catalogData.products}
          onClose={() => setRayonTourOpen(false)}
          onSelectCategory={(catId) => {
            setOnlyFavorites(false);
            setOnlyPromos(false);
            setSearchQuery('');
            setActiveCategory(catId);
            window.setTimeout(() => {
              document
                .getElementById('catalogue')
                ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }, 80);
          }}
        />
      )}

      <ProductDetailModal
        product={selectedProduct}
        onClose={closeProduct}
        onAddToCart={handleAddToCart}
        onBuyNow={handleBuyNow}
        selectedZone={selectedZone}
        whatsappNumber={catalogData.settings.whatsappNumber}
        paymentMethods={catalogData.settings.paymentMethods || []}
        relatedProducts={relatedProducts}
        onSelectRelated={(p) => setSelectedProduct(p)}
      />

      <AccountModal
        open={accountOpen}
        onClose={() => setAccountOpen(false)}
        customer={customer}
        onAuthChange={setCustomer}
        whatsappNumber={catalogData.settings.whatsappNumber}
      />

      <CartDrawer
        open={cartOpen}
        initialStep={cartInitialStep}
        onClose={() => setCartOpen(false)}
        cartItems={cart}
        productsMap={productsMap}
        onUpdateQty={handleUpdateCartQty}
        onRemoveItem={handleRemoveFromCart}
        onClearCart={() => setCart([])}
        settings={catalogData.settings}
        selectedZoneId={selectedZone.id}
        onSelectZone={setSelectedZoneId}
        customer={customer}
        onOrderSuccess={loadCatalog}
        onOpenDirectTrack={(trackInfo) => {
          setInitialTrack(trackInfo);
          setTrackOpen(true);
        }}
      />

      <OrderTrackerModal
        open={trackOpen}
        onClose={() => setTrackOpen(false)}
        initialTrack={initialTrack}
        whatsappNumber={catalogData.settings.whatsappNumber}
      />

      <a
        className="whatsapp-float"
        href={buildWhatsappServiceUrl(catalogData.settings.whatsappNumber, 'Bonjour, je souhaite contacter le service client Pèrôkadô.')}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Contacter le service client sur WhatsApp"
        title="Service client WhatsApp"
      >
        <MessageCircle aria-hidden="true" className="whatsapp-float__icon" />
        <span className="whatsapp-float__label">Besoin d’aide ? <strong>WhatsApp</strong></span>
      </a>
    </div>
  );
}
