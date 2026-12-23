// =============================================================================
// PÈRÔKADÔ — Connexions clients, stock à 10 et correctifs d'audit
// -----------------------------------------------------------------------------
// Couvre :
//   1. le seed « stock = 10 » une seule fois par base (production) sans casser
//      les stocks d'origine du code sur une base neuve (tests) ;
//   2. l'enregistrement d'une connexion (inscription / mot de passe) avec
//      téléphone, IP et heure ;
//   3. la fermeture à la déconnexion et la durée (dernière activité) ;
//   4. l'attribution des produits consultés pendant la session ;
//   5. la lecture admin (401 sans session, synthèse et noms de produits) ;
//   6. l'effacement du téléphone à la suppression du compte ;
//   7. les correctifs d'audit (libellé Wave (Jèko), guide sans « par Jèko »)
//      et les marqueurs d'interface (onglet Connexions).
// =============================================================================
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import crypto from 'node:crypto';
import { readFile } from 'node:fs/promises';

import { createDatabaseAdapter, createStore } from '../server/store.js';
import { SCHEMA_SQL } from '../server/schema.js';
import { INITIAL_PRODUCTS } from '../shared/catalog.js';
import './helpers/jeko-test-setup.js';
import { createApp } from '../server/app.js';

process.env.ADMIN_PASSWORD = 'TestAdminStrongPassword!2026';
process.env.SESSION_SECRET = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

let store;
let adapter;
let server;
let baseUrl;

const PASSWORD = 'phrase-secrete-daloa-2026';

function uniquePhone() {
  return `07${crypto.randomBytes(4).readUInt32BE(0).toString().padStart(8, '0').slice(0, 8)}`;
}

async function startApp() {
  const localAdapter = await createDatabaseAdapter('');
  const localStore = createStore(() => localAdapter);
  await localStore.ensureReady();
  const app = createApp({
    store: localStore,
    production: false,
    serveStatic: false,
    googleTokenVerifier: async () => {
      throw new Error('Google non utilisé dans ces tests');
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

async function reqJson(path, { method = 'GET', body, cookie } = {}) {
  const headers = {};
  if (cookie) headers.Cookie = cookie;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data, headers: res.headers };
}

async function register(phone = uniquePhone()) {
  const created = await reqJson('/api/auth/register', {
    method: 'POST',
    body: {
      lastName: 'Konan',
      firstName: 'Awa',
      phone,
      city: 'Daloa',
      neighborhood: 'Lobia',
      password: PASSWORD,
      passwordConfirm: PASSWORD,
    },
  });
  assert.equal(created.status, 201, JSON.stringify(created.data));
  return { phone, cookie: created.headers.get('set-cookie') || '' };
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

// -----------------------------------------------------------------------------
// 1. Seed « stock = 10 » : une seule fois, sur le catalogue existant
// -----------------------------------------------------------------------------
test('X1. Stock à 10 : base existante alignée une fois, base neuve préservée', async () => {
  // a) Base « production » simulée : un produit existe AVANT le premier
  //    démarrage du store → il passe à 10 et le marqueur est posé.
  const seededAdapter = await createDatabaseAdapter('');
  // exec pour le schéma multi-requêtes (PGlite) — même chemin que ensureReady.
  if (typeof seededAdapter.exec === 'function') await seededAdapter.exec(SCHEMA_SQL);
  else await seededAdapter.query(SCHEMA_SQL);
  await seededAdapter.query(
    `INSERT INTO products (id, slug, name, category, price, stock)
     VALUES ('test-stock-10', 'test-stock-10', 'Article test stock', 'maison', 1000, 3)`
  );
  const seededStore = createStore(seededAdapter);
  await seededStore.ensureReady();
  const afterSeed = (await seededStore.listAllProducts()).find((p) => p.id === 'test-stock-10');
  assert.equal(afterSeed.stock, 10, 'le produit préexistant passe à 10');

  // b) Le marqueur est posé : un réalignement ultérieur ne revient pas.
  await seededAdapter.query(`UPDATE products SET stock = 4 WHERE id = 'test-stock-10'`);
  const secondStore = createStore(seededAdapter);
  await secondStore.ensureReady();
  const afterRestart = (await secondStore.listAllProducts()).find((p) => p.id === 'test-stock-10');
  assert.equal(afterRestart.stock, 4, 'le stock géré après le seed n’est pas écrasé');

  // c) Base neuve (tests) : le seed ne trouve rien avant l'insertion du
  //    catalogue → les stocks d'origine du code sont conservés.
  const catalogProduct = INITIAL_PRODUCTS.find((p) => p.stock !== 10);
  assert.ok(catalogProduct, 'le catalogue contient des produits dont le stock n’est pas 10');
  const freshStore = createStore(await createDatabaseAdapter(''));
  await freshStore.ensureReady();
  const freshRow = (await freshStore.listAllProducts()).find((p) => p.id === catalogProduct.id);
  assert.equal(
    freshRow.stock,
    catalogProduct.stock,
    'une base neuve conserve les stocks du code (les suites de tests)'
  );

  await secondStore.close();
  await freshStore.close();
});

// -----------------------------------------------------------------------------
// 2. Inscription = connexion enregistrée (téléphone, IP, heure)
// -----------------------------------------------------------------------------
test('X2. Inscription : connexion enregistrée avec téléphone et IP', async () => {
  const { phone } = await register();

  const sessions = await store.listLoginSessions({ limit: 50 });
  const session = sessions.find((s) => s.phone === phone);
  assert.ok(session, 'la connexion doit être journalisée');
  assert.ok(session.loggedInAt, 'heure de connexion présente');
  assert.ok(session.ip, 'IP présente');
  assert.equal(session.loggedOutAt, null, 'connexion encore ouverte');
  assert.ok(session.lastSeenAt, 'dernière activité présente');

  const stats = await store.getLoginStats();
  assert.equal(typeof stats.today, 'number');
  assert.ok(stats.today >= 1);
  assert.ok(stats.uniquePhonesToday >= 1);
});

// -----------------------------------------------------------------------------
// 3. Connexion mot de passe + fermeture à la déconnexion
// -----------------------------------------------------------------------------
test('X3. Connexion par mot de passe puis déconnexion : session fermée', async () => {
  const { phone } = await register();
  const login = await reqJson('/api/auth/login', {
    method: 'POST',
    body: { phone, password: PASSWORD },
  });
  assert.equal(login.status, 200, JSON.stringify(login.data));
  const cookie = login.headers.get('set-cookie') || '';

  let sessions = await store.listLoginSessions({ limit: 100 });
  const open = sessions.filter((s) => s.phone === phone && s.loggedOutAt === null);
  assert.ok(open.length >= 1, 'la connexion mot de passe crée une ligne ouverte');

  const logout = await reqJson('/api/auth/logout', { method: 'POST', cookie });
  assert.equal(logout.status, 200);

  sessions = await store.listLoginSessions({ limit: 100 });
  const closed = sessions.filter((s) => s.phone === phone && s.loggedOutAt !== null);
  assert.ok(closed.length >= 1, 'la déconnexion ferme la connexion (logged_out_at)');
  const duration =
    new Date(closed[0].loggedOutAt).getTime() - new Date(closed[0].loggedInAt).getTime();
  assert.ok(duration >= 0, 'la durée est calculable (déconnexion ≥ connexion)');
});

// -----------------------------------------------------------------------------
// 4. Durée = dernière activité : chaque page repousse last_seen_at
// -----------------------------------------------------------------------------
test('X4. Durée de connexion : la dernière page visitée repousse l’activité', async () => {
  const { phone, cookie } = await register();
  await adapter.query(
    `UPDATE login_sessions SET last_seen_at = NOW() - INTERVAL '1 hour' WHERE phone = $1`,
    [phone]
  );

  const tracked = await reqJson('/api/visitors/track', {
    method: 'POST',
    body: { path: '/ville/daloa' },
    cookie,
  });
  assert.equal(tracked.status, 204);

  const sessions = await store.listLoginSessions({ limit: 100 });
  const session = sessions.find((s) => s.phone === phone);
  const seen = new Date(session.lastSeenAt).getTime();
  assert.ok(
    seen > Date.now() - 60 * 1000,
    'la dernière activité est à jour (il y a moins d’une minute)'
  );
  const activity = seen - new Date(session.loggedInAt).getTime();
  assert.ok(activity > 0, 'la durée (arrivée → dernière activité) est positive');
});

// -----------------------------------------------------------------------------
// 5. Produits consultés pendant la session (fenêtre horaire + nom réel)
// -----------------------------------------------------------------------------
test('X5. Produits vus : chaque fiche consultée est rattachée à la connexion', async () => {
  const { phone, cookie } = await register();
  const allProducts = await store.listAllProducts();
  assert.ok(allProducts.length > 0, 'le catalogue de test contient des produits');
  const target = allProducts[0];

  const tracked = await reqJson('/api/visitors/track', {
    method: 'POST',
    body: { path: `/produit/${encodeURIComponent(target.slug)}` },
    cookie,
  });
  assert.equal(tracked.status, 204);

  const sessions = await store.listLoginSessions({ limit: 100 });
  const session = sessions.find((s) => s.phone === phone);
  assert.ok(
    session.products.some((p) => p.slug === target.slug),
    `le produit ${target.slug} doit apparaître dans la session`
  );

  // Côté API admin : le nom réel du produit est résolu.
  const login = await reqJson('/api/admin/login', {
    method: 'POST',
    body: { credential: process.env.ADMIN_PASSWORD },
  });
  assert.equal(login.status, 200, JSON.stringify(login.data));
  const adminCookie = login.headers.get('set-cookie') || '';
  const view = await reqJson('/api/admin/logins', { cookie: adminCookie });
  assert.equal(view.status, 200);
  const apiSession = (view.data.sessions || []).find((s) => s.phone === phone);
  assert.ok(apiSession, 'la connexion est visible côté admin');
  const viewed = apiSession.products.find((p) => p.slug === target.slug);
  assert.ok(viewed, 'le produit consulté est listé');
  assert.equal(viewed.name, target.name, 'le nom réel du produit est résolu');
});

// -----------------------------------------------------------------------------
// 6. Lecture admin : 401 sans session, synthèse complète avec session
// -----------------------------------------------------------------------------
test('X6. API admin connexions : 401 anonyme, 200 + stats pour l’admin', async () => {
  const anonymous = await reqJson('/api/admin/logins');
  assert.equal(anonymous.status, 401, 'lecture interdite sans session admin');

  const login = await reqJson('/api/admin/login', {
    method: 'POST',
    body: { credential: process.env.ADMIN_PASSWORD },
  });
  assert.equal(login.status, 200);
  const adminCookie = login.headers.get('set-cookie') || '';

  const view = await reqJson('/api/admin/logins', { cookie: adminCookie });
  assert.equal(view.status, 200);
  assert.ok(Array.isArray(view.data.sessions), 'liste des connexions attendue');
  assert.ok(view.data.sessions.length >= 2, 'les connexions des tests précédents sont là');
  const first = view.data.sessions[0];
  for (const field of ['id', 'phone', 'ip', 'loggedInAt', 'lastSeenAt', 'products']) {
    assert.ok(field in first, `champ ${field} attendu`);
  }
  const stats = view.data.stats || {};
  for (const field of ['total', 'today', 'online', 'uniquePhonesToday']) {
    assert.equal(typeof stats[field], 'number', `stat ${field} numérique attendue`);
  }
});

// -----------------------------------------------------------------------------
// 7. Suppression de compte : téléphone effacé des connexions
// -----------------------------------------------------------------------------
test('X7. Suppression de compte : téléphone effacé du journal de connexions', async () => {
  const { phone, cookie } = await register();
  const deleted = await reqJson('/api/customer/account', {
    method: 'DELETE',
    cookie,
    body: { password: PASSWORD },
  });
  assert.equal(deleted.status, 200, JSON.stringify(deleted.data));

  const sessions = await store.listLoginSessions({ limit: 200 });
  const rows = sessions.filter((s) => s.phone === phone);
  assert.equal(rows.length, 0, 'plus aucune ligne ne porte le téléphone supprimé');
  const scrubbed = await adapter.query(
    `SELECT COUNT(*)::int AS n FROM login_sessions WHERE phone = $1`,
    [phone]
  );
  assert.equal(Number(scrubbed.rows[0].n), 0, 'le téléphone est effacé en base');
  assert.ok(
    (await adapter.query(`SELECT COUNT(*)::int AS n FROM login_sessions`)).rows[0].n >= 1,
    'les lignes de connexion sont conservées (historique)'
  );
});

// -----------------------------------------------------------------------------
// 8. Correctifs d'audit + marqueurs d'interface
// -----------------------------------------------------------------------------
test('X8. Audit réparé (libellé Jèko, guide) et onglet Connexions en place', async () => {
  const [catalogSrc, auditSrc, adminSrc, appSrc, schemaSrc] = await Promise.all([
    readFile('shared/catalog.js', 'utf8'),
    readFile('scripts/audit-fonctionnel.mjs', 'utf8'),
    readFile('src/admin/AdminApp.jsx', 'utf8'),
    readFile('server/app.js', 'utf8'),
    readFile('server/schema.js', 'utf8'),
  ]);

  // Audit n°1 : le libellé Wave reconnaît le prestataire Jèko.
  assert.match(catalogSrc, /label: 'Wave \(Jèko\)'/, 'libellé Wave (Jèko) attendu');

  // Audit n°2 : le guide client reste sans mention du prestataire (contrat de
  // copie verrouillé par ecommerce.test.js) et l'audit l'attend tel quel.
  assert.ok(
    !auditSrc.includes('Comment commander et payer par Jèko'),
    'l’audit n’exige plus « par Jèko » dans le guide'
  );
  assert.ok(
    auditSrc.includes('Comment commander et payer en ligne'),
    'l’audit attend la copie réelle du guide'
  );

  // Onglet Connexions de la console.
  assert.match(adminSrc, /\{ id: 'logins', label: 'Connexions', icon: LogIn/, 'onglet Connexions');
  assert.match(adminSrc, /\/api\/admin\/logins/, 'l’onglet charge les connexions');
  assert.match(adminSrc, /Produits vus/, 'colonne produits consultés');
  assert.match(adminSrc, /Filtrer par téléphone ou IP/, 'recherche téléphone/IP');

  // Cycles de vie côté serveur.
  const createCalls = appSrc.match(/store\.createLoginSession\(/g) || [];
  assert.ok(createCalls.length >= 3, 'inscription, mot de passe et Google créent une connexion');
  assert.match(appSrc, /store\.closeLoginSessions\(/, 'la déconnexion ferme la connexion');
  assert.match(appSrc, /store\.touchLoginSessions\(/, 'les pages repoussent l’activité');
  assert.match(appSrc, /\/api\/admin\/logins/, 'route admin dédiée');

  // Schéma non destructeur.
  assert.match(schemaSrc, /CREATE TABLE IF NOT EXISTS login_sessions/, 'table additive');
  assert.match(schemaSrc, /ON DELETE SET NULL/, 'suppression de compte non destructive');
  assert.ok(!/DROP TABLE|TRUNCATE/i.test(schemaSrc), 'aucune migration destructrice');
});
