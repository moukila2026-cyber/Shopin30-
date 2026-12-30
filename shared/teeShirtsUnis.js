// =============================================================================
// PÈRÔKADÔ — Tee-shirts unis col rond (décembre 2026)
// 8 photos studio reçues du propriétaire, travaillées avant publication :
// arrière-plan boutique remplacé par un fond blanc, personne retirée,
// plis lissés — seul le tee-shirt est visible, à sa couleur d'origine.
// Le modèle à boutons fait l'objet d'un autre lot (voir teeShirtsBoutons.js) :
// il n'est PAS rattaché à ces fiches.
//
// Tarifs du propriétaire (toutes tailles, tous coloris) — payables en ligne
// au prix exact grâce à trois fiches, car une fiche du catalogue ne porte
// qu'un seul prix :
// - l'unité : 2 000 F CFA la pièce (fiche tee-shirt-uni-col-rond) ;
// - la douzaine : 19 000 F CFA les 12 pièces (fiche …-douzaine, prix du lot) ;
// - la cinquantaine : 50 pièces à 1 500 F/pièce, soit 75 000 F (tarif corrigé par le propriétaire)
//   (fiche …-lot-50, prix du lot).
// Quantité 1 sur une fiche lot = le lot complet décrit sur la fiche.
// Tailles : S, M, L, XL, 2XL — taille et coloris (panachage libre dans les
// lots) à préciser en note à la commande.
// Stock : 100 pièces confirmé par le propriétaire pour la fiche unité.
// Les stocks des fiches lots sont exprimés en lots (douzaine : 8 lots,
// cinquantaine : 2 lots) ; les stocks des fiches sont gérés indépendamment
// dans /admin — après une vente en lot, le stock de l'unité s'ajuste
// dans la console si le comptage physique l'exige.
// =============================================================================

const img = (file) => `/images/products/${file}`;

// Les 8 coloris des fiches, dans l'ordre d'affichage des galeries :
// la première photo est la photo principale de chaque fiche.
export const TEE_SHIRTS_UNIS_COLORIS = [
  { label: 'Bleu ciel', file: 'tee-shirt-uni-bleu-ciel-studio.jpg' },
  { label: 'Rose pâle', file: 'tee-shirt-uni-rose-pale-studio.jpg' },
  { label: 'Marron terracotta', file: 'tee-shirt-uni-marron-terracotta-studio.jpg' },
  { label: 'Pêche', file: 'tee-shirt-uni-peche-studio.jpg' },
  { label: 'Orange vif', file: 'tee-shirt-uni-orange-vif-studio.jpg' },
  { label: 'Blanc cassé', file: 'tee-shirt-uni-blanc-casse-studio.jpg' },
  { label: 'Gris taupe', file: 'tee-shirt-uni-gris-taupe-studio.jpg' },
  { label: 'Vert bouteille', file: 'tee-shirt-uni-vert-bouteille-studio.jpg' },
];

const coloris = TEE_SHIRTS_UNIS_COLORIS.map((c) => c.label).join(', ');
const galerie8Coloris = () => ({
  original: img(TEE_SHIRTS_UNIS_COLORIS[0].file),
  primaryOriginal: true,
  images: TEE_SHIRTS_UNIS_COLORIS.slice(1, 3).map((c) => img(c.file)),
  extraImages: TEE_SHIRTS_UNIS_COLORIS.slice(3).map((c) => img(c.file)),
});

export const TEE_SHIRTS_UNIS_PRODUCTS = [
  {
    id: 'tee-shirt-uni-col-rond',
    slug: 'tee-shirt-uni-col-rond',
    name: 'Tee-shirt uni — col rond, manches courtes (S à 2XL)',
    category: 'mode',
    price: 2000,
    // 100 pièces : stock confirmé par le propriétaire.
    stock: 100,
    badge: 'Nouveau',
    featured: false,
    shortDescription:
      `Tee-shirt uni col rond et manches courtes, ${TEE_SHIRTS_UNIS_COLORIS.length} coloris, tailles S, M, L, XL et 2XL. ` +
      '2 000 F la pièce. Douzaine (12 pièces) : 19 000 F sur la fiche « douzaine » ; lot de 50 : 1 500 F la pièce sur la fiche « lot de 50 ».',
    description:
      `Tee-shirt uni à col rond et manches courtes, présenté en photo studio sur fond blanc, en ${TEE_SHIRTS_UNIS_COLORIS.length} coloris : ${coloris}. ` +
      'Tailles S, M, L, XL et 2XL — précisez la taille et le coloris souhaités en note à la commande. ' +
      'Cette fiche vend le tee-shirt à l’unité : 2 000 F CFA la pièce, toutes tailles et tous coloris, payable en ligne. ' +
      'Pour payer le tarif dégressif en ligne, choisissez la fiche correspondante : « Tee-shirt uni — douzaine (12 pièces) » à 19 000 F, ' +
      'ou « Tee-shirt uni — lot de 50 pièces » à 1 500 F la pièce (75 000 F le lot). Les tailles et coloris peuvent être panachés dans un lot : précisez-les en note à la commande.',
    specs: [
      '2 000 F CFA le tee-shirt — toutes tailles, tous coloris',
      'Douzaine (12 pièces) : 19 000 F — voir la fiche « douzaine »',
      'Lot de 50 pièces : 1 500 F la pièce (75 000 F) — voir la fiche « lot de 50 »',
      'Tailles S, M, L, XL, 2XL — taille et coloris à préciser en note à la commande',
      `Coloris : ${coloris}`,
      'Col rond uni, manches courtes',
    ],
    imageUrl: img(TEE_SHIRTS_UNIS_COLORIS[0].file),
  },
  {
    id: 'tee-shirt-uni-col-rond-douzaine',
    slug: 'tee-shirt-uni-col-rond-douzaine',
    name: 'Tee-shirt uni — douzaine (12 pièces)',
    category: 'mode',
    // Prix du lot complet : 12 pièces à 19 000 F (au lieu de 12 × 2 000 F).
    price: 19000,
    // Stock exprimé en douzaines (100 pièces confirmées ≈ 8 douzaines).
    stock: 8,
    badge: 'Pack douzaine',
    featured: false,
    shortDescription:
      'Douzaine de tee-shirts unis col rond : 12 pièces, tailles S à 2XL et coloris au choix (panachage possible), 19 000 F payés en ligne.',
    description:
      `Douzaine (12 tee-shirts) unis à col rond et manches courtes, présentés en photo studio sur fond blanc, en ${TEE_SHIRTS_UNIS_COLORIS.length} coloris : ${coloris}. ` +
      'Le prix de cette fiche (19 000 F CFA) est celui de la douzaine complète, payable directement en ligne — quantité 1 = 12 tee-shirts. ' +
      'Tailles S, M, L, XL et 2XL, coloris au choix : les tailles et coloris peuvent être panachés dans la douzaine, précisez-les en note à la commande. ' +
      'Pour acheter à l’unité (2 000 F la pièce), utilisez la fiche « Tee-shirt uni — col rond, manches courtes (S à 2XL) ».',
    specs: [
      'La douzaine complète (12 tee-shirts) : 19 000 F CFA, payés en ligne',
      'Soit 5 000 F économisés par rapport à 12 pièces à 2 000 F',
      'Quantité 1 = 1 douzaine (12 tee-shirts)',
      'Tailles S, M, L, XL, 2XL et coloris panachables — à préciser en note à la commande',
      `Coloris : ${coloris}`,
      'Col rond uni, manches courtes',
    ],
    imageUrl: img(TEE_SHIRTS_UNIS_COLORIS[0].file),
  },
  {
    id: 'tee-shirt-uni-col-rond-lot-50',
    slug: 'tee-shirt-uni-col-rond-lot-50',
    name: 'Tee-shirt uni — lot de 50 pièces (cinquantaine)',
    category: 'mode',
    // Prix du lot complet : 50 pièces × 1 500 F = 75 000 F.
    price: 75000,
    // Stock exprimé en lots de 50 (100 pièces confirmées = 2 lots).
    stock: 2,
    badge: 'Lot de 50',
    featured: false,
    shortDescription:
      'Lot de 50 tee-shirts unis col rond : 50 pièces à 1 500 F la pièce (75 000 F le lot), tailles S à 2XL et coloris au choix, payés en ligne.',
    description:
      `Lot de 50 tee-shirts unis à col rond et manches courtes, présentés en photo studio sur fond blanc, en ${TEE_SHIRTS_UNIS_COLORIS.length} coloris : ${coloris}. ` +
      'Le prix de cette fiche (75 000 F CFA) est celui du lot complet : 50 pièces à 1 500 F la pièce, payable directement en ligne — quantité 1 = 50 tee-shirts. ' +
      'Tailles S, M, L, XL et 2XL, coloris au choix : les tailles et coloris peuvent être panachés dans le lot, précisez-les en note à la commande. ' +
      'Pour acheter à l’unité (2 000 F la pièce) ou par douzaine (19 000 F les 12 pièces), utilisez les fiches « Tee-shirt uni — col rond, manches courtes (S à 2XL) » et « Tee-shirt uni — douzaine (12 pièces) ».',
    specs: [
      'Le lot complet (50 tee-shirts) : 75 000 F CFA, payés en ligne',
      'Soit 1 500 F CFA la pièce à partir de 50 pièces',
      'Soit 25 000 F économisés par rapport à 50 pièces à 2 000 F',
      'Quantité 1 = 1 lot de 50 tee-shirts',
      'Tailles S, M, L, XL, 2XL et coloris panachables — à préciser en note à la commande',
      `Coloris : ${coloris}`,
      'Col rond uni, manches courtes',
    ],
    imageUrl: img(TEE_SHIRTS_UNIS_COLORIS[0].file),
  },
];

// Galeries des trois fiches : les 8 coloris. La photo principale ouvre la
// galerie, les deux suivantes occupent les emplacements 2 et 3, les autres
// coloris sont ajoutés en « extraImages » (même mécanisme que les chaussures).
export const TEE_SHIRTS_UNIS_GALLERIES = {
  'tee-shirt-uni-col-rond': galerie8Coloris(),
  'tee-shirt-uni-col-rond-douzaine': galerie8Coloris(),
  'tee-shirt-uni-col-rond-lot-50': galerie8Coloris(),
};
