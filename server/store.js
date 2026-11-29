// ==============================================================================
// PÈRÔKADÔ — Accès PostgreSQL transactionnel (Neon en prod, PGlite en dev/tests)
// ==============================================================================
import crypto from 'node:crypto';
import { SCHEMA_SQL } from './schema.js';
import { PRODUCT_GALLERIES } from '../shared/productGalleries.js';
import {
  BRAND,
  DELIVERY_ZONES,
  BTP_ARRIVAGE_DEC2026_PRODUCTS,
  INITIAL_PRODUCTS,
  INITIAL_PROMO_CODES,
  JOUETS_ENFANTS_PRODUCTS,
  QUADS_ENFANTS_2026_PRODUCTS,
  MOTOS_TRICYCLES_PRODUCTS,
  CHAUSSURES_MODE_PRODUCTS,
  CHAUSSURES_NIKE_AIR_MAX_95_PRODUCTS,
  CHAUSSURES_KAYANO_CAMPUS_TN_PRODUCTS,
  CUISINE_MAISON_PRODUCTS,
  MODE_Timberland_NEWBALANCE_PRODUCTS,
  NOUVEAUTES_SMART_MOBILIER_PRODUCTS,
  QUINCAILLERIE_BTP_PRODUCTS,
  SMART_TECHNOLOGY_PRODUCTS,
  computeZoneDeliveryFee,
  inferHeavyShipping,
  normalizeIvorianPhone,
} from '../shared/catalog.js';
import {
  generateAgentCode,
  generateOrderReference,
  generateTrackingToken,
  hashPassword,
  hashSecret,
  timingSafeEqualStr,
  verifyPassword,
} from './security.js';
import { MARKETPLACE_COMMISSION_BPS } from './validation.js';

export class BusinessError extends Error {
  constructor(message, status = 400, code = 'BUSINESS_ERROR') {
    super(message);
    this.name = 'BusinessError';
    this.status = status;
    this.code = code;
  }
}

export class DatabaseUnavailableError extends Error {
  constructor(message) {
    super(message);
    this.name = 'DatabaseUnavailableError';
    this.status = 503;
  }
}

function getConnectionString() {
  return (
    process.env.DATABASE_URL ||
    process.env.POSTGRES_URL ||
    process.env.NEON_DATABASE_URL ||
    ''
  ).trim();
}

export async function createDatabaseAdapter(customConnectionString) {
  const connStr = (customConnectionString ?? getConnectionString()).trim();
  if (connStr) {
    const { default: pg } = await import('pg');
    const isLocalhost =
      connStr.includes('@localhost') ||
      connStr.includes('@127.0.0.1') ||
      process.env.PGSSL === '0';
    const pool = new pg.Pool({
      connectionString: connStr,
      ssl: isLocalhost ? undefined : { rejectUnauthorized: false },
      max: 6,
      idleTimeoutMillis: 20000,
      connectionTimeoutMillis: 10000,
    });
    return {
      mode: 'neon',
      durable: true,
      query: (text, params) => pool.query(text, params),
      withTransaction: async (fn) => {
        const client = await pool.connect();
        try {
          await client.query('BEGIN');
          const res = await fn({
            query: (text, params) => client.query(text, params),
          });
          await client.query('COMMIT');
          return res;
        } catch (err) {
          await client.query('ROLLBACK').catch(() => {});
          throw err;
        } finally {
          client.release();
        }
      },
      close: () => pool.end(),
    };
  }

  if (process.env.VERCEL) {
    throw new DatabaseUnavailableError(
      'Base de données Neon non connectée. Ajoutez la variable DATABASE_URL dans Vercel → Settings → Environment Variables puis redéployez.'
    );
  }

  const { PGlite } = await import('@electric-sql/pglite');
  const pglite = new PGlite();
  // Mutex séquentiel pour garantir l'isolation transactionnelle sur une instance unique PGlite
  let txLock = Promise.resolve();
  return {
    mode: 'local-pglite',
    durable: false,
    query: (text, params) => pglite.query(text, params),
    exec: (sql) => pglite.exec(sql),
    withTransaction: async (fn) => {
      const prev = txLock;
      let release;
      txLock = new Promise((r) => {
        release = r;
      });
      await prev;
      try {
        await pglite.query('BEGIN');
        const res = await fn({
          query: (text, params) => pglite.query(text, params),
        });
        await pglite.query('COMMIT');
        return res;
      } catch (err) {
        await pglite.query('ROLLBACK').catch(() => {});
        throw err;
      } finally {
        release();
      }
    },
    close: () => pglite.close(),
  };
}

function slugify(str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

function mapProductRow(row) {
  const compareAt = row.compare_at_price != null ? Number(row.compare_at_price) : null;
  const hasPhoto = Boolean(row.has_uploaded_photo);
  const curated = !hasPhoto && PRODUCT_GALLERIES[row.id]?.original === row.image_url
    ? PRODUCT_GALLERIES[row.id] : null;
  const staticImage = row.image_url || '/images/products/placeholder.svg';
  const photoUrl = (slot) => `/api/products/${encodeURIComponent(row.id)}/photo${slot === 1 ? '?' : `?slot=${slot}&`}v=${new Date(row.updated_at).getTime()}`;
  const primaryImage = hasPhoto ? photoUrl(1) : (curated && !curated.primaryOriginal ? curated.images[0] : staticImage);
  const fallbackSlots = curated ? (curated.galleryAfterPrimary || (curated.primaryOriginal ? curated.images : [staticImage, curated.images[1]])) : [
    row.id === 'smart-cuisiniere-gaz-5-feux-inox' && !hasPhoto ? '/images/products/smart-plaque-5-bruleurs-laiton-dore-detail.jpg' : null,
    null,
  ];
  const gallerySlots = [primaryImage, ...[2, 3].map((slot) => row[`has_photo_${slot}`] ? photoUrl(slot) : fallbackSlots[slot - 2])];
  // Vues catalogue supplémentaires (ex. : coloris d'un même arrivage chaussures) :
  // ajoutées après les 3 emplacements DB, uniquement sans photo téléversée.
  if (curated?.extraImages?.length) {
    for (const url of curated.extraImages) {
      if (!gallerySlots.includes(url)) gallerySlots.push(url);
    }
  }
  return {
    id: row.id,
    slug: row.slug,
    name: String(row.name || '').replace(/`/g, ''),
    category: row.category,
    price: Number(row.price),
    compareAtPrice: compareAt && compareAt > Number(row.price) ? compareAt : null,
    stock: Number(row.stock),
    badge: row.badge || '',
    featured: Boolean(row.featured),
    active: Boolean(row.active),
    isHeavy: inferHeavyShipping({
      is_heavy: row.is_heavy,
      category: row.category,
      name: row.name,
      slug: row.slug,
    }),
    shortDescription: row.short_description || '',
    description: row.description || '',
    specs: Array.isArray(row.specs) ? row.specs : [],
    imageUrl: primaryImage,
    galleryUrls: gallerySlots.filter(Boolean),
    generatedGalleryUrls: (curated?.generated || []).filter((url) => gallerySlots.includes(url)),
    imaginedColorUrls: (curated?.imaginedColors || []).filter((url) => gallerySlots.includes(url)),
    photoSlots: gallerySlots.slice(0, 3).map((url) => Boolean(url && !url.endsWith('/placeholder.svg'))),
    uploadedPhotoSlots: [hasPhoto, Boolean(row.has_photo_2), Boolean(row.has_photo_3)],
    staticImageUrl: row.image_url || '/images/products/placeholder.svg',
    hasUploadedPhoto: hasPhoto,
    updatedAt: row.updated_at,
    // Marketplace : null pour les articles de la maison Pèrokadô, sinon la
    // boutique partenaire qui vend l'article (affiché « Vendu par … »).
    vendorId: row.vendor_id || null,
    vendorStatus: row.vendor_status || 'approved',
    vendor: row.vendor_id
      ? {
          id: row.vendor_id,
          shopName: row.vendor_shop_name || '',
          slug: row.vendor_slug || '',
          city: row.vendor_city || '',
          commissionBps:
            row.vendor_commission_bps != null ? Number(row.vendor_commission_bps) : MARKETPLACE_COMMISSION_BPS,
        }
      : null,
  };
}

/**
 * Colonnes vendeurs à joindre à chaque lecture de products : la boutique
 * partenaire est affichée sur la fiche et sert au calcul de la commission.
 */
// -----------------------------------------------------------------------------
// MARKETPLACE — Vendeurs partenaires
// -----------------------------------------------------------------------------

/** Colonnes vendeurs jointes à chaque lecture de `products`. */
const PRODUCT_VENDOR_JOIN = `LEFT JOIN vendors v ON v.id = p.vendor_id`;

const PRODUCT_VENDOR_COLUMNS = `p.*,
  v.shop_name AS vendor_shop_name,
  v.slug AS vendor_slug,
  v.city AS vendor_city,
  v.status AS vendor_account_status,
  v.commission_bps AS vendor_commission_bps`;

/**
 * Visibilité publique d'un article : les produits de la maison Pèrokadô
 * (vendor_id NULL) suivent uniquement `active` ; ceux d'un partenaire exigent
 * en plus une modération approuvée et un compte vendeur actif (une suspension
 * masque instantanément toute la boutique).
 */
const PUBLIC_PRODUCT_CLAUSE = `(p.vendor_id IS NULL OR (p.vendor_status = 'approved' AND v.status = 'active'))`;

/** Commission plateforme bornée entre 0 % et 50 % (défaut : 10 % = 1000 pb). */
export function clampCommissionBps(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return MARKETPLACE_COMMISSION_BPS;
  return Math.min(5000, Math.max(0, Math.round(n)));
}

/**
 * Répartition d'un montant vendu : la plateforme garde la commission, le
 * vendeur reçoit le reste. L'arrondi se fait sur la commission afin que
 * commission + reversement = montant brut au franc près (jamais de perte).
 */
export function computeCommissionSplit(grossAmount, commissionBps) {
  const gross = Math.max(0, Math.round(Number(grossAmount) || 0));
  const bps = Math.min(5000, Math.max(0, Math.round(Number(commissionBps) || 0)));
  const commission = Math.round((gross * bps) / 10000);
  return { gross, commissionBps: bps, commission, vendorAmount: gross - commission };
}

function mapVendorRow(row, stats = {}) {
  return {
    id: row.id,
    shopName: row.shop_name,
    slug: row.slug,
    ownerName: row.owner_name || '',
    phone: row.phone,
    phoneNorm: row.phone_norm,
    email: row.email || '',
    city: row.city || '',
    country: row.country || 'CI',
    description: row.description || '',
    logoUrl: row.logo_url || '',
    payoutPhone: row.payout_phone || '',
    commissionBps: Number(row.commission_bps ?? MARKETPLACE_COMMISSION_BPS),
    commissionPercent: Math.round(Number(row.commission_bps ?? MARKETPLACE_COMMISSION_BPS) / 100) / 100,
    status: row.status,
    approvedAt: row.approved_at || null,
    lastLoginAt: row.last_login_at || null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    ...stats,
  };
}

/**
 * Rattache les informations de la boutique à un article mappé depuis une
 * écriture (INSERT/UPDATE sans jointure) : l'Espace vendeur affiche ainsi le
 * nom de la boutique et le taux de commission sans requête supplémentaire.
 */
function withVendorInfo(product, vendor) {
  if (!vendor || !product) return product;
  return {
    ...product,
    vendorId: vendor.id,
    vendor: {
      id: vendor.id,
      shopName: vendor.shopName,
      slug: vendor.slug,
      city: vendor.city,
      commissionBps: vendor.commissionBps,
    },
  };
}

function mapPayoutRow(row) {
  return {
    id: Number(row.id),
    vendorId: row.vendor_id,
    vendorShopName: row.vendor_shop_name || '',
    orderReference: row.order_reference,
    orderStatus: row.order_status || '',
    customerName: row.customer_name || '',
    customerPhone: row.customer_phone || '',
    productId: row.product_id || '',
    productName: row.product_name || '',
    quantity: Number(row.quantity),
    grossAmount: Number(row.gross_amount),
    commissionBps: Number(row.commission_bps),
    commissionAmount: Number(row.commission_amount),
    vendorAmount: Number(row.vendor_amount),
    status: row.status,
    paidAt: row.paid_at || null,
    createdAt: row.created_at,
  };
}

function mapOrderRow(row) {
  return {
    id: Number(row.id),
    reference: row.reference,
    requestId: row.request_id,
    status: row.status,
    customerName: row.customer_name,
    customerPhone: row.customer_phone,
    cityZoneId: row.city_zone_id,
    cityZoneName: row.city_zone_name,
    neighborhood: row.neighborhood,
    addressDetails: row.address_details || '',
    deliverySlot: row.delivery_slot,
    paymentMethod: row.payment_method,
    paymentProvider: row.payment_method || 'wave',
    waveSenderPhone: row.wave_sender_phone || '',
    waveTransactionRef: row.wave_transaction_ref || '',
    waveSessionId: row.wave_session_id || '',
    waveCheckoutUrl: row.wave_checkout_url || '',
    trackingToken: row.tracking_token || '',
    customerNote: row.customer_note || '',
    promoCode: row.promo_code || null,
    subtotal: Number(row.subtotal),
    discountAmount: Number(row.discount_amount),
    deliveryFee: Number(row.delivery_fee),
    total: Number(row.total),
    items: Array.isArray(row.items) ? row.items : [],
    handledBy: row.handled_by || null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function createStore(adapterPromiseOrInstance) {
  let initPromise = null;
  let adapter = null;

  async function ensureReady() {
    if (!initPromise) {
      initPromise = (async () => {
        adapter =
          typeof adapterPromiseOrInstance === 'function'
            ? await adapterPromiseOrInstance()
            : await adapterPromiseOrInstance;

        if (adapter.exec) {
          await adapter.exec(SCHEMA_SQL);
        } else {
          await adapter.query(SCHEMA_SQL);
        }

        // Seed paramètres boutique par défaut (sans écraser l'existant)
        const envWa = normalizeIvorianPhone(process.env.WHATSAPP_NUMBER || BRAND.defaultWhatsapp);
        const defaultSettings = {
          whatsappNumber: envWa || BRAND.defaultWhatsapp,
          wavePhone: process.env.WAVE_PHONE || BRAND.defaultWavePhone,
          wavePaymentUrl: process.env.WAVE_PAYMENT_URL || BRAND.defaultWavePaymentUrl,
          shippingDisclaimer: BRAND.shippingDisclaimer,
          announcementBanner:
            'Livraison Daloa Commune 1 000 F · Périphérie 1 500 F · Expédition dès 2 000 F · Paiement Wave Côte d’Ivoire uniquement · Suivi QR',
          storeOpen: true,
          deliveryZones: DELIVERY_ZONES,
        };
        await adapter.query(
          `INSERT INTO store_settings (key, value)
           VALUES ('general', $1::jsonb)
           ON CONFLICT (key) DO NOTHING`,
          [JSON.stringify(defaultSettings)]
        );

        // Seed initial si la table est vide, OU synchronisation idempotente unique de la
        // nouvelle gamme officielle SMART TECHNOLOGY sur une base Neon existante (sans jamais
        // écraser un prix ou stock déjà modifié dans /gestion par le commerçant !)
        const { rows: countRows } = await adapter.query('SELECT COUNT(*)::int AS cnt FROM products');
        if (countRows[0].cnt === 0) {
          for (const p of INITIAL_PRODUCTS) {
            await adapter.query(
              `INSERT INTO products (
                id, slug, name, category, price, compare_at_price, stock,
                badge, featured, active, short_description, description, specs, image_url, is_heavy
              ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,TRUE,$10,$11,$12::jsonb,$13,$14)
              ON CONFLICT (id) DO NOTHING`,
              [
                p.id,
                p.slug,
                p.name,
                p.category,
                p.price,
                p.compareAtPrice,
                p.stock,
                p.badge || '',
                Boolean(p.featured),
                p.shortDescription || '',
                p.description || '',
                JSON.stringify(p.specs || []),
                p.imageUrl,
                inferHeavyShipping(p),
              ]
            );
          }
          await adapter.query(
            `INSERT INTO store_settings (key, value)
             VALUES ('catalog_smart_v1_synced', '{"done":true}'::jsonb)
             ON CONFLICT (key) DO NOTHING`
          );
          await adapter.query(
            `INSERT INTO store_settings (key, value)
             VALUES ('catalog_motos_v1_synced', '{"done":true}'::jsonb)
             ON CONFLICT (key) DO NOTHING`
          );
          await adapter.query(
            `INSERT INTO store_settings (key, value)
             VALUES ('catalog_jouets_v1_synced', '{"done":true}'::jsonb)
             ON CONFLICT (key) DO NOTHING`
          );
          await adapter.query(
            `INSERT INTO store_settings (key, value)
             VALUES ('catalog_arrivage_nov2026_v1_synced', '{"done":true}'::jsonb)
             ON CONFLICT (key) DO NOTHING`
          );
          await adapter.query(
            `INSERT INTO store_settings (key, value)
             VALUES ('catalog_cuisine_v1_synced', '{"done":true}'::jsonb)
             ON CONFLICT (key) DO NOTHING`
          );
        } else {
          const { rows: syncRows } = await adapter.query(
            `SELECT 1 FROM store_settings WHERE key = 'catalog_smart_v1_synced'`
          );
          if (syncRows.length === 0) {
            for (const p of SMART_TECHNOLOGY_PRODUCTS) {
              await adapter.query(
                `INSERT INTO products (
                  id, slug, name, category, price, compare_at_price, stock,
                  badge, featured, active, short_description, description, specs, image_url, is_heavy
                ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,TRUE,$10,$11,$12::jsonb,$13,$14)
                ON CONFLICT (id) DO NOTHING`,
                [
                  p.id,
                  p.slug,
                  p.name,
                  p.category,
                  p.price,
                  p.compareAtPrice,
                  p.stock,
                  p.badge || '',
                  Boolean(p.featured),
                  p.shortDescription || '',
                  p.description || '',
                  JSON.stringify(p.specs || []),
                  p.imageUrl,
                  inferHeavyShipping(p),
                ]
              );
            }
            await adapter.query(
              `INSERT INTO store_settings (key, value)
               VALUES ('catalog_smart_v1_synced', '{"done":true}'::jsonb)
               ON CONFLICT (key) DO NOTHING`
            );
          }

          // Synchronisation idempotente de la gamme Motos & Tricycles sur une base Neon existante
          const { rows: motosSyncRows } = await adapter.query(
            `SELECT 1 FROM store_settings WHERE key = 'catalog_motos_v1_synced'`
          );
          if (motosSyncRows.length === 0) {
            for (const p of MOTOS_TRICYCLES_PRODUCTS) {
              await adapter.query(
                `INSERT INTO products (
                  id, slug, name, category, price, compare_at_price, stock,
                  badge, featured, active, short_description, description, specs, image_url, is_heavy
                ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,TRUE,$10,$11,$12::jsonb,$13,$14)
                ON CONFLICT (id) DO NOTHING`,
                [
                  p.id,
                  p.slug,
                  p.name,
                  p.category,
                  p.price,
                  p.compareAtPrice,
                  p.stock,
                  p.badge || '',
                  Boolean(p.featured),
                  p.shortDescription || '',
                  p.description || '',
                  JSON.stringify(p.specs || []),
                  p.imageUrl,
                  inferHeavyShipping(p),
                ]
              );
            }
            await adapter.query(
              `INSERT INTO store_settings (key, value)
               VALUES ('catalog_motos_v1_synced', '{"done":true}'::jsonb)
               ON CONFLICT (key) DO NOTHING`
            );
          }

          // Nouvel arrivage : ajouter sans écraser les stocks et prix gérés en administration.
          const { rows: quadsSyncRows } = await adapter.query(
            `SELECT 1 FROM store_settings WHERE key = 'catalog_quads_enfants_2026_v1_synced'`
          );
          if (quadsSyncRows.length === 0) {
            for (const p of QUADS_ENFANTS_2026_PRODUCTS) {
              await adapter.query(
                `INSERT INTO products (id, slug, name, category, price, compare_at_price, stock,
                  badge, featured, active, short_description, description, specs, image_url, is_heavy)
                 VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,TRUE,$10,$11,$12::jsonb,$13,$14)
                 ON CONFLICT (id) DO NOTHING`,
                [p.id, p.slug, p.name, p.category, p.price, p.compareAtPrice, p.stock,
                  p.badge || '', Boolean(p.featured), p.shortDescription, p.description,
                  JSON.stringify(p.specs), p.imageUrl, inferHeavyShipping(p)]
              );
            }
            await adapter.query(
              `INSERT INTO store_settings (key, value) VALUES ('catalog_quads_enfants_2026_v1_synced', '{"done":true}'::jsonb) ON CONFLICT (key) DO NOTHING`
            );
          }

          // Synchronisation idempotente de la gamme Jouets, Jeux & Univers Enfants sur une base Neon existante
          const { rows: jouetsSyncRows } = await adapter.query(
            `SELECT 1 FROM store_settings WHERE key = 'catalog_jouets_v1_synced'`
          );
          if (jouetsSyncRows.length === 0) {
            for (const p of JOUETS_ENFANTS_PRODUCTS) {
              await adapter.query(
                `INSERT INTO products (
                  id, slug, name, category, price, compare_at_price, stock,
                  badge, featured, active, short_description, description, specs, image_url, is_heavy
                ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,TRUE,$10,$11,$12::jsonb,$13,$14)
                ON CONFLICT (id) DO NOTHING`,
                [
                  p.id,
                  p.slug,
                  p.name,
                  p.category,
                  p.price,
                  p.compareAtPrice,
                  p.stock,
                  p.badge || '',
                  Boolean(p.featured),
                  p.shortDescription || '',
                  p.description || '',
                  JSON.stringify(p.specs || []),
                  p.imageUrl,
                  inferHeavyShipping(p),
                ]
              );
            }
            await adapter.query(
              `INSERT INTO store_settings (key, value)
               VALUES ('catalog_jouets_v1_synced', '{"done":true}'::jsonb)
               ON CONFLICT (key) DO NOTHING`
            );
          }

          // Synchronisation idempotente de l'arrivage Nov. 2026 : Quincaillerie INGCO/DINGQI,
          // Sanitaires FRENCIA, Google TV / Audio / Froid SMART TECHNOLOGY et Salon rotin.
          // ON CONFLICT DO NOTHING : n'ecrase jamais un prix/stock deja modifie dans /gestion.
          const { rows: arrivageSyncRows } = await adapter.query(
            `SELECT 1 FROM store_settings WHERE key = 'catalog_arrivage_nov2026_v1_synced'`
          );
          if (arrivageSyncRows.length === 0) {
            for (const p of [...QUINCAILLERIE_BTP_PRODUCTS, ...NOUVEAUTES_SMART_MOBILIER_PRODUCTS]) {
              await adapter.query(
                `INSERT INTO products (
                  id, slug, name, category, price, compare_at_price, stock,
                  badge, featured, active, short_description, description, specs, image_url, is_heavy
                ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,TRUE,$10,$11,$12::jsonb,$13,$14)
                ON CONFLICT (id) DO NOTHING`,
                [
                  p.id,
                  p.slug,
                  p.name,
                  p.category,
                  p.price,
                  p.compareAtPrice,
                  p.stock,
                  p.badge || '',
                  Boolean(p.featured),
                  p.shortDescription || '',
                  p.description || '',
                  JSON.stringify(p.specs || []),
                  p.imageUrl,
                  inferHeavyShipping(p),
                ]
              );
            }
            await adapter.query(
              `UPDATE products SET image_url = '/images/products/smart-cuisiniere-gaz-4-feux-four-inox.jpg'
               WHERE id = 'smart-cuisiniere-gaz-4-feux-inox'`
            );
            await adapter.query(
              `UPDATE products SET image_url = '/images/products/smart-cuisiniere-gaz-5-feux-grand-four-inox.jpg'
               WHERE id = 'smart-cuisiniere-gaz-5-feux-inox'`
            );
            await adapter.query(
              `INSERT INTO store_settings (key, value)
               VALUES ('catalog_arrivage_nov2026_v1_synced', '{"done":true}'::jsonb)
               ON CONFLICT (key) DO NOTHING`
            );
          }

          // Synchronisation idempotente du rayon Cuisine & Art de la table (8 produits,
          // photos showroom du 25/11/2026) : sucriers inox/dore SUS 304, soupieres,
          // bocaux bambou, pub Pasabahce, bonbonniere et presentoir a gateau.
          // ON CONFLICT DO NOTHING : n'ecrase jamais un prix/stock modifie dans /gestion.
          const { rows: cuisineSyncRows } = await adapter.query(
            `SELECT 1 FROM store_settings WHERE key = 'catalog_cuisine_v1_synced'`
          );
          if (cuisineSyncRows.length === 0) {
            for (const p of CUISINE_MAISON_PRODUCTS) {
              await adapter.query(
                `INSERT INTO products (
                  id, slug, name, category, price, compare_at_price, stock,
                  badge, featured, active, short_description, description, specs, image_url, is_heavy
                ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,TRUE,$10,$11,$12::jsonb,$13,$14)
                ON CONFLICT (id) DO NOTHING`,
                [
                  p.id,
                  p.slug,
                  p.name,
                  p.category,
                  p.price,
                  p.compareAtPrice,
                  p.stock,
                  p.badge || '',
                  Boolean(p.featured),
                  p.shortDescription || '',
                  p.description || '',
                  JSON.stringify(p.specs || []),
                  p.imageUrl,
                  inferHeavyShipping(p),
                ]
              );
            }
            await adapter.query(
              `INSERT INTO store_settings (key, value)
               VALUES ('catalog_cuisine_v1_synced', '{"done":true}'::jsonb)
               ON CONFLICT (key) DO NOTHING`
            );
          }

          // Les anciennes références FORCE restent inchangées : renommer leur clé
          // primaire peut détacher ou supprimer des photos déjà téléversées.
          // Une éventuelle migration nécessite une sauvegarde et un traitement dédié.

          // Synchronisation idempotente de l'arrivage BTP decembre 2026 (visuels
          // retravailles aux couleurs Perokado + prix marche ivoirien).
          // ON CONFLICT DO NOTHING : conserve les fiches, prix et photos existants.
          // Cle v7 : ajoute les 15 references du lot 7 (Legrand : ID RX3 402025/402063/
          // 402026, ID DX3 411524, parafoudre 2P 410321, coffret 48 modules 135014,
          // sonnerie 41651, Dismatic 764519, telerupteur 412408, RJ45 Mosaic 076562,
          // prise TV UB4112WH ; Midea : ruban 12 W 50 m 6500 K, spot apparent 18 W,
          // ampoule 9 W E27, bouton poussoir EUPRDB/N). Cle v6 ajoutait les 5 du lot 6 (Legrand : TX3 403612, peigne HX3
          // 404926, DX3-ID 411506, RX3 419747 ; Midea Lighting : projecteur 200 W
          // MDL-FLF200W-033000K). Cle v5 ajoutait les 20 references du lot 5 (Plexo
          // 069820L/069831L,
          // Urbano UB3111WH/UB2210WH/UB2220WH, Mosaic 278111L, coffret 137017, inter
          // horaire 412790, parafoudre 410323, DPN 419947/419949, DX3 411664, detecteur
          // 48941, prise TV NP4102WH, griffe 84900, collier 31900 ; Midea Lighting :
          // ampoule 5 W E27, reglette BLL1245W, ruban STD8W-05, spot DL40R12W) sur les
          // bases ou v1/v2/v3/v4 sont deja posees.
          const { rows: btpDecSyncRows } = await adapter.query(
            `SELECT 1 FROM store_settings WHERE key = 'catalog_btp_dec2026_v7_synced'`
          );
          if (btpDecSyncRows.length === 0) {
            for (const p of BTP_ARRIVAGE_DEC2026_PRODUCTS) {
              await adapter.query(
                `INSERT INTO products (
                  id, slug, name, category, price, compare_at_price, stock,
                  badge, featured, active, short_description, description, specs, image_url, is_heavy
                ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,TRUE,$10,$11,$12::jsonb,$13,$14)
                ON CONFLICT (id) DO NOTHING`,
                [
                  p.id,
                  p.slug,
                  p.name,
                  p.category,
                  p.price,
                  p.compareAtPrice,
                  p.stock,
                  p.badge || '',
                  Boolean(p.featured),
                  p.shortDescription || '',
                  p.description || '',
                  JSON.stringify(p.specs || []),
                  p.imageUrl,
                  inferHeavyShipping(p),
                ]
              );
            }
            await adapter.query(
              `INSERT INTO store_settings (key, value)
               VALUES ('catalog_btp_dec2026_v7_synced', '{"done":true}'::jsonb)
               ON CONFLICT (key) DO NOTHING`
            );
          }

          // Synchronisation idempotente de l'arrivage Chaussures Mode (Timberland
          // neuves sans carton + New Balance 1906R / 1906D / 1906 avec carton).
          // ON CONFLICT DO NOTHING : conserve les fiches, prix et stocks existants.
          const { rows: chaussuresSyncRows } = await adapter.query(
            `SELECT 1 FROM store_settings WHERE key = 'catalog_chaussures_mode_v1_synced'`
          );
          if (chaussuresSyncRows.length === 0) {
            for (const p of CHAUSSURES_MODE_PRODUCTS) {
              await adapter.query(
                `INSERT INTO products (
                  id, slug, name, category, price, compare_at_price, stock,
                  badge, featured, active, short_description, description, specs, image_url, is_heavy
                ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,TRUE,$10,$11,$12::jsonb,$13,$14)
                ON CONFLICT (id) DO NOTHING`,
                [
                  p.id,
                  p.slug,
                  p.name,
                  p.category,
                  p.price,
                  p.compareAtPrice,
                  p.stock,
                  p.badge || '',
                  Boolean(p.featured),
                  p.shortDescription || '',
                  p.description || '',
                  JSON.stringify(p.specs || []),
                  p.imageUrl,
                  inferHeavyShipping(p),
                ]
              );
            }
            await adapter.query(
              `INSERT INTO store_settings (key, value)
               VALUES ('catalog_chaussures_mode_v1_synced', '{"done":true}'::jsonb)
               ON CONFLICT (key) DO NOTHING`
            );
          }

          // Synchronisation idempotente de l'arrivage Nike Air Max 95 (28/11/2026,
          // photos commerçant telles quelles). Cle dediee : les bases ou
          // catalog_chaussures_mode_v1_synced est deja pose recoivent aussi cette
          // fiche. ON CONFLICT DO NOTHING : conserve prix et stocks existants.
          const { rows: nikeSyncRows } = await adapter.query(
            `SELECT 1 FROM store_settings WHERE key = 'catalog_nike_air_max_95_v1_synced'`
          );
          if (nikeSyncRows.length === 0) {
            for (const p of CHAUSSURES_NIKE_AIR_MAX_95_PRODUCTS) {
              await adapter.query(
                `INSERT INTO products (
                  id, slug, name, category, price, compare_at_price, stock,
                  badge, featured, active, short_description, description, specs, image_url, is_heavy
                ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,TRUE,$10,$11,$12::jsonb,$13,$14)
                ON CONFLICT (id) DO NOTHING`,
                [
                  p.id,
                  p.slug,
                  p.name,
                  p.category,
                  p.price,
                  p.compareAtPrice,
                  p.stock,
                  p.badge || '',
                  Boolean(p.featured),
                  p.shortDescription || '',
                  p.description || '',
                  JSON.stringify(p.specs || []),
                  p.imageUrl,
                  inferHeavyShipping(p),
                ]
              );
            }
            await adapter.query(
              `INSERT INTO store_settings (key, value)
               VALUES ('catalog_nike_air_max_95_v1_synced', '{"done":true}'::jsonb)
               ON CONFLICT (key) DO NOTHING`
            );
          }

          // Synchronisation idempotente de l'arrivage sneakers du 28/11/2026 :
          // ASICS GEL-Kayano 14, Adidas Campus x Bad Bunny, Nike Air Max TN
          // (prix annoncés + 5 000 F). ON CONFLICT DO NOTHING : conserve les
          // fiches, prix et stocks déjà gérés dans /gestion.
          const { rows: sneakersSyncRows } = await adapter.query(
            `SELECT 1 FROM store_settings WHERE key = 'catalog_chaussures_kayano_campus_tn_v1_synced'`
          );
          if (sneakersSyncRows.length === 0) {
            for (const p of CHAUSSURES_KAYANO_CAMPUS_TN_PRODUCTS) {
              await adapter.query(
                `INSERT INTO products (
                  id, slug, name, category, price, compare_at_price, stock,
                  badge, featured, active, short_description, description, specs, image_url, is_heavy
                ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,TRUE,$10,$11,$12::jsonb,$13,$14)
                ON CONFLICT (id) DO NOTHING`,
                [
                  p.id,
                  p.slug,
                  p.name,
                  p.category,
                  p.price,
                  p.compareAtPrice,
                  p.stock,
                  p.badge || '',
                  Boolean(p.featured),
                  p.shortDescription || '',
                  p.description || '',
                  JSON.stringify(p.specs || []),
                  p.imageUrl,
                  inferHeavyShipping(p),
                ]
              );
            }
            await adapter.query(
              `INSERT INTO store_settings (key, value)
               VALUES ('catalog_chaussures_kayano_campus_tn_v1_synced', '{"done":true}'::jsonb)
               ON CONFLICT (key) DO NOTHING`
            );
          }
          // Synchronisation idempotente de l'arrivage Mode Timberland & New Balance
          // (6 chaussures : 3 Timberland + 3 New Balance, photos studio).
          // ON CONFLICT DO NOTHING : conserve les fiches, prix et photos existants.
          const { rows: modeSyncRows } = await adapter.query(
            `SELECT 1 FROM store_settings WHERE key = 'catalog_mode_timberland_newbalance_v1_synced'`
          );
          if (modeSyncRows.length === 0) {
            for (const p of MODE_Timberland_NEWBALANCE_PRODUCTS) {
              await adapter.query(
                `INSERT INTO products (
                  id, slug, name, category, price, compare_at_price, stock,
                  badge, featured, active, short_description, description, specs, image_url, is_heavy
                ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,TRUE,$10,$11,$12::jsonb,$13,$14)
                ON CONFLICT (id) DO NOTHING`,
                [
                  p.id,
                  p.slug,
                  p.name,
                  p.category,
                  p.price,
                  p.compareAtPrice,
                  p.stock,
                  p.badge || '',
                  Boolean(p.featured),
                  p.shortDescription || '',
                  p.description || '',
                  JSON.stringify(p.specs || []),
                  p.imageUrl,
                  inferHeavyShipping(p),
                ]
              );
            }
            await adapter.query(
              `INSERT INTO store_settings (key, value)
               VALUES ('catalog_mode_timberland_newbalance_v1_synced', '{"done":true}'::jsonb)
               ON CONFLICT (key) DO NOTHING`
            );
          }


          await adapter.query(
            `UPDATE products SET name = REPLACE(name, '\`', '') WHERE name LIKE '%\`%'`
          );
        }

        // Stock et prix confirmés par le commerçant : appliquer une seule fois,
        // puis laisser l'administration et les commandes gérer les quantités.
        await adapter.withTransaction(async (tx) => {
          const marker = await tx.query(
            `INSERT INTO store_settings (key, value)
             VALUES ('catalog_vehicules_enfants_fetes_v2', '{"done":true}'::jsonb)
             ON CONFLICT (key) DO NOTHING RETURNING key`
          );
          if (!marker.rows.length) return;
          for (const p of QUADS_ENFANTS_2026_PRODUCTS) {
            await tx.query(
              `INSERT INTO products (id, slug, name, category, price, compare_at_price, stock,
                badge, featured, active, short_description, description, specs, image_url, is_heavy)
               VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,TRUE,$10,$11,$12::jsonb,$13,$14)
               ON CONFLICT DO NOTHING`,
              [p.id, p.slug, p.name, p.category, p.price, p.compareAtPrice, p.stock,
                p.badge || '', Boolean(p.featured), p.shortDescription, p.description,
                JSON.stringify(p.specs), p.imageUrl, inferHeavyShipping(p)]
            );
            await tx.query(
              `UPDATE products SET price = $2, compare_at_price = NULL, stock = $3, updated_at = NOW()
               WHERE id = $1`, [p.id, p.price, p.stock]
            );
          }
        });

        // Migration idempotente unique du numéro Wave marchand officiel (+225 05 46 69 74 78),
        // distinct du numéro WhatsApp Service Client (+225 05 01 30 33 43)
        const { rows: wavePhoneMigRows } = await adapter.query(
          `SELECT 1 FROM store_settings WHERE key = 'wave_phone_0546697478_v1'`
        );
        if (wavePhoneMigRows.length === 0) {
          await adapter.query(
            `UPDATE store_settings
             SET value = jsonb_set(value, '{wavePhone}', to_jsonb($1::text), true),
                 updated_at = NOW()
             WHERE key = 'general'`,
            [BRAND.defaultWavePhone]
          );
          await adapter.query(
            `INSERT INTO store_settings (key, value)
             VALUES ('wave_phone_0546697478_v1', '{"done":true}'::jsonb)
             ON CONFLICT (key) DO NOTHING`
          );
        }

        // Seed codes promo initiaux si la table est vide
        const { rows: promoCount } = await adapter.query('SELECT COUNT(*)::int AS cnt FROM promo_codes');
        if (promoCount[0].cnt === 0) {
          for (const promo of INITIAL_PROMO_CODES) {
            await adapter.query(
              `INSERT INTO promo_codes (code, discount_type, discount_value, min_subtotal, max_discount, active, description)
               VALUES ($1, $2, $3, $4, $5, $6, $7)
               ON CONFLICT (code) DO NOTHING`,
              [
                promo.code,
                promo.discountType,
                promo.discountValue,
                promo.minSubtotal,
                promo.maxDiscount,
                promo.active,
                promo.description,
              ]
            );
          }
        }

        // ------------------------------------------------------------------
        // SYNCHRONISATION GÉNÉRIQUE DE COMPLÉTUDE DU CATALOGUE
        // Insère dans la base toute fiche du catalogue code (INITIAL_PRODUCTS)
        // absente en ligne. Sans elle, un produit ajouté à un tableau existant
        // APRÈS le passage du marqueur de son bloc de synchro dédié n'apparaît
        // jamais sur le site (dérive constatée : 64 fiches code absentes de la
        // base de production le 28/11/2026).
        // - ON CONFLICT (id) DO NOTHING : n'écrase JAMAIS les modifications du
        //   commerçant via /gestion (prix, stock, photos, désactivation
        //   volontaire) — ne fait que combler les fiches réellement manquantes.
        // - Marqueur = empreinte SHA-256 des identifiants du catalogue : la
        //   synchro se relance une seule fois à chaque arrivage (nouvel
        //   identifiant), puis ne fait plus rien jusqu'au suivant.
        // ------------------------------------------------------------------
        const catalogFingerprint = crypto
          .createHash('sha256')
          .update(INITIAL_PRODUCTS.map((p) => p.id).sort().join('|'))
          .digest('hex')
          .slice(0, 16);
        const completenessKey = `catalog_completeness_${catalogFingerprint}`;
        await adapter.withTransaction(async (tx) => {
          const marker = await tx.query(
            `INSERT INTO store_settings (key, value)
             VALUES ($1, '{"done":true}'::jsonb)
             ON CONFLICT (key) DO NOTHING RETURNING key`,
            [completenessKey]
          );
          if (!marker.rows.length) return;
          // Ne conserver que l'empreinte courante (ménage des anciens marqueurs)
          await tx.query(
            `DELETE FROM store_settings
             WHERE key LIKE 'catalog_completeness_%' AND key <> $1`,
            [completenessKey]
          );
          // Insertion UNIQUE groupée (unnest) : un seul aller-retour réseau
          // vers PostgreSQL au lieu de 294 requêtes séquentielles. Indispensable
          // dans une fonction serverless Vercel (maxDuration 15 s) — la version
          // ligne par ligne faisait expirer le cold start de l'API en production
          // (incident du 28/11/2026 : /api/catalog injoignable, transaction
          // rejouée puis annulée à chaque appel).
          await tx.query(
            `INSERT INTO products (
              id, slug, name, category, price, compare_at_price, stock,
              badge, featured, active, short_description, description, specs, image_url, is_heavy
            )
            SELECT id, slug, name, category, price, compare_at_price, stock,
                   badge, featured, TRUE, short_description, description,
                   specs::jsonb, image_url, is_heavy
            FROM unnest(
              $1::text[], $2::text[], $3::text[], $4::text[],
              $5::integer[], $6::integer[], $7::integer[],
              $8::text[], $9::boolean[], $10::text[], $11::text[],
              $12::text[], $13::text[], $14::boolean[]
            ) AS t(
              id, slug, name, category, price, compare_at_price, stock,
              badge, featured, short_description, description, specs, image_url, is_heavy
            )
            ON CONFLICT DO NOTHING`,
            [
              INITIAL_PRODUCTS.map((p) => p.id),
              INITIAL_PRODUCTS.map((p) => p.slug),
              INITIAL_PRODUCTS.map((p) => p.name),
              INITIAL_PRODUCTS.map((p) => p.category),
              INITIAL_PRODUCTS.map((p) => p.price),
              INITIAL_PRODUCTS.map((p) => p.compareAtPrice ?? null),
              INITIAL_PRODUCTS.map((p) => p.stock),
              INITIAL_PRODUCTS.map((p) => p.badge || ''),
              INITIAL_PRODUCTS.map((p) => Boolean(p.featured)),
              INITIAL_PRODUCTS.map((p) => p.shortDescription || ''),
              INITIAL_PRODUCTS.map((p) => p.description || ''),
              INITIAL_PRODUCTS.map((p) => JSON.stringify(p.specs || [])),
              INITIAL_PRODUCTS.map((p) => p.imageUrl),
              INITIAL_PRODUCTS.map((p) => inferHeavyShipping(p) ?? null),
            ]
          );
        });

        return adapter;
      })().catch((err) => {
        initPromise = null;
        throw err;
      });
    }
    return initPromise;
  }

  async function getSettings() {
    const db = await ensureReady();
    const { rows } = await db.query(`SELECT value FROM store_settings WHERE key = 'general'`);
    const stored = rows[0]?.value || {};
    const envWa = process.env.WHATSAPP_NUMBER
      ? normalizeIvorianPhone(process.env.WHATSAPP_NUMBER)
      : null;

    // Filtrer toute ancienne zone éventuelle à 0 F (aucune livraison gratuite)
    const storedZones =
      Array.isArray(stored.deliveryZones) && stored.deliveryZones.length > 0
        ? stored.deliveryZones.filter((z) => Number(z.fee) > 0)
        : [];

    return {
      whatsappNumber: stored.whatsappNumber || envWa || BRAND.defaultWhatsapp,
      wavePhone: stored.wavePhone || process.env.WAVE_PHONE || BRAND.defaultWavePhone,
      wavePaymentUrl:
        typeof stored.wavePaymentUrl === 'string'
          ? stored.wavePaymentUrl
          : process.env.WAVE_PAYMENT_URL || BRAND.defaultWavePaymentUrl,
      shippingDisclaimer:
        typeof stored.shippingDisclaimer === 'string' && stored.shippingDisclaimer.trim()
          ? stored.shippingDisclaimer
          : BRAND.shippingDisclaimer,
      announcementBanner:
        typeof stored.announcementBanner === 'string'
          ? stored.announcementBanner.replace('Wave, Orange Money, MTN, Moov & espèces à la livraison', 'Paiement Wave Côte d’Ivoire uniquement')
          : 'Livraison Daloa Commune 1 000 F · Périphérie 1 500 F · Expédition dès 2 000 F · Paiement Wave Côte d’Ivoire uniquement',
      storeOpen: stored.storeOpen !== false,
      deliveryZones: storedZones.length > 0 ? storedZones : DELIVERY_ZONES,
      // Marketplace des commerçants partenaires
      marketplaceEnabled: stored.marketplaceEnabled !== false,
      marketplaceAutoApproveVendors: stored.marketplaceAutoApproveVendors !== false,
      marketplaceCommissionBps: clampCommissionBps(stored.marketplaceCommissionBps),
    };
  }

  async function updateSettings(patch, actor = 'admin') {
    const db = await ensureReady();
    const current = await getSettings();
    const next = {
      ...current,
      ...patch,
      freeShippingThreshold: 0,
      whatsappNumber: normalizeIvorianPhone(patch.whatsappNumber || current.whatsappNumber),
      marketplaceEnabled: patch.marketplaceEnabled !== undefined ? patch.marketplaceEnabled !== false : current.marketplaceEnabled,
      marketplaceAutoApproveVendors:
        patch.marketplaceAutoApproveVendors !== undefined
          ? patch.marketplaceAutoApproveVendors !== false
          : current.marketplaceAutoApproveVendors,
      marketplaceCommissionBps: clampCommissionBps(
        patch.marketplaceCommissionBps ?? current.marketplaceCommissionBps
      ),
    };
    await db.query(
      `INSERT INTO store_settings (key, value, updated_at)
       VALUES ('general', $1::jsonb, NOW())
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`,
      [JSON.stringify(next)]
    );
    await logAudit(actor, 'settings.update', 'general', { storeOpen: next.storeOpen });
    return next;
  }

  async function logAudit(actor, action, target = '', details = {}) {
    const db = await ensureReady();
    await db.query(
      `INSERT INTO audit_logs (actor, action, target, details) VALUES ($1, $2, $3, $4::jsonb)`,
      [String(actor), String(action), String(target), JSON.stringify(details || {})]
    );
  }

  async function listPublicProducts() {
    const db = await ensureReady();
    const { rows } = await db.query(
      `SELECT ${PRODUCT_VENDOR_COLUMNS}
       FROM products p ${PRODUCT_VENDOR_JOIN}
       WHERE p.active = TRUE AND ${PUBLIC_PRODUCT_CLAUSE}
       ORDER BY p.featured DESC, p.created_at ASC`
    );
    return rows.map(mapProductRow);
  }

  async function listAllProducts() {
    const db = await ensureReady();
    const { rows } = await db.query(
      `SELECT ${PRODUCT_VENDOR_COLUMNS}
       FROM products p ${PRODUCT_VENDOR_JOIN}
       ORDER BY p.active DESC, p.featured DESC, p.created_at ASC`
    );
    return rows.map(mapProductRow);
  }

  async function upsertProduct(input, actor = 'admin') {
    const db = await ensureReady();
    const id = input.id || `${slugify(input.name)}-${crypto.randomBytes(2).toString('hex')}`;
    const slug = slugify(input.name) + '-' + id.slice(-4);
    const compareAt =
      input.compareAtPrice && input.compareAtPrice > input.price ? input.compareAtPrice : null;
    const isHeavy =
      typeof input.isHeavy === 'boolean'
        ? input.isHeavy
        : inferHeavyShipping({ category: input.category, name: input.name, slug });

    const existing = await db.query(`SELECT id, slug, image_url FROM products WHERE id = $1`, [id]);
    if (existing.rows.length > 0) {
      const imageUrl = input.imageUrl || existing.rows[0].image_url || '/images/products/placeholder.svg';
      const { rows } = await db.query(
        `UPDATE products SET
          name = $2,
          category = $3,
          price = $4,
          compare_at_price = $5,
          stock = $6,
          badge = $7,
          featured = $8,
          active = $9,
          short_description = $10,
          description = $11,
          specs = $12::jsonb,
          image_url = $13,
          is_heavy = $14,
          updated_at = NOW()
        WHERE id = $1
        RETURNING *`,
        [
          id,
          input.name,
          input.category,
          input.price,
          compareAt,
          input.stock,
          input.badge || '',
          Boolean(input.featured),
          input.active !== false,
          input.shortDescription || '',
          input.description || '',
          JSON.stringify(input.specs || []),
          imageUrl,
          isHeavy,
        ]
      );
      await logAudit(actor, 'product.update', id, { price: input.price, stock: input.stock, isHeavy });
      return mapProductRow(rows[0]);
    }

    const { rows } = await db.query(
      `INSERT INTO products (
        id, slug, name, category, price, compare_at_price, stock,
        badge, featured, active, short_description, description, specs, image_url, is_heavy
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13::jsonb,$14,$15)
      RETURNING *`,
      [
        id,
        slug,
        input.name,
        input.category,
        input.price,
        compareAt,
        input.stock,
        input.badge || '',
        Boolean(input.featured),
        input.active !== false,
        input.shortDescription || '',
        input.description || '',
        JSON.stringify(input.specs || []),
        input.imageUrl || '/images/products/placeholder.svg',
        isHeavy,
      ]
    );
    await logAudit(actor, 'product.create', id, { name: input.name, price: input.price, isHeavy });
    return mapProductRow(rows[0]);
  }

  async function deleteProduct(id, actor = 'admin') {
    const db = await ensureReady();
    const { rowCount } = await db.query(`DELETE FROM products WHERE id = $1`, [id]);
    if (rowCount === 0) throw new BusinessError('Produit introuvable.', 404);
    await logAudit(actor, 'product.delete', id, {});
    return { deleted: true };
  }

  async function saveProductPhoto(productId, mimeType, buffer, actor = 'admin', slot = 1) {
    const db = await ensureReady();
    const prod = await db.query(`SELECT id FROM products WHERE id = $1`, [productId]);
    if (prod.rows.length === 0) throw new BusinessError('Produit introuvable.', 404);

    await db.withTransaction(async (tx) => {
      if (slot !== 1) {
        await tx.query(
          `INSERT INTO product_extra_photos (product_id, slot, mime_type, data, updated_at)
           VALUES ($1, $2, $3, $4, NOW()) ON CONFLICT (product_id, slot)
           DO UPDATE SET mime_type = EXCLUDED.mime_type, data = EXCLUDED.data, updated_at = NOW()`,
          [productId, slot, mimeType, buffer]
        );
        await tx.query(`UPDATE products SET ${slot === 2 ? 'has_photo_2' : 'has_photo_3'} = TRUE, updated_at = NOW() WHERE id = $1`, [productId]);
      } else {
        await tx.query(
        `INSERT INTO product_photos (product_id, mime_type, data, updated_at)
         VALUES ($1, $2, $3, NOW())
         ON CONFLICT (product_id) DO UPDATE SET mime_type = EXCLUDED.mime_type, data = EXCLUDED.data, updated_at = NOW()`,
        [productId, mimeType, buffer]
      );
      await tx.query(
        `UPDATE products SET has_uploaded_photo = TRUE, updated_at = NOW() WHERE id = $1`,
        [productId]
      );
      }
    });
    await logAudit(actor, 'product.photo_upload', productId, { mimeType, bytes: buffer.length });
    const updated = await db.query(`SELECT * FROM products WHERE id = $1`, [productId]);
    return mapProductRow(updated.rows[0]);
  }

  async function getProductPhoto(productId, slot = 1) {
    const db = await ensureReady();
    const { rows } = await db.query(
      slot === 1
        ? `SELECT mime_type, data, updated_at FROM product_photos WHERE product_id = $1`
        : `SELECT mime_type, data, updated_at FROM product_extra_photos WHERE product_id = $1 AND slot = $2`,
      slot === 1 ? [productId] : [productId, slot]
    );
    if (rows.length === 0) return null;
    return {
      mimeType: rows[0].mime_type,
      data: Buffer.isBuffer(rows[0].data) ? rows[0].data : Buffer.from(rows[0].data),
      updatedAt: rows[0].updated_at,
    };
  }

  async function deleteProductPhoto(productId, actor = 'admin', slot = 1) {
    const db = await ensureReady();
    await db.withTransaction(async (tx) => {
      if (slot !== 1) {
        await tx.query(`DELETE FROM product_extra_photos WHERE product_id = $1 AND slot = $2`, [productId, slot]);
        await tx.query(`UPDATE products SET ${slot === 2 ? 'has_photo_2' : 'has_photo_3'} = FALSE, updated_at = NOW() WHERE id = $1`, [productId]);
      } else {
        await tx.query(`DELETE FROM product_photos WHERE product_id = $1`, [productId]);
      await tx.query(
        `UPDATE products SET has_uploaded_photo = FALSE, updated_at = NOW() WHERE id = $1`,
        [productId]
      );
      }
    });
    await logAudit(actor, 'product.photo_delete', productId, {});
    const updated = await db.query(`SELECT * FROM products WHERE id = $1`, [productId]);
    return updated.rows[0] ? mapProductRow(updated.rows[0]) : null;
  }

  function computePromoDiscount(promoRow, subtotal) {
    if (!promoRow || !promoRow.active) {
      throw new BusinessError('Ce code promo est invalide ou expiré.', 400, 'INVALID_PROMO');
    }
    if (promoRow.usage_limit != null && Number(promoRow.used_count) >= Number(promoRow.usage_limit)) {
      throw new BusinessError('Ce code promo a atteint sa limite d’utilisation.', 400, 'PROMO_EXHAUSTED');
    }
    if (subtotal < Number(promoRow.min_subtotal)) {
      throw new BusinessError(
        `Ce code promo nécessite un minimum d’achat de ${Number(promoRow.min_subtotal).toLocaleString('fr-FR')} FCFA.`,
        400,
        'PROMO_MIN_SUBTOTAL'
      );
    }
    let discount = 0;
    if (promoRow.discount_type === 'percent') {
      discount = Math.round((subtotal * Number(promoRow.discount_value)) / 100);
    } else {
      discount = Number(promoRow.discount_value);
    }
    if (promoRow.max_discount != null) {
      discount = Math.min(discount, Number(promoRow.max_discount));
    }
    discount = Math.min(discount, subtotal);
    return {
      code: promoRow.code,
      discountAmount: discount,
      description: promoRow.description || '',
    };
  }

  async function validatePromoCode(code, subtotal) {
    const db = await ensureReady();
    const cleanCode = String(code || '').trim().toUpperCase();
    const { rows } = await db.query(`SELECT * FROM promo_codes WHERE code = $1`, [cleanCode]);
    if (rows.length === 0) {
      throw new BusinessError('Code promo introuvable.', 404, 'INVALID_PROMO');
    }
    return computePromoDiscount(rows[0], subtotal);
  }

  async function listPromoCodes() {
    const db = await ensureReady();
    const { rows } = await db.query(`SELECT * FROM promo_codes ORDER BY created_at DESC`);
    return rows.map((r) => ({
      code: r.code,
      discountType: r.discount_type,
      discountValue: Number(r.discount_value),
      minSubtotal: Number(r.min_subtotal),
      maxDiscount: r.max_discount != null ? Number(r.max_discount) : null,
      active: Boolean(r.active),
      usageLimit: r.usage_limit != null ? Number(r.usage_limit) : null,
      usedCount: Number(r.used_count),
      description: r.description || '',
    }));
  }

  async function upsertPromoCode(input, actor = 'admin') {
    const db = await ensureReady();
    const code = input.code.trim().toUpperCase();
    await db.query(
      `INSERT INTO promo_codes (code, discount_type, discount_value, min_subtotal, max_discount, usage_limit, active, description)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       ON CONFLICT (code) DO UPDATE SET
         discount_type = EXCLUDED.discount_type,
         discount_value = EXCLUDED.discount_value,
         min_subtotal = EXCLUDED.min_subtotal,
         max_discount = EXCLUDED.max_discount,
         usage_limit = EXCLUDED.usage_limit,
         active = EXCLUDED.active,
         description = EXCLUDED.description`,
      [
        code,
        input.discountType,
        input.discountValue,
        input.minSubtotal ?? 0,
        input.maxDiscount ?? null,
        input.usageLimit ?? null,
        input.active !== false,
        input.description || '',
      ]
    );
    await logAudit(actor, 'promo.upsert', code, {
      discountType: input.discountType,
      discountValue: input.discountValue,
    });
    return listPromoCodes();
  }

  async function deletePromoCode(code, actor = 'admin') {
    const db = await ensureReady();
    await db.query(`DELETE FROM promo_codes WHERE code = $1`, [String(code).toUpperCase()]);
    await logAudit(actor, 'promo.delete', code, {});
    return listPromoCodes();
  }

  async function placeOrder(payload) {
    const db = await ensureReady();
    const settings = await getSettings();
    if (!settings.storeOpen) {
      throw new BusinessError(
        'Les commandes en ligne sont momentanément suspendues. Contactez-nous sur WhatsApp.',
        503,
        'STORE_CLOSED'
      );
    }

    // Idempotence : si la même requête a déjà abouti, retourner la commande existante
    const existingReq = await db.query(`SELECT * FROM orders WHERE request_id = $1`, [payload.requestId]);
    if (existingReq.rows.length > 0) {
      return { order: mapOrderRow(existingReq.rows[0]), duplicate: true };
    }

    const zone = settings.deliveryZones.find((z) => z.id === payload.cityZoneId);
    if (!zone) {
      throw new BusinessError('Zone de livraison invalide.', 400, 'INVALID_ZONE');
    }

    // Regrouper les articles dupliqués éventuels
    const qtyByProduct = new Map();
    for (const item of payload.items) {
      qtyByProduct.set(item.productId, (qtyByProduct.get(item.productId) || 0) + item.quantity);
    }

    return db.withTransaction(async (tx) => {
      // Revérifier idempotence dans la transaction
      const dupCheck = await tx.query(`SELECT * FROM orders WHERE request_id = $1`, [payload.requestId]);
      if (dupCheck.rows.length > 0) {
        return { order: mapOrderRow(dupCheck.rows[0]), duplicate: true };
      }

      const productIds = Array.from(qtyByProduct.keys());
      const { rows: prodRows } = await tx.query(
        `SELECT * FROM products WHERE id = ANY($1::text[]) FOR UPDATE`,
        [productIds]
      );
      const prodMap = new Map(prodRows.map((r) => [r.id, r]));

      // Marketplace : charger les boutiques partenaires concernées par ce
      // panier (taux de commission + statut du compte) en une seule requête.
      const vendorIdsInCart = Array.from(
        new Set(prodRows.map((r) => r.vendor_id).filter(Boolean))
      );
      const vendorMap = new Map();
      if (vendorIdsInCart.length > 0) {
        const { rows: vendorRows } = await tx.query(
          `SELECT id, shop_name, commission_bps, status FROM vendors WHERE id = ANY($1::text[])`,
          [vendorIdsInCart]
        );
        for (const v of vendorRows) vendorMap.set(v.id, v);
      }

      let subtotal = 0;
      let hasHeavyItem = false;
      const orderItems = [];

      for (const [productId, quantity] of qtyByProduct.entries()) {
        const prod = prodMap.get(productId);
        if (!prod || !prod.active) {
          throw new BusinessError(
            `Un article de votre panier n’est plus disponible.`,
            409,
            'PRODUCT_UNAVAILABLE'
          );
        }

        // Un article partenaire n'est vendable que si sa boutique est active et
        // l'article approuvé par la modération (suspension = retrait immédiat).
        if (prod.vendor_id) {
          const vendor = vendorMap.get(prod.vendor_id);
          const approved = (prod.vendor_status || 'approved') === 'approved';
          if (!vendor || vendor.status !== 'active' || !approved) {
            throw new BusinessError(
              `L’article « ${String(prod.name || '').replace(/`/g, '')} » vendu par un commerçant partenaire n’est plus disponible.`,
              409,
              'VENDOR_PRODUCT_UNAVAILABLE'
            );
          }
        }
        if (Number(prod.stock) < quantity) {
          throw new BusinessError(
            prod.stock === 0
              ? `Rupture de stock pour « ${prod.name} ».`
              : `Stock insuffisant pour « ${prod.name} » (disponible : ${prod.stock}).`,
            409,
            'OUT_OF_STOCK'
          );
        }
        const prodHeavy = inferHeavyShipping({
          is_heavy: prod.is_heavy,
          category: prod.category,
          name: prod.name,
          slug: prod.slug,
        });
        if (prodHeavy) hasHeavyItem = true;

        const unitPrice = Number(prod.price);
        const lineTotal = unitPrice * quantity;
        subtotal += lineTotal;
        orderItems.push({
          productId: prod.id,
          name: String(prod.name || '').replace(/`/g, ''),
          unitPrice,
          quantity,
          lineTotal,
          isHeavy: prodHeavy,
          // Marketplace : trace de la boutique partenaire pour cette ligne
          vendorId: prod.vendor_id || null,
          vendorShopName: prod.vendor_id ? vendorMap.get(prod.vendor_id)?.shop_name || '' : '',
        });

        // Décrémenter le stock atomiquement
        await tx.query(
          `UPDATE products SET stock = stock - $2, updated_at = NOW() WHERE id = $1`,
          [prod.id, quantity]
        );
      }

      // Code promo optionnel
      let discountAmount = 0;
      let appliedPromo = null;
      if (payload.promoCode && payload.promoCode.trim()) {
        const cleanPromo = payload.promoCode.trim().toUpperCase();
        const { rows: promoRows } = await tx.query(
          `SELECT * FROM promo_codes WHERE code = $1 FOR UPDATE`,
          [cleanPromo]
        );
        if (promoRows.length === 0) {
          throw new BusinessError('Code promo introuvable.', 400, 'INVALID_PROMO');
        }
        const resPromo = computePromoDiscount(promoRows[0], subtotal);
        discountAmount = resPromo.discountAmount;
        appliedPromo = resPromo.code;
        await tx.query(`UPDATE promo_codes SET used_count = used_count + 1 WHERE code = $1`, [
          appliedPromo,
        ]);
      }

      // -------------------------------------------------------------------
      // Répartition de la remise promo sur chaque ligne (méthode du plus fort
      // reste, au franc près). Indispensable à la Marketplace : la commission
      // de 10 % et la part du vendeur (90 %) doivent porter sur le montant
      // RÉELLEMENT payé par le client. Sans cette répartition, une promotion
      // Pèrokadô était intégralement absorbée par la plateforme sur les
      // articles partenaires (le vendeur était payé sur le prix avant remise).
      // -------------------------------------------------------------------
      if (discountAmount > 0 && subtotal > 0 && orderItems.length > 0) {
        const shares = orderItems.map((item) => {
          const exact = (item.lineTotal * discountAmount) / subtotal;
          return { item, exact, share: Math.floor(exact) };
        });
        let rest = discountAmount - shares.reduce((acc, s) => acc + s.share, 0);
        // Les centimes restants vont aux lignes les plus lésées par l'arrondi.
        shares.sort((a, b) => b.exact - Math.floor(b.exact) - (a.exact - Math.floor(a.exact)));
        for (const s of shares) {
          if (rest <= 0) break;
          s.share += 1;
          rest -= 1;
        }
        for (const s of shares) {
          s.item.discountShare = s.share;
          s.item.netLineTotal = s.item.lineTotal - s.share;
        }
      }
      for (const item of orderItems) {
        if (item.discountShare === undefined) {
          item.discountShare = 0;
          item.netLineTotal = item.lineTotal;
        }
      }

      const netSubtotal = Math.max(0, subtotal - discountAmount);
      // Aucune livraison gratuite : tarif standard (1000/1500/2000 F) ou tarif Produit Lourd (2500 F Daloa / 5000 F hors Daloa)
      const deliveryFee = computeZoneDeliveryFee(zone, {
        hasHeavyItem,
        neighborhood: payload.neighborhood,
      });
      const total = netSubtotal + deliveryFee;

      // Générer une référence unique PKD-XXXXXX + jeton secret pour le Code QR de suivi en direct
      let reference = generateOrderReference();
      for (let attempt = 0; attempt < 5; attempt++) {
        const exists = await tx.query(`SELECT 1 FROM orders WHERE reference = $1`, [reference]);
        if (exists.rows.length === 0) break;
        reference = generateOrderReference();
      }
      const trackingToken = generateTrackingToken();

      const phoneNorm = normalizeIvorianPhone(payload.customerPhone);

      const { rows: inserted } = await tx.query(
        `INSERT INTO orders (
          reference, request_id, status, customer_name, customer_phone, customer_phone_norm,
          city_zone_id, city_zone_name, neighborhood, address_details,
          delivery_slot, payment_method, wave_sender_phone, wave_transaction_ref, tracking_token,
          customer_note, promo_code, subtotal, discount_amount, delivery_fee, total, items
        ) VALUES ($1,$2,'pending',$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21::jsonb)
        RETURNING *`,
        [
          reference,
          payload.requestId,
          payload.customerName,
          payload.customerPhone,
          phoneNorm,
          zone.id,
          zone.shortName || zone.name,
          payload.neighborhood,
          payload.addressDetails || '',
          payload.deliverySlot,
          payload.paymentMethod,
          payload.waveSenderPhone || '',
          payload.waveTransactionRef || '',
          trackingToken,
          payload.customerNote || '',
          appliedPromo,
          subtotal,
          discountAmount,
          deliveryFee,
          total,
          JSON.stringify(orderItems),
        ]
      );

      // ---------------------------------------------------------------------
      // MARKETPLACE : journaliser la commission de chaque ligne partenaire.
      // La plateforme garde sa commission, le vendeur voit immédiatement ce
      // qui lui revient (statut « pending », puis « due » à la livraison).
      // L'assiette est le montant NET réellement encaissé sur la ligne
      // (netLineTotal = lineTotal − part de remise promo) : une promotion
      // Pèrokadô n'est donc jamais payée par le commerçant partenaire, et
      // jamais absorbée deux fois par la plateforme.
      // ---------------------------------------------------------------------
      for (const item of orderItems) {
        if (!item.vendorId) continue;
        const vendor = vendorMap.get(item.vendorId);
        const split = computeCommissionSplit(
          Number(item.netLineTotal ?? item.lineTotal),
          vendor?.commission_bps ?? MARKETPLACE_COMMISSION_BPS
        );
        await tx.query(
          `INSERT INTO vendor_payouts (
            vendor_id, order_reference, product_id, product_name, quantity,
            gross_amount, commission_bps, commission_amount, vendor_amount, status
          ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,'pending')
          ON CONFLICT (order_reference, product_id) DO NOTHING`,
          [
            item.vendorId,
            reference,
            item.productId,
            item.name,
            item.quantity,
            split.gross,
            split.commissionBps,
            split.commission,
            split.vendorAmount,
          ]
        );
      }

      return { order: mapOrderRow(inserted[0]), duplicate: false };
    });
  }

  // ---------------------------------------------------------------------------
  // AVIS CLIENTS RÉELS
  // Un avis déposé est « pending » : il n'apparaît publiquement qu'après
  // validation en administration. La mention « achat vérifié » est automatique
  // lorsque la référence de commande existe et que l'article y figure.
  // ---------------------------------------------------------------------------
  async function listApprovedReviews() {
    await ensureReady();
    const { rows } = await adapter.query(
      `SELECT product_id, author_name, author_city, rating, comment, verified_purchase, created_at
         FROM reviews WHERE status = 'approved' ORDER BY created_at DESC LIMIT 2000`
    );
    return rows.map((r) => ({
      productId: r.product_id,
      authorName: r.author_name,
      authorCity: r.author_city,
      rating: Number(r.rating),
      comment: r.comment,
      verifiedPurchase: Boolean(r.verified_purchase),
      createdAt: r.created_at,
    }));
  }

  async function listReviewsForProduct(productId) {
    await ensureReady();
    const { rows } = await adapter.query(
      `SELECT * FROM reviews WHERE product_id = $1 AND status = 'approved' ORDER BY created_at DESC LIMIT 50`,
      [productId]
    );
    return rows.map((r) => ({
      id: r.id,
      authorName: r.author_name,
      authorCity: r.author_city,
      rating: Number(r.rating),
      comment: r.comment,
      verifiedPurchase: Boolean(r.verified_purchase),
      createdAt: r.created_at,
    }));
  }

  async function createReview({ productId, orderReference, authorName, authorCity, rating, comment }) {
    await ensureReady();
    let verified = false;
    if (orderReference) {
      const { rows } = await adapter.query(
        `SELECT items FROM orders WHERE reference = $1`,
        [String(orderReference).trim().toUpperCase()]
      );
      if (rows[0]?.items) {
        const items = Array.isArray(rows[0].items) ? rows[0].items : [];
        verified = items.some((i) => i.productId === productId || i.id === productId);
      }
    }
    const { rows } = await adapter.query(
      `INSERT INTO reviews (product_id, order_reference, author_name, author_city, rating, comment, verified_purchase)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT (product_id, order_reference, author_name) DO NOTHING
       RETURNING id`,
      [
        productId,
        String(orderReference || '').trim().toUpperCase(),
        authorName,
        authorCity || 'Daloa',
        rating,
        comment || '',
        verified,
      ]
    );
    return { submitted: true, id: rows[0]?.id || null, verifiedPurchase: verified };
  }

  async function listAllReviews() {
    await ensureReady();
    const { rows } = await adapter.query(
      `SELECT * FROM reviews ORDER BY created_at DESC LIMIT 500`
    );
    return rows.map((r) => ({
      id: r.id,
      productId: r.product_id,
      orderReference: r.order_reference,
      authorName: r.author_name,
      authorCity: r.author_city,
      rating: Number(r.rating),
      comment: r.comment,
      status: r.status,
      verifiedPurchase: Boolean(r.verified_purchase),
      createdAt: r.created_at,
    }));
  }

  async function moderateReview(id, status) {
    await ensureReady();
    await adapter.query(`UPDATE reviews SET status = $2 WHERE id = $1`, [id, status]);
    return { id, status };
  }

  // ---------------------------------------------------------------------------
  // PANIERS ABANDONNÉS
  // Le client saisit son numéro dans le panier avant de payer ; si la commande
  // n'est pas finalisée, la relance apparaît dans l'admin avec un lien WhatsApp
  // pré-rempli. Un seul enregistrement par numéro (upsert).
  // ---------------------------------------------------------------------------
  async function saveCartAbandonment({ customerPhone, customerName, items, subtotal }) {
    await ensureReady();
    const phoneNorm = normalizeIvorianPhone(customerPhone) || String(customerPhone || '').replace(/\D/g, '');
    if (!phoneNorm || phoneNorm.length < 8) return { saved: false };
    // Si le numéro a déjà une commande, ce n'est pas un abandon : on ignore.
    const { rows: orderRows } = await adapter.query(
      `SELECT 1 FROM orders WHERE customer_phone_norm = $1 LIMIT 1`,
      [phoneNorm]
    );
    if (orderRows.length > 0) return { saved: false, reason: 'already_ordered' };

    await adapter.query(
      `INSERT INTO cart_abandonments (phone_norm, customer_phone, customer_name, items, subtotal, status)
       VALUES ($1, $2, $3, $4::jsonb, $5, 'open')
       ON CONFLICT (phone_norm) DO UPDATE
         SET items = EXCLUDED.items,
             subtotal = EXCLUDED.subtotal,
             customer_name = COALESCE(NULLIF(EXCLUDED.customer_name, ''), cart_abandonments.customer_name),
             updated_at = NOW(),
             status = CASE WHEN cart_abandonments.status = 'converted' THEN 'converted' ELSE 'open' END`,
      [
        phoneNorm,
        String(customerPhone || '').trim(),
        String(customerName || '').trim(),
        JSON.stringify(items || []),
        Number(subtotal) || 0,
      ]
    );
    return { saved: true };
  }

  async function listCartAbandonments() {
    await ensureReady();
    const { rows } = await adapter.query(
      `SELECT * FROM cart_abandonments ORDER BY created_at DESC LIMIT 200`
    );
    return rows.map((r) => ({
      id: r.id,
      phoneNorm: r.phone_norm,
      customerPhone: r.customer_phone || r.phone_norm,
      customerName: r.customer_name,
      items: Array.isArray(r.items) ? r.items : [],
      subtotal: Number(r.subtotal),
      status: r.status,
      remindedAt: r.reminded_at,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    }));
  }

  async function markCartAbandonment(id, status) {
    await ensureReady();
    await adapter.query(
      `UPDATE cart_abandonments
          SET status = $2,
              reminded_at = CASE WHEN $2 = 'reminded' THEN NOW() ELSE reminded_at END,
              updated_at = NOW()
        WHERE id = $1`,
      [id, status]
    );
    return { id, status };
  }

  async function trackOrder({ reference, phone, token }) {
    const db = await ensureReady();
    const refClean = String(reference || '').trim().toUpperCase();
    const { rows } = await db.query(
      `SELECT * FROM orders WHERE UPPER(reference) = $1`,
      [refClean]
    );
    if (rows.length === 0) return null;
    const row = rows[0];

    // Autoriser soit par jeton QR secret en temps constant, soit par vérification du numéro client
    let authorized = false;
    if (token && row.tracking_token && timingSafeEqualStr(token.trim(), row.tracking_token)) {
      authorized = true;
    } else if (phone) {
      const phoneNorm = normalizeIvorianPhone(phone);
      const storedDigits = String(row.customer_phone_norm || '').replace(/\D/g, '');
      const inputDigits = String(phoneNorm || '').replace(/\D/g, '');
      authorized =
        storedDigits === inputDigits ||
        (storedDigits.length >= 8 &&
          inputDigits.length >= 8 &&
          storedDigits.slice(-8) === inputDigits.slice(-8));
    }

    if (!authorized) return null;

    const order = mapOrderRow(row);
    return {
      reference: order.reference,
      status: order.status,
      customerName: order.customerName,
      cityZoneName: order.cityZoneName,
      neighborhood: order.neighborhood,
      deliverySlot: order.deliverySlot,
      paymentMethod: order.paymentMethod,
      paymentProvider: 'wave',
      waveTransactionRef: order.waveTransactionRef,
      waveSessionId: order.waveSessionId,
      waveCheckoutUrl: order.waveCheckoutUrl,
      trackingToken: order.trackingToken,
      subtotal: order.subtotal,
      discountAmount: order.discountAmount,
      deliveryFee: order.deliveryFee,
      total: order.total,
      items: order.items,
      createdAt: order.createdAt,
      updatedAt: order.updatedAt,
    };
  }

  async function listOrders({ status, search, limit = 150 } = {}) {
    const db = await ensureReady();
    const params = [];
    const clauses = [];
    if (status && status !== 'all') {
      params.push(status);
      clauses.push(`status = $${params.length}`);
    }
    if (search && search.trim()) {
      params.push(`%${search.trim()}%`);
      clauses.push(
        `(reference ILIKE $${params.length} OR customer_name ILIKE $${params.length} OR customer_phone ILIKE $${params.length} OR neighborhood ILIKE $${params.length})`
      );
    }
    params.push(Math.min(Math.max(Number(limit) || 150, 1), 500));
    const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
    const { rows } = await db.query(
      `SELECT * FROM orders ${whereSql} ORDER BY created_at DESC LIMIT $${params.length}`,
      params
    );
    return rows.map(mapOrderRow);
  }

  async function updateOrderStatus(reference, nextStatus, actor = 'admin') {
    const db = await ensureReady();
    return db.withTransaction(async (tx) => {
      const { rows } = await tx.query(
        `SELECT * FROM orders WHERE reference = $1 FOR UPDATE`,
        [reference]
      );
      if (rows.length === 0) throw new BusinessError('Commande introuvable.', 404);
      const current = rows[0];

      if (current.status === nextStatus) {
        return mapOrderRow(current);
      }

      if (current.status === 'delivered' && nextStatus === 'cancelled') {
        throw new BusinessError(
          'Une commande déjà livrée ne peut pas être annulée.',
          409,
          'CANNOT_CANCEL_DELIVERED'
        );
      }
      if (current.status === 'cancelled' && nextStatus !== 'cancelled') {
        throw new BusinessError(
          'Une commande annulée (dont le stock a été restitué) ne peut pas être réactivée.',
          409,
          'ORDER_ALREADY_CANCELLED'
        );
      }

      // Si on annule une commande active, restituer intégralement le stock réservé
      if (nextStatus === 'cancelled' && current.status !== 'cancelled') {
        const items = Array.isArray(current.items) ? current.items : [];
        for (const item of items) {
          await tx.query(
            `UPDATE products SET stock = stock + $2, updated_at = NOW() WHERE id = $1`,
            [item.productId, Number(item.quantity)]
          );
        }
      }

      // Marketplace : le reversement au vendeur devient exigible à la livraison
      // et est annulé avec la commande (un reversement déjà payé reste payé).
      if (nextStatus === 'delivered') {
        await tx.query(
          `UPDATE vendor_payouts SET status = 'due'
           WHERE order_reference = $1 AND status IN ('pending', 'due')`,
          [reference]
        );
      } else if (nextStatus === 'cancelled') {
        await tx.query(
          `UPDATE vendor_payouts SET status = 'cancelled'
           WHERE order_reference = $1 AND status <> 'paid'`,
          [reference]
        );
      }

      const { rows: updated } = await tx.query(
        `UPDATE orders SET status = $2, handled_by = $3, updated_at = NOW()
         WHERE reference = $1 RETURNING *`,
        [reference, nextStatus, actor]
      );
      await tx.query(
        `INSERT INTO audit_logs (actor, action, target, details) VALUES ($1, 'order.status', $2, $3::jsonb)`,
        [actor, reference, JSON.stringify({ from: current.status, to: nextStatus })]
      );
      return mapOrderRow(updated[0]);
    });
  }

  // Attacher une session de checkout Wave Business à la commande fraîchement créée
  async function attachWaveSession(reference, { sessionId, checkoutUrl }) {
    const db = await ensureReady();
    const { rows } = await db.query(
      `UPDATE orders
       SET payment_provider = 'wave',
           wave_session_id = $2,
           wave_checkout_url = $3,
           updated_at = NOW()
       WHERE reference = $1
       RETURNING *`,
      [reference, String(sessionId || ''), String(checkoutUrl || '')]
    );
    return rows[0] ? mapOrderRow(rows[0]) : null;
  }

  // Confirmation automatique par Webhook officiel Wave Business Checkout ou vérification directe API (sans intervention humaine)
  async function confirmWaveWebhookPayment({
    reference,
    sessionId = '',
    waveTransactionId = '',
    waveSenderPhone = '',
    actor = 'wave-webhook-auto',
  }) {
    const db = await ensureReady();
    const refClean = String(reference || '').trim().toUpperCase();
    const sessClean = String(sessionId || '').trim();
    return db.withTransaction(async (tx) => {
      let rows = [];
      if (refClean) {
        const res = await tx.query(
          `SELECT * FROM orders WHERE UPPER(reference) = $1 FOR UPDATE`,
          [refClean]
        );
        rows = res.rows;
      }
      if (rows.length === 0 && sessClean) {
        const res = await tx.query(
          `SELECT * FROM orders WHERE wave_session_id = $1 FOR UPDATE`,
          [sessClean]
        );
        rows = res.rows;
      }
      if (rows.length === 0) return { order: null, newlyConfirmed: false };

      const current = rows[0];
      const wasPending = current.status === 'pending';
      const nextStatus = wasPending ? 'preparing' : current.status;
      const { rows: updated } = await tx.query(
        `UPDATE orders
         SET status = $2,
             payment_provider = 'wave',
             wave_transaction_ref = COALESCE(NULLIF($3, ''), wave_transaction_ref),
             wave_sender_phone = COALESCE(NULLIF($4, ''), wave_sender_phone),
             handled_by = CASE WHEN status = 'pending' THEN $5 ELSE handled_by END,
             updated_at = NOW()
         WHERE id = $1
         RETURNING *`,
        [
          current.id,
          nextStatus,
          String(waveTransactionId || '').trim(),
          String(waveSenderPhone || '').trim(),
          actor,
        ]
      );
      if (wasPending) {
        await tx.query(
          `INSERT INTO audit_logs (actor, action, target, details) VALUES ($1, 'order.wave_paid', $2, $3::jsonb)`,
          [actor, current.reference, JSON.stringify({ waveTransactionId, sessionId: sessClean || null })]
        );
      }
      return { order: mapOrderRow(updated[0]), newlyConfirmed: wasPending };
    });
  }

  async function getDashboardStats() {
    const db = await ensureReady();
    const { rows: summaryRows } = await db.query(`
      SELECT
        COUNT(*)::int AS total_orders,
        COUNT(*) FILTER (WHERE status = 'pending')::int AS pending_orders,
        COUNT(*) FILTER (WHERE status IN ('preparing', 'shipped'))::int AS active_orders,
        COUNT(*) FILTER (WHERE status = 'delivered')::int AS delivered_orders,
        COUNT(*) FILTER (WHERE status = 'cancelled')::int AS cancelled_orders,
        COALESCE(SUM(total) FILTER (WHERE status != 'cancelled'), 0)::bigint AS gross_revenue,
        COALESCE(SUM(total) FILTER (WHERE status = 'delivered'), 0)::bigint AS delivered_revenue,
        COALESCE(SUM(total) FILTER (
          WHERE status != 'cancelled'
          AND (created_at AT TIME ZONE 'Africa/Abidjan')::date = (NOW() AT TIME ZONE 'Africa/Abidjan')::date
        ), 0)::bigint AS today_revenue,
        COUNT(*) FILTER (
          WHERE (created_at AT TIME ZONE 'Africa/Abidjan')::date = (NOW() AT TIME ZONE 'Africa/Abidjan')::date
        )::int AS today_orders
      FROM orders
    `);

    const { rows: lowStockRows } = await db.query(`
      SELECT id, name, stock, price FROM products
      WHERE active = TRUE AND stock <= 5
      ORDER BY stock ASC LIMIT 10
    `);

    const { rows: byZoneRows } = await db.query(`
      SELECT city_zone_name AS zone, COUNT(*)::int AS orders_count, COALESCE(SUM(total), 0)::bigint AS revenue
      FROM orders
      WHERE status != 'cancelled'
      GROUP BY city_zone_name
      ORDER BY orders_count DESC
    `);

    const { rows: recentLogs } = await db.query(`
      SELECT id, actor, action, target, details, created_at
      FROM audit_logs
      ORDER BY created_at DESC
      LIMIT 25
    `);

    const s = summaryRows[0];
    return {
      totalOrders: s.total_orders,
      pendingOrders: s.pending_orders,
      activeOrders: s.active_orders,
      deliveredOrders: s.delivered_orders,
      cancelledOrders: s.cancelled_orders,
      grossRevenue: Number(s.gross_revenue),
      deliveredRevenue: Number(s.delivered_revenue),
      todayRevenue: Number(s.today_revenue),
      todayOrders: s.today_orders,
      lowStockProducts: lowStockRows.map((r) => ({
        id: r.id,
        name: r.name,
        stock: Number(r.stock),
        price: Number(r.price),
      })),
      salesByZone: byZoneRows.map((r) => ({
        zone: r.zone,
        ordersCount: r.orders_count,
        revenue: Number(r.revenue),
      })),
      recentLogs,
    };
  }

  // Agents d'équipe (codes PKD-XXXX-XXXX révocables)
  async function listAgents() {
    const db = await ensureReady();
    const { rows } = await db.query(
      `SELECT id, name, phone, code_prefix, active, created_at, revoked_at
       FROM agents ORDER BY active DESC, created_at DESC`
    );
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      phone: r.phone,
      codePrefix: r.code_prefix,
      active: Boolean(r.active),
      createdAt: r.created_at,
      revokedAt: r.revoked_at,
    }));
  }

  async function createAgent({ name, phone }, actor = 'admin') {
    const db = await ensureReady();
    const id = 'agt_' + crypto.randomBytes(6).toString('hex');
    const plainCode = generateAgentCode();
    const codeHash = hashSecret(plainCode.toUpperCase());
    const codePrefix = plainCode.slice(0, 8) + '••••';

    await db.query(
      `INSERT INTO agents (id, name, phone, code_prefix, code_hash, active)
       VALUES ($1, $2, $3, $4, $5, TRUE)`,
      [id, name, phone || '', codePrefix, codeHash]
    );
    await logAudit(actor, 'agent.create', id, { name });
    return {
      id,
      name,
      phone: phone || '',
      plainCode, // retourné une seule fois à la création
      codePrefix,
    };
  }

  async function findActiveAgentByCode(code) {
    const db = await ensureReady();
    const codeHash = hashSecret(String(code || '').trim().toUpperCase());
    const { rows } = await db.query(
      `SELECT id, name, active FROM agents WHERE code_hash = $1 AND active = TRUE`,
      [codeHash]
    );
    return rows[0] || null;
  }

  async function getAgentById(id) {
    const db = await ensureReady();
    const { rows } = await db.query(
      `SELECT id, name, active FROM agents WHERE id = $1`,
      [id]
    );
    return rows[0] || null;
  }

  async function revokeAgent(id, actor = 'admin') {
    const db = await ensureReady();
    const { rowCount } = await db.query(
      `UPDATE agents SET active = FALSE, revoked_at = NOW() WHERE id = $1`,
      [id]
    );
    if (rowCount === 0) throw new BusinessError('Agent introuvable.', 404);
    await logAudit(actor, 'agent.revoke', id, {});
    return listAgents();
  }

  // ===========================================================================
  // MARKETPLACE — Vendeurs partenaires (Espace vendeur /vendeur)
  // ===========================================================================

  /**
   * Normalisation du numéro de connexion vendeur : format ivoirien reconnu
   * (225XXXXXXXXXX), sinon les chiffres bruts (vendeurs d'autres pays).
   */
  function normalizeVendorPhone(raw) {
    const norm = normalizeIvorianPhone(raw);
    return norm || String(raw || '').replace(/\D/g, '');
  }

  /**
   * Création du compte vendeur. Le slug de boutique est unique : en cas de
   * collision, un suffixe court est ajouté (comme pour les produits).
   */
  async function registerVendor(input) {
    const db = await ensureReady();
    const settings = await getSettings();
    if (settings.marketplaceEnabled === false) {
      throw new BusinessError(
        'Les inscriptions à la Marketplace sont momentanément fermées.',
        503,
        'MARKETPLACE_CLOSED'
      );
    }

    const phoneNorm = normalizeVendorPhone(input.phone);
    if (phoneNorm.length < 8) {
      throw new BusinessError('Numéro de téléphone invalide.', 400, 'INVALID_PHONE');
    }

    const existing = await db.query(`SELECT id, status FROM vendors WHERE phone_norm = $1`, [
      phoneNorm,
    ]);
    if (existing.rows.length > 0) {
      throw new BusinessError(
        'Ce numéro est déjà inscrit comme vendeur. Connectez-vous avec votre mot de passe.',
        409,
        'VENDOR_EXISTS'
      );
    }

    const id = 'vnd_' + crypto.randomBytes(6).toString('hex');
    const baseSlug = slugify(input.shopName) || 'boutique';
    let slug = baseSlug;
    for (let attempt = 0; attempt < 6; attempt++) {
      const clash = await db.query(`SELECT 1 FROM vendors WHERE slug = $1`, [slug]);
      if (clash.rows.length === 0) break;
      slug = `${baseSlug}-${crypto.randomBytes(2).toString('hex')}`;
    }

    // Un compte créé alors que la modération est activée attend la validation
    // de l'administration ; sinon le commerçant peut vendre immédiatement.
    const status = settings.marketplaceAutoApproveVendors ? 'active' : 'pending';

    await db.query(
      `INSERT INTO vendors (
        id, shop_name, slug, owner_name, phone, phone_norm, email, city, country,
        description, password_hash, commission_bps, payout_phone, status, approved_at
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,${status === 'active' ? 'NOW()' : 'NULL'})`,
      [
        id,
        input.shopName,
        slug,
        input.ownerName,
        input.phone,
        phoneNorm,
        input.email || '',
        input.city || 'Daloa',
        (input.country || 'CI').toUpperCase().slice(0, 4),
        input.description || '',
        hashPassword(input.password),
        settings.marketplaceCommissionBps,
        normalizeVendorPhone(input.payoutPhone || input.phone || ''),
        status,
      ]
    );
    await logAudit(`vendor:${input.shopName}`, 'vendor.register', id, { status, slug });
    return { vendor: await getVendorById(id), status };
  }

  /** Connexion vendeur : numéro de téléphone + mot de passe. */
  async function authenticateVendor(phone, password) {
    const db = await ensureReady();
    const phoneNorm = normalizeVendorPhone(phone);
    const { rows } = await db.query(`SELECT * FROM vendors WHERE phone_norm = $1`, [phoneNorm]);
    const row = rows[0];
    if (!row) return null;
    if (!verifyPassword(password, row.password_hash)) return null;
    if (row.status === 'suspended') {
      throw new BusinessError(
        'Votre boutique est suspendue. Contactez Pèrokadô sur WhatsApp pour la réactiver.',
        403,
        'VENDOR_SUSPENDED'
      );
    }
    await db.query(`UPDATE vendors SET last_login_at = NOW() WHERE id = $1`, [row.id]);
    return mapVendorRow(row);
  }

  async function getVendorById(id) {
    const db = await ensureReady();
    const { rows } = await db.query(`SELECT * FROM vendors WHERE id = $1`, [id]);
    return rows[0] ? mapVendorRow(rows[0]) : null;
  }

  /** Boutique publique (page /boutique/:slug). */
  async function getVendorBySlug(slug) {
    const db = await ensureReady();
    const { rows } = await db.query(`SELECT * FROM vendors WHERE slug = $1`, [
      String(slug || '').toLowerCase(),
    ]);
    return rows[0] ? mapVendorRow(rows[0]) : null;
  }

  async function updateVendorProfile(vendorId, input) {
    const db = await ensureReady();
    const phoneNorm = normalizeVendorPhone(input.phone);
    if (phoneNorm.length < 8) throw new BusinessError('Numéro de téléphone invalide.', 400);

    const clash = await db.query(
      `SELECT id FROM vendors WHERE phone_norm = $1 AND id <> $2`,
      [phoneNorm, vendorId]
    );
    if (clash.rows.length > 0) {
      throw new BusinessError('Ce numéro appartient déjà à une autre boutique.', 409, 'PHONE_TAKEN');
    }

    const { rows } = await db.query(
      `UPDATE vendors SET
        shop_name = $2, owner_name = $3, phone = $4, phone_norm = $5, email = $6,
        city = $7, country = $8, description = $9, payout_phone = $10, updated_at = NOW()
       WHERE id = $1 RETURNING *`,
      [
        vendorId,
        input.shopName,
        input.ownerName,
        input.phone,
        phoneNorm,
        input.email || '',
        input.city || 'Daloa',
        (input.country || 'CI').toUpperCase().slice(0, 4),
        input.description || '',
        normalizeVendorPhone(input.payoutPhone || input.phone || ''),
      ]
    );
    if (rows.length === 0) throw new BusinessError('Boutique introuvable.', 404);
    await logAudit(`vendor:${rows[0].shop_name}`, 'vendor.update', vendorId, {});
    return mapVendorRow(rows[0]);
  }

  async function changeVendorPassword(vendorId, currentPassword, newPassword) {
    const db = await ensureReady();
    const { rows } = await db.query(`SELECT * FROM vendors WHERE id = $1`, [vendorId]);
    if (rows.length === 0) throw new BusinessError('Boutique introuvable.', 404);
    if (!verifyPassword(currentPassword, rows[0].password_hash)) {
      throw new BusinessError('Mot de passe actuel incorrect.', 403, 'BAD_PASSWORD');
    }
    await db.query(`UPDATE vendors SET password_hash = $2, updated_at = NOW() WHERE id = $1`, [
      vendorId,
      hashPassword(newPassword),
    ]);
    await logAudit(`vendor:${rows[0].shop_name}`, 'vendor.password_change', vendorId, {});
    return { updated: true };
  }

  /** Administration : liste des boutiques avec leurs indicateurs. */
  async function listVendors({ status } = {}) {
    const db = await ensureReady();
    const params = [];
    let where = '';
    if (status && status !== 'all') {
      params.push(status);
      where = `WHERE v.status = $1`;
    }
    const { rows } = await db.query(
      `SELECT v.*,
        (SELECT COUNT(*)::int FROM products p WHERE p.vendor_id = v.id) AS products_count,
        (SELECT COUNT(*)::int FROM products p WHERE p.vendor_id = v.id AND p.active = TRUE AND p.vendor_status = 'approved') AS products_live,
        (SELECT COALESCE(SUM(vp.gross_amount),0)::int FROM vendor_payouts vp WHERE vp.vendor_id = v.id AND vp.status <> 'cancelled') AS gross_total,
        (SELECT COALESCE(SUM(vp.commission_amount),0)::int FROM vendor_payouts vp WHERE vp.vendor_id = v.id AND vp.status <> 'cancelled') AS commission_total,
        (SELECT COALESCE(SUM(vp.vendor_amount),0)::int FROM vendor_payouts vp WHERE vp.vendor_id = v.id AND vp.status IN ('pending','due')) AS balance_due
       FROM vendors v ${where}
       ORDER BY v.created_at DESC
       LIMIT 300`,
      params
    );
    return rows.map((r) =>
      mapVendorRow(r, {
        productsCount: Number(r.products_count),
        productsLive: Number(r.products_live),
        grossTotal: Number(r.gross_total),
        commissionTotal: Number(r.commission_total),
        balanceDue: Number(r.balance_due),
      })
    );
  }

  /** Administration : valider / suspendre une boutique, ajuster sa commission. */
  async function setVendorStatus(vendorId, { status, commissionBps }, actor = 'admin') {
    const db = await ensureReady();
    const { rows } = await db.query(`SELECT * FROM vendors WHERE id = $1 FOR UPDATE`, [vendorId]);
    if (rows.length === 0) throw new BusinessError('Boutique introuvable.', 404);

    const nextStatus = status || rows[0].status;
    const nextBps =
      commissionBps == null
        ? Number(rows[0].commission_bps)
        : Math.min(5000, Math.max(0, Math.round(Number(commissionBps))));

    const { rows: updated } = await db.query(
      `UPDATE vendors SET status = $2, commission_bps = $3,
        approved_at = COALESCE(approved_at, ${nextStatus === 'active' ? 'NOW()' : 'NULL'}),
        updated_at = NOW()
       WHERE id = $1 RETURNING *`,
      [vendorId, nextStatus, nextBps]
    );

    // Une suspension retire immédiatement tous les articles de la boutique du
    // site ; une réactivation ne remet en ligne que les articles approuvés.
    if (nextStatus === 'suspended') {
      await db.query(`UPDATE products SET active = FALSE, updated_at = NOW() WHERE vendor_id = $1`, [
        vendorId,
      ]);
    }

    await logAudit(actor, `vendor.status.${nextStatus}`, vendorId, {
      commissionBps: nextBps,
      shopName: updated[0].shop_name,
    });
    return mapVendorRow(updated[0]);
  }

  /** Espace vendeur : ses propres articles (y compris masqués ou en attente). */
  async function listVendorProducts(vendorId) {
    const db = await ensureReady();
    const { rows } = await db.query(
      `SELECT ${PRODUCT_VENDOR_COLUMNS}
       FROM products p ${PRODUCT_VENDOR_JOIN}
       WHERE p.vendor_id = $1
       ORDER BY p.created_at DESC`,
      [vendorId]
    );
    return rows.map(mapProductRow);
  }

  /**
   * Création / modification d'un article par son vendeur. La propriété est
   * vérifiée en base : un vendeur ne peut jamais toucher aux articles d'un
   * autre vendeur ni à ceux de la maison Pèrokadô.
   */
  async function saveVendorProduct(vendorId, input) {
    const db = await ensureReady();
    const vendor = await getVendorById(vendorId);
    if (!vendor) throw new BusinessError('Boutique introuvable.', 404);
    if (vendor.status === 'suspended') {
      throw new BusinessError('Votre boutique est suspendue : publication impossible.', 403, 'VENDOR_SUSPENDED');
    }

    const id = input.id || `mv-${slugify(input.name).slice(0, 48)}-${crypto.randomBytes(3).toString('hex')}`;
    const compareAt =
      input.compareAtPrice && Number(input.compareAtPrice) > Number(input.price)
        ? Number(input.compareAtPrice)
        : null;
    const slug = `${slugify(input.name)}-${id.slice(-6)}`;

    // Statut de modération : un article d'une boutique déjà validée est publié
    // immédiatement ; sinon il attend la validation de l'administration.
    const vendorStatus = vendor.status === 'active' ? 'approved' : 'pending';

    const existing = await db.query(`SELECT id, vendor_id FROM products WHERE id = $1`, [id]);
    if (existing.rows.length > 0) {
      if (existing.rows[0].vendor_id !== vendorId) {
        throw new BusinessError('Cet article ne fait pas partie de votre boutique.', 403, 'NOT_OWNER');
      }
      const { rows } = await db.query(
        `UPDATE products SET
          name = $2, category = $3, price = $4, compare_at_price = $5, stock = $6,
          short_description = $7, description = $8, specs = $9::jsonb, active = $10,
          slug = $11, updated_at = NOW()
         WHERE id = $1 RETURNING *`,
        [
          id,
          input.name,
          input.category,
          Number(input.price),
          compareAt,
          Number(input.stock),
          input.shortDescription || '',
          input.description || '',
          JSON.stringify(input.specs || []),
          input.active !== false,
          slug,
        ]
      );
      await logAudit(`vendor:${vendor.shopName}`, 'vendor.product.update', id, {
        price: Number(input.price),
        stock: Number(input.stock),
      });
      return withVendorInfo(mapProductRow(rows[0]), vendor);
    }

    const { rows } = await db.query(
      `INSERT INTO products (
        id, slug, name, category, price, compare_at_price, stock, badge, featured, active,
        short_description, description, specs, image_url, vendor_id, vendor_status
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,'Partenaire',FALSE,$8,$9,$10,$11::jsonb,'/images/products/placeholder.svg',$12,$13)
      RETURNING *`,
      [
        id,
        slug,
        input.name,
        input.category,
        Number(input.price),
        compareAt,
        Number(input.stock),
        input.active !== false,
        input.shortDescription || '',
        input.description || '',
        JSON.stringify(input.specs || []),
        vendorId,
        vendorStatus,
      ]
    );
    await logAudit(`vendor:${vendor.shopName}`, 'vendor.product.create', id, {
      name: input.name,
      price: Number(input.price),
      vendorStatus,
    });
    return withVendorInfo(mapProductRow(rows[0]), vendor);
  }

  async function deleteVendorProduct(vendorId, productId) {
    const db = await ensureReady();
    const { rows } = await db.query(`SELECT id, vendor_id FROM products WHERE id = $1`, [productId]);
    if (rows.length === 0) throw new BusinessError('Article introuvable.', 404);
    if (rows[0].vendor_id !== vendorId) {
      throw new BusinessError('Cet article ne fait pas partie de votre boutique.', 403, 'NOT_OWNER');
    }
    await db.query(`DELETE FROM products WHERE id = $1`, [productId]);
    await logAudit(`vendor:${vendorId}`, 'vendor.product.delete', productId, {});
    return { deleted: true };
  }

  /** Photo d'un article vendeur : mêmes garde-fous que la photo admin. */
  async function saveVendorProductPhoto(vendorId, productId, mimeType, buffer, slot = 1) {
    const db = await ensureReady();
    const { rows } = await db.query(`SELECT id, vendor_id FROM products WHERE id = $1`, [productId]);
    if (rows.length === 0) throw new BusinessError('Article introuvable.', 404);
    if (rows[0].vendor_id !== vendorId) {
      throw new BusinessError('Cet article ne fait pas partie de votre boutique.', 403, 'NOT_OWNER');
    }
    const saved = await saveProductPhoto(productId, mimeType, buffer, `vendor:${vendorId}`, slot);
    const owner = await getVendorById(vendorId);
    return withVendorInfo(saved, owner);
  }

  /** Administration : approuver ou retirer un article partenaire du site. */
  async function moderateVendorProduct(productId, vendorStatus, actor = 'admin') {
    const db = await ensureReady();
    const { rows } = await db.query(
      `UPDATE products SET vendor_status = $2, updated_at = NOW() WHERE id = $1 AND vendor_id IS NOT NULL RETURNING *`,
      [productId, vendorStatus]
    );
    if (rows.length === 0) throw new BusinessError('Article partenaire introuvable.', 404);
    await logAudit(actor, `vendor.product.${vendorStatus}`, productId, {});
    // RETURNING * n'inclut pas la jointure vendeur : on la rattache explicitement
    const owner = await getVendorById(rows[0].vendor_id);
    return withVendorInfo(mapProductRow(rows[0]), owner);
  }

  // ---------------------------------------------------------------------------
  // VITRINE PUBLIQUE DE LA MARKETPLACE
  // ---------------------------------------------------------------------------

  /** Articles des commerçants partenaires publiés sur le site. */
  async function listMarketplaceProducts({ category, city, limit = 200 } = {}) {
    const db = await ensureReady();
    const params = [];
    const clauses = [`p.vendor_id IS NOT NULL`, `p.active = TRUE`, PUBLIC_PRODUCT_CLAUSE];
    if (category && category !== 'all') {
      params.push(category);
      clauses.push(`p.category = $${params.length}`);
    }
    if (city && city !== 'all') {
      params.push(city);
      clauses.push(`LOWER(v.city) = LOWER($${params.length})`);
    }
    params.push(Math.min(Math.max(Number(limit) || 200, 1), 500));
    const { rows } = await db.query(
      `SELECT ${PRODUCT_VENDOR_COLUMNS}
       FROM products p ${PRODUCT_VENDOR_JOIN}
       WHERE ${clauses.join(' AND ')}
       ORDER BY p.created_at DESC
       LIMIT $${params.length}`,
      params
    );
    return rows.map(mapProductRow);
  }

  /** Boutiques partenaires actives (annuaire public de la Marketplace). */
  async function listMarketplaceVendors() {
    const db = await ensureReady();
    const { rows } = await db.query(
      `SELECT v.*,
        (SELECT COUNT(*)::int FROM products p
          WHERE p.vendor_id = v.id AND p.active = TRUE AND p.vendor_status = 'approved') AS products_live
       FROM vendors v
       WHERE v.status = 'active'
       ORDER BY products_live DESC, v.created_at ASC
       LIMIT 200`
    );
    return rows
      .filter((r) => Number(r.products_live) > 0)
      .map((r) =>
        mapVendorRow(r, {
          productsLive: Number(r.products_live),
          // Aucune donnée sensible en public
          phone: '',
          phoneNorm: '',
          email: '',
          payoutPhone: '',
        })
      );
  }

  /** Page boutique publique : profil + articles en ligne. */
  async function getVendorShop(slug) {
    const vendor = await getVendorBySlug(slug);
    if (!vendor || vendor.status !== 'active') return null;
    const products = await listMarketplaceProducts({ limit: 200 });
    return {
      vendor: {
        ...vendor,
        phone: '',
        phoneNorm: '',
        email: '',
        payoutPhone: '',
      },
      products: products.filter((p) => p.vendorId === vendor.id),
    };
  }

  // ---------------------------------------------------------------------------
  // ESPACE VENDEUR — commandes, gains et reversements
  // ---------------------------------------------------------------------------

  /** Commandes contenant au moins un article de cette boutique. */
  async function listVendorOrders(vendorId, { limit = 100 } = {}) {
    const db = await ensureReady();
    const { rows } = await db.query(
      `SELECT vp.*, o.status AS order_status, o.customer_name, o.customer_phone,
              o.city_zone_name, o.neighborhood, o.delivery_slot, o.payment_method,
              o.created_at AS order_created_at, o.total AS order_total
       FROM vendor_payouts vp
       JOIN orders o ON o.reference = vp.order_reference
       WHERE vp.vendor_id = $1
       ORDER BY vp.created_at DESC
       LIMIT $2`,
      [vendorId, Math.min(Math.max(Number(limit) || 100, 1), 300)]
    );

    // Regrouper par commande (une commande peut contenir plusieurs articles)
    const byRef = new Map();
    for (const r of rows) {
      const entry =
        byRef.get(r.order_reference) ||
        byRef.set(r.order_reference, {
          reference: r.order_reference,
          status: r.order_status,
          customerName: r.customer_name,
          customerPhone: r.customer_phone,
          zone: r.city_zone_name,
          neighborhood: r.neighborhood,
          deliverySlot: r.delivery_slot,
          paymentMethod: r.payment_method,
          createdAt: r.order_created_at,
          orderTotal: Number(r.order_total),
          lines: [],
          grossAmount: 0,
          commissionAmount: 0,
          vendorAmount: 0,
        }).get(r.order_reference);
      entry.lines.push({
        productId: r.product_id,
        productName: r.product_name,
        quantity: Number(r.quantity),
        grossAmount: Number(r.gross_amount),
        commissionAmount: Number(r.commission_amount),
        vendorAmount: Number(r.vendor_amount),
        payoutStatus: r.status,
      });
      entry.grossAmount += Number(r.gross_amount);
      entry.commissionAmount += Number(r.commission_amount);
      entry.vendorAmount += Number(r.vendor_amount);
    }
    return Array.from(byRef.values());
  }

  /** Tableau de bord vendeur : articles, ventes, commission, solde à recevoir. */
  async function getVendorStats(vendorId) {
    const db = await ensureReady();
    const vendor = await getVendorById(vendorId);
    if (!vendor) throw new BusinessError('Boutique introuvable.', 404);

    const [prodRes, payoutRes] = await Promise.all([
      db.query(
        `SELECT
          COUNT(*)::int AS total,
          COUNT(*) FILTER (WHERE active = TRUE AND vendor_status = 'approved')::int AS live,
          COUNT(*) FILTER (WHERE active = TRUE AND stock = 0)::int AS out_of_stock,
          COUNT(*) FILTER (WHERE vendor_status <> 'approved')::int AS pending
         FROM products WHERE vendor_id = $1`,
        [vendorId]
      ),
      db.query(
        `SELECT
          COALESCE(SUM(gross_amount),0)::bigint AS gross,
          COALESCE(SUM(commission_amount),0)::bigint AS commission,
          COALESCE(SUM(vendor_amount),0)::bigint AS earned,
          COALESCE(SUM(vendor_amount) FILTER (WHERE status = 'paid'),0)::bigint AS paid,
          COALESCE(SUM(vendor_amount) FILTER (WHERE status = 'due'),0)::bigint AS due,
          COALESCE(SUM(vendor_amount) FILTER (WHERE status = 'pending'),0)::bigint AS pending_amount,
          COUNT(DISTINCT order_reference) FILTER (WHERE status <> 'cancelled')::int AS orders_count,
          COALESCE(SUM(quantity) FILTER (WHERE status <> 'cancelled'),0)::int AS units_sold
         FROM vendor_payouts WHERE vendor_id = $1`,
        [vendorId]
      ),
    ]);

    const p = prodRes.rows[0] || {};
    const s = payoutRes.rows[0] || {};
    return {
      vendor,
      products: {
        total: Number(p.total || 0),
        live: Number(p.live || 0),
        outOfStock: Number(p.out_of_stock || 0),
        pendingModeration: Number(p.pending || 0),
      },
      sales: {
        ordersCount: Number(s.orders_count || 0),
        unitsSold: Number(s.units_sold || 0),
        grossAmount: Number(s.gross || 0),
        commissionAmount: Number(s.commission || 0),
        earnedAmount: Number(s.earned || 0),
        paidAmount: Number(s.paid || 0),
        dueAmount: Number(s.due || 0),
        pendingAmount: Number(s.pending_amount || 0),
        balanceToReceive: Number(s.due || 0) + Number(s.pending_amount || 0),
      },
    };
  }

  /** Journal détaillé des reversements d'une boutique. */
  async function listVendorPayouts(vendorId, { status, limit = 200 } = {}) {
    const db = await ensureReady();
    const params = [vendorId];
    let where = `WHERE vp.vendor_id = $1`;
    if (status && status !== 'all') {
      params.push(status);
      where += ` AND vp.status = $${params.length}`;
    }
    params.push(Math.min(Math.max(Number(limit) || 200, 1), 500));
    const { rows } = await db.query(
      `SELECT vp.*, o.status AS order_status, o.customer_name, o.customer_phone
       FROM vendor_payouts vp
       LEFT JOIN orders o ON o.reference = vp.order_reference
       ${where}
       ORDER BY vp.created_at DESC
       LIMIT $${params.length}`,
      params
    );
    return rows.map(mapPayoutRow);
  }

  /** Administration : tous les reversements, filtrables. */
  async function listAllPayouts({ status, vendorId, limit = 300 } = {}) {
    const db = await ensureReady();
    const params = [];
    const clauses = [];
    if (status && status !== 'all') {
      params.push(status);
      clauses.push(`vp.status = $${params.length}`);
    }
    if (vendorId) {
      params.push(vendorId);
      clauses.push(`vp.vendor_id = $${params.length}`);
    }
    params.push(Math.min(Math.max(Number(limit) || 300, 1), 1000));
    const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
    const { rows } = await db.query(
      `SELECT vp.*, v.shop_name AS vendor_shop_name, o.status AS order_status,
              o.customer_name, o.customer_phone
       FROM vendor_payouts vp
       JOIN vendors v ON v.id = vp.vendor_id
       LEFT JOIN orders o ON o.reference = vp.order_reference
       ${whereSql}
       ORDER BY vp.created_at DESC
       LIMIT $${params.length}`,
      params
    );
    return rows.map(mapPayoutRow);
  }

  /** Administration : marquer un reversement comme payé au vendeur (Wave). */
  async function setPayoutStatus(payoutId, status, actor = 'admin') {
    const db = await ensureReady();
    const { rows } = await db.query(
      `UPDATE vendor_payouts SET status = $2, paid_at = ${status === 'paid' ? 'NOW()' : 'NULL'}
       WHERE id = $1 RETURNING *`,
      [Number(payoutId), status]
    );
    if (rows.length === 0) throw new BusinessError('Reversement introuvable.', 404);
    await logAudit(actor, `vendor.payout.${status}`, String(payoutId), {
      vendorId: rows[0].vendor_id,
      vendorAmount: Number(rows[0].vendor_amount),
    });
    return mapPayoutRow(rows[0]);
  }

  /**
   * Administration : marquer d'un coup tous les reversements exigibles d'une
   * boutique comme payés (règlement Wave groupé).
   */
  async function settleVendorPayouts(vendorId, actor = 'admin') {
    const db = await ensureReady();
    const { rows } = await db.query(
      `UPDATE vendor_payouts SET status = 'paid', paid_at = NOW()
       WHERE vendor_id = $1 AND status = 'due' RETURNING id, vendor_amount`,
      [vendorId]
    );
    const total = rows.reduce((sum, r) => sum + Number(r.vendor_amount), 0);
    await logAudit(actor, 'vendor.payout.settle', vendorId, { count: rows.length, total });
    return { settled: rows.length, total };
  }

  /** Vue d'ensemble Marketplace pour la console d'administration. */
  async function getMarketplaceOverview() {
    const db = await ensureReady();
    const [vendorRes, productRes, payoutRes] = await Promise.all([
      db.query(
        `SELECT
          COUNT(*)::int AS total,
          COUNT(*) FILTER (WHERE status = 'active')::int AS active,
          COUNT(*) FILTER (WHERE status = 'pending')::int AS pending,
          COUNT(*) FILTER (WHERE status = 'suspended')::int AS suspended
         FROM vendors`
      ),
      db.query(
        `SELECT
          COUNT(*)::int AS total,
          COUNT(*) FILTER (WHERE active = TRUE AND vendor_status = 'approved')::int AS live,
          COUNT(*) FILTER (WHERE vendor_status <> 'approved')::int AS pending
         FROM products WHERE vendor_id IS NOT NULL`
      ),
      db.query(
        `SELECT
          COALESCE(SUM(gross_amount),0)::bigint AS gross,
          COALESCE(SUM(commission_amount),0)::bigint AS commission,
          COALESCE(SUM(vendor_amount),0)::bigint AS to_vendors,
          COALESCE(SUM(vendor_amount) FILTER (WHERE status = 'paid'),0)::bigint AS paid,
          COALESCE(SUM(vendor_amount) FILTER (WHERE status = 'due'),0)::bigint AS due,
          COALESCE(SUM(commission_amount) FILTER (WHERE status <> 'cancelled'),0)::bigint AS commission_earned
         FROM vendor_payouts`
      ),
    ]);
    const v = vendorRes.rows[0] || {};
    const p = productRes.rows[0] || {};
    const s = payoutRes.rows[0] || {};
    return {
      vendors: {
        total: Number(v.total || 0),
        active: Number(v.active || 0),
        pending: Number(v.pending || 0),
        suspended: Number(v.suspended || 0),
      },
      products: {
        total: Number(p.total || 0),
        live: Number(p.live || 0),
        pendingModeration: Number(p.pending || 0),
      },
      money: {
        grossAmount: Number(s.gross || 0),
        commissionAmount: Number(s.commission || 0),
        commissionEarned: Number(s.commission_earned || 0),
        toVendorsAmount: Number(s.to_vendors || 0),
        paidToVendors: Number(s.paid || 0),
        dueToVendors: Number(s.due || 0),
      },
    };
  }

  async function healthCheck() {
    const db = await ensureReady();
    await db.query('SELECT 1');
    return {
      ok: true,
      storage: {
        mode: db.mode,
        durable: db.durable,
      },
    };
  }

  async function close() {
    if (adapter?.close) await adapter.close();
  }

  return {
    ensureReady,
    healthCheck,
    getSettings,
    updateSettings,
    listPublicProducts,
    listAllProducts,
    upsertProduct,
    deleteProduct,
    saveProductPhoto,
    getProductPhoto,
    deleteProductPhoto,
    validatePromoCode,
    listPromoCodes,
    upsertPromoCode,
    deletePromoCode,
    placeOrder,
    listApprovedReviews,
    listReviewsForProduct,
    createReview,
    listAllReviews,
    moderateReview,
    saveCartAbandonment,
    listCartAbandonments,
    markCartAbandonment,
    trackOrder,
    listOrders,
    updateOrderStatus,
    attachWaveSession,
    confirmWaveWebhookPayment,
    getDashboardStats,
    listAgents,
    createAgent,
    findActiveAgentByCode,
    getAgentById,
    revokeAgent,
    // Marketplace — vendeurs partenaires
    registerVendor,
    authenticateVendor,
    getVendorById,
    getVendorBySlug,
    updateVendorProfile,
    changeVendorPassword,
    listVendors,
    setVendorStatus,
    listVendorProducts,
    saveVendorProduct,
    deleteVendorProduct,
    saveVendorProductPhoto,
    moderateVendorProduct,
    listMarketplaceProducts,
    listMarketplaceVendors,
    getVendorShop,
    listVendorOrders,
    getVendorStats,
    listVendorPayouts,
    listAllPayouts,
    setPayoutStatus,
    settleVendorPayouts,
    getMarketplaceOverview,
    close,
  };
}
