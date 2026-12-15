-- CreatorPilot AI: Neon PostgreSQL foundation
-- Apply once to the Neon database before enabling the Google session API.
-- All user-owned records are scoped by owner_id in server-side queries.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS app_users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  google_sub TEXT UNIQUE,
  email TEXT NOT NULL,
  password_hash TEXT,
  email_verified BOOLEAN NOT NULL DEFAULT FALSE,
  display_name TEXT NOT NULL DEFAULT '',
  avatar_url TEXT,
  preferred_language TEXT NOT NULL DEFAULT 'rw' CHECK (preferred_language IN ('rw', 'en')),
  stripe_customer_id TEXT,
  plan TEXT NOT NULL DEFAULT 'free' CHECK (plan IN ('free', 'pro', 'studio')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_login_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS app_users_email_idx ON app_users (LOWER(email));

CREATE TABLE IF NOT EXISTS app_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  user_agent TEXT,
  ip_hash TEXT
);

CREATE INDEX IF NOT EXISTS app_sessions_user_idx ON app_sessions (user_id);
CREATE INDEX IF NOT EXISTS app_sessions_expiry_idx ON app_sessions (expires_at);

CREATE TABLE IF NOT EXISTS google_oauth_states (
  state_hash TEXT PRIMARY KEY,
  nonce_hash TEXT NOT NULL,
  purpose TEXT NOT NULL CHECK (purpose IN ('app_login', 'youtube_connect')),
  user_id UUID REFERENCES app_users(id) ON DELETE CASCADE,
  return_path TEXT NOT NULL DEFAULT '/channels/analyzer',
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS google_oauth_states_expiry_idx ON google_oauth_states (expires_at);

CREATE TABLE IF NOT EXISTS youtube_connections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  google_account_email TEXT,
  encrypted_access_token TEXT NOT NULL,
  encrypted_refresh_token TEXT,
  token_expires_at TIMESTAMPTZ,
  granted_scopes TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id)
);

-- JSONB records preserve existing Firestore document payloads during staged migration.
-- collection is deliberately allow-listed; parent_id supports nested AI messages.
CREATE TABLE IF NOT EXISTS workspace_records (
  id TEXT NOT NULL,
  owner_id UUID NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  collection TEXT NOT NULL CHECK (
    collection IN (
      'users',
      'youtube_channels',
      'channel_audits',
      'originality_reports',
      'copyright_cases',
      'seo_generations',
      'competitor_channels',
      'content_calendar',
      'ai_conversations',
      'ai_messages',
      'notifications'
    )
  ),
  parent_id TEXT,
  data JSONB NOT NULL DEFAULT '{}'::JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (owner_id, collection, id)
);

CREATE INDEX IF NOT EXISTS workspace_records_owner_collection_idx
  ON workspace_records (owner_id, collection, updated_at DESC);
CREATE INDEX IF NOT EXISTS workspace_records_parent_idx
  ON workspace_records (owner_id, collection, parent_id);

CREATE TABLE IF NOT EXISTS stripe_webhook_events (
  event_id TEXT PRIMARY KEY,
  event_type TEXT NOT NULL,
  processed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Remove expired transient authentication state and sessions periodically from
-- the application (do not rely on a database extension/cron being enabled).


-- Backward-compatible migration for databases created before password sign-in was added.
ALTER TABLE app_users ALTER COLUMN google_sub DROP NOT NULL;
ALTER TABLE app_users ADD COLUMN IF NOT EXISTS password_hash TEXT;

-- Email/password accounts use one-time, hashed verification and recovery tokens.
CREATE TABLE IF NOT EXISTS email_auth_tokens (
  token_hash TEXT PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  purpose TEXT NOT NULL CHECK (purpose IN ('verify_email', 'reset_password')),
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS email_auth_tokens_user_purpose_idx
  ON email_auth_tokens (user_id, purpose);
