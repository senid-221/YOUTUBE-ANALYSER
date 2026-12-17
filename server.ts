import crypto from 'node:crypto';
import { promisify } from 'node:util';
import path from 'node:path';
import dotenv from 'dotenv';
import express from 'express';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { createServer as createViteServer } from 'vite';
import { z } from 'zod';
import {
  SESSION_COOKIE_NAME,
  STATE_COOKIE_NAME,
  deleteYouTubeSession,
  getAppUrl,
  getValidYouTubeAccessToken,
  getYouTubeRedirectUri,
  getYouTubeSession,
  isAllowedRequestOrigin,
  renderOAuthCallbackHtml,
  saveYouTubeSession,
} from './server/oauthHelpers.ts';
import {
  APP_OAUTH_NONCE_COOKIE,
  APP_SESSION_COOKIE,
  consumeGoogleOAuthState,
  createAppSession,
  createGoogleOAuthState,
  optionalAppSessionAuth,
  requireAuthenticatedAppUser,
  revokeAppSession,
  safeReturnPath,
  verifyGoogleIdToken,
  type AuthenticatedRequest,
} from './server/auth.ts';
import { dbQuery, dbQueryOne } from './server/db/client.ts';
import {
  constructStripeWebhookEvent,
  createBillingPortalSession,
  createCheckoutSession,
  getUserSubscriptionStatus,
  isStripeConfigured,
  verifyCheckoutSessionForUser,
} from './server/stripeService.ts';
import {
  fetchAuthorizedChannels,
  fetchChannelRecentVideos,
  discoverSimilarPublicVideos,
  fetchMostPopularYouTubeVideos,
  fetchPublicChannelProfile,
  searchPublicYouTubeVideos,
  fetchPublicVideoComments,
  fetchYouTubeAnalyticsReport,
} from './server/youtubeService.ts';
import {
  analyzeReusedContentRisk,
  analyzePublicYouTubeVideo,
  discoverTrendsAndUpdates,
  generateChannelAuditReport,
  generateCompetitorGapReport,
  generateContentPlanIdeas,
  generateCopyrightAssistance,
  generateGrowthOptimization,
  generateSeoBundle,
  resolveTargetLanguage,
  streamCreatorAssistant,
  runResearchSkillWithGemini,
} from './server/geminiService.ts';
import { analyzeUploadWindows, detectMetadataRepetition } from './src/utils/analyticsLogic.ts';
import { generateJsonWithFallback } from './server/aiProvider.ts';
import { getResearchSkill, RESEARCH_SKILLS } from './server/researchSkills.ts';
import { processWhatsAppWebhook, verifyWhatsAppSignature, ensureWhatsAppSchema, listWhatsAppConversations, listWhatsAppMessages, saveWhatsAppManualReply, issueWhatsAppLinkCode } from './server/whatsappService.ts';

dotenv.config();

const GOOGLE_AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token';

function youtubeTokenEncryptionKey(): Buffer {
  const secret = process.env['SESSION_SECRET'] || process.env['GOOGLE_CLIENT_SECRET'];
  if (!secret || secret.length < 16) throw new Error('Set a stable SESSION_SECRET (at least 16 characters) to persist YouTube OAuth securely.');
  return crypto.createHash('sha256').update(secret).digest();
}

function encryptYouTubeBundle(bundle: { accessToken: string; refreshToken?: string; expiresAt: number; scope?: string; googleEmail?: string }) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', youtubeTokenEncryptionKey(), iv);
  const ciphertext = Buffer.concat([cipher.update(JSON.stringify(bundle), 'utf8'), cipher.final()]);
  return { encrypted: Buffer.concat([iv, cipher.getAuthTag(), ciphertext]).toString('base64') };
}

function decryptYouTubeBundle(value: string) {
  const packed = Buffer.from(value, 'base64');
  if (packed.length < 29) throw new Error('Stored YouTube token is invalid.');
  const decipher = crypto.createDecipheriv('aes-256-gcm', youtubeTokenEncryptionKey(), packed.subarray(0, 12));
  decipher.setAuthTag(packed.subarray(12, 28));
  const clear = Buffer.concat([decipher.update(packed.subarray(28)), decipher.final()]);
  return JSON.parse(clear.toString('utf8')) as { accessToken: string; refreshToken?: string; expiresAt: number; scope?: string; googleEmail?: string };
}

async function restoreYouTubeSession(req: AuthenticatedRequest): Promise<string | null> {
  const userId = req.appSessionUser?.uid;
  const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  if (!userId || !sid) return null;
  const row = await dbQueryOne<{ encrypted_access_token: string; encrypted_refresh_token: string | null; token_expires_at: string | null; google_account_email: string | null; granted_scopes: string[] }>(
    'SELECT encrypted_access_token, encrypted_refresh_token, token_expires_at, google_account_email, granted_scopes FROM youtube_connections WHERE user_id = $1 LIMIT 1',
    [userId],
  );
  if (!row) return null;
  try {
    const bundle = decryptYouTubeBundle(row.encrypted_access_token);
    if (row.encrypted_refresh_token) bundle.refreshToken = decryptYouTubeBundle(row.encrypted_refresh_token).accessToken || bundle.refreshToken;
    if (row.token_expires_at) bundle.expiresAt = new Date(row.token_expires_at).getTime();
    bundle.googleEmail = row.google_account_email || bundle.googleEmail;
    bundle.scope = Array.isArray(row.granted_scopes) ? row.granted_scopes.join(' ') : bundle.scope;
    saveYouTubeSession(sid, bundle);
    return sid;
  } catch (error) {
    console.error('Could not restore YouTube OAuth token:', error);
    return null;
  }
}

async function persistYouTubeSession(userId: string, sid: string): Promise<void> {
  const bundle = getYouTubeSession(sid);
  if (!bundle) return;
  const access = encryptYouTubeBundle(bundle).encrypted;
  const refresh = bundle.refreshToken ? encryptYouTubeBundle({ accessToken: bundle.refreshToken, expiresAt: bundle.expiresAt }).encrypted : null;
  await dbQueryOne(
    `INSERT INTO youtube_connections (user_id, google_account_email, encrypted_access_token, encrypted_refresh_token, token_expires_at, granted_scopes)
     VALUES ($1, $2, $3, $4, to_timestamp($5 / 1000.0), $6)
     ON CONFLICT (user_id) DO UPDATE SET google_account_email = EXCLUDED.google_account_email,
       encrypted_access_token = EXCLUDED.encrypted_access_token, encrypted_refresh_token = EXCLUDED.encrypted_refresh_token,
       token_expires_at = EXCLUDED.token_expires_at, granted_scopes = EXCLUDED.granted_scopes, updated_at = NOW()
     RETURNING user_id`,
    [userId, bundle.googleEmail || null, access, refresh, bundle.expiresAt, (bundle.scope || '').split(' ').filter(Boolean)],
  );
}

async function getPersistentYouTubeAccessToken(req: AuthenticatedRequest): Promise<string | null> {
  const sid = await restoreYouTubeSession(req);
  if (!sid) return null;
  const token = await getValidYouTubeAccessToken(sid);
  if (token && req.appSessionUser?.uid) await persistYouTubeSession(req.appSessionUser.uid, sid);
  return token;
}

// Persist YouTube OAuth state in Neon so it survives Hostinger restarts
// and remains bound to the CreatorPilot user who initiated the connection.
async function ensureYouTubeOAuthStateSchema(): Promise<void> {
  // Keep the short-lived OAuth owner ID as text. The app_users.id column may
  // use a different PostgreSQL type (for example UUID), so a foreign key here
  // can prevent this table from being created. The state is still bound to the
  // authenticated user's exact ID and expires after ten minutes.
  await dbQuery(`CREATE TABLE IF NOT EXISTS youtube_oauth_states (
    state TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    nonce_hash TEXT NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`);
  await dbQuery('CREATE INDEX IF NOT EXISTS youtube_oauth_states_expires_at_idx ON youtube_oauth_states (expires_at)');
}

function hashOAuthNonce(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}

async function createPersistentYouTubeOAuthState(userId: string): Promise<{ state: string; nonce: string }> {
  await ensureYouTubeOAuthStateSchema();
  await dbQuery('DELETE FROM youtube_oauth_states WHERE expires_at <= NOW()');
  const state = crypto.randomBytes(32).toString('hex');
  const nonce = crypto.randomBytes(32).toString('hex');
  await dbQueryOne(
    `INSERT INTO youtube_oauth_states (state, user_id, nonce_hash, expires_at)
     VALUES ($1, $2, $3, NOW() + INTERVAL '10 minutes') RETURNING state`,
    [state, userId, hashOAuthNonce(nonce)],
  );
  return { state, nonce };
}

async function consumePersistentYouTubeOAuthState(
  state: string | undefined,
  nonce: string | undefined,
): Promise<string | null> {
  if (!state || !nonce) return null;
  await ensureYouTubeOAuthStateSchema();
  const row = await dbQueryOne<{ user_id: string; nonce_hash: string }>(
    `DELETE FROM youtube_oauth_states
     WHERE state = $1 AND nonce_hash = $2 AND expires_at > NOW()
     RETURNING user_id, nonce_hash`,
    [state, hashOAuthNonce(nonce)],
  );
  if (!row) return null;
  const expected = Buffer.from(row.nonce_hash, 'hex');
  const actual = Buffer.from(hashOAuthNonce(nonce), 'hex');
  if (expected.length !== actual.length || !crypto.timingSafeEqual(expected, actual)) return null;
  return row.user_id;
}

const YOUTUBE_SCOPES = [
  'openid',
  'email',
  'profile',
  'https://www.googleapis.com/auth/youtube.readonly',
  'https://www.googleapis.com/auth/yt-analytics.readonly',
].join(' ');

interface DailyTrendCache {
  updatedAt: string;
  niche: string;
  country: string;
  language: 'Kinyarwanda' | 'English';
  briefingMarkdown: string;
  sources: Array<{ url: string; title: string }>;
}

let cachedDailyTrends: DailyTrendCache | null = null;

async function refreshDailyTrendsBackground() {
  if (!process.env['GEMINI_API_KEY'] || process.env['GEMINI_API_KEY'] === 'MY_GEMINI_API_KEY') {
    return;
  }
  try {
    const res = await discoverTrendsAndUpdates({
      niche: 'YouTube Creator Economy & Tech',
      country: 'RW',
      language: 'Kinyarwanda',
    });
    cachedDailyTrends = {
      updatedAt: res.generatedAt,
      niche: 'YouTube Creator Economy & Tech',
      country: 'RW',
      language: 'Kinyarwanda',
      briefingMarkdown: res.briefingMarkdown,
      sources: res.sources,
    };
  } catch (err) {
    console.warn('Scheduled daily trend refresh skipped:', err instanceof Error ? err.message : err);
  }
}

const app = express();
app.set('trust proxy', 1);

app.use(
  helmet({
    contentSecurityPolicy: false,
    crossOriginEmbedderPolicy: false,
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  }),
);

// Stripe webhook requires the raw request body before JSON parsing
app.post('/api/billing/webhook', express.raw({ type: 'application/json' }), (req, res) => {
  try {
    const sig = req.headers['stripe-signature'];
    const signatureHeader = typeof sig === 'string' ? sig : undefined;
    const event = constructStripeWebhookEvent(req.body as Buffer, signatureHeader);
    console.log(`Verified Stripe webhook event: ${event.type} (${event.id})`);
    res.json({ received: true });
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : 'Invalid Stripe webhook signature',
    });
  }
});

// WhatsApp Cloud API webhook: verify Meta subscription and process signed events.
app.get('/api/whatsapp/webhook', (req, res) => {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];
  const expected = process.env['WHATSAPP_VERIFY_TOKEN'];
  if (mode === 'subscribe' && expected && typeof token === 'string' && token === expected && typeof challenge === 'string') {
    res.status(200).type('text/plain').send(challenge);
    return;
  }
  res.sendStatus(403);
});
app.post('/api/whatsapp/webhook', express.raw({ type: 'application/json', limit: '8mb' }), async (req, res) => {
  const appSecret = process.env['WHATSAPP_APP_SECRET'];
  const signature = req.header('x-hub-signature-256') || '';
  if (!appSecret || !Buffer.isBuffer(req.body) || !verifyWhatsAppSignature(req.body, signature, appSecret)) {
    res.sendStatus(401);
    return;
  }
  try {
    const payload = JSON.parse(req.body.toString('utf8'));
    await processWhatsAppWebhook(payload);
    res.sendStatus(200);
  } catch (error) {
    console.error('WhatsApp webhook processing failed:', error);
    res.status(500).json({ error: 'WhatsApp event processing failed. Meta may retry this event.' });
  }
});

app.use(express.json({ limit: '8mb' }));
app.use(cookieParser());
app.use(optionalAppSessionAuth);

// Keep a broad API safety limit, but do not let unrelated API traffic or
// shared-hosting IPs block the authenticated WhatsApp link-code action.
const apiLimiter = rateLimit({
  windowMs: 60 * 1000,
  // Shared-hosting deployments may serve multiple browser sessions behind
  // the same proxy IP. Keep a generous global ceiling and apply stricter
  // limits to sensitive write actions at their own routes.
  max: 600,
  standardHeaders: true,
  legacyHeaders: false,
  // Read-only GET/HEAD requests (including subscription status and
  // plan refresh) must not be blocked by the shared-IP write/API limiter.
  // Host proxies can also preserve or rewrite the mounted path, so match
  // both the Express path and original URL suffixes.
  skip: (req) => {
    if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') return true;
    const path = (req.originalUrl || req.url || req.path).split('?')[0];
    return [
      '/health',
      '/whatsapp/link-code',
      '/oauth/youtube/url',
      '/rwanda-billing/status',
      '/admin/rwanda-payments',
      '/billing/status',
    ].some((route) => path === route || path.endsWith(route));
  },
  message: { error: 'Rate limit exceeded. Please wait a moment and try again.' },
});
app.use('/api/', apiLimiter);

const whatsappLinkCodeLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many WhatsApp link-code requests. Please wait 10 minutes and try again.' },
});

const BASE_COOKIE_OPTIONS = {
  httpOnly: true,
  secure: true,
  sameSite: 'none' as const,
  path: '/',
};

const STATE_COOKIE_OPTIONS = {
  httpOnly: true,
  secure: true,
  sameSite: 'none' as const,
  path: '/auth/callback',
};

// Health Check Endpoint
app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'creatorpilot-ai',
    timestamp: new Date().toISOString(),
    capabilities: {
      openaiConfigured: Boolean(process.env['OPENAI_API_KEY']),
      aiPrimaryProvider: 'openai',
      aiFallbackProvider: 'gemini',
      aiProviders: { openai: Boolean(process.env['OPENAI_API_KEY']), gemini: Boolean(process.env['GEMINI_API_KEY'] && process.env['GEMINI_API_KEY'] !== 'MY_GEMINI_API_KEY') },
      geminiConfigured: Boolean(
        process.env['GEMINI_API_KEY'] && process.env['GEMINI_API_KEY'] !== 'MY_GEMINI_API_KEY',
      ),
      youtubeOAuthConfigured: Boolean(
        process.env['GOOGLE_CLIENT_ID'] && process.env['GOOGLE_CLIENT_SECRET'],
      ),
      youtubePublicKeyConfigured: Boolean(process.env['YOUTUBE_API_KEY']),
      resendConfigured: Boolean(process.env['RESEND_API_KEY'] && process.env['RESEND_FROM_EMAIL']),
      stripeConfigured: isStripeConfigured(),
      whatsappCloudConfigured: Boolean(process.env['WHATSAPP_ACCESS_TOKEN'] && process.env['WHATSAPP_PHONE_NUMBER_ID'] && process.env['WHATSAPP_APP_SECRET'] && process.env['WHATSAPP_VERIFY_TOKEN']),
    },
  });
});

// ==================================================
// Neon email/password authentication
// ==================================================
const scryptAsync = promisify(crypto.scrypt);
const hashSecret = (value: string) => crypto.createHash('sha256').update(value).digest('hex');

async function hashPassword(password: string) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = await scryptAsync(password, salt, 64) as Buffer;
  return `${salt}:${derived.toString('hex')}`;
}

async function verifyPassword(password: string, stored: string) {
  const [salt, key] = stored.split(':');
  if (!salt || !key) return false;
  const derived = await scryptAsync(password, salt, 64) as Buffer;
  const expected = Buffer.from(key, 'hex');
  return expected.length === derived.length && crypto.timingSafeEqual(expected, derived);
}

async function sendAuthEmail(to: string, subject: string, html: string) {
  const apiKey = process.env['RESEND_API_KEY'];
  const from = process.env['RESEND_FROM_EMAIL'];
  if (!apiKey || !from) {
    throw new Error('Email delivery is not configured. Add RESEND_API_KEY and RESEND_FROM_EMAIL in Hostinger.');
  }

  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ from, to: [to], subject, html }),
  });
  const result = await response.json().catch(() => ({})) as { message?: string; id?: string };
  if (!response.ok) {
    throw new Error(result.message || `Resend email delivery failed (HTTP ${response.status}).`);
  }
  return result;
}

async function createEmailAuthToken(userId: string, purpose: 'verify_email' | 'reset_password') {
  const token = crypto.randomBytes(32).toString('base64url');
  await dbQueryOne(
    `INSERT INTO email_auth_tokens (token_hash, user_id, purpose, expires_at)
     VALUES ($1, $2, $3, NOW() + ($4 * INTERVAL '1 minute')) RETURNING token_hash`,
    [hashSecret(token), userId, purpose, purpose === 'verify_email' ? 60 : 30],
  );
  return token;
}

app.post('/api/auth/password/register', async (req, res) => {
  const parsed = z.object({
    email: z.string().email().max(254),
    password: z.string().min(6).max(128),
    displayName: z.string().trim().min(1).max(100),
  }).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Enter a valid email, name, and password of at least 6 characters.' });
    return;
  }
  try {
    const email = parsed.data.email.toLowerCase();
    const existing = await dbQueryOne<{ id: string }>(
      'SELECT id FROM app_users WHERE LOWER(email) = $1 LIMIT 1',
      [email],
    );
    if (existing) {
      res.status(409).json({ error: 'An account with this email already exists. Sign in or use password recovery.' });
      return;
    }
    const passwordHash = await hashPassword(parsed.data.password);
    const user = await dbQueryOne<{ id: string }>(
      `INSERT INTO app_users (google_sub, email, password_hash, email_verified, display_name)
       VALUES (NULL, $1, $2, FALSE, $3) RETURNING id`,
      [email, passwordHash, parsed.data.displayName],
    );
    if (!user) throw new Error('Could not create account.');
    const token = await createEmailAuthToken(user.id, 'verify_email');
    const link = `${getAppUrl()}/api/auth/verify-email?token=${encodeURIComponent(token)}`;
    await sendAuthEmail(email, 'Verify your CreatorPilot AI account',
      `<p>Hello ${parsed.data.displayName.replace(/[&<>"]/g, '')},</p><p>Verify your email to activate your CreatorPilot AI account.</p><p><a href="${link}">Verify email address</a></p><p>This link expires in 60 minutes.</p>`);
    res.status(202).json({ success: true, verificationRequired: true, message: 'Account created. Check your email for the verification link.' });
  } catch (error) {
    console.error('Email registration failed:', error);
    res.status(503).json({ error: error instanceof Error ? error.message : 'Could not create account.' });
  }
});

app.post('/api/auth/password/login', async (req, res) => {
  const parsed = z.object({
    email: z.string().email().max(254),
    password: z.string().min(1).max(128),
  }).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Enter a valid email and password.' });
    return;
  }
  try {
    const user = await dbQueryOne<{ id: string; password_hash: string | null; email_verified: boolean }>(
      'SELECT id, password_hash, email_verified FROM app_users WHERE LOWER(email) = $1 LIMIT 1',
      [parsed.data.email.toLowerCase()],
    );
    if (!user?.password_hash || !(await verifyPassword(parsed.data.password, user.password_hash))) {
      res.status(401).json({ error: 'Email or password is incorrect.' });
      return;
    }
    if (!user.email_verified) {
      res.status(403).json({ error: 'Verify your email before signing in.' });
      return;
    }
    const sessionToken = await createAppSession(user.id, req);
    res.cookie(APP_SESSION_COOKIE, sessionToken, {
      ...APP_AUTH_COOKIE_OPTIONS,
      maxAge: 30 * 24 * 60 * 60 * 1000,
    });
    res.json({ success: true, redirectTo: '/channels/analyzer' });
  } catch (error) {
    console.error('Email sign-in failed:', error);
    res.status(503).json({ error: 'Sign-in service is temporarily unavailable. Check Neon configuration.' });
  }
});

app.post('/api/auth/password/forgot', async (req, res) => {
  const parsed = z.object({ email: z.string().email().max(254) }).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Enter a valid email address.' });
    return;
  }
  try {
    const user = await dbQueryOne<{ id: string }>(
      'SELECT id FROM app_users WHERE LOWER(email) = $1 AND password_hash IS NOT NULL LIMIT 1',
      [parsed.data.email.toLowerCase()],
    );
    if (user) {
      const token = await createEmailAuthToken(user.id, 'reset_password');
      const link = `${getAppUrl()}/login?resetToken=${encodeURIComponent(token)}`;
      await sendAuthEmail(parsed.data.email, 'Reset your CreatorPilot AI password',
        `<p>We received a request to reset your CreatorPilot AI password.</p><p><a href="${link}">Choose a new password</a></p><p>This link expires in 30 minutes. If you did not request this, ignore this email.</p>`);
    }
    res.json({ success: true, message: 'If an account exists for that email, a password reset link has been sent.' });
  } catch (error) {
    console.error('Password recovery email failed:', error);
    res.status(503).json({ error: error instanceof Error ? error.message : 'Could not send recovery email.' });
  }
});

app.post('/api/auth/password/reset', async (req, res) => {
  const parsed = z.object({
    token: z.string().min(20).max(200),
    password: z.string().min(6).max(128),
  }).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'The reset link or new password is invalid.' });
    return;
  }
  try {
    const token = await dbQueryOne<{ user_id: string }>(
      `DELETE FROM email_auth_tokens WHERE token_hash = $1 AND purpose = 'reset_password'
       AND expires_at > NOW() RETURNING user_id`,
      [hashSecret(parsed.data.token)],
    );
    if (!token) {
      res.status(400).json({ error: 'This password reset link is invalid or has expired.' });
      return;
    }
    await dbQueryOne(
      'UPDATE app_users SET password_hash = $1, updated_at = NOW() WHERE id = $2 RETURNING id',
      [await hashPassword(parsed.data.password), token.user_id],
    );
    res.json({ success: true, message: 'Password updated. You can now sign in.' });
  } catch (error) {
    console.error('Password reset failed:', error);
    res.status(503).json({ error: 'Could not update password. Please try again.' });
  }
});

app.get('/api/auth/verify-email', async (req, res) => {
  const tokenValue = typeof req.query['token'] === 'string' ? req.query['token'] : '';
  try {
    const token = await dbQueryOne<{ user_id: string }>(
      `DELETE FROM email_auth_tokens WHERE token_hash = $1 AND purpose = 'verify_email'
       AND expires_at > NOW() RETURNING user_id`,
      [hashSecret(tokenValue)],
    );
    if (!token) {
      res.redirect(`${getAppUrl()}/login?error=verification_link_invalid`);
      return;
    }
    await dbQueryOne(
      'UPDATE app_users SET email_verified = TRUE, updated_at = NOW() WHERE id = $1 RETURNING id',
      [token.user_id],
    );
    const sessionToken = await createAppSession(token.user_id, req);
    res.cookie(APP_SESSION_COOKIE, sessionToken, {
      ...APP_AUTH_COOKIE_OPTIONS,
      maxAge: 30 * 24 * 60 * 60 * 1000,
    });
    res.redirect(`${getAppUrl()}/channels/analyzer`);
  } catch (error) {
    console.error('Email verification failed:', error);
    res.redirect(`${getAppUrl()}/login?error=verification_failed`);
  }
});

// ==================================================
// CreatorPilot Google sign-in (separate from YouTube authorization)
// ==================================================
const APP_AUTH_COOKIE_OPTIONS = {
  httpOnly: true,
  secure: true,
  sameSite: 'lax' as const,
  path: '/',
};

app.get('/api/auth/google', async (req, res) => {
  try {
    if (!process.env['GOOGLE_CLIENT_ID'] || !process.env['GOOGLE_CLIENT_SECRET']) {
      res.status(503).json({ error: 'Google OAuth is not configured.', code: 'OAUTH_NOT_CONFIGURED' });
      return;
    }
    const { state, nonce } = await createGoogleOAuthState(req.query['returnTo']);
    res.cookie(APP_OAUTH_NONCE_COOKIE, nonce, {
      ...APP_AUTH_COOKIE_OPTIONS,
      maxAge: 10 * 60 * 1000,
    });
    const callbackUrl = process.env['GOOGLE_AUTH_CALLBACK_URL']?.trim()
      || `${getAppUrl()}/auth/google/callback`;
    const params = new URLSearchParams({
      client_id: process.env['GOOGLE_CLIENT_ID'],
      redirect_uri: callbackUrl,
      response_type: 'code',
      scope: 'openid email profile',
      state,
      nonce,
      prompt: 'select_account',
    });
    res.redirect(`${GOOGLE_AUTH_URL}?${params.toString()}`);
  } catch (error) {
    console.error('Google sign-in initialization failed:', error);
    res.status(503).json({ error: 'Could not start Google sign-in. Check Neon DATABASE_URL.' });
  }
});

app.get(['/auth/google/callback', '/auth/google/callback/'], async (req, res) => {
  const state = typeof req.query['state'] === 'string' ? req.query['state'] : '';
  const code = typeof req.query['code'] === 'string' ? req.query['code'] : '';
  const nonce = req.cookies?.[APP_OAUTH_NONCE_COOKIE] as string | undefined;
  res.clearCookie(APP_OAUTH_NONCE_COOKIE, APP_AUTH_COOKIE_OPTIONS);

  if (req.query['error'] || !state || !code || !nonce) {
    res.redirect(`${getAppUrl()}/login?error=google_sign_in_cancelled`);
    return;
  }

  try {
    const oauthState = await consumeGoogleOAuthState(state, nonce);
    if (!oauthState) {
      res.redirect(`${getAppUrl()}/login?error=invalid_or_expired_google_state`);
      return;
    }

    const callbackUrl = process.env['GOOGLE_AUTH_CALLBACK_URL']?.trim()
      || `${getAppUrl()}/auth/google/callback`;
    const tokenResponse = await fetch(GOOGLE_TOKEN_URL, {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        client_id: process.env['GOOGLE_CLIENT_ID'] || '',
        client_secret: process.env['GOOGLE_CLIENT_SECRET'] || '',
        code,
        redirect_uri: callbackUrl,
      }),
    });
    const tokenData = await tokenResponse.json() as {
      id_token?: string;
      error?: string;
      error_description?: string;
    };
    if (!tokenResponse.ok || !tokenData.id_token) {
      throw new Error(tokenData.error_description || tokenData.error || 'Google token exchange failed.');
    }

    const identity = await verifyGoogleIdToken(tokenData.id_token, nonce);
    const user = await dbQueryOne<{ id: string }>(
      `INSERT INTO app_users (google_sub, email, email_verified, display_name, avatar_url, last_login_at)
       VALUES ($1, $2, TRUE, $3, $4, NOW())
       ON CONFLICT (google_sub) DO UPDATE SET
         email = EXCLUDED.email,
         email_verified = TRUE,
         display_name = EXCLUDED.display_name,
         avatar_url = EXCLUDED.avatar_url,
         last_login_at = NOW(),
         updated_at = NOW()
       RETURNING id`,
      [identity.googleSub, identity.email, identity.displayName, identity.avatarUrl],
    );
    if (!user) throw new Error('Could not create or load CreatorPilot account.');

    const sessionToken = await createAppSession(user.id, req);
    res.cookie(APP_SESSION_COOKIE, sessionToken, {
      ...APP_AUTH_COOKIE_OPTIONS,
      maxAge: 30 * 24 * 60 * 60 * 1000,
    });
    res.redirect(`${getAppUrl()}${safeReturnPath(oauthState.return_path)}`);
  } catch (error) {
    console.error('CreatorPilot Google callback failed:', error);
    res.redirect(`${getAppUrl()}/login?error=google_sign_in_failed`);
  }
});

app.get('/api/auth/me', (req: AuthenticatedRequest, res) => {
  if (!req.appUser) {
    res.status(401).json({ authenticated: false, user: null });
    return;
  }
  res.json({
    authenticated: true,
    user: {
      id: req.appUser.id,
      email: req.appUser.email,
      emailVerified: req.appUser.email_verified,
      displayName: req.appUser.display_name,
      photoURL: req.appUser.avatar_url,
      preferredLanguage: req.appUser.preferred_language,
      plan: req.appUser.plan,
    },
  });
});

app.post('/api/auth/logout', async (req: AuthenticatedRequest, res) => {
  try {
    const token = req.cookies?.[APP_SESSION_COOKIE] as string | undefined;
    if (token) await revokeAppSession(token);
    res.clearCookie(APP_SESSION_COOKIE, APP_AUTH_COOKIE_OPTIONS);
    res.json({ success: true });
  } catch (error) {
    console.error('CreatorPilot logout failed:', error);
    res.status(500).json({ error: 'Could not sign out safely.' });
  }
});

// ==================================================
 // Neon workspace persistence (owner-scoped; replaces Firestore storage)
 // ==================================================
const WORKSPACE_COLLECTIONS = new Set([
  'users', 'youtube_channels', 'channel_audits', 'originality_reports',
  'copyright_cases', 'seo_generations', 'competitor_channels',
  'content_calendar', 'creator_projects', 'ai_conversations', 'ai_messages', 'notifications',
]);

function workspaceCollection(value: unknown): string | null {
  return typeof value === 'string' && WORKSPACE_COLLECTIONS.has(value) ? value : null;
}

app.get('/api/workspace/:collection', requireAuthenticatedAppUser, async (req: AuthenticatedRequest, res) => {
  const collection = workspaceCollection(req.params['collection']);
  const ownerId = req.appSessionUser?.uid;
  if (!collection || !ownerId) {
    res.status(400).json({ error: 'Invalid workspace collection.' });
    return;
  }
  const maxItems = Math.min(100, Math.max(1, Number(req.query['limit']) || 40));
  const parentId = typeof req.query['parentId'] === 'string' ? req.query['parentId'] : null;
  try {
    const rows = await dbQuery<{ id: string; data: Record<string, unknown>; created_at: string; updated_at: string }>(
      `SELECT id, data, created_at, updated_at FROM workspace_records
       WHERE owner_id = $1 AND collection = $2
       AND (($3::text IS NULL AND parent_id IS NULL) OR parent_id = $3)
       ORDER BY created_at DESC LIMIT $4`,
      [ownerId, collection, parentId, maxItems],
    );
    res.json({ records: rows.map((row) => ({
      ...row.data,
      ...(collection === 'users' ? { uid: ownerId } : {}),
      id: row.id,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    })) });
  } catch (error) {
    console.error('Workspace list failed:', error);
    res.status(503).json({ error: 'Workspace storage is unavailable. Check the Neon schema.' });
  }
});

app.post('/api/workspace/:collection', requireAuthenticatedAppUser, async (req: AuthenticatedRequest, res) => {
  const collection = workspaceCollection(req.params['collection']);
  const ownerId = req.appSessionUser?.uid;
  if (!collection || !ownerId || !req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
    res.status(400).json({ error: 'Invalid workspace record.' });
    return;
  }
  const id = typeof req.body.id === 'string' && req.body.id.length <= 180
    ? req.body.id : crypto.randomUUID();
  const parentId = typeof req.body.parentId === 'string' ? req.body.parentId : null;
  const { id: _id, ownerId: _owner, uid: _uid, parentId: _parent, createdAt: _created, updatedAt: _updated, ...data } = req.body;
  try {
    const row = await dbQueryOne<{ id: string; data: Record<string, unknown>; created_at: string; updated_at: string }>(
      `INSERT INTO workspace_records (id, owner_id, collection, parent_id, data)
       VALUES ($1, $2, $3, $4, $5::jsonb)
       ON CONFLICT (owner_id, collection, id) DO UPDATE
       SET parent_id = EXCLUDED.parent_id, data = EXCLUDED.data, updated_at = NOW()
       RETURNING id, data, created_at, updated_at`,
      [id, ownerId, collection, parentId, JSON.stringify(data)],
    );
    if (!row) throw new Error('No workspace row returned.');
    res.json({ record: { ...row.data, ...(collection === 'users' ? { uid: ownerId } : {}), id: row.id, createdAt: row.created_at, updatedAt: row.updated_at } });
  } catch (error) {
    console.error('Workspace save failed:', error);
    res.status(503).json({ error: 'Could not save this workspace record.' });
  }
});

app.patch('/api/workspace/:collection/:id', requireAuthenticatedAppUser, async (req: AuthenticatedRequest, res) => {
  const collection = workspaceCollection(req.params['collection']);
  const ownerId = req.appSessionUser?.uid;
  const id = req.params['id'];
  if (!collection || !ownerId || !id || !req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
    res.status(400).json({ error: 'Invalid workspace update.' });
    return;
  }
  const { id: _id, ownerId: _owner, uid: _uid, parentId: _parent, createdAt: _created, updatedAt: _updated, ...patch } = req.body;
  try {
    const row = await dbQueryOne<{ id: string; data: Record<string, unknown>; created_at: string; updated_at: string }>(
      `UPDATE workspace_records SET data = data || $1::jsonb, updated_at = NOW()
       WHERE owner_id = $2 AND collection = $3 AND id = $4
       RETURNING id, data, created_at, updated_at`,
      [JSON.stringify(patch), ownerId, collection, id],
    );
    if (!row) {
      res.status(404).json({ error: 'Workspace record not found.' });
      return;
    }
    res.json({ record: { ...row.data, id: row.id, createdAt: row.created_at, updatedAt: row.updated_at } });
  } catch (error) {
    console.error('Workspace update failed:', error);
    res.status(503).json({ error: 'Could not update this workspace record.' });
  }
});

app.delete('/api/workspace/:collection/:id', requireAuthenticatedAppUser, async (req: AuthenticatedRequest, res) => {
  const collection = workspaceCollection(req.params['collection']);
  const ownerId = req.appSessionUser?.uid;
  const id = req.params['id'];
  if (!collection || !ownerId || !id) {
    res.status(400).json({ error: 'Invalid workspace delete request.' });
    return;
  }
  try {
    const deleted = await dbQueryOne<{ id: string }>(
      'DELETE FROM workspace_records WHERE owner_id = $1 AND collection = $2 AND id = $3 RETURNING id',
      [ownerId, collection, id],
    );
    if (!deleted) {
      res.status(404).json({ error: 'Workspace record not found.' });
      return;
    }
    res.json({ success: true });
  } catch (error) {
    console.error('Workspace delete failed:', error);
    res.status(503).json({ error: 'Could not delete this workspace record.' });
  }
});

// ==================================================
// Google / YouTube OAuth 2.0 Flow (Server-Side)
// ==================================================
app.get('/api/oauth/youtube/url', requireAuthenticatedAppUser, async (req: AuthenticatedRequest, res) => {
  const clientId = process.env['GOOGLE_CLIENT_ID'];
  if (!clientId) {
    res.status(400).json({
      error:
        'GOOGLE_CLIENT_ID is not configured. Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in Settings > Secrets to connect YouTube accounts.',
      code: 'OAUTH_NOT_CONFIGURED',
    });
    return;
  }

  try {
  const userId = req.appSessionUser?.uid;
  if (!userId) {
    res.status(401).json({ error: 'Sign in to CreatorPilot AI before connecting YouTube.' });
    return;
  }
  const { state, nonce } = await createPersistentYouTubeOAuthState(userId);
  res.cookie(STATE_COOKIE_NAME, nonce, {
    ...STATE_COOKIE_OPTIONS,
    maxAge: 10 * 60 * 1000,
  });

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: getYouTubeRedirectUri(),
    response_type: 'code',
    scope: YOUTUBE_SCOPES,
    access_type: 'offline',
    prompt: 'consent',
    include_granted_scopes: 'true',
    state,
  });

  res.json({ url: `${GOOGLE_AUTH_URL}?${params.toString()}` });
  } catch (error) {
    console.error('YouTube OAuth state creation failed:', error);
    res.status(503).json({ error: 'Could not start YouTube connection. Check the Neon database connection.' });
  }
});

app.get(['/auth/callback', '/auth/callback/'], async (req, res) => {
  const error = typeof req.query['error'] === 'string' ? req.query['error'] : undefined;
  const code = typeof req.query['code'] === 'string' ? req.query['code'] : undefined;
  const state = typeof req.query['state'] === 'string' ? req.query['state'] : undefined;
  const stateNonce = req.cookies?.[STATE_COOKIE_NAME] as string | undefined;

  res.clearCookie(STATE_COOKIE_NAME, STATE_COOKIE_OPTIONS);

  if (error || !code) {
    res.status(400).type('html').send(renderOAuthCallbackHtml(false, error || 'Google authorization was cancelled.'));
    return;
  }

  let oauthUserId: string | null = null;
  try {
    oauthUserId = await consumePersistentYouTubeOAuthState(state, stateNonce);
  } catch (stateError) {
    console.error('YouTube OAuth state validation failed:', stateError);
    res.status(503).type('html').send(renderOAuthCallbackHtml(false, 'We could not verify this connection. Please return to CreatorPilot AI and try again.'));
    return;
  }
  if (!oauthUserId) {
    res.status(400).type('html').send(renderOAuthCallbackHtml(false, 'Invalid or expired OAuth state. Please start the YouTube connection again from CreatorPilot AI.'));
    return;
  }

  try {
    const tokenResp = await fetch(GOOGLE_TOKEN_URL, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        client_id: process.env['GOOGLE_CLIENT_ID'] || '',
        client_secret: process.env['GOOGLE_CLIENT_SECRET'] || '',
        code,
        redirect_uri: getYouTubeRedirectUri(),
      }),
    });

    const tokenData = (await tokenResp.json()) as {
      access_token?: string;
      refresh_token?: string;
      expires_in?: number;
      scope?: string;
      error?: string;
      error_description?: string;
    };

    if (!tokenResp.ok || !tokenData.access_token) {
      throw new Error(tokenData.error_description || tokenData.error || 'Token exchange failed');
    }

    let googleEmail: string | undefined;
    try {
      const userInfoRes = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
        headers: { Authorization: `Bearer ${tokenData.access_token}` },
      });
      if (userInfoRes.ok) {
        const uInfo = (await userInfoRes.json()) as { email?: string };
        googleEmail = uInfo.email;
      }
    } catch {
      // Optional userinfo enrichment
    }

    const sessionId = crypto.randomBytes(32).toString('hex');
    saveYouTubeSession(sessionId, {
      accessToken: tokenData.access_token,
      refreshToken: tokenData.refresh_token,
      expiresAt: Date.now() + (tokenData.expires_in ?? 3600) * 1000,
      scope: tokenData.scope,
      googleEmail,
    });
    // The one-time Neon state is bound to the authenticated user who started OAuth.
    // Do not depend on a cross-site popup preserving the app session cookie.
    await persistYouTubeSession(oauthUserId, sessionId);

    res.cookie(SESSION_COOKIE_NAME, sessionId, {
      ...BASE_COOKIE_OPTIONS,
      maxAge: 30 * 24 * 60 * 60 * 1000,
    });
    res.type('html').send(renderOAuthCallbackHtml(true));
  } catch (err) {
    console.error('YouTube OAuth callback error:', err);
    res
      .status(500)
      .type('html')
      .send(renderOAuthCallbackHtml(false, 'YouTube token exchange failed'));
  }
});

app.get('/api/oauth/youtube/status', async (req: AuthenticatedRequest, res) => {
  const sid = req.appSessionUser?.email_verified ? await restoreYouTubeSession(req) : null;
  const session = sid ? getYouTubeSession(sid) : null;
  res.json({
    connected: Boolean(session),
    googleEmail: session?.googleEmail ?? null,
    oauthConfigured: Boolean(
      process.env['GOOGLE_CLIENT_ID'] && process.env['GOOGLE_CLIENT_SECRET'],
    ),
    redirectUri: getYouTubeRedirectUri(),
  });
});

app.post('/api/oauth/youtube/disconnect', requireAuthenticatedAppUser, async (req, res) => {
  if (!isAllowedRequestOrigin(req.headers.origin)) {
    res.status(403).json({ error: 'Forbidden origin' });
    return;
  }
  const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  deleteYouTubeSession(sid);
  const ownerId = (req as AuthenticatedRequest).appSessionUser?.uid;
  if (ownerId) await dbQueryOne('DELETE FROM youtube_connections WHERE user_id = $1 RETURNING user_id', [ownerId]);
  res.clearCookie(SESSION_COOKIE_NAME, BASE_COOKIE_OPTIONS);
  res.json({ ok: true });
});

// ==================================================
// YouTube Data API v3 & Analytics API v2 Proxy Routes
// ==================================================
app.get('/api/youtube/my-channels', requireAuthenticatedAppUser, async (req, res) => {
  const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  const accessToken = await getPersistentYouTubeAccessToken(req as AuthenticatedRequest);
  if (!accessToken) {
    res.status(401).json({
      error: 'No active YouTube OAuth session. Connect your YouTube account first.',
      code: 'YOUTUBE_NOT_CONNECTED',
    });
    return;
  }
  try {
    const channels = await fetchAuthorizedChannels(accessToken);
    res.json({ channels });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load channels' });
  }
});

app.get('/api/youtube/my-videos', requireAuthenticatedAppUser, async (req, res) => {
  const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  const accessToken = await getPersistentYouTubeAccessToken(req as AuthenticatedRequest);
  if (!accessToken) {
    res.status(401).json({
      error: 'No active YouTube OAuth session. Connect your YouTube account first.',
      code: 'YOUTUBE_NOT_CONNECTED',
    });
    return;
  }
  try {
    const requestedChannelId =
      typeof req.query['channelId'] === 'string' ? req.query['channelId'].trim() : '';
    const channels = await fetchAuthorizedChannels(accessToken);
    const target =
      (requestedChannelId
        ? channels.find((c) => c.youtubeChannelId === requestedChannelId)
        : undefined) ?? channels[0];

    if (!target?.uploadsPlaylistId) {
      res.json({ videos: [] });
      return;
    }

    const videos = await fetchChannelRecentVideos(target.uploadsPlaylistId, { accessToken }, 20);
    res.json({ videos, youtubeChannelId: target.youtubeChannelId });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load videos' });
  }
});

app.get('/api/youtube/public-channel', requireAuthenticatedAppUser, async (req, res) => {
  const query = typeof req.query['q'] === 'string' ? req.query['q'] : '';
  if (!query.trim()) {
    res.status(400).json({ error: 'Provide a channel ID, @handle, or YouTube channel URL.' });
    return;
  }

  const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  const accessToken = await getPersistentYouTubeAccessToken(req as AuthenticatedRequest);
  const apiKey = process.env['YOUTUBE_API_KEY'];

  try {
    const channel = await fetchPublicChannelProfile(query, { accessToken, apiKey });
    const videos = channel.uploadsPlaylistId
      ? await fetchChannelRecentVideos(channel.uploadsPlaylistId, { accessToken, apiKey }, 15)
      : [];
    const repetition = detectMetadataRepetition(videos);
    const uploadWindows = analyzeUploadWindows(
      videos,
      typeof req.query['tz'] === 'string' ? req.query['tz'] : 'UTC',
    );
    res.json({ channel, videos, repetition, uploadWindows });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Channel lookup failed';
    const status = msg.includes('not configured') ? 400 : 404;
    res.status(status).json({ error: msg });
  }
});

app.get('/api/youtube/analytics', requireAuthenticatedAppUser, async (req, res) => {
  const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  const accessToken = await getPersistentYouTubeAccessToken(req as AuthenticatedRequest);
  if (!accessToken) {
    res.status(401).json({
      error: 'Connect your YouTube account via Google OAuth to view live YouTube Analytics.',
      code: 'YOUTUBE_NOT_CONNECTED',
    });
    return;
  }

  const end = new Date();
  const start = new Date(end.getTime() - 28 * 24 * 60 * 60 * 1000);
  const startDate =
    typeof req.query['startDate'] === 'string'
      ? req.query['startDate']
      : start.toISOString().slice(0, 10);
  const endDate =
    typeof req.query['endDate'] === 'string'
      ? req.query['endDate']
      : end.toISOString().slice(0, 10);

  try {
    const analytics = await fetchYouTubeAnalyticsReport(accessToken, startDate, endDate);
    res.json({ analytics });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Analytics fetch failed' });
  }
});

app.get('/api/youtube/trending', requireAuthenticatedAppUser, async (req, res) => {
  const regionCode = typeof req.query['region'] === 'string' ? req.query['region'] : 'US';
  const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  const accessToken = await getPersistentYouTubeAccessToken(req as AuthenticatedRequest);
  const apiKey = process.env['YOUTUBE_API_KEY'];

  try {
    const videos = await fetchMostPopularYouTubeVideos(regionCode, { accessToken, apiKey });
    res.json({ videos, regionCode });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to fetch trends' });
  }
});

// ==================================================
// Gemini AI Endpoints
// ==================================================
function getRequestAiLanguage(req: express.Request, explicitLanguage?: string) {
  const headerVal = typeof req.headers['x-ai-language'] === 'string' ? req.headers['x-ai-language'] : undefined;
  return resolveTargetLanguage(explicitLanguage || headerVal);
}

const auditSchema = z.object({
  channelTitle: z.string().min(1).max(160),
  subscribers: z.number().nonnegative(),
  totalViews: z.number().nonnegative(),
  videoCount: z.number().nonnegative(),
  avgCtr: z.number().min(0).max(100).optional(),
  avgRetention: z.number().min(0).max(100).optional(),
  language: z.string().max(40).optional(),
  recentVideos: z
    .array(
      z.object({
        title: z.string().max(200),
        views: z.number().nonnegative(),
        likes: z.number().nonnegative(),
        comments: z.number().nonnegative(),
        publishedAt: z.string(),
      }),
    )
    .max(25),
});

app.post('/api/ai/channel-audit', requireAuthenticatedAppUser, requirePaidSubscription, async (req, res) => {
  const parsed = auditSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid channel audit payload', details: parsed.error.flatten() });
    return;
  }
  res.status(200);
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();
  const send = (event: Record<string, unknown>) => {
    if (!res.writableEnded) res.write(`data: ${JSON.stringify(event)}\n\n`);
  };
  try {
    send({ type: 'progress', stage: 'started', message: 'Channel data received. Preparing the 9-section audit...' });
    const language = getRequestAiLanguage(req, parsed.data.language);
    const report = await generateChannelAuditReport(
      { ...parsed.data, language },
      (event) => send({ type: 'progress', ...event }),
    );
    send({ type: 'complete', report, message: 'Audit completed successfully.' });
  } catch (err) {
    send({ type: 'error', error: err instanceof Error ? err.message : 'Channel audit failed' });
  } finally {
    if (!res.writableEnded) res.end();
  }
});

const reusedSchema = z.object({
  videoTitle: z.string().min(1).max(200),
  description: z.string().max(5000).default(''),
  transcript: z.string().max(12000).default(''),
  existingTitles: z.array(z.string().max(200)).max(20).default([]),
  productionNotes: z.string().max(4000).default(''),
  language: z.string().max(40).optional(),
});


const reusedDiscoverSchema = z.object({
  channel: z.string().min(1).max(300),
  language: z.string().max(40).optional(),
});
app.post('/api/ai/reused-content/discover', requireAuthenticatedAppUser, requirePaidSubscription, async (req, res) => {
  const parsed = reusedDiscoverSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Provide a YouTube channel ID or channel URL.' });
    return;
  }
  try {
    const accessToken = await getPersistentYouTubeAccessToken(req as AuthenticatedRequest);
    const apiKey = process.env['YOUTUBE_API_KEY'];
    const channel = await fetchPublicChannelProfile(parsed.data.channel, { accessToken, apiKey });
    const videos = channel.uploadsPlaylistId
      ? await fetchChannelRecentVideos(channel.uploadsPlaylistId, { accessToken, apiKey }, 12)
      : [];
    if (!videos.length) {
      res.json({ channel, scannedVideos: 0, analyzedVideos: 0, matches: [], message: 'No public uploads were available to inspect.' });
      return;
    }

    const language = getRequestAiLanguage(req, parsed.data.language);
    const sourceVideos = videos.slice(0, 4);
    const metadataCandidates = await discoverSimilarPublicVideos(channel, sourceVideos, { accessToken, apiKey });
    const pairs = sourceVideos.flatMap((source) =>
      metadataCandidates.filter((candidate) => candidate.sourceVideoId === source.id).slice(0, 2),
    );
    const uniqueVideoUrls = [...new Set([
      ...sourceVideos.map((video) => `https://www.youtube.com/watch?v=${video.id}`),
      ...pairs.map((pair) => pair.candidateUrl),
    ])];

    const fingerprints = new Map<string, Awaited<ReturnType<typeof analyzePublicYouTubeVideo>>>();
    const analysisErrors: Array<{ videoUrl: string; error: string }> = [];
    // Keep concurrency low to respect Gemini rate limits and avoid overloading the hosting service.
    for (let offset = 0; offset < uniqueVideoUrls.length; offset += 2) {
      const batch = uniqueVideoUrls.slice(offset, offset + 2);
      const outcomes = await Promise.all(batch.map(async (videoUrl) => {
        try {
          const fingerprint = await analyzePublicYouTubeVideo(videoUrl, language);
          fingerprints.set(videoUrl, fingerprint);
        } catch (error) {
          analysisErrors.push({
            videoUrl,
            error: error instanceof Error ? error.message : 'Video analysis failed.',
          });
        }
      }));
      void outcomes;
    }

    const comparablePairs = pairs.filter((pair) =>
      fingerprints.has(pair.sourceUrl) && fingerprints.has(pair.candidateUrl),
    );
    const comparisonSchema = {
      type: 'object',
      properties: {
        findings: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              candidateVideoId: { type: 'string' },
              likelihood: { type: 'string', enum: ['low', 'possible', 'strong'] },
              similarityScore: { type: 'integer' },
              visualSimilarity: { type: 'string', enum: ['low', 'possible', 'strong'] },
              audioSimilarity: { type: 'string', enum: ['low', 'possible', 'strong'] },
              reason: { type: 'string' },
              evidence: { type: 'array', items: { type: 'string' } },
            },
            required: ['candidateVideoId', 'likelihood', 'similarityScore', 'visualSimilarity', 'audioSimilarity', 'reason', 'evidence'],
          },
        },
      },
      required: ['findings'],
    };

    let findings: Array<{
      candidateVideoId: string;
      likelihood: 'low' | 'possible' | 'strong';
      similarityScore: number;
      visualSimilarity: 'low' | 'possible' | 'strong';
      audioSimilarity: 'low' | 'possible' | 'strong';
      reason: string;
      evidence: string[];
    }> = [];

    if (comparablePairs.length) {
      const comparison = await generateJsonWithFallback<{ findings: typeof findings }>(
        `You are a cautious audiovisual similarity analyst. Respond in ${language}. Compare the supplied independently generated video fingerprints. Look for matching shot sequences, distinctive objects/actions, spoken phrases, narration, music, sound effects and timing. A shared topic or generic scene is not enough. SimilarityScore is an evidence-strength score from 0 to 100, NOT a probability and NOT a legal conclusion. Use strong only for multiple distinctive matching audio/visual details. Never invent timestamps, quotes or evidence. Return only candidateVideoId values included in the pairs.`,
        JSON.stringify(comparablePairs.map((pair) => ({
          candidateVideoId: pair.candidateVideoId,
          source: fingerprints.get(pair.sourceUrl),
          candidate: fingerprints.get(pair.candidateUrl),
          metadata: { sourceTitle: pair.sourceTitle, candidateTitle: pair.candidateTitle, candidateChannelTitle: pair.candidateChannelTitle },
        }))),
        comparisonSchema,
      );
      findings = comparison.findings;
    }

    const candidateMap = new Map(pairs.map((item) => [item.candidateVideoId, item]));
    const matches = findings.flatMap((finding) => {
      const item = candidateMap.get(finding.candidateVideoId);
      return item ? [{ ...item, ...finding }] : [];
    }).sort((a, b) => b.similarityScore - a.similarityScore);

    res.json({
      channel: { id: channel.youtubeChannelId, title: channel.title, url: `https://www.youtube.com/channel/${channel.youtubeChannelId}` },
      scannedVideos: sourceVideos.length,
      analyzedVideos: fingerprints.size,
      candidateVideosCompared: comparablePairs.length,
      matches,
      analysisErrors,
      analysisMode: 'Gemini audiovisual review of public YouTube URLs, with public-search candidate discovery.',
      limitations: 'This is a bounded scan of up to 4 recent channel uploads and up to 2 public search candidates per upload. Gemini analyzes the accessible audio and sampled video content; YouTube does not expose its private Content ID database or every video on the platform. Similarity scores are evidence-strength estimates, not 100% guarantees, copyright rulings, or proof of infringement. Expand the scan in additional batches and manually verify important findings.',
    });
  } catch (err) {
    console.error('[reused-content/discover] failed:', err);
    const message = err instanceof Error ? err.message : 'Reused-content discovery failed.';
    const status = /not configured|valid YouTube channel|channel matched/i.test(message) ? 400 : 502;
    if (!res.headersSent) res.status(status).json({ error: message });
  }
});

app.post('/api/ai/reused-content', requireAuthenticatedAppUser, requirePaidSubscription, async (req, res) => {
  const parsed = reusedSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid input for reused content check' });
    return;
  }
  try {
    const language = getRequestAiLanguage(req, parsed.data.language);
    const analysis = await analyzeReusedContentRisk({ ...parsed.data, language });
    res.json({ analysis });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Analysis failed' });
  }
});

const copyrightSchema = z.object({
  caseType: z.enum([
    'content_id_claim',
    'copyright_takedown',
    'copyright_strike',
    'monetization_restriction',
  ]),
  videoTitle: z.string().min(1).max(200),
  claimant: z.string().max(200).default(''),
  notificationText: z.string().min(5).max(8000),
  ownershipNotes: z.string().max(4000).default(''),
  evidenceProvided: z.string().max(4000).default(''),
  language: z.string().max(40).optional(),
});

app.post('/api/ai/copyright-assist', requireAuthenticatedAppUser, requirePaidSubscription, async (req, res) => {
  const parsed = copyrightSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please supply valid notification text and video title.' });
    return;
  }
  try {
    const language = getRequestAiLanguage(req, parsed.data.language);
    const assistance = await generateCopyrightAssistance({ ...parsed.data, language });
    res.json({ assistance });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Copyright analysis failed' });
  }
});

const growthSchema = z.object({
  videoTitle: z.string().min(1).max(200),
  impressions: z.number().nonnegative(),
  ctr: z.number().min(0).max(100),
  avgRetention: z.number().min(0).max(100),
  avgViewDurationSeconds: z.number().nonnegative(),
  trafficSources: z.string().max(1000).default(''),
  returningVsNew: z.string().max(500).default(''),
  notes: z.string().max(2000).default(''),
  language: z.string().max(40).optional(),
});

app.post('/api/ai/growth-optimize', requireAuthenticatedAppUser, requirePaidSubscription, async (req, res) => {
  const parsed = growthSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid growth optimization metrics.' });
    return;
  }
  try {
    const language = getRequestAiLanguage(req, parsed.data.language);
    const optimization = await generateGrowthOptimization({ ...parsed.data, language });
    res.json({ optimization });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Optimization failed' });
  }
});

const seoSchema = z.object({
  topic: z.string().min(2).max(300),
  scriptOrNotes: z.string().max(8000).default(''),
  category: z.string().max(80).default('Education / Tech'),
  targetAudience: z.string().max(200).default('Creators and general viewers'),
  language: z.string().max(40).optional(),
  targetCountry: z.string().max(40).default('Rwanda'),
  primaryKeyword: z.string().min(1).max(120),
  format: z.string().max(40).default('Long-form 16:9'),
  timestamps: z.string().max(2000).optional(),
  links: z.string().max(1000).optional(),
});

app.post('/api/ai/seo-generate', requireAuthenticatedAppUser, requirePaidSubscription, async (req, res) => {
  const parsed = seoSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Topic and primary keyword are required.' });
    return;
  }
  try {
    const language = getRequestAiLanguage(req, parsed.data.language);
    const seo = await generateSeoBundle({ ...parsed.data, language });
    res.json({ seo });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'SEO generation failed' });
  }
});

const competitorGapSchema = z.object({
  ownChannelTitle: z.string().min(1).max(160),
  ownNiche: z.string().max(160).default('YouTube Creator'),
  language: z.string().max(40).optional(),
  competitors: z
    .array(
      z.object({
        title: z.string().min(1).max(160),
        subscribers: z.number().nonnegative(),
        views: z.number().nonnegative(),
        videoCount: z.number().nonnegative(),
        uploadsPerMonth: z.number().nonnegative(),
      }),
    )
    .min(1)
    .max(10),
});

app.post('/api/ai/competitor-gap', requireAuthenticatedAppUser, requirePaidSubscription, async (req, res) => {
  const parsed = competitorGapSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Add at least one competitor channel to analyze gaps.' });
    return;
  }
  try {
    const language = getRequestAiLanguage(req, parsed.data.language);
    const report = await generateCompetitorGapReport({ ...parsed.data, language });
    res.json({ report });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Gap analysis failed' });
  }
});

const contentPlanSchema = z.object({
  niche: z.string().min(2).max(160),
  goal: z.string().min(2).max(300),
  cadencePerWeek: z.number().min(1).max(14),
  country: z.string().max(40).default('RW'),
  language: z.string().max(40).optional(),
});

app.post('/api/ai/content-plan', requireAuthenticatedAppUser, requirePaidSubscription, async (req, res) => {
  const parsed = contentPlanSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid content planning parameters.' });
    return;
  }
  try {
    const language = getRequestAiLanguage(req, parsed.data.language);
    const plan = await generateContentPlanIdeas({ ...parsed.data, language });
    res.json({ plan });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Content plan failed' });
  }
});


app.get('/api/ai/research-skills', requireAuthenticatedAppUser, (_req, res) => {
  res.json({
    skills: RESEARCH_SKILLS.map(({ id, name, category, description, requires }) => ({ id, name, category, description, requires })),
    provider: 'YouTube Data API v3 + OpenAI/Gemini',
    externalResearchSubscriptionRequired: false,
  });
});

const researchSkillSchema = z.object({
  skillId: z.string().min(2).max(60),
  topic: z.string().max(180).optional(),
  channel: z.string().max(300).optional(),
  videoUrl: z.string().url().max(500).optional(),
  transcript: z.string().max(30000).optional(),
  language: z.string().max(40).optional(),
  country: z.string().max(2).optional(),
  provider: z.enum(['auto', 'openai', 'gemini']).default('auto'),
});

app.post('/api/ai/research-skills/run', requireAuthenticatedAppUser, requirePaidSubscription, async (req: AuthenticatedRequest, res) => {
  const parsed = researchSkillSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Provide a valid research skill and a topic or channel.' });
    return;
  }
  const skill = getResearchSkill(parsed.data.skillId);
  if (!skill) {
    res.status(404).json({ error: 'Research skill not found.' });
    return;
  }
  const hasChannel = Boolean(parsed.data.channel?.trim());
  const hasTopic = Boolean(parsed.data.topic?.trim());
  if ((skill.requires === 'channel' && !hasChannel) ||
      (skill.requires === 'topic' && !hasTopic) ||
      (skill.requires === 'video' && !parsed.data.videoUrl && !parsed.data.transcript) ||
      (skill.requires === 'channel_or_topic' && !hasChannel && !hasTopic)) {
    res.status(400).json({ error: 'This research skill needs the required channel, topic, or video input.' });
    return;
  }
  try {
    const auth = {
      accessToken: await getPersistentYouTubeAccessToken(req),
      apiKey: process.env['YOUTUBE_API_KEY'],
    };
    const language = getRequestAiLanguage(req, parsed.data.language);
    let channelProfile: Awaited<ReturnType<typeof fetchPublicChannelProfile>> | null = null;
    let videos: Awaited<ReturnType<typeof fetchChannelRecentVideos>> = [];
    if (hasChannel) {
      channelProfile = await fetchPublicChannelProfile(parsed.data.channel!, auth);
      videos = channelProfile.uploadsPlaylistId
        ? await fetchChannelRecentVideos(channelProfile.uploadsPlaylistId, auth, 12)
        : [];
    } else if (hasTopic) {
      videos = await searchPublicYouTubeVideos(parsed.data.topic!, auth, 15);
    } else if (parsed.data.videoUrl) {
      const match = parsed.data.videoUrl.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|shorts\/|embed\/))([A-Za-z0-9_-]{11})/);
      if (match?.[1]) videos = await searchPublicYouTubeVideos(match[1], auth, 1);
    }
    const comments: Array<{ videoTitle: string; text: string; likeCount: number; publishedAt: string }> = [];
    if (skill.id === 'comment-mining') {
      for (const video of videos.slice(0, 3)) {
        try {
          const rows = await fetchPublicVideoComments(video.id, auth, 15);
          comments.push(...rows.map((comment) => ({ videoTitle: video.title, ...comment })));
        } catch {
          // Comments may be disabled or unavailable for individual videos.
        }
      }
    }
    const sourceData = {
      channel: channelProfile ? {
        id: channelProfile.youtubeChannelId, title: channelProfile.title, handle: channelProfile.handle,
        description: channelProfile.description, country: channelProfile.country,
        publishedAt: channelProfile.publishedAt, subscriberCount: channelProfile.subscriberCount,
        totalViews: channelProfile.viewCount, videoCount: channelProfile.videoCount,
        publicChannelUrl: 'https://www.youtube.com/channel/' + channelProfile.youtubeChannelId,
      } : null,
      videos: videos.map((video) => ({
        id: video.id, title: video.title, description: video.description.slice(0, 1800),
        publishedAt: video.publishedAt, views: video.views, likes: video.likes,
        comments: video.comments, durationSeconds: video.durationSeconds,
        tags: video.tags.slice(0, 15), url: 'https://www.youtube.com/watch?v=' + video.id,
      })),
      publicComments: comments,
      userProvidedTranscript: parsed.data.transcript || null,
      dataSource: 'YouTube Data API v3 public metadata and comments; Gemini analysis',
      sampledVideoCount: videos.length,
    };
    const report = await runResearchSkillWithGemini({
      skillName: skill.name,
      workflow: skill.workflow,
      topic: parsed.data.topic,
      channelTitle: channelProfile?.title,
      language,
      sourceData,
      provider: parsed.data.provider,
    });
    res.json({
      skill: { id: skill.id, name: skill.name, category: skill.category },
      report,
      source: { provider: 'YouTube Data API v3 + Gemini', videoCount: videos.length, commentCount: comments.length },
      generatedAt: new Date().toISOString(),
      notice: 'Research is based on the public sample returned by YouTube API and supplied text. It is not a complete YouTube-wide scan or an official YouTube policy decision.',
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Research skill failed.';
    res.status(502).json({ error: message });
  }
});



const creatorWorkspaceAiSchema = z.object({
  action: z.enum(['idea', 'script', 'seo', 'thumbnail']),
  title: z.string().max(300).default(''),
  idea: z.string().max(12000).default(''),
  format: z.enum(['long_form', 'shorts', 'live']).default('long_form'),
  script: z.string().max(30000).default(''),
  seoTitle: z.string().max(500).default(''),
  description: z.string().max(12000).default(''),
  tags: z.string().max(3000).default(''),
  thumbnailBrief: z.string().max(8000).default(''),
  language: z.string().max(40).optional(),
  provider: z.enum(['auto', 'openai', 'gemini']).default('auto'),
});

app.post('/api/creator/workspace/generate', requireAuthenticatedAppUser, requirePaidSubscription, async (req: AuthenticatedRequest, res) => {
  const parsed = creatorWorkspaceAiSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Check the video project details and try again.' });
    return;
  }
  try {
    const input = parsed.data;
    const language = getRequestAiLanguage(req, input.language);
    const schemas: Record<typeof input.action, Record<string, unknown>> = {
      idea: {
        type: 'object', properties: {
          title: { type: 'string' }, idea: { type: 'string' }, hook: { type: 'string' },
          outline: { type: 'array', items: { type: 'string' } }, audience: { type: 'string' },
        }, required: ['title', 'idea', 'hook', 'outline', 'audience'],
      },
      script: {
        type: 'object', properties: {
          script: { type: 'string' }, suggestedTitle: { type: 'string' },
        }, required: ['script', 'suggestedTitle'],
      },
      seo: {
        type: 'object', properties: {
          seoTitle: { type: 'string' }, description: { type: 'string' },
          tags: { type: 'array', items: { type: 'string' } },
        }, required: ['seoTitle', 'description', 'tags'],
      },
      thumbnail: {
        type: 'object', properties: {
          thumbnailBrief: { type: 'string' }, textOverlay: { type: 'string' },
          composition: { type: 'string' }, visualPrompt: { type: 'string' },
        }, required: ['thumbnailBrief', 'textOverlay', 'composition', 'visualPrompt'],
      },
    };
    const instructions: Record<typeof input.action, string> = {
      idea: 'Develop one strong, original YouTube video concept. Include a compelling hook, practical outline and target audience. Avoid guaranteed view or revenue claims.',
      script: 'Write a complete, original and speakable YouTube script with hook, intro, clear sections, transitions, examples and natural CTA. Match the requested video format and avoid fabricated facts.',
      seo: 'Create an honest searchable title, useful natural description and relevant tags. Do not keyword-stuff or promise outcomes the video does not deliver.',
      thumbnail: 'Create a clear actionable thumbnail design brief with focal subject, emotion, composition, contrast, short overlay text and an image-generation prompt. Do not claim CTR predictions.',
    };
    const result = await generateJsonWithFallback<Record<string, unknown>>(
      'You are CreatorPilot AI, an expert YouTube production partner. Respond entirely in ' + language + '. ' + instructions[input.action] + ' Return valid JSON only.',
      JSON.stringify({
        action: input.action, title: input.title, initialIdea: input.idea,
        format: input.format, existingScript: input.script,
        existingSeo: { title: input.seoTitle, description: input.description, tags: input.tags },
        existingThumbnail: input.thumbnailBrief,
      }),
      schemas[input.action],
      undefined,
      input.provider,
    );
    res.json({ action: input.action, result, generatedAt: new Date().toISOString() });
  } catch (error) {
    res.status(502).json({ error: error instanceof Error ? error.message : 'AI generation failed.' });
  }
});

const commentStudioSchema = z.object({
  videoUrl: z.string().url().max(500),
  language: z.string().max(40).optional(),
  provider: z.enum(['auto', 'openai', 'gemini']).default('auto'),
});

app.post('/api/creator/comments/analyze', requireAuthenticatedAppUser, requirePaidSubscription, async (req: AuthenticatedRequest, res) => {
  const parsed = commentStudioSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Enter a valid public YouTube video URL.' });
    return;
  }
  try {
    const url = new URL(parsed.data.videoUrl);
    if (!['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtu.be'].includes(url.hostname.toLowerCase())) {
      res.status(400).json({ error: 'Only YouTube video links are supported.' });
      return;
    }
    const videoId = url.hostname.toLowerCase() === 'youtu.be'
      ? url.pathname.split('/').filter(Boolean)[0]
      : url.searchParams.get('v') || url.pathname.match(/\/(?:shorts|embed)\/([A-Za-z0-9_-]{11})/)?.[1];
    if (!videoId || !/^[A-Za-z0-9_-]{11}$/.test(videoId)) {
      res.status(400).json({ error: 'Could not read a valid YouTube video ID from that link.' });
      return;
    }
    const auth = {
      accessToken: await getPersistentYouTubeAccessToken(req),
      apiKey: process.env['YOUTUBE_API_KEY'],
    };
    const comments = await fetchPublicVideoComments(videoId, auth, 40);
    if (!comments.length) {
      res.status(422).json({ error: 'No public comments were returned. Comments may be disabled, or the YouTube API key may be missing.' });
      return;
    }
    const language = getRequestAiLanguage(req, parsed.data.language);
    const schema = {
      type: 'object',
      properties: {
        sentimentOverview: { type: 'string' },
        audienceThemes: { type: 'array', items: { type: 'object', properties: {
          theme: { type: 'string' }, frequency: { type: 'string' }, example: { type: 'string' }
        }, required: ['theme', 'frequency', 'example'] } },
        audienceQuestions: { type: 'array', items: { type: 'string' } },
        replySuggestions: { type: 'array', items: { type: 'object', properties: {
          comment: { type: 'string' }, reply: { type: 'string' }, tone: { type: 'string' }
        }, required: ['comment', 'reply', 'tone'] } },
        nextVideoIdeas: { type: 'array', items: { type: 'string' } }
      },
      required: ['sentimentOverview', 'audienceThemes', 'audienceQuestions', 'replySuggestions', 'nextVideoIdeas']
    };
    const report = await generateJsonWithFallback<{
      sentimentOverview: string;
      audienceThemes: Array<{ theme: string; frequency: string; example: string }>;
      audienceQuestions: string[];
      replySuggestions: Array<{ comment: string; reply: string; tone: string }>;
      nextVideoIdeas: string[];
    }>(
      'You are CreatorPilot AI Community Manager. Analyze only the supplied public YouTube comments. Write all text in clear natural ' + language + '. Identify audience sentiment and recurring themes, extract real questions, draft kind and specific creator replies, and suggest video ideas grounded in audience requests. Never invent commenter details or claim this sample represents every viewer. Replies are drafts only; never claim to post them. Return JSON only.',
      JSON.stringify({ videoId, comments }),
      schema,
      undefined,
      parsed.data.provider,
    );
    res.json({
      videoId,
      sampledComments: comments.length,
      commentsAnalyzed: comments.length,
      report,
      provider: parsed.data.provider,
      generatedAt: new Date().toISOString(),
      notice: 'Analysis uses a relevance-sorted sample of up to 40 public top-level comments. Reply suggestions are drafts and are not posted automatically.',
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Comment analysis failed.';
    res.status(502).json({ error: message });
  }
});

app.get('/api/ai/trends/cached', requireAuthenticatedAppUser, (req, res) => {
  const requestedLang = getRequestAiLanguage(req);
  const matching =
    cachedDailyTrends && cachedDailyTrends.language === requestedLang ? cachedDailyTrends : null;
  res.json({ cached: matching });
});

const trendsSchema = z.object({
  niche: z.string().min(2).max(160),
  country: z.string().min(2).max(60),
  language: z.string().min(2).max(60).optional(),
});

app.post('/api/ai/trends', requireAuthenticatedAppUser, requirePaidSubscription, async (req, res) => {
  const parsed = trendsSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Specify niche, country, and language.' });
    return;
  }
  try {
    const language = getRequestAiLanguage(req, parsed.data.language);
    const result = await discoverTrendsAndUpdates({ ...parsed.data, language });
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Trend lookup failed' });
  }
});

const chatSchema = z.object({
  message: z.string().min(1).max(4000),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string().max(12000),
      }),
    )
    .max(20)
    .default([]),
  channelContext: z.string().max(4000).optional(),
  language: z.string().max(40).optional(),
  provider: z.enum(['auto', 'openai', 'gemini']).default('auto'),
});

app.post('/api/ai/chat', requireAuthenticatedAppUser, requirePaidSubscription, async (req, res) => {
  const parsed = chatSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Message cannot be empty.' });
    return;
  }

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');

  try {
    const language = getRequestAiLanguage(req, parsed.data.language);
    await streamCreatorAssistant({ ...parsed.data, language }, (delta) => {
      res.write(`data: ${JSON.stringify({ type: 'delta', text: delta })}\n\n`);
    });
    res.write(`data: ${JSON.stringify({ type: 'done' })}\n\n`);
    res.end();
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Assistant request failed';
    res.write(`data: ${JSON.stringify({ type: 'error', error: msg })}\n\n`);
    res.end();
  }
});

// ==================================================

const RWANDA_PLAN_PRICES = { pro: 10000, studio: 20000 } as const;
const RWANDA_ADMIN_WHATSAPP = '250791537354';
const RWANDA_MOMO_CODE = '935237';

async function ensureRwandaBillingSchema() {
  await dbQuery(`CREATE TABLE IF NOT EXISTS creatorpilot_payments (
    id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
    email TEXT NOT NULL, plan TEXT NOT NULL CHECK (plan IN ('pro','studio')),
    amount_rwf INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'pending'
      CHECK (status IN ('pending','proof_submitted','approved','rejected')),
    proof_data_url TEXT, proof_mime_type TEXT, admin_note TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    reviewed_at TIMESTAMPTZ, reviewed_by TEXT
  )`);
  await dbQuery(`CREATE TABLE IF NOT EXISTS creatorpilot_subscriptions (
    user_id TEXT PRIMARY KEY REFERENCES app_users(id) ON DELETE CASCADE,
    plan TEXT NOT NULL CHECK (plan IN ('pro','studio')), status TEXT NOT NULL DEFAULT 'active',
    starts_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), expires_at TIMESTAMPTZ NOT NULL,
    payment_id TEXT NOT NULL UNIQUE, updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`);
}
async function getRwandaSubscription(userId: string) {
  await ensureRwandaBillingSchema();
  return dbQueryOne<{ plan: 'pro' | 'studio'; status: string; expires_at: string }>(
    `SELECT plan,status,expires_at FROM creatorpilot_subscriptions
      WHERE user_id=$1 AND status='active' AND expires_at>NOW() LIMIT 1`, [userId]);
}
async function requirePaidSubscription(req: AuthenticatedRequest, res: express.Response, next: express.NextFunction) {
  try {
    if (!req.appSessionUser?.uid) { res.status(401).json({ error: 'Sign in first.', code: 'AUTH_REQUIRED' }); return; }
    if (!(await getRwandaSubscription(req.appSessionUser.uid))) {
      res.status(402).json({ error: 'Choose a subscription to use AI features.', code: 'SUBSCRIPTION_REQUIRED', redirectTo: '/billing' }); return;
    }
    next();
  } catch (error) { console.error('Subscription check failed:', error); res.status(503).json({ error: 'Subscription status is temporarily unavailable.' }); }
}
app.get('/api/rwanda-billing/status', requireAuthenticatedAppUser, async (req: AuthenticatedRequest, res) => {
  try { const active=await getRwandaSubscription(req.appSessionUser!.uid); res.json({plan:active?.plan||'free',status:active?.status||'none',expiresAt:active?.expires_at||null,momoCode:RWANDA_MOMO_CODE}); }
  catch { res.status(503).json({error:'Could not load subscription status.'}); }
});
app.post('/api/rwanda-billing/create', requireAuthenticatedAppUser, async (req: AuthenticatedRequest, res) => {
  const parsed=z.object({plan:z.enum(['pro','studio'])}).safeParse(req.body);
  if(!parsed.success||!req.appUser?.email){res.status(400).json({error:'Choose a valid plan.'});return;}
  try {
    await ensureRwandaBillingSchema(); const plan=parsed.data.plan;
    const paymentId='CP-'+crypto.randomBytes(6).toString('hex').toUpperCase();
    const amount=RWANDA_PLAN_PRICES[plan];
    await dbQuery('INSERT INTO creatorpilot_payments (id,user_id,email,plan,amount_rwf) VALUES ($1,$2,$3,$4,$5)',[paymentId,req.appSessionUser!.uid,req.appUser.email,plan,amount]);
    const message=['Muraho CreatorPilot AI Admin, ndifuza kwishyura ifatabuguzi.','Email: '+req.appUser.email,'Package: '+(plan==='pro'?'Creator Pro':'Media Studio'),'Amafaranga: '+amount.toLocaleString('en-US')+' RWF','MoMo Pay Code: '+RWANDA_MOMO_CODE,'Payment ID: '+paymentId].join('\\n');
    res.json({paymentId,amountRwf:amount,momoCode:RWANDA_MOMO_CODE,whatsappUrl:'https://wa.me/'+RWANDA_ADMIN_WHATSAPP+'?text='+encodeURIComponent(message)});
  } catch(error){console.error('Payment request failed:',error);res.status(503).json({error:'Could not start payment.'});}
});
app.post('/api/rwanda-billing/proof', requireAuthenticatedAppUser, async (req: AuthenticatedRequest, res) => {
  const parsed=z.object({paymentId:z.string().min(8).max(40),proofDataUrl:z.string().max(7_000_000).refine((v) => ['data:image/png;base64,','data:image/jpeg;base64,','data:image/webp;base64,'].some((prefix) => v.startsWith(prefix)))}).safeParse(req.body);
  if(!parsed.success){res.status(400).json({error:'Upload a valid payment screenshot.'});return;}
  try {
    await ensureRwandaBillingSchema();
    const row=await dbQueryOne<{id:string}>(`UPDATE creatorpilot_payments SET proof_data_url=$1,proof_mime_type=$2,status='proof_submitted',updated_at=NOW()
      WHERE id=$3 AND user_id=$4 AND status IN ('pending','rejected') RETURNING id`,
      [parsed.data.proofDataUrl,parsed.data.proofDataUrl.slice(5,parsed.data.proofDataUrl.indexOf(';')),parsed.data.paymentId,req.appSessionUser!.uid]);
    if(!row){res.status(404).json({error:'Payment request not found or already reviewed.'});return;}
    res.json({success:true,status:'proof_submitted'});
  }catch{res.status(503).json({error:'Could not submit payment proof.'});}
});
function isCreatorPilotAdmin(req: AuthenticatedRequest) {
  const email=process.env['CREATORPILOT_ADMIN_EMAIL']?.trim().toLowerCase();
  return Boolean(email&&req.appUser?.email?.toLowerCase()===email);
}
app.post('/api/whatsapp/link-code', requireAuthenticatedAppUser, whatsappLinkCodeLimiter, async (req: AuthenticatedRequest, res) => {
  try {
    const result = await issueWhatsAppLinkCode(req.appSessionUser!.uid);
    res.json({ success: true, ...result, instruction: 'Send LINK followed by this code to the official CreatorPilot AI WhatsApp number. The code expires in 10 minutes and can be used once.' });
  } catch (error) {
    console.error('WhatsApp link-code creation failed:', error);
    res.status(503).json({ error: 'Could not create a WhatsApp linking code.' });
  }
});

app.get('/api/admin/status', requireAuthenticatedAppUser, (req: AuthenticatedRequest, res) => {
  res.json({ isAdmin: isCreatorPilotAdmin(req) });
});

// WhatsApp inbox is restricted to the configured CreatorPilot administrator.
app.get('/api/admin/whatsapp/conversations', requireAuthenticatedAppUser, async (req: AuthenticatedRequest, res) => {
  if (!isCreatorPilotAdmin(req)) { res.status(403).json({ error: 'Admin access required.' }); return; }
  try { res.json({ conversations: await listWhatsAppConversations() }); }
  catch (error) { console.error('WhatsApp conversations failed:', error); res.status(503).json({ error: 'Could not load WhatsApp conversations.' }); }
});
app.get('/api/admin/whatsapp/messages/:phone', requireAuthenticatedAppUser, async (req: AuthenticatedRequest, res) => {
  if (!isCreatorPilotAdmin(req)) { res.status(403).json({ error: 'Admin access required.' }); return; }
  const phone = String(req.params['phone'] || '').replace(/[^0-9]/g, '');
  if (phone.length < 8 || phone.length > 18) { res.status(400).json({ error: 'Invalid WhatsApp phone number.' }); return; }
  try { res.json({ messages: await listWhatsAppMessages(phone) }); }
  catch (error) { console.error('WhatsApp messages failed:', error); res.status(503).json({ error: 'Could not load WhatsApp messages.' }); }
});
app.post('/api/admin/whatsapp/messages/:phone', requireAuthenticatedAppUser, async (req: AuthenticatedRequest, res) => {
  if (!isCreatorPilotAdmin(req)) { res.status(403).json({ error: 'Admin access required.' }); return; }
  const phone = String(req.params['phone'] || '').replace(/[^0-9]/g, '');
  const parsed = z.object({ message: z.string().trim().min(1).max(3900) }).safeParse(req.body);
  if (phone.length < 8 || phone.length > 18 || !parsed.success) { res.status(400).json({ error: 'Enter a valid phone number and message.' }); return; }
  try { await ensureWhatsAppSchema(); const ids = await saveWhatsAppManualReply(phone, parsed.data.message); res.json({ success: true, messageIds: ids }); }
  catch (error) { console.error('WhatsApp manual reply failed:', error); res.status(502).json({ error: error instanceof Error ? error.message : 'Could not send WhatsApp message.' }); }
});
app.get('/api/admin/rwanda-payments', requireAuthenticatedAppUser, async (req: AuthenticatedRequest,res)=>{
  if(!isCreatorPilotAdmin(req)){res.status(403).json({error:'Admin access required.'});return;}
  try{await ensureRwandaBillingSchema();const payments=await dbQuery('SELECT id,email,plan,amount_rwf,status,proof_data_url,created_at FROM creatorpilot_payments ORDER BY created_at DESC LIMIT 100');res.json({payments});}
  catch{res.status(503).json({error:'Could not load payment requests.'});}
});
app.post('/api/admin/rwanda-payments/:id/review', requireAuthenticatedAppUser, async (req: AuthenticatedRequest,res)=>{
  if(!isCreatorPilotAdmin(req)){res.status(403).json({error:'Admin access required.'});return;}
  const parsed=z.object({decision:z.enum(['approve','reject']),note:z.string().max(1000).optional()}).safeParse(req.body);
  if(!parsed.success){res.status(400).json({error:'Invalid review decision.'});return;}
  try{
    await ensureRwandaBillingSchema();
    const payment=await dbQueryOne<{id:string;user_id:string;plan:'pro'|'studio';status:string}>('SELECT id,user_id,plan,status FROM creatorpilot_payments WHERE id=$1',[req.params['id']]);
    if(!payment||payment.status!=='proof_submitted'){res.status(409).json({error:'Payment proof is not awaiting review.'});return;}
    if(parsed.data.decision==='approve') await dbQuery(`INSERT INTO creatorpilot_subscriptions(user_id,plan,status,starts_at,expires_at,payment_id)
      VALUES($1,$2,'active',NOW(),NOW()+INTERVAL '30 days',$3)
      ON CONFLICT(user_id) DO UPDATE SET plan=EXCLUDED.plan,status='active',starts_at=NOW(),expires_at=NOW()+INTERVAL '30 days',payment_id=EXCLUDED.payment_id,updated_at=NOW()`,
      [payment.user_id,payment.plan,payment.id]);
    await dbQuery('UPDATE creatorpilot_payments SET status=$1,admin_note=$2,reviewed_at=NOW(),reviewed_by=$3,updated_at=NOW() WHERE id=$4',
      [parsed.data.decision==='approve'?'approved':'rejected',parsed.data.note||null,req.appUser!.email,payment.id]);
    res.json({success:true,status:parsed.data.decision==='approve'?'approved':'rejected'});
  }catch(error){console.error('Admin review failed:',error);res.status(503).json({error:'Could not review payment.'});}
});

// Stripe Billing & Subscriptions
// ==================================================
app.get('/api/billing/status', requireAuthenticatedAppUser, async (req: AuthenticatedRequest, res) => {
  try {
    const status = await getUserSubscriptionStatus(req.appSessionUser!.uid);
    res.json(status);
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load billing status' });
  }
});

const checkoutSchema = z.object({
  plan: z.enum(['pro', 'studio']),
});

app.post(
  '/api/billing/create-checkout-session',
  requireAuthenticatedAppUser,
  async (req: AuthenticatedRequest, res) => {
    const parsed = checkoutSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Choose a valid subscription plan (pro or studio).' });
      return;
    }
    const email = req.appSessionUser?.email;
    if (!email) {
      res.status(400).json({ error: 'A verified account email is required to start billing.' });
      return;
    }
    try {
      const session = await createCheckoutSession({
        uid: req.appSessionUser!.uid,
        email,
        plan: parsed.data.plan,
        appUrl: getAppUrl(),
      });
      res.json(session);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to start Stripe Checkout';
      const status = message.includes('not configured') ? 400 : 500;
      res.status(status).json({ error: message });
    }
  },
);

const verifySessionSchema = z.object({
  sessionId: z.string().min(1).max(200),
});

app.post(
  '/api/billing/verify-session',
  requireAuthenticatedAppUser,
  async (req: AuthenticatedRequest, res) => {
    const parsed = verifySessionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid Stripe checkout session ID.' });
      return;
    }
    try {
      const status = await verifyCheckoutSessionForUser(
        parsed.data.sessionId,
        req.appSessionUser!.uid,
      );
      res.json(status);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Failed to verify checkout session',
      });
    }
  },
);

app.post(
  '/api/billing/portal-session',
  requireAuthenticatedAppUser,
  async (req: AuthenticatedRequest, res) => {
    try {
      const portal = await createBillingPortalSession({
        uid: req.appSessionUser!.uid,
        appUrl: getAppUrl(),
      });
      res.json(portal);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to open Stripe Billing Portal',
      });
    }
  },
);

app.post(
  '/api/notifications/test-email',
  requireAuthenticatedAppUser,
  async (req: AuthenticatedRequest, res) => {
    const recipient = req.appSessionUser?.email;
    if (!recipient) {
      res.status(400).json({ error: 'Your account does not have an email address.', configured: false });
      return;
    }
    try {
      await sendAuthEmail(
        recipient,
        'CreatorPilot AI email delivery test',
        '<p>Your CreatorPilot AI email delivery is working correctly through Resend.</p>',
      );
      res.json({
        ok: true,
        configured: true,
        recipient,
        message: 'A test email was sent successfully through Resend.',
      });
    } catch (error) {
      res.status(503).json({
        error: error instanceof Error ? error.message : 'Could not send test email through Resend.',
        configured: Boolean(process.env['RESEND_API_KEY'] && process.env['RESEND_FROM_EMAIL']),
      });
    }
  },
);

async function startServer() {
  const port = Number(process.env['PORT'] || 3000);

  if (process.env['NODE_ENV'] !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve('dist');
    app.use(express.static(distPath));
    app.get(/.*/, (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`CreatorPilot AI server listening on http://0.0.0.0:${port}`);
    // Schedule daily YouTube policy/trend briefing cache (non-blocking)
    setTimeout(() => {
      void refreshDailyTrendsBackground();
    }, 5000);
    setInterval(() => {
      void refreshDailyTrendsBackground();
    }, 24 * 60 * 60 * 1000);
  });
}

startServer();
