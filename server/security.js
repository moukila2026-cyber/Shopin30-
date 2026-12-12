// ==============================================================================
// PÈRÔKADÔ — Sécurité cryptographique (Sessions signées HMAC, scrypt, CSRF/Origin)
// ==============================================================================
import crypto from 'node:crypto';

const SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 heures
const SESSION_SECRET_MIN_LENGTH = 32;
const ADMIN_PASSWORD_MIN_LENGTH = 12;

export function hashSecret(secret) {
  return crypto.createHash('sha256').update(String(secret)).digest('hex');
}

export function timingSafeEqualStr(a, b) {
  const bufA = crypto.createHash('sha256').update(String(a ?? '')).digest();
  const bufB = crypto.createHash('sha256').update(String(b ?? '')).digest();
  const match = crypto.timingSafeEqual(bufA, bufB);
  return match && String(a ?? '').length === String(b ?? '').length && String(a ?? '').length > 0;
}

// Clé éphémère générée aléatoirement en mémoire pour le dev local uniquement (aucune clé en dur dans le code)
const EPHEMERAL_DEV_SECRET = crypto.randomBytes(32).toString('hex');

function getSigningSecret() {
  const explicit = (process.env.SESSION_SECRET || '').trim();
  if (explicit.length >= 16) return explicit;
  const adminPw = (process.env.ADMIN_PASSWORD || '').trim();
  if (adminPw.length > 0) {
    return crypto.createHmac('sha256', 'perokado-session-key-v1').update(adminPw).digest('hex');
  }
  // En mode développement local uniquement : clé aléatoire en mémoire (jamais de clé en dur)
  if (process.env.NODE_ENV !== 'production' && !process.env.VERCEL) {
    return EPHEMERAL_DEV_SECRET;
  }
  return null;
}

export function isAdminConfigured() {
  return (process.env.ADMIN_PASSWORD || '').trim().length >= 6;
}

export function getEffectiveAdminPassword() {
  const pw = (process.env.ADMIN_PASSWORD || '').trim();
  return pw.length >= 6 ? pw : null;
}

function isProductionRuntime() {
  return process.env.NODE_ENV === 'production' || Boolean(process.env.VERCEL);
}

/**
 * Diagnostic de configuration, SANS JAMAIS révéler un secret (ni sa valeur, ni
 * sa longueur exacte). Sert à l'écran de santé `/api/health` et à la console
 * pour repérer une configuration dangereuse avant qu'elle ne soit exploitée :
 *   - pas de SESSION_SECRET dédié → les sessions dépendent du mot de passe admin
 *   - mot de passe admin court → force brute réaliste
 */
export function getSecurityPosture() {
  const sessionSecret = (process.env.SESSION_SECRET || '').trim();
  const adminPassword = (process.env.ADMIN_PASSWORD || '').trim();
  const production = isProductionRuntime();

  let sessionSecretState = 'dedicated';
  if (sessionSecret.length === 0) {
    sessionSecretState = adminPassword ? 'derived-from-admin-password' : 'missing';
  } else if (sessionSecret.length < SESSION_SECRET_MIN_LENGTH) {
    sessionSecretState = 'weak';
  }

  let adminPasswordState = 'strong';
  if (adminPassword.length === 0) adminPasswordState = 'missing';
  else if (adminPassword.length < ADMIN_PASSWORD_MIN_LENGTH) adminPasswordState = 'weak';

  const warnings = [];
  if (production && sessionSecretState !== 'dedicated') {
    warnings.push(
      'SESSION_SECRET dédié absent ou trop court : les sessions sont signées avec une clé dérivée du mot de passe administrateur. Générez une clé de 64 caractères hexadécimaux (npm run secret:generate).'
    );
  }
  if (production && adminPasswordState !== 'strong') {
    warnings.push(
      'ADMIN_PASSWORD absent ou trop court (12 caractères minimum recommandés) : la console d’administration est exposée à une attaque par force brute.'
    );
  }
  return {
    production,
    sessionSecret: sessionSecretState,
    adminPassword: adminPasswordState,
    sessionTtlHours: SESSION_TTL_MS / 3_600_000,
    warnings,
  };
}

// -----------------------------------------------------------------------------
// Politique de mot de passe des comptes créés en libre-service (vendeurs).
// Volontairement simple et expliquée en français : un commerçant à Daloa doit
// pouvoir la respecter du premier coup. Objectif : rendre la force brute et le
// bourrage d'identifiants (credential stuffing) non rentables.
// -----------------------------------------------------------------------------
const WEAK_PASSWORDS = new Set([
  '123456',
  '1234567',
  '12345678',
  '123456789',
  '1234567890',
  '000000',
  '111111',
  '123123',
  'password',
  'password1',
  'motdepasse',
  'motdepasse1',
  'azerty',
  'azerty123',
  'qwerty',
  'qwerty123',
  'admin',
  'admin123',
  'perokado',
  'perokado123',
  'daloa',
  'daloa123',
  'boutique',
  'boutique123',
  'welcome',
  'iloveyou',
  'abc123',
  'soleil',
]);

export const VENDOR_PASSWORD_MIN_LENGTH = 10;

/**
 * Vérifie un mot de passe vendeur. Retourne `{ ok, reason }` avec un motif
 * affichable tel quel à l'utilisateur.
 */
export function checkPasswordPolicy(plain) {
  const value = String(plain ?? '');
  if (value.length < VENDOR_PASSWORD_MIN_LENGTH) {
    return {
      ok: false,
      reason: `Mot de passe trop court (${VENDOR_PASSWORD_MIN_LENGTH} caractères minimum).`,
    };
  }
  if (value.length > 128) {
    return { ok: false, reason: 'Mot de passe trop long (128 caractères maximum).' };
  }
  const lower = value.toLowerCase();
  if (WEAK_PASSWORDS.has(lower) || WEAK_PASSWORDS.has(lower.replace(/[^a-z0-9]/g, ''))) {
    return {
      ok: false,
      reason: 'Ce mot de passe est trop courant : choisissez une phrase secrète que vous êtes seul à connaître.',
    };
  }
  if (/^(.)\1*$/.test(value)) {
    return { ok: false, reason: 'Mot de passe trop simple : évitez un même caractère répété.' };
  }
  if (/^\d+$/.test(value)) {
    return { ok: false, reason: 'Mot de passe trop simple : ajoutez des lettres, pas uniquement des chiffres.' };
  }
  const classes = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((re) => re.test(value)).length;
  if (value.length < 12 && classes < 2) {
    return {
      ok: false,
      reason:
        'Mot de passe trop faible : utilisez au moins 12 caractères, ou mélangez lettres, chiffres et symboles.',
    };
  }
  return { ok: true, reason: '' };
}

export function signSessionToken(payload) {
  const secret = getSigningSecret();
  if (!secret) throw new Error('SESSION_SECRET / ADMIN_PASSWORD non configuré.');
  const now = Date.now();
  const data = {
    role: payload.role, // 'admin' | 'agent' | 'vendor'
    agentId: payload.agentId || null,
    vendorId: payload.vendorId || null,
    name: payload.name || (payload.role === 'admin' ? 'Administrateur' : 'Agent'),
    iat: now,
    exp: now + SESSION_TTL_MS,
    jti: crypto.randomBytes(12).toString('hex'),
  };
  const encoded = Buffer.from(JSON.stringify(data), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token) {
  if (!token || typeof token !== 'string') return null;
  const secret = getSigningSecret();
  if (!secret) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');
  const bufA = Buffer.from(sig);
  const bufB = Buffer.from(expectedSig);
  if (bufA.length !== bufB.length || !crypto.timingSafeEqual(bufA, bufB)) {
    return null;
  }
  try {
    const data = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
    if (!data || typeof data.exp !== 'number' || Date.now() > data.exp) {
      return null;
    }
    if (data.role !== 'admin' && data.role !== 'agent' && data.role !== 'vendor') return null;
    return data;
  } catch {
    return null;
  }
}

// -----------------------------------------------------------------------------
// Mots de passe vendeurs : scrypt (sel aléatoire, comparaison à temps constant).
// Aucun mot de passe n'est stocké en clair ni réversible.
// -----------------------------------------------------------------------------
const SCRYPT_KEYLEN = 64;
const SCRYPT_COST = 16384;

export function hashPassword(plain) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto
    .scryptSync(String(plain ?? ''), salt, SCRYPT_KEYLEN, { N: SCRYPT_COST, r: 8, p: 1 })
    .toString('hex');
  return `scrypt$${SCRYPT_COST}$${salt}$${derived}`;
}

export function verifyPassword(plain, stored) {
  try {
    const parts = String(stored || '').split('$');
    if (parts.length !== 4 || parts[0] !== 'scrypt') return false;
    const cost = Number(parts[1]);
    if (!Number.isFinite(cost) || cost < 1024) return false;
    const expected = Buffer.from(parts[3], 'hex');
    const derived = crypto.scryptSync(String(plain ?? ''), parts[2], expected.length, {
      N: cost,
      r: 8,
      p: 1,
    });
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export function generateAgentCode() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const part = (len) => {
    const bytes = crypto.randomBytes(len);
    let out = '';
    for (let i = 0; i < len; i++) out += alphabet[bytes[i] % alphabet.length];
    return out;
  };
  return `PKD-${part(4)}-${part(4)}`;
}

export function generateOrderReference() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.randomBytes(6);
  let code = '';
  for (let i = 0; i < 6; i++) code += alphabet[bytes[i] % alphabet.length];
  return `PKD-${code}`;
}

export function generateTrackingToken() {
  return crypto.randomBytes(16).toString('hex');
}

export function parseCookies(cookieHeader) {
  const out = {};
  if (!cookieHeader || typeof cookieHeader !== 'string') return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (k) {
      try {
        out[k] = decodeURIComponent(v);
      } catch {
        out[k] = v;
      }
    }
  }
  return out;
}

export function serializeSessionCookie(token, isSecure) {
  const maxAge = Math.floor(SESSION_TTL_MS / 1000);
  const parts = [
    `pkd_session=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${maxAge}`,
  ];
  if (isSecure) parts.push('Secure');
  return parts.join('; ');
}

export function clearSessionCookie(isSecure) {
  const parts = [
    'pkd_session=',
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    'Max-Age=0',
  ];
  if (isSecure) parts.push('Secure');
  return parts.join('; ');
}

// Session client séparée des sessions admin/vendeur pour éviter toute confusion
// de rôles et de privilèges.
export function signCustomerSessionToken(payload) {
  const secret = getSigningSecret();
  if (!secret) throw new Error('SESSION_SECRET / ADMIN_PASSWORD non configuré.');
  const now = Date.now();
  const data = {
    role: 'customer',
    customerId: Number(payload.customerId ?? payload.id),
    email: String(payload.email || '').slice(0, 254),
    name: String(payload.name || '').slice(0, 100),
    iat: now,
    exp: now + SESSION_TTL_MS,
    jti: crypto.randomBytes(12).toString('hex'),
  };
  const encoded = Buffer.from(JSON.stringify(data), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifyCustomerSessionToken(token) {
  if (!token || typeof token !== 'string') return null;
  const secret = getSigningSecret();
  if (!secret) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');
  const provided = Buffer.from(sig);
  const expected = Buffer.from(expectedSig);
  if (provided.length !== expected.length || !crypto.timingSafeEqual(provided, expected)) return null;
  try {
    const data = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
    if (
      data?.role !== 'customer' ||
      !Number.isSafeInteger(data.customerId) ||
      data.customerId <= 0 ||
      typeof data.exp !== 'number' ||
      Date.now() > data.exp
    ) return null;
    return data;
  } catch {
    return null;
  }
}

export function serializeCustomerSessionCookie(token, isSecure) {
  const maxAge = Math.floor(SESSION_TTL_MS / 1000);
  const parts = [
    `pkd_customer=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${maxAge}`,
  ];
  if (isSecure) parts.push('Secure');
  return parts.join('; ');
}

export function clearCustomerSessionCookie(isSecure) {
  const parts = ['pkd_customer=', 'Path=/', 'HttpOnly', 'SameSite=Lax', 'Max-Age=0'];
  if (isSecure) parts.push('Secure');
  return parts.join('; ');
}

// Validation d'en-tête image binaire (anti-upload malveillant / XSS via SVG déguisé)
export function detectSafeImageMime(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) return null;
  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg';
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return 'image/png';
  }
  // WEBP: RIFF....WEBP
  if (
    buffer[0] === 0x52 &&
    buffer[1] === 0x49 &&
    buffer[2] === 0x46 &&
    buffer[3] === 0x46 &&
    buffer[8] === 0x57 &&
    buffer[9] === 0x45 &&
    buffer[10] === 0x42 &&
    buffer[11] === 0x50
  ) {
    return 'image/webp';
  }
  return null;
}
