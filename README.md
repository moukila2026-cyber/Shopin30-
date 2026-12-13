# Pèrôkadô — Boutique E-Commerce (Daloa & Villes aux alentours)

Plateforme e-commerce multi-catégories complète, rapide et sécurisée conçue pour **Daloa et les villes environnantes** (Issia, Vavoua, Zoukougbeu, Bouaflé, Sinfra, Gagnoa, Soubré, Duékoué, Séguéla).

Propulsée par **React 19 + Vite + Tailwind CSS 4** côté interface, **Express 5** en fonction Serverless Vercel (`/api/*`) et **PostgreSQL (Neon)** pour la persistance transactionnelle durable (avec repli automatique sur **PGlite** en développement local).

---

## Fonctionnalités Clés

### Boutique Publique (`/`)
- **Multi-catégories** : High-Tech & Téléphonie, Mode & Accessoires, Beauté/Parfums & Cadeaux, Maison & Électroménager (modifiable et extensible depuis `/admin`).
- **Tarification claire sans livraison gratuite** :
  - **Daloa Commune** : `1 000 FCFA`
  - **Daloa Périphérie** : `1 500 FCFA`
  - **Expédition vers Issia, Vavoua, Zoukougbeu, Bouaflé, Sinfra & autres villes** : `2 000 FCFA`
  - Mention explicite que le tarif dépend de la taille et du poids de la marchandise, avec lien direct vers le **Service Client**.
- **Paiement des commandes via Jèko** : checkout hébergé Jèko, confirmation uniquement par webhook signé / contrôle serveur. Wave peut être choisi comme opérateur dans le checkout Jèko; le paiement Wave direct est supprimé. Les reversements Marketplace vendeurs restent indépendants.
- **Supplément quartier à Daloa** : grille de 16 quartiers (Lobia, Tazibouo, Commerce, Kennedy, Orly, Zakoua, Gonaté, Bédiala…) appliquant 0 à 250 F de supplément sur le tarif commune ou périphérie.
- **Avis clients réels modérés** : formulaire de dépôt sur chaque fiche produit, mention « achat vérifié » automatique si la référence de commande correspond, publication après validation dans la console Seller Central. Aucune note n'est générée artificiellement.
- **PWA installable** : manifest + service worker (cache du shell, images en stale-while-revalidate, catalogue en network-first) et raccourcis panier / suivi / rayon BTP.
- **SEO local** : JSON-LD `OnlineStore`, `WebSite`, `Product`, `BreadcrumbList`, `ItemList` ; sitemap de 304 URL (`/produit/:slug`, `/rayon/:id`, `/ville/:slug`) ; 8 pages villes avec contenu local et maillage interne.
- **Chargement progressif** : 24 produits par page avec bouton « Afficher plus », images WebP 400/800 px en `srcset`, bundle découpé (react / icons / qrcode / catalogue).
- **Génération immédiate de Référence + Code QR de suivi en direct** :
  - Chaque commande génère une référence `PKD-XXXXXX` et un **Code QR téléchargeable** intégrant un jeton cryptographique sécurisé.
  - En scannant son Code QR à tout moment, le client ouvre instantanément le suivi en temps réel de sa marchandise (rafraîchissement automatique en direct).

### Back-Office Complet (`/admin`)
- **Double niveau d’accès (RBAC)** :
  - **Administrateur principal** (`ADMIN_PASSWORD`) : accès complet (commandes, catalogue, prix, stocks, photos binaires stockées dans Neon, codes promo, création/révocation d’agents, tarifs de livraison et paramètres).
  - **Agents / Livreurs** (`PKD-XXXX-XXXX`) : codes personnels générés en 1 clic et révocables instantanément ; gèrent le traitement et la livraison des commandes sans pouvoir altérer les prix ni supprimer des produits.
- **Gestion transactionnelle des stocks** :
  - Réservation atomique `SELECT ... FOR UPDATE` à la commande (zéro survente).
  - Restitution automatique du stock si une commande non livrée est annulée.
  - Verrouillage strict : une commande marquée **Livrée** ne peut plus être annulée (`409 Conflict`).

### Sécurité Renforcée
- **Recalcul intégral côté serveur** : aucun montant envoyé par le navigateur n’est accepté tel quel.
- **Sessions signées HMAC-SHA256** (`HttpOnly`, `SameSite=Lax`, `Secure` en HTTPS) + comparaison du mot de passe en temps constant (`crypto.timingSafeEqual`).
- **Protection CSRF à trois verrous** sur toutes les routes mutantes (`POST`, `PUT`, `PATCH`, `DELETE`) : `Sec-Fetch-Site`, `Origin` vérifié, cookie `SameSite=Lax`.
- **Limitation de débit (`express-rate-limit`)** sur la connexion admin, les inscriptions/connexions vendeur, les commandes, les avis, le suivi de colis et les changements de mot de passe.
- **Cloisonnement strict des rôles** (administrateur / agent / vendeur) : les données financières et le diagnostic de sécurité sont réservés à l’administrateur principal ; un jeton vendeur ne peut jamais ouvrir la console.
- **Politique de mot de passe vendeur** (10 caractères minimum, refus des mots de passe courants) et mots de passe stockés en `scrypt`.
- **Validation stricte des entrées (`Zod v4`)** et vérification des signatures binaires (*magic bytes* JPG/PNG/WebP) lors de l’upload de photos produits.
- **En-têtes HTTP durcis (`Helmet` + `vercel.json`)** : CSP sans cadre externe, `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, HSTS, `X-Robots-Tag: noindex` sur `/admin` et `/api`.
- **Diagnostic et journal de sécurité** : `/api/health` expose l’état de configuration sans secret, `/api/admin/security` et l’onglet *Statistiques & Journal* listent les connexions réussies/échouées, et `/.well-known/security.txt` ouvre un canal de signalement.
- **Anti-redirection de paiement** : origine canonique (`PUBLIC_ORIGIN`), hôte vérifié, domaine Jèko contrôlé côté serveur **et** navigateur.

Voir **[SECURITE_PEROKADO.md](./SECURITE_PEROKADO.md)** pour le dossier complet (menaces, procédure anti-intrusion, sauvegardes, réponse à incident) et **[PLAN_NOTORIETE_DALOA.md](./PLAN_NOTORIETE_DALOA.md)** pour le plan de notoriété locale.

---

## Démarrage Rapide en Local

```bash
npm install
npm run dev
```

- Boutique publique : `http://localhost:3000`
- Back-office : `http://localhost:3000/admin` (en local sans `.env`, mot de passe de démo : `perokado-demo-admin`)
- Lancer les tests automatisés : `npm test`
- Vérifier le build de production : `npm run build`

Pour le déploiement complet étape par étape (GitHub + Neon + Vercel), consultez **[GUIDE_MISE_EN_PRODUCTION.md](./GUIDE_MISE_EN_PRODUCTION.md)**.
