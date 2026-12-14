# Spot 30 s — Timberland 6-Inch « La Collection » (13 coloris)

Film **full motion design** en 9:16 et 16:9. Aucun diaporama : chaque coloris est
posé dans une **vitrine qui tourne en perspective 3D**, avec un travelling continu
à l'intérieur de la photo, un reflet de verre qui balaie, une ombre portée et une
profondeur de champ (bords flous et sombres). La botte du plan « pièce maîtresse »
**fait un demi-tour** : la vitrine passe de chant, on échange le profil, elle
revient — le produit tourne vraiment à l'écran.

Fond noir, or et ivoire, typographie Poppins très espacée : le langage visuel des
grandes maisons, appliqué aux photos du commerçant (elles restent le seul visuel
produit — le décor, la lumière, les ombres et les mouvements sont calculés).

## 1. Fichiers

| Fichier | Format | Usage |
|---|---|---|
| `video-perokado/PEROKADO-Timberland-30s-1080x1920.mp4` | 1080×1920, 30 i/s, 9,0 Mo | TikTok, Reels, Facebook, WhatsApp |
| `video-perokado/PEROKADO-Timberland-30s-1920x1080.mp4` | 1920×1080, 6,6 Mo | YouTube, site, écran boutique |
| `video-perokado/PEROKADO-Timberland-couverture-1080x1920.png` | image | vignette / couverture |
| `video-perokado/PEROKADO-Timberland-30s.srt` | texte | sous-titres séparés |

Régénérable :

```bash
python3 video-assets/motion/promo_voice_boots.py   # voix + musique + cues.json
python3 video-assets/motion/promo_boots.py         # rendu 9:16 (~2 min 45)
python3 video-assets/motion/promo_boots.py preview 11.9 16.0 21.0
```

## 2. Découpage

| Temps | Plan | Ce qui bouge |
|---|---|---|
| 0,0 → 4,2 | **Ouverture** | filet d'or qui s'ouvre, « L'ICÔNE », la vitrine olive monte et s'incline en 3D, reflet qui balaie |
| 4,2 → 10,0 | **Défilé** | 5 coloris traversent l'écran en tournant (olive, rouge, marine, blanc, patchwork), compteur N° 01 → 05/13 |
| 10,0 → 15,0 | **Pièce maîtresse** | le drapeau américain **fait un demi-tour** dans sa vitrine, deux balayages de lumière |
| 15,0 → 20,0 | **Treize coloris** | les 13 vitrines arrivent en cascade et forment un mur, chacune oscille en 3D |
| 20,0 → 24,5 | **Détails** | trois gros plans qui poussent : DAIM, COUTURES, SEMELLE |
| 24,5 → 30,0 | **Prix + CTA** | 45 000 F, six vitrines en ligne, perokado.com, WhatsApp, livraison Daloa |

## 3. Voix off (féminine, français, ton posé)

| Début | Texte (dit et sous-titré) |
|---|---|
| 0,70 | Il y a des pièces qu'on ne porte pas. On les collectionne. |
| 4,60 | Treize coloris. Une seule silhouette. |
| 10,30 | Daim, coutures apparentes, semelle crantée. |
| 15,40 | Un mur de couleurs, rien que pour vous. |
| 20,40 | Chaque détail compte. |
| 24,90 | Quarante-cinq mille francs. Perokado, Daloa. |

## 4. Les 13 coloris sont déjà au catalogue — 45 000 F la paire

| Dans la vidéo | Fiche en ligne |
|---|---|
| DRAPEAU AMÉRICAIN | `/produit/timberland-boot-drapeau-americain` |
| OLIVE | `/produit/timberland-boot-vert` |
| ROUGE | `/produit/timberland-boot-rouge` |
| MARINE | `/produit/timberland-boot-bleu-marine` |
| PATCHWORK | `/produit/timberland-boot-patchwork-multicolore` |
| BLANC | `/produit/timberland-boot-blanc` |
| NOIR | `/produit/timberland-boot-noir` |
| GRIS | `/produit/timberland-boot-gris` |
| MIEL | `/produit/timberland-boot-beige-classique` |
| BICOLORE | `/produit/timberland-boot-bicolore-beige-marron` |
| BLANC COL NOIR | `/produit/timberland-boot-blanc-col-noir` |
| CAMOUFLAGE | `/produit/timberland-boot-camouflage` |
| MARRON FONCÉ | `/produit/timberland-boot-marron-fonce` |

Prix affiché : **45 000 F**, identique aux 13 fiches du catalogue. Aucune pointure
n'est annoncée dans le film (elle n'est pas renseignée sur les fiches) : c'est le
vendeur qui la confirme sur WhatsApp.

## 5. Légende Facebook / Instagram

> Treize coloris. Une seule silhouette. 🥾
>
> Daim, coutures apparentes, semelle crantée : la 6-Inch qu'on reconnaît de loin,
> dans le coloris qui vous ressemble — olive, rouge, marine, patchwork, drapeau,
> camouflage, noir, blanc, gris, miel, bicolore, blanc col noir, marron foncé.
>
> 💰 45 000 F la paire
> 🚚 Livraison Daloa : 1 000 F
> ✅ Wave, Orange Money, MTN, Moov, Djamo
>
> 👉 perokado.com (rayon Mode, chaussures) · 📱 WhatsApp +225 05 01 30 33 43
> #Daloa #Perokado #Timberland #Boots #ModeDaloa #CôteDIvoire

## 6. À savoir avant de publier

- Les photos sont celles du stock : on y voit les boîtes et l'étiquette du vendeur
  en arrière-plan. Le montage les noie dans l'ombre et le flou, mais si tu veux un
  rendu encore plus « vitrine », envoie-moi **une photo par coloris sur fond uni** :
  je relance le film en gardant exactement la même structure.
- Pas de prix barré ni de « stock limité » : rien n'est vérifié.
- Le nom **Timberland** est utilisé comme marque du produit vendu (comme Nike et
  Casio dans les spots précédents) ; aucune mention d'authentification n'est faite.
