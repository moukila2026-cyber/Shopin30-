# Guide d’Exploitation & Architecture Production — Pèrôkadô (`perokado.com`)

Votre boutique e-commerce **Pèrôkadô** est déployée en production et 100% opérationnelle.

---

## 1. Vos Adresses & Numéros Officiels

| Service | Adresse / Numéro officiel | Rôle |
| :--- | :--- | :--- |
| **Boutique publique** | **[https://www.perokado.com](https://www.perokado.com)** *(et `www.perokado.com`)* | Catalogue client, Ventes Flash, Panier, Paiement Jèko & Suivi Code QR |
| **Console Vendeur (Seller Central)** | **[https://www.perokado.com/gestion](https://www.perokado.com/gestion)** | Gestion des commandes, ajout/modification de produits & prix FCFA, codes promo, livreurs et paramètres |
| **Paiement clients** | Checkout sécurisé Jèko | Les commandes sont confirmées uniquement après validation serveur |
| **Service Client WhatsApp** | **`+225 05 01 30 33 43`** | Assistance client WhatsApp & suivi après-vente |
| **Santé API & Base Neon** | **[https://www.perokado.com/api/health](https://www.perokado.com/api/health)** | Vérification en direct de la connexion PostgreSQL Neon (`"durable": true`) |
| **Webhook Jèko signé** | `https://www.perokado.com/api/webhooks/jeko` | Confirmation serveur des paiements Jèko |

---

## 2. Sécurité & Variables Chiffrées sur Vercel (Zéro clé dans le code)

Aucune clé secrète n’est présente dans le dépôt GitHub (`.env` et `.env.*` sont ignorés). Tous vos secrets sont stockés en mode **`Sensitive` (chiffré)** dans **Vercel → Projet `perokado` → Settings → Environment Variables** :

- `DATABASE_URL` *(Sensitive)* : Base de données durable **Neon PostgreSQL**.
- `ADMIN_PASSWORD` *(Sensitive)* : Mot de passe principal de connexion à `/gestion`.
- `SESSION_SECRET` *(Sensitive)* : Clé HMAC-SHA256 de signature des sessions administrateur/agents.
- `WHATSAPP_NUMBER` : `2250501303343` *(Service client WhatsApp)*.
- `JEKO_ENABLED`, `JEKO_API_KEY`, `JEKO_API_KEY_ID`, `JEKO_STORE_ID` et `JEKO_WEBHOOK_SECRET` : requis pour activer le checkout client Jèko.
- `JEKO_ENABLED=true`, `JEKO_API_KEY`, `JEKO_API_KEY_ID`, `JEKO_STORE_ID` et `JEKO_WEBHOOK_SECRET` *(Sensitive)* : requis pour activer le checkout client Jèko. Sans cette configuration, le site bloque la commande avant son enregistrement.
- `PUBLIC_ORIGIN` : `https://www.perokado.com`.

---

## 3. Gestion Quotidienne des Produits & Tarifs de Livraison

### Modifier un prix ou ajouter un produit
1. Connectez-vous sur **`https://www.perokado.com/gestion`** → onglet **Catalogue**.
2. Cliquez sur **Modifier** sur n’importe quel article ou cliquez sur **+ Nouveau produit**.
3. Téléversez directement la photo depuis votre téléphone ou ordinateur (vérification binaire anti-faux fichiers et sauvegarde durable dans Neon PostgreSQL).

### Règles automatiques de livraison (Aucune livraison gratuite)
- **Colis standards** *(petit électroménager, téléphones, mode, parfums…)* :
  - Daloa Commune : **1 000 FCFA**
  - Daloa Périphérie : **1 500 FCFA**
  - Expédition hors de Daloa (Issia, Vavoua, Zoukougbeu, Bouaflé, Sinfra, Gagnoa…) : **2 000 FCFA**
- **Produits lourds / volumineux** *(motos, tricycles, lave-linge, lavantes-séchantes, gazinières/cuisinières, réfrigérateurs, vitrines, congélateurs, climatiseurs, ou case **« Produit lourd / volumineux »** cochée dans `/gestion`)* :
  - Livraison dans tout Daloa (Commune & Périphérie) : **2 500 FCFA**
  - Expédition hors de Daloa : **5 000 FCFA**

---

## 4. Paiement client via Jèko

Le paiement de commande utilise exclusivement le checkout Jèko. Une demande de paiement n’est créée qu’après activation et configuration des variables Jèko ci-dessus. La commande reste en attente jusqu’à une confirmation reçue et vérifiée côté serveur (webhook signé ou réconciliation); le retour du navigateur ne confirme jamais le paiement. Aucun paiement réel ni déploiement ne doit être lancé sans configuration valide et autorisation explicite. Les reversements Marketplace vendeurs sont un flux séparé et ne sont pas modifiés par cette intégration.
