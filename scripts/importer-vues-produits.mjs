// ==============================================================================
// PÈRÔKADÔ — Intégration PAR LOT des 3 vues (3 coloris) d'un article
//
// À quoi ça sert
// --------------
// L'exigence est « au moins 3 vues par article, soit 3 variantes de couleur du
// même produit ». Les outils /admin et /vendeur permettent de les poser une par
// une ; ce script les pose par centaines d'un coup, à partir d'un simple dossier
// de photos, sans jamais toucher au prix, au stock ni à la description.
//
// Comment nommer les fichiers
// ---------------------------
// Le séparateur entre l'identifiant de l'article et le numéro de vue est DOUBLE
// tiret `--`, underscore `_` ou espace. Le simple tiret est volontairement
// refusé : les identifiants d'articles en contiennent déjà
// (`smart-cuisiniere-gaz-5-feux-inox`), ce qui rendrait la lecture ambiguë.
//
//   smart-cuisiniere-gaz-5-feux-inox--1.jpg      → vue 1 (photo principale)
//   smart-cuisiniere-gaz-5-feux-inox--2.jpg      → vue 2
//   smart-cuisiniere-gaz-5-feux-inox--3.jpg      → vue 3
//   smart-cuisiniere-gaz-5-feux-inox--2--Rouge.jpg
//                                                → vue 2, libellé « Rouge »
//   tv-55-pouces-3_1.png                         → vue 1 (séparateur underscore)
//
// Extensions acceptées : .jpg .jpeg .png .webp — 4 Mo maximum par image
// (limite du serveur). Les sous-dossiers sont parcourus.
//
// Lancement
// ---------
//   ADMIN_PASSWORD='...' node scripts/importer-vues-produits.mjs photos-a-integrer
//
// Variables d'environnement
//   ADMIN_PASSWORD   obligatoire — mot de passe de la console /admin
//   BASE_URL         cible, défaut https://www.perokado.com
//   DRY_RUN=1        liste ce qui serait envoyé, n'écrit rien
//   SKIP_COMPLETS=1  ignore les articles qui ont déjà leurs 3 vues
//   DELAI_MS         pause entre deux requêtes, défaut 400 (le serveur accepte
//                    180 requêtes/minute : à 400 ms on reste sous le seuil et un
//                    lot de 600 images passe en ~4 minutes)
//
// Le script est reprenable : relancé sur le même dossier, il remplace les vues
// déjà posées (mêmes emplacements) et signale les articles introuvables.
// ==============================================================================
import { readdir, readFile, stat } from 'node:fs/promises';
import { join, relative, extname, basename } from 'node:path';
import { pathToFileURL } from 'node:url';

const BASE = (process.env.BASE_URL || 'https://www.perokado.com').replace(/\/+$/, '');
const DOSSIER = process.argv[2] || process.env.PHOTOS_DIR || 'photos-a-integrer';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || '';
const DRY_RUN = process.env.DRY_RUN === '1';
const SKIP_COMPLETS = process.env.SKIP_COMPLETS === '1';
const DELAI_MS = Number(process.env.DELAI_MS || 400);
const LIMITE_OCTETS = 4 * 1024 * 1024; // alignée sur express.raw({ limit: '4mb' })

const MIME_PAR_EXTENSION = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Nom de fichier → { id, slot, label }. `null` si le nom n'est pas reconnu. */
export function parserNomFichier(nom) {
  const ext = extname(nom).toLowerCase();
  const mime = MIME_PAR_EXTENSION[ext];
  if (!mime) return null;
  const sansExtension = basename(nom, extname(nom));
  // Identifiant paresseux, puis séparateur explicite (-- _ ou espace), numéro de
  // vue, libellé de coloris facultatif. Ancré à droite pour que les tirets simples
  // de l'identifiant ne soient jamais pris pour un séparateur.
  const m = /^(?<id>.+?)(?:--|_|\s)(?<slot>[123])(?:(?:--|_|\s)(?<label>.+?))?\s*$/.exec(
    sansExtension
  );
  if (!m) return null;
  return {
    id: m.groups.id.trim(),
    slot: Number(m.groups.slot),
    label: (m.groups.label || '').trim(),
    mime,
    ext,
  };
}

async function listeFichiers(dossier) {
  const sortie = [];
  const entrees = await readdir(dossier, { withFileTypes: true });
  for (const entree of entrees) {
    const chemin = join(dossier, entree.name);
    if (entree.isDirectory()) sortie.push(...(await listeFichiers(chemin)));
    else if (entree.isFile()) sortie.push(chemin);
  }
  return sortie;
}

/**
 * Requête avec nouvelle tentative sur HTTP 429 : un lot de plusieurs centaines
 * d'images finit toujours par croiser le limiteur de débit, et un téléversement
 * interrompu à mi-parcours serait plus coûteux qu'une pause de quelques
 * secondes. Les autres codes sont rendus tels quels.
 */
async function requete(chemin, { method = 'GET', token, raw, ctype, body } = {}) {
  const entetes = {};
  if (token) entetes.Authorization = `Bearer ${token}`;
  if (ctype) entetes['Content-Type'] = ctype;
  if (body !== undefined) entetes['Content-Type'] = 'application/json';
  for (let tentative = 1; tentative <= 5; tentative += 1) {
    const res = await fetch(BASE + chemin, {
      method,
      headers: entetes,
      body: raw ?? (body !== undefined ? JSON.stringify(body) : undefined),
    });
    if (res.status === 429 && tentative < 5) {
      const retryAfter = Number(res.headers.get('retry-after')) || 0;
      const pause = Math.max(2000, retryAfter * 1000, tentative * 2000);
      console.log(`   … limite de débit atteinte, pause de ${Math.round(pause / 1000)} s`);
      await sleep(pause);
      continue;
    }
    const texte = await res.text();
    let json = null;
    try {
      json = texte ? JSON.parse(texte) : null;
    } catch {
      json = null;
    }
    return { status: res.status, json, texte };
  }
  return { status: 429, json: null, texte: 'limite de débit' };
}

function nbVues(produit) {
  return new Set([produit.imageUrl, ...(produit.galleryUrls || [])].filter(Boolean)).size;
}

async function main() {
  console.log(`\nPèrôkadô — intégration par lot des 3 vues`);
  console.log(`Cible    : ${BASE}`);
  console.log(`Dossier  : ${DOSSIER}`);
  if (DRY_RUN) console.log(`Mode     : DRY_RUN (rien ne sera écrit)`);

  let info;
  try {
    info = await stat(DOSSIER);
  } catch {
    console.error(
      `\n✗ Dossier introuvable : ${DOSSIER}\n` +
        `  Crée-le et ranges-y tes photos nommées ainsi :\n` +
        `    <id-article>--1.jpg   <id-article>--2.jpg   <id-article>--3.jpg\n` +
        `    <id-article>--2--Rouge.jpg  (facultatif : libellé du coloris)\n`
    );
    process.exit(1);
  }
  if (!info.isDirectory()) {
    console.error(`\n✗ ${DOSSIER} n'est pas un dossier.`);
    process.exit(1);
  }
  if (!ADMIN_PASSWORD && !DRY_RUN) {
    console.error(`\n✗ ADMIN_PASSWORD est obligatoire (ou lance avec DRY_RUN=1 pour un essai à blanc).`);
    process.exit(1);
  }

  // --------------------------------------------------------------------------
  // 1. Lecture du dossier et regroupement par article
  // --------------------------------------------------------------------------
  const fichiers = await listeFichiers(DOSSIER);
  const parProduit = new Map();
  const nonReconnus = [];
  for (const chemin of fichiers) {
    const nom = basename(chemin);
    if (nom.startsWith('.')) continue;
    const lu = parserNomFichier(nom);
    if (!lu) {
      nonReconnus.push(nom);
      continue;
    }
    const taille = (await stat(chemin)).size;
    if (taille > LIMITE_OCTETS) {
      nonReconnus.push(`${nom} (${(taille / 1024 / 1024).toFixed(1)} Mo > 4 Mo)`);
      continue;
    }
    if (!parProduit.has(lu.id)) parProduit.set(lu.id, { vues: new Map(), chemin });
    parProduit.get(lu.id).vues.set(lu.slot, { ...lu, chemin, taille });
  }

  console.log(`\n${fichiers.length} fichier(s) lu(s) · ${parProduit.size} article(s) concerné(s)`);
  if (nonReconnus.length) {
    console.log(`\n⚠ ${nonReconnus.length} fichier(s) ignoré(s) — nom ou poids non conforme :`);
    for (const n of nonReconnus.slice(0, 20)) console.log(`   · ${n}`);
    if (nonReconnus.length > 20) console.log(`   … et ${nonReconnus.length - 20} autres`);
    console.log(`   Rappel : <id-article>--<1|2|3>[--<libellé>].jpg|png|webp, 4 Mo maximum.`);
  }
  if (parProduit.size === 0) {
    console.log(`\nRien à envoyer.`);
    return;
  }

  // --------------------------------------------------------------------------
  // 2. Contrôle des identifiants et de l'état actuel des vues
  // --------------------------------------------------------------------------
  const catalogue = await requete('/api/catalog');
  if (catalogue.status !== 200) {
    console.error(`\n✗ Catalogue illisible (HTTP ${catalogue.status}) — cible ou réseau en cause.`);
    process.exit(1);
  }
  const produits = new Map((catalogue.json?.products || []).map((p) => [p.id, p]));
  const inconnus = [...parProduit.keys()].filter((id) => !produits.has(id));
  if (inconnus.length) {
    console.log(`\n⚠ ${inconnus.length} identifiant(s) absent(s) du catalogue en ligne :`);
    for (const id of inconnus.slice(0, 20)) console.log(`   · ${id}`);
    if (inconnus.length > 20) console.log(`   … et ${inconnus.length - 20} autres`);
    console.log(`   Ces fichiers sont ignorés : l'identifiant doit être celui de la fiche`);
    console.log(`   (visible dans /admin, ou dans l'URL de l'article).`);
  }
  for (const id of inconnus) parProduit.delete(id);

  if (SKIP_COMPLETS) {
    let sautes = 0;
    for (const [id, lot] of [...parProduit]) {
      if (nbVues(produits.get(id)) >= 3 && lot.vues.size === 0) sautes += 1;
    }
    if (sautes) console.log(`\n${sautes} article(s) déjà complets, ignorés (SKIP_COMPLETS=1).`);
  }

  const totalImages = [...parProduit.values()].reduce((n, lot) => n + lot.vues.size, 0);
  console.log(
    `\nÀ envoyer : ${totalImages} image(s) pour ${parProduit.size} article(s) ` +
      `· ~${Math.round((totalImages * DELAI_MS) / 1000)} s de téléversement`
  );

  if (DRY_RUN) {
    for (const [id, lot] of parProduit) {
      const actuel = produits.get(id);
      const vues = [...lot.vues.keys()].sort().join(', ');
      const labels = [...lot.vues.values()].filter((v) => v.label).map((v) => `${v.slot}:${v.label}`).join(' ');
      console.log(
        `   · ${id} — vues ${vues}${labels ? ` — libellés ${labels}` : ''}` +
          ` (actuellement ${nbVues(actuel)} vue(s) en ligne)`
      );
    }
    console.log(`\nDRY_RUN terminé : rien n'a été écrit.`);
    return;
  }

  // --------------------------------------------------------------------------
  // 3. Connexion admin
  // --------------------------------------------------------------------------
  const connexion = await requete('/api/admin/login', {
    method: 'POST',
    body: { credential: ADMIN_PASSWORD },
  });
  if (connexion.status !== 200 || !connexion.json?.token) {
    console.error(`\n✗ Connexion admin refusée (HTTP ${connexion.status}).`);
    process.exit(1);
  }
  const token = connexion.json.token;

  // --------------------------------------------------------------------------
  // 4. Téléversement vue par vue, puis libellés de coloris
  // --------------------------------------------------------------------------
  let envoyees = 0;
  const echecs = [];
  const labelsParProduit = new Map();
  let indice = 0;
  for (const [id, lot] of parProduit) {
    indice += 1;
    const existant = produits.get(id);
    console.log(
      `\n[${indice}/${parProduit.size}] ${existant?.name || id} — ${nbVues(existant)} vue(s) en ligne`
    );
    const labels = [...(existant?.photoLabels || [])];
    for (const slot of [1, 2, 3]) {
      const vue = lot.vues.get(slot);
      if (!vue) continue;
      const octets = await readFile(vue.chemin);
      const res = await requete(
        `/api/admin/products/${encodeURIComponent(id)}/photo?slot=${slot}`,
        { method: 'PUT', token, raw: octets, ctype: vue.mime }
      );
      if (res.status === 200 && res.json?.product) {
        envoyees += 1;
        console.log(
          `   ✓ vue ${slot} — ${relative(DOSSIER, vue.chemin)} (${(vue.taille / 1024).toFixed(0)} Ko)`
        );
      } else {
        echecs.push(`${id} vue ${slot} : HTTP ${res.status} ${res.json?.error || res.texte?.slice(0, 80) || ''}`);
        console.log(`   ✗ vue ${slot} — HTTP ${res.status} ${res.json?.error || ''}`);
      }
      if (vue.label) labels[slot - 1] = vue.label;
      await sleep(DELAI_MS);
    }
    if (labels.some((l) => l)) {
      labelsParProduit.set(id, labels.slice(0, 3));
      const res = await requete(`/api/admin/products/${encodeURIComponent(id)}/photo-labels`, {
        method: 'PATCH',
        token,
        body: { photoLabels: labels.slice(0, 3) },
      });
      if (res.status === 200) {
        console.log(`   ✓ libellés — ${JSON.stringify(res.json?.product?.photoLabels)}`);
      } else {
        echecs.push(`${id} libellés : HTTP ${res.status} ${res.json?.error || ''}`);
        console.log(`   ✗ libellés — HTTP ${res.status} ${res.json?.error || ''}`);
      }
      await sleep(DELAI_MS);
    }
  }

  // --------------------------------------------------------------------------
  // 5. Contrôle final : ce qui est réellement visible sur la boutique
  // --------------------------------------------------------------------------
  await sleep(1000);
  const apres = await requete('/api/catalog');
  const produitsApres = new Map((apres.json?.products || []).map((p) => [p.id, p]));
  let complets = 0;
  const incomplets = [];
  for (const id of parProduit.keys()) {
    const p = produitsApres.get(id);
    if (!p) continue;
    if (nbVues(p) >= 3) complets += 1;
    else incomplets.push(`${id} (${nbVues(p)} vue(s))`);
  }
  const couverture = [...produitsApres.values()].filter((p) => nbVues(p) >= 3).length;

  console.log(`\n========================================================================`);
  console.log(`RÉSULTAT : ${envoyees} image(s) intégrée(s) · ${echecs.length} échec(s)`);
  console.log(`Articles du lot ayant leurs 3 vues : ${complets}/${parProduit.size}`);
  console.log(`Couverture du catalogue : ${couverture}/${produitsApres.size} articles à 3 vues`);
  if (incomplets.length) {
    console.log(`Encore incomplets : ${incomplets.slice(0, 10).join(', ')}`);
  }
  if (echecs.length) {
    console.log(`\nÉchecs à reprendre :`);
    for (const e of echecs.slice(0, 20)) console.log(`   · ${e}`);
  }
  console.log(`========================================================================\n`);
  if (echecs.length) process.exit(1);
}

// Le script ne se lance que s'il est exécuté directement : importé par la suite
// de tests, il n'expose que son analyseur de noms de fichiers.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    console.error(`\n💥 ERREUR FATALE : ${err?.stack || err?.message || err}`);
    process.exit(1);
  });
}
