// server.ts
import crypto2 from "node:crypto";
import path from "node:path";
import dotenv from "dotenv";
import express from "express";
import cookieParser from "cookie-parser";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import { createServer as createViteServer } from "vite";
import { z } from "zod";

// server/oauthHelpers.ts
import crypto from "node:crypto";
var STATE_TTL_MS = 10 * 60 * 1e3;
var MAX_PENDING_STATES = 1e3;
var SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1e3;
var MAX_SESSIONS = 5e3;
var STATE_COOKIE_NAME = "cp_oauth_state_nonce";
var SESSION_COOKIE_NAME = "cp_youtube_session";
var globalStore = globalThis;
function getEncryptionKey() {
  if (!globalStore.__cpEncryptionKey) {
    const rawSecret = process.env["SESSION_SECRET"];
    if (rawSecret && rawSecret.length >= 16) {
      globalStore.__cpEncryptionKey = crypto.createHash("sha256").update(rawSecret).digest();
    } else {
      globalStore.__cpEncryptionKey = crypto.randomBytes(32);
    }
  }
  return globalStore.__cpEncryptionKey;
}
var pendingStates = globalStore.__cpPendingStates ??= /* @__PURE__ */ new Map();
var encryptedSessions = globalStore.__cpEncryptedSessions ??= /* @__PURE__ */ new Map();
function getAppUrl() {
  const raw = process.env["APP_URL"] || "http://localhost:3000";
  return raw.replace(/\/+$/, "");
}
function getExpectedOrigin() {
  return new URL(getAppUrl()).origin;
}
function isAllowedRequestOrigin(originHeader) {
  return Boolean(originHeader && originHeader === getExpectedOrigin());
}
function getYouTubeRedirectUri() {
  const explicit = process.env["GOOGLE_CALLBACK_URL"]?.trim();
  if (explicit) return explicit;
  return `${getAppUrl()}/auth/callback`;
}
function sha256Hex(value) {
  return crypto.createHash("sha256").update(value, "utf8").digest("hex");
}
function createOAuthState() {
  const now = Date.now();
  for (const [key, entry] of pendingStates.entries()) {
    if (entry.expiresAt <= now) pendingStates.delete(key);
  }
  while (pendingStates.size >= MAX_PENDING_STATES) {
    const oldestKey = pendingStates.keys().next().value;
    if (!oldestKey) break;
    pendingStates.delete(oldestKey);
  }
  const state = crypto.randomBytes(32).toString("hex");
  const nonce = crypto.randomBytes(32).toString("hex");
  pendingStates.set(state, {
    nonceHash: sha256Hex(nonce),
    expiresAt: now + STATE_TTL_MS
  });
  return { state, nonce };
}
function consumeOAuthState(incomingState, cookieNonce) {
  if (!incomingState || !cookieNonce) return false;
  const entry = pendingStates.get(incomingState);
  if (!entry) return false;
  pendingStates.delete(incomingState);
  if (entry.expiresAt <= Date.now()) return false;
  const expectedBuf = Buffer.from(entry.nonceHash, "utf8");
  const actualBuf = Buffer.from(sha256Hex(cookieNonce), "utf8");
  return expectedBuf.length === actualBuf.length && crypto.timingSafeEqual(expectedBuf, actualBuf);
}
function encryptBundle(bundle) {
  const key = getEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const plaintext = JSON.stringify(bundle);
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return {
    ivHex: iv.toString("hex"),
    tagHex: tag.toString("hex"),
    ciphertextHex: encrypted.toString("hex"),
    expiresAt: Date.now() + SESSION_TTL_MS
  };
}
function decryptBundle(record) {
  try {
    const key = getEncryptionKey();
    const decipher = crypto.createDecipheriv(
      "aes-256-gcm",
      key,
      Buffer.from(record.ivHex, "hex")
    );
    decipher.setAuthTag(Buffer.from(record.tagHex, "hex"));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(record.ciphertextHex, "hex")),
      decipher.final()
    ]);
    return JSON.parse(decrypted.toString("utf8"));
  } catch {
    return null;
  }
}
function saveYouTubeSession(sessionId, bundle) {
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
function getYouTubeSession(sessionId) {
  if (!sessionId) return null;
  const record = encryptedSessions.get(sessionId);
  if (!record) return null;
  if (record.expiresAt <= Date.now()) {
    encryptedSessions.delete(sessionId);
    return null;
  }
  return decryptBundle(record);
}
function deleteYouTubeSession(sessionId) {
  if (sessionId) encryptedSessions.delete(sessionId);
}
async function getValidYouTubeAccessToken(sessionId) {
  if (!sessionId) return null;
  const bundle = getYouTubeSession(sessionId);
  if (!bundle) return null;
  if (bundle.expiresAt > Date.now() + 12e4) {
    return bundle.accessToken;
  }
  if (!bundle.refreshToken) {
    return bundle.expiresAt > Date.now() ? bundle.accessToken : null;
  }
  const clientId = process.env["GOOGLE_CLIENT_ID"] || "";
  const clientSecret = process.env["GOOGLE_CLIENT_SECRET"] || "";
  if (!clientId || !clientSecret) return null;
  try {
    const resp = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        refresh_token: bundle.refreshToken,
        grant_type: "refresh_token"
      })
    });
    const data = await resp.json();
    if (!resp.ok || !data.access_token) {
      return null;
    }
    const updated = {
      ...bundle,
      accessToken: data.access_token,
      refreshToken: data.refresh_token || bundle.refreshToken,
      expiresAt: Date.now() + (data.expires_in ?? 3600) * 1e3
    };
    saveYouTubeSession(sessionId, updated);
    return updated.accessToken;
  } catch {
    return null;
  }
}
function renderOAuthCallbackHtml(success, errorMessage) {
  const payload = success ? { type: "OAUTH_AUTH_SUCCESS" } : { type: "OAUTH_AUTH_ERROR", error: errorMessage || "Authentication failed" };
  const safeJson = JSON.stringify(payload).replace(/</g, "\\u003c");
  const statusText = success ? "YouTube channel connected. This window will close automatically." : "YouTube connection failed. You can close this window and try again.";
  return `<!doctype html>
<html>
  <head><meta charset="utf-8" /><title>CreatorPilot AI \u2014 OAuth Callback</title></head>
  <body style="background:#070b14;color:#f1f5f9;font-family:system-ui,sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;">
    <script>
      (function () {
        var msg = ${safeJson};
        if (window.opener) {
          window.opener.postMessage(msg, window.location.origin);
          window.close();
        } else {
          window.location.href = '/channels';
        }
      })();
    </script>
    <p>${statusText}</p>
  </body>
</html>`;
}

// server/firebaseAdmin.ts
import { getApp, getApps, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";

// firebase-applet-config.json
var firebase_applet_config_default = {
  projectId: "automated-style-5dzmz",
  appId: "1:317724885025:web:850dac9901244bbfcfe360",
  apiKey: "AIzaSyB3Gk1j8ywZgjDfmyrsruT6FPI4q4gCWFU",
  authDomain: "automated-style-5dzmz.firebaseapp.com",
  firestoreDatabaseId: "ai-studio-fd1dc6f1-095b-4c8f-b14a-d6b44603a253",
  storageBucket: "automated-style-5dzmz.firebasestorage.app",
  messagingSenderId: "317724885025",
  measurementId: "",
  oAuthClientId: "317724885025-7k39bolqdlc1tporka910sbj2vjkaopl.apps.googleusercontent.com",
  recaptchaSiteKey: ""
};

// server/firebaseAdmin.ts
var adminApp = getApps().length ? getApp() : initializeApp({
  projectId: firebase_applet_config_default.projectId
});
var adminAuth = getAuth(adminApp);
async function optionalFirebaseAuth(req, _res, next) {
  const header = req.headers.authorization;
  if (header && header.startsWith("Bearer ")) {
    const token = header.slice("Bearer ".length).trim();
    if (token) {
      try {
        req.firebaseUser = await adminAuth.verifyIdToken(token);
      } catch {
      }
    }
  }
  next();
}
function requireVerifiedFirebaseAuth(req, res, next) {
  if (!req.firebaseUser?.uid) {
    res.status(401).json({ error: "Authentication required. Please sign in." });
    return;
  }
  if (!req.firebaseUser.email_verified) {
    res.status(403).json({
      error: "Please verify your email address before accessing workspace services.",
      code: "EMAIL_NOT_VERIFIED"
    });
    return;
  }
  next();
}

// server/stripeService.ts
import Stripe from "stripe";
var PLAN_PRICES_CENTS = {
  pro: { amount: 2900, name: "CreatorPilot AI \u2014 Creator Pro" },
  studio: { amount: 7900, name: "CreatorPilot AI \u2014 Media Studio" }
};
function getStripeClient() {
  const key = process.env["STRIPE_SECRET_KEY"]?.trim();
  if (!key) return null;
  return new Stripe(key);
}
function isStripeConfigured() {
  return Boolean(process.env["STRIPE_SECRET_KEY"]?.trim());
}
function resolvePlanFromSubscription(sub) {
  const metaPlan = sub.metadata?.["plan"];
  if (metaPlan === "pro" || metaPlan === "studio") return metaPlan;
  const pricePro = process.env["STRIPE_PRICE_PRO"]?.trim();
  const priceStudio = process.env["STRIPE_PRICE_STUDIO"]?.trim();
  const itemPrice = sub.items?.data?.[0]?.price;
  if (itemPrice) {
    if (priceStudio && itemPrice.id === priceStudio) return "studio";
    if (pricePro && itemPrice.id === pricePro) return "pro";
    if (itemPrice.unit_amount === 7900) return "studio";
    if (itemPrice.unit_amount === 2900) return "pro";
  }
  return "pro";
}
async function findCustomerForUser(stripe, uid) {
  const found = await stripe.customers.search({
    query: `metadata['firebaseUid']:'${uid.replace(/'/g, "")}'`,
    limit: 1
  });
  return found.data[0] ?? null;
}
async function getUserSubscriptionStatus(uid) {
  const stripe = getStripeClient();
  if (!stripe) {
    return {
      configured: false,
      plan: "free",
      status: "unconfigured",
      customerId: null,
      subscriptionId: null,
      currentPeriodEnd: null,
      cancelAtPeriodEnd: false
    };
  }
  const customer = await findCustomerForUser(stripe, uid);
  if (!customer) {
    return {
      configured: true,
      plan: "free",
      status: "none",
      customerId: null,
      subscriptionId: null,
      currentPeriodEnd: null,
      cancelAtPeriodEnd: false
    };
  }
  const subs = await stripe.subscriptions.list({
    customer: customer.id,
    status: "all",
    limit: 10
  });
  const activeSub = subs.data.find((s) => s.status === "active" || s.status === "trialing") ?? subs.data[0] ?? null;
  if (!activeSub || activeSub.status !== "active" && activeSub.status !== "trialing") {
    return {
      configured: true,
      plan: "free",
      status: activeSub?.status ?? "none",
      customerId: customer.id,
      subscriptionId: activeSub?.id ?? null,
      currentPeriodEnd: null,
      cancelAtPeriodEnd: false
    };
  }
  const periodEnd = activeSub.items?.data?.[0]?.current_period_end ?? null;
  return {
    configured: true,
    plan: resolvePlanFromSubscription(activeSub),
    status: activeSub.status,
    customerId: customer.id,
    subscriptionId: activeSub.id,
    currentPeriodEnd: periodEnd,
    cancelAtPeriodEnd: Boolean(activeSub.cancel_at_period_end)
  };
}
async function createCheckoutSession(params) {
  const stripe = getStripeClient();
  if (!stripe) {
    throw new Error(
      "Stripe billing is not configured. Set STRIPE_SECRET_KEY in Settings > Secrets to enable live subscription checkout."
    );
  }
  let customer = await findCustomerForUser(stripe, params.uid);
  if (!customer) {
    customer = await stripe.customers.create({
      email: params.email,
      metadata: { firebaseUid: params.uid }
    });
  }
  const configuredPriceId = params.plan === "studio" ? process.env["STRIPE_PRICE_STUDIO"]?.trim() : process.env["STRIPE_PRICE_PRO"]?.trim();
  const lineItem = configuredPriceId ? { price: configuredPriceId, quantity: 1 } : {
    price_data: {
      currency: "usd",
      unit_amount: PLAN_PRICES_CENTS[params.plan].amount,
      recurring: { interval: "month" },
      product_data: {
        name: PLAN_PRICES_CENTS[params.plan].name
      }
    },
    quantity: 1
  };
  const session = await stripe.checkout.sessions.create({
    mode: "subscription",
    customer: customer.id,
    client_reference_id: params.uid,
    line_items: [lineItem],
    allow_promotion_codes: true,
    subscription_data: {
      metadata: {
        firebaseUid: params.uid,
        plan: params.plan
      }
    },
    metadata: {
      firebaseUid: params.uid,
      plan: params.plan
    },
    success_url: `${params.appUrl}/billing?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${params.appUrl}/billing?canceled=1`
  });
  if (!session.url) {
    throw new Error("Stripe did not return a checkout URL.");
  }
  return { url: session.url, sessionId: session.id };
}
async function verifyCheckoutSessionForUser(sessionId, uid) {
  const stripe = getStripeClient();
  if (!stripe) {
    throw new Error("Stripe billing is not configured.");
  }
  const session = await stripe.checkout.sessions.retrieve(sessionId);
  const ownerUid = session.client_reference_id || session.metadata?.["firebaseUid"];
  if (ownerUid !== uid) {
    throw new Error("Checkout session does not belong to the signed-in account.");
  }
  return getUserSubscriptionStatus(uid);
}
async function createBillingPortalSession(params) {
  const stripe = getStripeClient();
  if (!stripe) {
    throw new Error("Stripe billing is not configured.");
  }
  const customer = await findCustomerForUser(stripe, params.uid);
  if (!customer) {
    throw new Error("No active Stripe customer record found for this account yet.");
  }
  const portal = await stripe.billingPortal.sessions.create({
    customer: customer.id,
    return_url: `${params.appUrl}/billing`
  });
  return { url: portal.url };
}
function constructStripeWebhookEvent(rawBody, signatureHeader) {
  const stripe = getStripeClient();
  const webhookSecret = process.env["STRIPE_WEBHOOK_SECRET"]?.trim();
  if (!stripe || !webhookSecret || !signatureHeader) {
    throw new Error("Stripe webhook verification is not configured.");
  }
  return stripe.webhooks.constructEvent(rawBody, signatureHeader, webhookSecret);
}

// src/utils/analyticsLogic.ts
function extractYouTubeChannelLookup(rawInput) {
  const trimmed = rawInput.trim();
  if (!trimmed) return { type: "invalid", value: "" };
  if (/^UC[a-zA-Z0-9_-]{20,26}$/.test(trimmed)) {
    return { type: "id", value: trimmed };
  }
  if (/^@[a-zA-Z0-9._-]{2,60}$/.test(trimmed)) {
    return { type: "handle", value: trimmed };
  }
  try {
    const parsed = new URL(trimmed.startsWith("http") ? trimmed : `https://${trimmed}`);
    if (!parsed.hostname.includes("youtube.com") && !parsed.hostname.includes("youtu.be")) {
      return { type: "invalid", value: "" };
    }
    const parts = parsed.pathname.split("/").filter(Boolean);
    if (parts[0] === "channel" && parts[1] && /^UC[a-zA-Z0-9_-]{20,26}$/.test(parts[1])) {
      return { type: "id", value: parts[1] };
    }
    if (parts[0] && parts[0].startsWith("@")) {
      return { type: "handle", value: parts[0] };
    }
    if ((parts[0] === "user" || parts[0] === "c") && parts[1]) {
      return { type: "username", value: parts[1] };
    }
    if (parts[0] && /^[a-zA-Z0-9._-]{2,60}$/.test(parts[0])) {
      return { type: "handle", value: `@${parts[0]}` };
    }
  } catch {
    if (/^[a-zA-Z0-9._-]{3,60}$/.test(trimmed)) {
      return { type: "handle", value: `@${trimmed}` };
    }
  }
  return { type: "invalid", value: "" };
}
var DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
function analyzeUploadWindows(videos, timeZone = "UTC") {
  if (!videos.length) {
    return {
      recommendations: [],
      limitationNote: "No historical video publish timestamps available yet. Connect a channel or load video history to compute publishing window confidence."
    };
  }
  const buckets = /* @__PURE__ */ new Map();
  for (const video of videos) {
    const dt = new Date(video.publishedAt);
    if (Number.isNaN(dt.getTime())) continue;
    let dayName = DAYS[dt.getUTCDay()];
    let hour = dt.getUTCHours();
    try {
      const formatter = new Intl.DateTimeFormat("en-US", {
        timeZone,
        weekday: "long",
        hour: "numeric",
        hour12: false
      });
      const parts = formatter.formatToParts(dt);
      const wd = parts.find((p) => p.type === "weekday")?.value;
      const hr = parts.find((p) => p.type === "hour")?.value;
      if (wd) dayName = wd;
      if (hr !== void 0) hour = Number(hr) % 24;
    } catch {
    }
    const windowStart = Math.floor(hour / 3) * 3;
    const key = `${dayName}-${windowStart}`;
    const existing = buckets.get(key) ?? {
      day: dayName,
      hour: windowStart,
      totalViews: 0,
      count: 0
    };
    existing.totalViews += video.views;
    existing.count += 1;
    buckets.set(key, existing);
  }
  const recommendations = Array.from(buckets.values()).map((b) => {
    const avgViews = Math.round(b.totalViews / b.count);
    const pad = (n) => `${String(n).padStart(2, "0")}:00`;
    const confidence = b.count >= 4 ? "high" : b.count >= 2 ? "moderate" : "low";
    return {
      dayOfWeek: b.day,
      hourRange: `${pad(b.hour)} \u2013 ${pad((b.hour + 3) % 24)}`,
      avgViews,
      sampleSize: b.count,
      confidence
    };
  }).sort((a, b) => b.avgViews - a.avgViews).slice(0, 7);
  const limitationNote = videos.length < 10 ? `Based on ${videos.length} published videos. Confidence is limited until at least 15\u201320 uploads and YouTube Analytics audience-activity data are connected.` : `Calculated from ${videos.length} historical upload timestamps in ${timeZone}. Public data reflects publish time performance rather than private real-time subscriber online graphs.`;
  return { recommendations, limitationNote };
}
function tokenize(text) {
  return new Set(
    text.toLowerCase().replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter((t) => t.length > 2)
  );
}
function jaccard(a, b) {
  if (a.size === 0 || b.size === 0) return 0;
  let intersection = 0;
  for (const item of a) {
    if (b.has(item)) intersection += 1;
  }
  const union = a.size + b.size - intersection;
  return union === 0 ? 0 : intersection / union;
}
function detectMetadataRepetition(videos) {
  if (videos.length < 2) {
    return {
      duplicateTitlePairs: 0,
      repeatedDescriptionLeadCount: 0,
      avgTitleSimilarity: 0,
      riskSignals: []
    };
  }
  const titleSets = videos.map((v) => tokenize(v.title));
  let duplicateTitlePairs = 0;
  let similaritySum = 0;
  let pairCount = 0;
  for (let i = 0; i < titleSets.length; i++) {
    for (let j = i + 1; j < titleSets.length; j++) {
      const sim = jaccard(titleSets[i], titleSets[j]);
      similaritySum += sim;
      pairCount += 1;
      if (sim >= 0.65) duplicateTitlePairs += 1;
    }
  }
  const leadMap = /* @__PURE__ */ new Map();
  for (const v of videos) {
    const lead = (v.description ?? "").trim().slice(0, 90).toLowerCase();
    if (lead.length >= 20) {
      leadMap.set(lead, (leadMap.get(lead) ?? 0) + 1);
    }
  }
  let repeatedDescriptionLeadCount = 0;
  for (const count of leadMap.values()) {
    if (count > 1) repeatedDescriptionLeadCount += count - 1;
  }
  const avgTitleSimilarity = pairCount > 0 ? Number((similaritySum / pairCount).toFixed(2)) : 0;
  const riskSignals = [];
  if (duplicateTitlePairs > 0) {
    riskSignals.push(`${duplicateTitlePairs} video title pair(s) share 65%+ token overlap.`);
  }
  if (repeatedDescriptionLeadCount > 0) {
    riskSignals.push(
      `${repeatedDescriptionLeadCount} video(s) open with identical description text, which can look templated.`
    );
  }
  if (avgTitleSimilarity >= 0.4) {
    riskSignals.push("High average title similarity across uploads; vary angles and hooks.");
  }
  return {
    duplicateTitlePairs,
    repeatedDescriptionLeadCount,
    avgTitleSimilarity,
    riskSignals
  };
}

// server/youtubeService.ts
var YT_DATA_BASE = "https://www.googleapis.com/youtube/v3";
var YT_ANALYTICS_BASE = "https://youtubeanalytics.googleapis.com/v2";
function parseIsoDurationToSeconds(iso) {
  const match = iso.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
  if (!match) return 0;
  const h = Number(match[1] ?? 0);
  const m = Number(match[2] ?? 0);
  const s = Number(match[3] ?? 0);
  return h * 3600 + m * 60 + s;
}
async function fetchYouTubeApiJson(url, auth) {
  const targetUrl = new URL(url);
  const headers = { Accept: "application/json" };
  if (auth.accessToken) {
    headers["Authorization"] = `Bearer ${auth.accessToken}`;
  } else if (auth.apiKey) {
    targetUrl.searchParams.set("key", auth.apiKey);
  } else {
    throw new Error(
      "YouTube API credentials not configured. Connect your Google YouTube account or set YOUTUBE_API_KEY in Settings > Secrets."
    );
  }
  const response = await fetch(targetUrl.toString(), { headers });
  const data = await response.json();
  if (!response.ok || data.error) {
    throw new Error(data.error?.message || `YouTube API request failed (${response.status})`);
  }
  return data;
}
function mapChannelItem(item, isAuthorized) {
  return {
    youtubeChannelId: item.id,
    title: item.snippet?.title || "Untitled Channel",
    handle: item.snippet?.customUrl || item.id,
    description: item.snippet?.description || "",
    thumbnailUrl: item.snippet?.thumbnails?.high?.url || item.snippet?.thumbnails?.medium?.url || item.snippet?.thumbnails?.default?.url || "",
    country: item.snippet?.country,
    publishedAt: item.snippet?.publishedAt || "",
    subscriberCount: Number(item.statistics?.subscriberCount || 0),
    viewCount: Number(item.statistics?.viewCount || 0),
    videoCount: Number(item.statistics?.videoCount || 0),
    uploadsPlaylistId: item.contentDetails?.relatedPlaylists?.uploads,
    isAuthorized
  };
}
async function fetchAuthorizedChannels(accessToken) {
  const data = await fetchYouTubeApiJson(
    `${YT_DATA_BASE}/channels?part=snippet,statistics,contentDetails&mine=true&maxResults=10`,
    { accessToken }
  );
  return (data.items ?? []).map((item) => mapChannelItem(item, true));
}
async function fetchPublicChannelProfile(rawQuery, auth) {
  const lookup = extractYouTubeChannelLookup(rawQuery);
  if (lookup.type === "invalid") {
    throw new Error("Enter a valid YouTube channel ID (UC...), @handle, or youtube.com channel URL.");
  }
  const url = new URL(`${YT_DATA_BASE}/channels`);
  url.searchParams.set("part", "snippet,statistics,contentDetails");
  if (lookup.type === "id") {
    url.searchParams.set("id", lookup.value);
  } else if (lookup.type === "handle") {
    url.searchParams.set("forHandle", lookup.value.replace(/^@/, ""));
  } else {
    url.searchParams.set("forUsername", lookup.value);
  }
  const data = await fetchYouTubeApiJson(url.toString(), auth);
  const first = data.items?.[0];
  if (!first) {
    throw new Error("No YouTube channel matched that handle, ID, or URL.");
  }
  return mapChannelItem(first, false);
}
async function fetchChannelRecentVideos(uploadsPlaylistId, auth, maxResults = 20) {
  if (!uploadsPlaylistId) return [];
  const playlistRes = await fetchYouTubeApiJson(
    `${YT_DATA_BASE}/playlistItems?part=contentDetails&playlistId=${encodeURIComponent(uploadsPlaylistId)}&maxResults=${Math.min(25, maxResults)}`,
    auth
  );
  const videoIds = (playlistRes.items ?? []).map((i) => i.contentDetails?.videoId).filter((id) => Boolean(id));
  if (videoIds.length === 0) return [];
  const videosRes = await fetchYouTubeApiJson(
    `${YT_DATA_BASE}/videos?part=snippet,statistics,contentDetails&id=${encodeURIComponent(videoIds.join(","))}`,
    auth
  );
  return (videosRes.items ?? []).map((v) => {
    const durationIso = v.contentDetails?.duration || "PT0S";
    return {
      id: v.id,
      title: v.snippet?.title || "Untitled Video",
      description: v.snippet?.description || "",
      publishedAt: v.snippet?.publishedAt || "",
      thumbnailUrl: v.snippet?.thumbnails?.high?.url || v.snippet?.thumbnails?.medium?.url || "",
      tags: v.snippet?.tags ?? [],
      categoryId: v.snippet?.categoryId,
      durationIso,
      durationSeconds: parseIsoDurationToSeconds(durationIso),
      views: Number(v.statistics?.viewCount || 0),
      likes: Number(v.statistics?.likeCount || 0),
      comments: Number(v.statistics?.commentCount || 0)
    };
  });
}
async function fetchYouTubeAnalyticsReport(accessToken, startDate, endDate) {
  const url = new URL(`${YT_ANALYTICS_BASE}/reports`);
  url.searchParams.set("ids", "channel==MINE");
  url.searchParams.set("startDate", startDate);
  url.searchParams.set("endDate", endDate);
  url.searchParams.set(
    "metrics",
    "views,estimatedMinutesWatched,averageViewDuration,averageViewPercentage,subscribersGained,subscribersLost"
  );
  url.searchParams.set("dimensions", "day");
  url.searchParams.set("sort", "day");
  const data = await fetchYouTubeApiJson(url.toString(), { accessToken });
  const rows = data.rows ?? [];
  let totalViews = 0;
  let totalMinutes = 0;
  let weightedDuration = 0;
  let weightedPercentage = 0;
  let totalGained = 0;
  let totalLost = 0;
  const dailySeries = rows.map((row) => {
    const [date, views, mins, avgDur, avgPct, gained, lost] = row;
    totalViews += views;
    totalMinutes += mins;
    weightedDuration += avgDur * Math.max(1, views);
    weightedPercentage += avgPct * Math.max(1, views);
    totalGained += gained;
    totalLost += lost;
    return {
      date,
      views,
      watchTimeHours: Number((mins / 60).toFixed(1)),
      subscribersGained: gained
    };
  });
  const denom = Math.max(1, totalViews);
  return {
    startDate,
    endDate,
    views: totalViews,
    estimatedMinutesWatched: totalMinutes,
    averageViewDurationSeconds: Math.round(weightedDuration / denom),
    averageViewPercentage: Number((weightedPercentage / denom).toFixed(1)),
    subscribersGained: totalGained,
    subscribersLost: totalLost,
    dailySeries
  };
}
async function fetchMostPopularYouTubeVideos(regionCode, auth) {
  const url = new URL(`${YT_DATA_BASE}/videos`);
  url.searchParams.set("part", "snippet,statistics,contentDetails");
  url.searchParams.set("chart", "mostPopular");
  url.searchParams.set("regionCode", regionCode.toUpperCase().slice(0, 2) || "US");
  url.searchParams.set("maxResults", "12");
  const res = await fetchYouTubeApiJson(url.toString(), auth);
  return (res.items ?? []).map((v) => {
    const durationIso = v.contentDetails?.duration || "PT0S";
    return {
      id: v.id,
      title: v.snippet?.title || "Trending Video",
      description: v.snippet?.description || "",
      publishedAt: v.snippet?.publishedAt || "",
      thumbnailUrl: v.snippet?.thumbnails?.high?.url || v.snippet?.thumbnails?.medium?.url || "",
      tags: v.snippet?.tags ?? [],
      categoryId: v.snippet?.categoryId,
      durationIso,
      durationSeconds: parseIsoDurationToSeconds(durationIso),
      views: Number(v.statistics?.viewCount || 0),
      likes: Number(v.statistics?.likeCount || 0),
      comments: Number(v.statistics?.commentCount || 0)
    };
  });
}

// server/geminiService.ts
import { GoogleGenAI } from "@google/genai";
var MODEL_NAME = "gemini-4-hydrogen";
function resolveTargetLanguage(value) {
  const normalized = (value || "").trim().toLowerCase();
  if (normalized === "en" || normalized === "english" || normalized === "eng") {
    return "English";
  }
  return "Kinyarwanda";
}
function getGeminiClient() {
  const apiKey = process.env["GEMINI_API_KEY"];
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
    throw new Error(
      "GEMINI_API_KEY is not configured. Add your Gemini API key in Settings > Secrets."
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { "User-Agent": "aistudio-build" } }
  });
}
async function runStructuredJson(systemInstruction, input, schema) {
  const ai = getGeminiClient();
  const interaction = await ai.interactions.create({
    model: MODEL_NAME,
    input,
    system_instruction: systemInstruction,
    store: false,
    response_format: {
      type: "text",
      mime_type: "application/json",
      schema
    }
  });
  const text = interaction.output_text?.trim();
  if (!text) {
    throw new Error("Gemini returned an empty response.");
  }
  return JSON.parse(text);
}
async function generateChannelAuditReport(payload) {
  const targetLang = resolveTargetLanguage(payload.language);
  const schema = {
    type: "object",
    properties: {
      overallScore: { type: "integer" },
      summary: { type: "string" },
      sections: {
        type: "array",
        items: {
          type: "object",
          properties: {
            title: { type: "string" },
            assessment: { type: "string" },
            recommendations: { type: "array", items: { type: "string" } }
          },
          required: ["title", "assessment", "recommendations"]
        }
      },
      reportMarkdown: { type: "string" }
    },
    required: ["overallScore", "summary", "sections", "reportMarkdown"]
  };
  const sectionList = targetLang === "English" ? "1. Channel overview, 2. Content strategy evaluation, 3. Publishing consistency, 4. Video performance analysis, 5. Audience engagement, 6. SEO quality, 7. Growth opportunities, 8. Competitive positioning, 9. Actionable improvement plan." : "1. Incamake ya Shene, 2. Isuzuma rya Gahunda y'Ibikorwa, 3. Uko Amashusho Ashyirwaho, 4. Imikorere y'Amashusho, 5. Ubwitabire bw'Abareba, 6. Ireme rya SEO, 7. Amahirwe yo Kuzamuka, 8. Uko Uhagaze imbere y'Abo Muhanganye, 9. Gahunda y'Ibikorwa byo Kunoza.";
  const systemInstruction = `You are a senior YouTube strategist and channel auditor. Write all human-readable assessments, titles, summary, recommendations, and reportMarkdown strictly in clear, natural ${targetLang}. Produce an honest, data-grounded 9-section channel audit covering: ${sectionList} Never claim to know YouTube confidential internal algorithms or fabricate metrics not present in the input.`;
  return runStructuredJson(systemInstruction, JSON.stringify(payload), schema);
}
async function analyzeReusedContentRisk(payload) {
  const targetLang = resolveTargetLanguage(payload.language);
  const schema = {
    type: "object",
    properties: {
      riskLevel: { type: "string", enum: ["low", "moderate", "high"] },
      originalityScore: { type: "integer" },
      explanation: { type: "string" },
      policyDistinction: { type: "string" },
      evidence: { type: "array", items: { type: "string" } },
      recommendations: { type: "array", items: { type: "string" } },
      checklist: { type: "array", items: { type: "string" } }
    },
    required: [
      "riskLevel",
      "originalityScore",
      "explanation",
      "policyDistinction",
      "evidence",
      "recommendations",
      "checklist"
    ]
  };
  const systemInstruction = `You are a YouTube Partner Program originality & reused-content compliance reviewer. Write explanation, policyDistinction, evidence, recommendations, and checklist strictly in clear, natural ${targetLang} (keep riskLevel enum strictly low|moderate|high). Evaluate metadata, transcript, and production notes for repetitive templates, minimal transformative commentary, or low original value. CRITICAL RULES: Explicitly distinguish YouTube Reused Content monetization policy from Copyright Infringement; never claim access to YouTube private Content ID database; never claim 100% detection accuracy; never falsely label content as copyright infringement.`;
  return runStructuredJson(systemInstruction, JSON.stringify(payload), schema);
}
async function generateCopyrightAssistance(payload) {
  const targetLang = resolveTargetLanguage(payload.language);
  const schema = {
    type: "object",
    properties: {
      classificationExplanation: { type: "string" },
      riskAndLegalNotice: { type: "string" },
      recommendedPath: { type: "string" },
      evidenceChecklist: { type: "array", items: { type: "string" } },
      fairUseAnalysis: { type: "string" },
      draftLetter: { type: "string" }
    },
    required: [
      "classificationExplanation",
      "riskAndLegalNotice",
      "recommendedPath",
      "evidenceChecklist",
      "fairUseAnalysis",
      "draftLetter"
    ]
  };
  const systemInstruction = `You are a YouTube copyright workflow education assistant (not an attorney). Write classificationExplanation, riskAndLegalNotice, recommendedPath, evidenceChecklist, fairUseAnalysis, and draftLetter strictly in clear, natural ${targetLang} (you may keep standard YouTube terms like Content ID, DMCA, Fair Use). Explain clearly the difference between a Content ID claim, a copyright takedown, a copyright strike, and a monetization restriction. CRITICAL RULES: Never fabricate ownership facts or legal evidence; explicitly warn that DMCA counter-notifications carry real legal consequences (including potential litigation and disclosure of personal contact details); never guarantee removal of a strike or claim; clearly mark any generated dispute/appeal letter as a user-reviewed draft requiring factual verification.`;
  return runStructuredJson(systemInstruction, JSON.stringify(payload), schema);
}
async function generateGrowthOptimization(payload) {
  const targetLang = resolveTargetLanguage(payload.language);
  const schema = {
    type: "object",
    properties: {
      diagnosis: { type: "string" },
      titleIdeas: { type: "array", items: { type: "string" } },
      thumbnailImprovements: { type: "array", items: { type: "string" } },
      retentionPlan: { type: "array", items: { type: "string" } },
      topicOpportunities: { type: "array", items: { type: "string" } },
      publishingStrategy: { type: "string" }
    },
    required: [
      "diagnosis",
      "titleIdeas",
      "thumbnailImprovements",
      "retentionPlan",
      "topicOpportunities",
      "publishingStrategy"
    ]
  };
  const systemInstruction = `You are a YouTube growth and audience retention strategist. Write all output fields strictly in clear, natural ${targetLang}. Diagnose underperformance strictly from the supplied metrics (impressions, CTR, retention, traffic sources, returning vs new viewers). Never claim knowledge of YouTube confidential recommendation algorithms.`;
  return runStructuredJson(systemInstruction, JSON.stringify(payload), schema);
}
async function generateSeoBundle(payload) {
  const targetLang = resolveTargetLanguage(payload.language);
  const schema = {
    type: "object",
    properties: {
      titles: { type: "array", items: { type: "string" } },
      description: { type: "string" },
      tags: { type: "array", items: { type: "string" } },
      hashtags: { type: "array", items: { type: "string" } },
      thumbnailConcepts: {
        type: "array",
        items: {
          type: "object",
          properties: {
            conceptName: { type: "string" },
            overlayText: { type: "string" },
            composition: { type: "string" },
            imagePrompt: { type: "string" }
          },
          required: ["conceptName", "overlayText", "composition", "imagePrompt"]
        }
      },
      chapters: { type: "array", items: { type: "string" } },
      pinnedComment: { type: "string" },
      communityPost: { type: "string" },
      shortsCaption: { type: "string" },
      scriptOutline: { type: "string" },
      videoIdeas: { type: "array", items: { type: "string" } }
    },
    required: [
      "titles",
      "description",
      "tags",
      "hashtags",
      "thumbnailConcepts",
      "chapters",
      "pinnedComment",
      "communityPost",
      "shortsCaption",
      "scriptOutline",
      "videoIdeas"
    ]
  };
  const systemInstruction = `You are an elite YouTube SEO and packaging director. Write the generated titles, description, tags, chapters, pinnedComment, communityPost, shortsCaption, scriptOutline, videoIdeas, and thumbnail concept text strictly in clear, natural ${targetLang}. Generate exactly 10 high-clarity, non-clickbait SEO titles with diverse angles, a structured YouTube description (with opening hook, chapters if timestamps supplied, and supplied links), 15\u201320 relevant search and long-tail tags, 3\u20135 non-spammy hashtags, 3 distinct thumbnail concepts with image generation prompts, chapters, pinned comment, community post, Shorts caption, script outline, and 5 follow-up video ideas. Never use misleading clickbait or keyword stuffing.`;
  return runStructuredJson(systemInstruction, JSON.stringify(payload), schema);
}
async function generateCompetitorGapReport(payload) {
  const targetLang = resolveTargetLanguage(payload.language);
  const schema = {
    type: "object",
    properties: {
      executiveSummary: { type: "string" },
      contentGaps: { type: "array", items: { type: "string" } },
      topicOpportunities: { type: "array", items: { type: "string" } },
      differentiationStrategies: { type: "array", items: { type: "string" } }
    },
    required: [
      "executiveSummary",
      "contentGaps",
      "topicOpportunities",
      "differentiationStrategies"
    ]
  };
  const systemInstruction = `You are a YouTube competitive intelligence strategist. Write all output strings strictly in clear, natural ${targetLang}. Analyze public competitor metrics cleanly, noting clearly that competitor analysis relies on public metrics rather than private creator analytics.`;
  return runStructuredJson(systemInstruction, JSON.stringify(payload), schema);
}
async function generateContentPlanIdeas(payload) {
  const targetLang = resolveTargetLanguage(payload.language);
  const schema = {
    type: "object",
    properties: {
      strategyNote: { type: "string" },
      items: {
        type: "array",
        items: {
          type: "object",
          properties: {
            title: { type: "string" },
            topic: { type: "string" },
            format: { type: "string", enum: ["long_form", "shorts", "live", "community"] },
            primaryKeyword: { type: "string" },
            notes: { type: "string" }
          },
          required: ["title", "topic", "format", "primaryKeyword", "notes"]
        }
      }
    },
    required: ["strategyNote", "items"]
  };
  return runStructuredJson(
    `You are a YouTube editorial calendar strategist. Write strategyNote, titles, topics, primaryKeyword, and production notes strictly in clear, natural ${targetLang} (keep format enum strictly long_form|shorts|live|community). Produce 6 concrete, non-generic video ideas with actionable production notes.`,
    JSON.stringify(payload),
    schema
  );
}
async function discoverTrendsAndUpdates(payload) {
  const targetLang = resolveTargetLanguage(payload.language);
  const ai = getGeminiClient();
  const prompt = `Write the entire briefing strictly in clear, natural "${targetLang}". Research the latest YouTube creator trends, official YouTube policy/product updates, and emerging content ideas for niche "${payload.niche}", country "${payload.country}", target language "${targetLang}". Provide:
1. 4 rising niche topic trends with why they are gaining traction
2. 3 recent official YouTube policy or studio product updates with publication timeframe
3. 4 immediate video angles creators can publish this week.`;
  const interaction = await ai.interactions.create({
    model: MODEL_NAME,
    input: prompt,
    tools: [{ type: "google_search" }],
    store: false
  });
  const sources = [];
  const seen = /* @__PURE__ */ new Set();
  for (const step of interaction.steps ?? []) {
    if (step.type === "model_output") {
      for (const block of step.content ?? []) {
        if (block.type === "text") {
          for (const ann of block.annotations ?? []) {
            if (ann.type === "url_citation" && ann.url && !seen.has(ann.url)) {
              try {
                const parsed = new URL(ann.url);
                if (parsed.protocol === "https:" || parsed.protocol === "http:") {
                  seen.add(ann.url);
                  sources.push({ url: parsed.toString(), title: ann.title || parsed.hostname });
                }
              } catch {
              }
            }
          }
        }
      }
    }
  }
  return {
    briefingMarkdown: interaction.output_text?.trim() || "No trend briefing generated.",
    sources,
    generatedAt: (/* @__PURE__ */ new Date()).toISOString()
  };
}
async function streamCreatorAssistant(payload, onDelta) {
  const targetLang = resolveTargetLanguage(payload.language);
  const ai = getGeminiClient();
  const historyTranscript = payload.history.slice(-10).map((m) => `${m.role === "user" ? "Creator" : "CreatorPilot AI"}: ${m.content}`).join("\n\n");
  const input = historyTranscript ? `Previous conversation:
${historyTranscript}

Creator: ${payload.message}` : payload.message;
  const systemInstruction = `You are CreatorPilot AI, a specialized YouTube growth, SEO, copyright education, monetization, and audience retention advisor. Respond strictly in clear, natural ${targetLang}. Be specific, evidence-based, and structured. Never claim access to YouTube confidential algorithm weights or private Content ID databases, and never provide binding legal advice. ` + (payload.channelContext ? `

Connected Channel Context:
${payload.channelContext}` : "");
  const stream = await ai.interactions.create({
    model: MODEL_NAME,
    input,
    system_instruction: systemInstruction,
    stream: true,
    store: false
  });
  for await (const event of stream) {
    if (event.event_type === "step.delta" && event.delta.type === "text" && event.delta.text) {
      onDelta(event.delta.text);
    }
  }
}

// server.ts
dotenv.config();
var GOOGLE_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
var GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token";
var YOUTUBE_SCOPES = [
  "openid",
  "email",
  "profile",
  "https://www.googleapis.com/auth/youtube.readonly",
  "https://www.googleapis.com/auth/yt-analytics.readonly"
].join(" ");
var cachedDailyTrends = null;
async function refreshDailyTrendsBackground() {
  if (!process.env["GEMINI_API_KEY"] || process.env["GEMINI_API_KEY"] === "MY_GEMINI_API_KEY") {
    return;
  }
  try {
    const res = await discoverTrendsAndUpdates({
      niche: "YouTube Creator Economy & Tech",
      country: "RW",
      language: "Kinyarwanda"
    });
    cachedDailyTrends = {
      updatedAt: res.generatedAt,
      niche: "YouTube Creator Economy & Tech",
      country: "RW",
      language: "Kinyarwanda",
      briefingMarkdown: res.briefingMarkdown,
      sources: res.sources
    };
  } catch (err) {
    console.warn("Scheduled daily trend refresh skipped:", err instanceof Error ? err.message : err);
  }
}
var app = express();
app.set("trust proxy", 1);
app.use(
  helmet({
    contentSecurityPolicy: false,
    crossOriginEmbedderPolicy: false,
    crossOriginResourcePolicy: { policy: "cross-origin" }
  })
);
app.post("/api/billing/webhook", express.raw({ type: "application/json" }), (req, res) => {
  try {
    const sig = req.headers["stripe-signature"];
    const signatureHeader = typeof sig === "string" ? sig : void 0;
    const event = constructStripeWebhookEvent(req.body, signatureHeader);
    console.log(`Verified Stripe webhook event: ${event.type} (${event.id})`);
    res.json({ received: true });
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : "Invalid Stripe webhook signature"
    });
  }
});
app.use(express.json({ limit: "1mb" }));
app.use(cookieParser());
app.use(optionalFirebaseAuth);
var apiLimiter = rateLimit({
  windowMs: 60 * 1e3,
  max: 90,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Rate limit exceeded. Please wait a moment and try again." }
});
app.use("/api/", apiLimiter);
var BASE_COOKIE_OPTIONS = {
  httpOnly: true,
  secure: true,
  sameSite: "none",
  path: "/"
};
var STATE_COOKIE_OPTIONS = {
  httpOnly: true,
  secure: true,
  sameSite: "none",
  path: "/auth/callback"
};
app.get("/api/health", (_req, res) => {
  res.json({
    status: "ok",
    service: "creatorpilot-ai",
    timestamp: (/* @__PURE__ */ new Date()).toISOString(),
    capabilities: {
      geminiConfigured: Boolean(
        process.env["GEMINI_API_KEY"] && process.env["GEMINI_API_KEY"] !== "MY_GEMINI_API_KEY"
      ),
      youtubeOAuthConfigured: Boolean(
        process.env["GOOGLE_CLIENT_ID"] && process.env["GOOGLE_CLIENT_SECRET"]
      ),
      youtubePublicKeyConfigured: Boolean(process.env["YOUTUBE_API_KEY"]),
      smtpConfigured: Boolean(process.env["SMTP_HOST"] && process.env["SMTP_USER"]),
      stripeConfigured: isStripeConfigured()
    }
  });
});
app.get("/api/oauth/youtube/url", requireVerifiedFirebaseAuth, (_req, res) => {
  const clientId = process.env["GOOGLE_CLIENT_ID"];
  if (!clientId) {
    res.status(400).json({
      error: "GOOGLE_CLIENT_ID is not configured. Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in Settings > Secrets to connect YouTube accounts.",
      code: "OAUTH_NOT_CONFIGURED"
    });
    return;
  }
  const { state, nonce } = createOAuthState();
  res.cookie(STATE_COOKIE_NAME, nonce, {
    ...STATE_COOKIE_OPTIONS,
    maxAge: 10 * 60 * 1e3
  });
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: getYouTubeRedirectUri(),
    response_type: "code",
    scope: YOUTUBE_SCOPES,
    access_type: "offline",
    prompt: "consent",
    include_granted_scopes: "true",
    state
  });
  res.json({ url: `${GOOGLE_AUTH_URL}?${params.toString()}` });
});
app.get(["/auth/callback", "/auth/callback/"], async (req, res) => {
  const error = typeof req.query["error"] === "string" ? req.query["error"] : void 0;
  const code = typeof req.query["code"] === "string" ? req.query["code"] : void 0;
  const state = typeof req.query["state"] === "string" ? req.query["state"] : void 0;
  const stateNonce = req.cookies?.[STATE_COOKIE_NAME];
  res.clearCookie(STATE_COOKIE_NAME, STATE_COOKIE_OPTIONS);
  if (error || !code || !consumeOAuthState(state, stateNonce)) {
    res.status(400).type("html").send(renderOAuthCallbackHtml(false, error || "Invalid or expired OAuth state"));
    return;
  }
  try {
    const tokenResp = await fetch(GOOGLE_TOKEN_URL, {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/x-www-form-urlencoded"
      },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        client_id: process.env["GOOGLE_CLIENT_ID"] || "",
        client_secret: process.env["GOOGLE_CLIENT_SECRET"] || "",
        code,
        redirect_uri: getYouTubeRedirectUri()
      })
    });
    const tokenData = await tokenResp.json();
    if (!tokenResp.ok || !tokenData.access_token) {
      throw new Error(tokenData.error_description || tokenData.error || "Token exchange failed");
    }
    let googleEmail;
    try {
      const userInfoRes = await fetch("https://www.googleapis.com/oauth2/v2/userinfo", {
        headers: { Authorization: `Bearer ${tokenData.access_token}` }
      });
      if (userInfoRes.ok) {
        const uInfo = await userInfoRes.json();
        googleEmail = uInfo.email;
      }
    } catch {
    }
    const sessionId = crypto2.randomBytes(32).toString("hex");
    saveYouTubeSession(sessionId, {
      accessToken: tokenData.access_token,
      refreshToken: tokenData.refresh_token,
      expiresAt: Date.now() + (tokenData.expires_in ?? 3600) * 1e3,
      scope: tokenData.scope,
      googleEmail
    });
    res.cookie(SESSION_COOKIE_NAME, sessionId, {
      ...BASE_COOKIE_OPTIONS,
      maxAge: 30 * 24 * 60 * 60 * 1e3
    });
    res.type("html").send(renderOAuthCallbackHtml(true));
  } catch (err) {
    console.error("YouTube OAuth callback error:", err);
    res.status(500).type("html").send(renderOAuthCallbackHtml(false, "YouTube token exchange failed"));
  }
});
app.get("/api/oauth/youtube/status", (req, res) => {
  const isVerified = Boolean(req.firebaseUser?.uid && req.firebaseUser.email_verified);
  const sid = isVerified ? req.cookies?.[SESSION_COOKIE_NAME] : void 0;
  const session = sid ? getYouTubeSession(sid) : null;
  res.json({
    connected: Boolean(session),
    googleEmail: session?.googleEmail ?? null,
    oauthConfigured: Boolean(
      process.env["GOOGLE_CLIENT_ID"] && process.env["GOOGLE_CLIENT_SECRET"]
    ),
    redirectUri: getYouTubeRedirectUri()
  });
});
app.post("/api/oauth/youtube/disconnect", requireVerifiedFirebaseAuth, (req, res) => {
  if (!isAllowedRequestOrigin(req.headers.origin)) {
    res.status(403).json({ error: "Forbidden origin" });
    return;
  }
  const sid = req.cookies?.[SESSION_COOKIE_NAME];
  deleteYouTubeSession(sid);
  res.clearCookie(SESSION_COOKIE_NAME, BASE_COOKIE_OPTIONS);
  res.json({ ok: true });
});
app.get("/api/youtube/my-channels", requireVerifiedFirebaseAuth, async (req, res) => {
  const sid = req.cookies?.[SESSION_COOKIE_NAME];
  const accessToken = await getValidYouTubeAccessToken(sid);
  if (!accessToken) {
    res.status(401).json({
      error: "No active YouTube OAuth session. Connect your YouTube account first.",
      code: "YOUTUBE_NOT_CONNECTED"
    });
    return;
  }
  try {
    const channels = await fetchAuthorizedChannels(accessToken);
    res.json({ channels });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : "Failed to load channels" });
  }
});
app.get("/api/youtube/my-videos", requireVerifiedFirebaseAuth, async (req, res) => {
  const sid = req.cookies?.[SESSION_COOKIE_NAME];
  const accessToken = await getValidYouTubeAccessToken(sid);
  if (!accessToken) {
    res.status(401).json({
      error: "No active YouTube OAuth session. Connect your YouTube account first.",
      code: "YOUTUBE_NOT_CONNECTED"
    });
    return;
  }
  try {
    const requestedChannelId = typeof req.query["channelId"] === "string" ? req.query["channelId"].trim() : "";
    const channels = await fetchAuthorizedChannels(accessToken);
    const target = (requestedChannelId ? channels.find((c) => c.youtubeChannelId === requestedChannelId) : void 0) ?? channels[0];
    if (!target?.uploadsPlaylistId) {
      res.json({ videos: [] });
      return;
    }
    const videos = await fetchChannelRecentVideos(target.uploadsPlaylistId, { accessToken }, 20);
    res.json({ videos, youtubeChannelId: target.youtubeChannelId });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : "Failed to load videos" });
  }
});
app.get("/api/youtube/public-channel", requireVerifiedFirebaseAuth, async (req, res) => {
  const query = typeof req.query["q"] === "string" ? req.query["q"] : "";
  if (!query.trim()) {
    res.status(400).json({ error: "Provide a channel ID, @handle, or YouTube channel URL." });
    return;
  }
  const sid = req.cookies?.[SESSION_COOKIE_NAME];
  const accessToken = await getValidYouTubeAccessToken(sid);
  const apiKey = process.env["YOUTUBE_API_KEY"];
  try {
    const channel = await fetchPublicChannelProfile(query, { accessToken, apiKey });
    const videos = channel.uploadsPlaylistId ? await fetchChannelRecentVideos(channel.uploadsPlaylistId, { accessToken, apiKey }, 15) : [];
    const repetition = detectMetadataRepetition(videos);
    const uploadWindows = analyzeUploadWindows(
      videos,
      typeof req.query["tz"] === "string" ? req.query["tz"] : "UTC"
    );
    res.json({ channel, videos, repetition, uploadWindows });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Channel lookup failed";
    const status = msg.includes("not configured") ? 400 : 404;
    res.status(status).json({ error: msg });
  }
});
app.get("/api/youtube/analytics", requireVerifiedFirebaseAuth, async (req, res) => {
  const sid = req.cookies?.[SESSION_COOKIE_NAME];
  const accessToken = await getValidYouTubeAccessToken(sid);
  if (!accessToken) {
    res.status(401).json({
      error: "Connect your YouTube account via Google OAuth to view live YouTube Analytics.",
      code: "YOUTUBE_NOT_CONNECTED"
    });
    return;
  }
  const end = /* @__PURE__ */ new Date();
  const start = new Date(end.getTime() - 28 * 24 * 60 * 60 * 1e3);
  const startDate = typeof req.query["startDate"] === "string" ? req.query["startDate"] : start.toISOString().slice(0, 10);
  const endDate = typeof req.query["endDate"] === "string" ? req.query["endDate"] : end.toISOString().slice(0, 10);
  try {
    const analytics = await fetchYouTubeAnalyticsReport(accessToken, startDate, endDate);
    res.json({ analytics });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : "Analytics fetch failed" });
  }
});
app.get("/api/youtube/trending", requireVerifiedFirebaseAuth, async (req, res) => {
  const regionCode = typeof req.query["region"] === "string" ? req.query["region"] : "US";
  const sid = req.cookies?.[SESSION_COOKIE_NAME];
  const accessToken = await getValidYouTubeAccessToken(sid);
  const apiKey = process.env["YOUTUBE_API_KEY"];
  try {
    const videos = await fetchMostPopularYouTubeVideos(regionCode, { accessToken, apiKey });
    res.json({ videos, regionCode });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : "Unable to fetch trends" });
  }
});
function getRequestAiLanguage(req, explicitLanguage) {
  const headerVal = typeof req.headers["x-ai-language"] === "string" ? req.headers["x-ai-language"] : void 0;
  return resolveTargetLanguage(explicitLanguage || headerVal);
}
var auditSchema = z.object({
  channelTitle: z.string().min(1).max(160),
  subscribers: z.number().nonnegative(),
  totalViews: z.number().nonnegative(),
  videoCount: z.number().nonnegative(),
  avgCtr: z.number().min(0).max(100).optional(),
  avgRetention: z.number().min(0).max(100).optional(),
  language: z.string().max(40).optional(),
  recentVideos: z.array(
    z.object({
      title: z.string().max(200),
      views: z.number().nonnegative(),
      likes: z.number().nonnegative(),
      comments: z.number().nonnegative(),
      publishedAt: z.string()
    })
  ).max(25)
});
app.post("/api/ai/channel-audit", requireVerifiedFirebaseAuth, async (req, res) => {
  const parsed = auditSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid channel audit payload", details: parsed.error.flatten() });
    return;
  }
  try {
    const language = getRequestAiLanguage(req, parsed.data.language);
    const report = await generateChannelAuditReport({ ...parsed.data, language });
    res.json({ report });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : "Channel audit failed" });
  }
});
var reusedSchema = z.object({
  videoTitle: z.string().min(1).max(200),
  description: z.string().max(5e3).default(""),
  transcript: z.string().max(12e3).default(""),
  existingTitles: z.array(z.string().max(200)).max(20).default([]),
  productionNotes: z.string().max(4e3).default(""),
  language: z.string().max(40).optional()
});
app.post("/api/ai/reused-content", requireVerifiedFirebaseAuth, async (req, res) => {
  const parsed = reusedSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid input for reused content check" });
    return;
  }
  try {
    const language = getRequestAiLanguage(req, parsed.data.language);
    const analysis = await analyzeReusedContentRisk({ ...parsed.data, language });
    res.json({ analysis });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : "Analysis failed" });
  }
});
var copyrightSchema = z.object({
  caseType: z.enum([
    "content_id_claim",
    "copyright_takedown",
    "copyright_strike",
    "monetization_restriction"
  ]),
  videoTitle: z.string().min(1).max(200),
  claimant: z.string().max(200).default(""),
  notificationText: z.string().min(5).max(8e3),
  ownershipNotes: z.string().max(4e3).default(""),
  evidenceProvided: z.string().max(4e3).default(""),
  language: z.string().max(40).optional()
});
app.post("/api/ai/copyright-assist", requireVerifiedFirebaseAuth, async (req, res) => {
  const parsed = copyrightSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Please supply valid notification text and video title." });
    return;
  }
  try {
    const language = getRequestAiLanguage(req, parsed.data.language);
    const assistance = await generateCopyrightAssistance({ ...parsed.data, language });
    res.json({ assistance });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : "Copyright analysis failed" });
  }
});
var growthSchema = z.object({
  videoTitle: z.string().min(1).max(200),
  impressions: z.number().nonnegative(),
  ctr: z.number().min(0).max(100),
  avgRetention: z.number().min(0).max(100),
  avgViewDurationSeconds: z.number().nonnegative(),
  trafficSources: z.string().max(1e3).default(""),
  returningVsNew: z.string().max(500).default(""),
  notes: z.string().max(2e3).default(""),
  language: z.string().max(40).optional()
});
app.post("/api/ai/growth-optimize", requireVerifiedFirebaseAuth, async (req, res) => {
  const parsed = growthSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid growth optimization metrics." });
    return;
  }
  try {
    const language = getRequestAiLanguage(req, parsed.data.language);
    const optimization = await generateGrowthOptimization({ ...parsed.data, language });
    res.json({ optimization });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : "Optimization failed" });
  }
});
var seoSchema = z.object({
  topic: z.string().min(2).max(300),
  scriptOrNotes: z.string().max(8e3).default(""),
  category: z.string().max(80).default("Education / Tech"),
  targetAudience: z.string().max(200).default("Creators and general viewers"),
  language: z.string().max(40).optional(),
  targetCountry: z.string().max(40).default("Rwanda"),
  primaryKeyword: z.string().min(1).max(120),
  format: z.string().max(40).default("Long-form 16:9"),
  timestamps: z.string().max(2e3).optional(),
  links: z.string().max(1e3).optional()
});
app.post("/api/ai/seo-generate", requireVerifiedFirebaseAuth, async (req, res) => {
  const parsed = seoSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Topic and primary keyword are required." });
    return;
  }
  try {
    const language = getRequestAiLanguage(req, parsed.data.language);
    const seo = await generateSeoBundle({ ...parsed.data, language });
    res.json({ seo });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : "SEO generation failed" });
  }
});
var competitorGapSchema = z.object({
  ownChannelTitle: z.string().min(1).max(160),
  ownNiche: z.string().max(160).default("YouTube Creator"),
  language: z.string().max(40).optional(),
  competitors: z.array(
    z.object({
      title: z.string().min(1).max(160),
      subscribers: z.number().nonnegative(),
      views: z.number().nonnegative(),
      videoCount: z.number().nonnegative(),
      uploadsPerMonth: z.number().nonnegative()
    })
  ).min(1).max(10)
});
app.post("/api/ai/competitor-gap", requireVerifiedFirebaseAuth, async (req, res) => {
  const parsed = competitorGapSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Add at least one competitor channel to analyze gaps." });
    return;
  }
  try {
    const language = getRequestAiLanguage(req, parsed.data.language);
    const report = await generateCompetitorGapReport({ ...parsed.data, language });
    res.json({ report });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : "Gap analysis failed" });
  }
});
var contentPlanSchema = z.object({
  niche: z.string().min(2).max(160),
  goal: z.string().min(2).max(300),
  cadencePerWeek: z.number().min(1).max(14),
  country: z.string().max(40).default("RW"),
  language: z.string().max(40).optional()
});
app.post("/api/ai/content-plan", requireVerifiedFirebaseAuth, async (req, res) => {
  const parsed = contentPlanSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid content planning parameters." });
    return;
  }
  try {
    const language = getRequestAiLanguage(req, parsed.data.language);
    const plan = await generateContentPlanIdeas({ ...parsed.data, language });
    res.json({ plan });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : "Content plan failed" });
  }
});
app.get("/api/ai/trends/cached", requireVerifiedFirebaseAuth, (req, res) => {
  const requestedLang = getRequestAiLanguage(req);
  const matching = cachedDailyTrends && cachedDailyTrends.language === requestedLang ? cachedDailyTrends : null;
  res.json({ cached: matching });
});
var trendsSchema = z.object({
  niche: z.string().min(2).max(160),
  country: z.string().min(2).max(60),
  language: z.string().min(2).max(60).optional()
});
app.post("/api/ai/trends", requireVerifiedFirebaseAuth, async (req, res) => {
  const parsed = trendsSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Specify niche, country, and language." });
    return;
  }
  try {
    const language = getRequestAiLanguage(req, parsed.data.language);
    const result = await discoverTrendsAndUpdates({ ...parsed.data, language });
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : "Trend lookup failed" });
  }
});
var chatSchema = z.object({
  message: z.string().min(1).max(4e3),
  history: z.array(
    z.object({
      role: z.enum(["user", "assistant"]),
      content: z.string().max(12e3)
    })
  ).max(20).default([]),
  channelContext: z.string().max(4e3).optional(),
  language: z.string().max(40).optional()
});
app.post("/api/ai/chat", requireVerifiedFirebaseAuth, async (req, res) => {
  const parsed = chatSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Message cannot be empty." });
    return;
  }
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  try {
    const language = getRequestAiLanguage(req, parsed.data.language);
    await streamCreatorAssistant({ ...parsed.data, language }, (delta) => {
      res.write(`data: ${JSON.stringify({ type: "delta", text: delta })}

`);
    });
    res.write(`data: ${JSON.stringify({ type: "done" })}

`);
    res.end();
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Assistant request failed";
    res.write(`data: ${JSON.stringify({ type: "error", error: msg })}

`);
    res.end();
  }
});
app.get("/api/billing/status", requireVerifiedFirebaseAuth, async (req, res) => {
  try {
    const status = await getUserSubscriptionStatus(req.firebaseUser.uid);
    res.json(status);
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : "Failed to load billing status" });
  }
});
var checkoutSchema = z.object({
  plan: z.enum(["pro", "studio"])
});
app.post(
  "/api/billing/create-checkout-session",
  requireVerifiedFirebaseAuth,
  async (req, res) => {
    const parsed = checkoutSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Choose a valid subscription plan (pro or studio)." });
      return;
    }
    const email = req.firebaseUser?.email;
    if (!email) {
      res.status(400).json({ error: "A verified account email is required to start billing." });
      return;
    }
    try {
      const session = await createCheckoutSession({
        uid: req.firebaseUser.uid,
        email,
        plan: parsed.data.plan,
        appUrl: getAppUrl()
      });
      res.json(session);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unable to start Stripe Checkout";
      const status = message.includes("not configured") ? 400 : 500;
      res.status(status).json({ error: message });
    }
  }
);
var verifySessionSchema = z.object({
  sessionId: z.string().min(1).max(200)
});
app.post(
  "/api/billing/verify-session",
  requireVerifiedFirebaseAuth,
  async (req, res) => {
    const parsed = verifySessionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid Stripe checkout session ID." });
      return;
    }
    try {
      const status = await verifyCheckoutSessionForUser(
        parsed.data.sessionId,
        req.firebaseUser.uid
      );
      res.json(status);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : "Failed to verify checkout session"
      });
    }
  }
);
app.post(
  "/api/billing/portal-session",
  requireVerifiedFirebaseAuth,
  async (req, res) => {
    try {
      const portal = await createBillingPortalSession({
        uid: req.firebaseUser.uid,
        appUrl: getAppUrl()
      });
      res.json(portal);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : "Unable to open Stripe Billing Portal"
      });
    }
  }
);
app.post(
  "/api/notifications/test-email",
  requireVerifiedFirebaseAuth,
  (req, res) => {
    const smtpHost = process.env["SMTP_HOST"];
    const smtpUser = process.env["SMTP_USER"];
    if (!smtpHost || !smtpUser) {
      res.status(400).json({
        error: "Email delivery provider is not configured. Set SMTP_HOST, SMTP_USER, and SMTP_PASS in environment secrets.",
        configured: false
      });
      return;
    }
    res.json({
      ok: true,
      configured: true,
      recipient: req.firebaseUser?.email || "configured-recipient",
      message: `SMTP provider (${smtpHost}) is configured for scheduled digests and alerts.`
    });
  }
);
async function startServer() {
  const port = Number(process.env["PORT"] || 3e3);
  if (process.env["NODE_ENV"] !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa"
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve("dist");
    app.use(express.static(distPath));
    app.get(/.*/, (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }
  app.listen(port, "0.0.0.0", () => {
    console.log(`CreatorPilot AI server listening on http://0.0.0.0:${port}`);
    setTimeout(() => {
      void refreshDailyTrendsBackground();
    }, 5e3);
    setInterval(() => {
      void refreshDailyTrendsBackground();
    }, 24 * 60 * 60 * 1e3);
  });
}
startServer();
