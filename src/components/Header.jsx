import React from 'react';
import {
  ShoppingCart,
  Search,
  MapPin,
  Heart,
  QrCode,
  Menu,
  X,
  Flame,
  MessageCircle,
  Check,
  ChevronDown,
  ShieldCheck,
  Store,
  User,
  Moon,
  Rotate3d,
  Sun,
} from 'lucide-react';
import { formatFcfa, searchProducts } from '../../shared/catalog.js';
import { buildWhatsappServiceUrl } from '../lib/api.js';

export function Header({
  announcement,
  cartCount,
  favCount,
  searchQuery,
  onSearchChange,
  onOpenCart,
  onOpenTrack,
  activeCategory,
  categories,
  onSelectCategory,
  onlyFavorites,
  onToggleFavorites,
  onlyPromos,
  onTogglePromos,
  deliveryZones = [],
  selectedZoneId,
  onSelectZone,
  whatsappNumber,
  products = [],
  onSelectProduct,
  customer = null,
  onOpenAccount,
  theme = 'light',
  onToggleTheme,
  onOpenRayonTour,
}) {
  const [zoneModalOpen, setZoneModalOpen] = React.useState(false);
  const [drawerOpen, setDrawerOpen] = React.useState(false);
  const [searchFocused, setSearchFocused] = React.useState(false);

  const currentZone =
    deliveryZones.find((z) => z.id === selectedZoneId) ||
    deliveryZones[0] || {
      shortName: 'Daloa Commune',
      fee: 1000,
      eta: 'Livraison 1h–3h',
    };

  // Suggestions d'autocomplétion instantanée (multi-mots, insensible aux accents)
  const suggestions = React.useMemo(() => {
    const q = (searchQuery || '').trim();
    if (!q) return [];
    return searchProducts(products, q, categories).slice(0, 8);
  }, [products, searchQuery, categories]);

  function scrollToCatalog() {
    document.getElementById('catalogue')?.scrollIntoView({ behavior: 'smooth' });
  }

  return (
    <>
      <header className="sticky top-0 z-40 shadow-md">
        {/* 1. BARRE PRINCIPALE #252820 (Style Amazon) */}
        <div className="bg-[#252820] text-white">
          <div className="max-w-[1500px] mx-auto px-2 sm:px-4 py-2 flex items-center gap-1 sm:gap-3 min-w-0">
            {/* Bouton Menu Mobile */}
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="lg:hidden p-2 rounded-sm border border-transparent hover:border-white text-white cursor-pointer"
              aria-label="Ouvrir le menu des rayons"
            >
              <Menu className="w-6 h-6" />
            </button>

            {/* Logo Pèrôkadô */}
            <a
              href="#"
              onClick={(e) => {
                e.preventDefault();
                onSelectCategory('all');
                if (onlyPromos) onTogglePromos?.(false);
                if (onlyFavorites) onToggleFavorites?.(false);
                onSearchChange('');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="flex items-center gap-2 px-2 py-1 rounded-sm border border-transparent hover:border-white shrink-0 transition"
            >
              <img
                src="/images/icon-512.png"
                alt="Logo Pèrôkadô"
                className="w-9 h-9 sm:w-10 sm:h-10 rounded-lg object-contain shrink-0 drop-shadow-sm"
              />
              <div className="leading-none min-w-0">
                <div className="flex items-baseline gap-0.5">
                  <span className="hidden min-[360px]:inline text-base sm:text-xl font-extrabold tracking-tight text-white truncate">
                    pèrôkadô
                  </span>
                  <span className="hidden min-[360px]:inline text-xs font-bold text-[#C6743B]">
                    .com
                  </span>
                </div>
                <span className="hidden sm:block text-[10px] text-[#CCCCCC] font-medium">
                  Daloa &amp; Expédition
                </span>
              </div>
            </a>

            {/* Sélecteur d'adresse / Zone de livraison style Amazon "Livrer à..." */}
            <button
              type="button"
              onClick={() => setZoneModalOpen(true)}
              className="hidden md:flex items-center gap-1.5 px-2.5 py-1.5 rounded-sm border border-transparent hover:border-white text-left shrink-0 cursor-pointer transition"
              title="Choisir votre ville ou quartier de livraison"
            >
              <MapPin className="w-4 h-4 text-white mt-2 shrink-0" />
              <div className="leading-tight">
                <span className="block text-[11px] text-[#CCCCCC]">
                  Livrer à · dès {formatFcfa(currentZone.fee)}
                </span>
                <span className="flex items-center gap-0.5 text-xs sm:text-sm font-bold text-white">
                  {currentZone.shortName}
                  <ChevronDown className="w-3.5 h-3.5 text-[#CCCCCC]" />
                </span>
              </div>
            </button>

            {/* GRANDE BARRE DE RECHERCHE CENTRALE COMBINÉE (Rayon + Input + Bouton Orange #FEBD69).
                min-w-0 : la barre peut se comprimer au lieu de faire déborder
                tout le bandeau entre sm et lg. */}
            <div className="hidden sm:flex flex-1 relative min-w-0">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setSearchFocused(false);
                  scrollToCatalog();
                }}
                className="flex w-full h-10 rounded-md overflow-hidden focus-within:ring-3 focus-within:ring-[#C6743B]"
              >
                <select
                  aria-label="Filtrer par rayon"
                  value={activeCategory}
                  onChange={(e) => {
                    onSelectCategory(e.target.value);
                    scrollToCatalog();
                  }}
                  className="bg-[#E6E6E6] hover:bg-[#D4D4D4] text-[#0F1111] text-xs font-medium px-2.5 border-r border-[#CDCDCD] focus:outline-none cursor-pointer max-w-[140px] truncate"
                >
                  {categories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.shortLabel || cat.label}
                    </option>
                  ))}
                </select>

                <div className="relative flex-1 bg-white">
                  <input
                    type="search"
                    value={searchQuery}
                    onFocus={() => setSearchFocused(true)}
                    onBlur={() => setTimeout(() => setSearchFocused(false), 180)}
                    onChange={(e) => onSearchChange(e.target.value)}
                    placeholder="Rechercher sur Pèrôkadô (perceuse INGCO, WC FRENCIA, pompe forage, sucrier inox, TV 58&quot;, moto Apsonic…)"
                    className="w-full h-full min-w-0 px-3.5 text-sm text-[#0F1111] placeholder:text-[#6F7373] focus:outline-none"
                  />
                </div>

                <button
                  type="submit"
                  className="bg-[#FEBD69] hover:bg-[#F3A847] text-[#252820] px-4 flex items-center justify-center transition cursor-pointer"
                  aria-label="Rechercher"
                >
                  <Search className="w-5 h-5 stroke-[2.5]" />
                </button>
              </form>

              {/* Menu déroulant d'autocomplétion directe avec vignettes produit */}
              {searchFocused && suggestions.length > 0 && (
                <div className="absolute left-0 right-0 top-11 bg-white text-[#0F1111] rounded-md shadow-2xl border border-[#E6DFD2] overflow-hidden z-50">
                  {suggestions.map((prod) => (
                    <button
                      key={prod.id}
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        setSearchFocused(false);
                        onSelectProduct?.(prod);
                      }}
                      className="w-full flex items-center gap-3 px-3.5 py-2.5 hover:bg-[#F8F5EE] border-b border-[#F6F3EC] last:border-none text-left cursor-pointer"
                    >
                      <img
                        src={prod.imageUrl}
                        alt=""
                        className="w-9 h-9 object-contain bg-white rounded border border-[#F6F3EC] shrink-0"
                      />
                      <div className="flex-1 min-w-0">
                        <p className="text-xs sm:text-sm font-medium text-[#0F1111] truncate">
                          {prod.name}
                        </p>
                        <p className="text-[11px] text-[#565959] truncate">{prod.shortDescription}</p>
                      </div>
                      <span className="text-xs font-bold text-[#B12704] shrink-0">
                        {formatFcfa(prod.price)}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Actions droites style Amazon : Favoris, Suivi QR, Panier */}
            {/* Sur petit écran, seules les icônes des actions toujours visibles
                (Compte, Rayons 3D, Thème, Panier) occupent la rangée : les
                libellés ne réapparaissent qu'en desktop. Tout libellé visible
                dès 400 px fait déborder le bandeau (panier coupé à droite). */}
            <div className="flex items-center gap-0.5 sm:gap-1 ml-auto">
              {/* Favoris / Liste d'envies */}
              <button
                type="button"
                onClick={() => {
                  onToggleFavorites();
                  scrollToCatalog();
                }}
                className={`hidden xl:flex flex-col justify-center px-2.5 py-1 rounded-sm border transition cursor-pointer ${
                  onlyFavorites
                    ? 'border-[#C6743B] bg-[#41463A]'
                    : 'border-transparent hover:border-white'
                }`}
              >
                <span className="text-[11px] text-[#CCCCCC] leading-none">Liste d’envies</span>
                <span className="text-xs font-bold text-white flex items-center gap-1 mt-0.5">
                  <Heart
                    className={`w-3.5 h-3.5 ${
                      onlyFavorites || favCount > 0 ? 'fill-[#C6743B] text-[#C6743B]' : ''
                    }`}
                  />
                  Favoris ({favCount})
                </span>
              </button>

              {/* Retours & Commandes -> Suivi Colis Code QR.
                  Masqué sous lg : la sous-barre (défilante) et le tiroir mobile
                  proposent déjà « Suivre mon colis (QR) », ce qui évite le
                  débordement de la barre d'icônes sur petit écran. */}
              <button
                type="button"
                onClick={onOpenTrack}
                className="hidden lg:flex flex-col justify-center px-2 sm:px-2.5 py-1 rounded-sm border border-transparent hover:border-white text-left cursor-pointer transition"
                title="Suivre ma marchandise en direct avec Référence ou Code QR"
              >
                <span className="hidden sm:block text-[11px] text-[#CCCCCC] leading-none">
                  Suivi en direct
                </span>
                <span className="text-[11px] sm:text-xs font-bold text-white flex items-center gap-1 mt-0.5 whitespace-nowrap">
                  <QrCode className="w-4 h-4 text-[#C6743B] shrink-0" />
                  <span className="hidden min-[400px]:inline">Commandes &amp; QR</span>
                  <span className="min-[400px]:hidden">Suivi</span>
                </span>
              </button>

              {/* MON COMPTE — compte client FACULTATIF (téléphone + mot de passe).
                  La commande sans compte reste le parcours par défaut au panier. */}
              <button
                type="button"
                onClick={onOpenAccount}
                className="flex flex-col justify-center px-1.5 lg:px-2.5 py-1 rounded-sm border border-transparent hover:border-white text-left cursor-pointer transition"
                title="Mon compte : connexion et inscription par téléphone (facultatif)"
                aria-label="Mon compte"
              >
                <span className="hidden lg:block text-[11px] text-[#CCCCCC] leading-none">
                  {customer ? 'Bienvenue' : 'Compte facultatif'}
                </span>
                <span className="text-[11px] sm:text-xs font-bold text-white flex items-center gap-1 mt-0.5 whitespace-nowrap">
                  <User
                    className={`w-4 h-4 shrink-0 ${
                      customer ? 'text-[#E8BD69]' : 'text-[#C6743B]'
                    }`}
                  />
                  <span className="hidden lg:inline">
                    {customer ? customer.firstName || 'Mon compte' : 'Mon compte'}
                  </span>
                </span>
              </button>

              {/* ESPACE VENDEUR — Marketplace : accès direct à la console du
                  commerçant partenaire, placé juste avant le chariot. */}
              <a
                href="/vendeur"
                className="hidden lg:flex flex-col justify-center px-2 sm:px-2.5 py-1 rounded-sm border border-[#C6743B]/60 bg-[#41463A] hover:bg-[#C6743B] hover:border-[#C6743B] group text-left transition"
                title="Marketplace Pèrôkadô — vendez vos produits, gérez votre boutique, vous fixez votre prix"
              >
                <span className="hidden sm:block text-[11px] text-[#C6743B] group-hover:text-[#252820] leading-none font-semibold">
                  Marketplace
                </span>
                <span className="text-[11px] sm:text-xs font-bold text-white group-hover:text-[#252820] flex items-center gap-1 mt-0.5 whitespace-nowrap">
                  <Store className="w-4 h-4 text-[#C6743B] group-hover:text-[#252820] shrink-0" />
                  <span className="hidden min-[400px]:inline">Espace vendeur</span>
                  <span className="min-[400px]:hidden">Vendre</span>
                </span>
              </a>


              {/* VISITE GUIDÉE 3D DES RAYONS */}
              {onOpenRayonTour && (
                <button
                  type="button"
                  onClick={onOpenRayonTour}
                  title="Visite guidée 3D des rayons"
                  aria-label="Ouvrir la visite guidée 3D des rayons"
                  className="flex flex-col justify-center px-1.5 lg:px-2.5 py-1 rounded-sm border border-transparent hover:border-white text-left cursor-pointer transition"
                >
                  <span className="hidden min-[1400px]:block text-[11px] text-[#CCCCCC] leading-none">
                    Visite guidée
                  </span>
                  <span className="text-[11px] sm:text-xs font-bold text-white flex items-center gap-1 mt-0.5 whitespace-nowrap">
                    <Rotate3d className="w-4 h-4 text-[#E8BD69] shrink-0" />
                    <span className="hidden min-[1400px]:inline">Rayons 3D</span>
                  </span>
                </button>
              )}

              {/* BASCULE THÈME CLAIR / SOMBRE — persistée (localStorage) */}
              <button
                type="button"
                onClick={onToggleTheme}
                className="flex flex-col justify-center px-1.5 lg:px-2.5 py-1 rounded-sm border border-transparent hover:border-white text-left cursor-pointer transition"
                title={theme === 'dark' ? 'Passer en mode clair' : 'Passer en mode sombre'}
                aria-pressed={theme === 'dark'}
                aria-label={theme === 'dark' ? 'Activer le mode clair' : 'Activer le mode sombre'}
              >
                <span className="hidden min-[1400px]:block text-[11px] text-[#CCCCCC] leading-none">
                  {theme === 'dark' ? 'Mode sombre' : 'Mode clair'}
                </span>
                <span className="text-[11px] sm:text-xs font-bold text-white flex items-center gap-1 mt-0.5 whitespace-nowrap">
                  {theme === 'dark' ? (
                    <Sun className="w-4 h-4 text-[#E8BD69] shrink-0" />
                  ) : (
                    <Moon className="w-4 h-4 text-[#E8BD69] shrink-0" />
                  )}
                  <span className="hidden min-[1400px]:inline">
                    {theme === 'dark' ? 'Clair' : 'Sombre'}
                  </span>
                </span>
              </button>

              {/* Panier Amazon emblématique avec compteur orange */}
              <button
                type="button"
                onClick={onOpenCart}
                className="relative flex items-end gap-1 px-2.5 py-1.5 rounded-sm border border-transparent hover:border-white cursor-pointer transition"
                aria-label="Ouvrir le panier"
              >
                <div className="relative">
                  <ShoppingCart className="w-7 h-7 text-white" />
                  <span className="absolute -top-2 -right-1.5 min-w-5 h-5 px-1 rounded-full bg-[#C6743B] text-[#252820] text-xs font-extrabold flex items-center justify-center">
                    {cartCount}
                  </span>
                </div>
                <span className="hidden md:inline text-xs font-bold text-white pb-0.5">Panier</span>
              </button>
            </div>
          </div>

          {/* Barre de recherche Mobile (< sm) */}
          <div className="sm:hidden px-2.5 pb-2.5">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                scrollToCatalog();
              }}
              className="flex w-full h-10 rounded-md overflow-hidden bg-white focus-within:ring-2 focus-within:ring-[#C6743B]"
            >
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="Rechercher un article sur Pèrôkadô…"
                className="flex-1 px-3 text-sm text-[#0F1111] placeholder:text-[#6F7373] focus:outline-none"
              />
              <button
                type="submit"
                className="bg-[#FEBD69] text-[#252820] px-3.5 flex items-center justify-center"
                aria-label="Rechercher"
              >
                <Search className="w-5 h-5 stroke-[2.5]" />
              </button>
            </form>
          </div>
        </div>

        {/* 2. SOUS-BARRE DE NAVIGATION #41463A (Rayons, Ventes Flash, Tarifs, Mobile Money) */}
        <div className="bg-[#41463A] text-white text-xs sm:text-[13px]">
          <div className="max-w-[1500px] mx-auto px-2 sm:px-4 flex items-center gap-1 overflow-x-auto no-scrollbar py-1">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-sm font-bold border border-transparent hover:border-white shrink-0 cursor-pointer"
            >
              <Menu className="w-4 h-4" />
              <span>Tous les rayons</span>
            </button>

            <button
              type="button"
              onClick={() => {
                onSelectCategory('all');
                onTogglePromos?.(true);
                scrollToCatalog();
              }}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-sm font-bold shrink-0 border transition cursor-pointer ${
                onlyPromos
                  ? 'border-[#C6743B] text-[#C6743B] bg-[#252820]/40'
                  : 'border-transparent hover:border-white text-[#C6743B]'
              }`}
            >
              <Flame className="w-3.5 h-3.5 fill-current" />
              <span>Ventes Flash & Promos</span>
            </button>

            {categories
              .filter((c) => c.id !== 'all')
              .map((cat) => {
                const isActive = !onlyFavorites && !onlyPromos && activeCategory === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => {
                      if (onlyPromos) onTogglePromos?.(false);
                      onSelectCategory(cat.id);
                      scrollToCatalog();
                    }}
                    className={`px-2.5 py-1.5 rounded-sm font-medium shrink-0 border transition cursor-pointer ${
                      isActive
                        ? 'border-white bg-[#59614C] font-bold text-white'
                        : 'border-transparent hover:border-white text-white/95'
                    }`}
                  >
                    {cat.label}
                  </button>
                );
              })}

            <button
              type="button"
              onClick={onOpenTrack}
              className="px-2.5 py-1.5 rounded-sm border border-transparent hover:border-white text-white/95 shrink-0 cursor-pointer"
            >
              Suivre mon colis (QR)
            </button>

            {/* Marketplace : vitrine des commerçants partenaires + accès vendeur.
                Visible aussi sur mobile, où la barre d'icônes est plus étroite. */}
            <a
              href="/marketplace"
              className="px-2.5 py-1.5 rounded-sm border border-transparent hover:border-white text-white/95 shrink-0 inline-flex items-center gap-1"
            >
              <Store className="w-3.5 h-3.5 text-[#C6743B]" />
              <span>Marché des vendeurs</span>
            </a>

            <a
              href="/vendeur"
              className="lg:hidden px-2.5 py-1.5 rounded-sm border border-[#C6743B] text-[#C6743B] font-bold shrink-0 inline-flex items-center gap-1"
            >
              <Store className="w-3.5 h-3.5" />
              <span>Espace vendeur</span>
            </a>

            <a
              href={buildWhatsappServiceUrl(whatsappNumber)}
              target="_blank"
              rel="noopener noreferrer"
              className="px-2.5 py-1.5 rounded-sm border border-transparent hover:border-white text-white/95 shrink-0 inline-flex items-center gap-1"
            >
              <MessageCircle className="w-3.5 h-3.5 text-[#25D366]" />
              <span>Service Client</span>
            </a>

            {/* Badge Mobile Money à droite sur grands écrans */}
            <div className="hidden xl:flex items-center gap-1.5 ml-auto pl-3 text-[11px] font-semibold text-[#A7E6FF] shrink-0">
              <ShieldCheck className="w-4 h-4 text-[#347C88]" />
              <span>Paiement mobile sécurisé · Daloa dès 1 000 F</span>
            </div>
          </div>
        </div>

        {/* 3. Bandeau mobile de localisation ("Livrer à...") style Amazon App */}
        <button
          type="button"
          onClick={() => setZoneModalOpen(true)}
          className="md:hidden w-full bg-[#59614C] text-white px-3 py-1.5 text-xs flex items-center gap-1.5 cursor-pointer"
        >
          <MapPin className="w-3.5 h-3.5 text-[#C6743B] shrink-0" />
          <span className="truncate">
            Livrer à <strong>{currentZone.shortName}</strong> — Tarif de base{' '}
            <strong>{formatFcfa(currentZone.fee)}</strong> (selon taille/poids)
          </span>
          <ChevronDown className="w-3.5 h-3.5 ml-auto shrink-0" />
        </button>
      </header>

      {/* TIROIR LATÉRAL GAUCHE "TOUS LES RAYONS" STYLE AMAZON */}
      {drawerOpen && (
        <div
          className="fixed inset-0 z-50 flex bg-black/65"
          onClick={() => setDrawerOpen(false)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="w-80 max-w-[86vw] bg-white h-full flex flex-col shadow-2xl overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-[#41463A] text-white px-5 py-4 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <img
                  src="/images/icon-512.png"
                  alt=""
                  className="w-9 h-9 rounded-lg object-contain shrink-0"
                />
                <div>
                  <p className="font-bold text-sm">Bienvenue sur Pèrôkadô</p>
                  <p className="text-[11px] text-[#CCCCCC]">Daloa & Villes aux alentours</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="p-1 text-white hover:text-[#C6743B] cursor-pointer"
              >
                <X className="w-6 h-6" />
              </button>
            </div>

            <div className="p-4 border-b border-[#F6F3EC] bg-[#FFF8EF]">
              <p className="text-xs font-bold uppercase tracking-wider text-[#565959] mb-2">
                Marketplace Pèrokadô
              </p>
              <a
                href="/vendeur"
                onClick={() => setDrawerOpen(false)}
                className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-md bg-[#C6743B] text-[#252820] font-bold text-sm"
              >
                <Store className="w-4 h-4 shrink-0" />
                <span className="text-left leading-tight">
                  Espace vendeur
                  <span className="block text-[11px] font-semibold opacity-80">
                    Vendez vos produits · vous fixez votre prix
                  </span>
                </span>
              </a>
              <a
                href="/marketplace"
                onClick={() => setDrawerOpen(false)}
                className="mt-2 w-full flex items-center gap-2 px-3 py-2 rounded-md border border-[#C6743B]/50 text-[#0F1111] text-sm font-semibold"
              >
                <Store className="w-4 h-4 text-[#C6743B] shrink-0" />
                Voir le Marché des vendeurs
              </a>
            </div>

            <div className="p-4 border-b border-[#F6F3EC]">
              <p className="text-xs font-bold uppercase tracking-wider text-[#565959] mb-2">
                Tendances & Offres
              </p>
              <button
                type="button"
                onClick={() => {
                  onSelectCategory('all');
                  onTogglePromos?.(true);
                  setDrawerOpen(false);
                  scrollToCatalog();
                }}
                className="w-full text-left py-2.5 px-3 rounded hover:bg-[#F6F3EC] text-sm font-semibold text-[#CC0C39] flex items-center gap-2 cursor-pointer"
              >
                <Flame className="w-4 h-4" />
                <span>Ventes Flash & Promotions</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onToggleFavorites();
                  setDrawerOpen(false);
                  scrollToCatalog();
                }}
                className="w-full text-left py-2.5 px-3 rounded hover:bg-[#F6F3EC] text-sm text-[#0F1111] flex items-center justify-between cursor-pointer"
              >
                <span>Ma liste d’envies (Favoris)</span>
                <span className="text-xs font-bold bg-[#F6F3EC] px-2 py-0.5 rounded-full">
                  {favCount}
                </span>
              </button>
            </div>

            <div className="p-4 border-b border-[#F6F3EC]">
              <p className="text-xs font-bold uppercase tracking-wider text-[#565959] mb-2">
                Acheter par rayon
              </p>
              <div className="space-y-0.5">
                {categories.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => {
                      if (onlyPromos) onTogglePromos?.(false);
                      onSelectCategory(cat.id);
                      setDrawerOpen(false);
                      scrollToCatalog();
                    }}
                    className={`w-full text-left py-2.5 px-3 rounded text-sm flex items-center justify-between cursor-pointer ${
                      activeCategory === cat.id && !onlyPromos
                        ? 'bg-[#F6F3EC] font-bold text-[#0F1111]'
                        : 'text-[#0F1111] hover:bg-[#F8F5EE]'
                    }`}
                  >
                    <span>{cat.label}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="p-4 space-y-2 text-sm">
              <p className="text-xs font-bold uppercase tracking-wider text-[#565959] mb-2">
                Aide & Suivi Colis
              </p>
              <button
                type="button"
                onClick={() => {
                  setDrawerOpen(false);
                  onOpenAccount?.();
                }}
                className="w-full text-left py-2.5 px-3 rounded hover:bg-[#F6F3EC] font-semibold text-[#0F1111] flex items-center gap-2 cursor-pointer"
              >
                <User className="w-4 h-4 text-[#C6743B]" />
                <span>
                  {customer ? `Mon compte — ${customer.firstName || 'connecté(e)'}` : 'Mon compte (facultatif)'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setDrawerOpen(false);
                  onOpenTrack();
                }}
                className="w-full text-left py-2.5 px-3 rounded hover:bg-[#F6F3EC] font-semibold text-[#1F7055] flex items-center gap-2 cursor-pointer"
              >
                <QrCode className="w-4 h-4" />
                <span>Suivre ma marchandise (Code QR)</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setDrawerOpen(false);
                  setZoneModalOpen(true);
                }}
                className="w-full text-left py-2.5 px-3 rounded hover:bg-[#F6F3EC] text-[#0F1111] flex items-center gap-2 cursor-pointer"
              >
                <MapPin className="w-4 h-4 text-[#565959]" />
                <span>Tarifs Daloa & Expédition ({currentZone.shortName})</span>
              </button>
              <a
                href={buildWhatsappServiceUrl(whatsappNumber)}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full py-2.5 px-3 rounded hover:bg-[#F6F3EC] text-[#0F1111] flex items-center gap-2"
              >
                <MessageCircle className="w-4 h-4 text-[#25D366]" />
                <span>Contacter le Service Client</span>
              </a>
            </div>

            {announcement && (
              <div className="mt-auto p-4 bg-[#F8F5EE] border-t border-[#E6DFD2] text-[11px] text-[#565959]">
                {announcement}
              </div>
            )}
          </div>
        </div>
      )}

      {/* MODALE DE CHOIX DE L'EMPLACEMENT ("Choisissez votre lieu de livraison" style Amazon) */}
      {zoneModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60"
          onClick={() => setZoneModalOpen(false)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="bg-white rounded-lg max-w-md w-full overflow-hidden shadow-2xl border border-[#E6DFD2]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-[#EEE9DF] px-5 py-3.5 border-b border-[#E6DFD2] flex items-center justify-between">
              <h3 className="font-bold text-sm sm:text-base text-[#0F1111]">
                Choisissez votre zone de livraison ou d’expédition
              </h3>
              <button
                type="button"
                onClick={() => setZoneModalOpen(false)}
                className="p-1 text-[#565959] hover:text-[#0F1111] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-3 max-h-[75vh] overflow-y-auto">
              <p className="text-xs text-[#565959] leading-relaxed">
                Les frais et délais de livraison s’adaptent à votre localité.{' '}
                <strong className="text-[#0F1111]">Aucune livraison gratuite :</strong> le tarif
                affiché est le tarif de base et dépend de la taille et du poids de la marchandise.
              </p>

              <div className="space-y-2">
                {deliveryZones.map((z) => {
                  const selected = z.id === currentZone.id;
                  return (
                    <button
                      key={z.id}
                      type="button"
                      onClick={() => {
                        onSelectZone?.(z.id);
                        setZoneModalOpen(false);
                      }}
                      className={`w-full text-left p-3 rounded-lg border transition flex items-start justify-between gap-3 cursor-pointer ${
                        selected
                          ? 'border-[#1F7055] bg-[#EDFDFF] ring-1 ring-[#1F7055]'
                          : 'border-[#E6DFD2] hover:bg-[#F8F5EE]'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-[#0F1111] flex items-center gap-1.5">
                          {selected && <Check className="w-4 h-4 text-[#1F7055] shrink-0" />}
                          <span>{z.shortName}</span>
                        </p>
                        <p className="text-[11px] text-[#565959] mt-0.5">{z.name}</p>
                        {z.eta && <p className="text-[11px] text-[#007600] mt-0.5">{z.eta}</p>}
                      </div>
                      <span className="text-sm font-extrabold text-[#B12704] shrink-0">
                        {formatFcfa(z.fee)}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="pt-2 border-t border-[#F6F3EC] text-[11px] text-[#565959]">
                Colis volumineux ou lourd ?{' '}
                <a
                  href={buildWhatsappServiceUrl(whatsappNumber)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#1F7055] hover:text-[#A94E35] hover:underline font-semibold"
                >
                  Contactez le service client sur WhatsApp
                </a>
                .
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
