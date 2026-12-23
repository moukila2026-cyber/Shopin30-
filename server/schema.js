// ==============================================================================
// PÈRÔKADÔ — Schéma PostgreSQL idempotent (Neon en prod / PGlite en dev & tests)
// ==============================================================================

export const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS store_settings (
  key TEXT PRIMARY KEY,
  value JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS products (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  price INTEGER NOT NULL CHECK (price >= 0),
  compare_at_price INTEGER CHECK (compare_at_price IS NULL OR compare_at_price >= 0),
  stock INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
  badge TEXT NOT NULL DEFAULT '',
  featured BOOLEAN NOT NULL DEFAULT FALSE,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  short_description TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  specs JSONB NOT NULL DEFAULT '[]'::jsonb,
  image_url TEXT NOT NULL DEFAULT '/images/products/placeholder.svg',
  has_uploaded_photo BOOLEAN NOT NULL DEFAULT FALSE,
  is_heavy BOOLEAN,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE products ADD COLUMN IF NOT EXISTS is_heavy BOOLEAN;
ALTER TABLE products ADD COLUMN IF NOT EXISTS has_photo_2 BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE products ADD COLUMN IF NOT EXISTS has_photo_3 BOOLEAN NOT NULL DEFAULT FALSE;

--
-- MARKETPLACE — commission AJOUTÉE au prix du partenaire (modèle du 29/11/2026).
-- Le commerçant fixe SON prix (vendor_base_price) : c'est ce qu'il reçoit.
-- Pèrokadô ajoute sa commission au-dessus, donc price (le prix affiché et
-- payé par le client) = vendor_base_price + commission. Les deux colonnes
-- restent stockées pour que le prix affiché, la commande et le reversement
-- soient toujours cohérents, sans recalcul à la volée ni délai.
-- Pour un article de la maison Pèrokadô (vendor_id NULL), vendor_base_price
-- reste NULL : price est alors le prix définitif, comme avant.
--
ALTER TABLE products ADD COLUMN IF NOT EXISTS vendor_base_price INTEGER CHECK (vendor_base_price IS NULL OR vendor_base_price >= 0);
ALTER TABLE products ADD COLUMN IF NOT EXISTS vendor_base_compare_price INTEGER CHECK (vendor_base_compare_price IS NULL OR vendor_base_compare_price >= 0);

--
-- Trois vues par article (trois variantes de coloris du MÊME produit) : le
-- libellé de chaque vue est facultatif (« Rouge », « Bleu nuit », « Inox »…)
-- et sert de repère dans la galerie publique comme dans les outils de gestion.
--
ALTER TABLE products ADD COLUMN IF NOT EXISTS photo_label_1 TEXT NOT NULL DEFAULT '';
ALTER TABLE products ADD COLUMN IF NOT EXISTS photo_label_2 TEXT NOT NULL DEFAULT '';
ALTER TABLE products ADD COLUMN IF NOT EXISTS photo_label_3 TEXT NOT NULL DEFAULT '';

CREATE TABLE IF NOT EXISTS product_extra_photos (
  product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  slot SMALLINT NOT NULL CHECK (slot IN (2, 3)),
  mime_type TEXT NOT NULL,
  data BYTEA NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (product_id, slot)
);

CREATE TABLE IF NOT EXISTS product_photos (
  product_id TEXT PRIMARY KEY REFERENCES products(id) ON DELETE CASCADE,
  mime_type TEXT NOT NULL,
  data BYTEA NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS promo_codes (
  code TEXT PRIMARY KEY,
  discount_type TEXT NOT NULL CHECK (discount_type IN ('percent', 'fixed')),
  discount_value INTEGER NOT NULL CHECK (discount_value > 0),
  min_subtotal INTEGER NOT NULL DEFAULT 0 CHECK (min_subtotal >= 0),
  max_discount INTEGER CHECK (max_discount IS NULL OR max_discount >= 0),
  active BOOLEAN NOT NULL DEFAULT TRUE,
  usage_limit INTEGER CHECK (usage_limit IS NULL OR usage_limit > 0),
  used_count INTEGER NOT NULL DEFAULT 0 CHECK (used_count >= 0),
  description TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Comptes clients : soit un compte Google existant (google_sub), soit un compte
-- créé sur place avec un numéro de téléphone ivoirien + mot de passe haché.
-- Les deux cohabitent sans migration destructive : google_sub reste unique mais
-- devient nullable, phone_norm est unique partiellement (comptes téléphoniques).
CREATE TABLE IF NOT EXISTS customer_accounts (
  id BIGSERIAL PRIMARY KEY,
  google_sub TEXT UNIQUE,
  email TEXT NOT NULL DEFAULT '',
  full_name TEXT NOT NULL DEFAULT '',
  first_name TEXT NOT NULL DEFAULT '',
  last_name TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  phone_norm TEXT NOT NULL DEFAULT '',
  password_hash TEXT,
  city TEXT NOT NULL DEFAULT '',
  neighborhood TEXT NOT NULL DEFAULT '',
  auth_method TEXT NOT NULL DEFAULT 'google',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_login_at TIMESTAMPTZ
);

-- Migration idempotente des bases existantes (comptes Google déjà en place) :
-- ajout des colonnes de profil téléphonique, sans jamais supprimer ni réécrire
-- une ligne existante.
ALTER TABLE customer_accounts ADD COLUMN IF NOT EXISTS first_name TEXT NOT NULL DEFAULT '';
ALTER TABLE customer_accounts ADD COLUMN IF NOT EXISTS last_name TEXT NOT NULL DEFAULT '';
ALTER TABLE customer_accounts ADD COLUMN IF NOT EXISTS phone TEXT NOT NULL DEFAULT '';
ALTER TABLE customer_accounts ADD COLUMN IF NOT EXISTS phone_norm TEXT NOT NULL DEFAULT '';
ALTER TABLE customer_accounts ADD COLUMN IF NOT EXISTS password_hash TEXT;
ALTER TABLE customer_accounts ADD COLUMN IF NOT EXISTS city TEXT NOT NULL DEFAULT '';
ALTER TABLE customer_accounts ADD COLUMN IF NOT EXISTS neighborhood TEXT NOT NULL DEFAULT '';
ALTER TABLE customer_accounts ADD COLUMN IF NOT EXISTS auth_method TEXT NOT NULL DEFAULT 'google';
ALTER TABLE customer_accounts ADD COLUMN IF NOT EXISTS last_login_at TIMESTAMPTZ;
ALTER TABLE customer_accounts ALTER COLUMN google_sub DROP NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_customer_accounts_phone_norm
  ON customer_accounts (phone_norm) WHERE phone_norm <> '';

CREATE TABLE IF NOT EXISTS orders (
  id SERIAL PRIMARY KEY,
  reference TEXT NOT NULL UNIQUE,
  request_id TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'preparing', 'shipped', 'delivered', 'cancelled')),
  customer_name TEXT NOT NULL,
  customer_phone TEXT NOT NULL,
  customer_phone_norm TEXT NOT NULL,
  city_zone_id TEXT NOT NULL,
  city_zone_name TEXT NOT NULL,
  neighborhood TEXT NOT NULL DEFAULT '',
  address_details TEXT NOT NULL DEFAULT '',
  latitude DOUBLE PRECISION,
  longitude DOUBLE PRECISION,
  delivery_slot TEXT NOT NULL,
  payment_method TEXT NOT NULL,
  wave_sender_phone TEXT NOT NULL DEFAULT '',
  wave_transaction_ref TEXT NOT NULL DEFAULT '',
  tracking_token TEXT NOT NULL DEFAULT '',
  customer_note TEXT NOT NULL DEFAULT '',
  promo_code TEXT,
  subtotal INTEGER NOT NULL CHECK (subtotal >= 0),
  discount_amount INTEGER NOT NULL DEFAULT 0 CHECK (discount_amount >= 0),
  delivery_fee INTEGER NOT NULL DEFAULT 0 CHECK (delivery_fee >= 0),
  total INTEGER NOT NULL CHECK (total >= 0),
  items JSONB NOT NULL,
  customer_id BIGINT REFERENCES customer_accounts(id) ON DELETE SET NULL,
  handled_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE orders ADD COLUMN IF NOT EXISTS wave_sender_phone TEXT NOT NULL DEFAULT '';
ALTER TABLE orders ADD COLUMN IF NOT EXISTS wave_transaction_ref TEXT NOT NULL DEFAULT '';
ALTER TABLE orders ADD COLUMN IF NOT EXISTS tracking_token TEXT NOT NULL DEFAULT '';
ALTER TABLE orders ADD COLUMN IF NOT EXISTS payment_provider TEXT NOT NULL DEFAULT 'jeko';
ALTER TABLE orders ALTER COLUMN payment_provider SET DEFAULT 'jeko';
ALTER TABLE orders ADD COLUMN IF NOT EXISTS wave_session_id TEXT NOT NULL DEFAULT '';
ALTER TABLE orders ADD COLUMN IF NOT EXISTS wave_checkout_url TEXT NOT NULL DEFAULT '';
ALTER TABLE orders ADD COLUMN IF NOT EXISTS jeko_payment_request_id TEXT NOT NULL DEFAULT '';
ALTER TABLE orders ADD COLUMN IF NOT EXISTS jeko_transaction_id TEXT NOT NULL DEFAULT '';
ALTER TABLE orders ADD COLUMN IF NOT EXISTS jeko_redirect_url TEXT NOT NULL DEFAULT '';
ALTER TABLE orders ADD COLUMN IF NOT EXISTS jeko_last_reconciled_at TIMESTAMPTZ;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS latitude DOUBLE PRECISION;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS longitude DOUBLE PRECISION;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS customer_id BIGINT REFERENCES customer_accounts(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_orders_status_created ON orders(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_customer_created ON orders(customer_id, created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_jeko_transaction_id_unique
  ON orders(jeko_transaction_id) WHERE jeko_transaction_id <> '';

-- Avis clients réels : un avis n'est publié qu'après vérification manuelle en
-- administration (statut 'approved'). Aucune note générée automatiquement.
CREATE TABLE IF NOT EXISTS reviews (
  id SERIAL PRIMARY KEY,
  product_id TEXT NOT NULL,
  order_reference TEXT NOT NULL DEFAULT '',
  author_name TEXT NOT NULL,
  author_city TEXT NOT NULL DEFAULT 'Daloa',
  rating SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  verified_purchase BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (product_id, order_reference, author_name)
);

CREATE INDEX IF NOT EXISTS idx_reviews_product_status ON reviews(product_id, status);

-- Relance de panier abandonné : le client laisse son numéro avant de finaliser,
-- le commerçant retrouve la relance prête (lien WhatsApp pré-rempli) dans l'admin.
CREATE TABLE IF NOT EXISTS cart_abandonments (
  id SERIAL PRIMARY KEY,
  phone_norm TEXT NOT NULL,
  customer_phone TEXT NOT NULL DEFAULT '',
  customer_name TEXT NOT NULL DEFAULT '',
  items JSONB NOT NULL DEFAULT '[]'::jsonb,
  subtotal INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'reminded', 'converted', 'ignored')),
  reminded_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (phone_norm)
);

CREATE INDEX IF NOT EXISTS idx_cart_abandonments_status ON cart_abandonments(status, created_at DESC);


CREATE INDEX IF NOT EXISTS idx_orders_phone_norm ON orders(customer_phone_norm);
CREATE INDEX IF NOT EXISTS idx_orders_wave_session ON orders(wave_session_id);

-- ============================================================================
-- MARKETPLACE PÈRÔKADÔ — Vendeurs tiers (commerçants partenaires)
-- ============================================================================
-- Un vendeur s'inscrit avec son numéro de téléphone + un mot de passe, gère
-- lui-même ses produits dans son « Espace vendeur » (/vendeur). Ses articles
-- sont vendus sur Pèrokadô : la plateforme prélève une commission (10 % par
-- défaut, paramétrable par vendeur) sur CHAQUE transaction et reverse le
-- reste au vendeur (journalisé dans vendor_payouts).
CREATE TABLE IF NOT EXISTS vendors (
  id TEXT PRIMARY KEY,
  shop_name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  owner_name TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL,
  phone_norm TEXT NOT NULL UNIQUE,
  email TEXT NOT NULL DEFAULT '',
  city TEXT NOT NULL DEFAULT 'Daloa',
  country TEXT NOT NULL DEFAULT 'CI',
  description TEXT NOT NULL DEFAULT '',
  logo_url TEXT NOT NULL DEFAULT '',
  password_hash TEXT NOT NULL,
  commission_bps INTEGER NOT NULL DEFAULT 1000 CHECK (commission_bps >= 0 AND commission_bps <= 5000),
  payout_phone TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'active', 'suspended')),
  approved_at TIMESTAMPTZ,
  last_login_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_vendors_status ON vendors(status, created_at DESC);

-- Les articles des vendeurs vivent dans la table products (panier, stock,
-- photos, livraison et paiement Wave déjà opérationnels). vendor_id NULL =
-- article de la maison Pèrokadô ; vendor_status permet à l'administration de
-- masquer un article partenaire sans le supprimer.
ALTER TABLE products ADD COLUMN IF NOT EXISTS vendor_id TEXT REFERENCES vendors(id) ON DELETE CASCADE;
ALTER TABLE products ADD COLUMN IF NOT EXISTS vendor_status TEXT NOT NULL DEFAULT 'approved'
  CHECK (vendor_status IN ('pending', 'approved', 'rejected'));

CREATE INDEX IF NOT EXISTS idx_products_vendor ON products(vendor_id) WHERE vendor_id IS NOT NULL;

-- Journal des reversements : une ligne par article vendeur de chaque commande.
-- gross = montant payé par le client (prix partenaire + commission ajoutée),
-- commission_amount = supplément Pèrokadô, vendor_amount = prix partenaire reversé intégralement.
CREATE TABLE IF NOT EXISTS vendor_payouts (
  id SERIAL PRIMARY KEY,
  vendor_id TEXT NOT NULL REFERENCES vendors(id) ON DELETE CASCADE,
  order_reference TEXT NOT NULL,
  product_id TEXT NOT NULL DEFAULT '',
  product_name TEXT NOT NULL DEFAULT '',
  quantity INTEGER NOT NULL DEFAULT 1 CHECK (quantity >= 0),
  gross_amount INTEGER NOT NULL DEFAULT 0 CHECK (gross_amount >= 0),
  commission_bps INTEGER NOT NULL DEFAULT 1000,
  commission_amount INTEGER NOT NULL DEFAULT 0 CHECK (commission_amount >= 0),
  vendor_amount INTEGER NOT NULL DEFAULT 0 CHECK (vendor_amount >= 0),
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'due', 'paid', 'cancelled')),
  paid_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (order_reference, product_id)
);

--
-- Reversement validé par l'administration UNIQUEMENT quand les deux conditions
-- sont réunies : l'argent du client est reçu sur le compte Wave de Pèrokadô ET
-- le colis du partenaire est reçu. due = conditions validées, prêt à envoyer
-- sur le numéro Wave du vendeur ; paid = envoi Wave effectué.
-- Ces informations ne sont jamais exposées sur les pages publiques du site.
--
ALTER TABLE vendor_payouts ADD COLUMN IF NOT EXISTS money_received_at TIMESTAMPTZ;
ALTER TABLE vendor_payouts ADD COLUMN IF NOT EXISTS parcel_received_at TIMESTAMPTZ;
ALTER TABLE vendor_payouts ADD COLUMN IF NOT EXISTS validated_at TIMESTAMPTZ;
ALTER TABLE vendor_payouts ADD COLUMN IF NOT EXISTS validated_by TEXT NOT NULL DEFAULT '';

CREATE INDEX IF NOT EXISTS idx_vendor_payouts_vendor ON vendor_payouts(vendor_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_vendor_payouts_status ON vendor_payouts(status);

CREATE TABLE IF NOT EXISTS agents (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  phone TEXT NOT NULL DEFAULT '',
  code_prefix TEXT NOT NULL,
  code_hash TEXT NOT NULL UNIQUE,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  revoked_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id SERIAL PRIMARY KEY,
  actor TEXT NOT NULL,
  action TEXT NOT NULL,
  target TEXT NOT NULL DEFAULT '',
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Journal des visites (console admin → onglet « Visiteurs ») : une ligne par
-- page consultée, avec l'adresse IP du visiteur et son numéro de téléphone
-- lorsqu'il est connecté (jamais de mot de passe ni de donnée de paiement).
-- Migration non destructrice : CREATE IF NOT EXISTS uniquement, aucune table
-- existante touchée. customer_id pointe vers le compte client ; la suppression
-- du compte met le champ à NULL (ON DELETE SET NULL) et efface le téléphone.
CREATE TABLE IF NOT EXISTS visitor_events (
  id BIGSERIAL PRIMARY KEY,
  ip TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  customer_id BIGINT REFERENCES customer_accounts (id) ON DELETE SET NULL,
  path TEXT NOT NULL DEFAULT '/',
  user_agent TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_visitor_events_created_at
  ON visitor_events (created_at DESC);

-- Connexions clients (console admin → onglet « Connexions ») : une ligne par
-- connexion (inscription, mot de passe ou Google) avec l'heure d'arrivée,
-- la dernière activité (durée de connexion) et l'heure de déconnexion si
-- connue. Le téléphone est figé à la connexion ; il est effacé si le compte
-- est supprimé. Aucun mot de passe, aucune donnée de paiement.
CREATE TABLE IF NOT EXISTS login_sessions (
  id BIGSERIAL PRIMARY KEY,
  customer_id BIGINT REFERENCES customer_accounts (id) ON DELETE SET NULL,
  phone TEXT NOT NULL DEFAULT '',
  ip TEXT NOT NULL DEFAULT '',
  user_agent TEXT NOT NULL DEFAULT '',
  logged_in_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  logged_out_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_login_sessions_logged_in
  ON login_sessions (logged_in_at DESC);
CREATE INDEX IF NOT EXISTS idx_login_sessions_customer
  ON login_sessions (customer_id);
`;
