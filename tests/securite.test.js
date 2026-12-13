// ==============================================================================
// PÈRÔKADÔ — Tests de SÉCURITÉ (anti-intrusion)
// Vérifie les barrières réellement exposées sur Internet : en-têtes durcis,
// anti-CSRF (Sec-Fetch-Site / Origin), cookies de session, cloisonnement des
// rôles (agent ≠ administrateur), politique de mot de passe, validation des
// entrées et absence de fuite de secret dans les diagnostics.
// ==============================================================================
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import crypto from 'node:crypto';

import { createDatabaseAdapter, createStore } from '../server/store.js';
import { createApp } from '../server/app.js';
import { checkPasswordPolicy } from '../server/security.js';

process.env.ADMIN_PASSWORD = 'TestAdminStrongPassword!2026';
process.env.SESSION_SECRET = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
delete process.env.PUBLIC_ORIGIN;
delete process.env.JEKO_ENABLED;

let store;
let server;
let baseUrl;
let adminToken;

function uniquePhone() {
  return `07${crypto.randomBytes(4).readUInt32BE(0).toString().padStart(8, '0').slice(0, 8)}`;
}

async function startApp() {
  const localStore = createStore(() => createDatabaseAdapter(''));
  await localStore.ensureReady();
  const app = createApp({ store: localStore, production: true, serveStatic: false });
  const localServer = http.createServer(app);
  await new Promise((resolve) => localServer.listen(0, '127.0.0.1', resolve));
  const { port } = localServer.address();
  return { store: localStore, server: localServer, baseUrl: `http://127.0.0.1:${port}` };
}

async function reqJson(path, { method = 'GET', body, token, headers: extraHeaders } = {}) {
  const headers = { ...(extraHeaders || {}) };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data, headers: res.headers };
}

before(async () => {
  const started = await startApp();
  store = started.store;
  server = started.server;
  baseUrl = started.baseUrl;

  const login = await reqJson('/api/admin/login', {
    method: 'POST',
    body: { credential: process.env.ADMIN_PASSWORD },
  });
  assert.equal(login.status, 200);
  adminToken = login.data.token;
});

after(async () => {
  if (server) await new Promise((resolve) => server.close(resolve));
  if (store) await store.close();
});

// ------------------------------------------------------------------------------
// 1. En-têtes HTTP
// ------------------------------------------------------------------------------
test('S1. En-têtes durcis : CSP sans cadre externe, nosniff, référent restreint', async () => {
  const res = await reqJson('/api/health');
  assert.equal(res.status, 200);

  const csp = res.headers.get('content-security-policy') || '';
  assert.match(csp, /default-src 'self'/);
  assert.match(csp, /object-src 'none'/);
  assert.match(csp, /frame-ancestors 'self'/);
  assert.doesNotMatch(csp, /e2b\.app|arena\.ai/, 'Aucun site tiers ne peut encadrer la boutique en production');
  assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(res.headers.get('x-powered-by'), null, 'La pile serveur ne doit pas être révélée');
  assert.equal(res.headers.get('x-permitted-cross-domain-policies'), 'none');
  assert.match(res.headers.get('referrer-policy') || '', /strict-origin-when-cross-origin/);
});

// ------------------------------------------------------------------------------
// 2. Anti-CSRF
// ------------------------------------------------------------------------------
test('S2. Anti-CSRF : un appel inter-sites est refusé même sans en-tête Origin', async () => {
  const res = await reqJson('/api/orders', {
    method: 'POST',
    headers: { 'Sec-Fetch-Site': 'cross-site' },
    body: {},
  });
  assert.equal(res.status, 403);
  assert.match(res.data.error, /CSRF/);

  const evilOrigin = await reqJson('/api/orders', {
    method: 'POST',
    headers: { Origin: 'https://pirate.example.com' },
    body: {},
  });
  assert.equal(evilOrigin.status, 403);
});

test('S3. Anti-CSRF : une origine légitime passe la barrière (refus métier, pas refus CSRF)', async () => {
  const host = new URL(baseUrl).host;
  const res = await reqJson('/api/reviews', {
    method: 'POST',
    headers: { Origin: `http://${host}` },
    body: {},
  });
  assert.notEqual(res.status, 403);
  assert.equal(res.status, 400, 'La requête est bien allée jusqu’à la validation des données');
});

// ------------------------------------------------------------------------------
// 3. Sessions
// ------------------------------------------------------------------------------
test('S4. Cookie de session : HttpOnly, SameSite=Lax, Secure en production', async () => {
  const res = await reqJson('/api/admin/login', {
    method: 'POST',
    body: { credential: process.env.ADMIN_PASSWORD },
  });
  assert.equal(res.status, 200);
  const cookie = res.headers.get('set-cookie') || '';
  assert.match(cookie, /pkd_session=/);
  assert.match(cookie, /HttpOnly/);
  assert.match(cookie, /SameSite=Lax/);
  assert.match(cookie, /Secure/);
  assert.match(cookie, /Path=\//);
});

test('S5. Jeton de session falsifié ou absent : accès refusé', async () => {
  const forged = `${adminToken.split('.')[0]}.${'a'.repeat(43)}`;
  const forgedRes = await reqJson('/api/admin/overview', { token: forged });
  assert.equal(forgedRes.status, 401);

  const anonymous = await reqJson('/api/admin/overview');
  assert.equal(anonymous.status, 401);
});

// ------------------------------------------------------------------------------
// 4. Cloisonnement des rôles
// ------------------------------------------------------------------------------
test('S6. Un agent ne peut pas atteindre les données financières ni le diagnostic de sécurité', async () => {
  const created = await reqJson('/api/admin/agents', {
    method: 'POST',
    token: adminToken,
    body: { name: 'Agent Sécurité', phone: '0500119988' },
  });
  assert.equal(created.status, 201);
  const agentCode = created.data.created.plainCode;

  const agentLogin = await reqJson('/api/admin/login', {
    method: 'POST',
    body: { credential: agentCode },
  });
  assert.equal(agentLogin.status, 200);
  const agentToken = agentLogin.data.token;

  for (const path of ['/api/admin/payouts', '/api/admin/marketplace', '/api/admin/security']) {
    const res = await reqJson(path, { token: agentToken });
    assert.equal(res.status, 403, `${path} doit être réservé à l’administrateur principal`);
  }

  // Un vendeur ne peut pas non plus pénétrer la console d'administration.
  const vendor = await reqJson('/api/vendor/register', {
    method: 'POST',
    body: {
      shopName: 'Boutique Cloisonnement',
      ownerName: 'Commerçant Test',
      phone: uniquePhone(),
      password: 'motdepasse-solide-2026',
    },
  });
  assert.equal(vendor.status, 201);
  const vendorOnAdmin = await reqJson('/api/admin/overview', { token: vendor.data.token });
  assert.equal(vendorOnAdmin.status, 403);
});

// ------------------------------------------------------------------------------
// 5. Mots de passe
// ------------------------------------------------------------------------------
test('S7. Politique de mot de passe vendeur : les mots de passe faibles sont refusés', async () => {
  assert.equal(checkPasswordPolicy('123456').ok, false);
  assert.equal(checkPasswordPolicy('motdepasse').ok, false);
  assert.equal(checkPasswordPolicy('aaaaaaaaaa').ok, false);
  assert.equal(checkPasswordPolicy('1234567890').ok, false);
  assert.equal(checkPasswordPolicy('motdepasse-solide-2026').ok, true);

  const weak = await reqJson('/api/vendor/register', {
    method: 'POST',
    body: {
      shopName: 'Boutique Mot de passe faible',
      ownerName: 'Commerçant Test',
      phone: uniquePhone(),
      password: '123456',
    },
  });
  assert.equal(weak.status, 400);
  assert.match(weak.data.error, /Mot de passe/);
});

test('S8. Un mot de passe vendeur n’est jamais stocké ni renvoyé en clair', async () => {
  const phone = uniquePhone();
  const created = await reqJson('/api/vendor/register', {
    method: 'POST',
    body: {
      shopName: 'Boutique Hachage',
      ownerName: 'Commerçant Test',
      phone,
      password: 'phrase-secrete-2026',
    },
  });
  assert.equal(created.status, 201);
  const serialized = JSON.stringify(created.data);
  assert.ok(!serialized.includes('phrase-secrete-2026'));
  assert.ok(!/password_hash|passwordHash/.test(serialized));

  const { rows } = await store.ensureReady().then((db) =>
    db.query(`SELECT password_hash FROM vendors WHERE id = $1`, [created.data.vendor.id])
  );
  assert.equal(rows.length, 1);
  assert.match(rows[0].password_hash, /^scrypt\$/);
  assert.ok(!rows[0].password_hash.includes('phrase-secrete-2026'));
});

// ------------------------------------------------------------------------------
// 6. Validation des entrées
// ------------------------------------------------------------------------------
test('S9. Une URL de visuel active (javascript:) ou un numéro WhatsApp fantaisiste sont rejetés', async () => {
  const badImage = await reqJson('/api/admin/products', {
    method: 'POST',
    token: adminToken,
    body: {
      name: 'Produit Test Sécurité',
      category: 'high-tech',
      price: 5000,
      stock: 3,
      imageUrl: 'javascript:alert(document.cookie)',
    },
  });
  assert.equal(badImage.status, 400);

  const badWhatsapp = await reqJson('/api/admin/settings', {
    method: 'PUT',
    token: adminToken,
    body: {
      whatsappNumber: 'javascript:alert(1)',
      shippingDisclaimer: 'Le tarif dépend de la taille et du poids de la marchandise.',
      announcementBanner: '',
      storeOpen: true,
    },
  });
  assert.equal(badWhatsapp.status, 400);
});

test('S10. Webhook Jèko : signature absente ou invalide refusée', async () => {
  const res = await fetch(`${baseUrl}/api/webhooks/jeko`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Jeko-Signature': 'a'.repeat(64) },
    body: JSON.stringify({ transactionType: 'payment', status: 'success' }),
  });
  assert.equal(res.status, 401);
});

test('S11. Route API inconnue : 404 JSON, jamais de trace technique', async () => {
  const res = await reqJson('/api/route-inconnue');
  assert.equal(res.status, 404);
  assert.match(res.data.error, /introuvable/i);
  assert.equal(res.data.stack, undefined);
});

// ------------------------------------------------------------------------------
// 7. Diagnostic sans fuite de secret
// ------------------------------------------------------------------------------
test('S12. Le diagnostic de sécurité ne divulgue jamais la valeur d’un secret', async () => {
  const health = await reqJson('/api/health');
  const serialized = JSON.stringify(health.data);
  assert.ok(!serialized.includes(process.env.SESSION_SECRET));
  assert.ok(!serialized.includes(process.env.ADMIN_PASSWORD));
  // Le diagnostic public ne divulgue pas les détails de configuration.
  assert.equal(health.data.security.ok, true);
  assert.equal(health.data.security.sessionSecret, undefined);
  assert.equal(health.data.security.warnings, undefined);

  const security = await reqJson('/api/admin/security', { token: adminToken });
  assert.equal(security.status, 200);
  assert.ok(Array.isArray(security.data.events));
  assert.equal(security.data.posture.sessionSecret, 'dedicated');
  assert.equal(security.data.posture.adminPassword, 'strong');
  const securityJson = JSON.stringify(security.data);
  assert.ok(!securityJson.includes(process.env.SESSION_SECRET));
  assert.ok(!securityJson.includes(process.env.ADMIN_PASSWORD));
});

test('S13. Les tentatives de connexion échouées sont journalisées', async () => {
  const bad = await reqJson('/api/admin/login', {
    method: 'POST',
    body: { credential: 'mauvais-mot-de-passe-securite' },
  });
  assert.equal(bad.status, 401);

  const security = await reqJson('/api/admin/security', { token: adminToken });
  assert.equal(security.status, 200);
  assert.ok(
    security.data.events.some((event) => event.action === 'auth.login_failed'),
    'L’échec de connexion doit apparaître dans le journal de sécurité'
  );
});

// ------------------------------------------------------------------------------
// 8. Idempotence des commandes
// ------------------------------------------------------------------------------
test('S15. Un requestId connu ne permet pas de lire la commande d’un autre client', async () => {
  const settings = await store.getSettings();
  const zone = settings.deliveryZones[0];
  const payload = {
    requestId: 'req_securite_conflit_001',
    customerName: 'Client Légitime',
    customerPhone: '0708091011',
    cityZoneId: zone.id,
    neighborhood: 'Lobia',
    deliverySlot: 'matin',
    paymentMethod: 'orange',
    items: [{ productId: 'ecouteurs-airpulse-pro', quantity: 1 }],
  };
  const first = await store.placeOrder(payload);
  assert.equal(first.duplicate, false);

  const retry = await store.placeOrder(payload);
  assert.equal(retry.duplicate, true, 'Le même client retrouve sa commande');

  await assert.rejects(
    () => store.placeOrder({ ...payload, customerPhone: '0501020304' }),
    (error) => error.code === 'REQUEST_ID_CONFLICT',
    'Un autre numéro ne doit jamais recevoir la commande existante'
  );
});

test('S16. Suivi de colis : un numéro partageant les 8 derniers chiffres est refusé', async () => {
  const settings = await store.getSettings();
  const zone = settings.deliveryZones[0];
  const created = await store.placeOrder({
    requestId: 'req_securite_tracking_001',
    customerName: 'Client Suivi',
    customerPhone: '0708091011',
    cityZoneId: zone.id,
    neighborhood: 'Lobia',
    deliverySlot: 'matin',
    paymentMethod: 'orange',
    items: [{ productId: 'ecouteurs-airpulse-pro', quantity: 1 }],
  });

  const exact = await store.trackOrder({
    reference: created.order.reference,
    phone: '+225 07 08 09 10 11',
  });
  assert.ok(exact, 'Le vrai numéro retrouve la commande');

  const prefixChanged = await store.trackOrder({
    reference: created.order.reference,
    phone: '0508091011',
  });
  assert.equal(prefixChanged, null, 'Un autre préfixe avec la même fin ne doit pas suffire');
});

// ------------------------------------------------------------------------------
// 9. Force brute (instance dédiée : le limiteur est propre à chaque application)
// ------------------------------------------------------------------------------
test('S14. Force brute sur /api/admin/login : blocage après 10 tentatives', async () => {
  const dedicated = await startApp();
  try {
    const post = async (credential) => {
      const res = await fetch(`${dedicated.baseUrl}/api/admin/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ credential }),
      });
      return res.status;
    };
    const statuses = [];
    for (let i = 0; i < 11; i++) statuses.push(await post(`tentative-force-brute-${i}`));
    assert.equal(statuses.filter((s) => s === 401).length, 10);
    assert.equal(statuses[10], 429, 'La 11e tentative doit être bloquée');
  } finally {
    await new Promise((resolve) => dedicated.server.close(resolve));
    await dedicated.store.close();
  }
});
