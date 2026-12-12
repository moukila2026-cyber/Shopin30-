// ==============================================================================
// PÈRÔKADÔ — Serveur de production autonome Node.js (`npm start`)
// ==============================================================================
import { createApp } from './app.js';
import { createDatabaseAdapter, createStore } from './store.js';
import { getSecurityPosture, isAdminConfigured } from './security.js';

const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || '0.0.0.0';

const store = createStore(() => createDatabaseAdapter());
await store.ensureReady();

// Contrôle de configuration au démarrage : on avertit très fort dans les logs
// (jamais dans le code) avant qu'une faiblesse ne devienne une intrusion.
const posture = getSecurityPosture();
for (const warning of posture.warnings) {
  console.warn('[Pèrôkadô · SECURITY]', warning);
}
if (!isAdminConfigured()) {
  console.warn(
    '[Pèrôkadô · SECURITY] ADMIN_PASSWORD absent : la console /gestion est désactivée (503) jusqu’à configuration.'
  );
}

const app = createApp({
  store,
  production: process.env.NODE_ENV === 'production',
  serveStatic: true,
});

app.listen(PORT, HOST, () => {
  console.log(`Pèrôkadô en écoute sur http://${HOST}:${PORT}`);
});
