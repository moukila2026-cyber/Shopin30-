import React from 'react';
import {
  MapPin,
  Phone,
  MessageCircle,
  Smartphone,
  QrCode,
  Info,
  ChevronUp,
  ShieldCheck,
  Truck,
  Scale,
  Cookie,
  Store,
} from 'lucide-react';
import { CITIES, cityPath, rayonPath } from '../lib/router.js';
import { BRAND, formatPhoneDisplay } from '../../shared/catalog.js';
import { buildWhatsappServiceUrl } from '../lib/api.js';

export function Footer({
  whatsappNumber,
  shippingDisclaimer,
  deliveryZones,
  onOpenTrack,
  onSelectCategory,
  onOpenLegal,
  onManageCookies,
}) {
  const waHref = buildWhatsappServiceUrl(whatsappNumber);

  return (
    <footer className="mt-14 text-white">
      {/* 1. Barre "Retour en haut" emblématique d'Amazon (#59614C) */}
      <button
        type="button"
        onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
        className="w-full py-3.5 bg-[#59614C] hover:bg-[#485769] text-white text-xs sm:text-sm font-medium flex items-center justify-center gap-1.5 transition cursor-pointer"
      >
        <ChevronUp className="w-4 h-4" />
        <span>Retour en haut</span>
      </button>

      {/* 2. Bandeau de réassurance e-commerce */}
      <div className="bg-[#1B2531] border-b border-white/10">
        <div className="max-w-[1250px] mx-auto px-4 sm:px-6 py-4 grid grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
          <div className="flex items-start gap-2.5">
            <ShieldCheck className="w-5 h-5 text-[#C6743B] shrink-0 mt-0.5" />
            <div>
              <p className="font-bold text-white">Garantie Officielle SMART</p>
              <p className="text-[#CCCCCC] text-[11px]">Appareils neufs contrôlés avant départ</p>
            </div>
          </div>
          <div className="flex items-start gap-2.5">
            <Smartphone className="w-5 h-5 text-[#347C88] shrink-0 mt-0.5" />
            <div>
              <p className="font-bold text-white">Paiement 100% Sécurisé</p>
              <p className="text-[#CCCCCC] text-[11px]">Paiement en ligne protégé</p>
            </div>
          </div>
          <div className="flex items-start gap-2.5">
            <Truck className="w-5 h-5 text-[#C6743B] shrink-0 mt-0.5" />
            <div>
              <p className="font-bold text-white">Livraison Daloa & Côte d’Ivoire</p>
              <p className="text-[#CCCCCC] text-[11px]">Standard dès 1 000 F · Lourds 2 500 F / 5 000 F</p>
            </div>
          </div>
          <div className="flex items-start gap-2.5">
            <QrCode className="w-5 h-5 text-[#25D366] shrink-0 mt-0.5" />
            <div>
              <p className="font-bold text-white">Traçabilité Code QR Direct</p>
              <p className="text-[#CCCCCC] text-[11px]">Suivi temps réel de votre marchandise</p>
            </div>
          </div>
        </div>
      </div>

      {/* 3. Corps 5 colonnes complet #41463A */}
      <div className="bg-[#41463A]">
        <div className="max-w-[1250px] mx-auto px-4 sm:px-6 py-10 sm:py-12 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-8 text-sm">
          {/* Col 1 : À propos de Pèrôkadô */}
          <div className="space-y-2.5">
            <h3 className="font-bold text-base text-white">À propos de Pèrôkadô</h3>
            <p className="text-xs text-[#DDDDDD] leading-relaxed">
              Votre boutique e-commerce de référence basée à <strong>Daloa (Haut-Sassandra)</strong>,
              spécialisée dans les <strong>Motos & Tricycles</strong>, la{' '}
              <strong>Quincaillerie INGCO & Sanitaires FRENCIA</strong>, l’Électroménager{' '}
              <strong>SMART TECHNOLOGY</strong>, le High-Tech, la Mode et la Maison.
            </p>
            <div className="pt-1 space-y-1.5 text-xs text-[#C6743B] font-semibold">
              <p className="flex items-center gap-2">
                <Smartphone className="w-4 h-4 text-[#347C88] shrink-0" />
                <span>Paiement sécurisé en ligne</span>
              </p>
              <p className="flex items-center gap-2">
                <QrCode className="w-4 h-4 shrink-0" />
                <span>Reçu & Suivi direct par Code QR</span>
              </p>
            </div>
          </div>

          {/* Col 2 : Nos Rayons */}
          <div className="space-y-2">
            <h3 className="font-bold text-base text-white">Nos Rayons</h3>
            <ul className="space-y-1.5 text-xs text-[#DDDDDD]">
              {[
                { id: 'quincaillerie-btp', label: 'Quincaillerie, Outillage INGCO & Sanitaires' },
                { id: 'jouets-enfants', label: 'Jouets, Jeux & Univers Enfants' },
                { id: 'motos-tricycles', label: 'Motos & Tricycles Cargo' },
                { id: 'froid', label: 'Réfrigérateurs, Congélateurs & Fontaines SMART' },
                { id: 'lavage-cuisson', label: 'Lave-linge & Gazinières SMART' },
                { id: 'maison', label: 'Petit Électroménager, Mobilier & Maison' },
                { id: 'high-tech', label: 'Google TV, Audio, High-Tech & Téléphonie' },
                { id: 'mode', label: 'Mode, Montres & Bagagerie' },
                { id: 'beaute-cadeaux', label: 'Beauté, Parfums & Coffrets' },
              ].map((cat) => (
                <li key={cat.id}>
                  <a
                    href={rayonPath(cat.id)}
                    onClick={(e) => {
                      // Navigation interne (SPA) tout en gardant une vraie URL crawlable
                      e.preventDefault();
                      onSelectCategory?.(cat.id);
                      window.history.pushState({ pkd: true }, '', rayonPath(cat.id));
                      document.getElementById('catalogue')?.scrollIntoView({ behavior: 'smooth' });
                    }}
                    className="hover:underline hover:text-white text-left cursor-pointer"
                  >
                    {cat.label}
                  </a>
                </li>
              ))}
            </ul>
          </div>

          {/* Col 3 : Villes desservies — maillage interne SEO local */}
          <div className="space-y-2">
            <h3 className="font-bold text-base text-white flex items-center gap-1.5">
              <MapPin className="w-4 h-4 text-[#C6743B]" />
              <span>Nous livrons à</span>
            </h3>
            <ul className="space-y-1.5 text-xs text-[#DDDDDD]">
              {CITIES.map((city) => (
                <li key={city.slug}>
                  <a
                    href={cityPath(city.slug)}
                    onClick={(e) => {
                      e.preventDefault();
                      window.history.pushState({ pkd: true }, '', cityPath(city.slug));
                      window.dispatchEvent(new PopStateEvent('popstate'));
                    }}
                    className="hover:underline hover:text-white"
                  >
                    {city.name} <span className="text-[#999999]">· {city.fee.toLocaleString('fr-FR')} F</span>
                  </a>
                </li>
              ))}
            </ul>
          </div>

          {/* Col 4 : Tarifs Livraison & Produits lourds */}
          <div className="space-y-2.5">
            <h3 className="font-bold text-base text-white flex items-center gap-1.5">
              <MapPin className="w-4 h-4 text-[#C6743B]" />
              <span>Livraison & Expédition</span>
            </h3>
            <ul className="space-y-1 text-xs text-[#DDDDDD]">
              {(deliveryZones || []).slice(0, 4).map((z) => (
                <li key={z.id} className="flex items-center justify-between gap-2">
                  <span>{z.shortName}</span>
                  <strong className="text-white">{z.fee.toLocaleString('fr-FR')} F</strong>
                </li>
              ))}
              <li className="flex items-center justify-between gap-2 pt-1 border-t border-white/10 text-[#C6743B]">
                <span>Lourds (Daloa)</span>
                <strong className="text-white">2 500 F</strong>
              </li>
              <li className="flex items-center justify-between gap-2 text-[#C6743B]">
                <span>Lourds (Hors Daloa)</span>
                <strong className="text-white">5 000 F</strong>
              </li>
            </ul>
            <p className="text-[11px] text-[#CCCCCC] leading-snug flex items-start gap-1.5 pt-1 border-t border-white/10">
              <Info className="w-3.5 h-3.5 text-[#C6743B] shrink-0 mt-0.5" />
              <span>{shippingDisclaimer || BRAND.shippingDisclaimer}</span>
            </p>
          </div>

          {/* Col 5 : Marketplace — recruter des commerçants partenaires (SEO) */}
          <div className="space-y-2">
            <h3 className="font-bold text-base text-white flex items-center gap-1.5">
              <Store className="w-4 h-4 text-[#C6743B]" />
              <span>Marketplace</span>
            </h3>
            <ul className="space-y-1.5 text-xs text-[#DDDDDD]">
              <li>
                <a href="/marketplace" className="hover:underline hover:text-white">
                  Le Marché des vendeurs
                </a>
              </li>
              <li>
                <a href="/vendeur" className="hover:underline hover:text-white font-bold text-[#C6743B]">
                  Espace vendeur — créer ma boutique
                </a>
              </li>
              <li>
                <a href="/vendeur" className="hover:underline hover:text-white">
                  Vendre sur Pèrokadô
                </a>
              </li>
              <li>
                <a href="/vendeur" className="hover:underline hover:text-white">
                  Se connecter à mon espace vendeur
                </a>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onOpenLegal?.('marketplace')}
                  className="hover:underline hover:text-white text-left cursor-pointer"
                >
                  Conditions vendeurs
                </button>
              </li>
            </ul>
            <p className="text-[11px] text-[#CCCCCC] leading-snug pt-1 border-t border-white/10">
              Vous êtes commerçant à Daloa ou ailleurs en Côte d’Ivoire ? Publiez vos articles :
              Pèrokadô gère la livraison et le paiement sécurisé : la commission est ajoutée à votre prix, qui vous revient intégralement.
            </p>
          </div>

          {/* Col 6 : Informations Légales & Conformité CI */}
          <div className="space-y-2">
            <h3 className="font-bold text-base text-white flex items-center gap-1.5">
              <Scale className="w-4 h-4 text-[#C6743B]" />
              <span>Informations Légales</span>
            </h3>
            <ul className="space-y-2 text-xs text-[#DDDDDD]">
              <li>
                <button
                  type="button"
                  onClick={() => onOpenLegal?.('mentions')}
                  className="hover:underline hover:text-white text-left cursor-pointer"
                >
                  Mentions légales (Loi 2013-546 CI)
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onOpenLegal?.('cgv')}
                  className="hover:underline hover:text-white text-left cursor-pointer"
                >
                  Conditions Générales de Vente (CGV)
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onOpenLegal?.('marketplace')}
                  className="hover:underline hover:text-white text-left cursor-pointer"
                >
                  Marketplace &amp; Vendeurs
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onOpenLegal?.('livraison')}
                  className="hover:underline hover:text-white text-left cursor-pointer"
                >
                  Politique de livraison, SAV & Retours
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onOpenLegal?.('confidentialite')}
                  className="hover:underline hover:text-white text-left cursor-pointer"
                >
                  Confidentialité & Données (ARTCI)
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onOpenLegal?.('cookies')}
                  className="hover:underline hover:text-white text-left cursor-pointer"
                >
                  Politique de Cookies
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onManageCookies?.()}
                  className="inline-flex items-center gap-1 text-[#C6743B] hover:underline font-semibold text-left cursor-pointer"
                >
                  <Cookie className="w-3.5 h-3.5" />
                  <span>Gérer mes préférences cookies</span>
                </button>
              </li>
            </ul>
          </div>

          {/* Col 6 : Aide & Service Client */}
          <div className="space-y-2.5">
            <h3 className="font-bold text-base text-white">Service Client</h3>
            <ul className="space-y-2 text-xs text-[#DDDDDD]">
              <li>
                <button
                  type="button"
                  onClick={onOpenTrack}
                  className="text-[#C6743B] hover:underline font-bold text-left cursor-pointer"
                >
                  Suivre mon colis en direct (Code QR)
                </button>
              </li>
              <li>
                <a href="/paiement.html" className="text-[#C6743B] hover:underline font-bold">
                  Comment commander et payer en ligne
                </a>
              </li>
              <li>
                <a
                  href="/guides/quincaillerie-daloa.html"
                  className="text-[#C6743B] hover:underline font-bold"
                >
                  Guide d’achat quincaillerie &amp; BTP à Daloa
                </a>
              </li>
              <li>Siège : Daloa, Haut-Sassandra (CI)</li>
              <li>Ouvert : Lun – Sam (08h00 – 19h30)</li>
              <li>
                <a
                  href="mailto:perokado.com@gmail.com"
                  className="hover:underline hover:text-white"
                >
                  perokado.com@gmail.com
                </a>
              </li>
            </ul>
            <a
              href={waHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#E8BD69] hover:bg-[#D7A74F] text-[#0F1111] text-xs font-bold shadow-xs transition"
            >
              <MessageCircle className="w-4 h-4 text-[#128C7E]" />
              <span>Assistance WhatsApp</span>
            </a>
            <p className="text-xs text-[#CCCCCC] flex items-center gap-1.5 pt-0.5">
              <Phone className="w-3.5 h-3.5 text-[#C6743B]" />
              <span>{formatPhoneDisplay(whatsappNumber || BRAND.defaultWhatsapp)}</span>
            </p>
          </div>
        </div>
      </div>

      {/* 4. Sous-barre finale #252820 avec moyens de paiement & liens légaux rapides */}
      <div className="bg-[#252820] border-t border-[#3A4553]">
        <div className="max-w-[1250px] mx-auto px-4 sm:px-6 py-6 space-y-4 text-xs text-[#CCCCCC]">
          <div className="flex flex-col md:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <img
                src="/images/icon-512.png"
                alt="Pèrôkadô"
                className="w-8 h-8 rounded-lg object-contain shrink-0"
              />
              <span>
                © {new Date().getFullYear()} <strong>Pèrôkadô</strong> — Commerce électronique à
                Daloa, République de Côte d’Ivoire. Tous droits réservés.
              </span>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2 text-[11px]">
              <span className="px-2.5 py-1 rounded bg-[#347C88] text-white font-extrabold">
                PAIEMENT EN LIGNE SÉCURISÉ
              </span>
              <span className="px-2.5 py-1 rounded bg-[#41463A] border border-white/15 text-[#25D366] font-semibold">
                HTTPS / TLS Chiffré
              </span>
            </div>
          </div>

          <div className="pt-3 border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-3 text-[11px] text-[#AAAAAA]">
            <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1">
              <button
                type="button"
                onClick={() => onOpenLegal?.('cgv')}
                className="hover:text-white cursor-pointer"
              >
                CGV
              </button>
              <button
                type="button"
                onClick={() => onOpenLegal?.('mentions')}
                className="hover:text-white cursor-pointer"
              >
                Mentions légales
              </button>
              <button
                type="button"
                onClick={() => onOpenLegal?.('confidentialite')}
                className="hover:text-white cursor-pointer"
              >
                Protection des données (ARTCI)
              </button>
              <button
                type="button"
                onClick={() => onOpenLegal?.('cookies')}
                className="hover:text-white cursor-pointer"
              >
                Cookies
              </button>
            </div>

            <a
              href={BRAND.studioCredit.whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-[#C6743B] transition"
            >
              Propulsé par {BRAND.studioCredit.name} ({BRAND.studioCredit.phoneDisplay})
            </a>
          </div>
        </div>
      </div>

      {/* Bouton flottant Service Client WhatsApp */}
      <a
        href={waHref}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Service client WhatsApp"
        className="fixed bottom-5 right-5 z-30 inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-[#25D366] hover:bg-[#1EBE5D] text-white font-bold text-xs shadow-xl transition"
      >
        <MessageCircle className="w-5 h-5" />
        <span className="hidden sm:inline">Service Client</span>
      </a>
    </footer>
  );
}
