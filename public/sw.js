// PWA : une navigation en ligne doit toujours recevoir le HTML de la version
// courante, jamais un ancien shell pointant vers des fichiers supprimés.
const VERSION = 'pkd-v3';
const SHELL_CACHE = `${VERSION}-shell`;
const IMG_CACHE = `${VERSION}-img`;
const API_CACHE = `${VERSION}-api`;
// Fraîcheur des photos mises en cache hors ligne (7 jours). Au-delà, l'image
// est rafraîchie depuis le réseau tout en restant affichée immédiatement.
const IMG_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

self.addEventListener('install', (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    // Ne pas toucher aux éventuels caches d'autres applications du domaine.
    await Promise.all(keys.filter((key) => key.startsWith('pkd-') && !key.startsWith(VERSION)).map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const response = await fetch(request);
        // Seul le shell de la boutique est mis en cache : jamais l'administration
        // (/admin, /gestion) ni l'Espace vendeur Marketplace (/vendeur), sinon
        // leur HTML écraserait la page d'accueil hors ligne.
        if (response.ok && !/^\/(admin|gestion|vendeur)(\/|$)/.test(url.pathname)) {
          const cache = await caches.open(SHELL_CACHE);
          await cache.put('/', response.clone()).catch(() => {});
        }
        return response;
      } catch {
        if (/^\/(admin|gestion|vendeur)(\/|$)/.test(url.pathname)) return Response.error();
        return (await (await caches.open(SHELL_CACHE)).match('/')) || Response.error();
      }
    })());
    return;
  }

  if (url.pathname.startsWith('/api/catalog')) {
    event.respondWith((async () => {
      const cache = await caches.open(API_CACHE);
      try {
        const response = await fetch(request);
        if (response.ok) await cache.put(request, response.clone()).catch(() => {});
        return response;
      } catch {
        return (await cache.match(request)) || Response.error();
      }
    })());
    return;
  }
  if (url.pathname.startsWith('/api/')) return;

  if (url.pathname.startsWith('/images/')) {
    // « Stale-while-revalidate » : la photo s'affiche instantanément depuis le
    // cache ET se rafraîchit en arrière-plan dès qu'elle a plus de 7 jours.
    // L'ancien comportement (cache-first pur) figeait une photo remplacée sous
    // le même nom de fichier — par exemple après ré-optimisation du catalogue
    // ou remplacement d'un visuel — jusqu'au rechargement suivant, ce qui
    // obligeait le commerçant à vider le cache de son téléphone pour voir sa
    // nouvelle image.
    event.respondWith((async () => {
      const cache = await caches.open(IMG_CACHE);
      const cached = await cache.match(request);
      const revalidate = () => fetch(request).then((response) => {
        if (response.ok && (response.headers.get('content-type') || '').startsWith('image/')) {
          cache.put(request, response.clone()).catch(() => {});
        }
        return response;
      });
      if (!cached) return revalidate().catch(() => Response.error());
      const stamp = cached.headers.get('date') || cached.headers.get('last-modified');
      const age = stamp ? Date.now() - new Date(stamp).getTime() : Infinity;
      if (Number.isFinite(age) && age >= 0 && age < IMG_MAX_AGE_MS) return cached;
      // Périmée (ou âge inconnu) : on sert l'ancienne et on rafraîchit.
      event.waitUntil(revalidate().catch(() => {}));
      return cached;
    })());
    return;
  }
  // Vite produit des noms de fichiers avec empreinte. Ne pas conserver des
  // réponses HTML de repli comme s'il s'agissait de JavaScript ou de CSS.
});
