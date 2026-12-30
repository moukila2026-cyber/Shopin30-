import React from 'react';
import { ArrowRight, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { CATEGORIES, formatFcfa } from '../../shared/catalog.js';
import { webpSrcSet } from './ProductCard.jsx';

function buildRayons(products = []) {
  return CATEGORIES.filter((c) => c.id !== 'all')
    .map((cat) => {
      const items = products.filter((p) => p.category === cat.id);
      const cover =
        items.find((p) => p.featured && p.imageUrl) || items.find((p) => p.imageUrl) || null;
      return { ...cat, items, cover, count: items.length };
    })
    .filter((cat) => cat.count > 0);
}

/**
 * Visite guidée 3D des rayons : carrousel « coverflow » plein écran.
 * La carte centrale est mise en avant (anneau doré + bouton d'entrée),
 * les cartes latérales pivotent en perspective. Avance automatique
 * (désactivée si l'utilisateur a réduit les animations ou survole la scène),
 * navigation au clavier (←/→/Échap) et au glisser.
 */
export function RayonTour({ products = [], onClose, onSelectCategory }) {
  const rayons = React.useMemo(() => buildRayons(products), [products]);
  const [active, setActive] = React.useState(0);
  const [paused, setPaused] = React.useState(false);
  const closeRef = React.useRef(null);
  const dragRef = React.useRef(null);
  const reducedMotion = React.useMemo(
    () =>
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    []
  );

  const go = React.useCallback(
    (delta) => {
      if (!rayons.length) return;
      setActive((prev) => (prev + delta + rayons.length) % rayons.length);
    },
    [rayons.length]
  );

  const enter = React.useCallback(
    (catId) => {
      onSelectCategory?.(catId);
      onClose?.();
    },
    [onClose, onSelectCategory]
  );

  // Verrouillage du scroll de fond + focus initial sur le bouton fermer.
  React.useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeRef.current?.focus();
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  // Avance automatique de la visite.
  React.useEffect(() => {
    if (paused || reducedMotion || rayons.length < 2) return undefined;
    const timer = setInterval(() => go(1), 4200);
    return () => clearInterval(timer);
  }, [paused, reducedMotion, rayons.length, go]);

  // Clavier : ← → pour voyager, Échap pour quitter.
  React.useEffect(() => {
    const onKey = (event) => {
      if (event.key === 'Escape') onClose?.();
      else if (event.key === 'ArrowRight') go(1);
      else if (event.key === 'ArrowLeft') go(-1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [go, onClose]);

  if (!rayons.length) return null;
  const current = rayons[active];

  return (
    <div
      className="fixed inset-0 z-[70] overflow-hidden text-white"
      role="dialog"
      aria-modal="true"
      aria-label="Visite guidée 3D des rayons Pèrôkadô"
    >
      <div className="hero3d-bg" aria-hidden="true" />
      <div className="relative z-10 flex h-full flex-col">
        <div className="flex items-center justify-between gap-3 px-4 pt-4 sm:px-8">
          <div>
            <p className="text-[11px] font-extrabold tracking-[0.2em] text-[#E8BD69]">
              VISITE GUIDÉE 3D
            </p>
            <h2 className="text-lg font-extrabold sm:text-2xl">
              Explorez les rayons de Pèrôkadô
            </h2>
            <p className="text-xs text-white/70 sm:text-sm" aria-live="polite">
              Rayon {active + 1} sur {rayons.length} — {current.label}
            </p>
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="Fermer la visite guidée"
            className="inline-flex h-11 w-11 flex-none items-center justify-center rounded-full border border-white/30 bg-white/10 backdrop-blur transition hover:bg-white/25 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div
          className="rayon-tour-stage relative flex-1 touch-pan-y"
          style={{ touchAction: 'pan-y' }}
          onMouseEnter={() => setPaused(true)}
          onMouseLeave={() => setPaused(false)}
          onFocus={() => setPaused(true)}
          onBlur={() => setPaused(false)}
          onPointerDown={(event) => {
            dragRef.current = { x: event.clientX, id: event.pointerId };
          }}
          onPointerUp={(event) => {
            const drag = dragRef.current;
            dragRef.current = null;
            if (!drag || drag.id !== event.pointerId) return;
            const dx = event.clientX - drag.x;
            if (dx < -45) go(1);
            else if (dx > 45) go(-1);
          }}
        >
          {rayons.map((cat, index) => {
            let offset = index - active;
            if (offset > rayons.length / 2) offset -= rayons.length;
            if (offset < -rayons.length / 2) offset += rayons.length;
            const abs = Math.abs(offset);
            const isActive = offset === 0;
            return (
              <article
                key={cat.id}
                aria-hidden={!isActive}
                className="rayon-tour-card absolute left-1/2 top-1/2 w-[min(74vw,300px)] overflow-hidden rounded-3xl border border-white/25 bg-[#21241d] shadow-[0_30px_60px_rgba(0,0,0,0.5)]"
                style={{
                  transform: `translate(-50%, -50%) translateX(${offset * 62}%) translateZ(${-abs * 150}px) rotateY(${-offset * 42}deg) scale(${1 - Math.min(abs, 3) * 0.07})`,
                  opacity: abs > 3 ? 0 : 1 - abs * 0.3,
                  zIndex: 30 - abs,
                  pointerEvents: abs <= 2 ? 'auto' : 'none',
                  filter: isActive ? 'none' : `brightness(${1 - Math.min(abs, 3) * 0.18})`,
                }}
              >
                <button
                  type="button"
                  onClick={() => (isActive ? enter(cat.id) : setActive(index))}
                  tabIndex={isActive ? 0 : -1}
                  aria-label={
                    isActive
                      ? `Entrer dans le rayon ${cat.label}, ${cat.count} articles`
                      : `Voir le rayon ${cat.label}`
                  }
                  className="block w-full cursor-pointer text-left"
                >
                  <div className={`keep-light aspect-[4/3] bg-white p-3 ${isActive ? 'ring-4 ring-inset ring-[#E8BD69]' : ''}`}>
                    {cat.cover && (
                      <img
                        src={webpSrcSet(cat.cover.imageUrl, 400)}
                        srcSet={`${webpSrcSet(cat.cover.imageUrl, 400)} 400w, ${webpSrcSet(cat.cover.imageUrl, 800)} 800w`}
                        sizes="300px"
                        alt=""
                        loading={isActive ? 'eager' : 'lazy'}
                        decoding="async"
                        onError={(e) => {
                          e.currentTarget.onerror = null;
                          e.currentTarget.src = cat.cover.imageUrl;
                        }}
                        className="h-full w-full object-contain"
                      />
                    )}
                  </div>
                  <div className="space-y-1.5 p-4">
                    <h3 className="text-base font-extrabold leading-tight sm:text-lg">
                      {cat.shortLabel || cat.label}
                    </h3>
                    <p className="text-xs text-white/70">
                      {cat.count} article{cat.count > 1 ? 's' : ''}
                      {cat.cover ? ` · dès ${formatFcfa(cat.cover.price)}` : ''}
                    </p>
                    {cat.cover && (
                      <p className="line-clamp-1 text-[11px] text-white/55">
                        En vedette : {cat.cover.name}
                      </p>
                    )}
                    {isActive && (
                      <span className="hero3d-cta-primary mt-2 inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold text-[#241A08]">
                        Entrer dans le rayon
                        <ArrowRight className="h-3.5 w-3.5" />
                      </span>
                    )}
                  </div>
                </button>
              </article>
            );
          })}
        </div>

        <div className="flex items-center justify-center gap-3 px-4 pb-3">
          <button
            type="button"
            onClick={() => go(-1)}
            aria-label="Rayon précédent"
            className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-white/30 bg-white/10 backdrop-blur transition hover:bg-white/25 cursor-pointer"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <div className="flex max-w-[55vw] flex-wrap justify-center gap-1.5" role="tablist" aria-label="Choisir un rayon">
            {rayons.map((cat, index) => (
              <button
                key={cat.id}
                type="button"
                role="tab"
                aria-selected={index === active}
                aria-label={`Aller au rayon ${cat.shortLabel || cat.label}`}
                onClick={() => setActive(index)}
                className={`h-2.5 rounded-full transition-all cursor-pointer ${
                  index === active ? 'w-7 bg-[#E8BD69]' : 'w-2.5 bg-white/35 hover:bg-white/70'
                }`}
              />
            ))}
          </div>
          <button
            type="button"
            onClick={() => go(1)}
            aria-label="Rayon suivant"
            className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-white/30 bg-white/10 backdrop-blur transition hover:bg-white/25 cursor-pointer"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        </div>
        <p className="pb-5 text-center text-[11px] text-white/60">
          Glissez ou utilisez les flèches ← → · Cliquez la carte centrale pour entrer dans le rayon
        </p>
      </div>
    </div>
  );
}
