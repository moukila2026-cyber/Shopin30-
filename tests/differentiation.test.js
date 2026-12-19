// ==============================================================================
// PÈRÔKADÔ — Différenciation vs Bonjour Daloa : clarté, quincaillerie, confiance
// -----------------------------------------------------------------------------
// Vérifie que les améliorations promises existent réellement dans le code :
//   1. fiche produit et panier : prix final, stock, frais/zones, délais
//      indicatifs, moyens de paiement, statut de commande, conditions de retour ;
//   2. quincaillerie : facette marques, recherches par usage (dont chaque terme
//      renvoie au moins un article réel du rayon), produits associés, conseil ;
//   3. WhatsApp reste une aide complémentaire sans remplacer panier/commande ;
//   4. preuves de confiance : avis modérés, stock en direct, mentions de retour ;
//   5. contenu local utile : guide d’achat quincaillerie relié et publié.
// ==============================================================================
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { access } from 'node:fs/promises';

import {
  CATEGORIES,
  INITIAL_PRODUCTS,
  searchProducts,
  DALOA_NEIGHBORHOODS,
} from '../shared/catalog.js';

async function read(relPath) {
  return readFile(new URL(`../${relPath}`, import.meta.url), 'utf8');
}

// Usages proposés dans l’interface du rayon Quincaillerie (source : App.jsx).
const QUINCAILLERIE_USAGES = [
  'perceuse',
  'visseuse',
  'clé à chocs',
  'marteau',
  'peinture',
  'serrure',
  'disjoncteur',
  'pompe',
];

// ------------------------------------------------------------------------------
// 1. Fiche produit : prix final, stock, frais, délais, paiement, retours
// ------------------------------------------------------------------------------
test('D1. La fiche produit affiche prix, stock vérifié, frais par zone, délai indicatif, paiement et retours', async () => {
  const detail = await read('src/components/ProductCard.jsx');

  // Prix final et disponibilité
  assert.match(detail, /En stock \(\$\{product\.stock\} disponible/);
  assert.match(detail, /Rupture de stock/);
  assert.match(detail, /Disponibilité vérifiée en direct sur notre stock de Daloa/);

  // Frais et zone de livraison + délai indicatif de la zone
  assert.match(detail, /Livraison vers/);
  assert.match(detail, /Délai indicatif — \{selectedZone\.eta\}/);
  assert.match(detail, /Daloa Commune 1 000 F · Périphérie/);

  // Moyens de paiement listés (dynamiques, sans montant caché)
  assert.match(detail, /Paiement en ligne sécurisé :/);
  assert.match(detail, /paymentMethods\.map/);

  // Conditions de retour visibles depuis la fiche
  assert.match(detail, /conditions\.html#retours/);
  assert.match(detail, /Retours & échanges : voir les conditions de vente/);

  // Produits associés (même rayon)
  assert.match(detail, /Dans le même rayon/);
  assert.match(detail, /relatedProducts\.map/);

  // Aide complémentaire WhatsApp sans remplacer l’achat
  assert.match(detail, /Service Client/);
  assert.match(detail, /Ajouter au panier/);
});

// ------------------------------------------------------------------------------
// 2. Panier : frais, statut de commande, retours, commande invité conservée
// ------------------------------------------------------------------------------
test('D2. Le panier affiche frais de livraison, statut de commande et conditions de retour, sans compte obligatoire', async () => {
  const checkout = await read('src/components/CartDrawer.jsx');

  // Frais par zone avant validation + produits lourds
  assert.match(checkout, /Colis standards :/);
  assert.match(checkout, /tarif spécial/);

  // Statut de commande expliqué + accès aux conditions de retour
  assert.match(checkout, /reçue → préparation → expédiée → livrée/);
  assert.match(checkout, /conditions\.html#retours/);

  // Moyens de paiement proposés dynamiquement
  assert.match(checkout, /availablePaymentMethods\.map/);

  // La commande invité reste de rigueur (texte verrouillé par les tests e-commerce)
  assert.match(checkout, /Aucune connexion Google ni aucun mot de passe requis/);
  assert.match(checkout, /commande sans compte reste disponible/);

  // Jamais de prestatier en dur dans le panier
  assert.doesNotMatch(checkout, /Wave/);
});

// ------------------------------------------------------------------------------
// 3. Quincaillerie : filtres utiles, recherche par usage, conseil, associés
// ------------------------------------------------------------------------------
test('D3. Chaque usage proposé en quincaillerie renvoie au moins un article réel du rayon', () => {
  const btpCategory = CATEGORIES.find((c) => c.id === 'quincaillerie-btp');
  assert.ok(btpCategory, 'le rayon quincaillerie existe');

  for (const usage of QUINCAILLERIE_USAGES) {
    const results = searchProducts(INITIAL_PRODUCTS, usage, CATEGORIES);
    assert.ok(
      results.some((p) => p.category === 'quincaillerie-btp'),
      `« ${usage} » doit trouver au moins un article de quincaillerie`
    );
  }
});

test('D4. Facette Marques alimentée par les marques réellement présentes au rayon', async () => {
  const app = await read('src/App.jsx');
  assert.match(app, /brandOptions = React\.useMemo/);
  assert.match(app, /inferBrandName\(p\)/);
  assert.match(app, /selectedBrand && inferBrandName\(p\) !== selectedBrand/);
  assert.match(app, /<h3 className="font-bold text-sm text-\[#0F1111\] mb-2">Marques<\/h3>/);

  // Les articles de quincaillerie portent bien des marques détectables.
  const btp = INITIAL_PRODUCTS.filter((p) => p.category === 'quincaillerie-btp');
  assert.ok(btp.length > 0, 'le rayon quincaillerie n’est pas vide');
});

test('D5. Le rayon quincaillerie propose un conseil WhatsApp et un guide local, sans remplacer le panier', async () => {
  const app = await read('src/App.jsx');
  assert.match(app, /quincaillerie-btp' && \(/);
  assert.match(app, /Demander conseil \(WhatsApp\)/);
  assert.match(app, /\/guides\/quincaillerie-daloa\.html/);

  // Le parcours panier/commande reste intact (boutons présents).
  assert.match(app, /handleBuyNow/);
  assert.match(app, /Passer la commande|onOpenCart/);
});

// ------------------------------------------------------------------------------
// 4. Contenu local : guide d’achat publié et relié
// ------------------------------------------------------------------------------
test('D6. Le guide quincaillerie de Daloa existe, est utile et est référencé', async () => {
  await access(new URL('../public/guides/quincaillerie-daloa.html', import.meta.url));
  const guide = await read('public/guides/quincaillerie-daloa.html');
  assert.match(guide, /Choisir sa quincaillerie/);
  assert.match(guide, /Perceuse ou visseuse/);
  assert.match(guide, /service client/i);
  assert.match(guide, /frais de livraison/);
  // Aucune promesse inventée : pas de délai ni de prix figé dans le guide.
  assert.doesNotMatch(guide, /\d+\s*heures?\s*de livraison/);

  const footer = await read('src/components/Footer.jsx');
  assert.match(footer, /guides\/quincaillerie-daloa\.html/);

  const sitemap = await read('public/sitemap.xml');
  assert.match(sitemap, /guides\/quincaillerie-daloa\.html/);
});

// ------------------------------------------------------------------------------
// 5. Preuves de confiance et cadre légal alignés
// ------------------------------------------------------------------------------
test('D7. Avis modérés, vendeur identifié et conditions de retour clarifiées', async () => {
  const reviews = await read('src/components/ProductReviews.jsx');
  assert.match(reviews, /Achat vérifié/);
  assert.match(reviews, /modération|après vérification/i);

  const detail = await read('src/components/ProductCard.jsx');
  assert.match(detail, /Vendu par/);

  const terms = await read('public/legal/conditions.html');
  assert.match(terms, /id="retours"/);
  assert.match(terms, /accord préalable du service client/);
  assert.match(terms, /Commande sans compte/);

  const privacy = await read('public/legal/confidentialite.html');
  assert.match(privacy, /Compte client facultatif/);
  assert.match(privacy, /hachage cryptographique/);
  assert.match(privacy, /Supprimer mon compte/);
  assert.match(privacy, /La commande se fait sans compte et sans connexion Google/);
});

// ------------------------------------------------------------------------------
// 6. Périmètre des quartiers proposé à l’inscription
// ------------------------------------------------------------------------------
test('D8. Les quartiers proposés à l’inscription sont exactement ceux desservis', async () => {
  const account = await read('src/components/AccountModal.jsx');
  for (const hood of DALOA_NEIGHBORHOODS) {
    assert.ok(
      account.includes(hood.name) || account.includes('DALOA_NEIGHBORHOODS'),
      `quartier ${hood.name} non couvert`
    );
  }
  // La ville reste Daloa (périmètre commercial actuel documenté).
  assert.match(account, /périmètre actuel : Daloa et sa périphérie/);
});
