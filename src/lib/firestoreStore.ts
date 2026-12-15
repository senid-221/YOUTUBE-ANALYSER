import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { OperationType, db, handleFirestoreError } from './firebase';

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
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now()}_${rand}`;
}

export async function ensureUserProfile(
  uid: string,
  email: string,
  displayName: string,
): Promise<UserProfileRecord> {
  const path = `users/${uid}`;
  try {
    const ref = doc(db, 'users', uid);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return snap.data() as UserProfileRecord;
    }
    const initial: UserProfileRecord = {
      uid: uid.slice(0, 128),
      email: email.slice(0, 254),
      displayName: (displayName || email.split('@')[0] || 'Umuremyi').slice(0, 120),
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Africa/Kigali',
      niche: 'Ikoranabuhanga & Amashusho',
      country: 'RW',
      language: 'Kinyarwanda',
      plan: 'free',
      emailAlerts: true,
      weeklyDigest: true,
      copyrightAlerts: true,
      trendAlerts: true,
    };
    await setDoc(ref, {
      ...initial,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return initial;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function updateUserProfileRecord(
  uid: string,
  patch: Partial<Omit<UserProfileRecord, 'uid' | 'email' | 'plan'>>,
): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      ...patch,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function listOwnedCollection<T>(
  collectionName: string,
  uid: string,
  maxItems = 40,
): Promise<T[]> {
  try {
    const q = query(
      collection(db, collectionName),
      where('ownerId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(maxItems),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as object) }) as T);
  } catch (err) {
    // Retry without orderBy if composite index isn't deployed yet
    try {
      const qFallback = query(
        collection(db, collectionName),
        where('ownerId', '==', uid),
        limit(maxItems),
      );
      const snap = await getDocs(qFallback);
      return snap.docs.map((d) => ({ id: d.id, ...(d.data() as object) }) as T);
    } catch (fallbackErr) {
      handleFirestoreError(fallbackErr, OperationType.LIST, collectionName);
    }
  }
}

export async function upsertChannelRecord(
  uid: string,
  channel: Omit<ChannelRecord, 'id' | 'ownerId'> & { id?: string },
): Promise<ChannelRecord> {
  const id = channel.id || makeDocId('ch');
  const path = `youtube_channels/${id}`;
  try {
    const payload = {
      ownerId: uid,
      youtubeChannelId: channel.youtubeChannelId.slice(0, 64),
      title: channel.title.slice(0, 160),
      handle: channel.handle.slice(0, 80),
      subscriberCount: Math.max(0, Math.round(channel.subscriberCount)),
      viewCount: Math.max(0, Math.round(channel.viewCount)),
      videoCount: Math.max(0, Math.round(channel.videoCount)),
      watchTimeHours: Math.max(0, Number(channel.watchTimeHours)),
      avgCtr: Math.min(100, Math.max(0, Number(channel.avgCtr))),
      avgRetention: Math.min(100, Math.max(0, Number(channel.avgRetention))),
      healthScore: Math.min(100, Math.max(0, Math.round(channel.healthScore))),
      isAuthorized: Boolean(channel.isAuthorized),
    };
    const ref = doc(db, 'youtube_channels', id);
    const existing = await getDoc(ref);
    if (existing.exists()) {
      await updateDoc(ref, {
        title: payload.title,
        handle: payload.handle,
        subscriberCount: payload.subscriberCount,
        viewCount: payload.viewCount,
        videoCount: payload.videoCount,
        watchTimeHours: payload.watchTimeHours,
        avgCtr: payload.avgCtr,
        avgRetention: payload.avgRetention,
        healthScore: payload.healthScore,
        isAuthorized: payload.isAuthorized,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return { id, ...payload };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function saveAuditRecord(
  uid: string,
  input: Omit<AuditRecord, 'id' | 'ownerId'>,
): Promise<AuditRecord> {
  const id = makeDocId('audit');
  try {
    const payload = {
      ownerId: uid,
      channelId: input.channelId.slice(0, 128),
      channelTitle: input.channelTitle.slice(0, 160),
      overallScore: Math.min(100, Math.max(0, Math.round(input.overallScore))),
      summary: input.summary.slice(0, 4000),
      reportMarkdown: input.reportMarkdown.slice(0, 32000),
    };
    await setDoc(doc(db, 'channel_audits', id), {
      ...payload,
      createdAt: serverTimestamp(),
    });
    return { id, ...payload, createdAtLabel: 'Just now' };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `channel_audits/${id}`);
  }
}

export async function saveOriginalityRecord(
  uid: string,
  input: Omit<OriginalityRecord, 'id' | 'ownerId'>,
): Promise<OriginalityRecord> {
  const id = makeDocId('orig');
  try {
    const payload = {
      ownerId: uid,
      videoTitle: input.videoTitle.slice(0, 200),
      riskLevel: input.riskLevel,
      originalityScore: Math.min(100, Math.max(0, Math.round(input.originalityScore))),
      explanation: input.explanation.slice(0, 6000),
      evidence: input.evidence.slice(0, 20).map((s) => String(s)),
      recommendations: input.recommendations.slice(0, 20).map((s) => String(s)),
    };
    await setDoc(doc(db, 'originality_reports', id), {
      ...payload,
      createdAt: serverTimestamp(),
    });
    return { id, ...payload };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `originality_reports/${id}`);
  }
}

export async function saveCopyrightCaseRecord(
  uid: string,
  input: Omit<CopyrightCaseRecord, 'id' | 'ownerId'>,
): Promise<CopyrightCaseRecord> {
  const id = makeDocId('case');
  try {
    const payload = {
      ownerId: uid,
      caseType: input.caseType,
      status: input.status,
      videoTitle: input.videoTitle.slice(0, 200),
      claimant: input.claimant.slice(0, 200),
      notificationText: input.notificationText.slice(0, 8000),
      ownershipNotes: input.ownershipNotes.slice(0, 4000),
      draftLetter: input.draftLetter.slice(0, 16000),
    };
    await setDoc(doc(db, 'copyright_cases', id), {
      ...payload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return { id, ...payload };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `copyright_cases/${id}`);
  }
}

export async function updateCopyrightCaseStatus(
  id: string,
  status: CopyrightCaseRecord['status'],
): Promise<void> {
  try {
    await updateDoc(doc(db, 'copyright_cases', id), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `copyright_cases/${id}`);
  }
}

export async function saveSeoGenerationRecord(
  uid: string,
  input: Omit<SeoGenerationRecord, 'id' | 'ownerId'>,
): Promise<SeoGenerationRecord> {
  const id = makeDocId('seo');
  try {
    const payload = {
      ownerId: uid,
      topic: input.topic.slice(0, 300),
      primaryKeyword: input.primaryKeyword.slice(0, 120),
      format: input.format.slice(0, 40),
      titles: input.titles.slice(0, 15).map(String),
      description: input.description.slice(0, 8000),
      tags: input.tags.slice(0, 40).map(String),
      hashtags: input.hashtags.slice(0, 15).map(String),
      pinnedComment: input.pinnedComment.slice(0, 2000),
      communityPost: input.communityPost.slice(0, 3000),
      shortsCaption: input.shortsCaption.slice(0, 1000),
    };
    await setDoc(doc(db, 'seo_generations', id), {
      ...payload,
      createdAt: serverTimestamp(),
    });
    return { id, ...payload };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `seo_generations/${id}`);
  }
}

export async function saveCompetitorRecord(
  uid: string,
  input: Omit<CompetitorRecord, 'id' | 'ownerId'>,
): Promise<CompetitorRecord> {
  const id = makeDocId('comp');
  try {
    const payload = {
      ownerId: uid,
      youtubeChannelId: input.youtubeChannelId.slice(0, 64),
      title: input.title.slice(0, 160),
      handle: input.handle.slice(0, 80),
      subscriberCount: Math.max(0, Math.round(input.subscriberCount)),
      viewCount: Math.max(0, Math.round(input.viewCount)),
      videoCount: Math.max(0, Math.round(input.videoCount)),
      uploadsPerMonth: Math.max(0, Number(input.uploadsPerMonth)),
      gapSummary: input.gapSummary.slice(0, 4000),
    };
    await setDoc(doc(db, 'competitor_channels', id), {
      ...payload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return { id, ...payload };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `competitor_channels/${id}`);
  }
}

export async function deleteOwnedDoc(collectionName: string, id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, collectionName, id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `${collectionName}/${id}`);
  }
}

export async function createContentPlanRecord(
  uid: string,
  input: Omit<ContentPlanRecord, 'id' | 'ownerId'>,
): Promise<ContentPlanRecord> {
  const id = makeDocId('plan');
  try {
    const payload = {
      ownerId: uid,
      title: input.title.slice(0, 200),
      topic: input.topic.slice(0, 300),
      format: input.format,
      status: input.status,
      scheduledDate: input.scheduledDate.slice(0, 30),
      primaryKeyword: input.primaryKeyword.slice(0, 120),
      notes: input.notes.slice(0, 4000),
    };
    await setDoc(doc(db, 'content_calendar', id), {
      ...payload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return { id, ...payload };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `content_calendar/${id}`);
  }
}

export async function updateContentPlanRecord(
  id: string,
  patch: Partial<Omit<ContentPlanRecord, 'id' | 'ownerId'>>,
): Promise<void> {
  try {
    await updateDoc(doc(db, 'content_calendar', id), {
      ...patch,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `content_calendar/${id}`);
  }
}

export async function createAiConversation(
  uid: string,
  title: string,
  channelContextTitle: string,
): Promise<AiConversationRecord> {
  const id = makeDocId('conv');
  try {
    const payload = {
      ownerId: uid,
      title: title.slice(0, 200),
      channelContextTitle: channelContextTitle.slice(0, 160),
    };
    await setDoc(doc(db, 'ai_conversations', id), {
      ...payload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return { id, ...payload };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `ai_conversations/${id}`);
  }
}

export async function addAiMessage(
  uid: string,
  convId: string,
  role: 'user' | 'assistant',
  content: string,
): Promise<AiMessageRecord> {
  const id = makeDocId('msg');
  try {
    const payload = {
      ownerId: uid,
      role,
      content: content.slice(0, 24000),
    };
    await setDoc(doc(db, 'ai_conversations', convId, 'messages', id), {
      ...payload,
      createdAt: serverTimestamp(),
    });
    return { id, ...payload };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `ai_conversations/${convId}/messages/${id}`);
  }
}

export async function listAiMessages(uid: string, convId: string): Promise<AiMessageRecord[]> {
  try {
    const q = query(
      collection(db, 'ai_conversations', convId, 'messages'),
      where('ownerId', '==', uid),
      limit(50),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as object) }) as AiMessageRecord);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `ai_conversations/${convId}/messages`);
  }
}

export async function markNotificationRead(id: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'notifications', id), { read: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `notifications/${id}`);
  }
}
