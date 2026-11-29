// ==============================================================================
// PÈRÔKADÔ — Tests de la MARKETPLACE (commerçants partenaires)
// Couvre : inscription vendeur, publication d'articles, vitrine publique,
// commission de 10 % prélevée à chaque transaction, reversements, isolation
// entre vendeurs, modération et suspension de boutique.
// ==============================================================================
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import crypto from 'node:crypto';
import { createDatabaseAdapter, createStore, computeCommissionSplit } from '../server/store.js';
import { createApp } from '../server/app.js';

process.env.ADMIN_PASSWORD = 'TestAdminStrongPassword!2026';
process.env.SESSION_SECRET = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
process.env.WAVE_WEBHOOK_SECRET = 'whsec_test_wave_secret_2026';

let store;
let server;
let baseUrl;
let adminToken;

before(async () => {
  store = createStore(() => createDatabaseAdapter(''));
  await store.ensureReady();
  const app = createApp({ store, production: false, serveStatic: false });
  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  baseUrl = `http://127.0.0.1:${port}`;

  const login = await reqJson('/api/admin/login', {
    method: 'POST',
    body: { credential: process.env.ADMIN_PASSWORD },
  });
  assert.equal(login.status, 200, 'Connexion administrateur requise pour les tests Marketplace');
  adminToken = login.data.token;
});

after(async () => {
  if (server) await new Promise((resolve) => server.close(resolve));
  if (store) await store.close();
});

async function reqJson(path, { method = 'GET', body, token } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

function uniquePhone() {
  // Numéro ivoirien valide et unique par test (07 + 8 chiffres aléatoires)
  return `07${crypto.randomBytes(4).readUInt32BE(0).toString().padStart(8, '0').slice(0, 8)}`;
}

async function registerVendor(overrides = {}) {
  const phone = overrides.phone || uniquePhone();
  const res = await reqJson('/api/vendor/register', {
    method: 'POST',
    body: {
      shopName: overrides.shopName || `Boutique Test ${phone.slice(-4)}`,
      ownerName: overrides.ownerName || 'Commerçant Test',
      phone,
      password: overrides.password || 'motdepasse-test-2026',
      city: overrides.city || 'Daloa',
      description: overrides.description || 'Boutique de test Marketplace Pèrokadô.',
      payoutPhone: phone,
    },
  });
  return { res, phone };
}

function orderPayloadFor(items, overrides = {}) {
  return {
    requestId: `req-mkp-${crypto.randomBytes(8).toString('hex')}`,
    customerName: 'Client Marketplace',
    customerPhone: '0708091011',
    cityZoneId: 'daloa-commune',
    neighborhood: 'Lobia',
    deliverySlot: 'matin',
    paymentMethod: 'wave',
    waveSenderPhone: '0708091011',
    waveTransactionRef: 'TWAVE-MKP-001',
    items,
    ...overrides,
  };
}

// ==============================================================================
test('M1. Inscription vendeur : compte créé, boutique active et session immédiate', async () => {
  const { res, phone } = await registerVendor();
  assert.equal(res.status, 201, `Inscription refusée : ${JSON.stringify(res.data)}`);
  assert.equal(res.data.registered, true);
  assert.ok(res.data.token, 'Un jeton de session est remis à l’inscription');
  assert.equal(res.data.vendor.status, 'active', 'Validation automatique par défaut');
  assert.equal(res.data.vendor.commissionBps, 1000, 'Commission par défaut : 10 % (1000 points de base)');
  assert.ok(res.data.vendor.slug, 'Une boutique a un slug public');
  // Aucune donnée sensible ne doit sortir en clair inutilement
  assert.ok(!('password_hash' in res.data.vendor) && !('passwordHash' in res.data.vendor));

  const session = await reqJson('/api/vendor/session', { token: res.data.token });
  assert.equal(session.status, 200);
  assert.equal(session.data.authenticated, true);
  assert.equal(session.data.vendor.phone, phone);

  // Le mot de passe est vérifié : un mauvais mot de passe est refusé
  const badLogin = await reqJson('/api/vendor/login', {
    method: 'POST',
    body: { phone, password: 'mauvais-mot-de-passe' },
  });
  assert.equal(badLogin.status, 401);

  const goodLogin = await reqJson('/api/vendor/login', {
    method: 'POST',
    body: { phone, password: 'motdepasse-test-2026' },
  });
  assert.equal(goodLogin.status, 200);
  assert.ok(goodLogin.data.token);

  // Un deuxième compte avec le même numéro est refusé
  const dup = await registerVendor({ phone });
  assert.equal(dup.res.status, 409);
});

test('M2. Publication d’un article : visible dans la Marketplace et dans le catalogue public avec le nom de la boutique', async () => {
  const { res } = await registerVendor({ shopName: 'Boutique Aya Mèches' });
  const token = res.data.token;

  const created = await reqJson('/api/vendor/products', {
    method: 'POST',
    token,
    body: {
      name: 'Mèche brésilienne 20 pouces',
      category: 'beaute-cadeaux',
      price: 25000,
      compareAtPrice: 30000,
      stock: 5,
      shortDescription: 'Cheveux naturels 100 %.',
      description: 'Mèche brésilienne naturelle, livrée à Daloa.',
      specs: ['Longueur : 20 pouces', 'Couleur : noir naturel'],
      active: true,
    },
  });
  assert.equal(created.status, 201, `Publication refusée : ${JSON.stringify(created.data)}`);
  assert.equal(created.data.product.vendorId, res.data.vendor.id);
  assert.equal(created.data.product.vendorStatus, 'approved', 'Article publié immédiatement');
  assert.equal(created.data.product.price, 25000);
  assert.equal(created.data.product.compareAtPrice, 30000);

  // Vitrine publique de la Marketplace
  const market = await reqJson('/api/marketplace');
  assert.equal(market.status, 200);
  assert.equal(market.data.enabled, true);
  assert.equal(market.data.commissionPercent, 10);
  const onMarket = market.data.products.find((p) => p.id === created.data.product.id);
  assert.ok(onMarket, 'L’article apparaît sur /api/marketplace');
  assert.equal(onMarket.vendor.shopName, 'Boutique Aya Mèches');

  // Catalogue principal : le client voit la boutique sur la fiche
  const catalog = await reqJson('/api/catalog');
  const inCatalog = catalog.data.products.find((p) => p.id === created.data.product.id);
  assert.ok(inCatalog, 'L’article partenaire est dans le catalogue public (même panier)');
  assert.equal(inCatalog.vendor.shopName, 'Boutique Aya Mèches');
  assert.equal(inCatalog.vendor.slug, res.data.vendor.slug);

  // Annuaire des boutiques + page boutique publique
  const shops = await reqJson('/api/marketplace/boutiques');
  assert.ok(shops.data.vendors.some((v) => v.id === res.data.vendor.id));
  assert.equal(shops.data.vendors.find((v) => v.id === res.data.vendor.id).phone, '', 'Aucun téléphone publié');

  const shop = await reqJson(`/api/marketplace/boutiques/${res.data.vendor.slug}`);
  assert.equal(shop.status, 200);
  assert.equal(shop.data.vendor.shopName, 'Boutique Aya Mèches');
  assert.equal(shop.data.products.length, 1);

  const unknown = await reqJson('/api/marketplace/boutiques/boutique-inexistante-xyz');
  assert.equal(unknown.status, 404);
});

test('M3. Commande d’un article partenaire : commission 10 % prélevée, 90 % au vendeur, stock décrémenté', async () => {
  const { res } = await registerVendor({ shopName: 'Boutique Komassi Food' });
  const token = res.data.token;

  const created = await reqJson('/api/vendor/products', {
    method: 'POST',
    token,
    body: {
      name: 'Riz parfumé importé 25 kg',
      category: 'alimentation',
      price: 25000,
      stock: 4,
      active: true,
    },
  });
  assert.equal(created.status, 201);
  const productId = created.data.product.id;

  const order = await reqJson('/api/orders', {
    method: 'POST',
    body: orderPayloadFor([{ productId, quantity: 2 }]),
  });
  assert.equal(order.status, 201, `Commande refusée : ${JSON.stringify(order.data)}`);

  // 2 × 25 000 = 50 000 F vendus ; commission 10 % = 5 000 F ; vendeur = 45 000 F
  const payouts = await reqJson('/api/vendor/payouts', { token });
  assert.equal(payouts.status, 200);
  assert.equal(payouts.data.payouts.length, 1);
  const payout = payouts.data.payouts[0];
  assert.equal(payout.grossAmount, 50000);
  assert.equal(payout.commissionAmount, 5000);
  assert.equal(payout.vendorAmount, 45000);
  assert.equal(payout.commissionBps, 1000);
  assert.equal(payout.status, 'pending', 'Exigible seulement après livraison');
  assert.equal(payout.orderReference, order.data.order.reference);
  assert.equal(payout.quantity, 2);

  // Le montant de la ligne partenaire est bien tracé dans la commande
  const line = order.data.order.items.find((i) => i.productId === productId);
  assert.equal(line.vendorId, res.data.vendor.id);
  assert.equal(line.vendorShopName, 'Boutique Komassi Food');

  // Statistiques du vendeur
  const stats = await reqJson('/api/vendor/stats', { token });
  assert.equal(stats.status, 200);
  assert.equal(stats.data.sales.grossAmount, 50000);
  assert.equal(stats.data.sales.commissionAmount, 5000);
  assert.equal(stats.data.sales.earnedAmount, 45000);
  assert.equal(stats.data.sales.balanceToReceive, 45000);
  assert.equal(stats.data.sales.unitsSold, 2);
  assert.equal(stats.data.products.live, 1);

  // Stock réellement décrémenté (4 - 2)
  const catalog = await reqJson('/api/catalog');
  assert.equal(catalog.data.products.find((p) => p.id === productId).stock, 2);
});

test('M4. Livraison de la commande : le reversement devient exigible, puis payable par l’administration', async () => {
  const { res } = await registerVendor({ shopName: 'Boutique Yao Quincaillerie' });
  const token = res.data.token;

  const created = await reqJson('/api/vendor/products', {
    method: 'POST',
    token,
    body: { name: 'Perceuse à percussion 18V', category: 'quincaillerie-btp', price: 40000, stock: 3, active: true },
  });
  const productId = created.data.product.id;

  const order = await reqJson('/api/orders', {
    method: 'POST',
    body: orderPayloadFor([{ productId, quantity: 1 }]),
  });
  assert.equal(order.status, 201);
  const reference = order.data.order.reference;

  // Avant livraison : rien d’exigible
  let payouts = await reqJson('/api/vendor/payouts', { token });
  assert.equal(payouts.data.payouts[0].status, 'pending');

  // Le vendeur voit la commande avec son client
  const orders = await reqJson('/api/vendor/orders', { token });
  assert.equal(orders.status, 200);
  assert.equal(orders.data.orders.length, 1);
  assert.equal(orders.data.orders[0].reference, reference);
  assert.equal(orders.data.orders[0].customerName, 'Client Marketplace');
  assert.equal(orders.data.orders[0].vendorAmount, 36000);
  assert.equal(orders.data.orders[0].commissionAmount, 4000);

  // Livraison
  const delivered = await reqJson(`/api/admin/orders/${reference}/status`, {
    method: 'PATCH',
    token: adminToken,
    body: { status: 'delivered' },
  });
  assert.equal(delivered.status, 200);

  payouts = await reqJson('/api/vendor/payouts', { token });
  const due = payouts.data.payouts[0];
  assert.equal(due.status, 'due', 'Le reversement est exigible après livraison');
  assert.equal(payouts.data.sales.dueAmount, 36000);

  // L’administration voit le reversement et le marque payé
  const adminMk = await reqJson('/api/admin/marketplace', { token: adminToken });
  assert.equal(adminMk.status, 200);
  assert.ok(adminMk.data.overview.vendors.active >= 1);
  assert.equal(adminMk.data.overview.money.commissionEarned > 0, true);
  const adminPayout = adminMk.data.payouts.find((p) => p.orderReference === reference);
  assert.ok(adminPayout, 'Le reversement apparaît dans la console d’administration');
  assert.equal(adminPayout.vendorShopName, 'Boutique Yao Quincaillerie');

  const paid = await reqJson(`/api/admin/payouts/${adminPayout.id}`, {
    method: 'PATCH',
    token: adminToken,
    body: { status: 'paid' },
  });
  assert.equal(paid.status, 200);
  assert.equal(paid.data.payout.status, 'paid');
  assert.ok(paid.data.payout.paidAt);

  payouts = await reqJson('/api/vendor/payouts', { token });
  assert.equal(payouts.data.payouts[0].status, 'paid');
  assert.equal(payouts.data.sales.paidAmount, 36000);
  assert.equal(payouts.data.sales.balanceToReceive, 0, 'Plus rien à reverser une fois payé');
});

test('M5. Annulation d’une commande : stock restitué au vendeur et reversement annulé', async () => {
  const { res } = await registerVendor({ shopName: 'Boutique Annulation' });
  const token = res.data.token;

  const created = await reqJson('/api/vendor/products', {
    method: 'POST',
    token,
    body: { name: 'Ventilateur rechargeable', category: 'maison', price: 15000, stock: 2, active: true },
  });
  const productId = created.data.product.id;

  const order = await reqJson('/api/orders', {
    method: 'POST',
    body: orderPayloadFor([{ productId, quantity: 1 }]),
  });
  assert.equal(order.status, 201);

  let catalog = await reqJson('/api/catalog');
  assert.equal(catalog.data.products.find((p) => p.id === productId).stock, 1);

  const cancelled = await reqJson(`/api/admin/orders/${order.data.order.reference}/status`, {
    method: 'PATCH',
    token: adminToken,
    body: { status: 'cancelled' },
  });
  assert.equal(cancelled.status, 200);

  catalog = await reqJson('/api/catalog');
  assert.equal(catalog.data.products.find((p) => p.id === productId).stock, 2, 'Stock restitué');

  const payouts = await reqJson('/api/vendor/payouts', { token });
  assert.equal(payouts.data.payouts[0].status, 'cancelled');
  assert.equal(payouts.data.sales.balanceToReceive, 0, 'Aucun gain sur une commande annulée');
});

test('M6. Isolation : un vendeur ne peut ni modifier les articles d’un autre vendeur, ni ceux de Pèrokadô', async () => {
  const vendorA = await registerVendor({ shopName: 'Boutique A' });
  const vendorB = await registerVendor({ shopName: 'Boutique B' });

  const productA = await reqJson('/api/vendor/products', {
    method: 'POST',
    token: vendorA.res.data.token,
    body: { name: 'Article de la boutique A', category: 'mode', price: 10000, stock: 3, active: true },
  });
  assert.equal(productA.status, 201);
  const idA = productA.data.product.id;

  // B tente de modifier l'article de A
  const hijack = await reqJson(`/api/vendor/products/${idA}`, {
    method: 'PUT',
    token: vendorB.res.data.token,
    body: { name: 'Piraté par B', category: 'mode', price: 100, stock: 1, active: true },
  });
  assert.equal(hijack.status, 403);

  const hijackDelete = await reqJson(`/api/vendor/products/${idA}`, {
    method: 'DELETE',
    token: vendorB.res.data.token,
  });
  assert.equal(hijackDelete.status, 403);

  // B tente de modifier un article de la maison Pèrokadô
  const catalog = await reqJson('/api/catalog');
  const houseProduct = catalog.data.products.find((p) => !p.vendorId);
  assert.ok(houseProduct, 'Le catalogue contient des articles Pèrokadô');
  const hijackHouse = await reqJson(`/api/vendor/products/${houseProduct.id}`, {
    method: 'PUT',
    token: vendorB.res.data.token,
    body: { name: 'Piraté maison', category: houseProduct.category, price: 100, stock: 1, active: true },
  });
  assert.equal(hijackHouse.status, 403);

  // Sans session : accès refusé partout
  const noAuth = await reqJson('/api/vendor/products');
  assert.equal(noAuth.status, 401);
  const adminRouteForVendor = await reqJson('/api/admin/overview', { token: vendorB.res.data.token });
  assert.equal(
    adminRouteForVendor.status,
    403,
    'Un jeton vendeur n’ouvre jamais la console admin (barrière de rôle explicite)'
  );
  assert.equal(adminRouteForVendor.data.code, 'VENDOR_FORBIDDEN');

  // L'article de A est intact
  const listA = await reqJson('/api/vendor/products', { token: vendorA.res.data.token });
  assert.equal(listA.data.products[0].name, 'Article de la boutique A');
  assert.equal(listA.data.products[0].price, 10000);
});

test('M7. Modération : retirer un article partenaire le masque du site, le republier le rend visible', async () => {
  const { res } = await registerVendor({ shopName: 'Boutique Modérée' });
  const token = res.data.token;

  const created = await reqJson('/api/vendor/products', {
    method: 'POST',
    token,
    body: { name: 'Article litigieux', category: 'mode', price: 12000, stock: 2, active: true },
  });
  const productId = created.data.product.id;

  let catalog = await reqJson('/api/catalog');
  assert.ok(catalog.data.products.some((p) => p.id === productId));

  const rejected = await reqJson(`/api/admin/vendor-products/${productId}`, {
    method: 'PATCH',
    token: adminToken,
    body: { vendorStatus: 'rejected' },
  });
  assert.equal(rejected.status, 200);

  catalog = await reqJson('/api/catalog');
  assert.ok(!catalog.data.products.some((p) => p.id === productId), 'Article retiré du site');

  const market = await reqJson('/api/marketplace');
  assert.ok(!market.data.products.some((p) => p.id === productId));

  // Le vendeur le voit toujours dans son espace, avec son statut de modération
  const own = await reqJson('/api/vendor/products', { token });
  const mine = own.data.products.find((p) => p.id === productId);
  assert.ok(mine);
  assert.equal(mine.vendorStatus, 'rejected');

  // Une commande sur un article retiré est refusée
  const blocked = await reqJson('/api/orders', {
    method: 'POST',
    body: orderPayloadFor([{ productId, quantity: 1 }]),
  });
  assert.equal(blocked.status, 409);

  // Réapprobation
  await reqJson(`/api/admin/vendor-products/${productId}`, {
    method: 'PATCH',
    token: adminToken,
    body: { vendorStatus: 'approved' },
  });
  catalog = await reqJson('/api/catalog');
  assert.ok(catalog.data.products.some((p) => p.id === productId), 'Article de nouveau en ligne');
});

test('M8. Suspension d’une boutique : tous ses articles disparaissent du site et les commandes sont bloquées', async () => {
  const { res } = await registerVendor({ shopName: 'Boutique Suspendue' });
  const token = res.data.token;

  const created = await reqJson('/api/vendor/products', {
    method: 'POST',
    token,
    body: { name: 'Sac à main cuir', category: 'mode', price: 18000, stock: 3, active: true },
  });
  const productId = created.data.product.id;

  const suspended = await reqJson(`/api/admin/vendors/${res.data.vendor.id}`, {
    method: 'PATCH',
    token: adminToken,
    body: { status: 'suspended' },
  });
  assert.equal(suspended.status, 200);
  assert.equal(suspended.data.vendor.status, 'suspended');

  const catalog = await reqJson('/api/catalog');
  assert.ok(!catalog.data.products.some((p) => p.id === productId), 'Articles retirés du site');

  const market = await reqJson('/api/marketplace');
  assert.ok(!market.data.vendors.some((v) => v.id === res.data.vendor.id));

  const shop = await reqJson(`/api/marketplace/boutiques/${res.data.vendor.slug}`);
  assert.equal(shop.status, 404, 'La boutique publique n’est plus accessible');

  const order = await reqJson('/api/orders', {
    method: 'POST',
    body: orderPayloadFor([{ productId, quantity: 1 }]),
  });
  assert.equal(order.status, 409, 'Commande impossible sur une boutique suspendue');

  // Le vendeur suspendu perd l’accès à son espace
  const stats = await reqJson('/api/vendor/stats', { token });
  assert.equal(stats.status, 403);

  // Réactivation
  const reactivated = await reqJson(`/api/admin/vendors/${res.data.vendor.id}`, {
    method: 'PATCH',
    token: adminToken,
    body: { status: 'active' },
  });
  assert.equal(reactivated.status, 200);
  const statsAfter = await reqJson('/api/vendor/stats', { token });
  assert.equal(statsAfter.status, 200);
});

test('M9. Commission négociable : un taux de 15 % s’applique à la vente suivante, sans effet rétroactif', async () => {
  const { res } = await registerVendor({ shopName: 'Boutique Premium 15' });
  const token = res.data.token;

  const first = await reqJson('/api/vendor/products', {
    method: 'POST',
    token,
    body: { name: 'Montre connectée', category: 'high-tech', price: 20000, stock: 5, active: true },
  });
  const productId = first.data.product.id;

  // Vente à 10 %
  const order1 = await reqJson('/api/orders', {
    method: 'POST',
    body: orderPayloadFor([{ productId, quantity: 1 }]),
  });
  assert.equal(order1.status, 201);
  let payouts = await reqJson('/api/vendor/payouts', { token });
  let p1 = payouts.data.payouts.find((p) => p.orderReference === order1.data.order.reference);
  assert.equal(p1.commissionAmount, 2000);
  assert.equal(p1.vendorAmount, 18000);

  // L’administration négocie la commission à 15 %
  const updated = await reqJson(`/api/admin/vendors/${res.data.vendor.id}`, {
    method: 'PATCH',
    token: adminToken,
    body: { status: 'active', commissionPercent: 15 },
  });
  assert.equal(updated.status, 200);
  assert.equal(updated.data.vendor.commissionBps, 1500);

  // Nouvelle vente à 15 %
  const order2 = await reqJson('/api/orders', {
    method: 'POST',
    body: orderPayloadFor([{ productId, quantity: 1 }]),
  });
  assert.equal(order2.status, 201);
  payouts = await reqJson('/api/vendor/payouts', { token });
  const p2 = payouts.data.payouts.find((p) => p.orderReference === order2.data.order.reference);
  assert.equal(p2.commissionAmount, 3000);
  assert.equal(p2.vendorAmount, 17000);

  // La première vente reste à 10 % (aucun recalcul rétroactif)
  p1 = payouts.data.payouts.find((p) => p.orderReference === order1.data.order.reference);
  assert.equal(p1.commissionAmount, 2000);
  assert.equal(p1.vendorAmount, 18000);

  // Le vendeur voit son taux
  const stats = await reqJson('/api/vendor/stats', { token });
  assert.equal(stats.data.vendor.commissionBps, 1500);
  assert.equal(stats.data.sales.grossAmount, 40000);
  assert.equal(stats.data.sales.commissionAmount, 5000);
  assert.equal(stats.data.sales.earnedAmount, 35000);
});

test('M10. Modération à l’inscription : sans validation automatique, la boutique attend et ses articles restent invisibles', async () => {
  // Désactivation de l'auto-approbation
  const settings = await reqJson('/api/admin/settings', {
    method: 'PUT',
    token: adminToken,
    body: {
      whatsappNumber: '2250501303343',
      wavePhone: '2250546697478',
      shippingDisclaimer: 'Livraison Daloa et expéditions dans toute la Côte d’Ivoire.',
      announcementBanner: 'Livraison Daloa Commune 1 000 F · Périphérie 1 500 F · Expédition dès 2 000 F',
      storeOpen: true,
      marketplaceEnabled: true,
      marketplaceAutoApproveVendors: false,
      marketplaceCommissionBps: 1000,
    },
  });
  assert.equal(settings.status, 200, JSON.stringify(settings.data));
  assert.equal(settings.data.settings.marketplaceAutoApproveVendors, false);

  const { res } = await registerVendor({ shopName: 'Boutique En Attente' });
  assert.equal(res.status, 201);
  assert.equal(res.data.vendor.status, 'pending');
  assert.equal(res.data.pendingApproval, true);

  const token = res.data.token;
  const created = await reqJson('/api/vendor/products', {
    method: 'POST',
    token,
    body: { name: 'Article en attente de validation', category: 'mode', price: 9000, stock: 2, active: true },
  });
  assert.equal(created.status, 201);
  assert.equal(created.data.product.vendorStatus, 'pending', 'Article non publié tant que la boutique attend');
  const productId = created.data.product.id;

  const catalog = await reqJson('/api/catalog');
  assert.ok(!catalog.data.products.some((p) => p.id === productId), 'Invisible sur le site');

  const market = await reqJson('/api/marketplace');
  assert.ok(!market.data.products.some((p) => p.id === productId));

  // Vue administration : la boutique apparaît en attente
  const adminMk = await reqJson('/api/admin/marketplace', { token: adminToken });
  assert.ok(adminMk.data.vendors.some((v) => v.id === res.data.vendor.id && v.status === 'pending'));
  assert.equal(adminMk.data.overview.products.pendingModeration >= 1, true);

  // Validation → l'article devient visible sans nouvelle action du vendeur
  const approved = await reqJson(`/api/admin/vendors/${res.data.vendor.id}`, {
    method: 'PATCH',
    token: adminToken,
    body: { status: 'active' },
  });
  assert.equal(approved.status, 200);

  await reqJson(`/api/admin/vendor-products/${productId}`, {
    method: 'PATCH',
    token: adminToken,
    body: { vendorStatus: 'approved' },
  });

  const catalogAfter = await reqJson('/api/catalog');
  assert.ok(catalogAfter.data.products.some((p) => p.id === productId), 'Publié après validation');

  // Remise de l'auto-approbation pour ne pas influencer les autres tests
  await reqJson('/api/admin/settings', {
    method: 'PUT',
    token: adminToken,
    body: {
      whatsappNumber: '2250501303343',
      wavePhone: '2250546697478',
      shippingDisclaimer: 'Livraison Daloa et expéditions dans toute la Côte d’Ivoire.',
      announcementBanner: 'Livraison Daloa Commune 1 000 F · Périphérie 1 500 F · Expédition dès 2 000 F',
      storeOpen: true,
      marketplaceEnabled: true,
      marketplaceAutoApproveVendors: true,
      marketplaceCommissionBps: 1000,
    },
  });
});

test('M11. Gestion autonome : le vendeur modifie prix, stock, photo de profil et numéro de reversement', async () => {
  const { res, phone } = await registerVendor({ shopName: 'Boutique Autonome' });
  const token = res.data.token;

  const created = await reqJson('/api/vendor/products', {
    method: 'POST',
    token,
    body: { name: 'Chaussures de sécurité', category: 'quincaillerie-btp', price: 20000, stock: 5, active: true },
  });
  const product = created.data.product;

  // Modification prix + stock + retrait de la vente
  const updated = await reqJson(`/api/vendor/products/${product.id}`, {
    method: 'PUT',
    token,
    body: {
      name: 'Chaussures de sécurité renforcées',
      category: 'quincaillerie-btp',
      price: 22500,
      stock: 8,
      shortDescription: 'Bout acier, semelle antidérapante.',
      description: 'Chaussures de sécurité pour chantier.',
      specs: ['Pointures : 40 à 45'],
      active: false,
    },
  });
  assert.equal(updated.status, 200);
  assert.equal(updated.data.product.price, 22500);
  assert.equal(updated.data.product.stock, 8);
  assert.equal(updated.data.product.active, false);

  // Retiré de la vente → invisible publiquement
  let catalog = await reqJson('/api/catalog');
  assert.ok(!catalog.data.products.some((p) => p.id === product.id));

  // Remis en vente
  await reqJson(`/api/vendor/products/${product.id}`, {
    method: 'PUT',
    token,
    body: {
      name: 'Chaussures de sécurité renforcées',
      category: 'quincaillerie-btp',
      price: 22500,
      stock: 8,
      active: true,
    },
  });
  catalog = await reqJson('/api/catalog');
  assert.ok(catalog.data.products.some((p) => p.id === product.id));

  // Photo téléversée par le vendeur : en-tête JPEG réel (FF D8 FF …) accepté
  // par la détection binaire côté serveur.
  const jpegBytes = Buffer.from('ffd8ffe000104a46494600010100000100010000ffd9', 'hex');
  const photoRes = await fetch(`${baseUrl}/api/vendor/products/${encodeURIComponent(product.id)}/photo?slot=1`, {
    method: 'PUT',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'image/jpeg' },
    body: jpegBytes,
  });
  assert.equal(photoRes.status, 200, 'Le vendeur peut téléverser la photo de son article');
  const photoData = await photoRes.json();
  assert.equal(photoData.product.hasUploadedPhoto, true);

  // Profil + numéro de reversement
  const newPhone = uniquePhone();
  const profile = await reqJson('/api/vendor/profile', {
    method: 'PUT',
    token,
    body: {
      shopName: 'Boutique Autonome Renommée',
      ownerName: 'Nouveau Responsable',
      phone: newPhone,
      city: 'Issia',
      country: 'CI',
      email: 'boutique@test.ci',
      description: 'Nouvelle description.',
      payoutPhone: newPhone,
    },
  });
  assert.equal(profile.status, 200);
  assert.equal(profile.data.vendor.shopName, 'Boutique Autonome Renommée');
  assert.equal(profile.data.vendor.city, 'Issia');
  assert.equal(profile.data.vendor.payoutPhone, `225${newPhone}`);

  // Connexion avec le nouveau numéro
  const login = await reqJson('/api/vendor/login', {
    method: 'POST',
    body: { phone: newPhone, password: 'motdepasse-test-2026' },
  });
  assert.equal(login.status, 200);
  const oldLogin = await reqJson('/api/vendor/login', {
    method: 'POST',
    body: { phone, password: 'motdepasse-test-2026' },
  });
  assert.equal(oldLogin.status, 401, 'L’ancien numéro ne permet plus de se connecter');

  // Changement de mot de passe
  const wrongPw = await reqJson('/api/vendor/password', {
    method: 'PUT',
    token: login.data.token,
    body: { currentPassword: 'pas-le-bon', newPassword: 'nouveau-mot-de-passe' },
  });
  assert.equal(wrongPw.status, 403);

  const changed = await reqJson('/api/vendor/password', {
    method: 'PUT',
    token: login.data.token,
    body: { currentPassword: 'motdepasse-test-2026', newPassword: 'nouveau-mot-de-passe-2026' },
  });
  assert.equal(changed.status, 200);

  const relogin = await reqJson('/api/vendor/login', {
    method: 'POST',
    body: { phone: newPhone, password: 'nouveau-mot-de-passe-2026' },
  });
  assert.equal(relogin.status, 200);

  // Suppression d'un article
  const del = await reqJson(`/api/vendor/products/${product.id}`, { method: 'DELETE', token: relogin.data.token });
  assert.equal(del.status, 200);
  const listAfter = await reqJson('/api/vendor/products', { token: relogin.data.token });
  assert.equal(listAfter.data.products.length, 0);
});

test('M12. Répartition de la commission : jamais de franc perdu (commission + vendeur = brut)', async () => {
  // Fonction de répartition utilisée par le serveur à chaque transaction
  const cases = [
    [25000, 1000, 2500, 22500],
    [1000, 1000, 100, 900],
    [999, 1000, 100, 899],
    [12345, 1000, 1235, 11110],
    [50000, 1500, 7500, 42500],
    [1, 1000, 0, 1],
    [0, 1000, 0, 0],
  ];
  for (const [gross, bps, expectedCommission, expectedVendor] of cases) {
    const split = computeCommissionSplit(gross, bps);
    assert.equal(split.commission, expectedCommission, `commission de ${gross} @ ${bps}pb`);
    assert.equal(split.vendorAmount, expectedVendor, `part vendeur de ${gross} @ ${bps}pb`);
    assert.equal(split.commission + split.vendorAmount, gross, 'Aucun franc perdu ni créé');
  }
  // Bornes de sécurité
  assert.equal(computeCommissionSplit(10000, 99999).commissionBps, 5000);
  assert.equal(computeCommissionSplit(10000, -50).commissionBps, 0);
  assert.equal(computeCommissionSplit('abc', 1000).gross, 0);
});

test('M13. Code promo sur un article partenaire : la commission porte sur le montant réellement payé', async () => {
  const { res: reg } = await registerVendor({ shopName: 'Boutique Promo Test' });
  assert.equal(reg.status, 201, JSON.stringify(reg.data));
  const vendorToken = reg.data.token;

  const created = await reqJson('/api/vendor/products', {
    method: 'POST',
    token: vendorToken,
    body: { name: 'Blender promo partenaire', category: 'maison', price: 40000, stock: 5 },
  });
  assert.equal(created.status, 201, JSON.stringify(created.data));
  const productId = created.data.product.id;

  // Pèrokadô lance une promotion de 10 % sur toute la boutique
  const code = `PROMO${Date.now().toString().slice(-6)}`;
  const promo = await reqJson('/api/admin/promos', {
    method: 'POST',
    token: adminToken,
    body: { code, discountType: 'percent', discountValue: 10, minSubtotal: 1000, description: 'Promo test partenaire' },
  });
  assert.ok(promo.status === 200 || promo.status === 201, JSON.stringify(promo.data));

  const order = await reqJson('/api/orders', {
    method: 'POST',
    body: orderPayloadFor([{ productId, quantity: 1 }], { promoCode: code }),
  });
  assert.equal(order.status, 201, JSON.stringify(order.data));
  const placed = order.data.order;
  assert.equal(placed.subtotal, 40000, 'Prix catalogue de l’article');
  assert.equal(placed.discountAmount, 4000, 'Remise promo de 10 % pour le client');
  assert.equal(
    placed.subtotal - placed.discountAmount + placed.deliveryFee,
    placed.total,
    'Le client paie bien 36 000 F + la livraison'
  );

  // La ligne de commande porte sa part de remise (traçabilité de la facture)
  const line = placed.items.find((i) => i.productId === productId);
  assert.equal(line.discountShare, 4000, 'Part de remise affectée à la ligne');
  assert.equal(line.netLineTotal, 36000, 'Montant net encaissé sur la ligne');

  const payouts = await reqJson('/api/vendor/payouts', { token: vendorToken });
  const payout = payouts.data.payouts.find((p) => p.orderReference === placed.reference);
  assert.ok(payout, 'La ligne de commission est journalisée');
  assert.equal(payout.grossAmount, 36000, 'Assiette = montant net payé, pas le prix avant remise');
  assert.equal(payout.commissionAmount, 3600, 'Commission Pèrokadô : 10 % du net');
  assert.equal(payout.vendorAmount, 32400, 'Part du vendeur : 90 % du net');
  assert.equal(payout.grossAmount, payout.commissionAmount + payout.vendorAmount);

  await reqJson(`/api/admin/promos/${code}`, { method: 'DELETE', token: adminToken });
  await reqJson(`/api/vendor/products/${productId}`, { method: 'DELETE', token: vendorToken });
});
