#!/usr/bin/env node
// =====================================================================
// PÈRÔKADÔ — Suppression ciblée d'un article Marketplace sans image
//
// Article cible : « Samsung A18 » · vendu par Mohamed boutique (Daloa)
// · 143 000 FCFA · aucune photo (placeholder « Touchez la photo »).
//
// Conçu pour s'exécuter là où perokado.com est joignable (build Vercel,
// où ADMIN_PASSWORD est disponible) :
//   BASE_URL=… ADMIN_PASSWORD=… node scripts/supprimer-article-sans-image.mjs
//
// Idempotent : si l'article n'est plus en ligne, rien ne se passe
// (aucune connexion admin, simple contrôle public). Ne bloque jamais
// un déploiement : se termine toujours par exit 0 et écrit un résultat
// unique en ligne `RESULTAT=…` lisible dans les logs de build.
// =====================================================================

const BASE_URL = (process.env.BASE_URL || 'https://www.perokado.com').replace(/\/+$/, '');
const NOM_CIBLE = 'samsung a18';
const PRIX_CIBLE = 143000;
const PREFIX = '[suppression-a18]';

const log = (...args) => console.log(PREFIX, ...args);

async function getJson(path) {
  const res = await fetch(`${BASE_URL}${path}`, {
    headers: { accept: 'application/json' },
  });
  if (!res.ok) throw new Error(`${path} → HTTP ${res.status}`);
  return res.json();
}

// Cible : nom « Samsung A18 » (insensible à la casse, accents/spaces trim)
// ET prix exact 143 000 FCFA. Le prix rend le match unique et sûr.
function estArticleCible(p) {
  const nom = String(p?.name ?? '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  const prix = Number(p?.price);
  return nom === NOM_CIBLE && prix === PRIX_CIBLE;
}

// L'article doit être visible publiquement : vitrine Marketplace d'abord,
// catalogue public en repli (le marketplace peut être désactivé).
async function trouverCibles() {
  const cibles = new Map();
  for (const [label, path, extrait] of [
    ['marketplace', '/api/marketplace', (d) => d?.products ?? []],
    ['catalogue', '/api/catalog', (d) => d?.products ?? []],
  ]) {
    try {
      const data = await getJson(path);
      for (const p of extrait(data)) {
        if (estArticleCible(p)) cibles.set(String(p.id), { ...p, source: label });
      }
    } catch (err) {
      log(`AVERTISSEMENT lecture ${label} : ${err.message}`);
    }
  }
  return [...cibles.values()];
}

async function connexionAdmin() {
  const motDePasse = String(process.env.ADMIN_PASSWORD ?? '').trim();
  if (motDePasse.length < 6) return null;
  try {
    const res = await fetch(`${BASE_URL}/api/admin/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ credential: motDePasse }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    return data?.token ? String(data.token) : null;
  } catch {
    return null;
  }
}

async function main() {
  log(`Cible : « Samsung A18 » ${PRIX_CIBLE} FCFA sur ${BASE_URL}`);

  const cibles = await trouverCibles();
  if (cibles.length === 0) {
    log('RESULTAT=DEJA_ABSENT');
    return;
  }
  for (const c of cibles) {
    log(
      `Trouvé id=${c.id} source=${c.source} prix=${c.price} ` +
        `vendeur=${c.vendorName ?? c.vendor?.shopName ?? '?'} image=${c.imageUrl ?? 'aucune'}`
    );
  }

  const token = await connexionAdmin();
  if (!token) {
    log('RESULTAT=ECHEC_CONNEXION (ADMIN_PASSWORD absent ou refusé)');
    return;
  }

  const supprimes = [];
  const echecs = [];
  for (const c of cibles) {
    try {
      const res = await fetch(
        `${BASE_URL}/api/admin/products/${encodeURIComponent(c.id)}`,
        {
          method: 'DELETE',
          headers: { authorization: `Bearer ${token}` },
        }
      );
      if (res.ok || res.status === 404) {
        supprimes.push(c.id);
        log(`Supprimé id=${c.id} (HTTP ${res.status})`);
      } else {
        echecs.push(`${c.id}:HTTP ${res.status}`);
        log(`ÉCHEC suppression id=${c.id} → HTTP ${res.status}`);
      }
    } catch (err) {
      echecs.push(`${c.id}:${err.message}`);
      log(`ERREUR suppression id=${c.id} : ${err.message}`);
    }
  }

  // Vérification finale : l'article doit avoir disparu des deux vitrines.
  const restants = await trouverCibles();
  if (restants.length === 0 && echecs.length === 0) {
    log(`RESULTAT=SUPPRESSION_OK ids=${supprimes.join(',')}`);
  } else if (restants.length > 0) {
    log(`RESULTAT=ENCORE_PRESENT ids=${restants.map((r) => r.id).join(',')}`);
  } else {
    log(`RESULTAT=SUPPRESSION_PARTIELLE echecs=${echecs.join(';')}`);
  }
}

try {
  await main();
} catch (err) {
  log(`RESULTAT=ERREUR ${err?.message ?? err}`);
}
// Jamais d'échec bloquant : ce script tourne pendant un build de prod.
process.exit(0);
