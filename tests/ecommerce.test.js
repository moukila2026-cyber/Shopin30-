// ==============================================================================
// PÈRÔKADÔ — Suite de tests automatisés (Tarifs, checkout Jèko, QR Suivi, Sécurité)
// ==============================================================================
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import crypto from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createDatabaseAdapter, createStore } from '../server/store.js';
import { createApp } from '../server/app.js';
import { INITIAL_PRODUCTS, JEKO_CHECKOUT_METHODS } from '../shared/catalog.js';

process.env.ADMIN_PASSWORD = 'TestAdminStrongPassword!2026';
process.env.SESSION_SECRET = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
process.env.JEKO_ENABLED = 'true';
process.env.JEKO_API_KEY = 'test-jeko-api-key';
process.env.JEKO_API_KEY_ID = 'test-jeko-api-key-id';
process.env.JEKO_STORE_ID = 'test-jeko-store';
process.env.JEKO_WEBHOOK_SECRET = 'test-jeko-webhook-secret';
process.env.GOOGLE_CLIENT_ID = 'test-google-client-id.apps.googleusercontent.com';

const nativeFetch = globalThis.fetch;
let failNextJekoRequest = false;
globalThis.fetch = async (url, options = {}) => {
  const target = String(url);
  if (target === 'https://api.jeko.africa/partner_api/payment_requests' && options.method === 'POST') {
    if (failNextJekoRequest) {
      failNextJekoRequest = false;
      return new Response(JSON.stringify({ message: 'simulated provider outage' }), { status: 503 });
    }
    const body = JSON.parse(options.body);
    const id = `jeko-request-${body.reference}`;
    return new Response(JSON.stringify({
      id,
      storeId: process.env.JEKO_STORE_ID,
      reference: body.reference,
      status: 'pending',
      redirectUrl: `https://pay.jeko.africa/pay_request/pr/${encodeURIComponent(id)}`,
    }), { status: 201, headers: { 'Content-Type': 'application/json' } });
  }
  if (target.startsWith('https://api.jeko.africa/partner_api/payment_requests/')) {
    const id = target.split('/').pop();
    return new Response(JSON.stringify({
      id,
      storeId: process.env.JEKO_STORE_ID,
      reference: '',
      paymentMethod: 'orange',
      status: 'pending',
      transaction: { id: '', status: 'pending', amount: { amount: 0, currency: 'XOF' } },
    }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  }
  return nativeFetch(url, options);
};

let store;
let server;
let baseUrl;

before(async () => {
  store = createStore(() => createDatabaseAdapter(''));
  await store.ensureReady();
  const app = createApp({
    store,
    production: false,
    serveStatic: false,
    googleTokenVerifier: async (credential, audience) => {
      if (credential !== 'test-google-id-token' || audience !== process.env.GOOGLE_CLIENT_ID) {
        throw new Error('Invalid test token');
      }
      return {
        googleSub: 'google-sub-test-123',
        email: 'client@example.com',
        fullName: 'Awa Test',
      };
    },
  });
  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  baseUrl = `http://127.0.0.1:${port}`;
});

after(async () => {
  if (server) await new Promise((resolve) => server.close(resolve));
  if (store) await store.close();
});

async function reqJson(path, { method = 'GET', body, token, origin, cookie } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (origin) headers.Origin = origin;
  if (cookie) headers.Cookie = cookie;
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, headers: res.headers, data };
}

test('Le paiement invité reste sécurisé et le guide n’expose pas le nom du prestataire', async () => {
  const privacy = await readFile(new URL('../public/legal/confidentialite.html', import.meta.url), 'utf8');
  const terms = await readFile(new URL('../public/legal/conditions.html', import.meta.url), 'utf8');
  const checkout = await readFile(new URL('../src/components/CartDrawer.jsx', import.meta.url), 'utf8');
  const guide = await readFile(new URL('../public/paiement.html', import.meta.url), 'utf8');
  assert.match(privacy, /La commande se fait sans compte et sans connexion Google/);
  assert.match(privacy, /coordonnées exactes sont traitées uniquement si vous appuyez volontairement/);
  assert.match(privacy, /perokado\.com@gmail\.com/);
  assert.match(terms, /Commande sans compte/);
  assert.match(terms, /page sécurisée lorsqu’il est activé/);
  assert.match(checkout, /Aucune connexion Google ni aucun mot de passe requis/);
  assert.match(checkout, /disabled=\{!canSubmitOrder\}/);
  assert.match(checkout, /page sécurisée pour terminer le paiement/);
  assert.doesNotMatch(checkout, /Wave|accounts\.google\.com\/gsi\/client/);
  assert.match(guide, /Comment commander et payer en ligne/);
  assert.match(guide, /Wave, Orange Money, MTN MoMo, Moov Money ou Djamo/);
  assert.doesNotMatch(guide, /Jèko|Jeko/i);
  assert.match(guide, /le retour sur le site.*ne constitue pas une preuve/i);
  assert.match(guide, /ne payez pas via un lien générique/i);
});

test('Le bouton WhatsApp reste animé verticalement même si le système réduit les animations', async () => {
  const app = await readFile(new URL('../src/App.jsx', import.meta.url), 'utf8');
  const css = await readFile(new URL('../src/index.css', import.meta.url), 'utf8');
  assert.match(app, /className="whatsapp-float"/);
  assert.match(app, /buildWhatsappServiceUrl\(catalogData\.settings\.whatsappNumber/);
  assert.match(app, /aria-label="Contacter le service client sur WhatsApp"/);
  assert.match(css, /\.whatsapp-float\s*\{[^}]*position:\s*fixed/s);
  assert.match(css, /@keyframes whatsapp-bob[\s\S]*?transform:\s*translateY\(-12px\)/);
  assert.match(css, /@media\s*\(prefers-reduced-motion:\s*reduce\)/);
  assert.doesNotMatch(css, /\.whatsapp-float\s*\{\s*animation:\s*none/);
});

test('Le catalogue propose Wave via le prestataire sécurisé, sans flux Wave direct', async () => {
  assert.deepEqual(JEKO_CHECKOUT_METHODS.map((method) => method.id), ['wave', 'orange', 'mtn', 'moov', 'djamo']);
  const catalog = await reqJson('/api/catalog');
  assert.equal(catalog.status, 200);
  assert.deepEqual(catalog.data.paymentMethods.map((method) => method.id), ['wave', 'orange', 'mtn', 'moov', 'djamo']);
  assert.equal(catalog.data.settings.checkoutProvider, 'jeko');
  assert.equal(catalog.data.settings.jekoCheckoutEnabled, true);
});

test('Le référencement utilise www, un sitemap cohérent et des pages canoniques', async () => {
  const index = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  const seo = await readFile(new URL('../src/lib/seo.js', import.meta.url), 'utf8');
  const server = await readFile(new URL('../server/app.js', import.meta.url), 'utf8');
  const sitemap = await readFile(new URL('../public/sitemap.xml', import.meta.url), 'utf8');
  const robots = await readFile(new URL('../public/robots.txt', import.meta.url), 'utf8');
  const paymentGuide = await readFile(new URL('../public/paiement.html', import.meta.url), 'utf8');

  assert.match(index, /<link rel="canonical" href="https:\/\/www\.perokado\.com\//);
  assert.match(index, /name="robots" content="index,follow/);
  assert.match(seo, /const SITE_URL = 'https:\/\/www\.perokado\.com'/);
  assert.match(server, /PUBLIC_ORIGIN \|\| 'https:\/\/www\.perokado\.com'/);
  assert.match(paymentGuide, /rel="canonical" href="https:\/\/www\.perokado\.com\/paiement\.html"/);

  const urls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]);
  assert.ok(urls.length >= 300);
  assert.ok(urls.includes('https://www.perokado.com/paiement.html'));
  assert.ok(urls.every((url) => url.startsWith('https://www.perokado.com/')));
  assert.match(robots, /Sitemap: https:\/\/www\.perokado\.com\/sitemap\.xml/);
  assert.match(robots, /Sitemap: https:\/\/www\.perokado\.com\/api\/sitemap\.xml/);
});

test('La politique CSP du checkout invité reste limitée à sa propre origine', async () => {
  const vercelConfig = JSON.parse(await readFile(new URL('../vercel.json', import.meta.url), 'utf8'));
  const policy = vercelConfig.headers
    .find((rule) => rule.source === '/(.*)')
    ?.headers.find((header) => header.key === 'Content-Security-Policy')?.value || '';
  assert.match(policy, /script-src 'self'/);
  assert.match(policy, /connect-src 'self'/);
  assert.doesNotMatch(policy, /accounts\.google\.com|googleusercontent\.com/);
  assert.match(vercelConfig.headers.flatMap((rule) => rule.headers)
    .find((header) => header.key === 'Permissions-Policy')?.value || '', /geolocation=\(self\)/);
});

test('Google Sign-In vérifie le justificatif, ouvre une session client isolée et crée un profil idempotent', async () => {
  const rejected = await reqJson('/api/auth/google', {
    method: 'POST',
    body: { credential: 'fake-google-id-token' },
  });
  assert.equal(rejected.status, 401);

  const login = await reqJson('/api/auth/google', {
    method: 'POST',
    body: { credential: 'test-google-id-token' },
  });
  assert.equal(login.status, 200);
  assert.equal(login.data.authenticated, true);
  assert.equal(login.data.customer.email, 'client@example.com');
  assert.equal(login.data.customer.name, 'Awa Test');
  const setCookie = login.headers.get('set-cookie');
  assert.match(setCookie, /pkd_customer=/);
  assert.match(setCookie, /HttpOnly/);
  assert.doesNotMatch(setCookie, /pkd_session=/, 'La session client ne remplace pas la session staff');
  const customerCookie = setCookie.split(';')[0];

  const session = await reqJson('/api/customer/session', { cookie: customerCookie });
  assert.equal(session.status, 200);
  assert.equal(session.data.authenticated, true);
  assert.equal(session.data.customer.email, 'client@example.com');

  const profileCount = await store.ensureReady().then((db) =>
    db.query(`SELECT COUNT(*)::int AS count FROM customer_accounts WHERE google_sub = $1`, ['google-sub-test-123'])
  );
  assert.equal(profileCount.rows[0].count, 1, 'Un profil Google unique est enregistré');

  const repeatedLogin = await reqJson('/api/auth/google', {
    method: 'POST',
    body: { credential: 'test-google-id-token' },
  });
  assert.equal(repeatedLogin.data.customer.id, login.data.customer.id, 'Le même compte Google retrouve le même profil');

  const db = await store.ensureReady();
  await db.query(
    `INSERT INTO products (id, slug, name, category, price, stock, active)
     VALUES ('google-auth-test-product', 'google-auth-test-product', 'Article test Google', 'maison', 1000, 2, TRUE)`
  );
  const order = await store.placeOrder({
    requestId: 'google_auth_customer_order_01',
    customerName: 'Awa Test',
    customerPhone: '0708091011',
    cityZoneId: 'daloa-commune',
    neighborhood: 'Tazibouo',
    deliverySlot: 'matin',
    paymentMethod: 'orange',
    items: [{ productId: 'google-auth-test-product', quantity: 1 }],
  }, { customerId: login.data.customer.id });
  const linkedOrder = await db.query('SELECT customer_id FROM orders WHERE reference = $1', [order.order.reference]);
  assert.equal(Number(linkedOrder.rows[0].customer_id), login.data.customer.id, 'La commande est liée au compte authentifié');

  const logout = await reqJson('/api/auth/logout', { method: 'POST' });
  assert.equal(logout.status, 200);
  assert.match(logout.headers.get('set-cookie') || '', /Max-Age=0/);
});

test('1. Catalogue & Grille tarifaire : Daloa Commune 1000 F, Périphérie 1500 F, Expédition 2000 F, aucune livraison gratuite', async () => {
  const health = await reqJson('/api/health');
  assert.equal(health.status, 200);
  assert.equal(health.data.ok, true);
  assert.equal(health.data.brand, 'Pèrôkadô');

  const catalog = await reqJson('/api/catalog');
  assert.equal(catalog.status, 200);
  assert.ok(catalog.data.products.length >= 9);

  const zones = catalog.data.settings.deliveryZones;
  assert.ok(zones.every((z) => z.fee > 0), 'Aucune zone à 0 FCFA (aucune livraison gratuite)');

  const commune = zones.find((z) => z.id === 'daloa-commune');
  const periph = zones.find((z) => z.id === 'daloa-peripherie');
  const issia = zones.find((z) => z.id === 'expedition-issia');
  const vavoua = zones.find((z) => z.id === 'expedition-vavoua');

  assert.equal(commune?.fee, 1000);
  assert.equal(periph?.fee, 1500);
  assert.equal(issia?.fee, 2000);
  assert.equal(vavoua?.fee, 2000);

  // Seules les méthodes de paiement prises en charge par Jèko sont proposées
  assert.deepEqual(
    catalog.data.paymentMethods.map((m) => m.id),
    ['wave', 'orange', 'mtn', 'moov', 'djamo']
  );
});

test('Les galeries sélectionnées sont disponibles sur le catalogue', async () => {
  const catalog = await reqJson('/api/catalog');
  const blender = catalog.data.products.find((p) => p.id === 'smart-mixeur-pro-stpe-8879r');
  const iron = catalog.data.products.find((p) => p.id === 'smart-fer-vapeur-stpfr-5104b');
  assert.equal(blender.galleryUrls.length, 3);
  assert.equal(iron.galleryUrls.length, 3);
  const kettle = catalog.data.products.find((p) => p.id === 'smart-bouilloire-beige-stpe-251u');
  assert.equal(kettle.galleryUrls.length, 2);
  assert.deepEqual(kettle.imaginedColorUrls, []);
  const redKettle = catalog.data.products.find((p) => p.id === 'smart-bouilloire-rouge-stpe-249rb');
  assert.equal(redKettle.galleryUrls.length, 1);
  assert.deepEqual(redKettle.imaginedColorUrls, []);
  assert.ok(blender.imageUrl.startsWith('/images/gallery/'));
});

test('Véhicules enfants : six modèles, prix et stock confirmé', async () => {
  const catalog = await reqJson('/api/catalog');
  const prices = {
    'enfant-quad-rechargeable-noir-bleu': 45000,
    'enfant-quad-rechargeable-noir-jaune': 45000,
    'enfant-quad-racing-jaune': 45000,
    'enfant-quad-bleu-4-roues': 50000,
    'enfant-tricycle-chopper-jaune': 50000,
    'enfant-scooter-jaune-noir': 85000,
  };
  for (const [id, price] of Object.entries(prices)) {
    const product = catalog.data.products.find((p) => p.id === id);
    assert.ok(product, id);
    assert.equal(product.price, price);
    assert.equal(product.stock, 3);
    assert.equal(product.isHeavy, false);
    assert.deepEqual(product.generatedGalleryUrls, [product.imageUrl]);
  }
});

test('Chaussures (rayon dédié) : Timberland, New Balance 1906 et Nike Air Max 95, prix, pointures et carton confirmés', async () => {
  const catalog = await reqJson('/api/catalog');
  const expected = {
    'chaussures-timberland-neuves': { price: 30000, stock: 5, views: 4 },
    'chaussures-new-balance-1906r': { price: 25000, stock: 6, views: 5 },
    'chaussures-new-balance-1906d': { price: 30000, stock: 8, views: 5 },
    'chaussures-new-balance-1906': { price: 25000, stock: 10, views: 6 },
    'chaussures-nike-air-max-95': { price: 30000, stock: 10, views: 6 },
    // Arrivage sneakers 28/11/2026 : prix annoncés + 5 000 F
    'chaussures-asics-gel-kayano-14': { price: 24000, stock: 10, views: 2 },
    'chaussures-adidas-campus-bad-bunny': { price: 24000, stock: 10, views: 4 },
    'chaussures-nike-air-max-tn': { price: 23000, stock: 10, views: 2 },
  };
  for (const [id, { price, stock, views }] of Object.entries(expected)) {
    const product = catalog.data.products.find((p) => p.id === id);
    assert.ok(product, id);
    assert.equal(product.price, price);
    assert.equal(product.stock, stock);
    assert.equal(product.category, 'chaussures');
    assert.equal(product.isHeavy, false);
    assert.ok(product.imageUrl.startsWith('/images/products/chaussures-'), id);
    // Galerie complète des photos commerçant (telles quelles), main incluse
    assert.equal(product.galleryUrls.length, views, id);
    assert.equal(product.galleryUrls[0], product.imageUrl, id);
    for (const url of product.galleryUrls) {
      assert.ok(url.startsWith('/images/products/chaussures-'), `${id} ${url}`);
    }
  }
  const timberland = catalog.data.products.find((p) => p.id === 'chaussures-timberland-neuves');
  assert.match(timberland.name, /Timberland/);
  assert.match(timberland.shortDescription, /sans carton/);
  const nb1906r = catalog.data.products.find((p) => p.id === 'chaussures-new-balance-1906r');
  assert.match(nb1906r.name, /1906R/);
  assert.match(nb1906r.shortDescription, /avec carton/);
  const nb1906d = catalog.data.products.find((p) => p.id === 'chaussures-new-balance-1906d');
  assert.match(nb1906d.name, /1906D/);
  const nb1906 = catalog.data.products.find((p) => p.id === 'chaussures-new-balance-1906');
  assert.match(nb1906.name, /New Balance 1906/);
  const nike = catalog.data.products.find((p) => p.id === 'chaussures-nike-air-max-95');
  assert.match(nike.name, /Air Max 95/);
  assert.match(nike.shortDescription, /carton/);
  const kayano = catalog.data.products.find((p) => p.id === 'chaussures-asics-gel-kayano-14');
  assert.match(kayano.name, /GEL-Kayano 14/);
  const adidas = catalog.data.products.find((p) => p.id === 'chaussures-adidas-campus-bad-bunny');
  assert.match(adidas.name, /Bad Bunny/);
  const tn = catalog.data.products.find((p) => p.id === 'chaussures-nike-air-max-tn');
  assert.match(tn.name, /Air Max TN/);
});

test('Timberland & New Balance (rayon Chaussures) : six chaussures, prix, stock et images', async () => {
  const catalog = await reqJson('/api/catalog');
  const expected = {
    'timberland-bot-6-pouces-premium': { price: 79900, stock: 10, image: '/images/products/mode-timberland-bot-6-pouces-premium.jpg' },
    'timberland-chelsea-noir-cuir': { price: 69900, stock: 8, image: '/images/products/mode-timberland-chelsea-noir.jpg' },
    'timberland-euro-hiker-randonnee': { price: 74900, stock: 9, image: '/images/products/mode-timberland-euro-hiker-randonnee.jpg' },
    'new-balance-574-gris': { price: 59900, stock: 14, image: '/images/products/mode-new-balance-574-gris.jpg' },
    'new-balance-990v6-gris': { price: 99900, stock: 6, image: '/images/products/mode-new-balance-990v6-gris.jpg' },
    'new-balance-327-blanc': { price: 54900, stock: 12, image: '/images/products/mode-new-balance-327-blanc.jpg' },
  };
  for (const [id, exp] of Object.entries(expected)) {
    const product = catalog.data.products.find((p) => p.id === id);
    assert.ok(product, id);
    assert.equal(product.category, 'chaussures');
    assert.equal(product.price, exp.price);
    assert.equal(product.stock, exp.stock);
    assert.equal(product.imageUrl, exp.image);
    assert.equal(product.isHeavy, false);
    assert.ok(product.slug && product.slug.length > 3, `${id} slug`);
    assert.ok(product.shortDescription.length > 20, `${id} description courte`);
    assert.ok(Array.isArray(product.specs) && product.specs.length >= 3, `${id} specs`);
    assert.deepEqual(product.generatedGalleryUrls, [product.imageUrl]);
  }
  // Recherche par marque : Timberland et New Balance doivent retrouver leurs fiches
  // (3 références studio + arrivage commerçant : 1 Timberland et 3 New Balance 1906,
  //  + Collection Timberland Boot : 18 modèles ajoutés en déc. 2026)
  const timber = catalog.data.products.filter((p) => /timberland/i.test(p.name));
  const nb = catalog.data.products.filter((p) => /new balance/i.test(p.name));
  assert.equal(timber.length, 22);
  assert.equal(nb.length, 7);
});

test('La mise à jour unique du stock des véhicules ne remet pas le stock après une commande', async () => {
  const db = await createDatabaseAdapter('');
  const first = createStore(db);
  try {
    await first.ensureReady();
    await db.query("UPDATE products SET stock = 1, price = 46000 WHERE id = 'enfant-quad-rechargeable-noir-bleu'");
    const second = createStore(db);
    await second.ensureReady();
    const {rows} = await db.query("SELECT stock, price FROM products WHERE id = 'enfant-quad-rechargeable-noir-bleu'");
    assert.equal(rows[0].stock, 1);
    assert.equal(rows[0].price, 46000);
  } finally { await first.close(); }
});

test('Synchro de complétude : réinsère les fiches manquantes sans écraser les modifications /gestion', async () => {
  const db = await createDatabaseAdapter('');
  const first = createStore(db);
  try {
    await first.ensureReady();

    // Après init, toutes les fiches du catalogue code sont présentes et actives.
    const seeded = await first.listPublicProducts();
    assert.equal(seeded.length, INITIAL_PRODUCTS.length);

    // Le commerçant modifie un prix et désactive une fiche via /gestion.
    const edited = INITIAL_PRODUCTS[0];
    const deactivated = INITIAL_PRODUCTS[1];
    await db.query(`UPDATE products SET price = 12345 WHERE id = $1`, [edited.id]);
    await db.query(`UPDATE products SET active = FALSE WHERE id = $1`, [deactivated.id]);

    // Dérive simulée : deux fiches du catalogue absentes de la base, comme si
    // elles avaient été ajoutées au code APRÈS le passage du marqueur de synchro.
    const missing = INITIAL_PRODUCTS.slice(2, 4);
    for (const p of missing) {
      await db.query(`DELETE FROM products WHERE id = $1`, [p.id]);
    }
    // On retire le marqueur de complétude pour que la synchro se relance.
    await db.query(`DELETE FROM store_settings WHERE key LIKE 'catalog_completeness_%'`);

    // Redémarrage (comme un nouveau conteneur de fonction serverless).
    const second = createStore(db);
    await second.ensureReady();

    // Les fiches manquantes sont réinsérées et actives.
    for (const p of missing) {
      const { rows } = await db.query(`SELECT id, active FROM products WHERE id = $1`, [p.id]);
      assert.equal(rows.length, 1, `La fiche ${p.id} doit être réinsérée`);
      assert.equal(rows[0].active, true, `La fiche réinsérée ${p.id} doit être active`);
    }

    // Les modifications du commerçant ne sont JAMAIS écrasées (ON CONFLICT DO NOTHING).
    const { rows: editedRows } = await db.query(`SELECT price FROM products WHERE id = $1`, [edited.id]);
    assert.equal(Number(editedRows[0].price), 12345, 'Le prix modifié dans /gestion doit être conservé');
    const { rows: deactRows } = await db.query(`SELECT active FROM products WHERE id = $1`, [deactivated.id]);
    assert.equal(deactRows[0].active, false, 'La désactivation dans /gestion doit être conservée');

    // Le produit désactivé reste masqué du catalogue public.
    const publicAfter = await second.listPublicProducts();
    assert.equal(publicAfter.length, INITIAL_PRODUCTS.length - 1);
    assert.ok(!publicAfter.some((p) => p.id === deactivated.id));
  } finally { await first.close(); }
});

test('2. Protection CSRF, méthodes non prises en charge rejetées et configuration obligatoire du checkout Jèko', async () => {
  const csrfRes = await reqJson('/api/orders', { method: 'POST', origin: 'https://evil-attacker.example.com', body: {} });
  assert.equal(csrfRes.status, 403);

  const invalidMethod = await reqJson('/api/orders', {
    method: 'POST',
    body: {
      requestId: 'req_non_jeko_method_1', customerName: 'Client Test', customerPhone: '0708091011',
      cityZoneId: 'daloa-commune', neighborhood: 'Lobia', deliverySlot: 'matin', paymentMethod: 'cash',
      items: [{ productId: 'ecouteurs-airpulse-pro', quantity: 1 }],
    },
  });
  assert.equal(invalidMethod.status, 400, 'Une méthode inconnue ne peut pas être choisie');

  const invalidIvorianPhone = await reqJson('/api/orders', {
    method: 'POST',
    body: {
      requestId: 'req_invalid_ci_phone', customerName: 'Client Test', customerPhone: '1234567890',
      cityZoneId: 'daloa-commune', neighborhood: 'Lobia', deliverySlot: 'matin', paymentMethod: 'orange',
      items: [{ productId: 'ecouteurs-airpulse-pro', quantity: 1 }],
    },
  });
  assert.equal(invalidIvorianPhone.status, 400, 'Un faux numéro mobile ne peut pas créer de commande');
  assert.match(invalidIvorianPhone.data.error, /ivoirien|01, 05 ou 07/i);

  const oldEnabled = process.env.JEKO_ENABLED;
  process.env.JEKO_ENABLED = 'false';
  try {
    const disabled = await reqJson('/api/orders', {
      method: 'POST',
      body: {
        requestId: 'req_jeko_disabled', customerName: 'Client Test', customerPhone: '0708091011',
        cityZoneId: 'daloa-commune', neighborhood: 'Lobia', deliverySlot: 'matin', paymentMethod: 'orange',
        items: [{ productId: 'ecouteurs-airpulse-pro', quantity: 1 }],
      },
    });
    assert.equal(disabled.status, 503);
    assert.equal(disabled.data.code, 'JEKO_CHECKOUT_NOT_CONFIGURED');
  } finally {
    process.env.JEKO_ENABLED = oldEnabled;
  }

  const removedWaveWebhook = await fetch(`${baseUrl}/api/webhooks/wave`, { method: 'POST' });
  assert.equal(removedWaveWebhook.status, 404);
});

test('3. Commande Jèko > 50 000 FCFA : livraison toujours facturée, commande idempotente et jeton QR de suivi', async () => {
  const beforeCat = await reqJson('/api/catalog');
  const phoneProd = beforeCat.data.products.find((p) => p.id === 'smartphone-nova-x12');
  assert.ok(phoneProd);
  const initialStock = phoneProd.stock;

  // Commande de 74 900 FCFA vers Daloa Périphérie (1 500 FCFA) -> livraison facturée même > 50 000 FCFA
  const orderPayload = {
    requestId: 'req_wave_qr_test_1001',
    customerName: 'Kouassi Aya',
    customerPhone: '+225 07 08 09 10 11',
    cityZoneId: 'daloa-peripherie',
    neighborhood: 'Bribouo',
    addressDetails: 'Carrefour école',
    latitude: 6.8772,
    longitude: -6.4503,
    deliverySlot: 'matin',
    paymentMethod: 'orange',
    promoCode: 'BIENVENUE10',
    items: [{ productId: phoneProd.id, quantity: 1 }],
  };

  const created = await reqJson('/api/orders', { method: 'POST', body: orderPayload });
  assert.equal(created.status, 201);
  assert.equal(created.data.duplicate, false);
  const order = created.data.order;
  assert.match(order.reference, /^PKD-[A-Z0-9]{6}$/);
  assert.equal(order.paymentMethod, 'orange');
  assert.equal(order.paymentProvider, 'jeko');
  assert.ok(order.jekoPaymentRequestId);
  assert.match(order.jekoRedirectUrl, /^https:\/\/pay\.jeko\.africa\//);
  assert.equal(order.latitude, 6.8772);
  assert.equal(order.longitude, -6.4503);
  assert.equal(order.mapsUrl, 'https://www.google.com/maps?q=6.8772,-6.4503');
  assert.ok(order.trackingToken && order.trackingToken.length === 32, 'Jeton QR généré');

  const expectedSubtotal = phoneProd.price; // 74 900
  const expectedDiscount = Math.round(expectedSubtotal * 0.1); // 7 490
  assert.equal(order.deliveryFee, 1500, 'Aucune livraison gratuite même sur gros panier');
  assert.equal(order.total, expectedSubtotal - expectedDiscount + 1500);

  // Idempotence
  const retry = await reqJson('/api/orders', { method: 'POST', body: orderPayload });
  assert.equal(retry.status, 200);
  assert.equal(retry.data.duplicate, true);
  assert.equal(retry.data.order.reference, order.reference);

  const afterCat = await reqJson('/api/catalog');
  const updatedProd = afterCat.data.products.find((p) => p.id === phoneProd.id);
  assert.equal(updatedProd.stock, initialStock - 1);

  // Suivi direct via le jeton du Code QR (sans avoir à ressaisir le téléphone)
  const qrTrack = await reqJson('/api/orders/track', {
    method: 'POST',
    body: { reference: order.reference, token: order.trackingToken },
  });
  assert.equal(qrTrack.status, 200);
  assert.equal(qrTrack.data.order.reference, order.reference);
  assert.equal(qrTrack.data.order.status, 'pending');

  // Rejet d'un faux jeton QR et d'un faux numéro
  const badQrTrack = await reqJson('/api/orders/track', {
    method: 'POST',
    body: { reference: order.reference, token: '00000000000000000000000000000000' },
  });
  assert.equal(badQrTrack.status, 404);

  // Suivi manuel par référence + téléphone client valide
  const manualTrack = await reqJson('/api/orders/track', {
    method: 'POST',
    body: { reference: order.reference, phone: '+225 07 08 09 10 11' },
  });
  assert.equal(manualTrack.status, 200);
});

test('Échec Jèko après enregistrement : reprise avec le même requestId sans seconde décrémentation du stock', async () => {
  const catalogBefore = await reqJson('/api/catalog');
  const product = catalogBefore.data.products.find((item) => Number(item.stock) >= 2);
  assert.ok(product, 'un article en stock est disponible pour le scénario');
  const stockBefore = Number(product.stock);
  const payload = {
    requestId: 'req_jeko_provider_retry_2026',
    customerName: 'Awa Reprise',
    customerPhone: '0701010101',
    cityZoneId: 'daloa-commune',
    neighborhood: 'Lobia',
    deliverySlot: 'matin',
    paymentMethod: 'orange',
    items: [{ productId: product.id, quantity: 1 }],
  };

  failNextJekoRequest = true;
  const failed = await reqJson('/api/orders', { method: 'POST', body: payload });
  assert.equal(failed.status, 502);
  assert.equal(failed.data.code, 'JEKO_PAYMENT_REQUEST_FAILED');

  // La commande et sa décrémentation stock ont été conservées. Le même
  // requestId permet une reprise idempotente au lieu de créer une autre commande.
  const retry = await reqJson('/api/orders', { method: 'POST', body: payload });
  assert.equal(retry.status, 200);
  assert.equal(retry.data.duplicate, true);
  assert.ok(retry.data.jekoCheckoutUrl);
  const catalogAfter = await reqJson('/api/catalog');
  const productAfter = catalogAfter.data.products.find((item) => item.id === product.id);
  assert.equal(Number(productAfter.stock), stockBefore - 1);
});

test('4. Admin, Agents révocables, Annulation avec restitution stock et Expédition Issia à 2 000 F', async () => {
  const adminLogin = await reqJson('/api/admin/login', {
    method: 'POST',
    body: { credential: process.env.ADMIN_PASSWORD },
  });
  assert.equal(adminLogin.status, 200);
  const adminToken = adminLogin.data.token;

  // Création et révocation d'agent
  const agentRes = await reqJson('/api/admin/agents', {
    method: 'POST',
    token: adminToken,
    body: { name: 'Agent Expédition Issia', phone: '0500112233' },
  });
  assert.equal(agentRes.status, 201);
  const agentCode = agentRes.data.created.plainCode;
  const agentId = agentRes.data.created.id;

  const agentLogin = await reqJson('/api/admin/login', {
    method: 'POST',
    body: { credential: agentCode },
  });
  assert.equal(agentLogin.status, 200);
  const agentToken = agentLogin.data.token;

  // RBAC : agent interdit de création produit
  const forbidden = await reqJson('/api/admin/products', {
    method: 'POST',
    token: agentToken,
    body: { name: 'Interdit', category: 'high-tech', price: 5000, stock: 5 },
  });
  assert.equal(forbidden.status, 403);

  await reqJson(`/api/admin/agents/${agentId}`, { method: 'DELETE', token: adminToken });
  const afterRevoke = await reqJson('/api/admin/overview', { token: agentToken });
  assert.equal(afterRevoke.status, 401);

  // Commande Expédition Issia (2 000 F) puis livraison -> non annulable
  const o2 = await reqJson('/api/orders', {
    method: 'POST',
    body: {
      requestId: 'req_issia_wave_2002',
      customerName: 'Bamba Moussa',
      customerPhone: '0504030201',
      cityZoneId: 'expedition-issia',
      neighborhood: 'Issia Gare',
      deliverySlot: 'soir',
      paymentMethod: 'orange',
      items: [{ productId: 'ecouteurs-airpulse-pro', quantity: 1 }],
    },
  });
  assert.equal(o2.status, 201);
  assert.equal(o2.data.order.deliveryFee, 2000);
  const ref2 = o2.data.order.reference;

  await reqJson(`/api/admin/orders/${ref2}/status`, {
    method: 'PATCH',
    token: adminToken,
    body: { status: 'delivered' },
  });

  const cancelDelivered = await reqJson(`/api/admin/orders/${ref2}/status`, {
    method: 'PATCH',
    token: adminToken,
    body: { status: 'cancelled' },
  });
  assert.equal(cancelDelivered.status, 409);
});

test('5. Upload photo binaire sécurisé : rejette un faux fichier et accepte un vrai PNG', async () => {
  const adminLogin = await reqJson('/api/admin/login', {
    method: 'POST',
    body: { credential: process.env.ADMIN_PASSWORD },
  });
  const token = adminLogin.data.token;

  const fakeRes = await fetch(`${baseUrl}/api/admin/products/ecouteurs-airpulse-pro/photo`, {
    method: 'PUT',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'image/png' },
    body: Buffer.from('<svg onload="alert(1)"></svg>'),
  });
  assert.equal(fakeRes.status, 400);

  const minimalPng = Buffer.from(
    '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082',
    'hex'
  );
  const okRes = await fetch(`${baseUrl}/api/admin/products/ecouteurs-airpulse-pro/photo`, {
    method: 'PUT',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'image/png' },
    body: minimalPng,
  });
  assert.equal(okRes.status, 200);
  for (const slot of [2, 3]) {
    const upload = await fetch(`${baseUrl}/api/admin/products/ecouteurs-airpulse-pro/photo?slot=${slot}`, {
      method: 'PUT', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'image/png' }, body: minimalPng,
    });
    assert.equal(upload.status, 200);
    const photo = await fetch(`${baseUrl}/api/products/ecouteurs-airpulse-pro/photo?slot=${slot}`);
    assert.equal(photo.status, 200);
    assert.deepEqual(Buffer.from(await photo.arrayBuffer()), minimalPng);
  }
  const cat = await reqJson('/api/catalog');
  const product = cat.data.products.find((p) => p.id === 'ecouteurs-airpulse-pro');
  assert.equal(product.galleryUrls.length, 3);
  assert.deepEqual(product.photoSlots, [true, true, true]);
  const invalid = await fetch(`${baseUrl}/api/admin/products/ecouteurs-airpulse-pro/photo?slot=4`, {
    method: 'PUT', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'image/png' }, body: minimalPng,
  });
  assert.equal(invalid.status, 400);
  const removed = await reqJson('/api/admin/products/ecouteurs-airpulse-pro/photo?slot=2', { method: 'DELETE', token });
  assert.equal(removed.status, 200);
  assert.deepEqual(removed.data.product.photoSlots, [true, false, true]);
});

test('6. Webhook Jèko : rejette une fausse signature et confirme seulement la transaction correspondante', async () => {
  const created = await reqJson('/api/orders', {
    method: 'POST',
    body: {
      requestId: 'req_jeko_webhook_001', customerName: 'Awa Bamba', customerPhone: '0709112233',
      cityZoneId: 'daloa-commune', neighborhood: 'Tazibouo', deliverySlot: 'matin', paymentMethod: 'wave',
      items: [{ productId: 'bouilloire-inox-2l', quantity: 1 }],
    },
  });
  assert.equal(created.status, 201);
  assert.equal(created.data.order.status, 'pending');

  const payload = {
    id: 'jeko-transaction-auto-1',
    amount: { amount: created.data.order.total * 100, currency: 'XOF' },
    status: 'success',
    paymentMethod: 'wave',
    transactionType: 'payment',
    storeId: process.env.JEKO_STORE_ID,
    transactionDetails: { id: created.data.order.jekoPaymentRequestId, reference: created.data.order.reference },
  };
  const payloadStr = JSON.stringify(payload);
  const badRes = await fetch(`${baseUrl}/api/webhooks/jeko`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'Jeko-Event': 'TRANSACTION_COMPLETED', 'Jeko-Signature': 'deadbeef' }, body: payloadStr,
  });
  assert.equal(badRes.status, 401);

  const signature = crypto.createHmac('sha256', process.env.JEKO_WEBHOOK_SECRET).update(payloadStr).digest('hex');
  const goodRes = await fetch(`${baseUrl}/api/webhooks/jeko`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'Jeko-Event': 'TRANSACTION_COMPLETED', 'Jeko-Signature': signature }, body: payloadStr,
  });
  assert.equal(goodRes.status, 200);
  assert.equal((await goodRes.json()).newlyConfirmed, true);

  const tracked = await reqJson('/api/orders/track', {
    method: 'POST', body: { reference: created.data.order.reference, token: created.data.order.trackingToken },
  });
  assert.equal(tracked.status, 200);
  assert.equal(tracked.data.order.status, 'preparing');
  assert.equal(tracked.data.order.jekoTransactionId, 'jeko-transaction-auto-1');
});

test('7. Checkout Jèko : le paiement est associé au Store ID et à la commande, WhatsApp reste distinct', async () => {
  const cat = await reqJson('/api/catalog');
  assert.equal(cat.status, 200);
  assert.equal(cat.data.settings.whatsappNumber, '2250501303343');
  assert.deepEqual(cat.data.paymentMethods.map((method) => method.id), ['wave', 'orange', 'mtn', 'moov', 'djamo']);
  assert.equal(cat.data.paymentMethods.find((method) => method.id === 'wave')?.label, 'Wave (Jèko)');

  const smartFrigo = cat.data.products.find((p) => p.id === 'smart-frigo-4-portes-inverter-inox');
  const smartFoutou = cat.data.products.find((p) => p.id === 'smart-broyeur-foutou-stpe-792');
  const smartMicro = cat.data.products.find((p) => p.id === 'smart-micro-ondes-25l-stmw-25wg');
  assert.ok(smartFrigo && smartFoutou && smartMicro, 'Catalogue SMART TECHNOLOGY disponible');

  const adminLogin = await reqJson('/api/admin/login', { method: 'POST', body: { credential: process.env.ADMIN_PASSWORD } });
  const adminToken = adminLogin.data.token;
  const updatedRes = await reqJson(`/api/admin/products/${smartMicro.id}`, {
    method: 'PUT', token: adminToken,
    body: {
      name: smartMicro.name, category: smartMicro.category, price: 43500, compareAtPrice: 65000,
      stock: 12, badge: smartMicro.badge, featured: true, active: true,
      shortDescription: smartMicro.shortDescription, description: smartMicro.description, specs: smartMicro.specs,
    },
  });
  assert.equal(updatedRes.status, 200);
  assert.equal(updatedRes.data.product.price, 43500);

  const created = await reqJson('/api/orders', {
    method: 'POST',
    body: {
      requestId: 'req_jeko_smart_01', customerName: 'Koné Mariam', customerPhone: '0744556677',
      cityZoneId: 'daloa-commune', neighborhood: 'Commerce', deliverySlot: 'apres-midi', paymentMethod: 'orange',
      items: [{ productId: smartFoutou.id, quantity: 1 }],
    },
  });
  assert.equal(created.status, 201);
  assert.equal(created.data.order.paymentProvider, 'jeko');

  const eventPayload = JSON.stringify({
    id: 'jeko-smart-transaction-01',
    amount: { amount: created.data.order.total * 100, currency: 'XOF' },
    status: 'success', paymentMethod: 'orange', transactionType: 'payment', storeId: process.env.JEKO_STORE_ID,
    transactionDetails: { id: created.data.order.jekoPaymentRequestId, reference: created.data.order.reference },
  });
  const signature = crypto.createHmac('sha256', process.env.JEKO_WEBHOOK_SECRET).update(eventPayload).digest('hex');
  const invalidStorePayload = JSON.stringify({ ...JSON.parse(eventPayload), storeId: 'another-store' });
  const invalidStoreSignature = crypto.createHmac('sha256', process.env.JEKO_WEBHOOK_SECRET).update(invalidStorePayload).digest('hex');
  const rejected = await fetch(`${baseUrl}/api/webhooks/jeko`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'Jeko-Event': 'TRANSACTION_COMPLETED', 'Jeko-Signature': invalidStoreSignature }, body: invalidStorePayload,
  });
  assert.equal(rejected.status, 200);
  assert.equal((await rejected.json()).ignored, true, 'Un autre Store ID ne doit pas valider la commande');

  const accepted = await fetch(`${baseUrl}/api/webhooks/jeko`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'Jeko-Event': 'TRANSACTION_COMPLETED', 'Jeko-Signature': signature }, body: eventPayload,
  });
  assert.equal(accepted.status, 200);
  const tracked = await reqJson('/api/orders/track', {
    method: 'POST', body: { reference: created.data.order.reference, token: created.data.order.trackingToken },
  });
  assert.equal(tracked.status, 200);
  assert.equal(tracked.data.order.status, 'preparing');
  assert.equal(tracked.data.order.paymentProvider, 'jeko');
  assert.equal(tracked.data.order.jekoTransactionId, 'jeko-smart-transaction-01');
});

test('8. Produits lourds (lave-linge, gazinières, frigos & nouveaux produits) : 2 500 F dans Daloa et 5 000 F hors Daloa', async () => {
  const cat = await reqJson('/api/catalog');
  assert.equal(cat.status, 200);

  const laveLinge = cat.data.products.find((p) => p.id === 'smart-lave-linge-10kg-stml-108m');
  const gaziniere = cat.data.products.find((p) => p.id === 'smart-cuisiniere-gaz-5-feux-inox');
  const frigo = cat.data.products.find((p) => p.id === 'smart-frigo-combine-2-portes-led');
  const ferSec = cat.data.products.find((p) => p.id === 'smart-fer-sec-stpfr-5103');

  assert.equal(laveLinge.isHeavy, true, 'Lave-linge détecté comme produit lourd');
  assert.equal(gaziniere.isHeavy, true, 'Gazinière détectée comme produit lourd');
  assert.equal(frigo.isHeavy, true, 'Réfrigérateur détecté comme produit lourd');
  assert.equal(ferSec.isHeavy, false, 'Fer à repasser reste un colis standard');

  // 1) Lave-linge livré dans Daloa Commune -> 2 500 FCFA (au lieu de 1 000 FCFA)
  const orderDaloa = await reqJson('/api/orders', {
    method: 'POST',
    body: {
      requestId: 'req_heavy_daloa_01',
      customerName: 'Bamba Souleymane',
      customerPhone: '0708091011',
      cityZoneId: 'daloa-commune',
      neighborhood: 'Tazibouo',
      deliverySlot: 'matin',
      paymentMethod: 'orange',
      items: [{ productId: laveLinge.id, quantity: 1 }],
    },
  });
  assert.equal(orderDaloa.status, 201);
  assert.equal(orderDaloa.data.order.deliveryFee, 2500);
  assert.equal(orderDaloa.data.order.total, laveLinge.price + 2500);

  // 2) Gazinière livrée en Périphérie de Daloa -> 2 500 FCFA (au lieu de 1 500 FCFA)
  const orderPeripherie = await reqJson('/api/orders', {
    method: 'POST',
    body: {
      requestId: 'req_heavy_periph_01',
      customerName: 'Kouadio Aya',
      customerPhone: '0504030201',
      cityZoneId: 'daloa-peripherie',
      neighborhood: 'Bribouo',
      deliverySlot: 'apres-midi',
      paymentMethod: 'orange',
      items: [{ productId: gaziniere.id, quantity: 1 }],
    },
  });
  assert.equal(orderPeripherie.status, 201);
  assert.equal(orderPeripherie.data.order.deliveryFee, 2500);

  // 3) Gazinière expédiée hors de Daloa (Issia) -> 5 000 FCFA (au lieu de 2 000 FCFA)
  const orderExpedition = await reqJson('/api/orders', {
    method: 'POST',
    body: {
      requestId: 'req_heavy_issia_01',
      customerName: 'Yao Koffi',
      customerPhone: '0102030405',
      cityZoneId: 'expedition-issia',
      neighborhood: 'Quartier Commerce Issia',
      deliverySlot: 'matin',
      paymentMethod: 'orange',
      items: [{ productId: gaziniere.id, quantity: 1 }],
    },
  });
  assert.equal(orderExpedition.status, 201);
  assert.equal(orderExpedition.data.order.deliveryFee, 5000);
  assert.equal(orderExpedition.data.order.total, gaziniere.price + 5000);

  // 4) Nouveau produit lourd ajouté plus tard par l'administrateur dans /gestion
  const adminLogin = await reqJson('/api/admin/login', {
    method: 'POST',
    body: { credential: process.env.ADMIN_PASSWORD },
  });
  const newProdRes = await reqJson('/api/admin/products', {
    method: 'POST',
    token: adminLogin.data.token,
    body: {
      name: 'Congélateur Horizontal Coffre SMART TECHNOLOGY 300L',
      category: 'maison', // Même classé dans 'maison', son nom "Congélateur" ou isHeavy le rend lourd automatiquement !
      price: 175000,
      stock: 4,
      badge: 'Nouveau',
      featured: true,
      active: true,
    },
  });
  assert.equal(newProdRes.status, 201);
  assert.equal(newProdRes.data.product.isHeavy, true, 'Nouveau congélateur auto-détecté lourd');

  const orderFutureHeavy = await reqJson('/api/orders', {
    method: 'POST',
    body: {
      requestId: 'req_heavy_vavoua_future_01',
      customerName: 'Traoré Moussa',
      customerPhone: '0799887766',
      cityZoneId: 'expedition-vavoua',
      neighborhood: 'Centre Vavoua',
      deliverySlot: 'soir',
      paymentMethod: 'orange',
      items: [{ productId: newProdRes.data.product.id, quantity: 1 }],
    },
  });
  assert.equal(orderFutureHeavy.status, 201);
  assert.equal(orderFutureHeavy.data.order.deliveryFee, 5000);
});

test('9. Rayon dédié Motos & Tricycles Cargo (16 modèles officiels, prix FCFA exacts & livraison lourde 2 500 F / 5 000 F)', async () => {
  const cat = await reqJson('/api/catalog');
  assert.equal(cat.status, 200);

  const motosCategory = cat.data.categories.find((c) => c.id === 'motos-tricycles');
  assert.ok(motosCategory, 'La catégorie dédiée motos-tricycles est présente');

  const expectedMotos = [
    ['moto-apsonic-125-30', 550000],
    ['moto-sania-125-8', 550000],
    ['moto-ktm', 400000],
    ['moto-apsonic-x1', 400000],
    ['moto-haojue-150', 870000],
    ['moto-haojue-dk', 870000],
    ['moto-haojue-dame', 600000],
    ['moto-tvs-rock-z', 770000],
    ['moto-apsonic-apache', 1200000],
    ['moto-apsonic-200-cross', 720000],
    ['moto-apsonic-200-27', 750000],
    ['moto-apsonic-125-8', 500000],
    ['moto-apsonic-125-12', 500000],
    ['moto-royal-cross', 900000],
    ['moto-apsonic-tricycle-200-cargo', 1400000],
    ['moto-apsonic-tricycle-150-175', 1250000],
  ];

  for (const [id, expectedPrice] of expectedMotos) {
    const prod = cat.data.products.find((p) => p.id === id);
    assert.ok(prod, `Produit ${id} présent dans le catalogue`);
    assert.equal(prod.category, 'motos-tricycles');
    assert.equal(prod.price, expectedPrice, `Prix exact pour ${id}`);
    assert.equal(prod.isHeavy, true, `${id} est marqué produit lourd`);
  }

  // Commande d'une moto Apsonic 125-30 à Daloa Commune -> livraison produit lourd 2 500 FCFA
  const motoOrderDaloa = await reqJson('/api/orders', {
    method: 'POST',
    body: {
      requestId: 'req_moto_daloa_01',
      customerName: 'Bamba Seydou',
      customerPhone: '0708091011',
      cityZoneId: 'daloa-commune',
      neighborhood: 'Tazibouo',
      deliverySlot: 'matin',
      paymentMethod: 'orange',
      items: [{ productId: 'moto-apsonic-125-30', quantity: 1 }],
    },
  });
  assert.equal(motoOrderDaloa.status, 201);
  assert.equal(motoOrderDaloa.data.order.deliveryFee, 2500);
  assert.equal(motoOrderDaloa.data.order.total, 552500);
});

test('Rayon Jouets & Enfants : 14 produits identifiés avec marges conformes (<= 2 000 FCFA) et livraison standard', async () => {
  const cat = await reqJson('/api/catalog');
  assert.equal(cat.status, 200);

  const jouetsCategory = cat.data.categories.find((c) => c.id === 'jouets-enfants');
  assert.ok(jouetsCategory, 'La catégorie dédiée jouets-enfants est présente');

  const expectedJouets = [
    ['jouet-coloriage-38en1-stitch', 4700, 5200],
    ['jouet-perles-heishi-sentosphere', 10750, 11750],
    ['jouet-dinette-the-metal-fruits', 7500, 8000],
    ['jouet-dinette-the-metal-pois-rouges', 10800, 11800],
    ['jouet-cuisine-inox-simulation-set', 14500, 16000],
    ['jouet-uno-spin-roue', 6500, 7000],
    ['jouet-jeu-eau-manette-superheros', 3200, 3500],
    ['jouet-pistolet-eau-electrique-270ml', 12750, 13750],
    ['jouet-voiture-f1-rc-spray-champion', 9900, 10900],
    ['jouet-pistolet-eau-electrique-680ml-led', 19500, 21000],
    ['jouet-cogo-5818-moto-600pcs', 20500, 22500],
    ['jouet-forange-moto-helico-2en1', 14900, 16400],
    ['jouet-caisse-disney-princess-legumes', 16500, 18000],
    ['jouet-caisse-playhouse-burger-panier', 16900, 18400],
  ];

  for (const [id, basePrice, expectedSellPrice] of expectedJouets) {
    const prod = cat.data.products.find((p) => p.id === id);
    assert.ok(prod, `Jouet ${id} présent dans le catalogue`);
    assert.equal(prod.category, 'jouets-enfants');
    assert.equal(prod.price, expectedSellPrice, `Prix Pèrôkadô exact pour ${id}`);
    const margin = prod.price - basePrice;
    assert.ok(margin >= 200 && margin <= 2000, `Marge ${margin} FCFA comprise entre 200 F et 2 000 F max`);
    assert.equal(prod.isHeavy, false, `${id} est en colis standard (non lourd)`);
  }

  // Commande d'un jouet COGO 5818 Moto à Daloa Commune -> livraison standard 1 000 FCFA (et non 2 500 F !)
  const toyOrder = await reqJson('/api/orders', {
    method: 'POST',
    body: {
      requestId: 'req_toy_daloa_01',
      customerName: 'Koffi Aya',
      customerPhone: '0504030201',
      cityZoneId: 'daloa-commune',
      neighborhood: 'Lobia',
      deliverySlot: 'apres-midi',
      paymentMethod: 'orange',
      items: [{ productId: 'jouet-cogo-5818-moto-600pcs', quantity: 1 }],
    },
  });
  assert.equal(toyOrder.status, 201);
  assert.equal(toyOrder.data.order.deliveryFee, 1000);
  assert.equal(toyOrder.data.order.total, 23500);
});



test('10. Arrivage Nov. 2026 : Quincaillerie INGCO/FRENCIA (27), Nouveautés SMART & Mobilier (11), prix exacts et livraison lourde/standard', async () => {
  const cat = await reqJson('/api/catalog');
  assert.equal(cat.status, 200);

  const quinCategory = cat.data.categories.find((c) => c.id === 'quincaillerie-btp');
  assert.ok(quinCategory, 'La catégorie dédiée quincaillerie-btp est présente');

  const expectedQuin = [
    ['frencia-wc001', 52000, true],
    ['frencia-wc045', 58000, true],
    ['frencia-wc129', 55000, true],
    ['ingco-coupe-carreaux-800mm', 76500, false],
    ['ingco-coupe-carreaux-600mm-htc04600', 31500, false],
    ['ingco-perceuse-percussion-1100w', 46500, false],
    ['ingco-cle-a-chocs-sans-fil-20v', 66500, false],
    ['ingco-rabot-electrique-1050w-pl10508', 56500, false],
    ['dingqi-rabot-electrique-500w', 39500, false],
    ['ingco-pompe-immergee-forage-dwp37062', 107000, false],
    ['ingco-pompe-immergee-forage-dwp55062', 122000, false],
    ['ingco-pompe-immergee-forage-dwp75062', 142000, false],
    ['ingco-coupe-boulons-36-hbc0836', 29000, false],
    ['ingco-coupe-boulons-24-hbc0824', 17000, false],
    ['ingco-niveau-100cm-hsl08100', 5500, false],
    ['ingco-scie-egoine-hhas08550', 4000, false],
    ['ingco-marteau-hch80816', 8500, false],
    ['ingco-metre-ruban-hsmt0810', 3500, false],
    ['ingco-truelle-hbt818', 3000, false],
    ['ingco-spatule-hput08100', 2500, false],
  ];
  for (const [id, expectedPrice, expectedHeavy] of expectedQuin) {
    const prod = cat.data.products.find((p) => p.id === id);
    assert.ok(prod, `Produit quincaillerie ${id} présent`);
    assert.equal(prod.category, 'quincaillerie-btp');
    assert.equal(prod.price, expectedPrice, `Prix exact pour ${id}`);
    assert.equal(prod.isHeavy, expectedHeavy, `isHeavy pour ${id}`);
    assert.ok(prod.imageUrl && !prod.imageUrl.includes('placeholder'), `Photo studio pour ${id}`);
  }

  const expectedNouv = [
    ['salon-angle-resine-tressee-table-basse', 'maison', 275000, true],
    ['smart-congelateur-horizontal-silver-stcc-320', 'froid', 152000, true],
    ['smart-congelateur-horizontal-vitre-stccv-313', 'froid', 165000, true],
    ['smart-fontaine-eau-3-robinets-or-stfo-br538', 'froid', 79000, true],
    ['smart-fontaine-eau-noire-stfo-599a', 'froid', 69000, true],
    ['smart-fontaine-eau-inox-stfo-by601s', 'froid', 85000, true],
    ['smart-cuisiniere-gaz-4-feux-50x50-stc5050b', 'lavage-cuisson', 86900, true],
    ['smart-google-tv-58-4k-stt5880k', 'high-tech', 215000, true],
    ['smart-google-tv-85-4k-stt8580k', 'high-tech', 665000, true],
    ['smart-home-cinema-karaoke-2000w-sthp2100e', 'high-tech', 109000, false],
    ['smart-enceinte-colonne-1000w-sthp0100e', 'high-tech', 115000, false],
  ];
  for (const [id, expectedCat, expectedPrice, expectedHeavy] of expectedNouv) {
    const prod = cat.data.products.find((p) => p.id === id);
    assert.ok(prod, `Nouveauté ${id} présente`);
    assert.equal(prod.category, expectedCat);
    assert.equal(prod.price, expectedPrice, `Prix exact pour ${id}`);
    assert.equal(prod.isHeavy, expectedHeavy, `isHeavy pour ${id}`);
  }

  const quinCount = cat.data.products.filter((p) => p.category === 'quincaillerie-btp').length;
  assert.ok(quinCount >= 27, 'Au moins 27 produits dans le rayon Quincaillerie & BTP');

  // Outil standard INGCO à Daloa Commune -> livraison standard 1 000 FCFA
  const toolOrder = await reqJson('/api/orders', {
    method: 'POST',
    body: {
      requestId: 'req_ingco_daloa_01',
      customerName: 'Nguessan Yao',
      customerPhone: '0708091011',
      cityZoneId: 'daloa-commune',
      neighborhood: 'Commerce',
      deliverySlot: 'matin',
      paymentMethod: 'orange',
      items: [{ productId: 'ingco-perceuse-percussion-1100w', quantity: 1 }],
    },
  });
  assert.equal(toolOrder.status, 201);
  assert.equal(toolOrder.data.order.deliveryFee, 1000);
  assert.equal(toolOrder.data.order.total, 47500);

  // Pack WC FRENCIA (lourd) expédié à Issia -> livraison lourde 5 000 FCFA
  const wcOrder = await reqJson('/api/orders', {
    method: 'POST',
    body: {
      requestId: 'req_wc_issia_01',
      customerName: 'Kone Fatou',
      customerPhone: '0504030201',
      cityZoneId: 'expedition-issia',
      neighborhood: 'Issia Centre',
      deliverySlot: 'apres-midi',
      paymentMethod: 'orange',
      items: [{ productId: 'frencia-wc001', quantity: 1 }],
    },
  });
  assert.equal(wcOrder.status, 201);
  assert.equal(wcOrder.data.order.deliveryFee, 5000);
  assert.equal(wcOrder.data.order.total, 57000);

  // TV 85" (lourde) à Daloa Commune -> livraison lourde 2 500 FCFA
  const tvOrder = await reqJson('/api/orders', {
    method: 'POST',
    body: {
      requestId: 'req_tv85_daloa_01',
      customerName: 'Diallo Amara',
      customerPhone: '0102030405',
      cityZoneId: 'daloa-commune',
      neighborhood: 'Kennedy',
      deliverySlot: 'soir',
      paymentMethod: 'orange',
      items: [{ productId: 'smart-google-tv-85-4k-stt8580k', quantity: 1 }],
    },
  });
  assert.equal(tvOrder.status, 201);
  assert.equal(tvOrder.data.order.deliveryFee, 2500);
  assert.equal(tvOrder.data.order.total, 667500);
});

test('11. Rayon Cuisine & Art de la table : 8 produits showroom (sucriers, soupieres, bocaux, pub), prix Pèrôkadô = étiquette + marge <= 2 000 F, livraison standard', async () => {
  const cat = await reqJson('/api/catalog');
  assert.equal(cat.status, 200);

  const maisonCategory = cat.data.categories.find((c) => c.id === 'maison');
  assert.ok(maisonCategory, 'La catégorie maison est presente');

  // [id, prix etquette showroom, prix Pèrôkadô attendu]
  const expectedCuisine = [
    ['cuisine-sucrier-inox-sus304-argente', 3000, 3500],
    ['cuisine-sucrier-inox-dore', 3000, 3500],
    ['cuisine-complet-soupiere-3-bols-bleu', 17000, 18500],
    ['cuisine-set-3-bocaux-bamboo', 10000, 11500],
    ['cuisine-bocal-syder-carre-1800ml', 4500, 5000],
    ['cuisine-pub-pasabahce-380cc-x2', 5000, 5500],
    ['cuisine-bonbonniere-verre-tresse', 3000, 3500],
    ['cuisine-presentoir-gateau-cloche', 0, 9500],
  ];
  for (const [id, labelPrice, expectedSellPrice] of expectedCuisine) {
    const prod = cat.data.products.find((p) => p.id === id);
    assert.ok(prod, `Produit cuisine ${id} present dans le catalogue`);
    assert.equal(prod.category, 'maison');
    assert.equal(prod.price, expectedSellPrice, `Prix Pèrôkadô exact pour ${id}`);
    if (labelPrice > 0) {
      const margin = prod.price - labelPrice;
      assert.ok(margin >= 200 && margin <= 2000, `Marge ${margin} FCFA conforme pour ${id}`);
    }
    assert.equal(prod.isHeavy, false, `${id} est en colis standard (non lourd)`);
    assert.ok(prod.imageUrl && prod.imageUrl.includes('/images/products/cuisine-'), `Photo studio pour ${id}`);
  }

  // Commande d'un sucrier a Daloa Commune -> livraison standard 1 000 FCFA (et non 2 500 F !)
  const sugarOrder = await reqJson('/api/orders', {
    method: 'POST',
    body: {
      requestId: 'req_sucrier_daloa_01',
      customerName: 'Kouadio Aya',
      customerPhone: '0506070809',
      cityZoneId: 'daloa-commune',
      neighborhood: 'Lobia',
      deliverySlot: 'matin',
      paymentMethod: 'orange',
      items: [{ productId: 'cuisine-sucrier-inox-dore', quantity: 1 }],
    },
  });
  assert.equal(sugarOrder.status, 201);
  assert.equal(sugarOrder.data.order.deliveryFee, 1000);
  assert.equal(sugarOrder.data.order.total, 4500);
});

test('12. Arrivage BTP Décembre 2026 : 99 fiches retravaillées Pèrôkadô (logo + prix marché ivoirien) présentes avec leurs prix exacts', async () => {
  const cat = await reqJson('/api/catalog');
  assert.equal(cat.status, 200);

  // [id, prix Pèrôkadô affiché sur la fiche retravaillée]
  const expectedBtpDec = [
    ['btp-griffe-159-cle-canon-luxe-124', 15500],
    ['btp-griffe-gf11-1021-cle-canon', 15500],
    ['btp-colonne-douche-noire-griffe-gs-g041', 45000],
    ['btp-motopompe-essence-emtop-egwp8016', 150000],
    ['btp-coffret-schneider-144-modules-lvsxt624', 389000],
    ['btp-parafoudre-schneider-acti9-40ka-a9l40601', 179000],
    ['btp-douille-b22-megalec-meg-db22n', 1500],
    ['btp-disjoncteur-schneider-4p-63a-a9f74463', 79900],
    ['btp-charniere-universelle-force-charn-uf', 3500],
    ['btp-vis-rappel-gm-30g-force', 2500],
    ['btp-tole-noire-acier-08mm-force-at8188', 32000],
    ['btp-dpn-vigi-schneider-easy9-ez9d32610', 59000],
    ['btp-souffleur-aspirateur-emtop-eabr6506', 32000],
    ['btp-chaussure-securite-emtop-esbs71sb45', 17500],
    ['btp-fiche-industrielle-megalec-5p-32a-meg-125g', 12500],
    ['btp-canon-simple-5-cles-force-cle-s5-70', 6000],
    ['btp-disjoncteur-compact-schneider-c25f6tm250', 1339000],
    ['btp-oxyde-bleu-force-25kg', 250000],
    ['btp-dpn-20a-schneider-easy9-ez9p32620', 6000],
    ['btp-tirefond-tole-8x80-bleu-force', 4500],
    ['btp-interrupteur-differentiel-megalec-4p-63a-id4p63a30ma', 55000],
    ['btp-griffe-gf11-1024-cle-canon', 15500],
    ['btp-targette-porte-force-178', 7500],
    ['btp-tirefond-tole-8x80-vert-force-ttvd', 4500],
    ['btp-disjoncteur-schneider-2p-63a-a9f74263', 25000],
    ['btp-griffe-gf11-1028-cle-canon', 15500],
    ['btp-interrupteur-differentiel-megalec-4p-40a-id4p40a30ma', 45000],
    ['btp-fiche-industrielle-megalec-3p-16a-meg-013g', 6500],
    ['btp-fiche-industrielle-megalec-5p-32a-meg-025g', 11500],
    ['btp-serrure-force-cle-s-101-1919', 9500],
    ['btp-fiche-industrielle-megalec-4p-16a-meg-114g', 6000],
    ['btp-cle-douche-griffe-162', 8500],
    ['btp-force-cle-123f-rosace-etroite', 9500],
    ['btp-disjoncteur-megalec-2p-63a-d2p63a', 15000],
    ['btp-pompe-immergee-emtop-1500w-ewppd15001', 175000],
    ['btp-tirefond-tole-8x80-rouge-force-ttrf', 4500],
    ['btp-fiche-industrielle-megalec-3p-32a-meg-023g', 8500],
    ['btp-fiche-industrielle-megalec-4p-16a-meg-014g', 7000],
    ['btp-chauffe-eau-electrique-force-50l-force-417', 85000],
    ['btp-griffe-164-cle-canon-lux-chrome', 12500],
    // Lot 4 — Midea Lighting
    ['btp-midea-spot-led-apparent-9w-mdl-spcl09w65-01', 6500],
    ['btp-midea-interrupteur-dvv-etanche-encastre-euprk22', 4500],
    ['btp-midea-spot-led-encastre-8w-4000k-mdl-dl35r08w-03', 4500],
    ['btp-midea-globe-led-24w-6500k-mdl-clr24w-03', 12000],
    ['btp-midea-projecteur-led-100w-mdl-flf100w-036', 24000],
    ['btp-midea-ampoule-led-15w-b22-mdl-bua6015w-6500-b22', 2500],
    ['btp-midea-ampoule-led-5w-b22-mdl-bua4505w-226500', 1700],
    ['btp-midea-globe-led-24w-3-couleurs-mdl-clr24w-04', 15500],
    ['btp-midea-spot-led-encastre-8w-3000k-mdl-dl35r08w-03-3000', 4500],
    ['btp-midea-projecteur-led-50w-mdl-flf50w-036', 16500],
    ['btp-midea-ampoule-led-9w-b22-mdl-bua609w-226500', 2000],
    // Lot 4 — EMTOP
    ['btp-emtop-groupe-electrogene-diesel-7kva-edgrs711-1', 1290000],
    ['btp-emtop-pompe-immergee-1100w-ewppd11001', 140000],
    ['btp-emtop-bottes-securite-44-erbtls1p44', 22000],
    ['btp-emtop-surpresseur-1500w-ewppj15001', 132000],
    ['btp-emtop-pinces-isolees-3-pcs-epls0331', 16500],
    ['btp-emtop-compacteur-plaque-reversible-160kg-epct091612', 1550000],
    ['btp-emtop-chaussure-securite-kaki-44-esbs32sb44', 19500],
    ['btp-emtop-bottes-securite-45-erbtls1p45', 22000],
    // Lot 5 — Legrand
    ['btp-legrand-bouton-poussoir-gris-plexo-069820l', 14500],
    ['btp-legrand-prise-2pt-blanc-urbano-ub3111wh', 6500],
    ['btp-legrand-coffret-36-modules-encastre-137017', 24900],
    ['btp-legrand-interrupteur-horaire-analogique-412790', 82000],
    ['btp-legrand-interrupteur-dvv-blanc-urbano-ub2220wh', 7500],
    ['btp-legrand-griffe-standard-plexo-84900', 6500],
    ['btp-legrand-interrupteur-svv-blanc-urbano-ub2210wh', 5500],
    ['btp-legrand-prise-2pt-blanc-mosaic-278111l', 6900],
    ['btp-legrand-parafoudre-4p-t2-20ka-410323', 55000],
    ['btp-legrand-dpn-16a-rx3-419949', 4500],
    ['btp-legrand-detecteur-mouvement-encastre-48941', 75900],
    ['btp-legrand-prise-tv-blanc-niloe-np4102wh', 7900],
    ['btp-legrand-collier-embase-31900', 600],
    ['btp-legrand-dpn-10a-rx3-419947', 4500],
    ['btp-legrand-interrupteur-differentiel-4p-25a-300ma-411664', 115000],
    ['btp-legrand-prise-2pt-gris-etanche-069831l', 16900],
    // Lot 5 — Midea Lighting
    ['btp-midea-spot-led-encastre-12w-3000k-mdl-dl40r12w-033k', 6500],
    ['btp-midea-ruban-led-rgb-50m-mdl-std8w-05', 50000],
    ['btp-midea-reglette-led-120m-45w-mdl-bll1245w', 8500],
    ['btp-midea-ampoule-led-5w-e27-6500k-mdl-bua4505w', 1700],
    // Lot 6 — Legrand (appareillage modulaire 63 A) et Midea Lighting
    ['btp-legrand-disjoncteur-tx3-2p-63a-403612', 24000],
    ['btp-legrand-peigne-raccordement-hx3-404926', 4500],
    ['btp-midea-projecteur-led-200w-mdl-flf200w-03', 52000],
    ['btp-legrand-interrupteur-differentiel-2p-63a-30ma-411506', 79000],
    ['btp-legrand-disjoncteur-rx3-4p-63a-419747', 89000],
    // Lot 7 — Legrand (différentiels, parafoudre, coffret, appareillage) et Midea
    ['btp-legrand-interrupteur-differentiel-2p-25a-300ma-dx3-411524', 79000],
    ['btp-legrand-interrupteur-differentiel-2p-40a-30ma-rx3-402025', 37500],
    ['btp-legrand-interrupteur-differentiel-4p-40a-30ma-rx3-402063', 69000],
    ['btp-legrand-interrupteur-differentiel-2p-63a-30ma-rx3-402026', 229000],
    ['btp-legrand-parafoudre-2p-t2-20ka-410321', 45000],
    ['btp-legrand-coffret-48-modules-encastre-135014', 79000],
    ['btp-legrand-sonnerie-2-tons-41651', 24500],
    ['btp-legrand-sonnette-niloe-20a-764519', 17500],
    ['btp-legrand-telerupteur-cx3-1p-16a-412408', 21500],
    ['btp-legrand-prise-rj45-cat6-ftp-mosaic-76562', 25000],
    ['btp-legrand-prise-tv-urbano-ub4112wh', 6900],
    ['btp-midea-ruban-led-12w-50m-6500k-mdl-std12w-02-6500', 55000],
    ['btp-midea-spot-led-18w-apparent-blanc-6500k-mdl-dlm60r18w-03', 10500],
    ['btp-midea-ampoule-led-9w-e27-6500k-mdl-bua6009w', 2500],
    ['btp-midea-bouton-poussoir-gris-neon-ip55-euprdb-n', 3500],
  ];
  // Les 4 chaussures/bottes de sécurité EMTOP vivent dans le rayon Chaussures.
  const chaussuresBtp = new Set([
    'btp-chaussure-securite-emtop-esbs71sb45',
    'btp-emtop-bottes-securite-44-erbtls1p44',
    'btp-emtop-chaussure-securite-kaki-44-esbs32sb44',
    'btp-emtop-bottes-securite-45-erbtls1p45',
  ]);
  for (const [id, expectedPrice] of expectedBtpDec) {
    const prod = cat.data.products.find((p) => p.id === id);
    assert.ok(prod, `Produit BTP déc. 2026 ${id} présent dans le catalogue`);
    assert.equal(prod.category, chaussuresBtp.has(id) ? 'chaussures' : 'quincaillerie-btp', id);
    assert.equal(prod.price, expectedPrice, `Prix Pèrôkadô exact pour ${id}`);
    assert.ok(prod.compareAtPrice >= prod.price, `Prix barré cohérent pour ${id}`);
    assert.equal(
      prod.imageUrl,
      `/images/products/${id}.jpg`,
      `Visuel retravaillé Pèrôkadô pour ${id}`
    );
  }

  // Les 2 serrures FORCE CLE-123F / CLE-134F doivent rester identifiables sans
  // ambiguite : ids, slugs, badges et visuels distincts (rosace etroite vs plaque longue).
  const lock123 = cat.data.products.find((p) => p.id === 'btp-force-cle-123f-rosace-etroite');
  const lock134 = cat.data.products.find((p) => p.id === 'btp-force-cle-134f-plaque-longue');
  assert.ok(lock123 && lock134, 'Les 2 serrures FORCE sont presentes');
  assert.notEqual(lock123.id, lock134.id);
  assert.notEqual(lock123.slug, lock134.slug);
  assert.notEqual(lock123.imageUrl, lock134.imageUrl);
  assert.match(lock123.name, /123F/);
  assert.match(lock134.name, /134F/);
  assert.match(lock123.name, /Rosace Étroite/i);
  assert.match(lock134.name, /Plaque Longue/i);
  assert.equal(lock123.badge, 'Rosace étroite');
  assert.equal(lock134.badge, 'Plaque longue');
  assert.ok(
    lock123.specs.some((s) => /134F/.test(s)),
    'La 123F cite la 134F pour eviter la confusion'
  );
  assert.ok(
    lock134.specs.some((s) => /123F/.test(s)),
    'La 134F cite la 123F pour eviter la confusion'
  );
  // Aucun vestige des anciens ids ambigus
  for (const gone of ['btp-serrure-force-cle-123f', 'btp-serrure-force-cle-134f']) {
    assert.equal(
      cat.data.products.some((p) => p.id === gone),
      false,
      `Ancien id ambigu ${gone} supprime`
    );
  }

  // Lot 5 : les paires quasi identiques doivent rester distinguables sans ambiguite
  // (DPN 10 A / 16 A, Urbano SVV / DVV, Plexo prise / poussoir, ampoule E27 / B22).
  const find = (id) => cat.data.products.find((p) => p.id === id);

  const dpn10 = find('btp-legrand-dpn-10a-rx3-419947');
  const dpn16 = find('btp-legrand-dpn-16a-rx3-419949');
  assert.ok(dpn10 && dpn16, 'Les 2 DPN RX3 sont presents');
  assert.notEqual(dpn10.slug, dpn16.slug);
  assert.notEqual(dpn10.imageUrl, dpn16.imageUrl);
  assert.match(dpn10.badge, /C10/);
  assert.match(dpn16.badge, /C16/);
  assert.match(dpn10.name, /10 A/);
  assert.match(dpn16.name, /16 A/);
  assert.ok(dpn10.specs.some((s) => /419949/.test(s)), 'Le DPN 10 A renvoie au 16 A');
  assert.ok(dpn16.specs.some((s) => /419947/.test(s)), 'Le DPN 16 A renvoie au 10 A');

  const svv = find('btp-legrand-interrupteur-svv-blanc-urbano-ub2210wh');
  const dvv = find('btp-legrand-interrupteur-dvv-blanc-urbano-ub2220wh');
  assert.ok(svv && dvv, 'Les 2 interrupteurs Urbano sont presents');
  assert.notEqual(svv.imageUrl, dvv.imageUrl);
  assert.match(svv.badge, /^SIMPLE/i);
  assert.match(dvv.badge, /^DOUBLE/i);
  assert.ok(svv.specs.some((s) => /UB2220WH/.test(s)), 'Le SVV renvoie au DVV');
  assert.ok(dvv.specs.some((s) => /UB2210WH/.test(s)), 'Le DVV renvoie au SVV');

  const plexoPrise = find('btp-legrand-prise-2pt-gris-etanche-069831l');
  const plexoPoussoir = find('btp-legrand-bouton-poussoir-gris-plexo-069820l');
  assert.ok(plexoPrise && plexoPoussoir, 'Les 2 appareils Plexo gris sont presents');
  assert.notEqual(plexoPrise.imageUrl, plexoPoussoir.imageUrl);
  assert.match(plexoPrise.badge, /^Prise/i);
  assert.match(plexoPoussoir.badge, /^Poussoir/i);
  assert.ok(plexoPrise.specs.some((s) => /069820L/.test(s)), 'La prise cite le poussoir');
  assert.ok(plexoPoussoir.specs.some((s) => /069831L/.test(s)), 'Le poussoir cite la prise');

  const bulbE27 = find('btp-midea-ampoule-led-5w-e27-6500k-mdl-bua4505w');
  const bulbB22 = find('btp-midea-ampoule-led-5w-b22-mdl-bua4505w-226500');
  assert.ok(bulbE27 && bulbB22, 'Les 2 ampoules 5 W Midea sont presentes');
  assert.notEqual(bulbE27.imageUrl, bulbB22.imageUrl);
  assert.match(bulbE27.badge, /E27/);
  assert.match(bulbB22.badge, /B22/);
  assert.match(bulbE27.name, /E27/);
  assert.match(bulbB22.name, /B22/);
  assert.ok(bulbE27.specs.some((s) => /B22/.test(s)), 'L’ampoule E27 renvoie a la B22');
  assert.ok(bulbB22.specs.some((s) => /E27/.test(s)), 'L’ampoule B22 renvoie a la E27');

  // Lot 6 : les trois disjoncteurs 63 A et les deux appareils differentiels
  // doivent rester impossibles a confondre (2P TX3 / 4P RX3 / ID 2P / ID 4P).
  const tx3 = find('btp-legrand-disjoncteur-tx3-2p-63a-403612');
  const rx4 = find('btp-legrand-disjoncteur-rx3-4p-63a-419747');
  const id2 = find('btp-legrand-interrupteur-differentiel-2p-63a-30ma-411506');
  const id4 = find('btp-legrand-interrupteur-differentiel-4p-25a-300ma-411664');
  assert.ok(tx3 && rx4 && id2 && id4, 'Les 4 appareils 63 A du lot 6 sont presents');
  assert.notEqual(tx3.imageUrl, rx4.imageUrl);
  assert.notEqual(id2.imageUrl, id4.imageUrl);
  assert.match(tx3.badge, /2P/);
  assert.match(rx4.badge, /4P/);
  assert.match(id2.badge, /2P 63 A 30 mA/);
  assert.match(id2.name, /2P 63 A 30 mA/);
  assert.match(tx3.name, /2P 63 A/);
  assert.match(rx4.name, /4P 63 A/);
  assert.ok(tx3.specs.some((s) => /419747/.test(s)), 'Le TX3 2P renvoie au RX3 4P');
  assert.ok(rx4.specs.some((s) => /403612/.test(s)), 'Le RX3 4P renvoie au TX3 2P');
  assert.ok(id2.specs.some((s) => /411664/.test(s)), 'L’ID 2P 63 A renvoie a l’ID 4P 25 A');
  assert.ok(tx3.specs.some((s) => /419949/.test(s)), 'Le TX3 2P renvoie aux DPN 16 A');

  // Lot 6 : les trois projecteurs Midea se distinguent par puissance et temperature.
  const flf200 = find('btp-midea-projecteur-led-200w-mdl-flf200w-03');
  const flf100 = find('btp-midea-projecteur-led-100w-mdl-flf100w-036');
  const flf50 = find('btp-midea-projecteur-led-50w-mdl-flf50w-036');
  assert.ok(flf200 && flf100 && flf50, 'Les 3 projecteurs Midea sont presents');
  assert.notEqual(flf200.imageUrl, flf100.imageUrl);
  assert.notEqual(flf100.imageUrl, flf50.imageUrl);
  assert.match(flf200.badge, /200 W/);
  assert.match(flf100.badge, /100 W/);
  assert.match(flf50.badge, /50 W/);
  assert.ok(flf200.specs.some((s) => /FLF100W/.test(s)), 'Le 200 W cite le 100 W');
  assert.ok(flf200.specs.some((s) => /3000 K/.test(s)), 'Le 200 W est bien en 3000 K');

  // Lot 7 : les quatre interrupteurs differentiels doivente rester distincts
  // (2P 25 A 300 mA / 2P 40 A 30 mA / 4P 40 A 30 mA / 2P 63 A 30 mA).
  const id25 = find('btp-legrand-interrupteur-differentiel-2p-25a-300ma-dx3-411524');
  const id40_2p = find('btp-legrand-interrupteur-differentiel-2p-40a-30ma-rx3-402025');
  const id40_4p = find('btp-legrand-interrupteur-differentiel-4p-40a-30ma-rx3-402063');
  const id63 = find('btp-legrand-interrupteur-differentiel-2p-63a-30ma-rx3-402026');
  const ids7 = [id25, id40_2p, id40_4p, id63];
  assert.ok(ids7.every(Boolean), 'Les 4 interrupteurs differentiels du lot 7 sont presents');
  assert.equal(new Set(ids7.map((p) => p.imageUrl)).size, 4, '4 visuels distincts pour les 4 ID');
  assert.match(id25.badge, /25 A 300 mA/);
  assert.match(id40_2p.badge, /2P 40 A 30 mA/);
  assert.match(id40_4p.badge, /4P 40 A 30 mA/);
  assert.match(id63.badge, /2P 63 A 30 mA/);
  assert.ok(id25.specs.some((s) => /411506/.test(s)), 'L’ID 25 A renvoie au DX3 63 A');
  assert.ok(id40_2p.specs.some((s) => /402063/.test(s)), 'L’ID 2P 40 A renvoie au 4P 40 A');
  assert.ok(id40_4p.specs.some((s) => /402025/.test(s)), 'L’ID 4P 40 A renvoie au 2P 40 A');
  assert.ok(id63.specs.some((s) => /411506/.test(s)), 'Le RX3 63 A renvoie au DX3 63 A');

  // Lot 7 : parafoudres (2P vs 4P) et coffrets (48 vs 36 modules) explicites.
  const spd2 = find('btp-legrand-parafoudre-2p-t2-20ka-410321');
  const spd4 = find('btp-legrand-parafoudre-4p-t2-20ka-410323');
  assert.ok(spd2 && spd4, 'Les 2 parafoudres Legrand sont presents');
  assert.notEqual(spd2.imageUrl, spd4.imageUrl);
  assert.match(spd2.badge, /2P/);
  assert.match(spd4.badge, /4P/);
  assert.ok(spd2.specs.some((s) => /410323/.test(s)), 'Le parafoudre 2P renvoie au 4P');
  assert.ok(spd4.specs.some((s) => /410321/.test(s)), 'Le parafoudre 4P renvoie au 2P');

  const c48 = find('btp-legrand-coffret-48-modules-encastre-135014');
  const c36 = find('btp-legrand-coffret-36-modules-encastre-137017');
  assert.ok(c48 && c36, 'Les 2 coffrets Legrand sont presents');
  assert.notEqual(c48.imageUrl, c36.imageUrl);
  assert.match(c48.badge, /48 modules/);
  assert.match(c36.badge, /36 modules/);
  assert.ok(c48.specs.some((s) => /137017/.test(s)), 'Le coffret 48 renvoie au 36');
  assert.ok(c36.specs.some((s) => /135014/.test(s)), 'Le coffret 36 renvoie au 48');

  // Lot 7 : trois prises murales differentes (RJ45 / TV passage / TV Niloé).
  const rj45 = find('btp-legrand-prise-rj45-cat6-ftp-mosaic-76562');
  const tvU = find('btp-legrand-prise-tv-urbano-ub4112wh');
  const tvN = find('btp-legrand-prise-tv-blanc-niloe-np4102wh');
  assert.ok(rj45 && tvU && tvN, 'Les 3 prises murales sont presentes');
  assert.equal(new Set([rj45.imageUrl, tvU.imageUrl, tvN.imageUrl]).size, 3);
  assert.match(rj45.badge, /RJ45/);
  assert.match(tvU.badge, /TV/);
  assert.ok(rj45.specs.some((s) => /UB4112WH/.test(s)), 'La RJ45 renvoie a la prise TV');

  // Lot 7 : sonnerie murale vs sonnette Dismatic encastree (appareils tres differents).
  const carillon = find('btp-legrand-sonnerie-2-tons-41651');
  const dismatic = find('btp-legrand-sonnette-niloe-20a-764519');
  assert.ok(carillon && dismatic, 'La sonnerie et la Dismatic sont presentes');
  assert.notEqual(carillon.imageUrl, dismatic.imageUrl);
  assert.ok(carillon.specs.some((s) => /764519/.test(s)), 'La sonnerie cite la Dismatic');
  assert.ok(dismatic.specs.some((s) => /41651/.test(s)), 'La Dismatic cite la sonnerie');

  // Lot 7 : ruban 6500 K vs ruban RGB, spot apparent vs encastre, ampoule E27 vs B22.
  const rubanBlanc = find('btp-midea-ruban-led-12w-50m-6500k-mdl-std12w-02-6500');
  const rubanRgb = find('btp-midea-ruban-led-rgb-50m-mdl-std8w-05');
  assert.ok(rubanBlanc && rubanRgb, 'Les 2 rubans 50 m sont presents');
  assert.notEqual(rubanBlanc.imageUrl, rubanRgb.imageUrl);
  assert.match(rubanBlanc.badge, /6500 K/);
  assert.match(rubanRgb.badge, /RGB/);
  assert.ok(rubanBlanc.specs.some((s) => /STD8W-05/.test(s)), 'Le ruban blanc renvoie au RGB');

  const spotApp = find('btp-midea-spot-led-18w-apparent-blanc-6500k-mdl-dlm60r18w-03');
  const spotEnc = find('btp-midea-spot-led-encastre-8w-4000k-mdl-dl35r08w-03');
  assert.ok(spotApp && spotEnc, 'Spot apparent et spot encastre presents');
  assert.notEqual(spotApp.imageUrl, spotEnc.imageUrl);
  assert.ok(spotApp.specs.some((s) => /DL35R08W/.test(s)), 'Le spot apparent cite l’encastre');

  const bulb9E27 = find('btp-midea-ampoule-led-9w-e27-6500k-mdl-bua6009w');
  const bulb9B22 = find('btp-midea-ampoule-led-9w-b22-mdl-bua609w-226500');
  assert.ok(bulb9E27 && bulb9B22, 'Les 2 ampoules 9 W sont presentes');
  assert.notEqual(bulb9E27.imageUrl, bulb9B22.imageUrl);
  assert.match(bulb9E27.badge, /E27/);
  assert.match(bulb9B22.badge, /9 W/);
  assert.ok(bulb9E27.specs.some((s) => /B22/.test(s)), 'L’ampoule 9 W E27 renvoie a la B22');

  // Le peigne HX3 est le complement des appareils modulaires 63 A.
  const hx3 = find('btp-legrand-peigne-raccordement-hx3-404926');
  assert.ok(hx3, 'Le peigne HX3 404926 est present');
  assert.match(hx3.badge, /HX/);
  assert.ok(hx3.specs.some((s) => /403612|419747|411506/.test(s)), 'Le peigne cite les appareils qu’il alimente');

  // La motopompe et le disjoncteur compact restent des colis lourds (frais majorés).
  for (const heavyId of ['btp-motopompe-essence-emtop-egwp8016', 'btp-disjoncteur-compact-schneider-c25f6tm250']) {
    const prod = cat.data.products.find((p) => p.id === heavyId);
    assert.equal(prod.isHeavy, true, `${heavyId} en livraison lourde`);
  }
});

// ==============================================================================
// 14. Checkout Jèko uniquement,
//     supplément quartier, avis réels modérés et relance panier abandonné.
// ==============================================================================
test('14. Méthodes non prises en charge refusées, quartier Zakoua majoré, avis modéré et panier abandonné', async () => {
  const baseOrder = {
    requestId: 'req_wave_14a',
    customerName: 'Yao Serge',
    customerPhone: '0744556677',
    cityZoneId: 'daloa-commune',
    neighborhood: 'Lobia',
    deliverySlot: 'apres-midi',
    paymentMethod: 'orange',
    items: [{ productId: 'bouilloire-inox-2l', quantity: 1 }],
  };

  for (const method of ['orange-money', 'mtn-momo', 'moov-money', 'especes-livraison']) {
    const result = await reqJson('/api/orders', {
      method: 'POST', body: { ...baseOrder, requestId: `req_rejected_${method}`, paymentMethod: method },
    });
    assert.equal(result.status, 400, `${method} doit être refusé`);
  }

  // Supplément quartier : Zakoua = +250 F sur le tarif commune
  const zakoua = await reqJson('/api/orders', {
    method: 'POST',
    body: {
      ...baseOrder,
      requestId: 'req_zakoua_14d',
      neighborhood: 'Zakoua',
    },
  });
  assert.equal(zakoua.status, 201, JSON.stringify(zakoua.data));
  assert.equal(zakoua.data.order.deliveryFee, 1250);

  // Avis : invisible avant modération, visible après validation admin
  const review = await reqJson('/api/reviews', {
    method: 'POST',
    body: {
      productId: 'bouilloire-inox-2l',
      authorName: 'Awa Koné',
      authorCity: 'Daloa',
      rating: 5,
      comment: 'Livrée le jour même à Lobia, très bonne qualité.',
    },
  });
  assert.equal(review.status, 201, JSON.stringify(review.data));
  assert.equal(review.data.submitted, true);

  const afterReview = await reqJson('/api/catalog');
  const prodBefore = afterReview.data.products.find((p) => p.id === 'bouilloire-inox-2l');
  assert.equal(prodBefore.reviewCount, 0, 'aucun avis publié tant qu’il n’est pas validé');

  const login = await reqJson('/api/admin/login', {
    method: 'POST',
    body: { credential: process.env.ADMIN_PASSWORD },
  });
  assert.equal(login.status, 200);
  const token = login.data.token;

  const pending = await reqJson('/api/admin/reviews', { token });
  const target = pending.data.reviews.find((r) => r.authorName === 'Awa Koné');
  assert.ok(target, 'avis en attente visible en administration');

  const approved = await reqJson(`/api/admin/reviews/${target.id}`, {
    method: 'PATCH',
    token,
    body: { status: 'approved' },
  });
  assert.equal(approved.status, 200);

  const afterApproval = await reqJson('/api/catalog');
  const prodAfter = afterApproval.data.products.find((p) => p.id === 'bouilloire-inox-2l');
  assert.equal(prodAfter.reviewCount, 1);
  assert.equal(prodAfter.rating, 5);

  // Panier abandonné : enregistré et listé côté admin
  const cart = await reqJson('/api/cart-abandonment', {
    method: 'POST',
    body: {
      customerPhone: '0788990011',
      customerName: 'Fatou',
      subtotal: 45000,
      items: [{ productId: 'bouilloire-inox-2l', name: 'Bouilloire Inox 2L', quantity: 1, lineTotal: 45000 }],
    },
  });
  assert.equal(cart.status, 200);
  assert.equal(cart.data.saved, true);

  const carts = await reqJson('/api/admin/cart-abandonments', { token });
  const found = carts.data.abandonments.find((a) => a.customerName === 'Fatou');
  assert.ok(found, 'panier abandonné listé pour la relance');
  assert.equal(found.status, 'open');

  const reminded = await reqJson(`/api/admin/cart-abandonments/${found.id}`, {
    method: 'PATCH',
    token,
    body: { status: 'reminded' },
  });
  assert.equal(reminded.status, 200);
  assert.equal(reminded.data.status, 'reminded');
});

test('Checkout Jèko intégré : création simulée, webhook signé, contrôle montant et idempotence', async () => {
  const savedEnv = Object.fromEntries(['JEKO_ENABLED', 'JEKO_API_KEY', 'JEKO_API_KEY_ID', 'JEKO_STORE_ID', 'JEKO_WEBHOOK_SECRET'].map((key) => [key, process.env[key]]));
  const originalFetch = globalThis.fetch;
  Object.assign(process.env, {
    JEKO_ENABLED: 'true',
    JEKO_API_KEY: 'test-jeko-api-key',
    JEKO_API_KEY_ID: 'test-jeko-key-id',
    JEKO_STORE_ID: 'test-jeko-store',
    JEKO_WEBHOOK_SECRET: 'test-jeko-webhook-secret',
  });
  let paymentRequestBody;
  globalThis.fetch = async (url, options) => {
    if (String(url) !== 'https://api.jeko.africa/partner_api/payment_requests') return originalFetch(url, options);
    paymentRequestBody = JSON.parse(options.body);
    return new Response(JSON.stringify({
      id: 'jeko-request-test-uuid',
      storeId: 'test-jeko-store',
      reference: paymentRequestBody.reference,
      status: 'pending',
      redirectUrl: 'https://pay.jeko.africa/pay_request/pr/jeko-request-test-uuid',
    }), { status: 201, headers: { 'Content-Type': 'application/json' } });
  };
  try {
    const catalog = await reqJson('/api/catalog');
    const product = catalog.data.products.find((item) => item.stock > 0 && !item.isMarketplace);
    assert.ok(product);
    const created = await reqJson('/api/orders', {
      method: 'POST',
      body: {
        requestId: 'req_jeko_integration_simulation_1',
        customerName: 'Awa Jèko',
        customerPhone: '0701234567',
        cityZoneId: 'daloa-commune',
        neighborhood: 'Lobia',
        deliverySlot: 'matin',
        paymentMethod: 'orange',
        items: [{ productId: product.id, quantity: 1 }],
      },
    });
    assert.equal(created.status, 201);
    assert.equal(created.data.paymentProvider, 'jeko');
    assert.equal(created.data.checkoutUrl, 'https://pay.jeko.africa/pay_request/pr/jeko-request-test-uuid');
    assert.equal(paymentRequestBody.amountCents, created.data.order.total * 100);
    assert.equal(created.data.order.status, 'pending');

    const eventBody = JSON.stringify({
      id: 'jeko-transaction-test-id',
      amount: { amount: created.data.order.total * 100, currency: 'XOF' },
      status: 'success',
      paymentMethod: 'orange',
      transactionType: 'payment',
      storeId: 'test-jeko-store',
      transactionDetails: { id: 'jeko-request-test-uuid', reference: created.data.order.reference },
    });
    const signature = crypto.createHmac('sha256', process.env.JEKO_WEBHOOK_SECRET).update(eventBody).digest('hex');
    const postWebhook = () => fetch(`${baseUrl}/api/webhooks/jeko`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Jeko-Event': 'TRANSACTION_COMPLETED', 'Jeko-Signature': signature },
      body: eventBody,
    });
    const firstWebhook = await postWebhook();
    assert.equal(firstWebhook.status, 200);
    assert.equal((await firstWebhook.json()).newlyConfirmed, true);
    const duplicateWebhook = await postWebhook();
    assert.equal(duplicateWebhook.status, 200);
    assert.equal((await duplicateWebhook.json()).newlyConfirmed, false);

    const tracked = await reqJson('/api/orders/track', {
      method: 'POST', body: { reference: created.data.order.reference, token: created.data.order.trackingToken },
    });
    assert.equal(tracked.status, 200);
    assert.equal(tracked.data.order.status, 'preparing');
    assert.equal(tracked.data.order.jekoTransactionId, 'jeko-transaction-test-id');
  } finally {
    globalThis.fetch = originalFetch;
    for (const [key, value] of Object.entries(savedEnv)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});

test('Migration catalogue : conserve prix et photos des fiches existantes', async () => {
  const { SCHEMA_SQL } = await import('../server/schema.js');
  const { BTP_ARRIVAGE_DEC2026_PRODUCTS } = await import('../shared/catalog.js');
  const db = await createDatabaseAdapter('');
  const existingStore = createStore(db);
  try {
    await db.exec(SCHEMA_SQL);
    const item = BTP_ARRIVAGE_DEC2026_PRODUCTS[0];
    await db.query(`INSERT INTO products (id, slug, name, category, price, stock, image_url, has_uploaded_photo)
      VALUES ($1, $2, 'Fiche personnalisée', $3, 123, 7, '/custom.jpg', TRUE)`, [item.id, item.slug, item.category]);
    await db.query(`INSERT INTO products (id, slug, name, category, price, has_uploaded_photo)
      VALUES ('btp-serrure-force-cle-123f', 'serrure-ancienne', 'Serrure ancienne', 'quincaillerie-btp', 321, TRUE)`);
    const bytes = Buffer.from('photos sauvegardées');
    for (const id of [item.id, 'btp-serrure-force-cle-123f']) {
      await db.query('INSERT INTO product_photos (product_id, mime_type, data) VALUES ($1, $2, $3)', [id, 'image/png', bytes]);
    }
    await existingStore.ensureReady();
    const { rows } = await db.query('SELECT price, stock, name, image_url, has_uploaded_photo FROM products WHERE id = $1', [item.id]);
    assert.equal(rows[0].price, 123);
    // Première amorce d'une base existante : le seed « stock à 10 » demandé
    // par le propriétaire s'applique une seule fois à tout le catalogue.
    assert.equal(rows[0].stock, 10);
    assert.equal(rows[0].name, 'Fiche personnalisée');
    assert.equal(rows[0].image_url, '/custom.jpg');
    // Ensuite le commerçant reprend la main : aucun démarrage suivant ne
    // réaligne son stock (marqueur une-seule-fois dans store_settings).
    await db.query(`UPDATE products SET stock = 7 WHERE id = $1`, [item.id]);
    const laterStore = createStore(db);
    await laterStore.ensureReady();
    const later = await db.query('SELECT stock FROM products WHERE id = $1', [item.id]);
    assert.equal(later.rows[0].stock, 7, 'le stock géré après le seed est conservé');
    for (const id of [item.id, 'btp-serrure-force-cle-123f']) {
      const photo = await existingStore.getProductPhoto(id);
      assert.deepEqual(Buffer.from(photo.data), bytes);
    }
  } finally {
    await existingStore.close();
  }
});
