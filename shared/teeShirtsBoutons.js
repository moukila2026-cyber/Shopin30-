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
// Prix du propriétaire : 1 700 F CFA la pièce, commande minimum de 5 pièces
// pour la livraison. Le minimum est contrôlé à la commande (le serveur
// refuse une quantité inférieure — voir MIN_ORDER_QUANTITIES plus bas et
// store.placeOrder) et affiché dans la fiche et le sélecteur de quantité.
// Stock : 100 pièces ouvertes provisoirement, à confirmer dans /admin.
// Tailles non précisées par le propriétaire pour ce lot : la fiche invite
// le client à préciser taille et coloris en note à la commande (aucune
// gamme de tailles n'est inventée ici).
// =============================================================================

const img = (file) => `/images/products/${file}`;

// Les 6 coloris de la fiche, dans l'ordre d'affichage de la galerie :
// la première photo est la photo principale de la fiche.
export const TEE_SHIRTS_BOUTONS_COLORIS = [
  { label: 'Rouge', file: 'tee-shirt-boutons-rouge-studio.jpg' },
  { label: 'Bleu roi', file: 'tee-shirt-boutons-bleu-roi-studio.jpg' },
  { label: 'Vert', file: 'tee-shirt-boutons-vert-studio.jpg' },
  { label: 'Marron', file: 'tee-shirt-boutons-marron-studio.jpg' },
  { label: 'Gris', file: 'tee-shirt-boutons-gris-studio.jpg' },
  { label: 'Bleu ciel', file: 'tee-shirt-boutons-bleu-ciel-studio.jpg' },
];

const coloris = TEE_SHIRTS_BOUTONS_COLORIS.map((c) => c.label).join(', ');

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
      '1 700 F la pièce — commande minimum de 5 pièces pour la livraison.',
    description:
      `Tee-shirt uni à boutons et manches courtes, col rond à patte boutonnée (2 boutons), présenté en photo studio sur fond blanc, en ${TEE_SHIRTS_BOUTONS_COLORIS.length} coloris : ${coloris}. ` +
      'Prix : 1 700 F CFA la pièce, toutes tailles et tous coloris, payable en ligne à partir de 5 pièces. ' +
      'Commande minimum de 5 tee-shirts pour la livraison : une quantité inférieure à 5 pièces est refusée à la commande. ' +
      'Précisez la taille et le coloris souhaités en note à la commande (les coloris peuvent être panachés dans la commande).',
    specs: [
      '1 700 F CFA le tee-shirt — toutes tailles, tous coloris',
      'Commande minimum : 5 pièces pour la livraison',
      'Taille et coloris à préciser en note à la commande',
      `Coloris : ${coloris}`,
      'Col à boutons (patte boutonnée, 2 boutons), manches courtes',
    ],
    imageUrl: img(TEE_SHIRTS_BOUTONS_COLORIS[0].file),
  },
];

// Minimum de commande par article (en pièces), contrôlé côté serveur dans
// store.placeOrder et reflété dans l'interface (sélecteur de quantité,
// bouton d'ajout, panier). Seuls les articles listés ici ont un minimum.
export const MIN_ORDER_QUANTITIES = {
  'tee-shirt-a-boutons': 5,
};

// Galerie de la fiche : les 6 coloris. La photo principale ouvre la galerie,
// les deux suivantes occupent les emplacements 2 et 3, les autres coloris
// sont ajoutés en « extraImages » (même mécanisme que les arrivages chaussures).
export const TEE_SHIRTS_BOUTONS_GALLERIES = {
  'tee-shirt-a-boutons': {
    original: img(TEE_SHIRTS_BOUTONS_COLORIS[0].file),
    primaryOriginal: true,
    images: TEE_SHIRTS_BOUTONS_COLORIS.slice(1, 3).map((c) => img(c.file)),
    extraImages: TEE_SHIRTS_BOUTONS_COLORIS.slice(3).map((c) => img(c.file)),
  },
};
