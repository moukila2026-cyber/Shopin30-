// Vérification côté serveur des identifiants Google Sign-In.
// Le jeton reçu du navigateur n'est jamais considéré comme fiable avant cette vérification.
import { OAuth2Client } from 'google-auth-library';

const googleClient = new OAuth2Client();

export async function verifyGoogleIdToken(idToken, clientId = process.env.GOOGLE_CLIENT_ID) {
  if (!clientId) throw new Error('GOOGLE_CLIENT_ID is not configured');
  if (typeof idToken !== 'string' || idToken.length < 100 || idToken.length > 10000) {
    throw new Error('Invalid Google credential');
  }
  const ticket = await googleClient.verifyIdToken({ idToken, audience: clientId });
  const claims = ticket.getPayload();
  if (
    !claims?.sub ||
    !claims.email ||
    claims.email_verified !== true ||
    !claims.name ||
    !['https://accounts.google.com', 'accounts.google.com'].includes(claims.iss)
  ) {
    throw new Error('Google account is missing required verified claims');
  }
  return {
    googleSub: String(claims.sub),
    email: String(claims.email).toLowerCase(),
    fullName: String(claims.name).trim().slice(0, 100),
  };
}
