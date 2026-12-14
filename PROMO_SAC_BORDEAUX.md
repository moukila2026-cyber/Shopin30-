# Spot 20 s — Sac à main « Quatre Boucles » Bordeaux

Spot vertical **full motion design** de **20 secondes**, **voix off féminine française**
(voix naturelle, différente des spots Casio Edifice et Air Max 95, qui étaient en voix
d'homme jeune), **sous-titres français** incrustés, tout est affiché au nom de la
boutique **PEROKADO** (Daloa).

## 1. Fichiers livrés

| Fichier | Format | Usage |
|---|---|---|
| `video-perokado/PEROKADO-SacBordeaux-20s-1080x1920.mp4` | 1080×1920 (9:16), 30 i/s, H.264 + AAC | TikTok, Reels, Facebook, statut WhatsApp |
| `video-perokado/PEROKADO-SacBordeaux-20s-1920x1080.mp4` | 1920×1080 (16:9) | YouTube, site, écran en boutique |
| `video-perokado/PEROKADO-SacBordeaux-couverture-1080x1920.png` | image | vignette / couverture Facebook |
| `video-perokado/PEROKADO-SacBordeaux-20s.srt` | texte | sous-titres séparés (si tu ne veux pas ceux incrustés) |

**Liens de partage (Google Drive, accès public)** :

- 9:16 — https://drive.google.com/file/d/1ooAFY51yx9ZG4aTHLMVwi6gC1gTuWYaZ/view
- 16:9 — https://drive.google.com/file/d/1oWadS2sjq_cfNZ-wkNX__ENl00UjpFl4/view
- couverture — https://drive.google.com/file/d/1nDkLh083ZBzvvYt2_p1FwSwkTvnGK-rE/view

Régénérable :

```bash
python3 video-assets/motion/promo_voice_bag.py     # voix + musique + cues.json
python3 video-assets/motion/promo_bag.py           # rendu 9:16
python3 video-assets/motion/promo_bag.py preview 1.0 4.0 8.0 11.0 14.5 18.0
```

## 2. Ce qu'on voit, seconde par seconde

| Temps | Plan | Contenu |
|---|---|---|
| 0,0 → 3,0 | **Hook** | « LE SAC QU'ON REMARQUE. » + le sac qui monte dans le cadre, prix 15 000 F |
| 3,0 → 6,7 | **Façade** | gros plan du sac, zoom lent, cartouche « 4 boucles carrées », gages cuir grainé / rabat à passepoil |
| 6,7 → 9,7 | **Tous les côtés** | 3 vignettes : **façade**, **profil** (soufflet) et **dessus** (anse + rabat), puis gros plan du mousqueton doré de la bandoulière |
| 9,7 → 12,7 | **Coloris** | le sac + 3 pastilles : **Bordeaux**, **Vert forêt**, **Noir** ; gages pochette enveloppe / porte-cartes / bandoulière |
| 12,7 → 16,2 | **Prix** | **15 000 F**, pochette + porte-cartes assortis, livraison Daloa **1 000 F**, moyens de paiement, rappel des 3 coloris |
| 16,2 → 20,0 | **CTA** | QR code → rayon Mode, `perokado.com`, WhatsApp `+225 05 01 30 33 43` |

## 3. Voix off et sous-titres (exact)

| # | Début | Texte affiché et dit |
|---|---|---|
| 1 | 0,30 | Ce sac, on le remarque tout de suite. |
| 2 | 3,15 | Quatre boucles carrées, un cuir grainé bordeaux. |
| 3 | 6,80 | Anse solide, bandoulière incluse. |
| 4 | 9,90 | Il existe aussi en vert forêt et en noir. |
| 5 | 12,85 | Quinze mille francs. Livraison à Daloa : mille francs. |
| 6 | 16,45 | Perokado.com, on livre chez vous. |

Tous les textes à l'écran ont été relus : aucun « → », aucun caractère absent de
Poppins, accents et traits d'union typographiques corrects.

## 4. Fiche produit à publier

À créer dans le rayon **Mode → Sacs à main**, sur le modèle des deux fiches existantes
(`sac-quatre-boucles-vert`, `sac-quatre-boucles-noir`, 15 000 F) :

- **Nom** : Sac à Main Quatre Boucles — Bordeaux
- **Prix** : 15 000 F (aligné sur le vert et le noir — à confirmer si ton prix d'achat a changé)
- **Slug proposé** : `sac-quatre-boucles-bordeaux`
- **Court** : Sac à main bordeaux à quatre boucles carrées ton sur ton, rabat à passepoil,
  bandoulière à mousqueton doré, pochette enveloppe et porte-cartes assortis.
- **Specs** : cuir grainé bordeaux · quatre boucles carrées en façade · anse haute rigide ·
  bandoulière amovible · pochette enveloppe + porte-cartes assortis
- **Stock** : à saisir (le nombre n'est jamais affiché dans la vidéo)
- **Visuel** : `video-assets/motion/assets/sac-bordeaux.jpg`

Dès que la fiche existe, je régénère le QR code (aujourd'hui il pointe sur
`perokado.com/rayon/mode`) et je relance le rendu : 2 minutes.

## 5. Légendes prêtes à publier

**Facebook / Instagram (post vidéo)**

> Le sac qu'on remarque. 👜
> Quatre boucles carrées, cuir grainé bordeaux, anse solide, bandoulière incluse —
> et la pochette enveloppe + le porte-cartes assortis.
> **15 000 F.** Livraison Daloa : 1 000 F.
> Existe aussi en **vert forêt** et en **noir**.
> Commande sur perokado.com ou WhatsApp 05 01 30 33 43.
> #Daloa #Perokado #SacAMain #Bordeaux #ModeDaloa

**Statut WhatsApp** (la vidéo + ce texte)

> Sac Quatre Boucles bordeaux 👜 15 000 F, pochette + porte-cartes inclus.
> Aussi en vert forêt et noir. Livraison Daloa 1 000 F. 👉 perokado.com

**TikTok** (accroche orale à ajouter par-dessus si tu préfères)

> POV : tu cherches LE sac qui va avec tout. 15 000 F, livré à Daloa. 👜

## 6. Ce qui manque encore : le dos et l'intérieur

La seule photo fournie montre le sac **de trois quarts face** (façade + profil droit
+ dessus). La vidéo montre donc ces trois côtés, mais **pas le dos ni l'intérieur** :
je ne les invente pas, sinon le client reçoit autre chose que ce qu'il a vu.

Pour la version 2 (même durée, une scène de plus à la place des gages) :

1. une photo **de dos** (le sac retourné, même fond clair si possible) ;
2. une photo **de l'intérieur** (sac ouvert, vu de dessus) ;
3. une photo **portée** (à l'épaule ou à la main), si tu en as une.

Envoie-les ici : je les recadre, j'ajoute la scène « intérieur » (12 → 16 s) et je
relance le rendu 9:16 + 16:9 dans la même foulée.
