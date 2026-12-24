// =============================================================================
// PÈRÔKADÔ — Section réservée « TUNIQUES »
// 38 photos reçues du propriétaire (décembre 2026) : 37 tuniques uniques,
// une fiche par photo (une capture hors sujet — vitamine — écartée).
// Photos nettoyées avant publication : écritures retirées (codes A01/A55/A736,
// enseignes, filigranes), captures WhatsApp/Facebook recadrées sur la photo,
// netteté renforcée.
// Prix par taille : M, L, XL = 10 000 F CFA ; 2XL et 3XL = 12 000 F CFA.
// Stock : 20 pièces par article, choix du propriétaire.
// =============================================================================
const img = (number) => `/images/tuniques/IMG-20261224-WA${number}.jpg`;

const tunique = (id, slug, name, photo) => ({
  id,
  slug,
  name,
  category: 'tuniques',
  price: 10000,
  stock: 20,
  badge: 'Nouveau',
  featured: false,
  shortDescription: `${name} — tailles M à 3XL. M, L, XL : 10 000 F ; 2XL et 3XL : 12 000 F. Stock : 20.`,
  description: `${name} présentée en photo. Tailles M, L et XL : 10 000 F CFA — tailles 2XL et 3XL : 12 000 F CFA. Stock : 20 pièces par article. Contactez Pèrôkadô pour confirmer la taille et la disponibilité avant commande.`,
  specs: ['Tailles M, L, XL : 10 000 F CFA', 'Tailles 2XL et 3XL : 12 000 F CFA', 'Stock : 20 par article'],
  imageUrl: img(photo),
});

export const TUNIQUES_PRODUCTS = [
  tunique('tunique-a01-blanche', 'tunique-a01-blanche', 'Tunique A01 Blanche — Double Poche', '0164'),
  tunique('tunique-a55-vert', 'tunique-a55-vert', 'Tunique A55 Vert Forêt — Broderie Argent', '0159'),
  tunique('tunique-araz-marine-rayee', 'tunique-araz-marine-rayee', 'Tunique ARAZ Marine Rayée', '0161'),
  tunique('tunique-marine-broderie-blanche', 'tunique-marine-broderie-blanche', 'Tunique Marine — Broderie Blanche', '0160'),
  tunique('tunique-gris-bleu-boutons', 'tunique-gris-bleu-boutons', 'Tunique Gris Bleu — Double Rangée de Boutons', '0154'),
  tunique('tunique-noir-geometrique', 'tunique-noir-geometrique', 'Tunique Noire — Motif Géométrique Blanc', '0162'),
  tunique('tunique-noir-vague-or', 'tunique-noir-vague-or', 'Tunique Noire — Vague Dorée', '0163'),
  tunique('tunique-c10-noir', 'tunique-c10-noir', 'Tunique C10 Noire — Plastron Piqué', '0165'),
  tunique('tunique-noire-fines-rayures', 'tunique-noire-fines-rayures', 'Tunique Noire — Fines Rayures', '0166'),
  tunique('tunique-bordeaux-panneaux', 'tunique-bordeaux-panneaux', 'Tunique Bordeaux — Panneaux Écru', '0167'),
  tunique('tunique-moutarde-abstraite', 'tunique-moutarde-abstraite', 'Tunique Moutarde — Imprimé Abstrait', '0168'),
  tunique('tunique-moutarde-brodee', 'tunique-moutarde-brodee', 'Tunique Jaune Moutarde — Broderie', '0169'),
  tunique('tunique-lilas', 'tunique-lilas', 'Tunique Lilas', '0170'),
  tunique('tunique-blanche-vague-or', 'tunique-blanche-vague-or', 'Tunique Blanche — Vague Dorée', '0150'),
  tunique('tunique-blanche-motif-dore', 'tunique-blanche-motif-dore', 'Tunique Blanche — Motif Doré Central', '0171'),
  tunique('tunique-marine-boutons-or', 'tunique-marine-boutons-or', 'Tunique Marine — Boutons Dorés', '0172'),
  tunique('tunique-gris-clair', 'tunique-gris-clair', 'Tunique Gris Clair', '0173'),
  tunique('tunique-moutarde-geometrique', 'tunique-moutarde-geometrique', 'Tunique Moutarde — Imprimé Géométrique', '0174'),
  tunique('tunique-rayures-bordeaux', 'tunique-rayures-bordeaux', 'Tunique Rayée Bordeaux & Écru', '0175'),
  tunique('tunique-blanche-diamants-or', 'tunique-blanche-diamants-or', 'Tunique Blanche — Diamants Dorés', '0176'),
  tunique('tunique-marine-zigzag', 'tunique-marine-zigzag', 'Tunique Marine Manches Courtes — Zigzag', '0137'),
  tunique('tunique-marine-bande-blanche', 'tunique-marine-bande-blanche', 'Tunique Marine Manches Courtes — Bande Blanche', '0138'),
  tunique('tunique-noir-panneau-blanc', 'tunique-noir-panneau-blanc', 'Tunique Noire — Panneau Blanc Géométrique', '0140'),
  tunique('tunique-moutarde-diagonale-noire', 'tunique-moutarde-diagonale-noire', 'Tunique Moutarde — Diagonale Noire', '0141'),
  tunique('tunique-beige-moutarde', 'tunique-beige-moutarde', 'Tunique Beige & Moutarde — Color Block', '0142'),
  tunique('tunique-blanche-rayures-noires', 'tunique-blanche-rayures-noires', 'Tunique Blanche — Bandes Noires', '0143'),
  tunique('tunique-noir-panneau-gris', 'tunique-noir-panneau-gris', 'Tunique Noire — Panneau Gris Brodé', '0144'),
  tunique('tunique-marron-plastron-creme', 'tunique-marron-plastron-creme', 'Tunique Marron Manches Courtes — Plastron Crème', '0145'),
  tunique('tunique-blanche-ondes-noires', 'tunique-blanche-ondes-noires', 'Tunique Blanche — Ondes Noires', '0147'),
  tunique('tunique-bordeaux-vague-or', 'tunique-bordeaux-vague-or', 'Tunique Bordeaux — Vague Dorée', '0148'),
  tunique('tunique-noir-vague-argent', 'tunique-noir-vague-argent', 'Tunique Noire — Vague Argentée', '0149'),
  tunique('tunique-taupe-plastron', 'tunique-taupe-plastron', 'Tunique Taupe — Plastron Brun', '0151'),
  tunique('tunique-marine-color-block', 'tunique-marine-color-block', 'Tunique Marine & Blanche — Color Block', '0152'),
  tunique('tunique-gris-carreaux', 'tunique-gris-carreaux', 'Tunique Gris Carreaux — Manches Vichy', '0153'),
  tunique('tunique-gris-panneau-noir', 'tunique-gris-panneau-noir', 'Tunique Gris — Panneau Noir', '0156'),
  tunique('tunique-blanche-passementerie', 'tunique-blanche-passementerie', 'Tunique Blanche — Passementerie Noire', '0157'),
  tunique('tunique-noir-boutons-blancs', 'tunique-noir-boutons-blancs', 'Tunique Noire — Boutons Blancs', '0158'),
];

// Une fiche par photo reçue : aucune galerie complémentaire pour ce lot.
export const TUNIQUES_GALLERIES = {};
