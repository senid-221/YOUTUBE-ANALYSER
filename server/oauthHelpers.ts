import crypto from 'node:crypto';

const STATE_TTL_MS = 10 * 60 * 1000;
const MAX_PENDING_STATES = 1000;
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
const MAX_SESSIONS = 5000;

export const STATE_COOKIE_NAME = 'cp_oauth_state_nonce';
export const SESSION_COOKIE_NAME = 'cp_youtube_session';

export interface YouTubeTokenBundle {
  accessToken: string;
  refreshToken?: string;
  expiresAt: number;
  scope?: string;
  googleEmail?: string;
}

interface PendingStateEntry {
  nonceHash: string;
  expiresAt: number;
}

interface EncryptedSessionRecord {
  ivHex: string;
  tagHex: string;
  ciphertextHex: string;
  expiresAt: number;
}

const globalStore = globalThis as typeof globalThis & {
  __cpEncryptionKey?: Buffer;
  __cpPendingStates?: Map<string, PendingStateEntry>;
  __cpEncryptedSessions?: Map<string, EncryptedSessionRecord>;
};

function getEncryptionKey(): Buffer {
  if (!globalStore.__cpEncryptionKey) {
    const rawSecret = process.env['SESSION_SECRET'];
    if (rawSecret && rawSecret.length >= 16) {
      globalStore.__cpEncryptionKey = crypto.createHash('sha256').update(rawSecret).digest();
    } else {
      globalStore.__cpEncryptionKey = crypto.randomBytes(32);
    }
  }
  return globalStore.__cpEncryptionKey;
}

const pendingStates = (globalStore.__cpPendingStates ??= new Map());
const encryptedSessions = (globalStore.__cpEncryptedSessions ??= new Map());

export function getAppUrl(): string {
  const raw = process.env['APP_URL'] || 'http://localhost:3000';
  return raw.replace(/\/+$/, '');
}

export function getExpectedOrigin(): string {
  return new URL(getAppUrl()).origin;
}

export function isAllowedRequestOrigin(originHeader: string | undefined): boolean {
  return Boolean(originHeader && originHeader === getExpectedOrigin());
}

export function getYouTubeRedirectUri(): string {
  const explicit = process.env['GOOGLE_CALLBACK_URL']?.trim();
  if (explicit) return explicit;
  return `${getAppUrl()}/auth/callback`;
}

function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}

export function createOAuthState(): { state: string; nonce: string } {
  const now = Date.now();
  for (const [key, entry] of pendingStates.entries()) {
    if (entry.expiresAt <= now) pendingStates.delete(key);
  }
  while (pendingStates.size >= MAX_PENDING_STATES) {
    const oldestKey = pendingStates.keys().next().value;
    if (!oldestKey) break;
    pendingStates.delete(oldestKey);
  }
  const state = crypto.randomBytes(32).toString('hex');
  const nonce = crypto.randomBytes(32).toString('hex');
  pendingStates.set(state, {
    nonceHash: sha256Hex(nonce),
    expiresAt: now + STATE_TTL_MS,
  });
  return { state, nonce };
}

export function consumeOAuthState(
  incomingState: string | undefined,
  cookieNonce: string | undefined,
): boolean {
  if (!incomingState || !cookieNonce) return false;
  const entry = pendingStates.get(incomingState);
  if (!entry) return false;
  pendingStates.delete(incomingState);
  if (entry.expiresAt <= Date.now()) return false;

  const expectedBuf = Buffer.from(entry.nonceHash, 'utf8');
  const actualBuf = Buffer.from(sha256Hex(cookieNonce), 'utf8');
  return (
    expectedBuf.length === actualBuf.length &&
    crypto.timingSafeEqual(expectedBuf, actualBuf)
  );
}

function encryptBundle(bundle: YouTubeTokenBundle): EncryptedSessionRecord {
  const key = getEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const plaintext = JSON.stringify(bundle);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return {
    ivHex: iv.toString('hex'),
    tagHex: tag.toString('hex'),
    ciphertextHex: encrypted.toString('hex'),
    expiresAt: Date.now() + SESSION_TTL_MS,
  };
}

function decryptBundle(record: EncryptedSessionRecord): YouTubeTokenBundle | null {
  try {
    const key = getEncryptionKey();
    const decipher = crypto.createDecipheriv(
      'aes-256-gcm',
      key,
      Buffer.from(record.ivHex, 'hex'),
    );
    decipher.setAuthTag(Buffer.from(record.tagHex, 'hex'));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(record.ciphertextHex, 'hex')),
      decipher.final(),
    ]);
    return JSON.parse(decrypted.toString('utf8')) as YouTubeTokenBundle;
  } catch {
    return null;
  }
}

export function saveYouTubeSession(sessionId: string, bundle: YouTubeTokenBundle): void {
  const now = Date.now();
  for (const [key, entry] of encryptedSessions.entries()) {
    if (entry.expiresAt <= now) encryptedSessions.delete(key);
  }
  while (encryptedSessions.size >= MAX_SESSIONS) {
    const oldestKey = encryptedSessions.keys().next().value;
    if (!oldestKey) break;
    encryptedSessions.delete(oldestKey);
  }
  encryptedSessions.set(sessionId, encryptBundle(bundle));
}

export function getYouTubeSession(sessionId: string | undefined): YouTubeTokenBundle | null {
  if (!sessionId) return null;
  const record = encryptedSessions.get(sessionId);
  if (!record) return null;
  if (record.expiresAt <= Date.now()) {
    encryptedSessions.delete(sessionId);
    return null;
  }
  return decryptBundle(record);
}

export function deleteYouTubeSession(sessionId: string | undefined): void {
  if (sessionId) encryptedSessions.delete(sessionId);
}

export async function getValidYouTubeAccessToken(
  sessionId: string | undefined,
): Promise<string | null> {
  if (!sessionId) return null;
  const bundle = getYouTubeSession(sessionId);
  if (!bundle) return null;

  // Refresh 2 minutes prior to expiry when refreshToken is present
  if (bundle.expiresAt > Date.now() + 120_000) {
    return bundle.accessToken;
  }

  if (!bundle.refreshToken) {
    return bundle.expiresAt > Date.now() ? bundle.accessToken : null;
  }

  const clientId = process.env['GOOGLE_CLIENT_ID'] || '';
  const clientSecret = process.env['GOOGLE_CLIENT_SECRET'] || '';
  if (!clientId || !clientSecret) return null;

  try {
    const resp = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        refresh_token: bundle.refreshToken,
        grant_type: 'refresh_token',
      }),
    });
    const data = (await resp.json()) as {
      access_token?: string;
      expires_in?: number;
      refresh_token?: string;
    };
    if (!resp.ok || !data.access_token) {
      return null;
    }
    const updated: YouTubeTokenBundle = {
      ...bundle,
      accessToken: data.access_token,
      refreshToken: data.refresh_token || bundle.refreshToken,
      expiresAt: Date.now() + (data.expires_in ?? 3600) * 1000,
    };
    saveYouTubeSession(sessionId, updated);
    return updated.accessToken;
  } catch {
    return null;
  }
}

export function renderOAuthCallbackHtml(success: boolean, errorMessage?: string): string {
  const payload = success
    ? { type: 'OAUTH_AUTH_SUCCESS' }
    : { type: 'OAUTH_AUTH_ERROR', error: errorMessage || 'Authentication failed' };
  const safeJson = JSON.stringify(payload).replace(/</g, '\\u003c');
  const heading = success ? 'YouTube account connected successfully!' : 'YouTube connection failed';
  const detail = success
    ? 'Your Google account has authorized CreatorPilot AI to access your YouTube channel. Your connection has been saved.'
    : (errorMessage || 'We could not complete the YouTube connection. Please return to CreatorPilot AI and try again.');
  const action = success ? 'Return to CreatorPilot AI' : 'Back to CreatorPilot AI';
  const safeDetail = detail.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

  return `<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width,initial-scale=1" />
    <meta name="theme-color" content="#070b14" />
    <title>CreatorPilot AI — YouTube Connection</title>
  </head>
  <body style="background:#070b14;color:#f1f5f9;font-family:system-ui,-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;display:grid;place-items:center;min-height:100vh;margin:0;padding:20px;box-sizing:border-box;">
    <main style="width:min(440px,100%);box-sizing:border-box;text-align:center;padding:34px 26px;border:1px solid rgba(59,130,246,.28);border-radius:22px;background:#0e1525;box-shadow:0 24px 80px rgba(0,0,0,.3);">
      <div aria-hidden="true" style="width:64px;height:64px;border-radius:50%;margin:0 auto 20px;display:grid;place-items:center;background:${success ? 'rgba(16,185,129,.13)' : 'rgba(245,158,11,.13)'};color:${success ? '#34d399' : '#fbbf24'};font-size:34px;font-weight:700;">${success ? '✓' : '!'}</div>
      <div style="font-size:11px;letter-spacing:3px;font-weight:700;color:#93c5fd;margin-bottom:14px;">CREATORPILOT AI</div>
      <h1 style="font-size:clamp(22px,5vw,28px);line-height:1.2;margin:0 0 12px;">${heading}</h1>
      <p style="font-size:15px;line-height:1.7;color:#a8b4c7;margin:0 0 26px;">${safeDetail}</p>
      <a href="/channels" style="display:block;text-decoration:none;border-radius:12px;padding:14px 18px;background:#2563eb;color:white;font-size:15px;font-weight:650;">${action}</a>
      <p style="font-size:12px;color:#64748b;margin:18px 0 0;">You can safely close this page after returning to the app.</p>
    </main>
    <script>
      (function () {
        var msg = ${safeJson};
        if (window.opener) {
          window.opener.postMessage(msg, window.location.origin);
          window.setTimeout(function () { window.close(); }, 250);
        }
      })();
    </script>
  </body>
</html>`;
}
