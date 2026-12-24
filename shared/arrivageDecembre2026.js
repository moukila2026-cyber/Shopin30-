// Arrivage communiqué le 16 décembre 2026. Les quantités exactes restent à
// confirmer : sept unités par fiche sont ouvertes à la commande provisoirement.
const img = (number) => `/images/arrivage-16-decembre-2026/IMG-20261216-WA${number}.jpg`;
const article = (id, slug, name, price, photos, shortDescription, specs) => ({
  id, slug, name, category: 'mode', price, stock: 7, badge: 'Nouvel arrivage',
  featured: false, shortDescription,
  description: `${shortDescription} Contactez Pèrôkadô pour confirmer la disponibilité${name.includes('Vans') || name.includes('adidas') || name.includes('NUMÉRIS') || name.includes('New Balance') ? ', la pointure et le coloris' : ' et le modèle'} avant commande.`,
  specs, imageUrl: img(photos[0]),
});

export const ARRIVAGE_DECEMBRE_2026_PRODUCTS = [
  { ...article('arrivage-1612-numeris', 'baskets-numeris-pointures-40-a-45-1612', 'Baskets NUMÉRIS — pointures 40 à 45', 30000, ['0001', '0002', '0014', '0019'], 'Baskets NUMÉRIS noires et blanches ou noires, pointures 40 à 45.', ['Pointures 40 à 45', 'Coloris et pointure à confirmer']), category: 'chaussures', compareAtPrice: 35000 },
  { ...  article('arrivage-1612-new-balance-rose', 'new-balance-rose-pointures-37-a-41-1612', 'New Balance rose — pointures 37 à 41', 23000, ['0053', '0051'], 'Baskets New Balance roses, pointures 37 à 41.', ['Coloris rose', 'Pointures 37 à 41', 'Pointure à confirmer']), category: 'chaussures' },
  article('arrivage-1612-casio-edifice-bicolore', 'montre-casio-edifice-bicolore-coffret-1612', 'Montre Casio Edifice — avec coffret', 17000, ['0037'], 'Montre Casio Edifice avec coffret, plusieurs coloris en photos.', ['Plusieurs coloris', 'Coffret inclus', 'Coloris à confirmer']),
  article('arrivage-1612-patek-philippe', 'montre-patek-philippe-coffret-1612', 'Montre Patek Philippe — avec coffret', 60000, ['0050', '0043'], 'Montre Patek Philippe avec coffret, plusieurs coloris en photos.', ['Plusieurs coloris', 'Coffret inclus', 'Coloris à confirmer']),
  article('arrivage-1612-audemars-piguet', 'montre-audemars-piguet-coffret-1612', 'Montre Audemars Piguet — avec coffret', 60000, ['0054'], 'Montre avec coffret, plusieurs coloris en photos.', ['Plusieurs coloris', 'Coffret inclus', 'Coloris à confirmer']),
  article('arrivage-1612-tissot', 'montre-tissot-coffret-1612', 'Montre Tissot — avec coffret', 17000, ['0052', '0047'], 'Montre avec coffret, plusieurs coloris en photos.', ['Plusieurs coloris', 'Coffret inclus', 'Coloris à confirmer']),
  { ...  article('arrivage-1612-vans-40-45', 'vans-carton-pointures-40-a-45-1612', 'Vans avec carton — pointures 40 à 45', 30000, ['0045', '0049', '0041', '0039'], 'Baskets Vans avec carton, pointures 40 à 45.', ['Pointures 40 à 45', 'Carton inclus', 'Coloris et pointure à confirmer']), category: 'chaussures' },
  { ...  article('arrivage-1612-vans-37-41', 'vans-carton-pointures-37-a-41-1612', 'Vans avec carton — pointures 37 à 41', 25000, ['0041', '0039', '0045', '0049'], 'Baskets Vans avec carton, pointures 37 à 41.', ['Pointures 37 à 41', 'Carton inclus', 'Coloris et pointure à confirmer']), category: 'chaussures' },
  { ...  article('arrivage-1612-adidas-campus-00s', 'adidas-campus-00s-carton-pointures-37-a-41-1612', 'adidas Campus 00s avec carton — pointures 37 à 41', 20000, ['0038', '0036', '0034'], 'Baskets adidas Campus 00s avec carton, pointures 37 à 41.', ['Pointures 37 à 41', 'Carton inclus', 'Coloris et pointure à confirmer']), category: 'chaussures' },
  { ...  article('arrivage-1612-adidas-samba-cdg', 'adidas-samba-cdg-carton-pointures-37-a-42-1612', 'adidas Samba x CDG avec carton — pointures 37 à 42', 20000, ['0048', '0046', '0044', '0042', '0040'], 'Baskets adidas Samba x CDG avec carton, pointures 37 à 42.', ['Pointures 37 à 42', 'Carton inclus', 'Pointure à confirmer']), category: 'chaussures' },
];

// Les galeries statiques restent subordonnées aux photos téléversées en gestion.
const photosById = {
  'arrivage-1612-numeris': ['0001', '0002', '0014', '0019'],
  'arrivage-1612-new-balance-rose': ['0053', '0051'],
  'arrivage-1612-casio-edifice-bicolore': ['0037', '0003', '0004', '0005', '0009', '0016'],
  'arrivage-1612-patek-philippe': ['0050', '0043', '0006', '0007', '0008', '0012', '0018'],
  'arrivage-1612-audemars-piguet': ['0054', '0010', '0011', '0013', '0015'],
  'arrivage-1612-tissot': ['0052', '0047', '0017', '0020'],
  'arrivage-1612-vans-40-45': ['0045', '0049', '0041', '0039'],
  'arrivage-1612-vans-37-41': ['0041', '0039', '0045', '0049'],
  'arrivage-1612-adidas-campus-00s': ['0038', '0036', '0034'],
  'arrivage-1612-adidas-samba-cdg': ['0048', '0046', '0044', '0042', '0040'],
};
export const ARRIVAGE_DECEMBRE_2026_GALLERIES = Object.fromEntries(
  Object.entries(photosById).map(([id, photos]) => [id, {
    original: img(photos[0]), primaryOriginal: true,
    images: photos.slice(1, 3).map(img), extraImages: photos.slice(3).map(img),
  }])
);
