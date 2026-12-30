// =============================================================================
// PÈRÔKADÔ — Tee-shirts à boutons (col henley, décembre 2026)
// Photos reçues du propriétaire (captures et photos catalogue fournisseur),
// travaillées avant publication : interface de capture, cintres, arrière-
// plans gris et textes retirés — seul le tee-shirt est visible, sur fond
// blanc studio, à sa couleur d'origine. La doublure bleu roi sur cintre en
// bois avec présentoir (dans le lot d'origine) n'a pas été retenue : l'autre
// photo bleu roi, propre, la remplace. La photo orange jointe au lot est un
// tee-shirt col rond déjà vendu (fiche tee-shirt-uni-col-rond) : elle n'est
// pas rattachée ici.
//
// Prix du propriétaire :
// - l'unité : 1 700 F CFA la pièce, commande minimum de 5 pièces pour la
//   livraison (minimum contrôlé à la commande — voir MIN_ORDER_QUANTITIES
//   plus bas et store.placeOrder — et affiché dans la fiche) ;
// - le lot de 50 pièces : 75 000 F CFA payés en ligne (1 500 F la pièce),
//   sur la fiche tee-shirt-a-boutons-lot-50 (quantité 1 = le lot de 50).
// Stocks : 100 pièces ouvertes provisoirement pour l'unité, 2 lots pour le
// lot de 50 ; à confirmer et ajuster dans /admin après comptage.
// Tailles non précisées par le propriétaire pour ce lot : les fiches
// invitent le client à préciser taille et coloris en note à la commande
// (aucune gamme de tailles n'est inventée ici).
// =============================================================================

const img = (file) => `/images/products/${file}`;

// Les 6 coloris des fiches, dans l'ordre d'affichage des galeries :
// la première photo est la photo principale de chaque fiche.
export const TEE_SHIRTS_BOUTONS_COLORIS = [
  { label: 'Rouge', file: 'tee-shirt-boutons-rouge-studio.jpg' },
  { label: 'Bleu roi', file: 'tee-shirt-boutons-bleu-roi-studio.jpg' },
  { label: 'Vert', file: 'tee-shirt-boutons-vert-studio.jpg' },
  { label: 'Marron', file: 'tee-shirt-boutons-marron-studio.jpg' },
  { label: 'Gris', file: 'tee-shirt-boutons-gris-studio.jpg' },
  { label: 'Bleu ciel', file: 'tee-shirt-boutons-bleu-ciel-studio.jpg' },
];

const coloris = TEE_SHIRTS_BOUTONS_COLORIS.map((c) => c.label).join(', ');
const galerie6Coloris = () => ({
  original: img(TEE_SHIRTS_BOUTONS_COLORIS[0].file),
  primaryOriginal: true,
  images: TEE_SHIRTS_BOUTONS_COLORIS.slice(1, 3).map((c) => img(c.file)),
  extraImages: TEE_SHIRTS_BOUTONS_COLORIS.slice(3).map((c) => img(c.file)),
});

export const TEE_SHIRTS_BOUTONS_PRODUCTS = [
  {
    id: 'tee-shirt-a-boutons',
    slug: 'tee-shirt-a-boutons',
    name: 'Tee-shirt à boutons — col henley, manches courtes',
    category: 'mode',
    price: 1700,
    // Provisoire (voir l'en-tête) : à ajuster dans /admin après comptage.
    stock: 100,
    badge: 'Min. 5 pièces',
    featured: false,
    shortDescription:
      `Tee-shirt uni à boutons (col henley) et manches courtes, ${TEE_SHIRTS_BOUTONS_COLORIS.length} coloris. ` +
      '1 700 F la pièce — commande minimum de 5 pièces pour la livraison. Lot de 50 : 75 000 F sur la fiche « lot de 50 ».',
    description:
      `Tee-shirt uni à boutons et manches courtes, col rond à patte boutonnée (2 boutons), présenté en photo studio sur fond blanc, en ${TEE_SHIRTS_BOUTONS_COLORIS.length} coloris : ${coloris}. ` +
      'Prix : 1 700 F CFA la pièce, toutes tailles et tous coloris, payable en ligne à partir de 5 pièces. ' +
      'Commande minimum de 5 tee-shirts pour la livraison : une quantité inférieure à 5 pièces est refusée à la commande. ' +
      'Pour un lot de 50 pièces au tarif dégressif (75 000 F, soit 1 500 F la pièce, payés en ligne), utilisez la fiche « Tee-shirt à boutons — lot de 50 pièces ». ' +
      'Précisez la taille et le coloris souhaités en note à la commande (les coloris peuvent être panachés dans la commande).',
    specs: [
      '1 700 F CFA le tee-shirt — toutes tailles, tous coloris',
      'Commande minimum : 5 pièces pour la livraison',
      'Lot de 50 pièces : 75 000 F (1 500 F la pièce) — voir la fiche « lot de 50 »',
      'Taille et coloris à préciser en note à la commande',
      `Coloris : ${coloris}`,
      'Col à boutons (patte boutonnée, 2 boutons), manches courtes',
    ],
    imageUrl: img(TEE_SHIRTS_BOUTONS_COLORIS[0].file),
  },
  {
    id: 'tee-shirt-a-boutons-lot-50',
    slug: 'tee-shirt-a-boutons-lot-50',
    name: 'Tee-shirt à boutons — lot de 50 pièces',
    category: 'mode',
    // Prix du lot complet : 50 pièces × 1 500 F = 75 000 F.
    price: 75000,
    // Stock exprimé en lots de 50 (100 pièces provisoires = 2 lots).
    stock: 2,
    badge: 'Lot de 50',
    featured: false,
    shortDescription:
      'Lot de 50 tee-shirts à boutons (col henley) : 50 pièces à 1 500 F la pièce (75 000 F le lot), coloris au choix, payés en ligne.',
    description:
      `Lot de 50 tee-shirts unis à boutons et manches courtes, col rond à patte boutonnée (2 boutons), présentés en photo studio sur fond blanc, en ${TEE_SHIRTS_BOUTONS_COLORIS.length} coloris : ${coloris}. ` +
      'Le prix de cette fiche (75 000 F CFA) est celui du lot complet : 50 pièces à 1 500 F la pièce, payable directement en ligne — quantité 1 = 50 tee-shirts. ' +
      'Ce lot respecte largement la commande minimum de 5 pièces pour la livraison. ' +
      'Précisez la taille et le coloris souhaités en note à la commande (les tailles et coloris peuvent être panachés dans le lot). ' +
      'Pour acheter à l’unité (1 700 F la pièce, minimum 5 pièces), utilisez la fiche « Tee-shirt à boutons — col henley, manches courtes ».',
    specs: [
      'Le lot complet (50 tee-shirts) : 75 000 F CFA, payés en ligne',
      'Soit 1 500 F CFA la pièce à partir de 50 pièces',
      'Soit 10 000 F économisés par rapport à 50 pièces à 1 700 F',
      'Quantité 1 = 1 lot de 50 tee-shirts',
      'Taille et coloris panachables — à préciser en note à la commande',
      `Coloris : ${coloris}`,
      'Col à boutons (patte boutonnée, 2 boutons), manches courtes',
    ],
    imageUrl: img(TEE_SHIRTS_BOUTONS_COLORIS[0].file),
  },
];

// Minimum de commande par article (en pièces), contrôlé côté serveur dans
// store.placeOrder et reflété dans l'interface (sélecteur de quantité,
// bouton d'ajout, panier). Seuls les articles listés ici ont un minimum :
// la fiche lot de 50 n'y figure pas, car quantité 1 y vaut déjà 50 pièces.
export const MIN_ORDER_QUANTITIES = {
  'tee-shirt-a-boutons': 5,
};

// Galeries des deux fiches : les 6 coloris. La photo principale ouvre la
// galerie, les deux suivantes occupent les emplacements 2 et 3, les autres
// coloris sont ajoutés en « extraImages » (même mécanisme que les chaussures).
export const TEE_SHIRTS_BOUTONS_GALLERIES = {
  'tee-shirt-a-boutons': galerie6Coloris(),
  'tee-shirt-a-boutons-lot-50': galerie6Coloris(),
};
