import React from 'react';
import { SearchX, Home, Store, MessageCircle, PackageSearch, ArrowRight } from 'lucide-react';

/**
 * Page introuvable (404) de la boutique.
 * ---------------------------------------------------------------------------
 * Une URL inconnue, une fiche produit retirée de la vente, un rayon ou une
 * ville inexistante ne doivent JAMAIS réafficher l'accueil : ce serait du
 * contenu dupliqué pour Google et une impasse pour le client. Cette page
 * réoriente vers le catalogue, le Marché des vendeurs et le Service Client
 * WhatsApp, et l'application la marque `noindex` (voir applyRouteMeta).
 */
export function NotFoundPage({ path, products = [], categories = [], whatsappNumber, onOpenTrack }) {
  const suggestions = React.useMemo(() => {
    const inStock = products.filter((p) => Number(p.stock) > 0 && p.slug);
    const picks = inStock.filter((p) => p.isFeatured || p.isBestSeller);
    return (picks.length >= 4 ? picks : inStock).slice(0, 4);
  }, [products]);

  const rayons = (categories || []).filter((c) => c.id && c.id !== 'all').slice(0, 6);
  const waLink = whatsappNumber
    ? `https://wa.me/${String(whatsappNumber).replace(/\D/g, '')}`
    : null;

  return (
    <main className="flex-1 max-w-[1100px] w-full mx-auto px-3 sm:px-6 py-8 sm:py-12 space-y-5">
      <div className="bg-white border border-[#D5D9D9] rounded-xl p-6 sm:p-9 text-center space-y-3 shadow-2xs">
        <div className="mx-auto w-14 h-14 rounded-full bg-[#FFF4E5] flex items-center justify-center">
          <SearchX className="w-7 h-7 text-[#C7511F]" aria-hidden="true" />
        </div>
        <p className="text-xs font-bold uppercase tracking-wider text-[#FF9900]">Erreur 404</p>
        <h1 className="text-xl sm:text-2xl font-bold text-[#0F1111]">
          Cette page n’existe pas ou n’est plus disponible
        </h1>
        <p className="text-xs sm:text-sm text-[#565959] max-w-2xl mx-auto leading-relaxed">
          L’adresse <code className="px-1.5 py-0.5 rounded bg-[#F0F2F2] text-[#0F1111] break-all">{path || '/'}</code>{' '}
          ne correspond à aucune page de la boutique. L’article a peut-être été vendu, retiré par son
          commerçant, ou le lien est incomplet. Rien n’est perdu : tout le catalogue reste accessible
          ci-dessous.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
          <a
            href="/"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#FF9900] text-[#131921] text-xs font-bold hover:bg-[#e88b00] transition"
          >
            <Home className="w-3.5 h-3.5" aria-hidden="true" />
            Retour à la boutique
          </a>
          <a
            href="/marketplace"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#131921] text-white text-xs font-bold hover:bg-[#232F3E] transition"
          >
            <Store className="w-3.5 h-3.5 text-[#FF9900]" aria-hidden="true" />
            Le Marché des vendeurs
          </a>
          {waLink && (
            <a
              href={waLink}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-[#D5D9D9] text-[#0F1111] text-xs font-bold hover:bg-[#F0F2F2] transition"
            >
              <MessageCircle className="w-3.5 h-3.5 text-[#128C7E]" aria-hidden="true" />
              Demander au Service Client
            </a>
          )}
          {typeof onOpenTrack === 'function' && (
            <button
              type="button"
              onClick={onOpenTrack}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-[#D5D9D9] text-[#0F1111] text-xs font-bold hover:bg-[#F0F2F2] transition cursor-pointer"
            >
              <PackageSearch className="w-3.5 h-3.5 text-[#C7511F]" aria-hidden="true" />
              Suivre ma commande
            </button>
          )}
        </div>
      </div>

      {rayons.length > 0 && (
        <section className="bg-white border border-[#D5D9D9] rounded-xl p-5 space-y-3">
          <h2 className="text-sm font-bold text-[#0F1111]">Explorer nos rayons</h2>
          <ul className="flex flex-wrap gap-2">
            {rayons.map((c) => (
              <li key={c.id}>
                <a
                  href={`/rayon/${c.id}`}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#F0F2F2] border border-[#D5D9D9] text-[11px] font-bold text-[#0F1111] hover:bg-[#EAEDED] transition"
                >
                  {c.shortLabel || c.label}
                  <ArrowRight className="w-3 h-3 text-[#FF9900]" aria-hidden="true" />
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}

      {suggestions.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-sm font-bold text-[#0F1111]">Articles disponibles tout de suite</h2>
          <ul className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {suggestions.map((p) => (
              <li key={p.id}>
                <a
                  href={`/produit/${p.slug}`}
                  className="group block bg-white border border-[#D5D9D9] rounded-lg overflow-hidden hover:shadow-md transition"
                >
                  <div className="aspect-square bg-[#F7FAFA] overflow-hidden">
                    <img
                      src={p.imageUrl}
                      alt={p.name}
                      loading="lazy"
                      className="w-full h-full object-contain group-hover:scale-105 transition"
                    />
                  </div>
                  <div className="p-2.5 space-y-1">
                    <p className="text-[11px] font-bold text-[#0F1111] line-clamp-2 leading-snug">{p.name}</p>
                    <p className="text-xs font-bold text-[#C7511F]">
                      {Number(p.price).toLocaleString('fr-FR')} F CFA
                    </p>
                    {p.vendor?.shopName && (
                      <p className="text-[10px] text-[#565959]">Vendu par {p.vendor.shopName}</p>
                    )}
                  </div>
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}
