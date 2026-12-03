// ==============================================================================
// PÈRÔKADÔ — Test de la migration « commission AJOUTÉE au prix du partenaire »
//
// La production contenait déjà des articles partenaires publiés sous l'ancien
// modèle déductif (un `price` saisi par le commerçant, pas de
// `vendor_base_price`). Sans migration, ces articles resteraient hors du
// nouveau modèle : la part du vendeur serait recalculée sur une base absente et
// Pèrokadô ne prendrait aucune commission sur ces ventes.
//
// Ce test vérifie, sur une vraie base, que :
//   1. le prix déjà saisi par le partenaire devient SON prix (ce qu'il reçoit),
//   2. le prix affiché est recalculé = prix du partenaire + sa commission,
//   3. les articles de la maison Pèrokadô ne sont jamais touchés,
//   4. la migration ne passe qu'une seule fois : un prix modifié ensuite par le
//      commerçant ou par l'administration n'est jamais réécrit.
// ==============================================================================
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import crypto from 'node:crypto';
import { createDatabaseAdapter, createStore } from '../server/store.js';
import './helpers/jeko-test-setup.js';
import { createApp } from '../server/app.js';

process.env.ADMIN_PASSWORD = 'TestAdminStrongPassword!2026';
process.env.SESSION_SECRET = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
process.env.WAVE_WEBHOOK_SECRET = 'whsec_test_wave_secret_2026';

const MARKER = 'marketplace_additive_pricing_v1';

let adapter;
let store;
let server;
let baseUrl;
let adminToken;
let vendorProductId;
let houseProduct;

before(async () => {
  adapter = await createDatabaseAdapter('');
  store = createStore(() => adapter);
  await store.ensureReady();
  const app = createApp({ store, production: false, serveStatic: false });
  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;

  const login = await reqJson('/api/admin/login', {
    method: 'POST',
    body: { credential: process.env.ADMIN_PASSWORD },
  });
  assert.equal(login.status, 200, 'Connexion administrateur requise');
  adminToken = login.data.token;

  // Un article partenaire publié sous le NOUVEAU modèle, puis ramené à l'état
  // d'un article publié sous l'ancien modèle (pas de prix de base).
  const phone = `07${String(Date.now()).slice(-8)}`;
  const register = await reqJson('/api/vendor/register', {
    method: 'POST',
    body: {
      shopName: 'Boutique Héritage Audit',
      ownerName: 'Aminata Héritage',
      phone,
      password: 'mot-de-passe-heritage-2026',
      payoutPhone: '0546697478',
      city: 'Daloa',
      description: 'Boutique de test de la migration',
    },
  });
  assert.equal(register.status, 201, `Inscription vendeur : ${JSON.stringify(register.data)}`);
  const vendorToken = register.data.token;

  const created = await reqJson('/api/vendor/products', {
    method: 'POST',
    token: vendorToken,
    body: {
      name: 'Sac à main héritage — migration',
      category: 'mode',
      price: 25000,
      stock: 4,
      shortDescription: 'Article publié avant le modèle « commission ajoutée ».',
      description: 'Article de test utilisé uniquement par la suite de tests.',
    },
  });
  assert.equal(created.status, 201, `Publication : ${JSON.stringify(created.data)}`);
  vendorProductId = created.data.product.id;

  const { rows: house } = await adapter.query(
    `SELECT id, price FROM products WHERE vendor_id IS NULL ORDER BY id LIMIT 1`
  );
  assert.ok(house.length > 0, 'Au moins un article de la maison Pèrokadô est attendu');
  houseProduct = { id: house[0].id, price: Number(house[0].price) };
});

after(async () => {
  if (server) await new Promise((resolve) => server.close(resolve));
  if (adapter) await adapter.close().catch(() => {});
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
  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text.slice(0, 400);
  }
  return { status: res.status, data };
}

/** Relance l'initialisation complète de la base (migrations comprises). */
async function reinitialiser() {
  const nouveau = createStore(() => adapter);
  await nouveau.ensureReady();
  return nouveau;
}

async function lireArticle(id) {
  const { rows } = await adapter.query(
    `SELECT price, compare_at_price, vendor_base_price, vendor_base_compare_price
       FROM products WHERE id = $1`,
    [id]
  );
  assert.equal(rows.length, 1, `Article ${id} introuvable`);
  return rows[0];
}

test('M16 — un article partenaire publié avant le modèle additif est migré', async (t) => {
  await t.test('état initial : le nouveau modèle s’applique dès la publication', async () => {
    const avant = await lireArticle(vendorProductId);
    assert.equal(Number(avant.vendor_base_price), 25000, 'prix déclaré par le partenaire');
    assert.equal(Number(avant.price), 27500, '25 000 + 10 % = 27 500 F affichés');
  });

  await t.test('retour à l’état hérité : un prix saisi, aucune base', async () => {
    await adapter.query(
      `UPDATE products
          SET price = 20000,
              compare_at_price = 24000,
              vendor_base_price = NULL,
              vendor_base_compare_price = NULL
        WHERE id = $1`,
      [vendorProductId]
    );
    await adapter.query(`DELETE FROM store_settings WHERE key = $1`, [MARKER]);
    const heritage = await lireArticle(vendorProductId);
    assert.equal(heritage.vendor_base_price, null, 'article hérité : pas de prix de base');
  });

  await t.test('la migration transforme le prix saisi en prix du partenaire', async () => {
    await reinitialiser();
    const apres = await lireArticle(vendorProductId);
    assert.equal(
      Number(apres.vendor_base_price),
      20000,
      'le prix déjà saisi devient ce que le partenaire reçoit'
    );
    assert.equal(
      Number(apres.vendor_base_compare_price),
      24000,
      'le prix barré déjà saisi devient le prix barré du partenaire'
    );
    assert.equal(Number(apres.price), 22000, '20 000 + 10 % = 22 000 F affichés');
    assert.equal(Number(apres.compare_at_price), 26400, '24 000 + 10 % = 26 400 F barrés');
  });

  await t.test('les articles de la maison Pèrokadô ne bougent pas', async () => {
    const { rows } = await adapter.query(`SELECT price FROM products WHERE id = $1`, [
      houseProduct.id,
    ]);
    assert.equal(
      Number(rows[0].price),
      houseProduct.price,
      'un article sans vendeur ne doit jamais être re-tarifé par la migration'
    );
  });

  await t.test('le marqueur est posé : la migration ne repasse plus', async () => {
    const { rows } = await adapter.query(`SELECT key FROM store_settings WHERE key = $1`, [MARKER]);
    assert.equal(rows.length, 1, 'marqueur de migration absent');
  });

  await t.test('un prix modifié après la migration n’est jamais réécrit', async () => {
    await adapter.query(`UPDATE products SET price = 12345 WHERE id = $1`, [vendorProductId]);
    await reinitialiser();
    const apres = await lireArticle(vendorProductId);
    assert.equal(
      Number(apres.price),
      12345,
      'la migration est à passage unique : elle n’écrase pas les modifications ultérieures'
    );
    assert.equal(Number(apres.vendor_base_price), 20000, 'le prix du partenaire est conservé');
  });

  await t.test('la commission d’une vente héritage migrée revient au partenaire', async () => {
    // Après migration, une commande sur cet article reverse bien le prix du
    // partenaire (et non la totalité du prix payé, ce qui serait une perte de
    // commission pour Pèrokadô).
    await adapter.query(
      `UPDATE products SET price = 22000, stock = 4, active = TRUE, vendor_status = 'approved'
        WHERE id = $1`,
      [vendorProductId]
    );
    const { rows: vendeurs } = await adapter.query(
      `SELECT id FROM vendors WHERE slug LIKE '%heritage%' OR shop_name LIKE '%Héritage%' LIMIT 1`
    );
    assert.equal(vendeurs.length, 1, 'boutique partenaire de test introuvable');
    await adapter.query(`UPDATE vendors SET status = 'active' WHERE id = $1`, [vendeurs[0].id]);

    const commande = await reqJson('/api/orders', {
      method: 'POST',
      body: {
        requestId: `req-mig-${crypto.randomBytes(8).toString('hex')}`,
        customerName: 'Client Migration',
        customerPhone: '0707070707',
        cityZoneId: 'daloa-commune',
        neighborhood: 'Lobia',
        deliverySlot: 'matin',
        paymentMethod: 'orange',
        waveSenderPhone: '0707070707',
        waveTransactionRef: 'TWAVE-MIG-001',
        items: [{ productId: vendorProductId, quantity: 1 }],
      },
    });
    assert.equal(commande.status, 201, `Commande : ${JSON.stringify(commande.data)}`);
    const reference = commande.data.order.reference;

    const { rows: reversements } = await adapter.query(
      `SELECT gross_amount, commission_amount, vendor_amount, status
         FROM vendor_payouts WHERE order_reference = $1`,
      [reference]
    );
    assert.equal(reversements.length, 1, 'aucun reversement journalisé pour l’article migré');
    const ligne = reversements[0];
    assert.equal(Number(ligne.gross_amount), 22000, 'montant payé par le client');
    assert.equal(Number(ligne.vendor_amount), 20000, 'le partenaire reçoit son prix');
    assert.equal(Number(ligne.commission_amount), 2000, 'Pèrokadô conserve les 10 % ajoutés');
    assert.equal(ligne.status, 'pending', 'en attente des deux validations');
  });
});
