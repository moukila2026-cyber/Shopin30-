import { INITIAL_PRODUCTS } from '../shared/catalog.js';
import { appendFileSync } from 'node:fs';
// Vérifie les images du catalogue public sans authentification ni modification de données.
const base = 'https://www.perokado.com';
const response = await fetch(`${base}/api/catalog`, { signal: AbortSignal.timeout(30000) });
if (!response.ok) throw new Error(`Catalogue HTTP ${response.status}`);
const { products, paymentMethods, settings } = await response.json();
if (!Array.isArray(products) || !products.length) throw new Error('Catalogue vide ou invalide');
if (paymentMethods?.length !== 1 || paymentMethods[0].id !== 'wave') throw new Error('Configuration paiement inattendue');
const otherResponse = await fetch('https://shopin30-market.vercel.app/api/catalog', { signal: AbortSignal.timeout(30000) });
if (!otherResponse.ok) throw new Error(`Autre catalogue HTTP ${otherResponse.status}`);
const otherProducts = (await otherResponse.json()).products;
const publicIds = new Set(products.map(p => p.id));
const missing = otherProducts.filter(p => !publicIds.has(p.id));
const absentInitial = INITIAL_PRODUCTS.filter(p => !publicIds.has(p.id));
const byCategory = {};
for (const p of absentInitial) byCategory[p.category] = (byCategory[p.category] || 0) + 1;
const initialComparison = `Catalogue code: ${INITIAL_PRODUCTS.length}, absents du public: ${absentInitial.length} (${Object.entries(byCategory).map(([k,v]) => `${k}:${v}`).join(' ')})`;
console.log(initialComparison, absentInitial.map(p => p.id).join(', '));
if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `initial=${initialComparison.slice(0, 140)}\n`);
// Base de données EN LIGNE (modifiable dans /gestion) vs catalogue statique du
// code : les écarts de prix/image signalés ici sont les modifications admin du
// commerçant réellement appliquées sur le site. Un commerçant qui vient de
// changer un prix dans /gestion DOIT voir cet écart — sinon la modification
// n'a pas atteint la base de production.
const liveById = new Map(products.map((p) => [p.id, p]));
const priceDiffs = [];
const imageDiffs = [];
let lastUpdate = '';
for (const s of INITIAL_PRODUCTS) {
  const l = liveById.get(s.id);
  if (!l) continue;
  if (Number(l.price) !== Number(s.price)) priceDiffs.push(`${s.id}:${s.price}->${l.price}`);
  if (l.imageUrl !== s.imageUrl) imageDiffs.push(s.id);
  if (l.updatedAt && l.updatedAt > lastUpdate) lastUpdate = l.updatedAt;
}
const gestionComparison = `Modifs /gestion appliquees en ligne: ${priceDiffs.length} prix, ${imageDiffs.length} images; derniere maj DB: ${lastUpdate || 'inconnue'}`;
console.log(gestionComparison, priceDiffs.slice(0, 8).join(' | '), imageDiffs.slice(0, 8).join(', '));
if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `gestion=${gestionComparison.slice(0, 140)}\n`);
// ---------------------------------------------------------------------------
// MARKETPLACE : la vitrine des commerçants partenaires et l'Espace vendeur
// doivent répondre en production (réécritures Vercel + API + commission).
// ---------------------------------------------------------------------------
// ---------------------------------------------------------------------------
// COMPTE WAVE D'ENCAISSEMENT UNIQUE — confirme par le proprietaire le
// 29/11/2026 : +225 05 46 69 74 78. Toutes les transactions du site y passent,
// articles maison comme articles partenaires. La valeur stockee en base prime
// sur la variable WAVE_PHONE et sur la valeur par defaut du code : c'est donc
// elle qu'il faut verifier, telle qu'elle est reellement servie a la boutique.
// Comparaison sur les chiffres seuls, l'indicatif 225 pouvant etre absent.
// ---------------------------------------------------------------------------
const WAVE_ATTENDU = '0546697478';
const waveBrut = String(settings?.wavePhone || '');
const waveChiffres = waveBrut.replace(/\D/g, '');
const waveLocal = waveChiffres.startsWith('225') ? waveChiffres.slice(3) : waveChiffres;
const waveOk = waveLocal === WAVE_ATTENDU;
const waveComparison = `Compte Wave d'encaissement: ${waveBrut || 'ABSENT'} — ${waveOk ? 'conforme au numero confirme (05 46 69 74 78)' : `NON CONFORME, attendu 05 46 69 74 78 (chiffres lus: ${waveChiffres || 'aucun'})`}`;
console.log(waveComparison);
if (process.env.GITHUB_OUTPUT) {
  appendFileSync(process.env.GITHUB_OUTPUT, `wave=${waveComparison.slice(0, 140)}\n`);
  appendFileSync(process.env.GITHUB_OUTPUT, `wave_ok=${waveOk ? '1' : '0'}\n`);
}

const marketResponse = await fetch(`${base}/api/marketplace`, { signal: AbortSignal.timeout(30000) });
if (!marketResponse.ok) throw new Error(`API Marketplace HTTP ${marketResponse.status}`);
const market = await marketResponse.json();
if (typeof market.enabled !== 'boolean') throw new Error('Réponse Marketplace invalide (enabled manquant)');
if (market.enabled && !(Number(market.commissionBps) >= 0)) {
  throw new Error('Commission Marketplace absente ou invalide');
}
const vendorProductsInCatalog = products.filter((p) => p.vendorId);
// Cohérence : chaque article partenaire du catalogue doit avoir sa boutique
const orphans = vendorProductsInCatalog.filter((p) => !p.vendor?.shopName);
if (orphans.length) throw new Error(`Articles partenaires sans boutique : ${orphans.map((p) => p.id).join(', ')}`);

const vendorPage = await fetch(`${base}/vendeur`, { signal: AbortSignal.timeout(30000) });
const vendorHtml = await vendorPage.text();
if (!vendorPage.ok || !vendorHtml.includes('vendor-root')) {
  throw new Error(`Espace vendeur HTTP ${vendorPage.status} : vendor.html n'est pas servi sur /vendeur`);
}
const marketPage = await fetch(`${base}/marketplace`, { signal: AbortSignal.timeout(30000) });
const marketPageHtml = await marketPage.text();
if (!marketPage.ok || !marketPageHtml.includes('id="root"')) {
  throw new Error(`Vitrine Marketplace HTTP ${marketPage.status} : la boutique n'est pas servie sur /marketplace`);
}

// Signal de vie des articles partenaires : la date de dernière modification
// prouve qu'une migration ou un enregistrement les a bien touchés en ligne (les
// articles partenaires ne font pas partie du catalogue statique du code, donc le
// contrôle « modifs /gestion » ci-dessus ne les voit jamais). Le nombre d'articles
// à 3 vues suit l'exigence « au moins 3 vues par article ».
const vendorUpdates = vendorProductsInCatalog
  .map((p) => p.updatedAt || '')
  .filter(Boolean)
  .sort();
const lastVendorUpdate = vendorUpdates[vendorUpdates.length - 1] || 'inconnue';
// `galleryUrls` contient déjà l'image principale en première position : on compte
// donc les URL DISTINCTES (image principale + galerie) pour ne pas compter une
// vue deux fois.
const nbVues = (p) =>
  new Set([p.imageUrl, ...(p.galleryUrls || [])].filter(Boolean)).size;
const threeViews = (list) => list.filter((p) => nbVues(p) >= 3).length;
// Le libellé part en statut GitHub (140 caractères maximum) : il est donc
// volontairement compact, sans quoi la date de dernière modification — le signal
// le plus utile — serait coupée.
const pluriel = (n) => (n > 1 ? 's' : '');
const marketplaceComparison = `Marketplace ${market.enabled ? 'active' : 'fermee'} ${market.commissionPercent}%: ${market.vendors?.length ?? 0} boutique${pluriel(market.vendors?.length ?? 0)}, ${market.products?.length ?? 0} article${pluriel(market.products?.length ?? 0)} part. (${vendorProductsInCatalog.length} au cat.), 3 vues ${threeViews(vendorProductsInCatalog)}/${vendorProductsInCatalog.length} part. et ${threeViews(products)}/${products.length} total, maj ${String(lastVendorUpdate).slice(0, 16).replace('T', ' ')}`;
console.log(marketplaceComparison, '(pages /vendeur et /marketplace servies)');
if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `marketplace=${marketplaceComparison.slice(0, 140)}\n`);

const otherUploads = otherProducts.reduce((count, p) => count + (p.uploadedPhotoSlots || []).filter(Boolean).length, 0);
const comparison = `Autre site: ${otherProducts.length} produits, ${otherUploads} photos televersees; ${missing.length} produits absents sur perokado.com`;
console.log(comparison, missing.map(p => p.id).join(', '));
if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `comparison=${comparison}\n`);
const images = new Map();
let uploaded = 0;
for (const p of products) {
  uploaded += (p.uploadedPhotoSlots || []).filter(Boolean).length;
  const urls = [p.imageUrl, ...(p.galleryUrls || [])].filter(Boolean);
  if (!urls.length) throw new Error(`Aucune image : ${p.id}`);
  for (const path of urls) {
    const url = new URL(path, base);
    if (url.origin !== base) throw new Error(`Image extérieure non vérifiée : ${p.id}`);
    if (!images.has(url.href)) images.set(url.href, []);
    images.get(url.href).push(p.id);
  }
}
const tasks = [...images.entries()];
const errors = [];
async function worker() {
  while (tasks.length) {
    const [url, ids] = tasks.pop();
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(30000) });
      const type = r.headers.get('content-type') || '';
      if (!r.ok || !type.toLowerCase().startsWith('image/')) throw new Error(`HTTP ${r.status}, type ${type}`);
      const b = new Uint8Array(await r.arrayBuffer());
      if (!b.length) throw new Error('image vide');
    } catch (e) { errors.push(`${ids.join(', ')} : ${url} : ${e.message}`); }
  }
}
await Promise.all(Array.from({length: 5}, worker));
const summary = `${products.length} produits, ${images.size} images, ${uploaded} photos televersees, ${errors.length} erreurs`;
console.log(summary);
if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `summary=${summary}\n`);
for (const e of errors) console.error(e);
if (errors.length) process.exitCode = 1;
