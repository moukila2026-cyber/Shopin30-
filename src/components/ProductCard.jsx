import React from 'react';
import {
  Heart,
  Check,
  X,
  Star,
  Truck,
  ShieldCheck,
  QrCode,
  MessageCircle,
  Lock,
  Store,
  Pause,
  Play,
  RotateCcw,
  ZoomIn,
  ZoomOut,
  Box,
  MoveHorizontal,
  RotateCw,
} from 'lucide-react';
import {
  formatFcfa,
  computeProductDeliveryFee,
  inferHeavyShipping,
} from '../../shared/catalog.js';
import { MIN_ORDER_QUANTITIES } from '../../shared/teeShirtsBoutons.js';
import { buildWhatsappServiceUrl, apiFetch } from '../lib/api.js';
import { ProductReviews } from './ProductReviews.jsx';
import { Product3DViewer, supportsWebGL3d } from './Product3DViewer.jsx';

// Notes issues uniquement des avis clients réellement publiés (table reviews).
// Un produit sans avis n'affiche aucune note : c'est une exigence de sincérité
// commerciale et une règle Google pour les extraits enrichis (Review snippet).
function getProductRatingMeta(product = {}) {
  const count = Number(product.reviewCount || 0);
  const rating = Number(product.rating || 0);
  if (!count || !rating) return { rating: 0, count: 0 };
  return { rating, count };
}

function StarRating({ rating, count }) {
  const fullStars = Math.floor(rating);
  return (
    <div className="flex items-center gap-1.5 text-xs">
      <span className="font-semibold text-[#0F1111]">{rating.toFixed(1).replace('.', ',')}</span>
      <div className="flex items-center text-[#DB9250]" aria-label={`Note ${rating} sur 5`}>
        {[0, 1, 2, 3, 4].map((idx) => (
          <Star
            key={idx}
            className={`w-3.5 h-3.5 ${
              idx < fullStars
                ? 'fill-[#DB9250] text-[#DB9250]'
                : 'fill-[#DB9250]/40 text-[#DB9250]'
            }`}
          />
        ))}
      </div>
      <span className="text-[#1F7055] hover:text-[#A94E35]">({count})</span>
    </div>
  );
}

// Minimum de commande propre à certains articles (ex. tee-shirts à boutons :
// 5 pièces). Le serveur refuse en plus toute quantité inférieure à la
// commande ; l'interface démarre donc directement au minimum autorisé.
function minOrderQuantityFor(product) {
  return MIN_ORDER_QUANTITIES[product?.id] || 1;
}

function formatNumberSpaced(amount) {
  return Math.round(Number(amount) || 0)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}


/**
 * Inclinaison 3D douce au survol (souris uniquement) : pilote les variables
 * CSS --rx/--ry/--mx/--my lues par la classe .tilt3d de index.css, sans
 * re-render React. Désactivée sur tactile et si l'utilisateur a réduit les
 * animations.
 */
export function useTilt3d(maxDeg = 7) {
  const ref = React.useRef(null);
  const handlers = React.useMemo(
    () => ({
      onPointerMove(event) {
        const el = ref.current;
        if (!el || event.pointerType !== 'mouse') return;
        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        const rect = el.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        const px = (event.clientX - rect.left) / rect.width;
        const py = (event.clientY - rect.top) / rect.height;
        el.style.setProperty('--ry', `${(((px - 0.5) * 2 * maxDeg)).toFixed(2)}deg`);
        el.style.setProperty('--rx', `${((0.5 - py) * 2 * maxDeg).toFixed(2)}deg`);
        el.style.setProperty('--mx', `${(px * 100).toFixed(1)}%`);
        el.style.setProperty('--my', `${(py * 100).toFixed(1)}%`);
      },
      onPointerLeave() {
        const el = ref.current;
        if (!el) return;
        el.style.setProperty('--rx', '0deg');
        el.style.setProperty('--ry', '0deg');
        el.style.setProperty('--mx', '50%');
        el.style.setProperty('--my', '50%');
      },
    }),
    [maxDeg]
  );
  return { ref, ...handlers };
}

/**
 * Convertit /images/products/x.jpg en /images/products/webp/x-800.webp.
 * Les photos d'origine restent servies en repli pour les navigateurs anciens.
 */
export function webpSrcSet(imageUrl, width) {
  const url = String(imageUrl || '');
  const match = url.match(/^(.*\/)products\/([^/]+)\.(jpe?g|png)$/i);
  if (!match) return url;
  return `${match[1]}products/webp/${match[2]}-${width}.webp`;
}

export function ProductCard({
  product,
  inCartQty,
  isFavorite,
  onAddToCart,
  onBuyNow,
  onToggleFavorite,
  onOpenDetail,
  selectedZone,
}) {
  const outOfStock = product.stock <= 0;
  const discountPct =
    product.compareAtPrice && product.compareAtPrice > product.price
      ? Math.round(((product.compareAtPrice - product.price) / product.compareAtPrice) * 100)
      : null;

  const { rating, count } = getProductRatingMeta(product);
  const isHeavy = inferHeavyShipping(product);
  const zoneFee = computeProductDeliveryFee(product, selectedZone);
  const zoneName = selectedZone?.shortName || 'Daloa Commune';

  const { ref: tiltRef, ...tiltHandlers } = useTilt3d(6);

  const isTopSeller =
    (product.badge || '').toLowerCase().includes('vente') ||
    (product.badge || '').toLowerCase().includes('n°1');

  return (
    <article
      ref={tiltRef}
      {...tiltHandlers}
      className="tilt3d group relative bg-white border border-[#E6DFD2] rounded-xl overflow-hidden flex flex-col"
    >
      <div className="tilt-glare" aria-hidden="true" />
      {/* Zone photo sur fond clair style Amazon */}
      <div className="tilt-layer relative aspect-square keep-light bg-white p-1 sm:p-2 flex items-center justify-center overflow-hidden">
        <img
          src={webpSrcSet(product.imageUrl, 800)}
          srcSet={[
            `${webpSrcSet(product.imageUrl, 400)} 400w`,
            `${webpSrcSet(product.imageUrl, 800)} 800w`,
          ].join(', ')}
          sizes="(max-width: 640px) 50vw, (max-width: 1280px) 33vw, 25vw"
          width="400"
          height="400"
          alt={product.name}
          loading="lazy"
          decoding="async"
          onClick={() => onOpenDetail(product)}
          onError={(e) => {
            e.currentTarget.onerror = null;
            e.currentTarget.removeAttribute('srcset');
            e.currentTarget.src = product.imageUrl || '/images/products/placeholder.svg';
          }}
          className="w-full h-full object-contain group-hover:scale-105 transition duration-300 cursor-pointer"
        />

        {/* Ruban Amazon Best-Seller / Choix Pèrôkadô en haut à gauche */}
        {product.badge && (
          <span
            className={`tilt-layer-lg absolute top-0 left-0 max-w-[75%] truncate px-1.5 sm:px-2.5 py-0.5 sm:py-1 text-[10px] sm:text-[11px] font-bold tracking-tight rounded-br-md shadow-xs ${
              isTopSeller
                ? 'bg-[#E67A00] text-white'
                : 'bg-[#41463A] text-white'
            }`}
          >
            {isTopSeller ? `#1 ${product.badge}` : product.badge}
          </span>
        )}

        {/* Bouton Favori discret en haut à droite */}
        <button
          type="button"
          onClick={() => onToggleFavorite(product.id)}
          aria-label={isFavorite ? 'Retirer des favoris' : 'Ajouter aux favoris'}
          className="absolute top-1.5 right-1.5 sm:top-2.5 sm:right-2.5 w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-white/95 hover:bg-white shadow-xs border border-[#F6F3EC] flex items-center justify-center transition cursor-pointer"
        >
          <Heart
            className={`w-4 h-4 ${
              isFavorite ? 'fill-[#CC0C39] text-[#CC0C39]' : 'text-[#565959]'
            }`}
          />
        </button>

        {outOfStock && (
          <div className="absolute inset-0 bg-white/75 flex items-center justify-center">
            <span className="px-3 py-1.5 rounded bg-[#0F1111] text-white text-xs font-bold">
              Temporairement en rupture
            </span>
          </div>
        )}
      </div>

      {/* Corps fiche produit dense et informatif style Amazon */}
      <div className="p-2.5 sm:p-3.5 flex-1 flex flex-col justify-between gap-2 [transform:translateZ(10px)]">
        <div className="space-y-1">
          <h3
            onClick={() => onOpenDetail(product)}
            className="text-xs sm:text-sm font-medium text-[#0F1111] hover:text-[#A94E35] leading-snug line-clamp-2 cursor-pointer"
          >
            {product.name}
          </h3>

          {/* Marketplace : article vendu par un commerçant partenaire */}
          {product.vendor?.shopName && (
            <a
              href={`/boutique/${product.vendor.slug}`}
              onClick={(e) => e.stopPropagation()}
              className="inline-flex items-center gap-1 text-[11px] text-[#1F7055] hover:text-[#A94E35] hover:underline"
              title={`Voir la boutique ${product.vendor.shopName}`}
            >
              <Store className="w-3 h-3 shrink-0" />
              <span className="truncate max-w-[190px]">Vendu par {product.vendor.shopName}</span>
            </a>
          )}

          {count > 0 ? (
            <StarRating rating={rating} count={count} />
          ) : (
            <p className="text-[11px] text-[#565959]">
              Soyez le premier à donner votre avis
            </p>
          )}

          {/* Badge Vente Flash rouge #CC0C39 comme Amazon */}
          {discountPct && (
            <div className="flex items-center gap-1.5 pt-0.5">
              <span className="bg-[#CC0C39] text-white text-[11px] font-bold px-1.5 py-0.5 rounded-xs">
                -{discountPct}%
              </span>
              <span className="text-[11px] font-bold text-[#CC0C39]">Offre à durée limitée</span>
            </div>
          )}

          {/* Prix grand format typographique Amazon */}
          <div className="pt-0.5">
            <div className="flex items-baseline gap-1">
              <span className="text-lg sm:text-2xl font-bold text-[#0F1111] leading-none">
                {formatNumberSpaced(product.price)}
              </span>
              <span className="text-xs font-bold text-[#0F1111]">FCFA</span>
            </div>
            {product.compareAtPrice && (
              <p className="text-[11px] text-[#565959] mt-0.5">
                Prix conseillé :{' '}
                <span className="line-through">{formatFcfa(product.compareAtPrice)}</span>
              </p>
            )}
          </div>

          {/* Info livraison selon la zone choisie et le gabarit (standard ou lourd) */}
          <p className="text-[11px] text-[#0F1111] leading-snug pt-0.5">
            Livraison <strong>{zoneName}</strong> :{' '}
            <strong className="text-[#0F1111]">{formatFcfa(zoneFee)}</strong>{' '}
            <span className="text-[#565959]">
              {isHeavy ? '(colis lourd/volumineux)' : '(tarif standard)'}
            </span>
          </p>

          {!outOfStock && product.stock <= 6 ? (
            <p className="text-[11px] font-semibold text-[#B12704]">
              Il ne reste plus que {product.stock} ex. en stock — commandez vite.
            </p>
          ) : !outOfStock ? (
            <p className="text-[11px] font-semibold text-[#007600]">En stock à Daloa</p>
          ) : null}
        </div>

        {/* Boutons d'action Amazon : Jaune #E8BD69 "Ajouter au panier" + Orange #DB9250 "Acheter" */}
        <div className="pt-2 space-y-1.5">
          <button
            type="button"
            disabled={outOfStock}
            onClick={() => onAddToCart(product, minOrderQuantityFor(product))}
            className={`w-full py-2 px-2 sm:px-3 rounded-full text-[11px] sm:text-xs font-medium border shadow-2xs transition cursor-pointer ${
              outOfStock
                ? 'bg-[#F6F3EC] border-[#E6DFD2] text-[#888C8C] cursor-not-allowed'
                : 'bg-[#E8BD69] hover:bg-[#D7A74F] border-[#D5A34A] text-[#0F1111]'
            }`}
          >
            <span className="sm:hidden">
              {inCartQty > 0 ? `Ajouté (${inCartQty})` : 'Ajouter au panier'}
            </span>
            <span className="hidden sm:inline">
              {inCartQty > 0 ? `Ajouté au panier (${inCartQty})` : 'Ajouter au panier'}
            </span>
          </button>

          {!outOfStock && onBuyNow && (
            <button
              type="button"
              onClick={() => onBuyNow(product, minOrderQuantityFor(product))}
              className="w-full py-1.5 px-3 rounded-full text-xs font-medium bg-[#DB9250] hover:bg-[#B85D37] border border-[#FF8F00] text-[#0F1111] shadow-2xs transition cursor-pointer"
            >
              <span className="sm:hidden">Acheter</span>
              <span className="hidden sm:inline">Acheter maintenant</span>
            </button>
          )}
        </div>
      </div>
    </article>
  );
}


// Sondage des cartes de profondeur 3D (public/images/depth/<id>.jpg) :
// une image-sonde par produit, résultat mis en cache module. La vue 3D
// réelle ne se monte que si la carte existe et que WebGL est disponible.
const depthProbeCache = new Map();
function depthFileFor(productId, index) {
  return `/images/depth/${productId}${index > 0 ? `-v${index + 1}` : ''}.jpg`;
}

/**
 * Visionneuse 360° de la fiche produit.
 * - 3 vues ou plus : vraie rotation par glisser à travers les vues du produit
 *   (angle 0–360°, auto-rotation, barre de progression, flèches du clavier).
 * - 1 ou 2 vues : pivot 3D simulé (-42°…+42°) avec ombre et reflet qui
 *   suivent le mouvement — aucune photo n'est inventée pour les produits qui
 *   n'ont qu'un seul cliché.
 * Le clic (sans glisser) active le zoom ; les vignettes de la galerie
 * synchronisent la vue via focusSignal.
 */
export function Product360Viewer({
  product,
  images = [],
  activeImageUrl,
  focusSignal = 0,
  onFrameChange,
}) {
  const frames = (images.length ? images : [product?.imageUrl]).filter(Boolean);
  const count = frames.length;
  const isMulti = count >= 3;
  const step = isMulti ? 360 / count : 0;

  // Liste dédupliquée [photo principale, ...galerie] : même ordre que la
  // génération des cartes de profondeur — l'indice choisit depth/<id>[-vN].jpg.
  const depthFrames = [];
  for (const u of [product?.imageUrl, ...frames]) {
    if (u && !depthFrames.includes(u)) depthFrames.push(u);
  }
  if (!depthFrames.length) depthFrames.push(...frames);

  const [angle, setAngle] = React.useState(0);
  const [tilt, setTilt] = React.useState(0);
  const [autoRotate, setAutoRotate] = React.useState(
    () =>
      !(
        typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches
      )
  );
  const [zoomed, setZoomed] = React.useState(false);
  const [pickedIndex, setPickedIndex] = React.useState(0);
  const [modeOverride, setModeOverride] = React.useState(null); // '3d' | 'flat' | null
  const [depthOK, setDepthOK] = React.useState(() =>
    product?.id && depthProbeCache.has(product.id) ? depthProbeCache.get(product.id) : null
  );
  const [webglOK] = React.useState(() => supportsWebGL3d());
  const dragRef = React.useRef(null);
  const swayDirRef = React.useRef(1);
  const lastFocusRef = React.useRef(focusSignal);
  const lastReportedRef = React.useRef(null);

  React.useEffect(() => {
    const id = product?.id;
    if (!id || !webglOK) return undefined;
    if (depthProbeCache.has(id)) {
      setDepthOK(depthProbeCache.get(id));
      return undefined;
    }
    let alive = true;
    const probe = new Image();
    probe.onload = () => {
      depthProbeCache.set(id, true);
      if (alive) setDepthOK(true);
    };
    probe.onerror = () => {
      depthProbeCache.set(id, false);
      if (alive) setDepthOK(false);
    };
    probe.src = depthFileFor(id, 0);
    return () => {
      alive = false;
    };
  }, [product?.id, webglOK]);

  const normalizedAngle = ((angle % 360) + 360) % 360;
  const frameIndex = isMulti
    ? ((Math.round(normalizedAngle / step) % count) + count) % count
    : count === 2 && tilt > 26
      ? 1
      : 0;
  const can3d = Boolean(webglOK && depthOK);
  const mode = can3d && modeOverride !== 'flat' ? '3d' : 'flat';
  const pickedUrl = frames[pickedIndex] || frames[0];
  const pickedDepthIndex = Math.max(0, depthFrames.indexOf(pickedUrl));
  const depthUrl = product?.id ? depthFileFor(product.id, pickedDepthIndex) : null;
  const displaySrc =
    mode === '3d'
      ? depthFrames[pickedDepthIndex] || pickedUrl
      : frames[frameIndex] || frames[0];

  // Miniatures : la vue choisie devient la vue affichée (et met l'auto-rotation en pause).
  React.useEffect(() => {
    if (focusSignal === lastFocusRef.current) return;
    lastFocusRef.current = focusSignal;
    const idx = Math.max(0, frames.indexOf(activeImageUrl));
    setPickedIndex(idx);
    if (isMulti) setAngle(idx * step);
    else setTilt(idx === 1 ? 45 : 0);
    setAutoRotate(false);
    setZoomed(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusSignal]);

  // Remontée de la vue courante vers les vignettes de la galerie.
  React.useEffect(() => {
    if (displaySrc && displaySrc !== lastReportedRef.current) {
      lastReportedRef.current = displaySrc;
      onFrameChange?.(displaySrc);
    }
  }, [displaySrc, onFrameChange]);

  // Auto-rotation (mise en pause pendant un glisser ou en zoom).
  React.useEffect(() => {
    if (!autoRotate || zoomed || mode === '3d') return undefined;
    const timer = setInterval(() => {
      if (dragRef.current) return;
      if (isMulti) {
        setAngle((a) => a + 2.2);
      } else {
        setTilt((t) => {
          let next = t + swayDirRef.current * 1.5;
          if (next > 55) { next = 55; swayDirRef.current = -1; }
          if (next < -55) { next = -55; swayDirRef.current = 1; }
          return next;
        });
      }
    }, 33);
    return () => clearInterval(timer);
  }, [autoRotate, zoomed, isMulti, mode]);

  const onPointerDown = (event) => {
    if (mode === '3d') return;
    dragRef.current = {
      id: event.pointerId,
      x: event.clientX,
      angle,
      tilt,
      moved: false,
    };
    event.currentTarget.setPointerCapture?.(event.pointerId);
  };

  const onPointerMove = (event) => {
    if (mode === '3d') return;
    const drag = dragRef.current;
    if (!drag || drag.id !== event.pointerId) return;
    const dx = event.clientX - drag.x;
    if (Math.abs(dx) > 4) drag.moved = true;
    if (!drag.moved) return;
    setAutoRotate(false);
    if (isMulti) {
      setAngle(drag.angle + dx * 0.55);
    } else {
      setTilt(Math.max(-70, Math.min(70, drag.tilt + dx * 0.35)));
    }
  };

  const onPointerUp = (event) => {
    if (mode === '3d') return;
    const drag = dragRef.current;
    dragRef.current = null;
    if (drag && !drag.moved && drag.id === event.pointerId) {
      setZoomed((z) => !z);
    }
  };

  const onKeyDown = (event) => {
    if (mode === '3d') return;
    const delta = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    if (!delta) return;
    event.preventDefault();
    setAutoRotate(false);
    if (isMulti) setAngle((a) => a + delta * step);
    else setTilt((t) => Math.max(-70, Math.min(70, t + delta * 18)));
  };

  const resetView = () => {
    setAngle(0);
    setTilt(0);
    setZoomed(false);
    setAutoRotate(false);
  };

  const stop = (event) => event.stopPropagation();
  const tiltCompression = isMulti ? 1 : 1 - Math.sin((Math.abs(tilt) * Math.PI) / 180) * 0.38;
  const transform = isMulti
    ? `scale(${zoomed ? 1.45 : 1})`
    : `perspective(950px) rotateY(${tilt.toFixed(1)}deg) scaleX(${tiltCompression.toFixed(3)}) scale(${zoomed ? 1.45 : 1})`;
  const shadeOpacity = isMulti ? 0 : Math.abs(tilt) / 70;

  return (
    <div
      className="p360-stage relative w-full keep-light bg-white border border-[#F6F3EC] rounded-xl aspect-square overflow-hidden"
      style={{ cursor: zoomed ? 'zoom-out' : undefined }}
      role="img"
      tabIndex={0}
      aria-label={mode === '3d' ? `Vue 3D réelle de ${product?.name || 'l’article'} : glissez pour orbiter autour du produit.` : `Visionneuse 360 degrés de ${product?.name || 'l’article'}. Glissez ou utilisez les flèches gauche et droite pour faire pivoter le produit.`}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={() => { dragRef.current = null; }}
      onKeyDown={onKeyDown}
    >
      {mode === '3d' ? (
        <Product3DViewer
          photoUrl={webpSrcSet(displaySrc, 800)}
          depthUrl={depthUrl}
          productName={product?.name}
          showHint={!isMulti}
          onError={() => {
            if (product?.id) depthProbeCache.set(product.id, false);
            setDepthOK(false);
          }}
        />
      ) : (
        <>
      <div className="p360-shadow" style={{ transform: `scaleX(${isMulti ? 1 : 1 - shadeOpacity * 0.3})` }} aria-hidden="true" />
      <div className="p360-frame absolute inset-0 p-1" style={{ transform }}>
        <img
          src={webpSrcSet(displaySrc, 800)}
          srcSet={[
            `${webpSrcSet(displaySrc, 400)} 400w`,
            `${webpSrcSet(displaySrc, 800)} 800w`,
          ].join(', ')}
          sizes="(max-width: 1024px) 92vw, 40vw"
          alt={product?.name || ''}
          loading="eager"
          decoding="async"
          draggable={false}
          onError={(e) => {
            e.currentTarget.onerror = null;
            e.currentTarget.removeAttribute('srcset');
            e.currentTarget.src = displaySrc || product?.imageUrl || '/images/products/placeholder.svg';
          }}
          className="h-full w-full object-contain"
        />
      </div>
      {!isMulti && shadeOpacity > 0.04 && (
        <div
          aria-hidden="true"
          className="absolute inset-0 pointer-events-none"
          style={{
            background: tilt > 0
              ? `linear-gradient(90deg, rgba(23,25,20,${(shadeOpacity * 0.28).toFixed(3)}), transparent 60%)`
              : `linear-gradient(270deg, rgba(23,25,20,${(shadeOpacity * 0.28).toFixed(3)}), transparent 60%)`,
          }}
        />
      )}
      <div className="tilt-glare" aria-hidden="true" />
        </>
      )}
      {mode === 'flat' && (
        <>
      <span className="p360-badge">
        <RotateCcw className="w-3.5 h-3.5" />
        {isMulti ? `${Math.round(normalizedAngle)}° / 360°` : `3D ${Math.round(tilt)}°`}
      </span>
      <div className="p360-controls">
        <button
          type="button"
          aria-label={autoRotate ? 'Mettre la rotation en pause' : 'Relancer la rotation automatique'}
          aria-pressed={autoRotate}
          onPointerDown={stop}
          onClick={() => setAutoRotate((v) => !v)}
        >
          {autoRotate ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
        </button>
        <button
          type="button"
          aria-label="Recentrer la vue à 0 degré"
          onPointerDown={stop}
          onClick={resetView}
        >
          <RotateCcw className="w-4 h-4" />
        </button>
        <button
          type="button"
          aria-label={zoomed ? 'Réduire la photo' : 'Agrandir la photo'}
          aria-pressed={zoomed}
          onPointerDown={stop}
          onClick={() => setZoomed((z) => !z)}
        >
          {zoomed ? <ZoomOut className="w-4 h-4" /> : <ZoomIn className="w-4 h-4" />}
        </button>
      </div>
      {!(can3d && isMulti) && (
        <span className="p360-hint">
          <MoveHorizontal className="w-3.5 h-3.5" />
          {isMulti ? `Glissez pour tourner à 360° · ${count} vues` : 'Glissez pour pivoter le produit en 3D'}
        </span>
      )}
      {isMulti && (
        <div className="p360-progress" aria-hidden="true">
          <span style={{ width: `${(normalizedAngle / 360) * 100}%` }} />
        </div>
      )}

        </>
      )}
      {can3d && isMulti && (
        <div className="p360-modebar" role="group" aria-label="Mode d’affichage du produit">
          <button
            type="button"
            aria-pressed={mode === '3d'}
            onPointerDown={stop}
            onClick={() => setModeOverride('3d')}
          >
            <Box className="w-3.5 h-3.5" /> Vue 3D
          </button>
          <button
            type="button"
            aria-pressed={mode === 'flat'}
            onPointerDown={stop}
            onClick={() => setModeOverride('flat')}
          >
            <RotateCw className="w-3.5 h-3.5" /> Rotation 360°
          </button>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// FICHE PRODUIT DÉTAILLÉE 3 COLONNES (GALERIE + INFOS + BUY BOX AMAZON)
// ============================================================================
export function ProductDetailModal({
  product,
  onClose,
  onAddToCart,
  onBuyNow,
  selectedZone,
  whatsappNumber,
  paymentMethods = [],
  relatedProducts = [],
  onSelectRelated,
}) {
  const [qty, setQty] = React.useState(1);
  const [activeImageUrl, setActiveImageUrl] = React.useState(null);
  const [focusSignal, setFocusSignal] = React.useState(0);

  React.useEffect(() => {
    setActiveImageUrl(product?.imageUrl || null);
    setFocusSignal(0);
    setQty(minOrderQuantityFor(product));
  }, [product]);

  if (!product) return null;
  const outOfStock = product.stock <= 0;
  const { rating, count } = getProductRatingMeta(product);
  const discountPct =
    product.compareAtPrice && product.compareAtPrice > product.price
      ? Math.round(((product.compareAtPrice - product.price) / product.compareAtPrice) * 100)
      : null;

  const isHeavy = inferHeavyShipping(product);
  const zoneFee = computeProductDeliveryFee(product, selectedZone);
  const zoneName = selectedZone?.shortName || 'Daloa Commune';

  const gallery = Array.isArray(product.galleryUrls) && product.galleryUrls.length
    ? product.galleryUrls
    : [product.imageUrl];
  // Libellé de chaque vue (le coloris) : « Rouge », « Bleu nuit », « Inox »…
  // Facultatif, fourni par Pèrokadô ou par le commerçant partenaire.
  const galleryLabels = Array.isArray(product.photoLabels) ? product.photoLabels : [];


  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/65 overflow-y-auto"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={product.name}
    >
      {/* Sans « overflow-hidden » : les deux règles overflow se seraient
          neutralisées selon l'ordre des classes générées. On garde le
          défilement vertical + la masque horizontale, coins arrondis compris. */}
      <div
        className="relative bg-white rounded-lg max-w-7xl w-full overflow-x-hidden overflow-y-auto shadow-2xl border border-[#E6DFD2] my-auto max-h-[92dvh] overscroll-contain"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Barre supérieure */}
        <div className="sticky top-0 z-10 bg-[#EEE9DF] px-5 py-3 border-b border-[#E6DFD2] flex items-center justify-between">
          <span className="text-[11px] sm:text-xs text-[#565959] font-medium truncate pr-2 sm:pr-4 min-w-0">
            Pèrôkadô › Catalogue › <strong className="text-[#0F1111]">{product.name}</strong>
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="p-1.5 rounded-full hover:bg-[#E6DFD2] text-[#0F1111] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mise en page 3 colonnes façon page produit Amazon */}
        <div className="p-3.5 sm:p-7 grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 items-start">
          {/* Colonne 1 : Image produit grand format + vignettes galerie éventuelles (5 cols) */}
          <div className="lg:col-span-6 space-y-2.5">
            <Product360Viewer
              key={product.id}
              product={product}
              images={gallery}
              activeImageUrl={activeImageUrl}
              focusSignal={focusSignal}
              onFrameChange={(url) => {
                if (url && url !== (activeImageUrl || product.imageUrl)) setActiveImageUrl(url);
              }}
            />
            <p className="text-xs text-[#565959]">Glissez la photo pour faire pivoter le produit en vraie 3D (relief WebGL) et à 360°, touchez-la pour zoomer. Flèches gauche/droite acceptées au clavier.</p>
            {gallery.length > 1 && (
              <div className="space-y-1">
                <p className="text-[11px] font-bold text-[#565959] uppercase tracking-wide">
                  {gallery.length} vues{galleryLabels.some(Boolean) ? ' — coloris disponibles' : ''}
                </p>
                <div className="flex flex-wrap items-start gap-2">
                  {gallery.map((imgUrl, idx) => {
                    const label = galleryLabels[idx] || '';
                    return (
                      <div key={idx} className="w-16 text-center">
                        <button
                          type="button"
                          onClick={() => { setActiveImageUrl(imgUrl); setFocusSignal((s) => s + 1); }}
                          aria-label={`Afficher ${label ? `le coloris ${label}` : `l’image ${idx + 1}`} de ${product.name}`}
                          aria-pressed={(activeImageUrl || product.imageUrl) === imgUrl}
                          className={`relative w-16 h-16 rounded border p-1 bg-[#F6F3EC] flex items-center justify-center cursor-pointer ${
                            (activeImageUrl || product.imageUrl) === imgUrl
                              ? 'border-2 border-[#A94E35] ring-1 ring-[#A94E35]'
                              : 'border-[#E6DFD2]'
                          }`}
                        >
                          <img src={imgUrl} alt="" className="max-w-full max-h-full object-contain" />
                        </button>
                        {label && (
                          <span className="block mt-0.5 text-[10px] leading-tight font-semibold text-[#0F1111] truncate">
                            {label}
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Colonne 2 : Titre, notes, prix, caractéristiques "À propos de cet article" (4 cols) */}
          <div className="lg:col-span-3 space-y-3">
            {product.badge && (
              <span className="inline-block bg-[#41463A] text-white text-[11px] font-bold px-2.5 py-0.5 rounded-xs">
                {product.badge}
              </span>
            )}
            <h2 className="text-lg sm:text-xl font-semibold text-[#0F1111] leading-snug">
              {product.name}
            </h2>

            {/* Marketplace : boutique partenaire qui vend cet article */}
            {product.vendor?.shopName && (
              <div className="flex flex-wrap items-center gap-2 px-3 py-2 rounded-md bg-[#FFF8EF] border border-[#C6743B]/40">
                <Store className="w-4 h-4 text-[#C6743B] shrink-0" />
                <div className="text-xs min-w-0">
                  <p className="font-bold text-[#0F1111]">
                    Vendu par{' '}
                    <a
                      href={`/boutique/${product.vendor.slug}`}
                      className="text-[#1F7055] hover:text-[#A94E35] hover:underline"
                    >
                      {product.vendor.shopName}
                    </a>
                    {product.vendor.city ? ` · ${product.vendor.city}` : ''}
                  </p>
                  <p className="text-[11px] text-[#565959]">
                    Commerçant partenaire de la Marketplace Pèrokadô — expédition et paiement
                    sécurisés par Pèrokadô.
                  </p>
                </div>
              </div>
            )}

            <div className="pb-2 border-b border-[#F6F3EC]">
              {count > 0 ? (
                <StarRating rating={rating} count={count} />
              ) : (
                <p className="text-[11px] text-[#565959]">
                  Pas encore d’avis — soyez le premier à noter cet article.
                </p>
              )}
            </div>

            <div className="space-y-1 pb-3 border-b border-[#F6F3EC]">
              <div className="flex items-baseline gap-2">
                {discountPct && (
                  <span className="text-xl font-light text-[#CC0C39]">-{discountPct}%</span>
                )}
                <span className="text-2xl font-bold text-[#0F1111]">
                  {formatFcfa(product.price)}
                </span>
              </div>
              {product.compareAtPrice && (
                <p className="text-xs text-[#565959]">
                  Prix conseillé :{' '}
                  <span className="line-through">{formatFcfa(product.compareAtPrice)}</span>
                </p>
              )}
              <p className="text-xs text-[#565959]">
                {paymentMethods.length > 0
                  ? `Paiement en ligne sécurisé : ${paymentMethods.map((m) => m.label).join(', ')}.`
                  : 'Paiement en ligne sécurisé par Mobile Money.'}
              </p>
              <a
                href="/legal/conditions.html#retours"
                className="text-[11px] text-[#1F7055] font-semibold underline"
              >
                Retours & échanges : voir les conditions de vente
              </a>
            </div>

            {/* Icônes garanties style Amazon */}
            <div className="grid grid-cols-3 gap-2 py-2 border-b border-[#F6F3EC] text-center text-[11px] text-[#1F7055]">
              <div className="flex flex-col items-center gap-1">
                <Truck className="w-5 h-5 text-[#A94E35]" />
                <span>Daloa & Villes alentours</span>
              </div>
              <div className="flex flex-col items-center gap-1">
                <QrCode className="w-5 h-5 text-[#1F7055]" />
                <span>Suivi direct par Code QR</span>
              </div>
              <div className="flex flex-col items-center gap-1">
                <ShieldCheck className="w-5 h-5 text-[#007600]" />
                <span>Contrôlé avant envoi</span>
              </div>
            </div>

            <div>
              <h3 className="text-sm font-bold text-[#0F1111] mb-1.5">À propos de cet article</h3>
              <p className="text-xs sm:text-sm text-[#333333] leading-relaxed mb-2.5">
                {product.description || product.shortDescription}
              </p>
              {product.specs?.length > 0 && (
                <ul className="list-disc pl-4 space-y-1 text-xs text-[#0F1111]">
                  {product.specs.map((spec, idx) => (
                    <li key={idx}>{spec}</li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          {/* Colonne 3 : LA "BUY BOX" ENCADRÉE D'AMAZON (3 cols) */}
          <div className="lg:col-span-3 border border-[#E6DFD2] rounded-lg p-4 space-y-3 bg-white">
            <div className="text-lg sm:text-xl font-bold text-[#0F1111]">{formatFcfa(product.price)}</div>

            <div className="text-xs text-[#0F1111] space-y-1">
              <p>
                Livraison vers <strong>{zoneName}</strong> :{' '}
                <strong className="text-[#B12704]">{formatFcfa(zoneFee)}</strong>
              </p>
              {selectedZone?.eta && (
                <p className="text-[11px] text-[#1F7055] font-semibold">
                  Délai indicatif — {selectedZone.eta}
                </p>
              )}
              {isHeavy ? (
                <p className="text-[11px] text-[#B12704] font-semibold bg-[#FEF8F2] p-2 rounded border border-[#F5D3B3]">
                  Produit lourd / grand gabarit : livraison <strong>2 500 FCFA</strong> dans Daloa
                  et expédition <strong>5 000 FCFA</strong> hors de Daloa.
                </p>
              ) : (
                <p className="text-[11px] text-[#565959]">
                  Aucune livraison gratuite. Colis standard : Daloa Commune 1 000 F · Périphérie
                  1 500 F · Expédition hors Daloa 2 000 F.
                </p>
              )}
            </div>

            <p className={`text-sm font-bold ${outOfStock ? 'text-[#CC0C39]' : 'text-[#007600]'}`}>
              {outOfStock
                ? 'Rupture de stock'
                : `En stock (${product.stock} disponible${product.stock > 1 ? 's' : ''})`}
            </p>
            {!outOfStock && (
              <p className="text-[11px] text-[#565959]">
                Disponibilité vérifiée en direct sur notre stock de Daloa.
              </p>
            )}

            {!outOfStock && (
              <div>
                <label className="block text-xs font-medium text-[#0F1111] mb-1">Quantité :</label>
                <select
                  value={qty}
                  onChange={(e) => setQty(Number(e.target.value))}
                  className="w-full px-3 py-1.5 rounded-md bg-[#EEE9DF] border border-[#E6DFD2] text-xs font-semibold text-[#0F1111] focus:outline-none"
                >
                  {Array.from(
                    { length: Math.max(minOrderQuantityFor(product), Math.min(10, product.stock)) - minOrderQuantityFor(product) + 1 },
                    (_, i) => minOrderQuantityFor(product) + i,
                  ).map((n) => (
                    <option key={n} value={n}>
                      Quantité : {n}
                    </option>
                  ))}
                </select>
                {minOrderQuantityFor(product) > 1 && (
                  <p className="text-[11px] font-semibold text-[#B12704] mt-1">
                    Commande minimum : {minOrderQuantityFor(product)} pièces pour la livraison.
                  </p>
                )}
              </div>
            )}

            <div className="space-y-2 pt-1">
              <button
                type="button"
                disabled={outOfStock}
                onClick={() => {
                  onAddToCart(product, qty);
                  onClose();
                }}
                className="w-full py-2 px-4 rounded-full bg-[#E8BD69] hover:bg-[#D7A74F] border border-[#D5A34A] text-xs font-medium text-[#0F1111] shadow-2xs disabled:opacity-50 cursor-pointer"
              >
                Ajouter au panier
              </button>

              {!outOfStock && onBuyNow && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onBuyNow(product, qty);
                  }}
                  className="w-full py-2 px-4 rounded-full bg-[#DB9250] hover:bg-[#B85D37] border border-[#FF8F00] text-xs font-medium text-[#0F1111] shadow-2xs cursor-pointer"
                >
                  Acheter maintenant
                </button>
              )}
            </div>

            <div className="pt-2 border-t border-[#F6F3EC] text-[11px] text-[#565959] space-y-1">
              <div className="flex justify-between">
                <span>Expédié par</span>
                <strong className="text-[#0F1111]">Pèrôkadô Daloa</strong>
              </div>
              <div className="flex justify-between">
                <span>Paiement</span>
                <strong className="text-[#347C88] flex items-center gap-1">
                  <Lock className="w-3 h-3" /> Paiement sécurisé
                </strong>
              </div>
              <div className="flex justify-between">
                <span>Suivi colis</span>
                <strong className="text-[#0F1111]">Référence + Code QR</strong>
              </div>
            </div>

            <a
              href={buildWhatsappServiceUrl(
                whatsappNumber,
                `Bonjour Service Client Pèrôkadô, je souhaite un renseignement sur l'article "${product.name}" (frais d'expédition selon taille/poids).`
              )}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full pt-1 inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-[#1F7055] hover:text-[#A94E35] hover:underline"
            >
              <MessageCircle className="w-3.5 h-3.5 text-[#25D366]" />
              <span>Question sur le poids ? Service Client</span>
            </a>

            <ProductReviews product={product} initialReviews={product.reviews || []} />
          </div>
        </div>

        {/* PRODUITS ASSOCIÉS : autres articles du même rayon, pour explorer la
            boutique sans repartir de zéro (utile surtout en quincaillerie/BTP). */}
        {relatedProducts.length > 0 && (
          <div className="pt-4 mt-1 border-t border-[#E6DFD2]">
            <h3 className="text-sm font-bold text-[#0F1111] mb-3">
              Dans le même rayon
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {relatedProducts.map((related) => (
                <button
                  key={related.id}
                  type="button"
                  onClick={() => onSelectRelated?.(related)}
                  className="text-left bg-white border border-[#E6DFD2] rounded-md p-2.5 hover:shadow-md transition cursor-pointer"
                >
                  <div className="aspect-square keep-light bg-white flex items-center justify-center mb-1.5">
                    <img
                      src={webpSrcSet(related.imageUrl, 400)}
                      alt={related.name}
                      loading="lazy"
                      decoding="async"
                      className="max-w-full max-h-full object-contain"
                      onError={(e) => {
                        e.currentTarget.onerror = null;
                        e.currentTarget.src = related.imageUrl || '/images/products/placeholder.svg';
                      }}
                    />
                  </div>
                  <p className="text-[11px] font-medium text-[#0F1111] line-clamp-2">
                    {related.name}
                  </p>
                  <p className="text-xs font-bold text-[#0F1111] mt-0.5">
                    {formatFcfa(related.price)}
                  </p>
                  {related.stock > 0 ? (
                    <p className="text-[10px] text-[#007600] font-semibold">En stock</p>
                  ) : (
                    <p className="text-[10px] text-[#CC0C39] font-semibold">Rupture</p>
                  )}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
