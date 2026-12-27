// =============================================================================
// PÈRÔKADÔ — Tee-shirts unis SANS MARQUE et SANS LOGO (rayon Mode)
// Informations du propriétaire (27/12/2026) :
//   - Tailles : S, M, L, XL, 2XL
//   - À l'unité : 2 000 F CFA la pièce
//   - Lot de 12 pièces : 19 000 F CFA
//   - EN GROS : 1 700 F CFA la pièce à partir de 50 pièces (lot de 50 = 85 000 F)
// La liste précise des couleurs et les photos réelles du stock n'étaient pas
// jointes au message d'origine : la couleur et la taille se précisent en note
// à la commande (même fonctionnement que les chaussures et les tuniques), et
// les visuels du catalogue montrent des tee-shirts unis sans aucun logo.
// Les photos réelles pourront remplacer ces visuels via /gestion à réception
// du stock, sans changer les fiches.
// =============================================================================

const TAILLES = 'S, M, L, XL, 2XL';

const grillePrix = [
  'Sans marque, sans logo — modèle uni',
  `Tailles : ${TAILLES} (à préciser en note à la commande)`,
  'Couleur à préciser en note à la commande',
  'À l’unité : 2 000 F · Lot de 12 : 19 000 F · En gros dès 50 pièces : 1 700 F / pièce',
];

export const TSHIRTS_PRODUCTS = [
  {
    id: 'tshirt-uni-sans-marque-sans-logo',
    slug: 'tee-shirt-uni-sans-marque-sans-logo',
    name: 'Tee-Shirt Uni — Sans Marque, Sans Logo',
    category: 'mode',
    price: 2000,
    compareAtPrice: null,
    stock: 100,
    badge: 'Sans marque · Sans logo',
    featured: true,
    isHeavy: false,
    shortDescription:
      'Tee-shirt uni sans marque et sans logo, tailles S, M, L, XL, 2XL. 2 000 F la pièce · lot de 12 à 19 000 F · en gros dès 50 pièces : 1 700 F la pièce.',
    description:
      'Le tee-shirt uni indispensable, sans marque et sans logo : parfait au quotidien, pour le travail, les uniformes d’équipe ou comme base à personnaliser (impression, broderie…). Tailles disponibles : S, M, L, XL et 2XL — précisez la taille et la couleur souhaitées en note à la commande. Grille de prix Pèrôkadô : 1 pièce à 2 000 F ; lot de 12 pièces à 19 000 F (voir la fiche « Lot de 12 ») ; en gros à partir de 50 pièces à 1 700 F la pièce (voir la fiche « En gros »). Contactez Pèrôkadô pour confirmer la disponibilité des couleurs avant commande.',
    specs: [...grillePrix],
    imageUrl: '/images/products/tshirt-uni-sans-marque-sans-logo.jpg',
  },
  {
    id: 'tshirt-uni-lot-12',
    slug: 'lot-12-tee-shirts-unis-sans-marque-sans-logo',
    name: 'Lot de 12 Tee-Shirts Unis — Sans Marque, Sans Logo',
    category: 'mode',
    price: 19000,
    compareAtPrice: 24000,
    stock: 8,
    badge: 'Lot de 12 · 19 000 F',
    featured: true,
    isHeavy: false,
    shortDescription:
      'Lot de 12 tee-shirts unis sans marque et sans logo (19 000 F le lot, soit environ 1 583 F la pièce), tailles S à 2XL.',
    description:
      'Douze tee-shirts unis sans marque et sans logo au prix du lot : 19 000 F pour 12 pièces, au lieu de 24 000 F à l’unité. Idéal pour constituer une tenue de travail, renouveler son dressing ou préparer des uniformes d’équipe à personnaliser ensuite. Tailles disponibles : S, M, L, XL et 2XL — panachez les tailles et précisez les couleurs et tailles de chaque pièce en note à la commande (ex. : 4× M blanc, 4× L noir, 4× XL bleu marine). Au-delà de 50 pièces, le tarif en gros de 1 700 F la pièce s’applique (voir la fiche « En gros »).',
    specs: [
      'Lot de 12 pièces : 19 000 F CFA (12 × 2 000 F = 24 000 F à l’unité)',
      'Sans marque, sans logo — modèle uni',
      `Tailles : ${TAILLES} — panachage possible, à préciser en note`,
      'Couleurs à préciser en note à la commande',
      'En gros dès 50 pièces : 1 700 F la pièce (fiche dédiée)',
    ],
    imageUrl: '/images/products/tshirt-uni-lot-12.jpg',
  },
  {
    id: 'tshirt-uni-gros-50pcs',
    slug: 'tee-shirts-unis-en-gros-des-50-pieces-1700f',
    name: 'Tee-Shirts Unis en Gros — Dès 50 Pièces (1 700 F / pièce)',
    category: 'mode',
    price: 85000,
    compareAtPrice: 100000,
    stock: 2,
    badge: 'En gros · dès 50 pcs',
    featured: true,
    isHeavy: false,
    shortDescription:
      'Tee-shirts unis sans marque et sans logo en gros : 1 700 F la pièce à partir de 50 pièces (lot de 50 = 85 000 F), tailles S à 2XL.',
    description:
      'Le tarif en gros des tee-shirts unis Pèrôkadô : 1 700 F la pièce à partir de 50 pièces, soit 85 000 F le lot de 50. Pensé pour les entreprises, ateliers de personnalisation (impression, sérigraphie, broderie), associations, équipes sportives et revendeurs : les tailles S, M, L, XL et 2XL peuvent être panachées, et les quantités supérieures à 50 pièces sont facturées au même prix unitaire de 1 700 F — précisez le nombre total, les tailles et les couleurs en note à la commande ou par WhatsApp au 05 01 30 33 43 pour un devis. Sans marque et sans logo, ces tee-shirts sont prêts à recevoir votre marquage.',
    specs: [
      'En gros : 1 700 F CFA la pièce dès 50 pièces',
      'Lot de 50 pièces : 85 000 F CFA (50 × 1 700 F)',
      'À l’unité : 2 000 F · Lot de 12 : 19 000 F · En gros dès 50 pièces : 1 700 F / pièce',
      'Sans marque, sans logo — modèle uni, prêt à personnaliser',
      `Tailles : ${TAILLES} — panachage possible, à préciser en note`,
      'Couleurs et quantité totale à préciser en note ou par WhatsApp',
    ],
    imageUrl: '/images/products/tshirt-uni-gros-50.jpg',
  },
];

// Une photo par fiche : aucune galerie complémentaire pour ce lot.
export const TSHIRTS_GALLERIES = {};
