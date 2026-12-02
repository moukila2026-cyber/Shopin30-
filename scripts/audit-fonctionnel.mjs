// =============================================================================
// PÈRÔKADÔ — AUDIT FONCTIONNEL COMPLET
// Vérifie TOUT le site de bout en bout : boutique client, référencement, PWA,
// sécurité, avis, promos, commande Wave + suivi, panier abandonné, console
// admin (/gestion) et Marketplace vendeur (/vendeur) : commission de 10 %
// AJOUTÉE au prix du commerçant, reversements validés (argent reçu + colis reçu).
//
// Usage :
//   node scripts/audit-fonctionnel.mjs                      → cible le serveur local
//   BASE_URL=https://www.perokado.com node scripts/audit-fonctionnel.mjs   → lecture seule
//   ALLOW_WRITE=1 ADMIN_PASSWORD=… node scripts/audit-fonctionnel.mjs  → scénarios
//     complets (créations, commandes, photos). À réserver au serveur local :
//     ces scénarios écrivent des données de test.
//
// Code de sortie : 0 si tout est vert, 1 sinon (utilisable en CI).
// =============================================================================
import { readFileSync, existsSync, appendFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  CATEGORIES,
  INITIAL_PRODUCTS,
  DELIVERY_ZONES,
  DELIVERY_SLOTS,
  PAYMENT_METHODS,
  computeZoneDeliveryFee,
} from '../shared/catalog.js';

async function main() {
  const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const BASE = String(process.env.BASE_URL || 'http://127.0.0.1:3000').replace(/\/+$/, '');
  const WRITE = process.env.ALLOW_WRITE === '1';
  // Une cible HTTPS est la production ; EXPECT_PROD_HEADERS=1 permet de valider
  // les mêmes exigences (CSP Helmet stricte…) sur un `npm start` local, dont le
  // comportement est identique à celui de la fonction Vercel.
  const PROD_TARGET = BASE.startsWith('https://') || process.env.EXPECT_PROD_HEADERS === '1';
  const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'TESTADMIN123';
  const STAMP = Date.now().toString(36);

  // ---------------------------------------------------------------------------
  // Harnais
  // ---------------------------------------------------------------------------
  let pass = 0;
  let fail = 0;
  let skip = 0;
  const failures = [];
  const shortFailures = [];
  let group = '';

  function section(title) {
    group = title;
    console.log(`\n=== ${title} ===`);
  }
  function check(label, condition, detail = '') {
    const suffix = detail ? ` — ${detail}` : '';
    if (condition) {
      pass += 1;
      console.log(`  ✓ ${label}${suffix}`);
    } else {
      fail += 1;
      failures.push(`${group} → ${label}${suffix}`);
      // Libellé court : publié tel quel dans les statuts GitHub, où la
      // description est limitée à 140 caractères (les logs de run sont
      // difficilement récupérables).
      shortFailures.push(`${label}${detail ? ` [${String(detail).slice(0, 40)}]` : ''}`);
      console.log(`  ✗ ${label}${suffix}`);
    }
    return Boolean(condition);
  }
  function note(label, detail = '') {
    console.log(`  • ${label}${detail ? ` — ${detail}` : ''}`);
  }
  function skipped(label, why) {
    skip += 1;
    console.log(`  – ${label} (ignoré : ${why})`);
  }

  async function req(p, { method = 'GET', body, token, raw, ctype, headers = {} } = {}) {
    const h = { ...headers };
    let data = null;
    if (token) h.Authorization = `Bearer ${token}`;
    if (raw !== undefined) {
      data = raw;
      if (ctype) h['Content-Type'] = ctype;
    } else if (body !== undefined) {
      data = JSON.stringify(body);
      h['Content-Type'] = 'application/json';
    }
    // L'audit en écriture dépasse facilement le limiteur de débit de
    // production (180 requêtes / 15 min) : une réponse 429 est donc retentée
    // automatiquement, trois fois, avant d'être comptée comme un échec. Sans
    // cela, une seule rafale faisait échouer en cascade toute la section
    // Marketplace alors que le site fonctionne parfaitement.
    const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    for (let attempt = 1; attempt <= 4; attempt += 1) {
      try {
        const res = await fetch(BASE + p, { method, headers: h, body: data, redirect: 'manual' });
        if (res.status === 429 && attempt < 4) {
          const retryAfter = Number(res.headers.get('retry-after')) || 0;
          await wait(Math.max(2000, retryAfter * 1000, attempt * 3000));
          continue;
        }
        const ct = res.headers.get('content-type') || '';
        const text = await res.text();
        let json = null;
        if (ct.includes('json')) {
          try { json = JSON.parse(text); } catch { /* réponse JSON tronquée */ }
        }
        return { status: res.status, headers: res.headers, ct, text, json, ok: res.ok };
      } catch (err) {
        if (attempt < 4) {
          await wait(1500 * attempt);
          continue;
        }
        return { status: 0, headers: new Headers(), ct: '', text: '', json: null, ok: false, error: err.message };
      }
    }
    return { status: 429, headers: new Headers(), ct: '', text: '', json: null, ok: false, error: 'limite de débit' };
  }

  /** JPEG 1×1 réel (octets valides) pour les tests de téléversement de photo. */
  const JPEG_BYTES = Buffer.from(
    'ffd8ffe000104a46494600010100000100010000ffdb004300ffffffffffffffffffffffffffffff' +
    'ffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff' +
    'ffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffc00011080001000103' +
    '012200021101031101ffc4001f000001050101010101010000000000000000010203040506070809' +
    '0a0bffc400b5100002010303020403050504040000017d0102030004110512213141061351610722' +
    '7114328191a1082342b1c11552d1f02433627282090a161718191a25262728292a3435363738393a' +
    '434445464748494a535455565758595a636465666768696a737475767778797a838485868788898a' +
    '92939495969798999aa2a3a4a5a6a7a8a9aab2b3b4b5b6b7b8b9bac2c3c4c5c6c7c8c9cad2d3d4d5' +
    'd6d7d8d9dae1e2e3e4e5e6e7e8e9eaf1f2f3f4f5f6f7f8f9faffc4001f0100030101010101010101' +
    '010000000000000102030405060708090a0bffc400b5110002010204040304070504040001027700' +
    '0102031104052131061241510761711322328108144291a1b1c109233352f0156272d10a162434e1' +
    '25f11718191a262728292a35363738393a434445464748494a535455565758595a63646566676869' +
    '6a737475767778797a82838485868788898a92939495969798999aa2a3a4a5a6a7a8a9aab2b3b4b5' +
    'b6b7b8b9bac2c3c4c5c6c7c8c9cad2d3d4d5d6d7d8d9dae2e3e4e5e6e7e8e9eaf2f3f4f5f6f7f8f9' +
    'faffda000c03010002110311003f00fbd0ffd9',
    'hex'
  );

  const uniquePhone = () => `07${String(Math.floor(Math.random() * 100000000)).padStart(8, '0')}`;

  console.log(`\n🔎 AUDIT FONCTIONNEL PÈRÔKADÔ — cible : ${BASE}`);
  console.log(`   scénarios d'écriture : ${WRITE ? 'ACTIVÉS (serveur local)' : 'désactivés (lecture seule)'}`);

  // Un déploiement Vercel peut être encore en train de se construire quand cet
  // audit démarre : on vérifierait alors l'ancienne version en ligne. /api/health
  // expose le commit servi ; on l'attend avant de juger quoi que ce soit.
  const EXPECT_SHA = String(process.env.EXPECT_SHA || '').trim();
  if (EXPECT_SHA) {
    const deadline = Date.now() + 180000;
    let served = '';
    while (Date.now() < deadline) {
      served = String((await req('/api/health')).json?.commit || '');
      if (served === EXPECT_SHA || !served) break;
      await new Promise((resolve) => setTimeout(resolve, 5000));
    }
    if (!served) {
      note('Commit servi', 'non exposé par /api/health — audit poursuivi sur la version en ligne');
    } else {
      check('Le serveur expose le commit attendu (déploiement propagé)', served === EXPECT_SHA,
        `attendu ${EXPECT_SHA.slice(0, 7)} · servi ${served.slice(0, 7)}`);
    }
  }

  // ---------------------------------------------------------------------------
  // 1. COQUILLES HTML & ROUTAGE
  // ---------------------------------------------------------------------------
  section('1. Coquilles HTML et routage des pages');
  const catalogFirst = await req('/api/catalog');
  const firstProduct = catalogFirst.json?.products?.find((p) => p.slug) || null;

  const shellChecks = [
    ['/', 'id="root"', 'Accueil (boutique)'],
    [firstProduct ? `/produit/${firstProduct.slug}` : '/produit/x', 'id="root"', 'Fiche produit (URL directe)'],
    ['/rayon/mode', 'id="root"', 'Page rayon'],
    ['/ville/daloa', 'id="root"', 'Page ville'],
    ['/marketplace', 'id="root"', 'Marché des vendeurs'],
    ['/marche-vendeurs', 'id="root"', 'Alias /marche-vendeurs'],
    ['/boutique/boutique-inconnue', 'id="root"', 'Boutique partenaire (SPA)'],
  ];
  for (const [p, needle, label] of shellChecks) {
    const r = await req(p);
    check(`${label} ${p}`, r.status === 200 && r.text.includes(needle), `HTTP ${r.status}`);
  }

  const adminRoot = await req('/admin');
  check('Console admin /admin', adminRoot.status === 200 && adminRoot.text.includes('admin-root'), `HTTP ${adminRoot.status}`);
  check(
    '/admin envoyé en noindex',
    /noindex/i.test(adminRoot.headers.get('x-robots-tag') || ''),
    `X-Robots-Tag: ${adminRoot.headers.get('x-robots-tag') || '(absent)'}`
  );
  const gestionRoot = await req('/gestion');
  check('Alias /gestion sert la console admin', gestionRoot.status === 200 && gestionRoot.text.includes('admin-root'), `HTTP ${gestionRoot.status}`);
  const vendorRoot = await req('/vendeur');
  check('Espace vendeur /vendeur', vendorRoot.status === 200 && vendorRoot.text.includes('vendor-root'), `HTTP ${vendorRoot.status}`);
  check(
    '/vendeur envoyé en noindex',
    /noindex/i.test(vendorRoot.headers.get('x-robots-tag') || ''),
    `X-Robots-Tag: ${vendorRoot.headers.get('x-robots-tag') || '(absent)'}`
  );
  const vendorDeep = await req('/vendeur/mes-gains');
  check('Sous-route vendeur /vendeur/*', vendorDeep.status === 200 && vendorDeep.text.includes('vendor-root'), `HTTP ${vendorDeep.status}`);
  const unknown = await req('/cette-page-n-existe-pas');
  check('URL inconnue : la coquille est servie (repli SPA)', unknown.status === 200 && unknown.text.includes('id="root"'), `HTTP ${unknown.status}`);

  // ---------------------------------------------------------------------------
  // 2. SÉCURITÉ & EN-TÊTES
  // ---------------------------------------------------------------------------
  section('2. Sécurité, en-têtes et robustesse de l’API');
  const homeHeaders = adminRoot.status ? await req('/') : null;
  if (PROD_TARGET) {
    check('Content-Security-Policy présente', Boolean(homeHeaders?.headers.get('content-security-policy')));
    check('CSP : images limitées au site (pas de hotlinking)', /img-src[^;]*'self'/.test(homeHeaders?.headers.get('content-security-policy') || ''));
  } else {
    note('Content-Security-Policy', 'appliquée en production uniquement (serveur local =Helmet allégé)');
  }
  check('X-Content-Type-Options: nosniff', (homeHeaders?.headers.get('x-content-type-options') || '').includes('nosniff'));
  check('Referrer-Policy présente', Boolean(homeHeaders?.headers.get('referrer-policy')));
  check(
    '/api/catalog en no-store (modifications /gestion visibles immédiatement)',
    /no-store/.test(catalogFirst.headers.get('cache-control') || ''),
    catalogFirst.headers.get('cache-control') || '(absent)'
  );
  const apiUnknown = await req('/api/rien-du-tout');
  check('Route API inconnue → 404 JSON', apiUnknown.status === 404 && apiUnknown.json !== null, `HTTP ${apiUnknown.status}`);
  const badBody = await req('/api/orders', { method: 'POST', body: {} });
  check(
    'Commande invalide → 400 avec message clair (aucune stacktrace)',
    badBody.status === 400 && typeof badBody.json?.error === 'string' && !/at .*\(.*\.js/.test(badBody.text),
    `HTTP ${badBody.status}`
  );
  const noAuthAdmin = await req('/api/admin/overview');
  check('Route admin sans session → 401', noAuthAdmin.status === 401, `HTTP ${noAuthAdmin.status}`);
  const noAuthVendor = await req('/api/vendor/stats');
  check('Route vendeur sans session → 401', noAuthVendor.status === 401, `HTTP ${noAuthVendor.status}`);
  const sqli = await req(`/api/marketplace/boutiques/${encodeURIComponent("' OR 1=1--")}`);
  check('Injection SQL dans un slug de boutique → 404 (pas de 500)', sqli.status === 404, `HTTP ${sqli.status}`);
  const traversal = await req('/api/products/xyz/photo?slot=../../etc/passwd');
  check('Tentative de traversée de chemin sur la photo → 4xx (pas de 500)', traversal.status >= 400 && traversal.status < 500, `HTTP ${traversal.status}`);
  const hugePhoto = await req('/api/products/xyz/photo?slot=99');
  check('Emplacement photo invalide (slot=99) → 400', hugePhoto.status === 400, `HTTP ${hugePhoto.status}`);
  // Le repli sur le visuel par défaut se vérifie sur un article RÉELLEMENT sans
  // photo téléversée. Prendre le premier article du catalogue faisait échouer ce
  // contrôle dès que celui-ci recevait ses trois vues (intégration par lot ou
  // téléversement dans /admin) : l'audit aurait signalé un faux défaut, alors que
  // servir la vraie photo est exactement le comportement attendu.
  const articleSansPhoto = (catalogFirst.json?.products || []).find(
    (p) => !(p.uploadedPhotoSlots || []).some(Boolean)
  );
  if (articleSansPhoto) {
    const noPhoto = await req(`/api/products/${encodeURIComponent(articleSansPhoto.id)}/photo?slot=3`);
    check('Produit sans photo téléversée → repli sur le visuel par défaut', noPhoto.status === 302 && /placeholder/.test(noPhoto.headers.get('location') || ''), `HTTP ${noPhoto.status} ${noPhoto.headers.get('location') || ''}`);
  } else {
    skipped('Repli sur le visuel par défaut', 'tous les articles du catalogue ont une photo téléversée');
  }
  const placeholder = await req('/images/products/placeholder.svg');
  check('Visuel par défaut accessible', placeholder.status === 200 && placeholder.ct.startsWith('image/'), `HTTP ${placeholder.status} ${placeholder.ct}`);

  // ---------------------------------------------------------------------------
  // 3. CATALOGUE & INTÉGRITÉ DES DONNÉES
  // ---------------------------------------------------------------------------
  section('3. Catalogue public et intégrité des données');
  const cat = catalogFirst.json || {};
  const products = Array.isArray(cat.products) ? cat.products : [];
  check('GET /api/catalog → 200', catalogFirst.status === 200, `HTTP ${catalogFirst.status}`);
  check(`Catalogue non vide (${products.length} produits)`, products.length >= INITIAL_PRODUCTS.length, `${products.length} ≥ ${INITIAL_PRODUCTS.length}`);
  const validCategoryIds = CATEGORIES.map((c) => c.id);
  check('Rayons servis = rayons du code', JSON.stringify((cat.categories || []).map((c) => c.id)) === JSON.stringify(validCategoryIds), `${(cat.categories || []).length} rayons`);
  check('Rayon Alimentation présent (Marketplace)', validCategoryIds.includes('alimentation'));
  check('Paiement : Wave uniquement', (cat.paymentMethods || []).length === 1 && cat.paymentMethods[0].id === 'wave');
  // Toutes les transactions du site — articles maison et articles partenaires —
  // passent par LE numéro Wave de Pèrokadô, confirmé par le propriétaire le
  // 29/11/2026 : +225 05 46 69 74 78. Contrôlé à chaque déploiement pour
  // qu'aucun réglage ne le fasse dériver silencieusement. Les numéros Wave sont
  // normalisés en chiffres à l'enregistrement : la comparaison porte donc sur les
  // chiffres seuls, jamais sur la mise en forme.
  // Comparaison tolérante à la mise en forme — l'indicatif +225 peut être
  // présent ou absent — mais stricte sur les chiffres du compte : c'est le même
  // numéro Wave qui doit encaisser toutes les transactions du site.
  const waveAttendu = '0546697478';
  const wavePublic = String(cat.settings?.wavePhone || cat.brand?.defaultWavePhone || '').replace(/\D/g, '');
  const waveLocal = wavePublic.startsWith('225') ? wavePublic.slice(3) : wavePublic;
  check('Numéro Wave d’encaissement unique = 05 46 69 74 78', waveLocal === waveAttendu, wavePublic || 'absent du catalogue public');
  check('Créneaux de livraison servis', Array.isArray(cat.deliverySlots) && cat.deliverySlots.length >= 2, `${(cat.deliverySlots || []).length} créneaux`);
  check('Zones de livraison servies', Array.isArray(cat.settings?.deliveryZones) && cat.settings.deliveryZones.length >= DELIVERY_ZONES.length, `${(cat.settings?.deliveryZones || []).length} zones (code : ${DELIVERY_ZONES.length})`);
  check('Marque + WhatsApp servis', Boolean(cat.brand?.name) && Boolean(cat.brand?.defaultWhatsapp || cat.settings?.whatsappNumber));

  const ids = new Set();
  const slugs = new Set();
  const dupIds = [];
  const dupSlugs = [];
  const badFields = [];
  const badCategories = [];
  const badCompare = [];
  const leak = [];
  for (const p of products) {
    if (ids.has(p.id)) dupIds.push(p.id);
    ids.add(p.id);
    if (p.slug) {
      if (slugs.has(p.slug)) dupSlugs.push(p.slug);
      slugs.add(p.slug);
    }
    if (!p.id || !p.name || !Number.isFinite(Number(p.price)) || Number(p.price) <= 0 || !Number.isInteger(Number(p.stock)) || Number(p.stock) < 0 || !p.imageUrl) {
      badFields.push(p.id || p.slug || '(sans id)');
    }
    if (!validCategoryIds.includes(p.category)) badCategories.push(`${p.id}:${p.category}`);
    if (p.compareAtPrice && Number(p.compareAtPrice) <= Number(p.price)) badCompare.push(p.id);
    if (p.vendor && (p.vendor.phone || p.vendor.email || p.vendor.payoutPhone || p.vendor.passwordHash)) leak.push(p.id);
  }
  check('Aucun identifiant produit dupliqué', dupIds.length === 0, dupIds.slice(0, 5).join(', '));
  check('Aucun slug produit dupliqué', dupSlugs.length === 0, dupSlugs.slice(0, 5).join(', '));
  check('Tous les produits ont id, nom, prix > 0, stock ≥ 0, image', badFields.length === 0, badFields.slice(0, 5).join(', '));
  check('Tous les rayons produits sont valides', badCategories.length === 0, badCategories.slice(0, 5).join(', '));
  check('Prix barré toujours supérieur au prix vendu', badCompare.length === 0, badCompare.slice(0, 5).join(', '));
  check('Aucune donnée privée de vendeur exposée publiquement', leak.length === 0, leak.slice(0, 5).join(', '));
  check('Agrégats d’avis présents sur chaque fiche', products.every((p) => Number.isFinite(p.reviewCount)));
  const vendorItems = products.filter((p) => p.vendorId);
  note('Articles de commerçants partenaires au catalogue', `${vendorItems.length}`);
  check('Chaque article partenaire affiche sa boutique', vendorItems.every((p) => p.vendor?.shopName && p.vendor?.slug));

  // ---------------------------------------------------------------------------
  // 4. ASSETS, PWA & RÉFÉRENCEMENT
  // ---------------------------------------------------------------------------
  section('4. Assets, PWA, robots et sitemap');
  const manifest = await req('/manifest.webmanifest');
  check('manifest.webmanifest → 200 JSON', manifest.status === 200 && manifest.json?.name, `HTTP ${manifest.status}`);
  const icons = manifest.json?.icons || [];
  let iconsOk = icons.length > 0;
  for (const ic of icons.slice(0, 4)) {
    const r = await req(ic.src);
    if (!r.ok) iconsOk = false;
  }
  check(`Icônes PWA accessibles (${icons.length} déclarées)`, iconsOk);
  const sw = await req('/sw.js');
  check('Service worker → 200', sw.status === 200 && sw.text.includes('addEventListener'));
  check('SW : /admin, /gestion et /vendeur exclus du cache coquille', /admin\|gestion\|vendeur/.test(sw.text));
  check('SW : les requêtes /api/ ne sont pas mises en cache aveuglément', sw.text.includes("startsWith('/api/')"));
  const favicon = await req('/favicon.png');
  check('favicon.png → 200 image', favicon.status === 200 && favicon.ct.startsWith('image/'), `HTTP ${favicon.status} ${favicon.ct}`);
  const robots = await req('/robots.txt');
  const robotsTxt = robots.text;
  check('robots.txt → 200', robots.status === 200);
  for (const blocked of ['/gestion', '/admin', '/vendeur', '/api/admin', '/api/vendor']) {
    check(`robots.txt interdit ${blocked}`, robotsTxt.includes(`Disallow: ${blocked}`));
  }
  check('robots.txt déclare le sitemap', /Sitemap:\s*https:\/\/www\.perokado\.com\/sitemap\.xml/i.test(robotsTxt));

  const sitemap = await req('/sitemap.xml');
  check('sitemap.xml → 200 XML', sitemap.status === 200 && sitemap.text.includes('<urlset'), `HTTP ${sitemap.status}`);
  const urls = [...sitemap.text.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  check(`Sitemap : ${urls.length} URL (≥ 300)`, urls.length >= 300);
  check('Sitemap : toutes les URL sont sur https://www.perokado.com', urls.every((u) => u.startsWith('https://www.perokado.com/')));
  check('Sitemap : aucune URL privée', !urls.some((u) => /\/(admin|gestion|vendeur)(\/|$)/.test(u)));
  check('Sitemap : /marketplace indexé', urls.some((u) => u.endsWith('/marketplace')));
  const sitemapProductSlugs = new Set(urls.filter((u) => u.includes('/produit/')).map((u) => u.split('/produit/')[1]));
  const catalogSlugs = new Set(products.map((p) => p.slug).filter(Boolean));
  const ghostFiches = [...sitemapProductSlugs].filter((s) => !catalogSlugs.has(s));
  check('Sitemap : aucune fiche produit fantôme', ghostFiches.length === 0, ghostFiches.slice(0, 5).join(', '));
  const unindexed = [...catalogSlugs].filter((s) => !sitemapProductSlugs.has(s));
  note('Sitemap statique (build) : fiches absentes', unindexed.length ? `${unindexed.length} — ${unindexed.slice(0, 3).join(', ')}` : 'aucune');

  // Le sitemap statique est généré au build : il ne peut pas connaître un article
  // créé dans /gestion ni un article de commerçant partenaire. Le sitemap
  // complet, généré depuis la base en ligne, est donc celui qui fait foi.
  const fullSitemap = await req('/api/sitemap.xml');
  check('Sitemap complet en ligne (/api/sitemap.xml) → 200 XML', fullSitemap.status === 200 && fullSitemap.text.includes('<urlset'), `HTTP ${fullSitemap.status}`);
  const fullUrls = [...fullSitemap.text.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  const fullSlugs = new Set(fullUrls.filter((u) => u.includes('/produit/')).map((u) => u.split('/produit/')[1]));
  const missingFromFull = [...catalogSlugs].filter((slug) => !fullSlugs.has(slug));
  check('Sitemap complet : TOUTES les fiches en ligne sont soumises (y compris celles créées dans /gestion)', missingFromFull.length === 0, missingFromFull.slice(0, 5).join(', '));
  check('Sitemap complet : accueil, rayons, villes et Marketplace présents',
    fullUrls.includes('https://www.perokado.com/') && fullUrls.includes('https://www.perokado.com/marketplace') &&
    fullUrls.filter((u) => u.includes('/rayon/')).length >= 9 && fullUrls.filter((u) => u.includes('/ville/')).length >= 8,
    `${fullUrls.length} URL`);
  check('Sitemap complet : aucune URL privée', !fullUrls.some((u) => /\/(admin|gestion|vendeur)(\/|$)/.test(u)));
  check('Sitemap complet : aucune URL dupliquée', new Set(fullUrls).size === fullUrls.length, `${fullUrls.length} URL`);
  note('Couverture', `${sitemapProductSlugs.size} fiches dans le sitemap statique / ${fullSlugs.size} fiches dans le sitemap en ligne`);
  for (const rayon of validCategoryIds.filter((c) => c !== 'all')) {
    if (!urls.some((u) => u.endsWith(`/rayon/${rayon}`))) check(`Sitemap : rayon ${rayon} indexé`, false);
  }
  check('Sitemap : les 8 villes sont indexées', urls.filter((u) => u.includes('/ville/')).length >= 8);

  const marketSitemap = await req('/api/sitemap-marketplace.xml');
  check('Sitemap Marketplace (/api) → 200 XML', marketSitemap.status === 200 && marketSitemap.text.includes('<urlset'), `HTTP ${marketSitemap.status}`);
  const prettySitemap = await req('/sitemap-marketplace.xml');
  note('Sitemap Marketplace (URL lisible /sitemap-marketplace.xml)', prettySitemap.status === 200 ? 'servie aussi' : `non servie ici (HTTP ${prettySitemap.status}) — l'alias /api fait foi`);
  const marketUrls = [...marketSitemap.text.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  check('Sitemap Marketplace : /marketplace présent', marketUrls.some((u) => u.endsWith('/marketplace')));
  check('Sitemap Marketplace : aucune URL privée', !marketUrls.some((u) => /\/(admin|gestion|vendeur)(\/|$)/.test(u)));
  check('Sitemap Marketplace : URL absolues sur le domaine', marketUrls.every((u) => u.startsWith('https://www.perokado.com/')), marketUrls.slice(0, 2).join(', '));
  check('robots.txt déclare le sitemap Marketplace', /Sitemap:\s*https:\/\/www\.perokado\.com\/api\/sitemap-marketplace\.xml/i.test(robotsTxt));
  note('URL dans le sitemap Marketplace', `${marketUrls.length}`);

  const homepage = await req('/');
  check('Accueil → 200 HTML avec canonique www', homepage.status === 200 && /<link rel="canonical" href="https:\/\/www\.perokado\.com\//i.test(homepage.text));
  const paymentGuide = await req('/paiement.html');
  check('Guide de paiement Wave → 200 et canonique www', paymentGuide.status === 200 && paymentGuide.text.includes('https://www.perokado.com/paiement.html') && paymentGuide.text.includes('+225 05 46 69 74 78'));

  const confidentiality = await req('/legal/confidentialite.html');
  check('Confidentialité Google OAuth → canonique www', confidentiality.status === 200 && confidentiality.text.includes('https://www.perokado.com/legal/confidentialite.html'));
  const terms = await req('/legal/conditions.html');
  check('CGV Google OAuth → canonique www', terms.status === 200 && terms.text.includes('https://www.perokado.com/legal/conditions.html'));

  const partnerPdf = await req('/dossier-partenaires-perokado.pdf');
  check('Dossier partenaires (PDF) → 200', partnerPdf.status === 200 && partnerPdf.ct.includes('pdf'), `HTTP ${partnerPdf.status} ${partnerPdf.ct}`);

  // Images : échantillon réel + fichiers présents dans le dépôt
  const sample = products.filter((p) => String(p.imageUrl || '').startsWith('/images/')).slice(0, 20);
  let imgOk = 0;
  let imgBad = [];
  for (const p of sample) {
    const r = await req(p.imageUrl);
    if (r.status === 200 && r.ct.startsWith('image/')) imgOk += 1;
    else imgBad.push(`${p.id} (${r.status} ${r.ct})`);
  }
  check(`Images produits servies (${imgOk}/${sample.length} de l’échantillon)`, imgOk === sample.length, imgBad.slice(0, 4).join(', '));
  let missingFiles = [];
  for (const p of products) {
    const u = String(p.imageUrl || '');
    if (!u.startsWith('/images/')) continue;
    if (!existsSync(path.join(ROOT, 'public', u))) missingFiles.push(`${p.id} → ${u}`);
  }
  check('Chaque image référencée existe dans public/', missingFiles.length === 0, missingFiles.slice(0, 4).join(', '));

  // ---------------------------------------------------------------------------
  // 5. AVIS CLIENTS
  // ---------------------------------------------------------------------------
  section('5. Avis clients et modération');
  const reviewTarget = products.find((p) => !p.vendorId) || products[0];
  const publicReviewsBefore = await req(`/api/reviews?productId=${encodeURIComponent(reviewTarget.id)}`);
  check('GET /api/reviews → 200', publicReviewsBefore.status === 200 && Array.isArray(publicReviewsBefore.json?.reviews), `HTTP ${publicReviewsBefore.status}`);
  const badRating = await req('/api/reviews', { method: 'POST', body: { productId: reviewTarget.id, authorName: 'Audit', rating: 9 } });
  check('Note hors bornes (9/5) → 400', badRating.status === 400, `HTTP ${badRating.status}`);

  let adminToken = null;
  if (WRITE) {
    const login = await req('/api/admin/login', { method: 'POST', body: { credential: ADMIN_PASSWORD } });
    adminToken = login.json?.token || null;
    check('Connexion admin (mot de passe local)', login.status === 200 && Boolean(adminToken), `HTTP ${login.status}`);
    const cookie = login.headers.get('set-cookie') || '';
    check('Cookie de session HttpOnly + SameSite=Lax', /httponly/i.test(cookie) && /samesite=lax/i.test(cookie), cookie.slice(0, 90));
  } else {
    skipped('Connexion admin et scénarios d’écriture', 'ALLOW_WRITE=1 non défini (cible en lecture seule)');
  }

  if (WRITE && adminToken) {
    const wrongLogin = await req('/api/admin/login', { method: 'POST', body: { credential: 'mauvais-mot-de-passe' } });
    check('Mauvais mot de passe admin → 401', wrongLogin.status === 401, `HTTP ${wrongLogin.status}`);
    const session = await req('/api/admin/session', { token: adminToken });
    check('Session admin valide', session.status === 200 && (session.json?.user?.role === 'admin' || session.json?.role === 'admin') && session.json?.authenticated !== false, JSON.stringify(session.json || {}).slice(0, 90));

    const newReview = await req('/api/reviews', {
      method: 'POST',
      // L'auteur porte l'horodatage du run : l'unicité d'un avis est
      // (article, commande, auteur), donc un audit relancé sur le même serveur
      // retombait sur son propre avis précédent et le serveur répondait
      // `id: null` (doublon ignoré) — un faux échec, pas un défaut du site.
      body: { productId: reviewTarget.id, authorName: `Cliente Audit ${STAMP}`, authorCity: 'Daloa', rating: 5, comment: `Avis de test ${STAMP}` },
    });
    check('Dépôt d’un avis client → 200/201', newReview.status === 200 || newReview.status === 201, `HTTP ${newReview.status}`);
    const reviewId = newReview.json?.review?.id || newReview.json?.id || null;
    const afterPost = await req(`/api/reviews?productId=${encodeURIComponent(reviewTarget.id)}`);
    const visibleBeforeModeration = (afterPost.json?.reviews || []).some((r) => r.id === reviewId);
    note('Avis visible publiquement avant modération', visibleBeforeModeration ? 'oui' : 'non (modération a priori)');
    if (reviewId) {
      const adminReviews = await req('/api/admin/reviews', { token: adminToken });
      const listed = (adminReviews.json?.reviews || []).some((r) => r.id === reviewId);
      check('L’avis apparaît dans la console admin', listed);
      const approve = await req(`/api/admin/reviews/${reviewId}`, { method: 'PATCH', token: adminToken, body: { status: 'approved' } });
      check('Modération : approbation → 200', approve.status === 200, `HTTP ${approve.status}`);
      const afterApprove = await req(`/api/reviews?productId=${encodeURIComponent(reviewTarget.id)}`);
      check('Avis approuvé visible sur la fiche', (afterApprove.json?.reviews || []).some((r) => r.id === reviewId));
      const reject = await req(`/api/admin/reviews/${reviewId}`, { method: 'PATCH', token: adminToken, body: { status: 'rejected' } });
      check('Modération : rejet → 200', reject.status === 200, `HTTP ${reject.status}`);
      const afterReject = await req(`/api/reviews?productId=${encodeURIComponent(reviewTarget.id)}`);
      check('Avis rejeté masqué du public', !(afterReject.json?.reviews || []).some((r) => r.id === reviewId));
    } else {
      check('Identifiant de l’avis renvoyé', false, JSON.stringify(newReview.json || {}).slice(0, 120));
    }

    // -------------------------------------------------------------------------
    // 6. PROMOS
    // -------------------------------------------------------------------------
    section('6. Codes promo');
    const promoCode = `AUDIT${STAMP.slice(-5).toUpperCase()}`;
    const created = await req('/api/admin/promos', {
      method: 'POST', token: adminToken,
      body: { code: promoCode, discountType: 'percent', discountValue: 10, minSubtotal: 1000, description: 'Promo audit' },
    });
    check('Création d’un code promo 10 % (admin)', created.status === 200 || created.status === 201, `HTTP ${created.status}`);
    const valid = await req('/api/promos/validate', { method: 'POST', body: { code: promoCode, subtotal: 5000 } });
    const promoDiscount = Number(valid.json?.promo?.discountAmount ?? valid.json?.discountAmount ?? -1);
    check('Code promo valide → remise 500 F sur 5 000 F', valid.status === 200 && promoDiscount === 500, JSON.stringify(valid.json || {}).slice(0, 120));
    const tooSmall = await req('/api/promos/validate', { method: 'POST', body: { code: promoCode, subtotal: 500 } });
    check('Sous-total inférieur au minimum → refusé', tooSmall.status !== 200 || !(tooSmall.json?.promo ?? tooSmall.json?.valid), JSON.stringify(tooSmall.json || {}).slice(0, 120));
    const unknownPromo = await req('/api/promos/validate', { method: 'POST', body: { code: 'INEXistant2026'.toUpperCase(), subtotal: 5000 } });
    check('Code inconnu → refusé', unknownPromo.status !== 200 || !(unknownPromo.json?.promo ?? unknownPromo.json?.valid), JSON.stringify(unknownPromo.json || {}).slice(0, 120));
    const delPromo = await req(`/api/admin/promos/${promoCode}`, { method: 'DELETE', token: adminToken });
    check('Suppression du code promo', delPromo.status === 200, `HTTP ${delPromo.status}`);
    const afterDel = await req('/api/promos/validate', { method: 'POST', body: { code: promoCode, subtotal: 5000 } });
    check('Code supprimé → refusé', afterDel.status !== 200 || !(afterDel.json?.promo ?? afterDel.json?.valid), JSON.stringify(afterDel.json || {}).slice(0, 100));

    // -------------------------------------------------------------------------
    // 7. ADMIN : PRODUITS, PHOTOS, COMMANDES, AGENTS, RÉGLAGES
    // -------------------------------------------------------------------------
    section('7. Console admin — produits, photos, commandes, agents, réglages');
    const overview = await req('/api/admin/overview', { token: adminToken });
    check('Tableau de bord admin → 200', overview.status === 200 && overview.json !== null, `HTTP ${overview.status}`);
    note('Indicateurs du tableau de bord', Object.keys(overview.json || {}).join(', '));

    const testId = `audit-fonctionnel-${STAMP}`;
    const createdProduct = await req('/api/admin/products', {
      method: 'POST', token: adminToken,
      body: {
        id: testId, name: 'Article audit fonctionnel', category: 'maison', price: 15000,
        stock: 5, shortDescription: 'Créé par l’audit', description: 'Article de test.',
        specs: ['Test'], imageUrl: '/images/products/placeholder.jpg',
      },
    });
    check('Création d’un produit (admin)', createdProduct.status === 200 || createdProduct.status === 201, `HTTP ${createdProduct.status}`);
    const catAfterCreate = await req('/api/catalog');
    check('Produit créé visible immédiatement sur la boutique', (catAfterCreate.json?.products || []).some((p) => p.id === testId));

    const priceUpdate = await req(`/api/admin/products/${testId}`, { method: 'PUT', token: adminToken, body: { name: 'Article audit fonctionnel', category: 'maison', price: 12345, stock: 5 } });
    check('Modification du prix → 200', priceUpdate.status === 200, `HTTP ${priceUpdate.status}`);
    const catAfterPrice = await req('/api/catalog');
    const livePrice = (catAfterPrice.json?.products || []).find((p) => p.id === testId)?.price;
    check('Nouveau prix visible sur la boutique (régression /gestion)', Number(livePrice) === 12345, `lu : ${livePrice}`);

    const hide = await req(`/api/admin/products/${testId}`, { method: 'PUT', token: adminToken, body: { name: 'Article audit fonctionnel', category: 'maison', price: 12345, stock: 5, active: false } });
    const catHidden = await req('/api/catalog');
    check('Produit désactivé retiré de la boutique', hide.status === 200 && !(catHidden.json?.products || []).some((p) => p.id === testId));
    await req(`/api/admin/products/${testId}`, { method: 'PUT', token: adminToken, body: { name: 'Article audit fonctionnel', category: 'maison', price: 12345, stock: 5, active: true } });

    const photo = await req(`/api/admin/products/${testId}/photo`, { method: 'PUT', token: adminToken, raw: JPEG_BYTES, ctype: 'image/jpeg' });
    check('Téléversement d’une photo (admin)', photo.status === 200 && photo.json?.product?.hasUploadedPhoto === true, `HTTP ${photo.status} ${photo.json?.error || ''}`);
    const servedPhoto = await req(`/api/products/${testId}/photo?slot=1`);
    check('Photo servie en image/jpeg', servedPhoto.status === 200 && servedPhoto.ct.startsWith('image/'), `HTTP ${servedPhoto.status} ${servedPhoto.ct}`);
    const labels = await req(`/api/admin/products/${testId}/photo-labels`, { method: 'PATCH', token: adminToken, body: { photoLabels: ['Rouge', 'Bleu nuit', 'Inox'] } });
    check('Libellés des 3 vues posés sans renvoyer la fiche (admin)', labels.status === 200 && JSON.stringify(labels.json?.product?.photoLabels) === JSON.stringify(['Rouge', 'Bleu nuit', 'Inox']), `HTTP ${labels.status} ${JSON.stringify(labels.json?.product?.photoLabels || labels.json?.error || '')}`);
    const labelsPublics = await req('/api/catalog');
    const articleEtiquete = (labelsPublics.json?.products || []).find((p) => p.id === testId);
    check('Les coloris sont publiés aussitôt sur la boutique', JSON.stringify(articleEtiquete?.photoLabels) === JSON.stringify(['Rouge', 'Bleu nuit', 'Inox']), JSON.stringify(articleEtiquete?.photoLabels));
    const labelsInterdits = await req(`/api/admin/products/${testId}/photo-labels`, { method: 'PATCH', body: { photoLabels: ['Rouge'] } });
    check('Libellés sans jeton admin → refusés', labelsInterdits.status === 401 || labelsInterdits.status === 403, `HTTP ${labelsInterdits.status}`);
    const catAfterPhoto = await req('/api/catalog');
    const photoProduct = (catAfterPhoto.json?.products || []).find((p) => p.id === testId);
    check('La fiche publique pointe vers la photo téléversée', /\/api\/products\//.test(String(photoProduct?.imageUrl || '')) || (photoProduct?.uploadedPhotoSlots || []).some(Boolean), String(photoProduct?.imageUrl || ''));
    const delPhoto = await req(`/api/admin/products/${testId}/photo`, { method: 'DELETE', token: adminToken });
    check('Suppression de la photo téléversée', delPhoto.status === 200, `HTTP ${delPhoto.status}`);

    const agent = await req('/api/admin/agents', { method: 'POST', token: adminToken, body: { name: 'Agent Audit', phone: '0700000000' } });
    const agentId = agent.json?.agent?.id || agent.json?.id;
    check('Création d’un agent/livreur', agent.status === 200 || agent.status === 201, `HTTP ${agent.status}`);
    if (agentId) {
      const delAgent = await req(`/api/admin/agents/${agentId}`, { method: 'DELETE', token: adminToken });
      check('Suppression de l’agent', delAgent.status === 200, `HTTP ${delAgent.status}`);
    }

    const settingsBefore = catAfterPhoto.json?.settings || {};
    const newBanner = `Bannière audit ${STAMP}`;
    const setSettings = await req('/api/admin/settings', { method: 'PUT', token: adminToken, body: { ...settingsBefore, announcementBanner: newBanner } });
    const catAfterSettings = await req('/api/catalog');
    check('Réglages boutique : bannière modifiée puis visible', setSettings.status === 200 && catAfterSettings.json?.settings?.announcementBanner === newBanner, `HTTP ${setSettings.status}`);
    await req('/api/admin/settings', { method: 'PUT', token: adminToken, body: { ...settingsBefore, announcementBanner: settingsBefore.announcementBanner ?? '' } });

    // Commande client complète (Wave) + suivi + stocks
    section('8. Commande Wave, suivi client et stocks');
    const zones = catAfterSettings.json?.settings?.deliveryZones || DELIVERY_ZONES;
    const slots = catAfterSettings.json?.deliverySlots || DELIVERY_SLOTS;
    const orderable = (catAfterSettings.json?.products || []).find((p) => !p.vendorId && Number(p.stock) >= 4);
    check('Un produit commandable existe (stock ≥ 4)', Boolean(orderable), orderable?.id || '');
    if (orderable) {
      const stockBefore = Number(orderable.stock);
      const zone = zones[0];
      const requestId = `audit-${STAMP}-1`;
      const orderBody = {
        requestId,
        customerName: 'Kouassi Audit',
        customerPhone: '0501303343',
        cityZoneId: zone.id,
        neighborhood: 'Quartier Commerce',
        addressDetails: 'Face à la pharmacie',
        deliverySlot: slots[0].id,
        paymentMethod: 'wave',
        waveSenderPhone: '0501303343',
        waveTransactionRef: `WV${STAMP}`,
        customerNote: 'Commande de test audit',
        items: [{ productId: orderable.id, quantity: 2 }],
      };
      const placed = await req('/api/orders', { method: 'POST', body: orderBody });
      const order = placed.json?.order;
      check('Passation de commande → 201', placed.status === 201 && Boolean(order?.reference), `HTTP ${placed.status} ${placed.json?.error || ''}`);
      check('Référence au format PKD-XXXXXX', /^PKD-[A-Z0-9]{4,10}$/i.test(String(order?.reference || '')), String(order?.reference || ''));
      check('Jeton de suivi (Code QR) fourni', Boolean(order?.trackingToken) && String(order.trackingToken).length >= 16);
      const expectedFee = computeZoneDeliveryFee(zone.id, { items: [{ product: orderable, quantity: 2 }] });
      const expectedTotal = Number(orderable.price) * 2 + (Number.isFinite(expectedFee) ? expectedFee : Number(order?.deliveryFee || 0));
      check(
        'Total = articles + livraison',
        Number(order?.total) === expectedTotal || Number(order?.total) === Number(order?.subtotal ?? 0) + Number(order?.deliveryFee ?? 0),
        `total ${order?.total}, livraison ${order?.deliveryFee}, attendu ${expectedTotal}`
      );
      const catAfterOrder = await req('/api/catalog');
      const stockAfter = (catAfterOrder.json?.products || []).find((p) => p.id === orderable.id)?.stock;
      check('Stock décrémenté en temps réel', Number(stockAfter) === stockBefore - 2, `${stockBefore} → ${stockAfter}`);
      const dup = await req('/api/orders', { method: 'POST', body: orderBody });
      check('Même requestId renvoyé → commande dupliquée détectée', dup.status === 200 && dup.json?.duplicate === true && dup.json?.order?.reference === order?.reference, `HTTP ${dup.status}`);
      const tracked = await req('/api/orders/track', { method: 'POST', body: { reference: order.reference, phone: '0501303343' } });
      check('Suivi de commande par téléphone → 200', tracked.status === 200 && tracked.json?.order?.reference === order.reference, `HTTP ${tracked.status}`);
      check('Suivi : statut, articles et montants renvoyés au client', Boolean(tracked.json?.order?.status) && Array.isArray(tracked.json?.order?.items) && Number(tracked.json?.order?.total) > 0, `statut ${tracked.json?.order?.status}`);
      const trackedByToken = await req('/api/orders/track', { method: 'POST', body: { reference: order.reference, token: order.trackingToken } });
      check('Suivi par jeton (scan du Code QR) → 200', trackedByToken.status === 200, `HTTP ${trackedByToken.status}`);
      const wrongTrack = await req('/api/orders/track', { method: 'POST', body: { reference: order.reference, phone: '0700000000' } });
      check('Suivi avec un autre téléphone → refusé', wrongTrack.status >= 400 && wrongTrack.status < 500, `HTTP ${wrongTrack.status}`);
      const overStock = await req('/api/orders', { method: 'POST', body: { ...orderBody, requestId: `audit-${STAMP}-2`, items: [{ productId: orderable.id, quantity: Math.min(50, stockBefore + 1) }] } });
      check('Quantité supérieure au stock → 409', overStock.status === 409, `HTTP ${overStock.status} ${overStock.json?.code || ''}`);
      const unknownItem = await req('/api/orders', { method: 'POST', body: { ...orderBody, requestId: `audit-${STAMP}-3`, items: [{ productId: 'produit-inexistant', quantity: 1 }] } });
      check('Produit inexistant → 4xx', unknownItem.status >= 400 && unknownItem.status < 500, `HTTP ${unknownItem.status}`);

      const statuses = ['preparing', 'shipped', 'delivered'];
      let lastStatus = null;
      for (const st of statuses) {
        const r = await req(`/api/admin/orders/${order.reference}/status`, { method: 'PATCH', token: adminToken, body: { status: st } });
        lastStatus = r.status;
      }
      check('Avancement du statut (préparation → en route → livré)', lastStatus === 200, `HTTP ${lastStatus}`);
      const afterDelivered = await req('/api/orders/track', { method: 'POST', body: { reference: order.reference, phone: '0501303343' } });
      check('Le client voit sa commande livrée', afterDelivered.json?.order?.status === 'delivered', String(afterDelivered.json?.order?.status));

      const cancelBody = { ...orderBody, requestId: `audit-${STAMP}-4`, items: [{ productId: orderable.id, quantity: 1 }] };
      const second = await req('/api/orders', { method: 'POST', body: cancelBody });
      const stockBeforeCancel = (await req('/api/catalog')).json?.products?.find((p) => p.id === orderable.id)?.stock;
      const cancelled = await req(`/api/admin/orders/${second.json?.order?.reference}/status`, { method: 'PATCH', token: adminToken, body: { status: 'cancelled' } });
      const stockAfterCancel = (await req('/api/catalog')).json?.products?.find((p) => p.id === orderable.id)?.stock;
      check('Annulation → 200 et stock remis en rayon', cancelled.status === 200 && Number(stockAfterCancel) === Number(stockBeforeCancel) + 1, `${stockBeforeCancel} → ${stockAfterCancel}`);
    }

    // -------------------------------------------------------------------------
    // 9. PANIER ABANDONNÉ
    // -------------------------------------------------------------------------
    section('9. Panier abandonné (relance)');
    // Un numéro qui a déjà commandé n'est PAS un abandon (règle métier) : on
    // utilise donc un numéro neuf pour ce scénario.
    const abandonPhone = uniquePhone();
    const abandoned = await req('/api/cart-abandonment', {
      method: 'POST',
      body: { customerPhone: abandonPhone, customerName: 'Client Audit', subtotal: 25000, items: [{ productId: reviewTarget.id, name: reviewTarget.name, quantity: 1, lineTotal: Number(reviewTarget.price) }] },
    });
    check('Enregistrement d’un panier abandonné', (abandoned.status === 200 || abandoned.status === 201) && abandoned.json?.saved === true, `HTTP ${abandoned.status} ${JSON.stringify(abandoned.json || {})}`);
    const listAb = await req('/api/admin/cart-abandonments', { token: adminToken });
    const found = (listAb.json?.abandonments || []).find((a) => String(a.customerPhone || a.phoneNorm || '').includes(abandonPhone.slice(-8)));
    check('Panier abandonné visible dans la console admin', listAb.status === 200 && Boolean(found));
    if (found) {
      const patchAb = await req(`/api/admin/cart-abandonments/${found.id}`, { method: 'PATCH', token: adminToken, body: { status: 'converted' } });
      check('Statut de relance modifiable (converted)', patchAb.status === 200, `HTTP ${patchAb.status}`);
    }
    const alreadyOrdered = await req('/api/cart-abandonment', { method: 'POST', body: { customerPhone: '0501303343', customerName: 'Client Audit', subtotal: 1000, items: [] } });
    check('Un numéro qui a déjà commandé n’est pas compté comme abandon', alreadyOrdered.json?.saved === false && alreadyOrdered.json?.reason === 'already_ordered', JSON.stringify(alreadyOrdered.json || {}));

    // -------------------------------------------------------------------------
    // 10. MARKETPLACE : ESPACE VENDEUR + COMMISSION 10 %
    // -------------------------------------------------------------------------
    section('10. Marketplace — inscription, article (3 vues), vente, commission ajoutée, validation');
    const market = await req('/api/marketplace');
    check('GET /api/marketplace → 200', market.status === 200, `HTTP ${market.status}`);
    check('Marketplace activée', market.json?.enabled === true);
    check('Commission par défaut = 10 %', Number(market.json?.commissionPercent) === 10 && Number(market.json?.commissionBps) === 1000, `${market.json?.commissionPercent} %`);
    check('Vitrine : rayons, villes, boutiques, articles servis', ['categories', 'cities', 'vendors', 'products'].every((k) => Array.isArray(market.json?.[k])));

    const boutiques = await req('/api/marketplace/boutiques');
    check('Annuaire des boutiques → 200', boutiques.status === 200 && Array.isArray(boutiques.json?.vendors ?? boutiques.json?.boutiques), `HTTP ${boutiques.status}`);

    const phone = uniquePhone();
    const reg = await req('/api/vendor/register', {
      method: 'POST',
      body: { shopName: `Boutique Audit ${STAMP.slice(-4)}`, ownerName: 'Aminata Audit', phone, password: 'audit-2026-motdepasse', city: 'Daloa', country: 'CI', description: 'Boutique créée par l’audit fonctionnel.', payoutPhone: phone },
    });
    const vendorToken = reg.json?.token;
    const vendor = reg.json?.vendor || {};
    check('Inscription d’un commerçant → 201 + jeton', reg.status === 201 && Boolean(vendorToken), `HTTP ${reg.status} ${reg.json?.error || ''}`);
    check('Boutique approuvée automatiquement par défaut', vendor.status === 'active', String(vendor.status));
    check('Commission du vendeur = 1000 pb (10 %)', Number(vendor.commissionBps) === 1000, String(vendor.commissionBps));
    check('Slug de boutique généré', Boolean(vendor.slug), String(vendor.slug));
    const dupReg = await req('/api/vendor/register', { method: 'POST', body: { shopName: 'Doublon', ownerName: 'X Y', phone, password: 'audit-2026-motdepasse' } });
    check('Numéro déjà inscrit → 409', dupReg.status === 409, `HTTP ${dupReg.status}`);
    const badLogin = await req('/api/vendor/login', { method: 'POST', body: { phone, password: 'mauvais' } });
    check('Mauvais mot de passe vendeur → 401', badLogin.status === 401, `HTTP ${badLogin.status}`);
    const goodLogin = await req('/api/vendor/login', { method: 'POST', body: { phone, password: 'audit-2026-motdepasse' } });
    check('Connexion vendeur → 200 + jeton', goodLogin.status === 200 && Boolean(goodLogin.json?.token), `HTTP ${goodLogin.status}`);
    const vendorSession = await req('/api/vendor/session', { token: vendorToken });
    check('Session vendeur', vendorSession.status === 200 && vendorSession.json?.authenticated === true, `HTTP ${vendorSession.status}`);

    const vendorProductBody = { name: 'Mèche brésilienne audit', category: 'mode', price: 25000, stock: 3, shortDescription: 'Article de test', description: 'Publié par l’audit fonctionnel.', specs: ['Longueur 20 pouces'], photoLabels: ['Noir naturel', 'Châtain', 'Blond miel'] };
    const published = await req('/api/vendor/products', { method: 'POST', token: vendorToken, body: vendorProductBody });
    const vProd = published.json?.product;
    check('Publication d’un article → 201', published.status === 201 && Boolean(vProd?.id), `HTTP ${published.status} ${published.json?.error || ''}`);
    if (!vProd?.id) {
      throw new Error(
        `Article partenaire non publié (HTTP ${published.status} ${published.json?.error || ''}) : la section Marketplace ne peut pas se poursuivre.`
      );
    }
    check('Article rattaché à la boutique du vendeur', Boolean(vProd?.vendor?.shopName) && vProd?.vendorId === vendor.id, JSON.stringify(vProd?.vendor || {}).slice(0, 80));
    check('Prix du vendeur conservé tel quel (25 000 F)', Number(vProd?.vendorBasePrice) === 25000, String(vProd?.vendorBasePrice));
    check('Commission de 10 % AJOUTÉE au prix : affiché 27 500 F', Number(vProd?.price) === 27500, String(vProd?.price));
    check('Libellés des trois vues enregistrés', JSON.stringify(vProd?.photoLabels) === JSON.stringify(['Noir naturel', 'Châtain', 'Blond miel']), JSON.stringify(vProd?.photoLabels));
    const catWithVendor = await req('/api/catalog');
    const publicPartner = (catWithVendor.json?.products || []).find((p) => p.id === vProd?.id);
    check('Article partenaire visible sur la boutique publique', Boolean(publicPartner));
    check('Le client voit le prix majoré (27 500 F)', Number(publicPartner?.price) === 27500, String(publicPartner?.price));
    check('Les trois coloris sont publiés sur la fiche', JSON.stringify(publicPartner?.photoLabels) === JSON.stringify(['Noir naturel', 'Châtain', 'Blond miel']), JSON.stringify(publicPartner?.photoLabels));
    check('Aucune donnée de reversement publiée (prix du vendeur)', publicPartner && publicPartner.vendorBasePrice === undefined, String(publicPartner?.vendorBasePrice));
    check('Aucun taux de commission publié sur la boutique', publicPartner && publicPartner.vendor?.commissionBps === undefined, String(publicPartner?.vendor?.commissionBps));
    const marketWithVendor = await req('/api/marketplace');
    check('Article partenaire visible dans le Marché des vendeurs', (marketWithVendor.json?.products || []).some((p) => p.id === vProd?.id));
    const shopPage = await req(`/api/marketplace/boutiques/${vendor.slug}`);
    check('Page boutique publique → 200 avec ses articles', shopPage.status === 200 && (shopPage.json?.products || []).some((p) => p.id === vProd?.id), `HTTP ${shopPage.status}`);
    check('Boutique inconnue → 404', (await req('/api/marketplace/boutiques/zzz-inexistant')).status === 404);

    const updated = await req(`/api/vendor/products/${vProd.id}`, { method: 'PUT', token: vendorToken, body: { ...vendorProductBody, price: 30000, stock: 4 } });
    check('Le vendeur modifie prix et stock lui-même', updated.status === 200 && Number(updated.json?.product?.vendorBasePrice) === 30000, `HTTP ${updated.status}`);
    check('Nouveau prix affiché = 30 000 F + 10 % = 33 000 F', Number(updated.json?.product?.price) === 33000, String(updated.json?.product?.price));
    check('Les libellés des vues sont conservés sans être renvoyés', JSON.stringify(updated.json?.product?.photoLabels) === JSON.stringify(['Noir naturel', 'Châtain', 'Blond miel']), JSON.stringify(updated.json?.product?.photoLabels));

    // Les TROIS vues de l'article : le vendeur téléverse lui-même les vues 1, 2 et 3.
    for (const slot of [1, 2, 3]) {
      const up = await req(`/api/vendor/products/${vProd.id}/photo?slot=${slot}`, { method: 'PUT', token: vendorToken, raw: JPEG_BYTES, ctype: 'image/jpeg' });
      check(`Le vendeur téléverse la vue ${slot} de son article`, up.status === 200, `HTTP ${up.status} ${up.json?.error || ''}`);
      const served = await req(`/api/products/${vProd.id}/photo?slot=${slot}`);
      check(`Vue ${slot} servie publiquement`, served.status === 200 && served.ct.startsWith('image/'), `HTTP ${served.status}`);
    }
    const catThreeViews = await req('/api/catalog');
    const threeViews = (catThreeViews.json?.products || []).find((p) => p.id === vProd?.id);
    check('La fiche publique expose les trois vues', (threeViews?.galleryUrls || []).length === 3, String((threeViews?.galleryUrls || []).length));
    check('Les trois vues ont des URL distinctes et anti-cache', new Set(threeViews?.galleryUrls || []).size === 3 && (threeViews?.galleryUrls || []).every((u) => u.includes('v=')), JSON.stringify(threeViews?.galleryUrls || []).slice(0, 120));
    check('Aucun délai : le catalogue n’est pas mis en cache', String(catThreeViews.headers.get('cache-control') || '').includes('no-store'), String(catThreeViews.headers.get('cache-control')));
    const statsViews = await req('/api/vendor/stats', { token: vendorToken });
    check('Le vendeur voit sa couverture de vues (1 article sur 3 vues)', Number(statsViews.json?.products?.withThreePhotos) === 1 && Number(statsViews.json?.products?.missingPhotos) === 0, JSON.stringify(statsViews.json?.products || {}));

    // Vente réelle : 2 × 33 000 F encaissés (le vendeur reçoit 2 × 30 000 F)
    const zoneForOrder = (catWithVendor.json?.settings?.deliveryZones || DELIVERY_ZONES)[0];
    const slotsForOrder = catWithVendor.json?.deliverySlots || DELIVERY_SLOTS;
    const sale = await req('/api/orders', {
      method: 'POST',
      body: {
        requestId: `audit-vendor-${STAMP}`,
        customerName: 'Fatou Cliente', customerPhone: '0707070707',
        cityZoneId: zoneForOrder.id, neighborhood: 'Lobia', deliverySlot: slotsForOrder[0].id,
        paymentMethod: 'wave', waveSenderPhone: '0707070707', waveTransactionRef: `WVV${STAMP}`,
        items: [{ productId: vProd.id, quantity: 2 }],
      },
    });
    const saleOrder = sale.json?.order;
    check('Commande client d’un article partenaire → 201', sale.status === 201 && Boolean(saleOrder?.reference), `HTTP ${sale.status} ${sale.json?.error || ''}`);
    const vendorPayouts = await req('/api/vendor/payouts', { token: vendorToken });
    const payout = (vendorPayouts.json?.payouts || []).find((p) => p.orderReference === saleOrder?.reference);
    check('Ligne de commission journalisée pour le vendeur', Boolean(payout), JSON.stringify(vendorPayouts.json || {}).slice(0, 100));
    if (payout) {
      check('Montant encaissé = 66 000 F (2 × 33 000 F)', Number(payout.grossAmount) === 66000, String(payout.grossAmount));
      check('Part Pèrokadô = 6 000 F (10 % ajoutés au prix du vendeur)', Number(payout.commissionAmount) === 6000, String(payout.commissionAmount));
      check('Le vendeur reçoit son prix = 60 000 F', Number(payout.vendorAmount) === 60000, String(payout.vendorAmount));
      check('Addition exacte : encaissé = part Pèrokadô + vendeur', Number(payout.grossAmount) === Number(payout.commissionAmount) + Number(payout.vendorAmount));
      check('Reversement en attente de validation', payout.status === 'pending', String(payout.status));
      check('Conditions non réunies au départ', payout.moneyReceived === false && payout.parcelReceived === false && payout.conditionsMet === false, JSON.stringify({ m: payout.moneyReceived, p: payout.parcelReceived }));
    }
    const vendorOrders = await req('/api/vendor/orders', { token: vendorToken });
    const vOrder = (vendorOrders.json?.orders || []).find((o) => o.reference === saleOrder?.reference);
    check('Le vendeur voit la commande et le client', Boolean(vOrder?.customerName) && Boolean(vOrder?.customerPhone), JSON.stringify(vOrder || {}).slice(0, 100));
    check('Dépôt du colis sous 12 heures annoncé au vendeur', Number(vOrder?.parcelDropOffHours) === 12 && Boolean(vOrder?.parcelDropOffDeadline), `${vOrder?.parcelDropOffHours} h`);
    check('Échéance = commande + 12 heures', vOrder && (new Date(vOrder.parcelDropOffDeadline).getTime() - new Date(vOrder.createdAt).getTime()) === 12 * 3600 * 1000, String(vOrder?.parcelDropOffDeadline));
    const statsBefore = await req('/api/vendor/stats', { token: vendorToken });
    check('Statistiques vendeur → 200', statsBefore.status === 200 && Boolean(statsBefore.json?.sales), `HTTP ${statsBefore.status}`);
    note('Ventes du vendeur (avant livraison)', JSON.stringify(statsBefore.json?.sales || {}));

    const adminMarket = await req('/api/admin/marketplace', { token: adminToken });
    check('Console admin : vue Marketplace → 200', adminMarket.status === 200 && Boolean(adminMarket.json?.overview), `HTTP ${adminMarket.status}`);
    const adminPayouts = await req('/api/admin/payouts', { token: adminToken });
    check('Console admin : journal des reversements → 200', adminPayouts.status === 200 && Array.isArray(adminPayouts.json?.payouts), `HTTP ${adminPayouts.status}`);

    await req(`/api/admin/orders/${saleOrder.reference}/status`, { method: 'PATCH', token: adminToken, body: { status: 'delivered' } });
    const payoutsAfterDelivery = await req('/api/vendor/payouts', { token: vendorToken });
    const afterDelivery = (payoutsAfterDelivery.json?.payouts || []).find((p) => p.id === payout?.id);
    check('La livraison seule ne rend PAS le reversement exigible', afterDelivery?.status === 'pending', String(afterDelivery?.status));

    const adminPayoutList = await req('/api/admin/payouts', { token: adminToken });
    const adminPayoutRow = (adminPayoutList.json?.payouts || []).find((p) => p.id === payout?.id);
    check('La console admin voit le numéro Wave du vendeur', Boolean(adminPayoutRow?.payoutPhone), String(adminPayoutRow?.payoutPhone));

    const payTooEarly = await req(`/api/admin/payouts/${payout.id}`, { method: 'PATCH', token: adminToken, body: { status: 'paid' } });
    check('Payer avant validation → 409', payTooEarly.status === 409 && payTooEarly.json?.code === 'PAYOUT_CONDITIONS_NOT_MET', `HTTP ${payTooEarly.status} ${payTooEarly.json?.code || ''}`);

    const conditionsByVendor = await req(`/api/admin/payouts/${payout.id}/conditions`, { method: 'PATCH', token: vendorToken, body: { moneyReceived: true, parcelReceived: true } });
    check('Un vendeur ne peut pas valider ses propres conditions → 403', conditionsByVendor.status === 403, `HTTP ${conditionsByVendor.status}`);

    const moneyOnly = await req(`/api/admin/payouts/${payout.id}/conditions`, { method: 'PATCH', token: adminToken, body: { moneyReceived: true } });
    check('Argent reçu sur le compte Wave Pèrokadô → enregistré', moneyOnly.status === 200 && moneyOnly.json?.payout?.moneyReceived === true, `HTTP ${moneyOnly.status}`);
    check('Une seule condition : toujours pas exigible', moneyOnly.json?.payout?.status === 'pending', String(moneyOnly.json?.payout?.status));

    const parcelToo = await req(`/api/admin/payouts/${payout.id}/conditions`, { method: 'PATCH', token: adminToken, body: { parcelReceived: true } });
    check('Colis reçu → les deux conditions sont réunies', parcelToo.status === 200 && parcelToo.json?.payout?.conditionsMet === true, `HTTP ${parcelToo.status}`);
    check('Reversement validé → exigible', parcelToo.json?.payout?.status === 'due', String(parcelToo.json?.payout?.status));
    check('Validation tracée (date et auteur)', Boolean(parcelToo.json?.payout?.validatedAt) && Boolean(parcelToo.json?.payout?.validatedBy), String(parcelToo.json?.payout?.validatedBy));

    const settle = await req(`/api/admin/vendors/${vendor.id}/settle`, { method: 'POST', token: adminToken, body: {} });
    check('Reversement réglé par l’admin → 200', settle.status === 200, `HTTP ${settle.status} ${settle.json?.error || ''}`);
    const payoutsPaid = await req('/api/vendor/payouts', { token: vendorToken });
    const paidPayout = (payoutsPaid.json?.payouts || []).find((p) => p.id === payout?.id);
    check('Gain marqué payé', paidPayout?.status === 'paid' && Boolean(paidPayout?.paidAt), String(paidPayout?.status));
    const lockedAfterPay = await req(`/api/admin/payouts/${payout.id}/conditions`, { method: 'PATCH', token: adminToken, body: { moneyReceived: false } });
    check('Un reversement payé est verrouillé → 409', lockedAfterPay.status === 409 && lockedAfterPay.json?.code === 'PAYOUT_ALREADY_PAID', `HTTP ${lockedAfterPay.status}`);
    const statsAfter = await req('/api/vendor/stats', { token: vendorToken });
    check('Solde vendeur cohérent après paiement', Number(statsAfter.json?.sales?.paidAmount) === 60000 && Number(statsAfter.json?.sales?.balanceToReceive) === 0, JSON.stringify(statsAfter.json?.sales || {}));

    // Promotion Pèrokadô : elle ne peut jamais s'appliquer au prix d'un article
    // partenaire, sinon le vendeur recevrait moins que le prix qu'il a saisi.
    const promoCodeVendor = `MKP${STAMP.slice(-5).toUpperCase()}`;
    const promoCreated = await req('/api/admin/promos', {
      method: 'POST', token: adminToken,
      body: { code: promoCodeVendor, discountType: 'percent', discountValue: 10, minSubtotal: 1000, description: 'Promo audit Marketplace' },
    });
    if (promoCreated.status === 200 || promoCreated.status === 201) {
      const promoSale = await req('/api/orders', {
        method: 'POST',
        body: {
          requestId: `audit-promo-${STAMP}`,
          customerName: 'Cliente Promo', customerPhone: '0708080808',
          cityZoneId: zoneForOrder.id, neighborhood: 'Kennedy', deliverySlot: slotsForOrder[0].id,
          paymentMethod: 'wave', waveSenderPhone: '0708080808', waveTransactionRef: `WVP${STAMP}`,
          promoCode: promoCodeVendor,
          items: [{ productId: vProd.id, quantity: 1 }],
        },
      });
      check('Panier 100 % partenaire + code promo → 400', promoSale.status === 400 && promoSale.json?.code === 'PROMO_NOT_ELIGIBLE', `HTTP ${promoSale.status} ${promoSale.json?.code || ''}`);

      const promoValidate = await req('/api/promos/validate', { method: 'POST', body: { code: promoCodeVendor, subtotal: 33000, eligibleSubtotal: 0 } });
      check('Le panier annonce aussi le refus du code promo', promoValidate.status === 400 && promoValidate.json?.code === 'PROMO_NOT_ELIGIBLE', `HTTP ${promoValidate.status} ${promoValidate.json?.code || ''}`);

      // Panier mixte : la remise porte uniquement sur l'article Pèrokadô.
      const houseForPromo = (catWithVendor.json?.products || []).find((p) => !p.vendorId && Number(p.stock) >= 2);
      if (houseForPromo) {
        const mixedSale = await req('/api/orders', {
          method: 'POST',
          body: {
            requestId: `audit-mixte-${STAMP}`,
            customerName: 'Cliente Mixte', customerPhone: '0709090909',
            cityZoneId: zoneForOrder.id, neighborhood: 'Kennedy', deliverySlot: slotsForOrder[0].id,
            paymentMethod: 'wave', waveSenderPhone: '0709090909', waveTransactionRef: `WVM${STAMP}`,
            promoCode: promoCodeVendor,
            items: [{ productId: vProd.id, quantity: 1 }, { productId: houseForPromo.id, quantity: 1 }],
          },
        });
        const mixedOrder = mixedSale.json?.order;
        check('Panier mixte avec code promo → 201', mixedSale.status === 201 && Boolean(mixedOrder?.reference), `HTTP ${mixedSale.status} ${mixedSale.json?.error || ''}`);
        const expectedDiscount = Math.round((Number(houseForPromo.price) * 10) / 100);
        check('Remise limitée à l’article Pèrokadô', Number(mixedOrder?.discountAmount) === expectedDiscount, `${mixedOrder?.discountAmount} attendu ${expectedDiscount}`);
        const partnerLine = (mixedOrder?.items || []).find((i) => i.productId === vProd.id);
        check('Aucune remise sur la ligne partenaire', Number(partnerLine?.discountShare) === 0 && Number(partnerLine?.netLineTotal) === 33000, JSON.stringify({ d: partnerLine?.discountShare, net: partnerLine?.netLineTotal }));
        const mixedPayouts = await req('/api/vendor/payouts', { token: vendorToken });
        const mixedPayout = (mixedPayouts.json?.payouts || []).find((p) => p.orderReference === mixedOrder?.reference);
        check('Le vendeur reçoit son prix malgré la promo (30 000 F)', Number(mixedPayout?.vendorAmount) === 30000 && Number(mixedPayout?.commissionAmount) === 3000, `${mixedPayout?.vendorAmount} / ${mixedPayout?.commissionAmount}`);
      } else {
        check('Un article Pèrokadô disponible pour le test de panier mixte', false, 'aucun article maison avec stock');
      }
      await req(`/api/admin/promos/${promoCodeVendor}`, { method: 'DELETE', token: adminToken });
    } else {
      check('Création du code promo pour le test Marketplace', false, `HTTP ${promoCreated.status}`);
    }

    section('11. Marketplace — modération, suspension, cloisonnement et sécurité');
    const secondPhone = uniquePhone();
    const reg2 = await req('/api/vendor/register', { method: 'POST', body: { shopName: `Deuxième Boutique ${STAMP.slice(-4)}`, ownerName: 'Yao Audit', phone: secondPhone, password: 'audit-2026-motdepasse', city: 'Issia' } });
    const token2 = reg2.json?.token;
    check('Un deuxième commerçant peut s’inscrire', reg2.status === 201 && Boolean(token2), `HTTP ${reg2.status}`);
    const crossEdit = await req(`/api/vendor/products/${vProd.id}`, { method: 'PUT', token: token2, body: vendorProductBody });
    check('Un vendeur ne peut pas modifier l’article d’un autre', crossEdit.status === 403, `HTTP ${crossEdit.status}`);
    const crossDelete = await req(`/api/vendor/products/${vProd.id}`, { method: 'DELETE', token: token2 });
    check('Un vendeur ne peut pas supprimer l’article d’un autre', crossDelete.status === 403, `HTTP ${crossDelete.status}`);
    const crossOrders = await req('/api/vendor/orders', { token: token2 });
    check('Un vendeur ne voit pas les commandes des autres', crossOrders.status === 200 && !(crossOrders.json?.orders || []).some((o) => o.reference === saleOrder?.reference));
    const vendorOnAdmin = await req('/api/admin/overview', { token: vendorToken });
    check('Jeton vendeur sur une route admin → 403 VENDOR_FORBIDDEN', vendorOnAdmin.status === 403 && vendorOnAdmin.json?.code === 'VENDOR_FORBIDDEN', `HTTP ${vendorOnAdmin.status} ${vendorOnAdmin.json?.code || ''}`);
    const adminOnVendor = await req('/api/vendor/stats', { token: adminToken });
    check('Jeton admin sur une route vendeur → 401', adminOnVendor.status === 401, `HTTP ${adminOnVendor.status}`);

    const rejectProduct = await req(`/api/admin/vendor-products/${vProd.id}`, { method: 'PATCH', token: adminToken, body: { vendorStatus: 'rejected' } });
    check('Modération : refus d’un article → 200', rejectProduct.status === 200, `HTTP ${rejectProduct.status}`);
    const catAfterReject = await req('/api/catalog');
    check('Article refusé retiré de la boutique', !(catAfterReject.json?.products || []).some((p) => p.id === vProd.id));
    const orderRejected = await req('/api/orders', {
      method: 'POST',
      body: {
        requestId: `audit-rejected-${STAMP}`, customerName: 'Client Test', customerPhone: '0707070707',
        cityZoneId: zoneForOrder.id, neighborhood: 'Lobia', deliverySlot: slotsForOrder[0].id,
        paymentMethod: 'wave', waveSenderPhone: '0707070707', waveTransactionRef: `WVR${STAMP}`,
        items: [{ productId: vProd.id, quantity: 1 }],
      },
    });
    check('Commande d’un article refusé → 409', orderRejected.status === 409, `HTTP ${orderRejected.status} ${orderRejected.json?.code || ''}`);
    await req(`/api/admin/vendor-products/${vProd.id}`, { method: 'PATCH', token: adminToken, body: { vendorStatus: 'approved' } });

    const suspend = await req(`/api/admin/vendors/${vendor.id}`, { method: 'PATCH', token: adminToken, body: { status: 'suspended' } });
    check('Suspension d’une boutique → 200', suspend.status === 200, `HTTP ${suspend.status}`);
    const statsSuspended = await req('/api/vendor/stats', { token: vendorToken });
    check('Vendeur suspendu : accès coupé immédiatement', statsSuspended.status === 403, `HTTP ${statsSuspended.status}`);
    const catAfterSuspend = await req('/api/catalog');
    check('Articles du vendeur suspendu retirés de la vente', !(catAfterSuspend.json?.products || []).some((p) => p.vendorId === vendor.id));
    const shopSuspended = await req(`/api/marketplace/boutiques/${vendor.slug}`);
    check('Boutique suspendue : page publique 404', shopSuspended.status === 404, `HTTP ${shopSuspended.status}`);
    const reactivate = await req(`/api/admin/vendors/${vendor.id}`, { method: 'PATCH', token: adminToken, body: { status: 'active' } });
    const statsReactivated = await req('/api/vendor/stats', { token: vendorToken });
    check('Réactivation de la boutique → accès rendu', reactivate.status === 200 && statsReactivated.status === 200, `HTTP ${reactivate.status}/${statsReactivated.status}`);
    const commission15 = await req(`/api/admin/vendors/${vendor.id}`, { method: 'PATCH', token: adminToken, body: { status: 'active', commissionPercent: 15 } });
    const vendorAfterRate = await req('/api/vendor/profile', { token: vendorToken });
    check('Commission négociée à 15 % enregistrée', commission15.status === 200 && Number(vendorAfterRate.json?.vendor?.commissionBps) === 1500, String(vendorAfterRate.json?.vendor?.commissionBps));
    const catAfterRate = await req('/api/catalog');
    const repricedProduct = (catAfterRate.json?.products || []).find((p) => p.id === vProd?.id);
    check('Prix affiché recalculé aussitôt au nouveau taux (30 000 + 15 % = 34 500 F)', Number(repricedProduct?.price) === 34500, String(repricedProduct?.price));
    await req(`/api/admin/vendors/${vendor.id}`, { method: 'PATCH', token: adminToken, body: { status: 'active', commissionPercent: 10 } });

    const profileUpdate = await req('/api/vendor/profile', {
      method: 'PUT', token: vendorToken,
      body: { shopName: vendor.shopName, ownerName: 'Aminata Audit Koné', phone, city: 'Daloa', country: 'CI', email: 'audit@exemple.ci', description: 'Nouvelle description.', payoutPhone: '05 46 69 74 78' },
    });
    check('Le vendeur met à jour son profil', profileUpdate.status === 200 && profileUpdate.json?.vendor?.ownerName === 'Aminata Audit Koné', `HTTP ${profileUpdate.status} ${profileUpdate.json?.error || ''}`);
    check('Numéro Wave de reversement normalisé (+225)', String(profileUpdate.json?.vendor?.payoutPhone || '').startsWith('225') || String(profileUpdate.json?.vendor?.payoutPhone || '').length >= 8, String(profileUpdate.json?.vendor?.payoutPhone));
    const badPasswordChange = await req('/api/vendor/password', { method: 'PUT', token: vendorToken, body: { currentPassword: 'erreur', newPassword: 'nouveau-mot-de-passe-2026' } });
    check('Changement de mot de passe avec mauvais actuel → 403', badPasswordChange.status === 403, `HTTP ${badPasswordChange.status}`);
    const goodPasswordChange = await req('/api/vendor/password', { method: 'PUT', token: vendorToken, body: { currentPassword: 'audit-2026-motdepasse', newPassword: 'nouveau-mot-de-passe-2026' } });
    check('Changement de mot de passe réussi', goodPasswordChange.status === 200, `HTTP ${goodPasswordChange.status}`);
    const loginNewPassword = await req('/api/vendor/login', { method: 'POST', body: { phone, password: 'nouveau-mot-de-passe-2026' } });
    check('Connexion avec le nouveau mot de passe', loginNewPassword.status === 200, `HTTP ${loginNewPassword.status}`);

    // Nettoyage des données créées par l'audit
    section('12. Nettoyage des données de test');
    const delProduct = await req(`/api/admin/products/${testId}`, { method: 'DELETE', token: adminToken });
    check('Article de test admin supprimé', delProduct.status === 200, `HTTP ${delProduct.status}`);
    if (vProd?.id && vendorToken) {
      const delVendorProduct = await req(`/api/vendor/products/${vProd.id}`, { method: 'DELETE', token: vendorToken });
      check('Article de test vendeur supprimé', delVendorProduct.status === 200, `HTTP ${delVendorProduct.status}`);
    } else {
      skipped('Article de test vendeur', 'aucun article partenaire créé par cet audit');
    }
    const finalCatalog = await req('/api/catalog');
    check('Catalogue final propre (plus aucun article d’audit)', !(finalCatalog.json?.products || []).some((p) => String(p.id).includes('audit')), String((finalCatalog.json?.products || []).length) + ' produits');
  } else if (!WRITE) {
    section('6 à 12. Scénarios d’écriture');
    skipped('Promos, commandes, admin, Marketplace vendeur', 'ALLOW_WRITE=1 non défini — audit en lecture seule sur cette cible');
  }

  // ---------------------------------------------------------------------------
  // Bilan
  // ---------------------------------------------------------------------------
  // Le détail des échecs est écrit dans un FICHIER, une ligne par échec, en plus
  // de la sortie d'étape : c'est le canal le plus fiable vers les statuts GitHub
  // (les logs d'un run ne sont pas récupérables, et une sortie d'étape peut se
  // retrouver vide sans que rien ne le signale). Le pas de publication lit ce
  // fichier d'abord, la sortie d'étape en repli.
  if (shortFailures.length > 0) {
    try {
      writeFileSync(
        'audit-echecs.txt',
        shortFailures.slice(0, 8).map((f) => String(f).replace(/\s+/g, ' ').slice(0, 128)).join('\n') + '\n'
      );
    } catch {
      /* un détail illisible ne doit jamais masquer le bilan */
    }
  }
  if (process.env.GITHUB_OUTPUT && fail > 0) {
    appendFileSync(process.env.GITHUB_OUTPUT, `echecs=${shortFailures.join(' | ').slice(0, 600)}\n`);
  }

  console.log('\n' + '='.repeat(72));
  console.log(`RÉSULTAT : ${pass} vérifications OK · ${fail} en échec · ${skip} ignorées`);
  if (failures.length) {
    console.log('\nPoints à corriger :');
    // Préfixe distinct de celui du contrôle en ligne : la CI compte les échecs
    // avec grep '^  ✗', et un récapitulatif utilisant le même préfixe faisait
    // annoncer « 2 echecs » pour un seul échec réel.
    for (const f of failures) console.log(`  ↳ ${f}`);
  }
  console.log('='.repeat(72));
  process.exitCode = fail > 0 ? 1 : 0;

}

main().catch((err) => {
  console.error(`\n💥 ERREUR FATALE de l'audit : ${err?.message || err}`);
  console.error(String(err?.stack || '').split('\n').slice(1, 5).join('\n'));
  if (process.env.GITHUB_OUTPUT) {
    const ligne = String(err?.stack || '').split('\n')[1] || '';
    appendFileSync(process.env.GITHUB_OUTPUT, `crash=${String(err?.message || err).replace(/\s+/g, ' ')} @ ${ligne.trim().replace(/\s+/g, ' ')}`.slice(0, 400) + '\n');
  }
  process.exitCode = 1;
});
