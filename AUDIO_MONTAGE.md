# 🎙️ VOIX OFF + FEUILLE DE MONTAGE — vidéo motion design Pèrôkadô

Voix masculine française enregistrée (celle que tu as choisie).
**Durée totale de la narration : 82,8 secondes** (pas 70) — la vidéo finale fait donc
**≈ 83 s**, et les durées de chaque scène ci-dessous sont **recalées sur l'audio réel**.
Rien à deviner : tu poses le fichier, tu coupes l'image à la longueur indiquée.

---

## Les 10 fichiers audio — dossier `audio/promo-video/`

### A. Piste complète (2 fichiers à mettre bout à bout)

| Fichier | Durée | Couvre |
|---|---|---|
| `00-voix-off-complete-partie-1.mp3` | **44,5 s** | scènes 1 → 6 |
| `00-voix-off-complete-partie-2.mp3` | **38,3 s** | scènes 7 → 12 |

→ Pose la **partie 1** au tout début du montage, puis la **partie 2** juste après :
tu obtiens la narration complète de la vidéo, sans aucun trou.
Si tu préfères synchroniser scène par scène, utilise les fichiers individuels ci-dessous.

### B. Fichiers par scène (pour un montage précis)

| Fichier | Durée | Scène |
|---|---|---|
| `scene-01-le-probleme.mp3` | 10,9 s | **1 + 2** (le problème + la découverte) |
| `scene-03-bouton-espace-vendeur.mp3` | 5,7 s | **3** (le bouton en haut à droite) |
| `scene-04-creer-sa-boutique.mp3` | 5,6 s | **4** (créer sa boutique) |
| `scene-05-publier-l-article.mp3` | 4,8 s | **5** (photo, prix, stock) |
| `scene-06-la-regle-des-10-pour-cent.mp3` | **11,9 s** | **6** ⭐ le message clé 10 % / 90 % |
| `scene-09-preparer-le-colis.mp3` | 7,4 s | **9** (nom du client, quartier, colis) |
| `scene-11-l-argent-arrive.mp3` | 7,2 s | **11** (mes gains, paiement Wave) |
| `scene-12-appel-a-l-action.mp3` | 6,7 s | **12** (vends sur Pèrôkadô) |

Les scènes **2, 7, 8 et 10** n'ont pas encore leur fichier individuel : leur voix est
**déjà incluse** dans `partie-1` (scène 2) et `partie-2` (scènes 7, 8, 10). Dis-moi si
tu les veux en fichiers séparés, je les génère immédiatement.

---

## Feuille de montage — durées finales (total 83 s)

| Scène | Visuel (prompt dans `VIDEO_PROMPTS_A_COLLER.md`) | Durée finale | Audio | Texte à incruster |
|---|---|---|---|---|
| 1 | Aminata découragée, pubs qui partent en fumée | **5 s** | début de `scene-01` | `Tu paies la pub… et tu ne vends pas ?` |
| 2 | Le téléphone s'allume sur la boutique | **6 s** | fin de `scene-01` | `PEROKADO.com` |
| 3 | Gros plan sur les 3 icônes en haut à droite | **6 s** | `scene-03` | `1. En haut à droite → « Espace vendeur »` |
| 4 | Formulaire : boutique, nom, téléphone, cadenas | **6 s** | `scene-04` | `2. Je crée ma boutique` · `C'est gratuit` |
| 5 | Photo + étiquette de prix + 3 cubes de stock | **5 s** | `scene-05` | `3. J'ajoute mon article` · `25 000 F` |
| 6 | ⭐ Le bloc orange se coupe en 2 (10 % / 90 %) | **12 s** | `scene-06` | `25 000 F` → `Pèrôkadô 2 500 F` → `TOI 22 500 F` |
| 7 | 3 téléphones en éventail + carte du pays | **9 s** | début de `partie-2` | `Daloa, Issia, Vavoua, Bouaflé, Gagnoa…` |
| 8 | Client paie par Wave, ticket + code QR | **8 s** | suite de `partie-2` | `Le client paie avec Wave` |
| 9 | Aminata prépare le colis | **8 s** | `scene-09` | `4. Nom du client · Quartier · Heure` |
| 10 | Livreur en moto-tricycle, suivi 4 étapes | **5 s** | fin du bloc 7-8 de `partie-2` | `Vérifié → Préparé → En route → Livré` |
| 11 | Tableau des gains + notification Wave | **8 s** | `scene-11` | `60 000 F − 6 000 F = 54 000 F` |
| 12 | Aminata fait signe, bouton qui pulse | **7 s** | `scene-12` | `perokado.com/vendeur` · `WhatsApp 05 01 30 33 43` |
| | | **83 s** | | |

**Astuce** : la scène 6 passe de 8 s à **12 s** parce que c'est LE message (10 % / 90 %).
Laisse respirer les trois lignes de texte une par une : `25 000 F` (0–3 s) →
`Pèrôkadô garde 10 % = 2 500 F` (3–7 s) → `TU REÇOIS 90 % = 22 500 F` (7–12 s).

---

## Version courte 30 s (WhatsApp Status / TikTok)

| Scène | Durée | Audio |
|---|---|---|
| 1 | 3 s | coupé au début de `scene-01` |
| 3 | 5 s | `scene-03` (coupé à 5 s) |
| 4 | 5 s | `scene-04` |
| 6 | **9 s** | `scene-06` (coupé à 9 s) |
| 11 | 4 s | `scene-11` (coupé à 4 s) |
| 12 | 4 s | `scene-12` (coupé à 4 s) |
| | **30 s** | |

Accroche à incruster dès la première seconde :
`Arrête de payer la pub. Vends ici et garde 90 %.`

---

## Réglages son dans CapCut

1. Importe les `.mp3` (Menu → **Audio** → **Importer**).
2. Volume voix off : **100 %**. Musique afro-pop instrumentale : **15 à 20 %**.
3. Ajoute un **fondu entrant de 0,2 s** et **sortant de 0,3 s** sur la musique uniquement
   (jamais sur la voix).
4. Active **Audio → Réduire le bruit** si un plan est bruyant.
5. Sous-titres : **Texte → Sous-titres automatiques → Français** — 8 personnes sur 10
   regardent sans le son.
6. Effet sonore discret (pop) sur chaque apparition de texte incrusté, volume 30 %.

## Vérification avant publication

- ✅ La commission annoncée est bien **10 %** (`MARKETPLACE_COMMISSION_BPS = 1000` en production).
- ✅ **25 000 F** → commission **2 500 F** → vendeur **22 500 F** (contrôle CI : `25000 → 2500/22500`).
- ✅ **60 000 F** → commission **6 000 F** → vendeur **54 000 F** (`gross = commission + vendor`).
- ✅ Inscription vendeur **gratuite**, boutique validée automatiquement.
- ✅ Bouton **Espace vendeur** bien en haut à droite, **avant le panier**.
- ✅ 8 villes desservies ; paiement Wave ; livraison suivie en 4 étapes.
- ✅ Téléphone de contact : **05 01 30 33 43** · `https://wa.me/2250501303343`
- ✅ Lien de la vidéo : **https://perokado.com/vendeur**
