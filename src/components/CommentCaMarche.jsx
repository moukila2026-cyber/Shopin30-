import React from 'react';
import {
  ArrowRight,
  Banknote,
  QrCode,
  Search,
  ShieldCheck,
  ShoppingCart,
  Store,
  Tag,
  Truck,
  Wallet,
} from 'lucide-react';

/**
 * Sections de conversion de la page d'accueil, sous les rayons :
 * 1. bandeau de chiffres réels (compteur animé au scroll),
 * 2. vidéo explicative « comment acheter et vendre » + pas-à-pas,
 * 3. doubles appels à l'action : visiter la boutique / devenir vendeur.
 * Aucun chiffre inventé : seuls le catalogue et les services affichés
 * sur le site sont mis en avant.
 */

function useCountUp(target, started, duration = 1300) {
  const [value, setValue] = React.useState(0);
  React.useEffect(() => {
    if (!started) return undefined;
    if (
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      setValue(target);
      return undefined;
    }
    let raf = 0;
    const t0 = performance.now();
    const tick = (now) => {
      const p = Math.min(1, (now - t0) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      setValue(Math.round(target * eased));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [started, target, duration]);
  return value;
}

function StatCounter({ target, label, started }) {
  const value = useCountUp(target, started);
  return (
    <div className="text-center sm:text-left">
      <p className="text-3xl font-extrabold tracking-tight text-[#E8BD69] sm:text-4xl">
        {value.toLocaleString('fr-FR')}
      </p>
      <p className="mt-1 text-xs font-medium text-white/70 sm:text-sm">{label}</p>
    </div>
  );
}

const BUYER_STEPS = [
  {
    icon: Search,
    title: 'Trouvez votre article',
    text: '13 rayons et la recherche rapide, de la moto au smartphone.',
  },
  {
    icon: ShoppingCart,
    title: 'Commandez en 2 minutes',
    text: 'Ajoutez au panier, sans créer de compte.',
  },
  {
    icon: Wallet,
    title: 'Payez par Mobile Money',
    text: 'Orange Money, MTN MoMo, Moov Money ou Djamo, en toute sécurité.',
  },
  {
    icon: QrCode,
    title: 'Suivez votre colis',
    text: 'Scannez le QR Code et suivez la livraison en temps réel.',
  },
];

const SELLER_STEPS = [
  {
    icon: Store,
    title: 'Ouvrez votre boutique vendeur',
    text: 'Rejoignez les commerçants partenaires de la marketplace.',
  },
  {
    icon: Tag,
    title: 'Publiez vos articles',
    text: 'Photos, prix, stock : vous gardez la main sur tout.',
  },
  {
    icon: Banknote,
    title: 'Vos gains restent intacts',
    text: 'La commission de 10 % s’ajoute au prix du vendeur, sans diminuer vos gains.',
  },
  {
    icon: Truck,
    title: 'Recevez vos commandes',
    text: 'Pèrôkadô vous apporte les clients ; livraison et suivi QR inclus.',
  },
];

function StepsCard({ title, icon: Icon, steps, dark = false }) {
  return (
    <div
      className={`rounded-3xl border p-5 shadow-sm sm:p-6 ${
        dark
          ? 'border-[#252820] bg-[#252820] text-white'
          : 'border-[#E6DFD2] bg-white'
      }`}
    >
      <h3 className="flex items-center gap-2.5 text-lg font-extrabold">
        <span
          className={`inline-flex h-10 w-10 items-center justify-center rounded-full ${
            dark ? 'bg-[#E8BD69] text-[#241A08]' : 'bg-[#252820] text-[#E8BD69]'
          }`}
        >
          <Icon className="h-5 w-5" />
        </span>
        {title}
      </h3>
      <ol className="mt-5 space-y-4">
        {steps.map((step, index) => {
          const StepIcon = step.icon;
          return (
            <li key={step.title} className="flex items-start gap-3.5">
              <span
                className={`relative inline-flex h-9 w-9 flex-none items-center justify-center rounded-full text-sm font-extrabold ${
                  dark
                    ? 'bg-[#E8BD69] text-[#241A08]'
                    : 'bg-[#F6F3EC] text-[#A94E35] ring-1 ring-[#E6DFD2]'
                }`}
              >
                {index + 1}
                <StepIcon className="absolute -bottom-1 -right-1 h-4 w-4 rounded-full bg-white p-0.5 text-[#252820] ring-1 ring-[#E6DFD2]" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-bold leading-snug sm:text-[15px]">{step.title}</p>
                <p
                  className={`mt-0.5 text-xs leading-relaxed sm:text-sm ${
                    dark ? 'text-white/70' : 'text-[#565959]'
                  }`}
                >
                  {step.text}
                </p>
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

export function CommentCaMarche({ products = [] }) {
  const statsRef = React.useRef(null);
  const [statsStarted, setStatsStarted] = React.useState(false);

  React.useEffect(() => {
    const node = statsRef.current;
    if (!node || typeof IntersectionObserver !== 'function') {
      setStatsStarted(true);
      return undefined;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setStatsStarted(true);
          observer.disconnect();
        }
      },
      { threshold: 0.3 }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const articlesCount = products.length || 498;
  const rayonsCount =
    React.useMemo(
      () => new Set(products.map((p) => p.category).filter(Boolean)).size,
      [products]
    ) || 13;

  const scrollToBoutique = () => {
    document
      .getElementById('catalogue')
      ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="mx-auto w-full max-w-[1500px]">
      {/* CHIFFRES CLÉS — uniquement des faits du catalogue et des services */}
      <section ref={statsRef} aria-label="Pèrôkadô en chiffres" className="px-2 pt-10 sm:px-6">
        <div className="rounded-3xl bg-[#252820] px-6 py-8 text-white shadow-[0_24px_50px_rgba(23,25,20,0.28)] sm:px-10">
          <p className="text-center text-[11px] font-extrabold tracking-[0.22em] text-[#E8BD69] sm:text-left">
            PEROKADO.COM EN CHIFFRES
          </p>
          <div className="mt-6 grid grid-cols-2 gap-x-6 gap-y-8 lg:grid-cols-4">
            <StatCounter target={articlesCount} label="articles sur la boutique" started={statsStarted} />
            <StatCounter target={rayonsCount} label="rayons à explorer" started={statsStarted} />
            <div className="text-center sm:text-left">
              <p className="text-3xl font-extrabold tracking-tight text-[#E8BD69] sm:text-4xl">1 000 F</p>
              <p className="mt-1 text-xs font-medium text-white/70 sm:text-sm">de livraison dès, à Daloa</p>
            </div>
            <div className="text-center sm:text-left">
              <p className="text-3xl font-extrabold tracking-tight text-[#E8BD69] sm:text-4xl">24/7</p>
              <p className="mt-1 text-xs font-medium text-white/70 sm:text-sm">suivi de colis par QR Code</p>
            </div>
          </div>
          <p className="mt-7 flex flex-wrap items-center justify-center gap-2 border-t border-white/10 pt-5 text-center text-xs text-white/65 sm:justify-start sm:text-left sm:text-sm">
            <ShieldCheck className="h-4 w-4 flex-none text-[#7FD1AE]" />
            Paiement 100 % Mobile Money : Orange Money, MTN MoMo, Moov Money, Djamo.
          </p>
        </div>
      </section>

      {/* VIDÉO EXPLICATIVE + PAS-À-PAS */}
      <section id="comment-ca-marche" aria-label="Comment acheter et vendre sur Pèrôkadô" className="scroll-mt-28 px-2 pt-14 sm:px-6">
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-[11px] font-extrabold tracking-[0.22em] text-[#A94E35]">
            COMMENT ÇA MARCHE ?
          </p>
          <h2 className="mt-2 text-2xl font-extrabold tracking-tight text-[#0F1111] sm:text-4xl">
            Acheter et vendre sur Pèrôkadô, c’est simple.
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-[#565959] sm:text-base">
            Regardez la courte vidéo ci-dessous, puis lancez-vous : la boutique
            vous attend, et votre boutique vendeur ne demande qu’à ouvrir.
          </p>
        </div>

        <div className="mt-9 grid items-start gap-6 lg:grid-cols-[1.15fr_1fr]">
          <figure>
            <div className="overflow-hidden rounded-3xl border border-[#252820]/20 bg-[#14160f] shadow-[0_30px_60px_rgba(23,25,20,0.35)]">
              <video
                controls
                playsInline
                preload="none"
                poster="/videos/comment-ca-marche-poster.jpg"
                src="/videos/comment-ca-marche.mp4"
                className="aspect-video w-full"
                aria-label="Vidéo explicative : comment acheter et vendre sur Pèrôkadô"
              >
                Votre navigateur ne peut pas lire cette vidéo. Retrouvez les
                étapes détaillées dans les cartes ci-contre.
              </video>
            </div>
            <figcaption className="mt-3 flex items-start gap-2 px-1 text-xs leading-relaxed text-[#565959] sm:text-sm">
              <ShieldCheck className="mt-0.5 h-4 w-4 flex-none text-[#1F7055]" />
              Commander prend deux minutes, payer est sécurisé par Mobile Money,
              et chaque colis se suit par QR Code. Côté vendeurs, la commission
              s’ajoute au prix fixé : vos gains restent intacts.
            </figcaption>
          </figure>

          <div className="space-y-5">
            <StepsCard title="Pour acheter" icon={ShoppingCart} steps={BUYER_STEPS} />
            <StepsCard title="Pour vendre" icon={Store} steps={SELLER_STEPS} dark />
          </div>
        </div>
      </section>

      {/* DOUBLE APPEL À L'ACTION */}
      <section aria-label="Passer à l'action" className="grid gap-4 px-2 pb-6 pt-14 sm:px-6 md:grid-cols-2">
        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#E8BD69] to-[#D7A74F] p-6 text-[#241A08] shadow-lg sm:p-8">
          <ShoppingCart className="absolute -right-4 -top-4 h-28 w-28 rotate-12 text-white/15" aria-hidden="true" />
          <h3 className="relative text-xl font-extrabold sm:text-2xl">Prêt à commander&nbsp;?</h3>
          <p className="relative mt-2 max-w-sm text-sm font-medium leading-relaxed text-[#241A08]/80">
            Des centaines d’articles du quotidien, payés en Mobile Money et
            livrés à Daloa dès 1 000 F. Suivi QR jusqu’à votre porte.
          </p>
          <button
            type="button"
            onClick={scrollToBoutique}
            className="relative mt-5 inline-flex items-center gap-2 rounded-full bg-[#252820] px-6 py-3 text-sm font-bold text-white shadow-lg transition hover:bg-black cursor-pointer"
          >
            Ouvrir la boutique
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>

        <div className="relative overflow-hidden rounded-3xl bg-[#252820] p-6 text-white shadow-lg sm:p-8">
          <Store className="absolute -right-4 -top-4 h-28 w-28 -rotate-12 text-white/10" aria-hidden="true" />
          <h3 className="relative text-xl font-extrabold sm:text-2xl">Commerçants : vendez sur Pèrôkadô</h3>
          <p className="relative mt-2 max-w-sm text-sm font-medium leading-relaxed text-white/75">
            Publiez vos articles, fixez vos prix et gardez vos gains : la
            commission s’ajoute au prix du vendeur. Pèrôkadô vous apporte les
            clients, la livraison et le suivi QR.
          </p>
          <a
            href="/vendeur"
            className="hero3d-cta-primary relative mt-5 inline-flex items-center gap-2 rounded-full px-6 py-3 text-sm font-bold text-[#241A08]"
          >
            Ouvrir ma boutique vendeur
            <ArrowRight className="h-4 w-4" />
          </a>
        </div>
      </section>
    </div>
  );
}
