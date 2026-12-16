import { apiFetch } from './apiClient';

export interface UserProfileRecord {
  uid: string;
  email: string;
  displayName: string;
  timezone: string;
  niche: string;
  country: string;
  language: string;
  plan: 'free' | 'pro' | 'studio';
  emailAlerts: boolean;
  weeklyDigest: boolean;
  copyrightAlerts: boolean;
  trendAlerts: boolean;
}

export interface ChannelRecord {
  id: string;
  ownerId: string;
  youtubeChannelId: string;
  title: string;
  handle: string;
  thumbnailUrl?: string;
  subscriberCount: number;
  viewCount: number;
  videoCount: number;
  watchTimeHours: number;
  avgCtr: number;
  avgRetention: number;
  healthScore: number;
  isAuthorized: boolean;
}

export interface ContentPlanRecord {
  id: string;
  ownerId: string;
  title: string;
  topic: string;
  format: 'long_form' | 'shorts' | 'live' | 'community';
  status:
    | 'idea'
    | 'research'
    | 'scriptwriting'
    | 'recording'
    | 'editing'
    | 'ready_to_publish'
    | 'published';
  scheduledDate: string;
  primaryKeyword: string;
  notes: string;
}

export interface CopyrightCaseRecord {
  id: string;
  ownerId: string;
  caseType:
    | 'content_id_claim'
    | 'copyright_takedown'
    | 'copyright_strike'
    | 'monetization_restriction';
  status: 'open' | 'preparing_dispute' | 'submitted' | 'resolved';
  videoTitle: string;
  claimant: string;
  notificationText: string;
  ownershipNotes: string;
  draftLetter: string;
}

export interface CompetitorRecord {
  id: string;
  ownerId: string;
  youtubeChannelId: string;
  title: string;
  handle: string;
  subscriberCount: number;
  viewCount: number;
  videoCount: number;
  uploadsPerMonth: number;
  gapSummary: string;
}

export interface AuditRecord {
  id: string;
  ownerId: string;
  channelId: string;
  channelTitle: string;
  overallScore: number;
  summary: string;
  reportMarkdown: string;
  createdAtLabel?: string;
}

export interface OriginalityRecord {
  id: string;
  ownerId: string;
  videoTitle: string;
  riskLevel: 'low' | 'moderate' | 'high';
  originalityScore: number;
  explanation: string;
  evidence: string[];
  recommendations: string[];
}

export interface SeoGenerationRecord {
  id: string;
  ownerId: string;
  topic: string;
  primaryKeyword: string;
  format: string;
  titles: string[];
  description: string;
  tags: string[];
  hashtags: string[];
  pinnedComment: string;
  communityPost: string;
  shortsCaption: string;
}

export interface NotificationRecord {
  id: string;
  ownerId: string;
  category: 'performance' | 'copyright' | 'seo' | 'trend' | 'upload_reminder';
  title: string;
  message: string;
  read: boolean;
  createdAtLabel?: string;
}

export interface AiConversationRecord {
  id: string;
  ownerId: string;
  title: string;
  channelContextTitle: string;
}

export interface AiMessageRecord {
  id: string;
  ownerId: string;
  role: 'user' | 'assistant';
  content: string;
}


function makeDocId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await apiFetch(url, init);
  const body = await response.json().catch(() => ({})) as { error?: string };
  if (!response.ok) throw new Error(body.error || 'Workspace request failed.');
  return body as T;
}

async function createRecord<T>(collection: string, uid: string, id: string, data: Record<string, unknown>, parentId?: string): Promise<T> {
  const result = await requestJson<{ record: T }>(`/api/workspace/${collection}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...data, id, ownerId: uid, ...(parentId ? { parentId } : {}) }),
  });
  return { ...result.record, ownerId: uid } as T;
}

async function patchRecord(collection: string, id: string, patch: Record<string, unknown>): Promise<void> {
  await requestJson(`/api/workspace/${collection}/${encodeURIComponent(id)}`, {
    method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(patch),
  });
}

export async function ensureUserProfile(uid: string, email: string, displayName: string): Promise<UserProfileRecord> {
  const records = await listOwnedCollection<UserProfileRecord>('users', uid, 1);
  if (records[0]) return records[0];
  const initial: UserProfileRecord = {
    uid, email: email.slice(0, 254),
    displayName: (displayName || email.split('@')[0] || 'Umuremyi').slice(0, 120),
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Africa/Kigali',
    niche: 'Ikoranabuhanga & Amashusho', country: 'RW', language: 'Kinyarwanda',
    plan: 'free', emailAlerts: true, weeklyDigest: true, copyrightAlerts: true, trendAlerts: true,
  };
  return createRecord<UserProfileRecord>('users', uid, uid, initial as unknown as Record<string, unknown>);
}

export async function updateUserProfileRecord(uid: string, patch: Partial<Omit<UserProfileRecord, 'uid' | 'email' | 'plan'>>): Promise<void> {
  await patchRecord('users', uid, patch as Record<string, unknown>);
}

export async function listOwnedCollection<T>(collectionName: string, uid: string, maxItems = 40): Promise<T[]> {
  const result = await requestJson<{ records: T[] }>(`/api/workspace/${encodeURIComponent(collectionName)}?limit=${maxItems}`);
  return result.records.map((item) => ({ ...item, ownerId: uid }));
}

export async function upsertChannelRecord(uid: string, channel: Omit<ChannelRecord, 'id' | 'ownerId'> & { id?: string }): Promise<ChannelRecord> {
  const id = channel.id || makeDocId('ch');
  const payload = {
    youtubeChannelId: channel.youtubeChannelId.slice(0, 64), title: channel.title.slice(0, 160),
    handle: channel.handle.slice(0, 80), subscriberCount: Math.max(0, Math.round(channel.subscriberCount)),
    viewCount: Math.max(0, Math.round(channel.viewCount)), videoCount: Math.max(0, Math.round(channel.videoCount)),
    watchTimeHours: Math.max(0, Number(channel.watchTimeHours)), avgCtr: Math.min(100, Math.max(0, Number(channel.avgCtr))),
    avgRetention: Math.min(100, Math.max(0, Number(channel.avgRetention))),
    healthScore: Math.min(100, Math.max(0, Math.round(channel.healthScore))), isAuthorized: Boolean(channel.isAuthorized),
  };
  return createRecord<ChannelRecord>('youtube_channels', uid, id, payload);
}

export async function saveAuditRecord(uid: string, input: Omit<AuditRecord, 'id' | 'ownerId'>): Promise<AuditRecord> {
  const id = makeDocId('audit');
  return createRecord<AuditRecord>('channel_audits', uid, id, {
    channelId: input.channelId.slice(0, 128), channelTitle: input.channelTitle.slice(0, 160),
    overallScore: Math.min(100, Math.max(0, Math.round(input.overallScore))),
    summary: input.summary.slice(0, 4000), reportMarkdown: input.reportMarkdown.slice(0, 32000),
    createdAtLabel: 'Just now',
  });
}

export async function saveOriginalityRecord(uid: string, input: Omit<OriginalityRecord, 'id' | 'ownerId'>): Promise<OriginalityRecord> {
  return createRecord('originality_reports', uid, makeDocId('orig'), {
    videoTitle: input.videoTitle.slice(0, 200), riskLevel: input.riskLevel,
    originalityScore: Math.min(100, Math.max(0, Math.round(input.originalityScore))),
    explanation: input.explanation.slice(0, 6000), evidence: input.evidence.slice(0, 20).map(String),
    recommendations: input.recommendations.slice(0, 20).map(String),
  });
}

export async function saveCopyrightCaseRecord(uid: string, input: Omit<CopyrightCaseRecord, 'id' | 'ownerId'>): Promise<CopyrightCaseRecord> {
  return createRecord('copyright_cases', uid, makeDocId('case'), {
    caseType: input.caseType, status: input.status, videoTitle: input.videoTitle.slice(0, 200),
    claimant: input.claimant.slice(0, 200), notificationText: input.notificationText.slice(0, 8000),
    ownershipNotes: input.ownershipNotes.slice(0, 4000), draftLetter: input.draftLetter.slice(0, 16000),
  });
}

export async function updateCopyrightCaseStatus(id: string, status: CopyrightCaseRecord['status']): Promise<void> {
  await patchRecord('copyright_cases', id, { status });
}

export async function saveSeoGenerationRecord(uid: string, input: Omit<SeoGenerationRecord, 'id' | 'ownerId'>): Promise<SeoGenerationRecord> {
  return createRecord('seo_generations', uid, makeDocId('seo'), {
    topic: input.topic.slice(0, 300), primaryKeyword: input.primaryKeyword.slice(0, 120),
    format: input.format.slice(0, 40), titles: input.titles.slice(0, 15).map(String),
    description: input.description.slice(0, 8000), tags: input.tags.slice(0, 40).map(String),
    hashtags: input.hashtags.slice(0, 15).map(String), pinnedComment: input.pinnedComment.slice(0, 2000),
    communityPost: input.communityPost.slice(0, 3000), shortsCaption: input.shortsCaption.slice(0, 1000),
  });
}

export async function saveCompetitorRecord(uid: string, input: Omit<CompetitorRecord, 'id' | 'ownerId'>): Promise<CompetitorRecord> {
  return createRecord('competitor_channels', uid, makeDocId('comp'), {
    youtubeChannelId: input.youtubeChannelId.slice(0, 64), title: input.title.slice(0, 160),
    handle: input.handle.slice(0, 80), subscriberCount: Math.max(0, Math.round(input.subscriberCount)),
    viewCount: Math.max(0, Math.round(input.viewCount)), videoCount: Math.max(0, Math.round(input.videoCount)),
    uploadsPerMonth: Math.max(0, Number(input.uploadsPerMonth)), gapSummary: input.gapSummary.slice(0, 4000),
  });
}

export async function deleteOwnedDoc(collectionName: string, id: string): Promise<void> {
  await requestJson(`/api/workspace/${encodeURIComponent(collectionName)}/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export async function createContentPlanRecord(uid: string, input: Omit<ContentPlanRecord, 'id' | 'ownerId'>): Promise<ContentPlanRecord> {
  return createRecord('content_calendar', uid, makeDocId('plan'), {
    title: input.title.slice(0, 200), topic: input.topic.slice(0, 300), format: input.format,
    status: input.status, scheduledDate: input.scheduledDate.slice(0, 30),
    primaryKeyword: input.primaryKeyword.slice(0, 120), notes: input.notes.slice(0, 4000),
  });
}

export async function updateContentPlanRecord(id: string, patch: Partial<Omit<ContentPlanRecord, 'id' | 'ownerId'>>): Promise<void> {
  await patchRecord('content_calendar', id, patch as Record<string, unknown>);
}

export async function createAiConversation(uid: string, title: string, channelContextTitle: string): Promise<AiConversationRecord> {
  return createRecord('ai_conversations', uid, makeDocId('conv'), {
    title: title.slice(0, 200), channelContextTitle: channelContextTitle.slice(0, 160),
  });
}

export async function addAiMessage(uid: string, convId: string, role: 'user' | 'assistant', content: string): Promise<AiMessageRecord> {
  return createRecord('ai_messages', uid, makeDocId('msg'), { role, content: content.slice(0, 24000) }, convId);
}

export async function listAiMessages(uid: string, convId: string): Promise<AiMessageRecord[]> {
  const result = await requestJson<{ records: AiMessageRecord[] }>(`/api/workspace/ai_messages?limit=50&parentId=${encodeURIComponent(convId)}`);
  return result.records.map((item) => ({ ...item, ownerId: uid }));
}

export async function markNotificationRead(id: string): Promise<void> {
  await patchRecord('notifications', id, { read: true });
}
