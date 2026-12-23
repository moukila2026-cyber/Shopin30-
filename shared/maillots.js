// =============================================================================
// PÈRÔKADÔ — Maillots de basket (section réservée « Maillots »)
// 16 photos reçues du propriétaire (décembre 2026) : 12 maillots uniques
// (4 paires de photos montrent le même maillot sous deux cadrages différents,
// rattachées en galerie). Prix unique 12 000 F CFA, qualité 100 % originale
// et quantité limitée : 5 unités par fiche, choix du propriétaire.
// =============================================================================
const img = (number) => `/images/maillots/IMG-20261216-WA${number}.jpg`;

const maillot = (id, slug, name, photo, player, size) => ({
  id,
  slug,
  name,
  category: 'maillots',
  price: 12000,
  stock: 5,
  badge: 'Quantité limitée',
  featured: false,
  shortDescription: `Maillot de basket ${player}, taille ${size} — 100 % original, quantité limitée.`,
  description: `Maillot de basket ${player} présenté en photo, taille ${size}. Qualité 100 % originale, quantité limitée. Contactez Pèrôkadô pour confirmer la disponibilité et la taille avant commande.`,
  specs: ['100 % original', 'Quantité limitée', `Taille ${size} (sur la photo)`],
  imageUrl: img(photo),
});

export const MAILLOTS_PRODUCTS = [
  maillot('maillot-celtics-bird-33-creme', 'maillot-celtics-larry-bird-33-creme', 'Maillot Celtics Larry Bird 33 — Crème', '0089', 'Larry Bird, Celtics 33', 'XXL'),
  maillot('maillot-celtics-bird-33-blanc', 'maillot-celtics-larry-bird-33-blanc', 'Maillot Celtics Larry Bird 33 — Blanc', '0093', 'Larry Bird, Celtics 33', 'XXL'),
  maillot('maillot-pistons-hill-33-blanc', 'maillot-pistons-grant-hill-33-blanc', 'Maillot Pistons Grant Hill 33 — Blanc', '0091', 'Grant Hill, Pistons 33', 'XXL'),
  maillot('maillot-pistons-hill-33-rouge', 'maillot-pistons-grant-hill-33-rouge', 'Maillot Pistons Grant Hill 33 — Rouge', '0112', 'Grant Hill, Pistons 33', 'XL'),
  maillot('maillot-sonics-kemp-40', 'maillot-supersonics-shawn-kemp-40', 'Maillot SuperSonics Shawn Kemp 40 — Blanc', '0092', 'Shawn Kemp, SuperSonics 40', 'XL'),
  maillot('maillot-lakers-bryant-24-blanc', 'maillot-lakers-kobe-bryant-24-blanc', 'Maillot Lakers Kobe Bryant 24 — Blanc', '0095', 'Kobe Bryant, Lakers 24', '44'),
  maillot('maillot-lakers-bryant-24-or', 'maillot-lakers-kobe-bryant-24-or', 'Maillot Lakers Kobe Bryant 24 — Or', '0114', 'Kobe Bryant, Lakers 24', 'XXL'),
  maillot('maillot-bulls-jordan-23-noir', 'maillot-bulls-michael-jordan-23-noir', 'Maillot Bulls Michael Jordan 23 — Noir', '0097', 'Michael Jordan, Bulls 23', '4XL'),
  maillot('maillot-bulls-jordan-23-blanc', 'maillot-bulls-michael-jordan-23-blanc', 'Maillot Bulls Michael Jordan 23 — Blanc', '0102', 'Michael Jordan, Bulls 23', '44'),
  maillot('maillot-bulls-jordan-23-rouge', 'maillot-bulls-michael-jordan-23-rouge', 'Maillot Bulls Michael Jordan 23 — Rouge', '0105', 'Michael Jordan, Bulls 23', 'XXL'),
  maillot('maillot-sixers-iverson-3-bleu', 'maillot-sixers-allen-iverson-3-bleu-phila', 'Maillot 76ers Allen Iverson 3 — Bleu PHILA', '0100', 'Allen Iverson, 76ers 3', '44'),
  maillot('maillot-cavaliers-james-23-bleu', 'maillot-cavaliers-lebron-james-23-bleu', 'Maillot Cavaliers LeBron James 23 — Bleu', '0106', 'LeBron James, Cavaliers 23', 'L'),
];

// Les 4 paires de photos correspondant au même maillot deviennent la galerie
// complémentaire de la fiche (photo principale + second cadrage).
const photosById = {
  'maillot-celtics-bird-33-creme': ['0089', '0111'],
  'maillot-celtics-bird-33-blanc': ['0093', '0115'],
  'maillot-pistons-hill-33-blanc': ['0091', '0108'],
  'maillot-sonics-kemp-40': ['0092', '0109'],
};

export const MAILLOTS_GALLERIES = Object.fromEntries(
  Object.entries(photosById).map(([id, photos]) => [
    id,
    {
      original: img(photos[0]),
      primaryOriginal: true,
      images: photos.slice(1).map(img),
      extraImages: [],
    },
  ])
);
