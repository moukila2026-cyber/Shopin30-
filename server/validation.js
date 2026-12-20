// ==============================================================================
// PÈRÔKADÔ — Validation stricte des entrées (Zod v4)
// ==============================================================================
import { z } from 'zod';
import {
  CATEGORIES,
  DALOA_NEIGHBORHOODS,
  DELIVERY_SLOTS,
  PAYMENT_METHOD_IDS,
  isValidIvorianPhone,
} from '../shared/catalog.js';
import { checkPasswordPolicy } from './security.js';
const validCategoryIds = CATEGORIES.filter((c) => c.id !== 'all').map((c) => c.id);
const validSlotIds = DELIVERY_SLOTS.map((s) => s.id);
const validPaymentMethodIds = PAYMENT_METHOD_IDS;

/**
 * Numéro Wave (mobile money ivoirien) : 8 à 15 chiffres une fois les espaces,
 * tirets et l'indicatif éventuel retirés. C'est sur ce numéro que Pèrokadô
 * envoie les fonds du commerçant, après validation de la transaction.
 */
const wavePhoneSchema = z
  .string()
  .trim()
  .min(8, 'Numéro Wave trop court.')
  .max(25, 'Numéro Wave trop long.')
  .refine((v) => {
    const digits = v.replace(/\D/g, '');
    return digits.length >= 8 && digits.length <= 15;
  }, 'Numéro Wave invalide (8 à 15 chiffres attendus).');

/** Libellés des trois vues d'un article (trois variantes de coloris). */
const photoLabelsSchema = z.array(z.string().trim().max(40)).max(3).optional();

// Mise à jour des libellés de coloris seule (route dédiée) : le tableau est
// obligatoire ici, une liste vide signifiant « effacer les trois libellés ».
export const PhotoLabelsUpdateSchema = z.object({
  photoLabels: z.array(z.string().trim().max(40, 'Libellé de coloris trop long (40 caractères maximum).')).max(3),
});


export const OrderItemInputSchema = z.object({
  productId: z.string().trim().min(1).max(120),
  quantity: z.number().int().min(1).max(50),
});

export const PlaceOrderSchema = z.object({
  requestId: z.string().trim().min(8).max(128),
  customerName: z.string().trim().min(2, 'Veuillez indiquer votre nom complet.').max(100),
  customerPhone: z
    .string()
    .trim()
    .min(8, 'Saisissez un numéro mobile ivoirien valide.')
    .max(25)
    .refine(isValidIvorianPhone, {
      message: 'Numéro invalide : utilisez un mobile ivoirien à 10 chiffres commençant par 01, 05 ou 07 (indicatif +225 accepté).',
    }),
  cityZoneId: z.string().trim().min(1).max(80),
  neighborhood: z.string().trim().max(140).optional().default(''),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
  addressDetails: z.string().trim().max(300).optional().default(''),
  deliverySlot: z.string().refine((v) => validSlotIds.includes(v), {
    message: 'Créneau de livraison invalide.',
  }),
  paymentMethod: z
    .string()
    .trim()
    .refine((v) => validPaymentMethodIds.includes(v), {
      message: 'Moyen de paiement invalide. Choisissez une méthode Jèko disponible.',
    }),
  customerNote: z.string().trim().max(500).optional().default(''),
  promoCode: z.string().trim().max(40).optional().default(''),
  items: z.array(OrderItemInputSchema).min(1, 'Votre panier est vide.').max(30),
}).refine(
  (data) => data.neighborhood.length >= 2 || (Number.isFinite(data.latitude) && Number.isFinite(data.longitude)),
  { message: 'Indiquez votre quartier ou partagez votre position GPS.', path: ['neighborhood'] }
);

export const TrackOrderSchema = z
  .object({
    reference: z.string().trim().min(4).max(30),
    phone: z.string().trim().max(25).optional().default(''),
    token: z.string().trim().max(80).optional().default(''),
  })
  .refine((data) => data.token.length >= 16 || data.phone.replace(/\D/g, '').length >= 8, {
    message: 'Veuillez renseigner votre numéro de téléphone ou scanner votre code QR de suivi.',
  });

export const PromoValidateSchema = z.object({
  code: z.string().trim().min(2).max(40),
  subtotal: z.number().int().min(0),
  // Part du panier éligible à la remise, c'est-à-dire les articles de la maison
  // Pèrokadô : les articles des commerçants partenaires sont vendus au prix
  // fixé par le vendeur et ne sont jamais remisés.
  eligibleSubtotal: z.number().int().min(0).optional(),
});

export const AdminLoginSchema = z.object({
  credential: z.string().trim().min(4).max(200),
});

// =============================================================================
// COMPTES CLIENTS — inscription / connexion par téléphone ivoirien + mot de passe
// -----------------------------------------------------------------------------
// Périmètre commercial actuel de Pèrokadô : la ville/commune reste « Daloa » et
// le quartier doit appartenir à la liste réelle desservie (DALOA_NEIGHBORHOODS,
// cœur de ville + périphérie). Aucune ville ni quartier hors périmètre n'est
// accepté : la liste n'est pas libre pour éviter les comptes fantaisistes.
// =============================================================================
const CUSTOMER_CITIES = ['Daloa'];
const validNeighborhoodNames = new Set(
  DALOA_NEIGHBORHOODS.map((n) => n.name.toLowerCase())
);
const ivorianPhoneField = z
  .string()
  .trim()
  .min(8, 'Saisissez un numéro mobile ivoirien valide.')
  .max(25)
  .refine(isValidIvorianPhone, {
    message:
      'Numéro invalide : utilisez un mobile ivoirien à 10 chiffres commençant par 01, 05 ou 07 (indicatif +225 accepté).',
  });

export const CustomerRegisterSchema = z
  .object({
    lastName: z
      .string()
      .trim()
      .min(2, 'Indiquez votre nom.')
      .max(60, 'Nom trop long (60 caractères maximum).'),
    firstName: z
      .string()
      .trim()
      .min(2, 'Indiquez votre prénom.')
      .max(60, 'Prénom trop long (60 caractères maximum).'),
    phone: ivorianPhoneField,
    city: z
      .string()
      .trim()
      .min(2)
      .max(60)
      .refine((v) => CUSTOMER_CITIES.some((c) => c.toLowerCase() === v.toLowerCase()), {
        message:
          'Inscription limitée à notre périmètre actuel : la ville de commune est Daloa.',
      }),
    neighborhood: z
      .string()
      .trim()
      .min(2, 'Choisissez votre quartier dans la liste.')
      .max(140)
      .refine((v) => validNeighborhoodNames.has(v.toLowerCase()), {
        message:
          'Quartier hors du périmètre desservi : choisissez un quartier de Daloa ou de sa périphérie dans la liste.',
      }),
    password: z.string().max(128, 'Mot de passe trop long.').superRefine((value, ctx) => {
      const check = checkPasswordPolicy(value);
      if (!check.ok) ctx.addIssue({ code: z.ZodIssueCode.custom, message: check.reason });
    }),
    passwordConfirm: z.string().max(128).optional().default(''),
  })
  .refine((data) => data.password === data.passwordConfirm, {
    message: 'Les deux mots de passe ne correspondent pas.',
    path: ['passwordConfirm'],
  });

export const CustomerLoginSchema = z.object({
  phone: ivorianPhoneField,
  password: z.string().min(1, 'Mot de passe requis.').max(128),
});

// Suppression de compte : un compte créé avec un mot de passe doit confirmer
// avec CE mot de passe ; un compte Google (sans mot de passe local) doit taper
// la confirmation explicite « SUPPRIMER ». La route applique la bonne règle
// selon le type de compte réellement trouvé en base.
export const CustomerDeleteAccountSchema = z.object({
  password: z.string().max(128).optional().default(''),
  confirmation: z
    .string()
    .trim()
    .max(40)
    .optional()
    .default('')
    .refine((v) => v === '' || v.toUpperCase() === 'SUPPRIMER', {
      message: 'Confirmation invalide : tapez SUPPRIMER pour confirmer.',
    }),
});

export const ProductUpsertSchema = z.object({
  id: z
    .string()
    .trim()
    .min(2)
    .max(100)
    .regex(/^[a-z0-9-]+$/, 'Identifiant invalide (lettres minuscules, chiffres et tirets uniquement).')
    .optional(),
  name: z.string().trim().min(2).max(160),
  category: z.string().refine((v) => validCategoryIds.includes(v), {
    message: 'Catégorie invalide.',
  }),
  price: z.number().int().min(100).max(50000000),
  compareAtPrice: z.number().int().min(0).max(50000000).nullable().optional(),
  stock: z.number().int().min(0).max(100000),
  badge: z.string().trim().max(40).optional().default(''),
  featured: z.boolean().optional().default(false),
  active: z.boolean().optional().default(true),
  isHeavy: z.boolean().optional(),
  shortDescription: z.string().trim().max(260).optional().default(''),
  description: z.string().trim().max(2500).optional().default(''),
  specs: z.array(z.string().trim().min(1).max(160)).max(10).optional().default([]),
  // Visuel de repli d'un article : chemin interne ou URL HTTPS uniquement.
  // Interdit les schémas actifs (javascript:, data:, vbscript:) qui pourraient
  // être exploités si un lien était généré depuis ce champ.
  imageUrl: z
    .string()
    .trim()
    .max(300)
    .refine(
      (v) => v === '' || /^\/images\/[A-Za-z0-9._/-]+$/.test(v) || /^https:\/\/[^\s"'<>]+$/.test(v),
      'Visuel invalide : utilisez un chemin /images/… ou une URL HTTPS.'
    )
    .optional(),
  photoLabels: photoLabelsSchema,
});

export const OrderStatusUpdateSchema = z.object({
  status: z.enum(['pending', 'preparing', 'shipped', 'delivered', 'cancelled']),
});

export const CreateAgentSchema = z.object({
  name: z.string().trim().min(2).max(80),
  phone: z.string().trim().max(30).optional().default(''),
});

export const CreatePromoSchema = z.object({
  code: z
    .string()
    .trim()
    .toUpperCase()
    .min(3)
    .max(30)
    .regex(/^[A-Z0-9_-]+$/, 'Le code promo ne doit contenir que des lettres, chiffres, tirets.'),
  discountType: z.enum(['percent', 'fixed']),
  discountValue: z.number().int().min(1).max(5000000),
  minSubtotal: z.number().int().min(0).max(50000000).optional().default(0),
  maxDiscount: z.number().int().min(0).max(50000000).nullable().optional(),
  usageLimit: z.number().int().min(1).max(1000000).nullable().optional(),
  description: z.string().trim().max(180).optional().default(''),
  active: z.boolean().optional().default(true),
});

export const StoreSettingsUpdateSchema = z.object({
  whatsappNumber: z
    .string()
    .trim()
    .min(8)
    .max(25)
    .refine((v) => {
      const digits = v.replace(/\D/g, '');
      return /^[+0-9 ().-]+$/.test(v) && digits.length >= 8 && digits.length <= 15;
    }, 'Numéro WhatsApp invalide (8 à 15 chiffres, indicatif pays accepté).'),
  shippingDisclaimer: z.string().trim().min(10).max(400),
  announcementBanner: z.string().trim().max(220),
  storeOpen: z.boolean(),
  // Marketplace des commerçants partenaires (commission en points de base :
  // 1000 = 10 %). Les trois champs sont optionnels pour ne pas casser les
  // enregistrements de réglages déjà envoyés par la console /gestion.
  marketplaceEnabled: z.boolean().optional(),
  marketplaceAutoApproveVendors: z.boolean().optional(),
  marketplaceCommissionBps: z.coerce.number().int().min(0).max(5000).optional(),
  deliveryZones: z
    .array(
      z.object({
        id: z.string().trim().min(1).max(80),
        name: z.string().trim().min(2).max(180),
        shortName: z.string().trim().min(2).max(80),
        fee: z.number().int().min(100, 'Aucune livraison gratuite : le tarif minimum doit être positif.').max(500000),
        eta: z.string().trim().min(2).max(160),
      })
    )
    .min(1)
    .max(25)
    .optional(),
});

// Avis client : note 1 à 5, commentaire court, nom affichable, référence de
// commande facultative (elle déclenche la mention « achat vérifié »).
export const ReviewSchema = z.object({
  productId: z.string().trim().min(1).max(160),
  orderReference: z.string().trim().max(40).optional().default(''),
  authorName: z.string().trim().min(2).max(60),
  authorCity: z.string().trim().max(60).optional().default('Daloa'),
  rating: z.coerce.number().int().min(1).max(5),
  comment: z.string().trim().max(1200).optional().default(''),
});

export const ReviewModerationSchema = z.object({
  status: z.enum(['approved', 'rejected', 'pending']),
});

export const CartAbandonmentSchema = z.object({
  customerPhone: z.string().trim().min(8).max(25).refine(isValidIvorianPhone, {
    message: 'Numéro mobile ivoirien invalide (10 chiffres, préfixe 01, 05 ou 07).',
  }),
  customerName: z.string().trim().max(60).optional().default(''),
  subtotal: z.coerce.number().int().min(0).max(100000000).optional().default(0),
  items: z
    .array(
      z.object({
        productId: z.string().trim().min(1).max(160),
        name: z.string().trim().max(300).optional().default(''),
        quantity: z.coerce.number().int().min(1).max(999),
        lineTotal: z.coerce.number().int().min(0).max(100000000).optional().default(0),
      })
    )
    .max(60)
    .optional()
    .default([]),
});

export const CartAbandonmentStatusSchema = z.object({
  status: z.enum(['open', 'reminded', 'converted', 'ignored']),
});

// ==============================================================================
// MARKETPLACE — Vendeurs partenaires (Espace vendeur /vendeur)
// ==============================================================================

/** Commission plateforme par défaut : 10 % de chaque transaction. */
export const MARKETPLACE_COMMISSION_BPS = 1000;

export const VendorRegisterSchema = z.object({
  shopName: z
    .string()
    .trim()
    .min(2, 'Indiquez le nom de votre boutique (2 caractères minimum).')
    .max(80, 'Nom de boutique trop long (80 caractères maximum).'),
  ownerName: z.string().trim().min(2, 'Indiquez votre nom complet.').max(80),
  phone: z
    .string()
    .trim()
    .min(8, 'Numéro de téléphone trop court.')
    .max(25, 'Numéro de téléphone trop long.')
    .regex(/^[0-9+ ().-]+$/, 'Numéro de téléphone invalide.'),
  password: z.string().max(128, 'Mot de passe trop long.').superRefine((value, ctx) => {
    const check = checkPasswordPolicy(value);
    if (!check.ok) ctx.addIssue({ code: z.ZodIssueCode.custom, message: check.reason });
  }),
  city: z.string().trim().max(60).optional().default('Daloa'),
  country: z.string().trim().max(4).optional().default('CI'),
  email: z
    .string()
    .trim()
    .max(160)
    .optional()
    .default('')
    .refine((v) => !v || /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v), {
      message: 'Adresse e-mail invalide.',
    }),
  description: z.string().trim().max(600).optional().default(''),
  payoutPhone: wavePhoneSchema.or(z.literal('')).optional().default(''),
});

export const VendorLoginSchema = z.object({
  phone: z.string().trim().min(6).max(25),
  password: z.string().min(1).max(128),
});

export const VendorProfileUpdateSchema = z.object({
  shopName: z.string().trim().min(2).max(80),
  ownerName: z.string().trim().min(2).max(80),
  phone: z.string().trim().min(8).max(25).regex(/^[0-9+ ().-]+$/),
  city: z.string().trim().max(60).optional().default('Daloa'),
  country: z.string().trim().max(4).optional().default('CI'),
  email: z
    .string()
    .trim()
    .max(160)
    .optional()
    .default('')
    .refine((v) => !v || /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v), {
      message: 'Adresse e-mail invalide.',
    }),
  description: z.string().trim().max(600).optional().default(''),
  payoutPhone: wavePhoneSchema,
});

export const VendorPasswordSchema = z.object({
  currentPassword: z.string().min(1).max(128),
  newPassword: z.string().max(128, 'Mot de passe trop long.').superRefine((value, ctx) => {
    const check = checkPasswordPolicy(value);
    if (!check.ok) ctx.addIssue({ code: z.ZodIssueCode.custom, message: check.reason });
  }),
});

/**
 * Article publié par un vendeur. Même structure que ProductUpsertSchema, sans
 * les champs réservés à l'administration (featured, badge libre, isHeavy).
 * Le prix est libre mais plafonné ; la commission est calculée côté serveur.
 */
export const VendorProductSchema = z.object({
  id: z
    .string()
    .trim()
    .min(2)
    .max(100)
    .regex(/^[a-z0-9-]+$/, 'Identifiant invalide (lettres minuscules, chiffres et tirets uniquement).')
    .optional(),
  name: z.string().trim().min(2, 'Nom de l’article trop court.').max(160),
  category: z.string().refine((v) => validCategoryIds.includes(v), {
    message: 'Rayon invalide.',
  }),
  price: z.coerce
    .number()
    .int('Le prix doit être un nombre entier de francs CFA.')
    .min(100, 'Prix minimum : 100 F CFA.')
    .max(50000000, 'Prix maximum dépassé.'),
  compareAtPrice: z.coerce.number().int().min(0).max(50000000).nullable().optional(),
  stock: z.coerce.number().int().min(0).max(100000),
  shortDescription: z.string().trim().max(260).optional().default(''),
  description: z.string().trim().max(2500).optional().default(''),
  specs: z.array(z.string().trim().min(1).max(160)).max(10).optional().default([]),
  active: z.boolean().optional().default(true),
  // Trois vues de l'article (trois variantes de coloris du même produit) :
  // libellé facultatif de chaque photo, ex. « Rouge », « Bleu nuit », « Inox ».
  photoLabels: photoLabelsSchema,
});

export const VendorStatusSchema = z.object({
  status: z.enum(['pending', 'active', 'suspended']),
  commissionPercent: z.coerce
    .number()
    .min(0, 'Commission négative impossible.')
    .max(50, 'Commission maximum : 50 %.')
    .optional(),
});

export const VendorProductModerationSchema = z.object({
  vendorStatus: z.enum(['pending', 'approved', 'rejected']),
});

export const PayoutStatusSchema = z.object({
  status: z.enum(['due', 'paid', 'cancelled']),
});

/**
 * Validation d'un reversement par l'administration : les deux conditions
 * doivent être réunies avant tout envoi Wave au commerçant.
 *   moneyReceived  → le paiement client Jèko est reçu par Pèrokadô
 *   parcelReceived → le colis du partenaire est reçu (dépôt sous 12 heures)
 */
export const PayoutConditionsSchema = z
  .object({
    moneyReceived: z.boolean().optional(),
    parcelReceived: z.boolean().optional(),
  })
  .refine((v) => v.moneyReceived !== undefined || v.parcelReceived !== undefined, {
    message: 'Précisez au moins une condition (argent reçu ou colis reçu).',
  });
