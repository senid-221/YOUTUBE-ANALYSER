import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { dbQuery, dbQueryOne } from './db/client.ts';

export const APP_SESSION_COOKIE = 'cp_app_session';
export const APP_OAUTH_NONCE_COOKIE = 'cp_google_login_nonce';
const SESSION_TTL_DAYS = 30;

export interface AppUser {
  id: string;
  google_sub: string | null;
  email: string;
  email_verified: boolean;
  display_name: string;
  avatar_url: string | null;
  preferred_language: 'rw' | 'en';
  plan: 'free' | 'pro' | 'studio';
}

export interface AuthenticatedRequest extends Request {
  appUser?: AppUser;
  /** Authenticated app-session identity used by existing owner-scoped API handlers. */
  appSessionUser?: {
    uid: string;
    email?: string;
    email_verified: boolean;
  };
}

const sha256 = (value: string) => crypto.createHash('sha256').update(value).digest('hex');

export function safeReturnPath(value: unknown): string {
  if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//') || value.includes('\\')) {
    return '/channels/analyzer';
  }
  return value.slice(0, 500);
}

export async function createGoogleOAuthState(returnPath: unknown) {
  const state = crypto.randomBytes(32).toString('base64url');
  const nonce = crypto.randomBytes(32).toString('base64url');
  await dbQuery(
    `INSERT INTO google_oauth_states (state_hash, nonce_hash, purpose, return_path, expires_at)
     VALUES ($1, $2, 'app_login', $3, NOW() + INTERVAL '10 minutes')`,
    [sha256(state), sha256(nonce), safeReturnPath(returnPath)],
  );
  return { state, nonce };
}

export async function consumeGoogleOAuthState(state: string, nonce: string) {
  return dbQueryOne<{ return_path: string }>(
    `DELETE FROM google_oauth_states
     WHERE state_hash = $1 AND nonce_hash = $2
       AND purpose = 'app_login' AND expires_at > NOW()
     RETURNING return_path`,
    [sha256(state), sha256(nonce)],
  );
}

export async function verifyGoogleIdToken(idToken: string, expectedNonce: string) {
  const response = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`);
  if (!response.ok) throw new Error('Google ID token verification failed.');

  const claims = (await response.json()) as Record<string, string | undefined>;
  const clientId = process.env['GOOGLE_CLIENT_ID']?.trim();
  const issuer = claims['iss'];
  const expiresAt = Number(claims['exp'] || 0);
  const verifiedEmail = claims['email_verified'] === 'true';

  if (!clientId || claims['aud'] !== clientId) throw new Error('Google ID token audience is invalid.');
  if (issuer !== 'accounts.google.com' && issuer !== 'https://accounts.google.com') {
    throw new Error('Google ID token issuer is invalid.');
  }
  if (!claims['sub'] || !claims['email'] || !verifiedEmail || expiresAt * 1000 <= Date.now()) {
    throw new Error('Google account is missing a verified email or valid identity.');
  }
  if (!claims['nonce'] || !crypto.timingSafeEqual(
    Buffer.from(sha256(claims['nonce']), 'hex'),
    Buffer.from(sha256(expectedNonce), 'hex'),
  )) {
    throw new Error('Google OAuth nonce validation failed.');
  }

  return {
    googleSub: claims['sub'],
    email: claims['email'].toLowerCase(),
    displayName: claims['name'] || claims['given_name'] || claims['email'],
    avatarUrl: claims['picture'] || null,
  };
}

export async function createAppSession(userId: string, req: Request) {
  const token = crypto.randomBytes(32).toString('base64url');
  const ip = req.ip || '';
  await dbQuery(
    `INSERT INTO app_sessions (user_id, token_hash, expires_at, user_agent, ip_hash)
     VALUES ($1, $2, NOW() + ($3 * INTERVAL '1 day'), $4, $5)`,
    [userId, sha256(token), SESSION_TTL_DAYS, req.get('user-agent')?.slice(0, 500) || null, ip ? sha256(ip) : null],
  );
  return token;
}

export async function findAppUserForSession(token: string): Promise<AppUser | null> {
  return dbQueryOne<AppUser>(
    `SELECT u.id, u.google_sub, u.email, u.email_verified, u.display_name,
            u.avatar_url, u.preferred_language, u.plan
       FROM app_sessions s
       JOIN app_users u ON u.id = s.user_id
      WHERE s.token_hash = $1 AND s.expires_at > NOW()`,
    [sha256(token)],
  );
}

export async function revokeAppSession(token: string) {
  await dbQuery('DELETE FROM app_sessions WHERE token_hash = $1', [sha256(token)]);
}

export async function optionalAppSessionAuth(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const token = req.cookies?.[APP_SESSION_COOKIE] as string | undefined;
    if (token) {
      const user = await findAppUserForSession(token);
      if (user) {
        req.appUser = user;
        req.appSessionUser = { uid: user.id, email: user.email, email_verified: user.email_verified };
        await dbQuery('UPDATE app_sessions SET last_seen_at = NOW() WHERE token_hash = $1', [sha256(token)]);
      }
    }
    next();
  } catch (error) {
    next(error);
  }
}

export function requireAuthenticatedAppUser(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): void {
  // During the staged migration, accept either a Neon app session or a verified
  // legacy Firebase token. Firebase is removed only after the frontend is migrated.
  if (!req.firebaseUser?.uid) {
    res.status(401).json({ error: 'Authentication required. Please sign in with Google.', code: 'AUTH_REQUIRED' });
    return;
  }
  if (!req.firebaseUser.email_verified) {
    res.status(403).json({ error: 'Please use a verified Google account.', code: 'EMAIL_NOT_VERIFIED' });
    return;
  }
  next();
}
