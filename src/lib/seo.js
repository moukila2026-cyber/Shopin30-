// ==============================================================================
// PÈRÔKADÔ — Données structurées schema.org (produits, boutique, fil d'Ariane)
// ==============================================================================
// Générer du JSON-LD permet à Google d'afficher prix, disponibilité, note et
// zone de livraison directement dans les résultats de recherche locaux
// (« perokado daloa », « frigo daloa »...). C'est le levier n°1 pour le SEO local.
// ==============================================================================
import { formatFcfa } from '../../shared/catalog.js';

const SITE_URL = 'https://www.perokado.com';

/** Retire les caractères qui casseraient un script inline. */
function safeJson(value) {
  return JSON.stringify(value).replace(/</g, '\\u003c').replace(/>/g, '\\u003e');
}

export function buildOrganizationSchema(brand) {
  return {
    '@context': 'https://schema.org',
    '@type': 'OnlineStore',
    '@id': `${SITE_URL}/#organization`,
    name: brand?.name || 'Pèrôkadô',
    url: SITE_URL,
    logo: `${SITE_URL}/images/icon-512.png`,
    image: `${SITE_URL}/images/og-perokado.png`,
    description:
      brand?.shortDescription ||
      'Boutique en ligne à Daloa : électroménager, motos et tricycles, quincaillerie BTP, maison.',
    telephone: '+225 05 01 30 33 43',
    currenciesAccepted: 'XOF',
    paymentAccepted: 'Paiement mobile',
    areaServed: [
      { '@type': 'City', name: 'Daloa' },
      { '@type': 'City', name: 'Issia' },
      { '@type': 'City', name: 'Vavoua' },
      { '@type': 'City', name: 'Zoukougbeu' },
      { '@type': 'City', name: 'Bouaflé' },
      { '@type': 'City', name: 'Sinfra' },
      { '@type': 'City', name: 'Gagnoa' },
    ],
    address: {
      '@type': 'PostalAddress',
      addressLocality: 'Daloa',
      addressRegion: 'Haut-Sassandra',
      addressCountry: 'CI',
    },
    openingHoursSpecification: [
      {
        '@type': 'OpeningHoursSpecification',
        dayOfWeek: [
          'Monday',
          'Tuesday',
          'Wednesday',
          'Thursday',
          'Friday',
          'Saturday',
        ],
        opens: '08:00',
        closes: '19:30',
      },
    ],
  };
}

export function buildWebsiteSchema(brand) {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    '@id': `${SITE_URL}/#website`,
    url: SITE_URL,
    name: brand?.name || 'Pèrôkadô',
    inLanguage: 'fr-CI',
    publisher: { '@id': `${SITE_URL}/#organization` },
    potentialAction: {
      '@type': 'SearchAction',
      target: { '@type': 'EntryPoint', urlTemplate: `${SITE_URL}/recherche?q={search_term_string}` },
      'query-input': 'required name=search_term_string',
    },
  };
}

export function buildProductSchema(product, brand) {
  const url = `${SITE_URL}/produit/${encodeURIComponent(product.slug || product.id)}`;
  const node = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    '@id': `${url}#product`,
    name: product.name,
    description: product.shortDescription || product.description || product.name,
    sku: product.id,
    image: [
      String(product.imageUrl || '').startsWith('http')
        ? product.imageUrl
        : `${SITE_URL}${product.imageUrl || ''}`,
    ],
    url,
    brand: {
      '@type': 'Brand',
      // On déduit la marque du nom du produit pour rester fidèle au catalogue.
      name: inferBrandName(product),
    },
    offers: {
      '@type': 'Offer',
      url,
      priceCurrency: 'XOF',
      price: String(product.price),
      availability:
        Number(product.stock) > 0
          ? 'https://schema.org/InStock'
          : 'https://schema.org/OutOfStock',
      itemCondition: 'https://schema.org/NewCondition',
      seller: { '@id': `${SITE_URL}/#organization` },
      areaServed: 'Daloa, Côte d’Ivoire',
      priceValidUntil: '2027-12-31',
    },
  };

  if (product.compareAtPrice && Number(product.compareAtPrice) > Number(product.price)) {
    // Prix barré lisible par Google (affichage « promo »)
    node.offers.priceSpecification = {
      '@type': 'UnitPriceSpecification',
      price: String(product.price),
      priceCurrency: 'XOF',
    };
  }

  if (product.category) {
    node.category = product.category;
  }

  return node;
}

export function inferBrandName(product) {
  const name = String(product.name || '');
  if (/legrand/i.test(name)) return 'Legrand';
  if (/midea/i.test(name)) return 'Midea Lighting';
  if (/emtop/i.test(name)) return 'EMTOP';
  if (/ingco/i.test(name)) return 'INGCO';
  if (/smart technology/i.test(name)) return 'SMART TECHNOLOGY';
  if (/force/i.test(name)) return 'FORCE';
  if (/schneider/i.test(name)) return 'Schneider Electric';
  if (/timberland/i.test(name)) return 'Timberland';
  if (/new balance/i.test(name)) return 'New Balance';
  if (/casio/i.test(name)) return 'Casio';
  if (/nike/i.test(name)) return 'Nike';
  if (/puma/i.test(name)) return 'Puma';
  if (/vans/i.test(name)) return 'Vans';
  if (/kayano|asics/i.test(name)) return 'ASICS';
  if (/rowenta/i.test(name)) return 'Rowenta';
  if (/decakila/i.test(name)) return 'Decakila';
  if (/apsonic/i.test(name)) return 'Apsonic';
  if (/haojue/i.test(name)) return 'Haojue';
  if (/tvs/i.test(name)) return 'TVS';
  if (/frencia/i.test(name)) return 'FRENCIA';
  if (/nilo/i.test(name)) return 'Legrand';
  return 'Pèrôkadô';
}

export function buildBreadcrumbSchema(items) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: item.name,
      item: item.url?.startsWith('http') ? item.url : `${SITE_URL}${item.url || '/'}`,
    })),
  };
}

export function buildStoreItemListSchema(products, categories) {
  return {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    numberOfItems: products.length,
    itemListElement: products.slice(0, 60).map((product, index) => {
      const cat = categories.find((c) => c.id === product.category);
      return {
        '@type': 'ListItem',
        position: index + 1,
        name: product.name,
        url: `${SITE_URL}/produit/${encodeURIComponent(product.slug || product.id)}`,
        item: {
          '@type': 'Product',
          name: product.name,
          image: `${SITE_URL}${product.imageUrl || ''}`,
          category: cat?.label || product.category,
          offers: {
            '@type': 'Offer',
            price: String(product.price),
            priceCurrency: 'XOF',
            availability:
              Number(product.stock) > 0
                ? 'https://schema.org/InStock'
                : 'https://schema.org/OutOfStock',
          },
        },
      };
    }),
  };
}

/**
 * Injecte (ou remplace) un bloc JSON-LD identifié dans le <head>.
 * Utilisé côté client après chargement du catalogue.
 */
export function injectJsonLd(id, schema) {
  if (typeof document === 'undefined') return;
  let el = document.getElementById(id);
  if (!el) {
    el = document.createElement('script');
    el.type = 'application/ld+json';
    el.id = id;
    document.head.appendChild(el);
  }
  el.textContent = JSON.stringify(schema);
}

export { SITE_URL, safeJson };

// ==============================================================================
// MÉTADONNÉES PAR ROUTE — titre, description, URL canonique, Open Graph, robots
// ------------------------------------------------------------------------------
// La boutique est une application servie par UNE seule coquille HTML : sans
// réécriture des balises à chaque changement d'URL, toutes les fiches produit,
// tous les rayons et toutes les boutiques partenaires héritent du
// <link rel="canonical"> de l'accueil et sont traités comme des doublons par
// Google (donc désindexés). Chaque route publie maintenant ses propres balises.
// ==============================================================================

const DEFAULT_TITLE =
  'Pèrôkadô | Boutique en ligne à Daloa : Motos, Électroménager, Quincaillerie';
const DEFAULT_IMAGE = `${SITE_URL}/images/og-perokado.png`;

/** Coupe un texte à la longueur utile pour un extrait de recherche (~155 s). */
function clip(text, max = 155) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max);
  const lastSpace = cut.lastIndexOf(' ');
  const body = lastSpace > max * 0.6 ? cut.slice(0, lastSpace) : cut;
  return `${body.replace(/[,;:.]\s*$/, '')}…`;
}

function absoluteImage(value) {
  const url = String(value || '');
  if (!url) return DEFAULT_IMAGE;
  if (/^https?:\/\//i.test(url)) return url;
  return `${SITE_URL}${url.startsWith('/') ? '' : '/'}${url}`;
}

function upsertMeta({ name, property }, content) {
  if (typeof document === 'undefined' || content == null || content === '') return;
  const selector = name ? `meta[name="${name}"]` : `meta[property="${property}"]`;
  let el = document.querySelector(selector);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(name ? 'name' : 'property', name || property);
    document.head.appendChild(el);
  }
  el.setAttribute('content', String(content));
}

function upsertCanonical(href) {
  if (typeof document === 'undefined') return;
  let link = document.querySelector('link[rel="canonical"]');
  if (!link) {
    link = document.createElement('link');
    link.rel = 'canonical';
    document.head.appendChild(link);
  }
  link.setAttribute('href', href);
}

/**
 * Publie les balises <title>, description, canonical, Open Graph et robots.
 * @param {{path: string, title: string, description: string, image?: string, robots?: string, ogType?: string}} meta
 */
export function applyRouteMeta(meta) {
  if (typeof document === 'undefined' || !meta) return;
  if (meta.title) document.title = meta.title;
  upsertMeta({ name: 'description' }, meta.description);
  const canonical = `${SITE_URL}${meta.path || '/'}`;
  upsertCanonical(canonical);
  upsertMeta({ property: 'og:type' }, meta.ogType || 'website');
  upsertMeta({ property: 'og:url' }, canonical);
  upsertMeta({ property: 'og:title' }, meta.ogType === 'product' ? meta.title : meta.title);
  upsertMeta({ property: 'og:description' }, meta.description);
  upsertMeta({ property: 'og:image' }, absoluteImage(meta.image));
  // Page introuvable : jamais indexée, mais les liens restent suivis.
  const existingRobots = document.querySelector('meta[name="robots"]');
  if (meta.robots) {
    upsertMeta({ name: 'robots' }, meta.robots);
  } else if (existingRobots) {
    existingRobots.remove();
  }
}

const notFoundMeta = (path) => ({
  path: path || '/',
  title: 'Page introuvable (404) | Pèrôkadô Daloa',
  description:
    'Cette page n’existe pas ou l’article a été retiré. Retrouvez le catalogue Pèrôkadô, le Marché des vendeurs et la livraison à Daloa.',
  image: DEFAULT_IMAGE,
  robots: 'noindex, follow',
});

/**
 * Construit les métadonnées d'une route à partir des données vivantes.
 * @param {{route: {name: string, param?: string}, product?: object|null, city?: object|null,
 *          category?: object|null, shop?: object|null, productCount?: number,
 *          partnerCount?: number, vendorCount?: number}} ctx
 */
export function buildRouteMeta({
  route,
  product = null,
  city = null,
  category = null,
  shop = null,
  productCount = 0,
  partnerCount = 0,
  vendorCount = 0,
  query = '',
}) {
  const kind = route?.name || 'home';
  const param = route?.param || '';

  // Page de résultats : utile à l'utilisateur, jamais indexée (une recherche
  // n'est pas une page de contenu, et son URL change à chaque mot tapé).
  if (kind === 'search') {
    const q = String(query || '').trim();
    return {
      path: q ? `/recherche?q=${encodeURIComponent(q)}` : '/recherche',
      title: q ? `Recherche « ${q} » — ${productCount} articles | Pèrôkadô Daloa` : 'Recherche | Pèrôkadô Daloa',
      description: q
        ? `${productCount} articles du catalogue Pèrôkadô répondent à « ${q} » : High-Tech, Électroménager, Quincaillerie BTP, Mode & Maison. Livraison dès 1 000 F à Daloa.`
        : 'Recherchez un article dans tout le catalogue Pèrôkadô : High-Tech, Électroménager, Quincaillerie BTP, Mode & Maison à Daloa.',
      image: DEFAULT_IMAGE,
      robots: 'noindex, follow',
    };
  }

  if (kind === 'product') {
    if (!product) return notFoundMeta(`/produit/${encodeURIComponent(param)}`);
    const price = formatFcfa(product.price);
    const compare = product.compareAtPrice && Number(product.compareAtPrice) > Number(product.price)
      ? ` (au lieu de ${formatFcfa(product.compareAtPrice)})`
      : '';
    const seller = product.vendor?.shopName
      ? ` Vendu par ${product.vendor.shopName}, commerçant partenaire de ${product.vendor.city || 'Côte d’Ivoire'}.`
      : ' Vendu et expédié par Pèrôkadô Daloa.';
    const availability = Number(product.stock) > 0
      ? `En stock (${product.stock} disponible${Number(product.stock) > 1 ? 's' : ''}).`
      : 'Sur commande.';
    return {
      path: `/produit/${encodeURIComponent(product.slug || product.id)}`,
      title: `${product.name} — ${price}${compare} | Pèrôkadô Daloa`,
      description: clip(
        `${product.shortDescription || product.description || product.name} Prix : ${price}${compare}${seller} ${availability} Livraison dès 1 000 F à Daloa, paiement mobile sécurisé, suivi par Code QR.`
      ),
      image: product.imageUrl,
      ogType: 'product',
    };
  }

  if (kind === 'rayon') {
    if (!category || category.id === 'all') {
      return category
        ? {
            path: '/',
            title: DEFAULT_TITLE,
            description: `${productCount} articles High-Tech, Électroménager, Quincaillerie BTP, Mode & Maison à Daloa. Livraison dès 1 000 F, paiement mobile sécurisé, suivi par Code QR.`,
            image: DEFAULT_IMAGE,
          }
        : notFoundMeta(`/rayon/${encodeURIComponent(param)}`);
    }
    return {
      path: `/rayon/${encodeURIComponent(category.id)}`,
      title: `${category.label} — ${category.count != null ? `${category.count} articles` : 'catalogue'} | Pèrôkadô Daloa`,
      description: clip(
        `Achetez ${category.label} à Daloa et dans toute la Côte d’Ivoire : ${category.count != null ? `${category.count} articles disponibles` : 'large sélection'}. Livraison dès 1 000 F, paiement mobile, suivi de colis par Code QR.`
      ),
      image: DEFAULT_IMAGE,
    };
  }

  if (kind === 'ville') {
    if (!city) return notFoundMeta(`/ville/${encodeURIComponent(param)}`);
    return {
      path: `/ville/${encodeURIComponent(city.slug)}`,
      title: `${city.title} | Pèrôkadô`,
      description: clip(city.intro, 158),
      image: DEFAULT_IMAGE,
    };
  }

  if (kind === 'marketplace') {
    return {
      path: '/marketplace',
      title: 'Marché des vendeurs — Commerçants partenaires | Marketplace Pèrôkadô Daloa',
      description: clip(
        `${vendorCount || 'Des'} commerçants partenaires vendent sur Pèrôkadô : ${partnerCount || 'de nombreux'} articles (mode, mèches, alimentation, high-tech, maison) livrés à Daloa et partout en Côte d’Ivoire. Vous aussi, vendez sur Pèrôkadô : vous fixez votre prix, nous encaissons et nous livrons.`
      ),
      image: DEFAULT_IMAGE,
    };
  }

  if (kind === 'boutique') {
    if (!shop) {
      return {
        path: `/boutique/${encodeURIComponent(param)}`,
        title: 'Boutique partenaire | Marketplace Pèrôkadô Daloa',
        description: 'Boutique d’un commerçant partenaire sur la Marketplace Pèrôkadô : articles, prix et disponibilité en temps réel, livraison à Daloa.',
        image: DEFAULT_IMAGE,
      };
    }
    return {
      path: `/boutique/${encodeURIComponent(shop.slug)}`,
      title: `${shop.shopName} — Boutique partenaire | Marketplace Pèrôkadô`,
      description: clip(
        `${shop.description || `${shop.shopName}, commerçant partenaire Pèrôkadô`}${shop.city ? ` À ${shop.city}, Côte d’Ivoire.` : ''} Commandez ses articles : paiement mobile, livraison suivie par Code QR.`
      ),
      image: shop.logoUrl || DEFAULT_IMAGE,
    };
  }

  if (kind === 'notFound') return notFoundMeta(param);

  return {
    path: '/',
    title: DEFAULT_TITLE,
    description: `${productCount} articles High-Tech, Électroménager, Quincaillerie BTP, Mode, Beauté & Maison à Daloa, plus le Marché des vendeurs partenaires. Livraison dès 1 000 F, paiement mobile, suivi de colis par Code QR.`,
    image: DEFAULT_IMAGE,
  };
}

export { DEFAULT_TITLE as DEFAULT_DOCUMENT_TITLE };
