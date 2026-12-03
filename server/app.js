// ==============================================================================
// PÈRÔKADÔ — Application Express (API publique, Espace /admin & Protections)
// ==============================================================================
import express from 'express';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { ZodError } from 'zod';

import {
  CATEGORIES,
  DELIVERY_SLOTS,
  JEKO_CHECKOUT_METHODS,
  BRAND,
  getPaymentMethod,
  isValidIvorianPhone,
} from '../shared/catalog.js';
import { BusinessError, DatabaseUnavailableError } from './store.js';
import {
  clearSessionCookie,
  clearCustomerSessionCookie,
  detectSafeImageMime,
  getEffectiveAdminPassword,
  isAdminConfigured,
  parseCookies,
  serializeSessionCookie,
  serializeCustomerSessionCookie,
  signSessionToken,
  signCustomerSessionToken,
  timingSafeEqualStr,
  verifySessionToken,
  verifyCustomerSessionToken,
} from './security.js';
import {
  AdminLoginSchema,
  CreateAgentSchema,
  CreatePromoSchema,
  OrderStatusUpdateSchema,
  PlaceOrderSchema,
  ReviewSchema,
  ReviewModerationSchema,
  CartAbandonmentSchema,
  CartAbandonmentStatusSchema,
  ProductUpsertSchema,
  PromoValidateSchema,
  StoreSettingsUpdateSchema,
  TrackOrderSchema,
  // Marketplace — vendeurs partenaires
  MARKETPLACE_COMMISSION_BPS,
  VendorRegisterSchema,
  VendorLoginSchema,
  VendorProfileUpdateSchema,
  VendorPasswordSchema,
  VendorProductSchema,
  VendorStatusSchema,
  VendorProductModerationSchema,
  PayoutConditionsSchema,
  PhotoLabelsUpdateSchema,
  PayoutStatusSchema,
} from './validation.js';
import { verifyGoogleIdToken } from './google-auth.js';
import {
  createJekoPaymentRequest,
  dispatchOrderAlert,
  fetchJekoPaymentRequest,
  getPaymentIntegrationStatus,
  isJekoCheckoutEnabled,
  JEKO_PAYMENT_METHODS,
  verifyJekoWebhookSignature,
} from './automation.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');

// Origine publique canonique : un sitemap ne peut contenir que des URL
// absolues. PUBLIC_ORIGIN l'emporte (aperçus Vercel, préproduction), sinon le
// domaine de production — le même que SITE_URL côté boutique (src/lib/seo.js).
const SITE_ORIGIN = String(process.env.PUBLIC_ORIGIN || 'https://www.perokado.com').replace(/\/+$/, '');

function extractToken(req) {
  const auth = req.headers.authorization || '';
  if (auth.startsWith('Bearer ')) {
    const t = auth.slice(7).trim();
    if (t) return t;
  }
  const cookies = parseCookies(req.headers.cookie);
  return cookies.pkd_session || null;
}

function isSecureRequest(req, production) {
  if (production) return true;
  if (req.secure) return true;
  const proto = req.headers['x-forwarded-proto'];
  return typeof proto === 'string' && proto.split(',')[0].trim() === 'https';
}

// Vérifie que les requêtes mutantes proviennent bien de la même origine (anti-CSRF)
function enforceSameOrigin(req, res, next) {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') {
    return next();
  }
  const origin = req.headers.origin;
  if (!origin) return next(); // Requêtes non-navigateur ou same-origin sans en-tête Origin

  try {
    const originHost = new URL(origin).host.toLowerCase();
    const reqHost = String(req.headers['x-forwarded-host'] || req.headers.host || '')
      .split(',')[0]
      .trim()
      .toLowerCase();

    const allowedHosts = new Set();
    for (const rawUrl of [process.env.PUBLIC_ORIGIN, process.env.ADMIN_ORIGIN]) {
      const trimmed = (rawUrl || '').trim();
      if (!trimmed) continue;
      try {
        allowedHosts.add(new URL(trimmed).host.toLowerCase());
      } catch {
        // ignore invalid URL
      }
    }

    if (reqHost && (originHost === reqHost || allowedHosts.has(originHost))) {
      return next();
    }
    return res.status(403).json({
      error: 'Requête refusée : origine non autorisée (protection CSRF).',
    });
  } catch {
    return res.status(403).json({ error: 'En-tête Origin invalide.' });
  }
}

export function createApp({
  store,
  production = false,
  serveStatic = false,
  googleTokenVerifier = verifyGoogleIdToken,
} = {}) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  // En-têtes de sécurité HTTP (Helmet) — compatibles avec l'aperçu en direct (iframe cross-origin) et la production Vercel
  app.use(
    helmet({
      contentSecurityPolicy: production
        ? {
            directives: {
              defaultSrc: ["'self'"],
              scriptSrc: ["'self'"],
              styleSrc: ["'self'", "'unsafe-inline'"],
              imgSrc: ["'self'", 'data:', 'blob:'],
              fontSrc: ["'self'", 'data:'],
              connectSrc: ["'self'"],
              frameSrc: ["'self'"],
              mediaSrc: ["'self'"],
              objectSrc: ["'none'"],
              baseUri: ["'self'"],
              formAction: ["'self'"],
              frameAncestors: ["'self'", 'https://*.e2b.app', 'https://*.arena.ai'],
            },
          }
        : false,
      crossOriginEmbedderPolicy: false,
      crossOriginOpenerPolicy: false,
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      frameguard: false, // Géré par CSP frame-ancestors en prod et compatible Live Preview
    })
  );

  // Limiteurs de débit (anti-abus, anti-spam commandes, anti-force brute)
  const generalApiLimiter = rateLimit({
    windowMs: 60 * 1000,
    // Production : 180 requêtes/min/IP. Hors production la limite est large
    // pour que les suites de tests automatisées enchaînent sans être bridées.
    limit: production ? 180 : 2000,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { error: 'Trop de requêtes. Veuillez patienter quelques secondes.' },
  });

  const checkoutLimiter = rateLimit({
    windowMs: 10 * 60 * 1000,
    // En test/dev la limite est large : la suite automatisée enchaîne les commandes.
    limit: production ? 20 : 500,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { error: 'Trop de tentatives de commande rapprochées. Réessayez dans quelques minutes.' },
  });

  const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: {
      error: 'Trop de tentatives de connexion échouées. Accès bloqué temporairement pendant 15 minutes.',
    },
  });

  // Inscriptions à la Marketplace : assez permissif pour un commerçant qui
  // crée sa boutique (et pour les tests automatisés), mais borné contre le
  // spam de comptes. Les connexions vendeur partagent le limiteur strict.
  const vendorRegisterLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: production ? 25 : 500,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: {
      error: 'Trop d’inscriptions depuis cette connexion. Réessayez dans quelques minutes.',
    },
  });

  // Authentification Marketplace (inscription + connexion des commerçants) :
  // séparée du limiteur admin afin qu'un pic d'inscriptions ne verrouille pas
  // la console /gestion, tout en restant bornée contre la création de comptes
  // en masse et la force brute.
  const vendorAuthLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: production ? 60 : 500,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: {
      error:
        'Trop de tentatives d’inscription ou de connexion vendeur. Réessayez dans quelques minutes.',
    },
  });

  const customerAuthLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: production ? 20 : 500,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { error: 'Trop de tentatives de connexion Google. Réessayez dans quelques minutes.' },
  });

  const trackLimiter = rateLimit({
    windowMs: 5 * 60 * 1000,
    limit: 25,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { error: 'Trop de recherches de suivi. Réessayez dans quelques instants.' },
  });

  app.use('/api', generalApiLimiter);

  app.post(
    '/api/webhooks/jeko',
    express.raw({ type: 'application/json', limit: '128kb' }),
    async (req, res) => {
      if (!isJekoCheckoutEnabled() || !verifyJekoWebhookSignature(req.body, req.headers['jeko-signature'])) {
        return res.status(401).json({ error: 'Signature Webhook Jèko invalide.' });
      }
      if (String(req.headers['jeko-event'] || '') !== 'TRANSACTION_COMPLETED') {
        return res.json({ received: true, ignored: true });
      }
      try {
        const event = JSON.parse(req.body.toString('utf8'));
        const transactionDetails = event?.transactionDetails || {};
        if (
          event?.transactionType !== 'payment' ||
          event?.status !== 'success' ||
          event?.storeId !== String(process.env.JEKO_STORE_ID || '').trim() ||
          String(event?.amount?.currency || '').toUpperCase() !== 'XOF' ||
          !JEKO_PAYMENT_METHODS.includes(String(event?.paymentMethod || '').toLowerCase())
        ) {
          return res.json({ received: true, ignored: true });
        }
        const orderReference = String(transactionDetails.reference || '').trim();
        const requestId = String(transactionDetails.id || '').trim();
        const transactionId = String(event.id || '').trim();
        if (!orderReference || !requestId || !transactionId) {
          return res.status(400).json({ error: 'Données de transaction Jèko incomplètes.' });
        }
        const { order, newlyConfirmed } = await store.confirmJekoPayment({
          reference: orderReference,
          paymentRequestId: requestId,
          transactionId,
          amount: event.amount.amount,
          currency: event.amount.currency,
          paymentMethod: event.paymentMethod,
        });
        if (!order) return res.json({ received: true, ignored: true });
        if (newlyConfirmed) dispatchOrderAlert(order, 'payment.confirmed').catch(() => {});
        return res.json({ received: true, newlyConfirmed });
      } catch {
        return res.status(400).json({ error: 'Payload Webhook Jèko invalide.' });
      }
    }
  );

  app.use('/api', enforceSameOrigin);

  // Empêcher la mise en cache des données dynamiques ou sensibles d'API (sauf route photo dédiée)
  app.use('/api', (req, res, next) => {
    if (!req.path.endsWith('/photo')) {
      res.setHeader('Cache-Control', 'no-store');
    }
    next();
  });

  function photoSlot(req) {
    const slot = req.query.slot === undefined ? 1 : Number(req.query.slot);
    if (![1, 2, 3].includes(slot)) throw new BusinessError('Emplacement photo invalide.', 400);
    return slot;
  }

  // Upload binaire d'image produit (jusqu'à 4 Mo max)
  app.put(
    '/api/admin/products/:id/photo',
    express.raw({ type: ['image/jpeg', 'image/png', 'image/webp'], limit: '4mb' }),
    requireAuth('admin'),
    async (req, res, next) => {
      try {
        const buf = req.body;
        const detectedMime = detectSafeImageMime(buf);
        if (!detectedMime) {
          throw new BusinessError(
            'Format d’image non reconnu ou corrompu. Utilisez uniquement JPG, PNG ou WebP.',
            400,
            'INVALID_IMAGE'
          );
        }
        const product = await store.saveProductPhoto(
          req.params.id,
          detectedMime,
          buf,
          req.actorLabel,
          photoSlot(req)
        );
        res.json({ product });
      } catch (err) {
        next(err);
      }
    }
  );

  // Marketplace : un commerçant téléverse la photo de SON article (mêmes
  // garde-fous binaires que l'admin, propriété de la fiche vérifiée en base).
  app.put(
    '/api/vendor/products/:id/photo',
    express.raw({ type: ['image/jpeg', 'image/png', 'image/webp'], limit: '4mb' }),
    requireVendorAuth(),
    async (req, res, next) => {
      try {
        const buf = req.body;
        const detectedMime = detectSafeImageMime(buf);
        if (!detectedMime) {
          throw new BusinessError(
            'Format d’image non reconnu ou corrompu. Utilisez uniquement JPG, PNG ou WebP.',
            400,
            'INVALID_IMAGE'
          );
        }
        const product = await store.saveVendorProductPhoto(
          req.vendor.id,
          req.params.id,
          detectedMime,
          buf,
          photoSlot(req)
        );
        res.json({ product });
      } catch (err) {
        next(err);
      }
    }
  );

  // Parseur JSON borné à 256 Ko pour toutes les autres routes API
  app.use('/api', express.json({ limit: '256kb' }));

  // Middleware d'authentification Admin / Agent
  function requireAuth(requiredRole = 'any') {
    return async (req, res, next) => {
      try {
        if (!isAdminConfigured()) {
          return res.status(503).json({
            error:
              'Espace de gestion non configuré : ajoutez ADMIN_PASSWORD dans les variables d’environnement Vercel.',
            code: 'ADMIN_NOT_CONFIGURED',
          });
        }
        const token = extractToken(req);
        const session = verifySessionToken(token);
        if (!session) {
          return res.status(401).json({ error: 'Session expirée ou non authentifiée.' });
        }

        // Barrière stricte : une session de commerçant partenaire (Marketplace)
        // n'ouvre JAMAIS la console d'administration, même si son jeton est
        // valide. Son espace est /vendeur, avec ses propres routes.
        if (session.role === 'vendor') {
          return res.status(403).json({
            error: 'Accès réservé à l’équipe Pèrokadô. Utilisez votre Espace vendeur.',
            code: 'VENDOR_FORBIDDEN',
          });
        }

        // Si c'est un agent, vérifier en temps réel en base que son code n'a pas été révoqué
        if (session.role === 'agent') {
          const agentRow = await store.getAgentById(session.agentId);
          if (!agentRow || !agentRow.active) {
            res.setHeader('Set-Cookie', clearSessionCookie(isSecureRequest(req, production)));
            return res.status(401).json({
              error: 'Cet accès agent a été révoqué par l’administrateur.',
              code: 'AGENT_REVOKED',
            });
          }
          req.user = { role: 'agent', id: agentRow.id, name: agentRow.name };
          req.actorLabel = `agent:${agentRow.name}`;
        } else {
          req.user = { role: 'admin', id: 'admin', name: 'Administrateur' };
          req.actorLabel = 'admin';
        }

        if (requiredRole === 'admin' && req.user.role !== 'admin') {
          return res.status(403).json({
            error: 'Action réservée à l’administrateur principal.',
          });
        }
        next();
      } catch (err) {
        next(err);
      }
    };
  }

  /**
   * Authentification d'un commerçant partenaire (Espace vendeur /vendeur).
   * Le statut du compte est revérifié en base à chaque appel : une suspension
   * décidée par l'administration coupe l'accès immédiatement.
   */
  function requireVendorAuth() {
    return async (req, res, next) => {
      try {
        const token = extractToken(req);
        const session = verifySessionToken(token);
        if (!session || session.role !== 'vendor' || !session.vendorId) {
          return res.status(401).json({ error: 'Session vendeur expirée. Reconnectez-vous.' });
        }
        const vendor = await store.getVendorById(session.vendorId);
        if (!vendor) {
          return res.status(401).json({ error: 'Boutique introuvable. Reconnectez-vous.' });
        }
        if (vendor.status === 'suspended') {
          res.setHeader('Set-Cookie', clearSessionCookie(isSecureRequest(req, production)));
          return res.status(403).json({
            error: 'Votre boutique est suspendue. Contactez Pèrokadô sur WhatsApp.',
            code: 'VENDOR_SUSPENDED',
          });
        }
        req.vendor = vendor;
        req.actorLabel = `vendor:${vendor.shopName}`;
        next();
      } catch (err) {
        next(err);
      }
    };
  }

  // ---------------------------------------------------------------------------
  // AUTHENTIFICATION CLIENT GOOGLE (sessions isolées des accès staff/vendeur)
  // ---------------------------------------------------------------------------
  app.get('/api/customer/session', async (req, res, next) => {
    try {
      const customerToken = parseCookies(req.headers.cookie).pkd_customer;
      const session = verifyCustomerSessionToken(customerToken);
      if (!session) return res.json({ authenticated: false, customer: null });
      const customer = await store.getCustomerById(session.customerId);
      if (!customer) {
        res.setHeader('Set-Cookie', clearCustomerSessionCookie(isSecureRequest(req, production)));
        return res.json({ authenticated: false, customer: null });
      }
      return res.json({ authenticated: true, customer });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/auth/google', customerAuthLimiter, async (req, res, next) => {
    const googleClientId = String(process.env.GOOGLE_CLIENT_ID || '').trim();
    if (!googleClientId) {
      return res.status(503).json({ error: 'La connexion Google n’est pas encore configurée.', code: 'GOOGLE_AUTH_NOT_CONFIGURED' });
    }
    const credential = typeof req.body?.credential === 'string' ? req.body.credential : '';
    if (!credential || credential.length > 10000) {
      return res.status(400).json({ error: 'Identifiant Google manquant ou invalide.' });
    }
    let claims;
    try {
      claims = await googleTokenVerifier(credential, googleClientId);
    } catch {
      // Les erreurs de signature, d'audience, d'expiration ou de réseau ne
      // révèlent aucun détail sur la vérification côté serveur.
      return res.status(401).json({ error: 'La vérification Google a échoué. Réessayez.' });
    }
    if (!claims?.googleSub || !claims?.email || !claims?.fullName) {
      return res.status(401).json({ error: 'Le compte Google n’a pas fourni les informations vérifiées requises.' });
    }
    try {
      const customer = await store.upsertGoogleCustomer(claims);
      const token = signCustomerSessionToken(customer);
      res.setHeader('Set-Cookie', serializeCustomerSessionCookie(token, isSecureRequest(req, production)));
      return res.json({ authenticated: true, customer });
    } catch (err) {
      return next(err);
    }
  });

  app.post('/api/auth/logout', (req, res) => {
    res.setHeader('Set-Cookie', clearCustomerSessionCookie(isSecureRequest(req, production)));
    res.json({ authenticated: false });
  });

  // ---------------------------------------------------------------------------
  // ROUTES PUBLIQUES (/api/*)
  // ---------------------------------------------------------------------------

  app.get('/api/health', async (_req, res) => {
    try {
      const health = await store.healthCheck();
      res.json({
        ok: true,
        brand: BRAND.name,
        storage: health.storage,
        adminConfigured: isAdminConfigured(),
        // Commit réellement servi : permet à l'audit de production de vérifier
        // qu'il teste bien la version attendue (et non un build encore en cours).
        commit: String(process.env.VERCEL_GIT_COMMIT_SHA || ''),
      });
    } catch (err) {
      res.status(503).json({
        ok: false,
        brand: BRAND.name,
        storage: { mode: 'disconnected', durable: false },
        adminConfigured: isAdminConfigured(),
        error:
          err instanceof DatabaseUnavailableError
            ? err.message
            : 'Connexion à la base de données indisponible.',
      });
    }
  });

  app.get('/api/catalog', async (_req, res, next) => {
    try {
      const [products, settings, reviews] = await Promise.all([
        store.listPublicProducts(),
        store.getSettings(),
        store.listApprovedReviews().catch(() => []),
      ]);

      // Agrégat réel par produit : moyenne + nombre d'avis publiés.
      const reviewStats = {};
      for (const r of reviews) {
        const s = reviewStats[r.productId] || (reviewStats[r.productId] = { sum: 0, count: 0 });
        s.sum += r.rating;
        s.count += 1;
      }
      const enrichedProducts = products.map((p) => {
        const s = reviewStats[p.id];
        return {
          ...p,
          reviewCount: s ? s.count : 0,
          rating: s ? Math.round((s.sum / s.count) * 10) / 10 : null,
        };
      });

      // Toujours frais : un prix, un stock ou une photo modifié dans l'espace
      // /gestion doit être visible immédiatement sur la boutique. Aucun cache
      // navigateur ni CDN ; le service worker conserve son repli hors-ligne
      // explicite (cache.put dans API_CACHE, indépendant de cet en-tête).
      res.setHeader('Cache-Control', 'no-store, max-age=0');

      const publicBrand = { ...BRAND };
      delete publicBrand.defaultWavePhone;
      delete publicBrand.defaultWavePaymentUrl;
      const publicSettings = { ...settings };
      delete publicSettings.wavePhone;
      delete publicSettings.wavePaymentUrl;

      res.json({
        brand: publicBrand,
        categories: CATEGORIES,
        deliverySlots: DELIVERY_SLOTS,
        paymentMethods: isJekoCheckoutEnabled() ? JEKO_CHECKOUT_METHODS : [],
        settings: {
          ...publicSettings,
          checkoutProvider: 'jeko',
          jekoCheckoutEnabled: isJekoCheckoutEnabled(),
        },
        products: enrichedProducts,
        reviews: reviews.slice(0, 300),
      });
    } catch (err) {
      next(err);
    }
  });

  // Panier abandonné : le client laisse son numéro, on enregistre la relance.
  app.post('/api/cart-abandonment', checkoutLimiter, async (req, res, next) => {
    try {
      const payload = CartAbandonmentSchema.parse(req.body);
      const result = await store.saveCartAbandonment(payload);
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/admin/cart-abandonments', requireAuth('admin'), async (_req, res, next) => {
    try {
      const abandonments = await store.listCartAbandonments();
      res.json({ abandonments });
    } catch (err) {
      next(err);
    }
  });

  app.patch('/api/admin/cart-abandonments/:id', requireAuth('admin'), async (req, res, next) => {
    try {
      const status = CartAbandonmentStatusSchema.parse(req.body).status;
      const result = await store.markCartAbandonment(Number(req.params.id), status);
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  // Modération des avis (réservée au personnel)
  app.get('/api/admin/reviews', requireAuth('any'), async (_req, res, next) => {
    try {
      const reviews = await store.listAllReviews();
      res.json({ reviews });
    } catch (err) {
      next(err);
    }
  });

  app.patch('/api/admin/reviews/:id', requireAuth('any'), async (req, res, next) => {
    try {
      const status = ReviewModerationSchema.parse(req.body).status;
      const result = await store.moderateReview(Number(req.params.id), status);
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  // Avis publiés d'un produit (lecture publique)
  app.get('/api/reviews', async (req, res, next) => {
    try {
      const productId = String(req.query.productId || '').trim();
      const reviews = productId
        ? await store.listReviewsForProduct(productId)
        : [];
      res.json({ reviews });
    } catch (err) {
      next(err);
    }
  });

  // Dépôt d'un avis : modération obligatoire avant publication.
  app.post('/api/reviews', checkoutLimiter, async (req, res, next) => {
    try {
      const payload = ReviewSchema.parse(req.body);
      const result = await store.createReview(payload);
      res.status(201).json({
        ...result,
        message:
          'Merci ! Votre avis sera publié après vérification (généralement sous 24h ouvrées).',
      });
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/products/:id/photo', async (req, res, next) => {
    try {
      const photo = await store.getProductPhoto(req.params.id, photoSlot(req));
      if (!photo) {
        return res.redirect(302, '/images/products/placeholder.svg');
      }
      res.setHeader('Content-Type', photo.mimeType);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'public, max-age=86400, stale-while-revalidate=604800');
      res.send(photo.data);
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/promos/validate', async (req, res, next) => {
    try {
      const { code, subtotal, eligibleSubtotal } = PromoValidateSchema.parse(req.body);
      const promo = await store.validatePromoCode(code, subtotal, eligibleSubtotal);
      res.json({ promo });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/orders', checkoutLimiter, async (req, res, next) => {
    try {
      if (!isJekoCheckoutEnabled()) {
        throw new BusinessError(
          'Le paiement Jèko n’est pas encore activé. Aucune commande n’a été enregistrée; réessayez plus tard.',
          503,
          'JEKO_CHECKOUT_NOT_CONFIGURED'
        );
      }
      const payload = PlaceOrderSchema.parse(req.body);
      if (!JEKO_PAYMENT_METHODS.includes(payload.paymentMethod)) {
        throw new BusinessError('Choisissez une méthode de paiement proposée par Jèko.', 400, 'JEKO_PAYMENT_METHOD_UNSUPPORTED');
      }

      const customerSession = verifyCustomerSessionToken(parseCookies(req.headers.cookie).pkd_customer);
      const [result, settings] = await Promise.all([
        store.placeOrder(payload, { customerId: customerSession?.customerId || null }),
        store.getSettings(),
      ]);

      let checkoutUrl = null;
      const proto = isSecureRequest(req, production) ? 'https' : 'http';
      const reqHost = String(req.headers['x-forwarded-host'] || req.headers.host || 'localhost:3000')
        .split(',')[0]
        .trim();
      const origin = (process.env.PUBLIC_ORIGIN || `${proto}://${reqHost}`).replace(/\/+$/, '');

      {
        if (result.duplicate && result.order?.jekoRedirectUrl) {
          checkoutUrl = result.order.jekoRedirectUrl;
        } else {
          let jekoRequest;
          try {
            jekoRequest = await createJekoPaymentRequest({
              amount: result.order.total,
              reference: result.order.reference,
              trackingToken: result.order.trackingToken,
              paymentMethod: payload.paymentMethod,
              origin,
            });
          } catch (error) {
            console.error('[Jèko] Impossible de créer la demande de paiement:', String(error?.message || error).slice(0, 180));
            throw new BusinessError(
              'Impossible de préparer le paiement Jèko pour le moment. Votre commande n’est pas confirmée; réessayez sans effectuer un nouveau paiement.',
              502,
              'JEKO_PAYMENT_REQUEST_FAILED'
            );
          }
          if (jekoRequest.status !== 'pending') {
            throw new BusinessError('Jèko n’a pas créé une demande de paiement en attente. Réessayez ou contactez le service client.', 502, 'JEKO_PAYMENT_REQUEST_INVALID');
          }
          checkoutUrl = jekoRequest.redirectUrl;
          const updatedOrder = await store.attachJekoPaymentRequest(result.order.reference, {
            paymentRequestId: jekoRequest.paymentRequestId,
            redirectUrl: checkoutUrl,
          });
          if (!updatedOrder) throw new BusinessError('La demande Jèko est créée mais la commande n’a pas pu être mise à jour. Contactez le service client avant de réessayer.', 503, 'JEKO_ORDER_ATTACH_FAILED');
          result.order = updatedOrder;
        }
      }

      if (!result.duplicate) {
        dispatchOrderAlert(result.order, 'order.created').catch(() => {});
      }

      res.status(result.duplicate ? 200 : 201).json({
        order: result.order,
        duplicate: result.duplicate,
        whatsappNumber: settings.whatsappNumber,
        paymentProvider: 'jeko',
        paymentMethod: payload.paymentMethod,
        checkoutUrl,
        jekoCheckoutUrl: checkoutUrl,
      });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/orders/track', trackLimiter, async (req, res, next) => {
    try {
      const { reference, phone, token } = TrackOrderSchema.parse(req.body);
      let order = await store.trackOrder({ reference, phone, token });
      if (!order) {
        return res.status(404).json({
          error:
            'Aucune commande trouvée pour ces informations. Vérifiez votre référence ou scannez votre Code QR.',
        });
      }

      // Réconciliation Jèko en complément du webhook (dont les retries sont courts).
      if (
        order.status === 'pending' &&
        order.jekoPaymentRequestId &&
        isJekoCheckoutEnabled() &&
        await store.claimJekoReconciliation(order.reference)
      ) {
        const livePayment = await fetchJekoPaymentRequest(order.jekoPaymentRequestId).catch(() => null);
        const transaction = livePayment?.transaction;
        if (
          livePayment?.status === 'success' &&
          transaction?.status === 'success' &&
          transaction?.id &&
          livePayment?.reference === order.reference &&
          livePayment?.storeId === String(process.env.JEKO_STORE_ID || '').trim()
        ) {
          const { order: fullConfirmed, newlyConfirmed } = await store.confirmJekoPayment({
            reference: livePayment.reference,
            paymentRequestId: livePayment.id,
            transactionId: transaction.id,
            amount: transaction.amount?.amount,
            currency: transaction.amount?.currency,
            paymentMethod: livePayment.paymentMethod,
            actor: 'jeko-live-reconcile',
          });
          if (fullConfirmed && newlyConfirmed) dispatchOrderAlert(fullConfirmed, 'payment.confirmed').catch(() => {});
          const refreshed = await store.trackOrder({ reference, phone, token });
          if (refreshed) order = refreshed;
        }
      }


      res.json({ order });
    } catch (err) {
      next(err);
    }
  });

  // ---------------------------------------------------------------------------
  // AUTHENTIFICATION & ESPACE DE GESTION (/api/admin/*)
  // ---------------------------------------------------------------------------

  app.get('/api/admin/session', async (req, res) => {
    const configured = isAdminConfigured();
    let storage = { mode: 'unknown', durable: false };
    try {
      const h = await store.healthCheck();
      storage = h.storage;
    } catch {
      storage = { mode: 'disconnected', durable: false };
    }

    if (!configured) {
      return res.json({
        authenticated: false,
        configured: false,
        storage,
      });
    }

    const token = extractToken(req);
    const session = verifySessionToken(token);
    if (!session) {
      return res.json({
        authenticated: false,
        configured: true,
        demoHint: null,
        storage,
      });
    }

    if (session.role === 'agent') {
      try {
        const agent = await store.getAgentById(session.agentId);
        if (!agent || !agent.active) {
          return res.json({ authenticated: false, configured: true, storage });
        }
        return res.json({
          authenticated: true,
          configured: true,
          user: { role: 'agent', id: agent.id, name: agent.name },
          storage,
        });
      } catch {
        return res.json({ authenticated: false, configured: true, storage });
      }
    }

    return res.json({
      authenticated: true,
      configured: true,
      user: { role: 'admin', id: 'admin', name: 'Administrateur' },
      storage,
    });
  });

  app.post('/api/admin/login', loginLimiter, async (req, res, next) => {
    try {
      if (!isAdminConfigured()) {
        return res.status(503).json({
          error:
            'ADMIN_PASSWORD non configuré sur le serveur. Ajoutez cette variable dans Vercel.',
        });
      }
      const { credential } = AdminLoginSchema.parse(req.body);
      const adminPw = getEffectiveAdminPassword();

      let userPayload = null;
      if (adminPw && timingSafeEqualStr(credential, adminPw)) {
        userPayload = { role: 'admin', agentId: null, name: 'Administrateur' };
      } else if (credential.toUpperCase().startsWith('PKD-')) {
        const agent = await store.findActiveAgentByCode(credential);
        if (agent) {
          userPayload = { role: 'agent', agentId: agent.id, name: agent.name };
        }
      }

      if (!userPayload) {
        return res.status(401).json({
          error: 'Mot de passe administrateur ou code agent incorrect.',
        });
      }

      const token = signSessionToken(userPayload);
      res.setHeader('Set-Cookie', serializeSessionCookie(token, isSecureRequest(req, production)));
      res.json({
        authenticated: true,
        token,
        user: {
          role: userPayload.role,
          id: userPayload.agentId || 'admin',
          name: userPayload.name,
        },
      });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/admin/logout', (req, res) => {
    res.setHeader('Set-Cookie', clearSessionCookie(isSecureRequest(req, production)));
    res.json({ ok: true });
  });

  app.get('/api/admin/overview', requireAuth('any'), async (req, res, next) => {
    try {
      const [stats, orders, products, settings] = await Promise.all([
        store.getDashboardStats(),
        store.listOrders({ limit: 200 }),
        store.listAllProducts(),
        store.getSettings(),
      ]);

      let promos = [];
      let agents = [];
      if (req.user.role === 'admin') {
        [promos, agents] = await Promise.all([store.listPromoCodes(), store.listAgents()]);
      }

      const proto = isSecureRequest(req, production) ? 'https' : 'http';
      const reqHost = String(req.headers['x-forwarded-host'] || req.headers.host || '')
        .split(',')[0]
        .trim();
      const origin = (process.env.PUBLIC_ORIGIN || (reqHost ? `${proto}://${reqHost}` : '')).replace(
        /\/+$/,
        ''
      );

      res.json({
        user: req.user,
        stats,
        orders,
        products,
        settings,
        promos,
        agents,
        paymentIntegration: getPaymentIntegrationStatus(origin),
      });
    } catch (err) {
      next(err);
    }
  });

  app.patch('/api/admin/orders/:reference/status', requireAuth('any'), async (req, res, next) => {
    try {
      const { status } = OrderStatusUpdateSchema.parse(req.body);
      const order = await store.updateOrderStatus(req.params.reference, status, req.actorLabel);
      res.json({ order });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/admin/products', requireAuth('admin'), async (req, res, next) => {
    try {
      const input = ProductUpsertSchema.parse(req.body);
      const product = await store.upsertProduct(input, req.actorLabel);
      res.status(201).json({ product });
    } catch (err) {
      next(err);
    }
  });

  // Libellés des trois vues (coloris) sans renvoyer toute la fiche produit :
  // utilisé par l'outil d'intégration par lot comme par la console admin.
  app.patch('/api/admin/products/:id/photo-labels', requireAuth('admin'), async (req, res, next) => {
    try {
      const input = PhotoLabelsUpdateSchema.parse(req.body);
      const product = await store.setProductPhotoLabels(
        req.params.id,
        input.photoLabels,
        req.actorLabel
      );
      res.json({ product });
    } catch (err) {
      next(err);
    }
  });

  app.put('/api/admin/products/:id', requireAuth('admin'), async (req, res, next) => {
    try {
      const input = ProductUpsertSchema.parse({ ...req.body, id: req.params.id });
      const product = await store.upsertProduct(input, req.actorLabel);
      res.json({ product });
    } catch (err) {
      next(err);
    }
  });

  app.delete('/api/admin/products/:id', requireAuth('admin'), async (req, res, next) => {
    try {
      await store.deleteProduct(req.params.id, req.actorLabel);
      res.json({ deleted: true });
    } catch (err) {
      next(err);
    }
  });

  app.delete('/api/admin/products/:id/photo', requireAuth('admin'), async (req, res, next) => {
    try {
      const product = await store.deleteProductPhoto(req.params.id, req.actorLabel, photoSlot(req));
      res.json({ product });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/admin/promos', requireAuth('admin'), async (req, res, next) => {
    try {
      const input = CreatePromoSchema.parse(req.body);
      const promos = await store.upsertPromoCode(input, req.actorLabel);
      res.status(201).json({ promos });
    } catch (err) {
      next(err);
    }
  });

  app.delete('/api/admin/promos/:code', requireAuth('admin'), async (req, res, next) => {
    try {
      const promos = await store.deletePromoCode(req.params.code, req.actorLabel);
      res.json({ promos });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/admin/agents', requireAuth('admin'), async (req, res, next) => {
    try {
      const input = CreateAgentSchema.parse(req.body);
      const created = await store.createAgent(input, req.actorLabel);
      const agents = await store.listAgents();
      res.status(201).json({ created, agents });
    } catch (err) {
      next(err);
    }
  });

  app.delete('/api/admin/agents/:id', requireAuth('admin'), async (req, res, next) => {
    try {
      const agents = await store.revokeAgent(req.params.id, req.actorLabel);
      res.json({ agents });
    } catch (err) {
      next(err);
    }
  });

  app.put('/api/admin/settings', requireAuth('admin'), async (req, res, next) => {
    try {
      const input = StoreSettingsUpdateSchema.parse(req.body);
      const settings = await store.updateSettings(input, req.actorLabel);
      res.json({ settings });
    } catch (err) {
      next(err);
    }
  });

  // ===========================================================================
  // MARKETPLACE — Vitrine publique (articles & boutiques des commerçants)
  // ===========================================================================

  app.get('/api/marketplace', async (req, res, next) => {
    try {
      const settings = await store.getSettings();
      const enabled = settings.marketplaceEnabled !== false;
      const [products, vendors] = enabled
        ? await Promise.all([
            store.listMarketplaceProducts({
              category: String(req.query.category || 'all'),
              city: String(req.query.city || 'all'),
            }),
            store.listMarketplaceVendors(),
          ])
        : [[], []];

      // Aucune mise en cache : un article partenaire publié ou retiré doit
      // apparaître/disparaître immédiatement sur la vitrine.
      res.setHeader('Cache-Control', 'no-store, max-age=0');
      res.json({
        enabled,
        commissionPercent: Math.round((settings.marketplaceCommissionBps / 100) * 100) / 100,
        commissionBps: settings.marketplaceCommissionBps,
        categories: CATEGORIES,
        cities: Array.from(new Set(vendors.map((v) => v.city).filter(Boolean))).sort(),
        vendors,
        products,
        counts: { vendors: vendors.length, products: products.length },
      });
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/marketplace/boutiques', async (_req, res, next) => {
    try {
      const vendors = await store.listMarketplaceVendors();
      res.setHeader('Cache-Control', 'no-store, max-age=0');
      res.json({ vendors });
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/marketplace/boutiques/:slug', async (req, res, next) => {
    try {
      const shop = await store.getVendorShop(req.params.slug);
      if (!shop) {
        return res.status(404).json({ error: 'Boutique introuvable ou indisponible.' });
      }
      res.setHeader('Cache-Control', 'no-store, max-age=0');
      res.json(shop);
    } catch (err) {
      next(err);
    }
  });

  // ---------------------------------------------------------------------------
  // SITEMAPS DYNAMIQUES. Le /sitemap.xml statique généré au build ne connaît que
  // les fiches présentes dans le code : un article créé dans /gestion, ou publié
  // par un commerçant partenaire, n'y apparaît jamais et reste donc invisible
  // pour Google. Ces routes reconstruisent la liste complète depuis la base en
  // ligne ; robots.txt les référence à côté du sitemap statique.
  // ---------------------------------------------------------------------------
  const VILLE_SLUGS = [
    'daloa', 'issia', 'vavoua', 'zoukougbeu', 'bouafle', 'sinfra', 'gagnoa', 'soubre',
  ];

  function escapeXml(value) {
    return String(value ?? '').replace(/[<>&'"]/g, (c) => (
      { '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' }[c]
    ));
  }

  function sitemapXml(entries, defaultLastmod) {
    const body = entries
      .map((e) => [
        '  <url>',
        `    <loc>${escapeXml(e.loc)}</loc>`,
        `    <lastmod>${escapeXml(e.lastmod || defaultLastmod)}</lastmod>`,
        `    <changefreq>${e.changefreq || 'weekly'}</changefreq>`,
        `    <priority>${e.priority || '0.7'}</priority>`,
        '  </url>',
      ].join('\n'))
      .join('\n');
    return (
      '<?xml version="1.0" encoding="UTF-8"?>\n' +
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
      body +
      '\n</urlset>\n'
    );
  }

  function sendSitemap(res, entries, defaultLastmod) {
    // Dédoublonnage : une fiche partenaire peut apparaître dans deux listes.
    const seen = new Set();
    const unique = entries.filter((e) => (seen.has(e.loc) ? false : (seen.add(e.loc), true)));
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=3600, stale-while-revalidate=86400');
    res.send(sitemapXml(unique, defaultLastmod));
  }

  async function marketplaceSitemapEntries() {
    const settings = await store.getSettings().catch(() => ({}));
    if (settings?.marketplaceEnabled === false) return [];
    const [vendors, partnerProducts] = await Promise.all([
      store.listMarketplaceVendors().catch(() => []),
      store.listMarketplaceProducts({ limit: 500 }).catch(() => []),
    ]);
    return [
      ...vendors
        .filter((v) => v?.slug)
        .map((v) => ({
          loc: `${SITE_ORIGIN}/boutique/${encodeURIComponent(v.slug)}`,
          changefreq: 'daily',
          priority: '0.7',
        })),
      ...partnerProducts
        .filter((p) => p?.slug)
        .map((p) => ({
          loc: `${SITE_ORIGIN}/produit/${encodeURIComponent(p.slug)}`,
          lastmod: p.updatedAt ? String(p.updatedAt).slice(0, 10) : '',
          changefreq: 'daily',
          priority: '0.8',
        })),
    ];
  }

  // Sitemap Marketplace : vitrine + boutiques + fiches des commerçants
  // partenaires. Deux adresses pour le même fichier : l'URL lisible (réécrite
  // par Vercel) et l'alias sous /api, garanti par la réécriture déjà éprouvée
  // de toutes les routes d'API — c'est cet alias que robots.txt référence.
  app.get(['/sitemap-marketplace.xml', '/api/sitemap-marketplace.xml'], async (_req, res, next) => {
    try {
      sendSitemap(
        res,
        [
          { loc: `${SITE_ORIGIN}/marketplace`, changefreq: 'daily', priority: '0.9' },
          ...(await marketplaceSitemapEntries()),
        ],
        new Date().toISOString().slice(0, 10)
      );
    } catch (err) {
      next(err);
    }
  });

  // Sitemap COMPLET en ligne : accueil, rayons, villes, Marketplace, boutiques
  // partenaires et TOUTES les fiches publiques — y compris celles créées dans
  // /gestion après le dernier build, que le sitemap statique ne peut pas
  // connaître.
  app.get('/api/sitemap.xml', async (_req, res, next) => {
    try {
      const today = new Date().toISOString().slice(0, 10);
      const [products, marketplaceEntries] = await Promise.all([
        store.listPublicProducts().catch(() => []),
        marketplaceSitemapEntries(),
      ]);
      sendSitemap(
        res,
        [
          { loc: `${SITE_ORIGIN}/`, changefreq: 'daily', priority: '1.0' },
          { loc: `${SITE_ORIGIN}/paiement.html`, changefreq: 'monthly', priority: '0.7' },
          ...CATEGORIES.filter((c) => c.id !== 'all').map((c) => ({
            loc: `${SITE_ORIGIN}/rayon/${encodeURIComponent(c.id)}`,
            changefreq: 'daily',
            priority: '0.8',
          })),
          ...VILLE_SLUGS.map((slug) => ({
            loc: `${SITE_ORIGIN}/ville/${slug}`,
            changefreq: 'weekly',
            priority: '0.7',
          })),
          { loc: `${SITE_ORIGIN}/marketplace`, changefreq: 'daily', priority: '0.9' },
          ...marketplaceEntries,
          ...products
            .filter((p) => p?.slug)
            .map((p) => ({
              loc: `${SITE_ORIGIN}/produit/${encodeURIComponent(p.slug)}`,
              lastmod: p.updatedAt ? String(p.updatedAt).slice(0, 10) : today,
              changefreq: 'daily',
              priority: p.vendorId ? '0.8' : '0.9',
            })),
        ],
        today
      );
    } catch (err) {
      next(err);
    }
  });

  // ===========================================================================
  // ESPACE VENDEUR (/vendeur) — inscription, connexion, gestion autonome
  // ===========================================================================

  app.post('/api/vendor/register', vendorAuthLimiter, async (req, res, next) => {
    try {
      const payload = VendorRegisterSchema.parse(req.body);
      const { vendor, status } = await store.registerVendor(payload);

      // Connexion immédiate : le commerçant arrive directement dans son espace.
      const token = signSessionToken({
        role: 'vendor',
        vendorId: vendor.id,
        name: vendor.shopName,
      });
      res.setHeader('Set-Cookie', serializeSessionCookie(token, isSecureRequest(req, production)));
      res.status(201).json({
        registered: true,
        token,
        vendor,
        pendingApproval: status !== 'active',
        message:
          status === 'active'
            ? 'Bienvenue ! Votre boutique est active : publiez vos articles, ils sont en ligne immédiatement.'
            : 'Votre boutique est créée. L’équipe Pèrokadô la valide sous 24 h ; vous pouvez déjà préparer vos articles.',
      });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/vendor/login', vendorAuthLimiter, async (req, res, next) => {
    try {
      const { phone, password } = VendorLoginSchema.parse(req.body);
      const vendor = await store.authenticateVendor(phone, password);
      if (!vendor) {
        return res.status(401).json({
          error: 'Numéro de téléphone ou mot de passe incorrect.',
          code: 'BAD_CREDENTIALS',
        });
      }
      const token = signSessionToken({
        role: 'vendor',
        vendorId: vendor.id,
        name: vendor.shopName,
      });
      res.setHeader('Set-Cookie', serializeSessionCookie(token, isSecureRequest(req, production)));
      res.json({ authenticated: true, token, vendor });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/vendor/logout', (req, res) => {
    res.setHeader('Set-Cookie', clearSessionCookie(isSecureRequest(req, production)));
    res.json({ ok: true });
  });

  app.get('/api/vendor/session', async (req, res) => {
    const token = extractToken(req);
    const session = verifySessionToken(token);
    if (!session || session.role !== 'vendor' || !session.vendorId) {
      return res.json({ authenticated: false });
    }
    try {
      const vendor = await store.getVendorById(session.vendorId);
      if (!vendor) return res.json({ authenticated: false });
      return res.json({ authenticated: true, vendor });
    } catch {
      return res.json({ authenticated: false });
    }
  });

  app.get('/api/vendor/stats', requireVendorAuth(), async (req, res, next) => {
    try {
      const [stats, settings] = await Promise.all([
        store.getVendorStats(req.vendor.id),
        store.getSettings(),
      ]);
      res.json({ ...stats, marketplaceCommissionBps: settings.marketplaceCommissionBps });
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/vendor/profile', requireVendorAuth(), async (req, res) => {
    res.json({ vendor: req.vendor });
  });

  app.put('/api/vendor/profile', requireVendorAuth(), async (req, res, next) => {
    try {
      const payload = VendorProfileUpdateSchema.parse(req.body);
      const vendor = await store.updateVendorProfile(req.vendor.id, payload);
      res.json({ vendor });
    } catch (err) {
      next(err);
    }
  });

  app.put('/api/vendor/password', requireVendorAuth(), async (req, res, next) => {
    try {
      const { currentPassword, newPassword } = VendorPasswordSchema.parse(req.body);
      await store.changeVendorPassword(req.vendor.id, currentPassword, newPassword);
      res.json({ updated: true });
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/vendor/products', requireVendorAuth(), async (req, res, next) => {
    try {
      const products = await store.listVendorProducts(req.vendor.id);
      res.json({ products });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/vendor/products', requireVendorAuth(), async (req, res, next) => {
    try {
      const payload = VendorProductSchema.parse(req.body);
      const product = await store.saveVendorProduct(req.vendor.id, { ...payload, id: undefined });
      res.status(201).json({ product });
    } catch (err) {
      next(err);
    }
  });

  app.put('/api/vendor/products/:id', requireVendorAuth(), async (req, res, next) => {
    try {
      const payload = VendorProductSchema.parse({ ...req.body, id: req.params.id });
      const product = await store.saveVendorProduct(req.vendor.id, payload);
      res.json({ product });
    } catch (err) {
      next(err);
    }
  });

  app.delete('/api/vendor/products/:id', requireVendorAuth(), async (req, res, next) => {
    try {
      await store.deleteVendorProduct(req.vendor.id, req.params.id);
      res.json({ deleted: true });
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/vendor/orders', requireVendorAuth(), async (req, res, next) => {
    try {
      const orders = await store.listVendorOrders(req.vendor.id);
      res.json({ orders });
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/vendor/payouts', requireVendorAuth(), async (req, res, next) => {
    try {
      const payouts = await store.listVendorPayouts(req.vendor.id, {
        status: String(req.query.status || 'all'),
      });
      const stats = await store.getVendorStats(req.vendor.id);
      res.json({ payouts, sales: stats.sales, commissionBps: req.vendor.commissionBps });
    } catch (err) {
      next(err);
    }
  });

  // ===========================================================================
  // ADMINISTRATION DE LA MARKETPLACE (validation boutiques, modération, paie)
  // ===========================================================================

  app.get('/api/admin/marketplace', requireAuth('any'), async (_req, res, next) => {
    try {
      const [overview, vendors, payouts, allProducts] = await Promise.all([
        store.getMarketplaceOverview(),
        store.listVendors(),
        store.listAllPayouts({ limit: 300 }),
        store.listAllProducts(),
      ]);
      // Articles des partenaires uniquement (modération : approuver / retirer)
      const vendorProducts = allProducts
        .filter((p) => p.vendorId)
        .sort((a, b) => {
          const rank = (p) => (p.vendorStatus !== 'approved' ? 0 : p.active ? 1 : 2);
          return rank(a) - rank(b);
        });
      res.json({ overview, vendors, payouts, vendorProducts });
    } catch (err) {
      next(err);
    }
  });

  app.patch('/api/admin/vendors/:id', requireAuth('admin'), async (req, res, next) => {
    try {
      const { status, commissionPercent } = VendorStatusSchema.parse(req.body);
      const vendor = await store.setVendorStatus(
        req.params.id,
        {
          status,
          commissionBps:
            commissionPercent == null ? null : Math.round(Number(commissionPercent) * 100),
        },
        req.actorLabel
      );
      res.json({ vendor });
    } catch (err) {
      next(err);
    }
  });

  app.patch('/api/admin/vendor-products/:id', requireAuth('admin'), async (req, res, next) => {
    try {
      const { vendorStatus } = VendorProductModerationSchema.parse(req.body);
      const product = await store.moderateVendorProduct(req.params.id, vendorStatus, req.actorLabel);
      res.json({ product });
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/admin/payouts', requireAuth('any'), async (req, res, next) => {
    try {
      const payouts = await store.listAllPayouts({
        status: String(req.query.status || 'all'),
        vendorId: req.query.vendorId ? String(req.query.vendorId) : undefined,
      });
      res.json({ payouts });
    } catch (err) {
      next(err);
    }
  });

  app.patch('/api/admin/payouts/:id', requireAuth('admin'), async (req, res, next) => {
    try {
      const { status } = PayoutStatusSchema.parse(req.body);
      const payout = await store.setPayoutStatus(req.params.id, status, req.actorLabel);
      res.json({ payout });
    } catch (err) {
      next(err);
    }
  });

  // Validation d'un reversement : l'administration consigne les deux conditions
  // (paiement client Jèko reçu par Pèrokadô, colis du partenaire reçu). Quand
  // les deux sont réunies, le reversement passe en « due » et peut
  // être envoyé sur le numéro Wave du commerçant. Réservé à l'administration :
  // rien de tout cela n'apparaît sur les pages du site marchand.
  app.patch('/api/admin/payouts/:id/conditions', requireAuth('admin'), async (req, res, next) => {
    try {
      const conditions = PayoutConditionsSchema.parse(req.body);
      const payout = await store.setPayoutConditions(req.params.id, conditions, req.actorLabel);
      res.json({ payout });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/admin/vendors/:id/settle', requireAuth('admin'), async (req, res, next) => {
    try {
      const result = await store.settleVendorPayouts(req.params.id, req.actorLabel);
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  // 404 propre sur toute route API inconnue
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Point d’accès API introuvable.' });
  });

  // En mode production Node autonome (`npm start`), servir dist/ (2 apps distinctes : index.html & admin.html)
  if (serveStatic) {
    const distDir = path.join(ROOT_DIR, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir, { maxAge: '7d', index: false }));
      app.get(['/admin', '/admin/{*splat}', '/gestion', '/gestion/{*splat}'], (_req, res) => {
        res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');
        res.sendFile(path.join(distDir, 'admin.html'));
      });
      // Espace vendeur (Marketplace) : application dédiée, non indexée
      app.get(['/vendeur', '/vendeur/{*splat}'], (_req, res) => {
        res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');
        res.sendFile(path.join(distDir, 'vendor.html'));
      });
      app.get('/{*splat}', (req, res) => {
        const host = String(req.headers['x-forwarded-host'] || req.headers.host || '')
          .split(',')[0]
          .trim()
          .toLowerCase();
        if (host.startsWith('admin.') || host.includes('perokado-admin')) {
          res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');
          return res.sendFile(path.join(distDir, 'admin.html'));
        }
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  // Gestionnaire global d'erreurs (aucune fuite de stacktrace ou d'identifiants DB)
  app.use((err, _req, res, _next) => {
    if (err instanceof ZodError) {
      const firstIssue = err.issues?.[0]?.message || 'Données invalides.';
      return res.status(400).json({
        error: firstIssue,
        code: 'VALIDATION_ERROR',
      });
    }
    if (err instanceof BusinessError) {
      return res.status(err.status).json({
        error: err.message,
        code: err.code,
      });
    }
    if (err instanceof DatabaseUnavailableError) {
      return res.status(503).json({
        error: err.message,
        code: 'DB_UNAVAILABLE',
      });
    }
    if (err?.type === 'entity.too.large') {
      return res.status(413).json({
        error: 'Fichier ou données trop volumineux (maximum 4 Mo pour une photo).',
      });
    }
    console.error('[Pèrôkadô API Error]:', err?.code || err?.name || 'UnknownError', err?.message);
    return res.status(500).json({
      error: 'Une erreur interne est survenue. Veuillez réessayer dans un instant.',
    });
  });

  return app;
}
