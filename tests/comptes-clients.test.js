// ==============================================================================
// PÈRÔKADÔ — Comptes clients (téléphone ivoirien + mot de passe)
// -----------------------------------------------------------------------------
// Couvre :
//   1. l'inscription avec périmètre limité à Daloa + quartiers réels desservis ;
//   2. la connexion sécurisée (scrypt, messages sans fuite d'information,
//      limitation de tentatives, cookies HttpOnly/SameSite/Secure) ;
//   3. la compatibilité avec les comptes Google existants (aucune migration
//      destructrice, aucun doublon) ;
//   4. la commande sans compte, qui reste pleinement disponible ;
//   5. la suppression de compte (mot de passe ou confirmation « SUPPRIMER »)
//      sans casser l'historique de commandes ;
//   6. la migration non destructive de l'ancienne table customer_accounts ;
//   7. les garde-fous d'interface (compte facultatif conservé au panier).
// ==============================================================================
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import crypto from 'node:crypto';
import { readFile } from 'node:fs/promises';

import { createDatabaseAdapter, createStore } from '../server/store.js';
import './helpers/jeko-test-setup.js';
import { createApp } from '../server/app.js';

process.env.ADMIN_PASSWORD = 'TestAdminStrongPassword!2026';
process.env.SESSION_SECRET = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
process.env.GOOGLE_CLIENT_ID = 'test-google-client-id.apps.googleusercontent.com';

let store;
let adapter;
let server;
let baseUrl;

const PASSWORD = 'phrase-secrete-daloa-2026';

function uniquePhone() {
  return `07${crypto.randomBytes(4).readUInt32BE(0).toString().padStart(8, '0').slice(0, 8)}`;
}

async function startApp({ production = false } = {}) {
  const localAdapter = await createDatabaseAdapter('');
  const localStore = createStore(() => localAdapter);
  await localStore.ensureReady();
  const app = createApp({
    store: localStore,
    production,
    serveStatic: false,
    googleTokenVerifier: async (credential, audience) => {
      if (credential !== 'test-google-id-token' || audience !== process.env.GOOGLE_CLIENT_ID) {
        throw new Error('Invalid test token');
      }
      return {
        googleSub: 'google-sub-comptes-clients-1',
        email: 'client.google@example.com',
        fullName: 'Awa Konan',
      };
    },
  });
  const localServer = http.createServer(app);
  await new Promise((resolve) => localServer.listen(0, '127.0.0.1', resolve));
  const { port } = localServer.address();
  return {
    store: localStore,
    adapter: localAdapter,
    server: localServer,
    baseUrl: `http://127.0.0.1:${port}`,
  };
}

async function reqJson(path, { method = 'GET', body, cookie, baseUrlOverride } = {}) {
  const headers = {};
  if (cookie) headers.Cookie = cookie;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const res = await fetch(`${baseUrlOverride || baseUrl}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data, headers: res.headers };
}

function registrationPayload(overrides = {}) {
  return {
    lastName: 'Konan',
    firstName: 'Awa',
    phone: uniquePhone(),
    city: 'Daloa',
    neighborhood: 'Lobia',
    password: PASSWORD,
    passwordConfirm: PASSWORD,
    ...overrides,
  };
}

before(async () => {
  const started = await startApp();
  store = started.store;
  adapter = started.adapter;
  server = started.server;
  baseUrl = started.baseUrl;
});

after(async () => {
  if (server) await new Promise((resolve) => server.close(resolve));
  if (store) await store.close();
});

// ------------------------------------------------------------------------------
// 1. Inscription
// ------------------------------------------------------------------------------
test('C1. Inscription valide : session client, cookie sûr, aucun hachage exposé', async () => {
  const phone = uniquePhone();
  const created = await reqJson('/api/auth/register', {
    method: 'POST',
    body: registrationPayload({ phone }),
  });
  assert.equal(created.status, 201, JSON.stringify(created.data));
  assert.equal(created.data.authenticated, true);
  assert.equal(created.data.customer.phone, phone);
  assert.equal(created.data.customer.city, 'Daloa');
  assert.equal(created.data.customer.neighborhood, 'Lobia');
  assert.equal(created.data.customer.hasPassword, true);

  const serialized = JSON.stringify(created.data);
  assert.ok(!serialized.includes(PASSWORD), 'le mot de passe ne doit jamais figurer en réponse');
  assert.ok(!/password_hash|passwordHash/.test(serialized), 'aucun hachage exposé au client');

  const cookie = created.headers.get('set-cookie') || '';
  assert.match(cookie, /pkd_customer=/);
  assert.match(cookie, /HttpOnly/);
  assert.match(cookie, /SameSite=Lax/);
  assert.match(cookie, /Path=\//);

  // La session ouverte avec ce cookie est bien reconnue.
  const session = await reqJson('/api/customer/session', { cookie });
  assert.equal(session.status, 200);
  assert.equal(session.data.authenticated, true);
  assert.equal(session.data.customer.id, created.data.customer.id);
  assert.ok(!JSON.stringify(session.data).includes(PASSWORD));

  // Jamais de stockage en clair : hachage scrypt en base.
  const { rows } = await adapter.query(
    `SELECT password_hash, auth_method, phone_norm FROM customer_accounts WHERE phone_norm = $1`,
    [phone.replace(/\D/g, '').startsWith('0') ? '225' + phone.replace(/\D/g, '') : phone]
  );
  assert.equal(rows.length, 1, 'le compte existe en base');
  assert.match(rows[0].password_hash, /^scrypt\$/);
  assert.ok(!rows[0].password_hash.includes(PASSWORD));
  assert.equal(rows[0].auth_method, 'password');
});

test('C2. Validation stricte : téléphone ivoirien, ville Daloa, quartiers desservis, mot de passe solide', async () => {
  const cases = [
    { overrides: { phone: '0304050607' }, expect: /mobile ivoirien/i },
    { overrides: { city: 'Bouaké' }, expect: /Daloa/ },
    { overrides: { neighborhood: 'Cocody' }, expect: /périmètre/i },
    { overrides: { password: '123456', passwordConfirm: '123456' }, expect: /Mot de passe/i },
    { overrides: { password: PASSWORD, passwordConfirm: 'autre-mot-de-passe' }, expect: /correspondent/i },
  ];
  for (const { overrides, expect } of cases) {
    const res = await reqJson('/api/auth/register', {
      method: 'POST',
      body: registrationPayload(overrides),
    });
    assert.equal(res.status, 400, `refus attendu : ${JSON.stringify(res.data)}`);
    assert.match(res.data.error, expect);
    assert.equal(res.data.code, 'VALIDATION_ERROR');
  }

  // Un quartier réel mais hors liste (commune périphérique non desservie) est
  // refusé : la liste DALOA_NEIGHBORHOODS fait foi.
  const horsListe = await reqJson('/api/auth/register', {
    method: 'POST',
    body: registrationPayload({ neighborhood: 'Gagnoa Centre' }),
  });
  assert.equal(horsListe.status, 400);
  assert.match(horsListe.data.error, /périmètre/i);

  // Tous les quartiers réellement desservis sont acceptés.
  for (const hood of ['Tazibouo', 'Gbokora', 'Zaïbo', 'Zakoua']) {
    const res = await reqJson('/api/auth/register', {
      method: 'POST',
      body: registrationPayload({ neighborhood: hood }),
    });
    assert.equal(res.status, 201, `quartier desservi accepté : ${hood} (${JSON.stringify(res.data)})`);
  }
});

test('C3. Un numéro déjà inscrit renvoie 409 sans créer de doublon', async () => {
  const phone = uniquePhone();
  const first = await reqJson('/api/auth/register', {
    method: 'POST',
    body: registrationPayload({ phone }),
  });
  assert.equal(first.status, 201);
  const second = await reqJson('/api/auth/register', {
    method: 'POST',
    body: registrationPayload({ phone, firstName: 'Autre' }),
  });
  assert.equal(second.status, 409);
  assert.equal(second.data.code, 'CUSTOMER_EXISTS');

  const { rows } = await adapter.query(
    `SELECT COUNT(*)::int AS cnt FROM customer_accounts WHERE phone_norm = $1`,
    ['225' + phone]
  );
  assert.equal(rows[0].cnt, 1, 'aucun doublon pour un même numéro');
});

// ------------------------------------------------------------------------------
// 2. Connexion
// ------------------------------------------------------------------------------
test('C4. Connexion : échec identique pour mot de passe faux et numéro inconnu', async () => {
  const phone = uniquePhone();
  const created = await reqJson('/api/auth/register', {
    method: 'POST',
    body: registrationPayload({ phone }),
  });
  assert.equal(created.status, 201);

  const badPassword = await reqJson('/api/auth/login', {
    method: 'POST',
    body: { phone, password: 'mauvais-mot-de-passe' },
  });
  const unknownPhone = await reqJson('/api/auth/login', {
    method: 'POST',
    body: { phone: uniquePhone(), password: PASSWORD },
  });
  assert.equal(badPassword.status, 401);
  assert.equal(unknownPhone.status, 401);
  assert.equal(badPassword.data.error, unknownPhone.data.error, 'aucun écart révélateur');
  assert.equal(badPassword.data.code, 'BAD_CREDENTIALS');

  const ok = await reqJson('/api/auth/login', {
    method: 'POST',
    body: { phone, password: PASSWORD },
  });
  assert.equal(ok.status, 200);
  assert.equal(ok.data.authenticated, true);
  const cookie = ok.headers.get('set-cookie') || '';
  assert.match(cookie, /pkd_customer=/);
  assert.match(cookie, /HttpOnly/);
});

test('C5. Un jeton falsifié n’ouvre aucune session client', async () => {
  const res = await reqJson('/api/customer/session', {
    cookie: `pkd_customer=${'a'.repeat(40)}.forged-signature-value`,
  });
  assert.equal(res.status, 200);
  assert.equal(res.data.authenticated, false);
  assert.equal(res.data.customer, null);
});

// ------------------------------------------------------------------------------
// 3. Compatibilité Google (comptes existants, pas de migration destructrice)
// ------------------------------------------------------------------------------
test('C6. Connexion Google inchangée, sans doublon ni écrasement des comptes téléphoniques', async () => {
  const googleLogin = await reqJson('/api/auth/google', {
    method: 'POST',
    body: { credential: 'test-google-id-token' },
  });
  assert.equal(googleLogin.status, 200, JSON.stringify(googleLogin.data));
  assert.equal(googleLogin.data.authenticated, true);
  const googleId = googleLogin.data.customer.id;
  assert.equal(googleLogin.data.customer.authMethod, 'google');

  // Reconnexion Google : même compte, pas de création en série.
  const again = await reqJson('/api/auth/google', {
    method: 'POST',
    body: { credential: 'test-google-id-token' },
  });
  assert.equal(again.data.customer.id, googleId);

  // Un compte téléphonique coexiste sans jamais être fusionné ni écrasé.
  const phone = uniquePhone();
  const phoneAccount = await reqJson('/api/auth/register', {
    method: 'POST',
    body: registrationPayload({ phone }),
  });
  assert.equal(phoneAccount.status, 201);
  assert.notEqual(phoneAccount.data.customer.id, googleId);

  const { rows } = await adapter.query(
    `SELECT COUNT(*)::int AS cnt FROM customer_accounts WHERE google_sub IS NOT NULL`
  );
  assert.equal(rows[0].cnt, 1, 'un seul compte Google malgré plusieurs connexions');
});

// ------------------------------------------------------------------------------
// 4. La commande sans compte reste disponible
// ------------------------------------------------------------------------------
test('C7. Commande invité sans compte : toujours possible, sans authentification', async () => {
  const res = await reqJson('/api/orders', {
    method: 'POST',
    body: {
      requestId: `req-invite-${crypto.randomBytes(8).toString('hex')}`,
      customerName: 'Client Invité',
      customerPhone: '0708091011',
      cityZoneId: 'daloa-commune',
      neighborhood: 'Lobia',
      deliverySlot: 'matin',
      paymentMethod: 'orange',
      items: [{ productId: 'ecouteurs-airpulse-pro', quantity: 1 }],
    },
  });
  assert.equal(res.status, 201, JSON.stringify(res.data));
  const { rows } = await adapter.query(
    `SELECT customer_id FROM orders WHERE reference = $1`,
    [res.data.order.reference]
  );
  assert.equal(rows.length, 1);
  assert.equal(rows[0].customer_id, null, 'commande invité sans compte lié');
});

test('C8. Une commande passée connecté est liée au compte client', async () => {
  const phone = uniquePhone();
  const created = await reqJson('/api/auth/register', {
    method: 'POST',
    body: registrationPayload({ phone }),
  });
  assert.equal(created.status, 201);
  const cookie = created.headers.get('set-cookie');

  const res = await reqJson('/api/orders', {
    method: 'POST',
    cookie,
    body: {
      requestId: `req-compte-${crypto.randomBytes(8).toString('hex')}`,
      customerName: 'Awa Konan',
      customerPhone: phone,
      cityZoneId: 'daloa-commune',
      neighborhood: 'Lobia',
      deliverySlot: 'matin',
      paymentMethod: 'orange',
      items: [{ productId: 'ecouteurs-airpulse-pro', quantity: 1 }],
    },
  });
  assert.equal(res.status, 201, JSON.stringify(res.data));
  const { rows } = await adapter.query(
    `SELECT customer_id FROM orders WHERE reference = $1`,
    [res.data.order.reference]
  );
  assert.equal(Number(rows[0].customer_id), created.data.customer.id, 'commande liée au compte');
});

// ------------------------------------------------------------------------------
// 5. Suppression de compte
// ------------------------------------------------------------------------------
test('C9. Suppression : mot de passe requis, compte supprimé, commandes conservées', async () => {
  const phone = uniquePhone();
  const created = await reqJson('/api/auth/register', {
    method: 'POST',
    body: registrationPayload({ phone }),
  });
  assert.equal(created.status, 201);
  const cookie = created.headers.get('set-cookie');
  const customerId = created.data.customer.id;

  // Une commande passée avant suppression doit survivre à la suppression.
  const order = await reqJson('/api/orders', {
    method: 'POST',
    cookie,
    body: {
      requestId: `req-suppr-${crypto.randomBytes(8).toString('hex')}`,
      customerName: 'Awa Konan',
      customerPhone: phone,
      cityZoneId: 'daloa-commune',
      neighborhood: 'Lobia',
      deliverySlot: 'matin',
      paymentMethod: 'orange',
      items: [{ productId: 'ecouteurs-airpulse-pro', quantity: 1 }],
    },
  });
  assert.equal(order.status, 201, JSON.stringify(order.data));

  const wrongPassword = await reqJson('/api/customer/account', {
    method: 'DELETE',
    cookie,
    body: { password: 'mauvais-mot-de-passe' },
  });
  assert.equal(wrongPassword.status, 401);
  assert.equal(wrongPassword.data.code, 'BAD_CREDENTIALS');

  const wrongConfirmation = await reqJson('/api/customer/account', {
    method: 'DELETE',
    cookie,
    body: { confirmation: 'oui' },
  });
  assert.notEqual(wrongConfirmation.status, 200, 'confirmation invalide refusée');

  const deleted = await reqJson('/api/customer/account', {
    method: 'DELETE',
    cookie,
    body: { password: PASSWORD },
  });
  assert.equal(deleted.status, 200, JSON.stringify(deleted.data));
  assert.equal(deleted.data.deleted, true);

  // Le cookie est invalidé et le compte n'existe plus.
  const sessionAfter = await reqJson('/api/customer/session', { cookie });
  assert.equal(sessionAfter.data.authenticated, false);
  const { rows } = await adapter.query(`SELECT id FROM customer_accounts WHERE id = $1`, [
    customerId,
  ]);
  assert.equal(rows.length, 0, 'compte supprimé');

  // L'historique de commande reste intact (customer_id NULL, ligne conservée).
  const { rows: orderRows } = await adapter.query(
    `SELECT customer_id FROM orders WHERE reference = $1`,
    [order.data.order.reference]
  );
  assert.equal(orderRows.length, 1, 'la commande est conservée');
  assert.equal(orderRows[0].customer_id, null);
});

test('C10. Suppression d’un compte Google : confirmation explicite « SUPPRIMER »', async () => {
  const googleLogin = await reqJson('/api/auth/google', {
    method: 'POST',
    body: { credential: 'test-google-id-token' },
  });
  assert.equal(googleLogin.status, 200);
  const cookie = googleLogin.headers.get('set-cookie');

  const missing = await reqJson('/api/customer/account', {
    method: 'DELETE',
    cookie,
    body: {},
  });
  assert.equal(missing.status, 400);
  assert.match(missing.data.error, /SUPPRIMER/);

  const deleted = await reqJson('/api/customer/account', {
    method: 'DELETE',
    cookie,
    body: { confirmation: 'SUPPRIMER' },
  });
  assert.equal(deleted.status, 200, JSON.stringify(deleted.data));
  assert.equal(deleted.data.deleted, true);
});

// ------------------------------------------------------------------------------
// 6. Force brute (instance dédiée en production : les limites réelles)
// ------------------------------------------------------------------------------
test('C11. Force brute sur /api/auth/login : blocage après 10 tentatives + cookie Secure', async () => {
  const dedicated = await startApp({ production: true });
  try {
    // Inscription réelle : le cookie de session doit être Secure en production.
    const created = await reqJson('/api/auth/register', {
      method: 'POST',
      cookie: undefined,
      baseUrlOverride: dedicated.baseUrl,
      body: registrationPayload(),
    });
    assert.equal(created.status, 201, JSON.stringify(created.data));
    const cookie = created.headers.get('set-cookie') || '';
    assert.match(cookie, /Secure/, 'cookie de session sécurisé en production');

    const post = async (body) => {
      const res = await fetch(`${dedicated.baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      return res.status;
    };
    const statuses = [];
    for (let i = 0; i < 11; i++) {
      statuses.push(await post({ phone: uniquePhone(), password: `essai-force-brute-${i}` }));
    }
    assert.equal(
      statuses.filter((s) => s === 401).length,
      10,
      'dix échecs avant le blocage'
    );
    assert.equal(statuses[10], 429, 'la 11e tentative doit être bloquée');
  } finally {
    await new Promise((resolve) => dedicated.server.close(resolve));
    await dedicated.store.close();
  }
});

// ------------------------------------------------------------------------------
// 7. Migration non destructive de l’ancienne table (comptes Google existants)
// ------------------------------------------------------------------------------
test('C12. L’ancienne table customer_accounts est migrée sans perte ni doublon', async () => {
  const legacyAdapter = await createDatabaseAdapter('');
  // Ancien schéma de production : google_sub NOT NULL, aucune colonne de profil.
  await legacyAdapter.exec(`
    CREATE TABLE customer_accounts (
      id BIGSERIAL PRIMARY KEY,
      google_sub TEXT NOT NULL UNIQUE,
      email TEXT NOT NULL,
      full_name TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
  await legacyAdapter.query(
    `INSERT INTO customer_accounts (google_sub, email, full_name)
     VALUES ('legacy-google-sub-1', 'ancien.client@example.com', 'Ancien Client')`
  );

  try {
    const legacyStore = createStore(() => legacyAdapter);
    await legacyStore.ensureReady(); // applique SCHEMA_SQL (ALTER idempotents)

    const { rows } = await legacyAdapter.query(
      `SELECT google_sub, email, full_name, auth_method, password_hash, phone_norm
         FROM customer_accounts WHERE google_sub = 'legacy-google-sub-1'`
    );
    assert.equal(rows.length, 1, 'le compte Google existant est intact');
    assert.equal(rows[0].full_name, 'Ancien Client');
    assert.equal(rows[0].auth_method, 'google');
    assert.equal(rows[0].password_hash, null);

    // google_sub est devenu nullable : un compte téléphonique peut s'inscrire.
    const phone = uniquePhone();
    const registered = await legacyStore.registerCustomer({
      lastName: 'Traoré',
      firstName: 'Moussa',
      phone,
      city: 'Daloa',
      neighborhood: 'Gbokora',
      password: PASSWORD,
    });
    assert.ok(registered.id > 0);

    // La connexion Google continue de fonctionner sur la base migrée.
    const idBefore = Number(
      (
        await legacyAdapter.query(
          `SELECT id FROM customer_accounts WHERE google_sub = 'legacy-google-sub-1'`
        )
      ).rows[0].id
    );
    const google = await legacyStore.upsertGoogleCustomer({
      googleSub: 'legacy-google-sub-1',
      email: 'ancien.client@example.com',
      fullName: 'Ancien Client',
    });
    assert.equal(google.id, idBefore, 'le compte Google garde le même identifiant');

    // Relance sur un nouveau store : la migration est idempotente.
    const relance = createStore(() => legacyAdapter);
    await relance.ensureReady();
    const { rows: after } = await legacyAdapter.query(
      `SELECT COUNT(*)::int AS cnt FROM customer_accounts`
    );
    assert.equal(after[0].cnt, 2, 'exactement deux comptes : un Google + un téléphonique');
  } finally {
    await legacyAdapter.close().catch(() => {});
  }
});

// ------------------------------------------------------------------------------
// 8. Garde-fous d’interface (fichiers source)
// ------------------------------------------------------------------------------
test('C13. L’interface conserve la commande sans compte et propose le compte facultatif', async () => {
  const checkout = await readFile(new URL('../src/components/CartDrawer.jsx', import.meta.url), 'utf8');
  const header = await readFile(new URL('../src/components/Header.jsx', import.meta.url), 'utf8');
  const account = await readFile(new URL('../src/components/AccountModal.jsx', import.meta.url), 'utf8');
  const app = await readFile(new URL('../src/App.jsx', import.meta.url), 'utf8');

  // La commande invité reste explicitement disponible au panier.
  assert.match(checkout, /Aucune connexion Google ni aucun mot de passe requis/);
  assert.doesNotMatch(checkout, /Wave/, 'le panier ne expose aucun prestataire en dur');

  // Accès au compte depuis l’en-tête et session récupérée au démarrage.
  assert.match(header, /Mon compte/);
  assert.match(app, /\/api\/customer\/session/);

  // Le formulaire d’inscription s’appuie sur la liste réelle des quartiers.
  assert.match(account, /DALOA_NEIGHBORHOODS/);
  assert.match(account, /Daloa/);
  assert.match(account, /passwordConfirm|confirmation/i);
  assert.match(account, /SUPPRIMER/, 'suppression de compte proposée dans l’interface');
});
