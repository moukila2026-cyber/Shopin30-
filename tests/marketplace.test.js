// ==============================================================================
// PÈRÔKADÔ — Tests de la MARKETPLACE (commerçants partenaires)
// Couvre : inscription vendeur, publication d'articles, vitrine publique,
// commission de 10 % AJOUTÉE au prix du vendeur, reversements validés par
// l'administration (argent reçu + colis reçu), dépôt du colis sous 12 heures,
// trois vues par article, isolation entre vendeurs, modération et suspension.
// ==============================================================================
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import crypto from 'node:crypto';
import {
  createDatabaseAdapter,
  createStore,
  computeCommissionSplit,
  computeMarketplacePrice,
  computeMarketplaceLineSplit,
  PARCEL_DROP_OFF_HOURS,
} from '../server/store.js';
import './helpers/jeko-test-setup.js';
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
    paymentMethod: 'orange',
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
  // Le vendeur saisit 25 000 F ; Pèrokadô AJOUTE 10 % au-dessus : le client
  // voit 27 500 F et le vendeur recevra ses 25 000 F.
  assert.equal(created.data.product.vendorBasePrice, 25000, 'Prix saisi par le vendeur');
  assert.equal(created.data.product.price, 27500, 'Prix affiché = prix du vendeur + 10 %');
  assert.equal(
    created.data.product.compareAtPrice,
    33000,
    'Le prix barré est majoré dans les mêmes proportions'
  );

  // Vitrine publique de la Marketplace
  const market = await reqJson('/api/marketplace');
  assert.equal(market.status, 200);
  assert.equal(market.data.enabled, true);
  assert.equal(market.data.commissionPercent, 10);
  const onMarket = market.data.products.find((p) => p.id === created.data.product.id);
  assert.ok(onMarket, 'L’article apparaît sur /api/marketplace');
  assert.equal(onMarket.vendor.shopName, 'Boutique Aya Mèches');
  assert.equal(onMarket.price, 27500, 'La vitrine affiche le prix majoré');
  // Le fonctionnement des reversements ne doit jamais être publié sur le site.
  assert.equal(onMarket.vendorBasePrice, undefined, 'Le prix du vendeur n’est pas publié');
  assert.equal(onMarket.vendor.commissionBps, undefined, 'Le taux de commission n’est pas publié');

  // Catalogue principal : le client voit la boutique sur la fiche
  const catalog = await reqJson('/api/catalog');
  const inCatalog = catalog.data.products.find((p) => p.id === created.data.product.id);
  assert.ok(inCatalog, 'L’article partenaire est dans le catalogue public (même panier)');
  assert.equal(inCatalog.vendor.shopName, 'Boutique Aya Mèches');
  assert.equal(inCatalog.vendor.slug, res.data.vendor.slug);
  assert.equal(inCatalog.price, 27500);
  assert.equal(inCatalog.vendorBasePrice, undefined, 'Rien de confidentiel dans le catalogue');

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

test('M3. Commande d’un article partenaire : 10 % ajoutés au prix, le vendeur reçoit son prix, stock décrémenté', async () => {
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
  assert.equal(created.data.product.price, 27500, 'Prix affiché au client');
  const productId = created.data.product.id;

  const order = await reqJson('/api/orders', {
    method: 'POST',
    body: orderPayloadFor([{ productId, quantity: 2 }]),
  });
  assert.equal(order.status, 201, `Commande refusée : ${JSON.stringify(order.data)}`);
  assert.equal(order.data.order.subtotal, 55000, 'Le client paie 2 × 27 500 F');

  // 2 × 27 500 = 55 000 F encaissés ; le vendeur reçoit 2 × 25 000 = 50 000 F ;
  // Pèrokadô garde 5 000 F (10 % du prix du vendeur, ajoutés au prix affiché).
  const payouts = await reqJson('/api/vendor/payouts', { token });
  assert.equal(payouts.status, 200);
  assert.equal(payouts.data.payouts.length, 1);
  const payout = payouts.data.payouts[0];
  assert.equal(payout.grossAmount, 55000);
  assert.equal(payout.commissionAmount, 5000);
  assert.equal(payout.vendorAmount, 50000, 'Le vendeur reçoit l’intégralité de son prix');
  assert.equal(payout.commissionBps, 1000);
  assert.equal(payout.status, 'pending', 'Exigible seulement après validation administrative');
  assert.equal(payout.moneyReceived, false);
  assert.equal(payout.parcelReceived, false);
  assert.equal(payout.conditionsMet, false);
  assert.equal(payout.orderReference, order.data.order.reference);
  assert.equal(payout.quantity, 2);

  // Le montant de la ligne partenaire est bien tracé dans la commande
  const line = order.data.order.items.find((i) => i.productId === productId);
  assert.equal(line.vendorId, res.data.vendor.id);
  assert.equal(line.vendorShopName, 'Boutique Komassi Food');

  // Statistiques du vendeur
  const stats = await reqJson('/api/vendor/stats', { token });
  assert.equal(stats.status, 200);
  assert.equal(stats.data.sales.grossAmount, 55000);
  assert.equal(stats.data.sales.commissionAmount, 5000);
  assert.equal(stats.data.sales.earnedAmount, 50000);
  assert.equal(stats.data.sales.balanceToReceive, 50000);
  assert.equal(stats.data.sales.unitsSold, 2);
  assert.equal(stats.data.sales.awaitingValidationCount, 1, 'En attente de validation Pèrokadô');
  assert.equal(stats.data.products.live, 1);

  // Stock réellement décrémenté (4 - 2)
  const catalog = await reqJson('/api/catalog');
  assert.equal(catalog.data.products.find((p) => p.id === productId).stock, 2);
});

test('M4. Reversement validé par l’administration : argent reçu + colis reçu, puis paiement Wave', async () => {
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
  assert.equal(orders.data.orders[0].vendorAmount, 40000, 'Le vendeur reçoit son prix');
  assert.equal(orders.data.orders[0].commissionAmount, 4000, 'Pèrokadô garde les 10 % ajoutés');
  assert.equal(orders.data.orders[0].grossAmount, 44000, 'Le client a payé 44 000 F');

  // Dépôt du colis : la livraison est assurée par Pèrokadô, le partenaire a
  // 12 heures après la commande pour déposer son colis.
  assert.equal(orders.data.orders[0].parcelDropOffHours, PARCEL_DROP_OFF_HOURS);
  assert.equal(PARCEL_DROP_OFF_HOURS, 12);
  const deadline = new Date(orders.data.orders[0].parcelDropOffDeadline).getTime();
  const placed = new Date(orders.data.orders[0].createdAt).getTime();
  assert.equal(
    deadline - placed,
    12 * 3600 * 1000,
    'Échéance de dépôt du colis = commande + 12 heures'
  );
  assert.equal(orders.data.orders[0].parcelReceived, false, 'Colis pas encore reçu');
  assert.equal(orders.data.orders[0].moneyReceived, false, 'Argent pas encore validé');

  // Livraison
  const delivered = await reqJson(`/api/admin/orders/${reference}/status`, {
    method: 'PATCH',
    token: adminToken,
    body: { status: 'delivered' },
  });
  assert.equal(delivered.status, 200);

  payouts = await reqJson('/api/vendor/payouts', { token });
  assert.equal(
    payouts.data.payouts[0].status,
    'pending',
    'La livraison seule ne rend PAS le reversement exigible'
  );
  assert.equal(payouts.data.sales.dueAmount, 0);

  // L’administration voit le reversement, avec le numéro Wave du vendeur
  const adminMk = await reqJson('/api/admin/marketplace', { token: adminToken });
  assert.equal(adminMk.status, 200);
  assert.ok(adminMk.data.overview.vendors.active >= 1);
  assert.equal(adminMk.data.overview.money.commissionEarned > 0, true);
  const adminPayout = adminMk.data.payouts.find((p) => p.orderReference === reference);
  assert.ok(adminPayout, 'Le reversement apparaît dans la console d’administration');
  assert.equal(adminPayout.vendorShopName, 'Boutique Yao Quincaillerie');
  assert.ok(adminPayout.payoutPhone, 'Le numéro Wave du vendeur est visible par l’administration');

  // Payer avant validation est refusé
  const tooEarly = await reqJson(`/api/admin/payouts/${adminPayout.id}`, {
    method: 'PATCH',
    token: adminToken,
    body: { status: 'paid' },
  });
  assert.equal(tooEarly.status, 409, 'Paiement refusé tant que les conditions ne sont pas réunies');
  assert.equal(tooEarly.data.code, 'PAYOUT_CONDITIONS_NOT_MET');

  // Condition 1 : l’argent du client est reçu sur le compte Wave de Pèrokadô
  const money = await reqJson(`/api/admin/payouts/${adminPayout.id}/conditions`, {
    method: 'PATCH',
    token: adminToken,
    body: { moneyReceived: true },
  });
  assert.equal(money.status, 200);
  assert.equal(money.data.payout.moneyReceived, true);
  assert.equal(money.data.payout.parcelReceived, false);
  assert.equal(money.data.payout.status, 'pending', 'Une seule condition : pas encore exigible');

  // Condition 2 : le colis du partenaire est reçu → le reversement est validé
  const parcel = await reqJson(`/api/admin/payouts/${adminPayout.id}/conditions`, {
    method: 'PATCH',
    token: adminToken,
    body: { parcelReceived: true },
  });
  assert.equal(parcel.status, 200);
  assert.equal(parcel.data.payout.conditionsMet, true);
  assert.equal(parcel.data.payout.status, 'due', 'Les deux conditions réunies : reversement exigible');
  assert.ok(parcel.data.payout.validatedAt, 'Date de validation enregistrée');
  assert.ok(parcel.data.payout.validatedBy, 'Auteur de la validation enregistré');

  payouts = await reqJson('/api/vendor/payouts', { token });
  assert.equal(payouts.data.payouts[0].status, 'due');
  assert.equal(payouts.data.sales.dueAmount, 40000, 'Le vendeur voit son argent prêt à recevoir');
  assert.equal(payouts.data.sales.readyToReceiveCount, 1);

  // Envoi Wave au vendeur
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
  assert.equal(payouts.data.sales.paidAmount, 40000);
  assert.equal(payouts.data.sales.balanceToReceive, 0, 'Plus rien à reverser une fois payé');

  // Retirer une condition sur un reversement déjà payé est refusé
  const locked = await reqJson(`/api/admin/payouts/${adminPayout.id}/conditions`, {
    method: 'PATCH',
    token: adminToken,
    body: { moneyReceived: false },
  });
  assert.equal(locked.status, 409, 'Un reversement payé est verrouillé');
  assert.equal(locked.data.code, 'PAYOUT_ALREADY_PAID');

  // Un vendeur ne peut pas valider ses propres conditions
  const forbidden = await reqJson(`/api/admin/payouts/${adminPayout.id}/conditions`, {
    method: 'PATCH',
    token,
    body: { moneyReceived: true, parcelReceived: true },
  });
  assert.equal(forbidden.status, 403, 'Réservé à l’administration');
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
  assert.equal(listA.data.products[0].vendorBasePrice, 10000, 'Prix du vendeur inchangé');
  assert.equal(listA.data.products[0].price, 11000, 'Prix affiché toujours majoré de 10 %');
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

test('M9. Commission négociable : 15 % ajoutés au prix dès la vente suivante, sans effet rétroactif', async () => {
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
  assert.equal(p1.grossAmount, 22000, 'Le client paie 20 000 F + 10 %');
  assert.equal(p1.commissionAmount, 2000);
  assert.equal(p1.vendorAmount, 20000, 'Le vendeur reçoit son prix');

  // L’administration négocie la commission à 15 %
  const updated = await reqJson(`/api/admin/vendors/${res.data.vendor.id}`, {
    method: 'PATCH',
    token: adminToken,
    body: { status: 'active', commissionPercent: 15 },
  });
  assert.equal(updated.status, 200);
  assert.equal(updated.data.vendor.commissionBps, 1500);

  // Le prix AFFICHÉ est recalculé immédiatement (20 000 F + 15 % = 23 000 F),
  // sans délai : le vendeur, lui, reçoit toujours ses 20 000 F.
  const afterRate = await reqJson('/api/catalog');
  const repriced = afterRate.data.products.find((p) => p.id === productId);
  assert.equal(repriced.price, 23000, 'Prix affiché recalculé au nouveau taux');

  // Nouvelle vente à 15 %
  const order2 = await reqJson('/api/orders', {
    method: 'POST',
    body: orderPayloadFor([{ productId, quantity: 1 }]),
  });
  assert.equal(order2.status, 201);
  payouts = await reqJson('/api/vendor/payouts', { token });
  const p2 = payouts.data.payouts.find((p) => p.orderReference === order2.data.order.reference);
  assert.equal(p2.grossAmount, 23000);
  assert.equal(p2.commissionAmount, 3000, '15 % ajoutés au prix du vendeur');
  assert.equal(p2.vendorAmount, 20000, 'Le vendeur reçoit toujours son prix');

  // La première vente reste à 10 % (aucun recalcul rétroactif)
  p1 = payouts.data.payouts.find((p) => p.orderReference === order1.data.order.reference);
  assert.equal(p1.commissionAmount, 2000, 'La première vente garde son taux de 10 %');
  assert.equal(p1.vendorAmount, 20000);

  // Le vendeur voit son taux
  const stats = await reqJson('/api/vendor/stats', { token });
  assert.equal(stats.data.vendor.commissionBps, 1500);
  assert.equal(stats.data.sales.grossAmount, 45000, '22 000 F + 23 000 F encaissés');
  assert.equal(stats.data.sales.commissionAmount, 5000, '2 000 F + 3 000 F pour Pèrokadô');
  assert.equal(stats.data.sales.earnedAmount, 40000, '2 × 20 000 F pour le vendeur');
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

test('M11. Gestion autonome : prix, stock, trois vues avec leurs coloris et numéro Wave', async () => {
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
  assert.equal(updated.data.product.vendorBasePrice, 22500, 'Nouveau prix saisi par le vendeur');
  assert.equal(updated.data.product.price, 24750, 'Prix affiché = 22 500 F + 10 %');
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

  // ---------------------------------------------------------------------
  // TROIS VUES par article (trois variantes de coloris du même produit) :
  // les emplacements 2 et 3 sont ouverts au vendeur exactement comme le 1er.
  // ---------------------------------------------------------------------
  for (const slot of [2, 3]) {
    const extra = await fetch(
      `${baseUrl}/api/vendor/products/${encodeURIComponent(product.id)}/photo?slot=${slot}`,
      {
        method: 'PUT',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'image/jpeg' },
        body: jpegBytes,
      }
    );
    assert.equal(extra.status, 200, `Le vendeur peut téléverser la vue ${slot}`);
    const data = await extra.json();
    assert.deepEqual(
      data.product.uploadedPhotoSlots,
      [true, slot >= 2, slot >= 3],
      `Emplacements remplis après la vue ${slot}`
    );
  }

  // Libellé de chaque vue (le coloris), renvoyé avec l'article
  const labelled = await reqJson(`/api/vendor/products/${product.id}`, {
    method: 'PUT',
    token,
    body: {
      name: 'Chaussures de sécurité renforcées',
      category: 'quincaillerie-btp',
      price: 22500,
      stock: 8,
      active: true,
      photoLabels: ['Noir', 'Rouge', 'Beige'],
    },
  });
  assert.equal(labelled.status, 200);
  assert.deepEqual(labelled.data.product.photoLabels, ['Noir', 'Rouge', 'Beige']);

  // Le site marchand affiche immédiatement les 3 vues et leurs coloris,
  // sans rien divulguer du fonctionnement des reversements.
  const publicCatalog = await reqJson('/api/catalog');
  const publicProduct = publicCatalog.data.products.find((p) => p.id === product.id);
  assert.ok(publicProduct, 'Article visible publiquement');
  assert.equal(publicProduct.galleryUrls.length, 3, 'Les trois vues sont publiées');
  assert.deepEqual(publicProduct.photoLabels, ['Noir', 'Rouge', 'Beige'], 'Coloris publiés');
  assert.equal(publicProduct.price, 24750);
  assert.equal(publicProduct.vendorBasePrice, undefined, 'Prix du vendeur non publié');
  // Chaque vue a sa propre URL anti-cache : un remplacement est visible aussitôt.
  assert.equal(new Set(publicProduct.galleryUrls).size, 3, 'Trois URL distinctes');
  assert.ok(
    publicProduct.galleryUrls.every((u) => u.includes('/photo')),
    'Les vues servies par l’API photo'
  );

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

test('M13. Code promo : jamais appliqué au prix d’un article partenaire', async () => {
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
  assert.equal(created.data.product.price, 44000, 'Prix affiché = 40 000 F + 10 %');

  // Pèrokadô lance une promotion de 10 %
  const code = `PROMO${Date.now().toString().slice(-6)}`;
  const promo = await reqJson('/api/admin/promos', {
    method: 'POST',
    token: adminToken,
    body: { code, discountType: 'percent', discountValue: 10, minSubtotal: 1000, description: 'Promo test partenaire' },
  });
  assert.ok(promo.status === 200 || promo.status === 201, JSON.stringify(promo.data));

  // Un panier qui ne contient QUE l’article partenaire : le code est refusé,
  // car le prix du vendeur ne peut pas être bradé à sa place.
  const refused = await reqJson('/api/orders', {
    method: 'POST',
    body: orderPayloadFor([{ productId, quantity: 1 }], { promoCode: code }),
  });
  assert.equal(refused.status, 400, JSON.stringify(refused.data));
  assert.equal(refused.data.code, 'PROMO_NOT_ELIGIBLE');

  // La validation du code depuis le panier annonce la même chose
  const validated = await reqJson('/api/promos/validate', {
    method: 'POST',
    body: { code, subtotal: 44000, eligibleSubtotal: 0 },
  });
  assert.equal(validated.status, 400);
  assert.equal(validated.data.code, 'PROMO_NOT_ELIGIBLE');

  // Panier mixte : la remise porte uniquement sur l’article Pèrokadô.
  const catalog = await reqJson('/api/catalog');
  const house = catalog.data.products.find((p) => !p.vendorId && p.stock > 2);
  assert.ok(house, 'Le catalogue contient un article Pèrokadô disponible');

  const order = await reqJson('/api/orders', {
    method: 'POST',
    body: orderPayloadFor([{ productId, quantity: 1 }, { productId: house.id, quantity: 1 }], {
      promoCode: code,
    }),
  });
  assert.equal(order.status, 201, JSON.stringify(order.data));
  const placed = order.data.order;
  assert.equal(placed.subtotal, 44000 + house.price, 'Sous-total = article partenaire + article maison');
  assert.equal(
    placed.discountAmount,
    Math.round((house.price * 10) / 100),
    'La remise de 10 % ne porte que sur l’article Pèrokadô'
  );

  const partnerLine = placed.items.find((i) => i.productId === productId);
  assert.equal(partnerLine.discountShare, 0, 'Aucune remise sur la ligne partenaire');
  assert.equal(partnerLine.netLineTotal, 44000, 'Le prix du partenaire est intégralement encaissé');

  const houseLine = placed.items.find((i) => i.productId === house.id);
  assert.equal(houseLine.discountShare, placed.discountAmount, 'La remise porte sur la ligne maison');

  const payouts = await reqJson('/api/vendor/payouts', { token: vendorToken });
  const payout = payouts.data.payouts.find((p) => p.orderReference === placed.reference);
  assert.ok(payout, 'La ligne de reversement est journalisée');
  assert.equal(payout.grossAmount, 44000, 'Assiette = prix affiché, non remisé');
  assert.equal(payout.commissionAmount, 4000, 'Pèrokadô garde ses 10 %');
  assert.equal(payout.vendorAmount, 40000, 'Le vendeur reçoit l’intégralité de son prix');
  assert.equal(payout.grossAmount, payout.commissionAmount + payout.vendorAmount);

  await reqJson(`/api/admin/promos/${code}`, { method: 'DELETE', token: adminToken });
  await reqJson(`/api/vendor/products/${productId}`, { method: 'DELETE', token: vendorToken });
});

test('M14. Modèle « commission ajoutée » : arrondis, bornes et reversement jamais négatif', () => {
  // 10 % ajoutés au prix du vendeur, arrondi au franc supérieur
  const cases = [
    [25000, 1000, 2500, 27500],
    [40000, 1000, 4000, 44000],
    [999, 1000, 100, 1099],
    [1, 1000, 1, 2],
    [10000, 0, 0, 10000],
    [10000, 5000, 5000, 15000],
    [20000, 1500, 3000, 23000],
    [12345, 1000, 1235, 13580],
  ];
  for (const [base, bps, commission, publicPrice] of cases) {
    const r = computeMarketplacePrice(base, bps);
    assert.equal(r.commission, commission, `commission ajoutée sur ${base} @ ${bps} pb`);
    assert.equal(r.publicPrice, publicPrice, `prix affiché pour ${base} @ ${bps} pb`);
    assert.equal(r.basePrice, base);
    assert.ok(r.commission >= (base * bps) / 10000, 'Jamais moins que le taux annoncé');
  }
  // Bornes de sécurité
  assert.equal(computeMarketplacePrice(10000, 99999).commissionBps, 5000);
  assert.equal(computeMarketplacePrice(10000, -50).commissionBps, 0);
  assert.equal(computeMarketplacePrice('abc', 1000).publicPrice, 0);

  // Répartition d'une ligne : le vendeur reçoit son prix, jamais plus que ce
  // qui est encaissé, et la somme reste exacte au franc près.
  const splits = [
    [27500, 25000, 25000, 2500],
    [55000, 50000, 50000, 5000],
    [44000, 40000, 40000, 4000],
    [23000, 20000, 20000, 3000],
    [19000, 20000, 19000, 0],
  ];
  for (const [gross, base, vendorAmount, commission] of splits) {
    const r = computeMarketplaceLineSplit(gross, base);
    assert.equal(r.vendorAmount, vendorAmount, `part du vendeur pour ${gross} (base ${base})`);
    assert.equal(r.commission, commission, `commission pour ${gross} (base ${base})`);
    assert.equal(r.vendorAmount + r.commission, gross, 'Aucun franc perdu ni créé');
    assert.ok(r.commission >= 0, 'Commission jamais négative');
  }
});

test('M15. Numéro Wave du vendeur obligatoire pour recevoir ses fonds', async () => {
  const { res } = await registerVendor({ shopName: 'Boutique Wave' });
  const token = res.data.token;
  const vendorId = res.data.vendor.id;
  assert.ok(
    String(res.data.vendor.payoutPhone || '').replace(/\D/g, '').length >= 8,
    'Numéro Wave repris (et normalisé) à l’inscription'
  );

  // Un numéro Wave invalide est refusé dans le profil
  const bad = await reqJson('/api/vendor/profile', {
    method: 'PUT',
    token,
    body: {
      shopName: 'Boutique Wave',
      ownerName: 'Konan Yao',
      phone: res.data.vendor.phone,
      city: 'Daloa',
      country: 'CI',
      email: '',
      description: '',
      payoutPhone: '12',
    },
  });
  assert.equal(bad.status, 400, 'Numéro Wave trop court refusé');

  // Un numéro vide est refusé : sans lui, aucun reversement n’est possible
  const empty = await reqJson('/api/vendor/profile', {
    method: 'PUT',
    token,
    body: {
      shopName: 'Boutique Wave',
      ownerName: 'Konan Yao',
      phone: res.data.vendor.phone,
      city: 'Daloa',
      country: 'CI',
      email: '',
      description: '',
      payoutPhone: '',
    },
  });
  assert.equal(empty.status, 400, 'Numéro Wave obligatoire');

  // Un format international est accepté
  const ok = await reqJson('/api/vendor/profile', {
    method: 'PUT',
    token,
    body: {
      shopName: 'Boutique Wave',
      ownerName: 'Konan Yao',
      phone: res.data.vendor.phone,
      city: 'Daloa',
      country: 'CI',
      email: '',
      description: '',
      payoutPhone: '+225 05 46 69 74 78',
    },
  });
  assert.equal(ok.status, 200, JSON.stringify(ok.data));
  assert.equal(
    String(ok.data.vendor.payoutPhone).replace(/\D/g, ''),
    '2250546697478',
    'Numéro Wave international accepté et normalisé'
  );

  // Paiement impossible si le numéro Wave disparaît (cas défensif)
  const created = await reqJson('/api/vendor/products', {
    method: 'POST',
    token,
    body: { name: 'Article test Wave', category: 'maison', price: 10000, stock: 2 },
  });
  const order = await reqJson('/api/orders', {
    method: 'POST',
    body: orderPayloadFor([{ productId: created.data.product.id, quantity: 1 }]),
  });
  assert.equal(order.status, 201);

  // Le numéro Wave du vendeur n’est JAMAIS publié sur le site marchand
  const shops = await reqJson('/api/marketplace/boutiques');
  const publicVendor = shops.data.vendors.find((v) => v.id === vendorId);
  assert.ok(publicVendor, 'Boutique visible dans l’annuaire dès qu’un article est en ligne');
  assert.equal(publicVendor.payoutPhone, '', 'Numéro Wave non publié');
  assert.equal(publicVendor.phone, '', 'Téléphone non publié');
  assert.equal(publicVendor.email, '', 'E-mail non publié');

  const db = await store.ensureReady();
  await db.query(`UPDATE vendors SET payout_phone = '', phone = '' WHERE id = $1`, [vendorId]);
  const payouts = await reqJson('/api/admin/payouts', { token: adminToken });
  const payout = payouts.data.payouts.find((p) => p.orderReference === order.data.order.reference);
  await reqJson(`/api/admin/payouts/${payout.id}/conditions`, {
    method: 'PATCH',
    token: adminToken,
    body: { moneyReceived: true, parcelReceived: true },
  });
  const blocked = await reqJson(`/api/admin/payouts/${payout.id}`, {
    method: 'PATCH',
    token: adminToken,
    body: { status: 'paid' },
  });
  assert.equal(blocked.status, 409, 'Paiement bloqué sans numéro Wave');
  assert.equal(blocked.data.code, 'PAYOUT_PHONE_MISSING');

  const settleBlocked = await reqJson(`/api/admin/vendors/${vendorId}/settle`, {
    method: 'POST',
    token: adminToken,
  });
  assert.equal(settleBlocked.status, 409, 'Règlement groupé bloqué sans numéro Wave');

  await reqJson(`/api/vendor/products/${created.data.product.id}`, { method: 'DELETE', token });
});
