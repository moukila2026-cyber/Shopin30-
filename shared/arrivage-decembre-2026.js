// Arrivage photos du 8 décembre 2026. Photos redimensionnées et encodées en
// WebP pour le web. Stocks fournis par le vendeur : 15 unités par montre.
const IMG = '/images/products/';

const watch = ({ id, slug, name, brand, price, image, description }) => ({
  id,
  slug,
  name,
  category: 'mode',
  price,
  compareAtPrice: null,
  stock: 15,
  badge: 'Avec coffret',
  featured: false,
  shortDescription: description,
  description: `${description} Livrée avec son coffret.`,
  specs: [brand, 'Coffret inclus', 'Stock disponible : 15 unités'],
  imageUrl: `${IMG}${image}.webp`,
});

export const ARRIVAGE_DECEMBRE_2026_PRODUCTS = [
  {
    id: 'chaussures-nike-air-max-tn-lacoste',
    slug: 'nike-air-max-tn-lacoste-blanc-vert-pointures-38-a-45',
    name: 'Air Max TN Lacoste Blanc & Vert — Pointures 38 à 45',
    category: 'mode',
    price: 15000,
    compareAtPrice: null,
    // Le vendeur a indiqué les pointures disponibles, sans quantité par taille.
    // Garder le stock à zéro évite de prendre des commandes non vérifiées.
    stock: 0,
    badge: 'Nouveau modèle',
    featured: false,
    shortDescription: 'Baskets blanc et vert avec carton. Pointures 38 à 45.',
    description: 'Air Max TN Lacoste blanc et vert, vendue avec son carton. Pointures annoncées du 38 au 45; stock par pointure à confirmer.',
    specs: ['Pointures annoncées : 38 à 45', 'Carton inclus', 'Quantité par pointure à confirmer'],
    imageUrl: `${IMG}nike-air-max-tn-lacoste-1.webp`,
    galleryUrls: [
      `${IMG}nike-air-max-tn-lacoste-1.webp`,
      `${IMG}nike-air-max-tn-lacoste-2.webp`,
      `${IMG}nike-air-max-tn-lacoste-3.webp`,
      `${IMG}nike-air-max-tn-lacoste-4.webp`,
    ],
  },
  watch({ id: 'montre-patek-auto-verte-01', slug: 'montre-patek-automatique-cadran-vert-01', name: 'Montre Patek Philippe Automatique — Cadran vert (01)', brand: 'Patek Philippe', price: 100000, image: 'patek-automatic-green-1', description: 'Montre automatique Patek Philippe à cadran vert.' }),
  watch({ id: 'montre-patek-auto-verte-02', slug: 'montre-patek-automatique-cadran-vert-02', name: 'Montre Patek Philippe Automatique — Cadran vert (02)', brand: 'Patek Philippe', price: 100000, image: 'patek-automatic-green-2', description: 'Montre automatique Patek Philippe à cadran vert, autre finition.' }),
  watch({ id: 'montre-patek-auto-bleue-01', slug: 'montre-patek-automatique-cadran-bleu-01', name: 'Montre Patek Philippe Automatique — Cadran bleu (01)', brand: 'Patek Philippe', price: 100000, image: 'patek-automatic-blue-1', description: 'Montre automatique Patek Philippe à cadran bleu.' }),
  watch({ id: 'montre-patek-auto-doree', slug: 'montre-patek-automatique-cadran-champagne', name: 'Montre Patek Philippe Automatique — Cadran champagne', brand: 'Patek Philippe', price: 100000, image: 'patek-automatic-gold-1', description: 'Montre automatique Patek Philippe à cadran champagne.' }),
  watch({ id: 'montre-patek-auto-argentee', slug: 'montre-patek-automatique-cadran-argente', name: 'Montre Patek Philippe Automatique — Cadran argenté', brand: 'Patek Philippe', price: 100000, image: 'patek-automatic-silver', description: 'Montre automatique Patek Philippe à cadran argenté.' }),
  watch({ id: 'montre-patek-auto-verte-03', slug: 'montre-patek-automatique-cadran-vert-03', name: 'Montre Patek Philippe Automatique — Cadran vert (03)', brand: 'Patek Philippe', price: 100000, image: 'patek-automatic-green-3', description: 'Montre automatique Patek Philippe à cadran vert, finition acier.' }),
  watch({ id: 'montre-patek-auto-bleue-02', slug: 'montre-patek-automatique-cadran-bleu-02', name: 'Montre Patek Philippe Automatique — Cadran bleu (02)', brand: 'Patek Philippe', price: 100000, image: 'patek-automatic-blue-2', description: 'Montre automatique Patek Philippe à cadran bleu, autre finition.' }),
  watch({ id: 'montre-patek-auto-noire-or', slug: 'montre-patek-automatique-cadran-noir-or', name: 'Montre Patek Philippe Automatique — Cadran noir & détails dorés', brand: 'Patek Philippe', price: 100000, image: 'patek-automatic-black-gold', description: 'Montre automatique Patek Philippe à cadran noir avec détails dorés.' }),
  watch({ id: 'montre-patek-auto-squelette', slug: 'montre-patek-automatique-mouvement-apparent', name: 'Montre Patek Philippe Automatique — Mouvement apparent', brand: 'Patek Philippe', price: 100000, image: 'patek-automatic-skeleton', description: 'Montre automatique Patek Philippe avec cadran à mouvement apparent.' }),
  watch({ id: 'montre-curren-femme-or-blanc-01', slug: 'montre-curren-femme-or-cadran-blanc-01', name: 'Montre femme Curren — Finition dorée, cadran clair (01)', brand: 'Curren', price: 15000, image: 'curren-ladies-gold-white-1', description: 'Montre féminine Curren avec bracelet assorti et cadran clair.' }),
  watch({ id: 'montre-curren-femme-verte', slug: 'montre-curren-femme-cadran-vert', name: 'Montre femme Curren — Cadran vert', brand: 'Curren', price: 15000, image: 'curren-ladies-green-gold', description: 'Montre féminine Curren à cadran vert avec bracelet assorti.' }),
  watch({ id: 'montre-curren-femme-bleue', slug: 'montre-curren-femme-cadran-bleu', name: 'Montre femme Curren — Cadran bleu', brand: 'Curren', price: 15000, image: 'curren-ladies-blue-silver', description: 'Montre féminine Curren à cadran bleu avec bracelet assorti.' }),
  watch({ id: 'montre-curren-femme-or-blanc-02', slug: 'montre-curren-femme-or-cadran-blanc-02', name: 'Montre femme Curren — Finition dorée, cadran clair (02)', brand: 'Curren', price: 15000, image: 'curren-ladies-gold-white-2', description: 'Montre féminine Curren avec bracelet doré et cadran clair.' }),
  watch({ id: 'montre-curren-femme-noire-or', slug: 'montre-curren-femme-cadran-noir-or', name: 'Montre femme Curren — Cadran noir & bracelet doré', brand: 'Curren', price: 15000, image: 'curren-ladies-black-gold', description: 'Montre féminine Curren à cadran noir avec bracelet doré assorti.' }),
  watch({ id: 'montre-curren-femme-violette', slug: 'montre-curren-femme-cadran-violet', name: 'Montre femme Curren — Cadran violet', brand: 'Curren', price: 15000, image: 'curren-ladies-purple', description: 'Montre féminine Curren à cadran violet avec bracelet assorti.' }),
  watch({ id: 'montre-curren-femme-taupe', slug: 'montre-curren-femme-cadran-taupe', name: 'Montre femme Curren — Cadran taupe', brand: 'Curren', price: 15000, image: 'curren-ladies-taupe-rose', description: 'Montre féminine Curren à cadran taupe avec bracelet assorti.' }),
];
