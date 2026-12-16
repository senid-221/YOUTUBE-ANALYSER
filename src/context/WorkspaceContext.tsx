import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { apiFetch } from '../lib/apiClient';
import {
  createContentPlanRecord,
  deleteOwnedDoc,
  ensureUserProfile,
  listOwnedCollection,
  markNotificationRead,
  saveAuditRecord,
  saveCompetitorRecord,
  saveCopyrightCaseRecord,
  saveOriginalityRecord,
  saveSeoGenerationRecord,
  updateContentPlanRecord,
  updateCopyrightCaseStatus,
  updateUserProfileRecord,
  upsertChannelRecord,
  type AuditRecord,
  type ChannelRecord,
  type CompetitorRecord,
  type ContentPlanRecord,
  type CopyrightCaseRecord,
  type NotificationRecord,
  type OriginalityRecord,
  type SeoGenerationRecord,
  type UserProfileRecord,
} from '../lib/workspaceStore';
import type { VideoMetricInput } from '../utils/analyticsLogic';
import {
  AI_LANGUAGE_STORAGE_KEY,
  getStoredAppLanguage,
  normalizeAppLanguage,
  persistAppLanguage,
  toAiLanguageName,
  toggleAppLanguage,
  type AppLanguage,
} from '../utils/languageLogic';

export interface YouTubeOAuthStatus {
  connected: boolean;
  googleEmail: string | null;
  oauthConfigured: boolean;
  redirectUri: string;
}

export interface DailyPerformancePoint {
  date: string;
  views: number;
  watchTimeHours: number;
  subscribers: number;
}

export interface BillingSubscriptionStatus {
  configured: boolean;
  plan: 'free' | 'pro' | 'studio';
  status: string;
  customerId: string | null;
  subscriptionId: string | null;
  currentPeriodEnd: number | null;
  cancelAtPeriodEnd: boolean;
}

export interface WorkspaceUser {
  uid: string;
  email: string | null;
  displayName: string | null;
  emailVerified: boolean;
  photoURL?: string | null;
}

interface WorkspaceContextValue {
  authReady: boolean;
  user: WorkspaceUser | null;
  exitWorkspace: () => Promise<void>;
  reloadWorkspace: () => Promise<void>;
  profile: UserProfileRecord | null;
  aiLanguage: AppLanguage;
  setAiLanguage: (lang: AppLanguage) => Promise<void>;
  toggleAiLanguage: () => Promise<void>;
  updateProfileSettings: (
    patch: Partial<Omit<UserProfileRecord, 'uid' | 'email' | 'plan'>>,
  ) => Promise<void>;
  billingStatus: BillingSubscriptionStatus;
  refreshBillingStatus: () => Promise<void>;
  youtubeStatus: YouTubeOAuthStatus;
  refreshYouTubeStatus: () => Promise<void>;
  disconnectYouTube: () => Promise<void>;
  channels: ChannelRecord[];
  activeChannel: ChannelRecord | null;
  setActiveChannelId: (id: string) => void;
  removeChannel: (id: string) => Promise<void>;
  videos: VideoMetricInput[];
  setVideos: (items: VideoMetricInput[]) => void;
  dailyPerformance: DailyPerformancePoint[];
  saveConnectedChannel: (
    channel: Omit<ChannelRecord, 'id' | 'ownerId'> & { id?: string },
    fetchedVideos?: VideoMetricInput[],
  ) => Promise<void>;
  audits: AuditRecord[];
  addAudit: (audit: Omit<AuditRecord, 'id' | 'ownerId'>) => Promise<void>;
  originalityReports: OriginalityRecord[];
  addOriginalityReport: (report: Omit<OriginalityRecord, 'id' | 'ownerId'>) => Promise<void>;
  copyrightCases: CopyrightCaseRecord[];
  addCopyrightCase: (item: Omit<CopyrightCaseRecord, 'id' | 'ownerId'>) => Promise<void>;
  setCopyrightCaseStatus: (id: string, status: CopyrightCaseRecord['status']) => Promise<void>;
  seoGenerations: SeoGenerationRecord[];
  addSeoGeneration: (item: Omit<SeoGenerationRecord, 'id' | 'ownerId'>) => Promise<void>;
  competitors: CompetitorRecord[];
  addCompetitor: (item: Omit<CompetitorRecord, 'id' | 'ownerId'>) => Promise<void>;
  removeCompetitor: (id: string) => Promise<void>;
  contentPlan: ContentPlanRecord[];
  addContentPlanItem: (item: Omit<ContentPlanRecord, 'id' | 'ownerId'>) => Promise<void>;
  updateContentPlanItem: (
    id: string,
    patch: Partial<Omit<ContentPlanRecord, 'id' | 'ownerId'>>,
  ) => Promise<void>;
  removeContentPlanItem: (id: string) => Promise<void>;
  notifications: NotificationRecord[];
  markNotificationAsRead: (id: string) => Promise<void>;
  loadingData: boolean;
  dataError: string | null;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

const DEFAULT_BILLING_STATUS: BillingSubscriptionStatus = {
  configured: false,
  plan: 'free',
  status: 'none',
  customerId: null,
  subscriptionId: null,
  currentPeriodEnd: null,
  cancelAtPeriodEnd: false,
};

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<WorkspaceUser | null>(null);
  const [aiLanguage, setAiLanguageState] = useState<AppLanguage>(() => getStoredAppLanguage());
  const aiLanguageRef = useRef<AppLanguage>(aiLanguage);
  aiLanguageRef.current = aiLanguage;

  const [profile, setProfile] = useState<UserProfileRecord | null>(null);
  const [billingStatus, setBillingStatus] =
    useState<BillingSubscriptionStatus>(DEFAULT_BILLING_STATUS);
  const [channels, setChannels] = useState<ChannelRecord[]>([]);
  const [activeChannelId, setActiveChannelIdState] = useState<string>('');

  const selectActiveChannel = useCallback((id: string) => {
    setActiveChannelIdState(id);
    if (user?.uid) {
      try { window.localStorage.setItem(`cp_active_channel:${user.uid}`, id); } catch { /* storage optional */ }
    }
  }, [user?.uid]);
  const [videos, setVideos] = useState<VideoMetricInput[]>([]);
  const [dailyPerformance, setDailyPerformance] = useState<DailyPerformancePoint[]>([]);
  const [audits, setAudits] = useState<AuditRecord[]>([]);
  const [originalityReports, setOriginalityReports] = useState<OriginalityRecord[]>([]);
  const [copyrightCases, setCopyrightCases] = useState<CopyrightCaseRecord[]>([]);
  const [seoGenerations, setSeoGenerations] = useState<SeoGenerationRecord[]>([]);
  const [competitors, setCompetitors] = useState<CompetitorRecord[]>([]);
  const [contentPlan, setContentPlan] = useState<ContentPlanRecord[]>([]);
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [loadingData, setLoadingData] = useState(false);
  const [dataError, setDataError] = useState<string | null>(null);

  const [youtubeStatus, setYoutubeStatus] = useState<YouTubeOAuthStatus>({
    connected: false,
    googleEmail: null,
    oauthConfigured: false,
    redirectUri: `${window.location.origin}/auth/callback`,
  });

  useEffect(() => {
    try {
      window.localStorage.removeItem('cp_sample_mode');
    } catch {
      // Ignore storage failures
    }
  }, []);

  useEffect(() => {
    document.documentElement.lang = aiLanguage;
  }, [aiLanguage]);

  const refreshBillingStatus = useCallback(async () => {
    const currentUser = user;
    if (!currentUser || !currentUser.emailVerified) {
      setBillingStatus(DEFAULT_BILLING_STATUS);
      return;
    }
    try {
      const resp = await apiFetch('/api/billing/status');
      if (resp.ok) {
        const data = (await resp.json()) as BillingSubscriptionStatus;
        setBillingStatus(data);
      }
    } catch {
      // Keep current billing status on transient error
    }
  }, [user]);

  const refreshYouTubeStatus = useCallback(async () => {
    try {
      const resp = await apiFetch('/api/oauth/youtube/status');
      if (!resp.ok) return;
      const data = (await resp.json()) as YouTubeOAuthStatus;
      setYoutubeStatus(data);

      const currentUser = user;
      if (data.connected && currentUser?.emailVerified) {
        const [chResp, vidResp, anResp] = await Promise.all([
          apiFetch('/api/youtube/my-channels'),
          apiFetch('/api/youtube/my-videos'),
          apiFetch('/api/youtube/analytics'),
        ]);

        let syncedVideos: VideoMetricInput[] = [];
        if (vidResp.ok) {
          const vidJson = (await vidResp.json()) as {
            videos?: Array<{
              id: string;
              title: string;
              description: string;
              publishedAt: string;
              views: number;
              likes: number;
              comments: number;
              durationSeconds: number;
            }>;
          };
          if (vidJson.videos?.length) {
            syncedVideos = vidJson.videos.map((v) => ({
              id: v.id,
              title: v.title,
              description: v.description,
              publishedAt: v.publishedAt,
              views: v.views,
              likes: v.likes,
              comments: v.comments,
              durationSeconds: v.durationSeconds,
            }));
            setVideos(syncedVideos);
          }
        }

        let analyticsWatchHours = 0;
        let analyticsAvgRetention = 0;
        if (anResp.ok) {
          const anJson = (await anResp.json()) as {
            analytics: {
              estimatedMinutesWatched: number;
              averageViewPercentage: number;
              dailySeries: Array<{
                date: string;
                views: number;
                watchTimeHours: number;
                subscribersGained: number;
              }>;
            };
          };
          if (anJson.analytics) {
            analyticsWatchHours = Math.round(anJson.analytics.estimatedMinutesWatched / 60);
            analyticsAvgRetention = anJson.analytics.averageViewPercentage;
            if (anJson.analytics.dailySeries?.length) {
              setDailyPerformance(
                anJson.analytics.dailySeries.map((d) => ({
                  date: d.date.slice(5),
                  views: d.views,
                  watchTimeHours: d.watchTimeHours,
                  subscribers: d.subscribersGained,
                })),
              );
            }
          }
        }

        if (chResp.ok) {
          const chJson = (await chResp.json()) as {
            channels: Array<{
              youtubeChannelId: string;
              title: string;
              handle: string;
              subscriberCount: number;
              viewCount: number;
              videoCount: number;
            }>;
          };
          if (chJson.channels?.length) {
            const first = chJson.channels[0];
            const liveChannel: ChannelRecord = {
              id: `yt_${first.youtubeChannelId}`,
              ownerId: currentUser.uid,
              youtubeChannelId: first.youtubeChannelId,
              title: first.title,
              handle: first.handle,
              subscriberCount: first.subscriberCount,
              viewCount: first.viewCount,
              videoCount: first.videoCount,
              watchTimeHours: analyticsWatchHours,
              avgCtr: 0,
              avgRetention: analyticsAvgRetention,
              healthScore: syncedVideos.length > 0 ? 84 : 78,
              isAuthorized: true,
            };
            await upsertChannelRecord(currentUser.uid, liveChannel);
            setChannels((prev) => {
              const rest = prev.filter((c) => c.youtubeChannelId !== liveChannel.youtubeChannelId);
              return [liveChannel, ...rest];
            });
            setActiveChannelIdState((current) => {
              const stillSaved = channels.some((channel) => channel.id === current);
              const next = stillSaved ? current : liveChannel.id;
              if (user?.uid) { try { window.localStorage.setItem(`cp_active_channel:${user.uid}`, next); } catch { /* storage optional */ } }
              return next;
            });
          }
        }
      }
    } catch {
      // Keep current status on transient error
    }
  }, [user, channels]);

  const disconnectYouTube = useCallback(async () => {
    await apiFetch('/api/oauth/youtube/disconnect', { method: 'POST' });
    setDailyPerformance([]);
    await refreshYouTubeStatus();
  }, [refreshYouTubeStatus]);

  const loadWorkspaceForUser = useCallback(
    async (targetUser: WorkspaceUser) => {
      setLoadingData(true);
      setDataError(null);
      try {
        const [
          prof,
          loadedChannels,
          loadedAudits,
          loadedOrig,
          loadedCases,
          loadedSeo,
          loadedComp,
          loadedPlan,
          loadedNotifs,
        ] = await Promise.all([
          ensureUserProfile(
            targetUser.uid,
            targetUser.email || '',
            targetUser.displayName || 'Umuremyi',
          ),
          listOwnedCollection<ChannelRecord>('youtube_channels', targetUser.uid),
          listOwnedCollection<AuditRecord>('channel_audits', targetUser.uid),
          listOwnedCollection<OriginalityRecord>('originality_reports', targetUser.uid),
          listOwnedCollection<CopyrightCaseRecord>('copyright_cases', targetUser.uid),
          listOwnedCollection<SeoGenerationRecord>('seo_generations', targetUser.uid),
          listOwnedCollection<CompetitorRecord>('competitor_channels', targetUser.uid),
          listOwnedCollection<ContentPlanRecord>('content_calendar', targetUser.uid),
          listOwnedCollection<NotificationRecord>('notifications', targetUser.uid),
        ]);

        setProfile(prof);
        try {
          const explicitStored = window.localStorage.getItem(AI_LANGUAGE_STORAGE_KEY);
          if (!explicitStored && prof.language) {
            const next = normalizeAppLanguage(prof.language);
            aiLanguageRef.current = next;
            setAiLanguageState(next);
            document.documentElement.lang = next;
          }
        } catch {
          // Ignore storage read failure
        }
        setChannels(loadedChannels);
        let storedActiveId = '';
        try { storedActiveId = window.localStorage.getItem(`cp_active_channel:${targetUser.uid}`) || ''; } catch { /* storage optional */ }
        setActiveChannelIdState((prev) => {
          const next = loadedChannels.some((c) => c.id === storedActiveId)
            ? storedActiveId
            : loadedChannels.some((c) => c.id === prev) ? prev : loadedChannels[0]?.id || '';
          if (next) { try { window.localStorage.setItem(`cp_active_channel:${targetUser.uid}`, next); } catch { /* storage optional */ } }
          return next;
        });
        setAudits(loadedAudits);
        setOriginalityReports(loadedOrig);
        setCopyrightCases(loadedCases);
        setSeoGenerations(loadedSeo);
        setCompetitors(loadedComp);
        setContentPlan(loadedPlan);
        setNotifications(loadedNotifs);

        await Promise.all([refreshYouTubeStatus(), refreshBillingStatus()]);
      } catch (err) {
        setDataError(err instanceof Error ? err.message : 'Ntibyashobotse guhuza amakuru.');
      } finally {
        setLoadingData(false);
      }
    },
    [refreshBillingStatus, refreshYouTubeStatus],
  );

  const reloadWorkspace = useCallback(async () => {
    const response = await apiFetch('/api/auth/me');
    if (!response.ok) { setUser(null); return; }
    const data = await response.json() as { user: { id: string; email: string; emailVerified: boolean; displayName: string; photoURL?: string | null } };
    const current: WorkspaceUser = { uid: data.user.id, email: data.user.email, emailVerified: data.user.emailVerified, displayName: data.user.displayName, photoURL: data.user.photoURL };
    setUser(current);
    if (current.emailVerified) await loadWorkspaceForUser(current);
  }, [loadWorkspaceForUser]);

  useEffect(() => {
    let active = true;
    const initializeSession = async () => {
      try {
        const response = await apiFetch('/api/auth/me');
        if (!active) return;
        if (response.ok) {
          const data = await response.json() as { user: { id: string; email: string; emailVerified: boolean; displayName: string; photoURL?: string | null } };
          const nextUser: WorkspaceUser = { uid: data.user.id, email: data.user.email, emailVerified: data.user.emailVerified, displayName: data.user.displayName, photoURL: data.user.photoURL };
          setUser(nextUser);
          if (nextUser.emailVerified) await loadWorkspaceForUser(nextUser);
        } else {
        setProfile(null);
        setBillingStatus(DEFAULT_BILLING_STATUS);
        setChannels([]);
        setActiveChannelIdState('');
        setVideos([]);
        setDailyPerformance([]);
        setAudits([]);
        setOriginalityReports([]);
        setCopyrightCases([]);
        setSeoGenerations([]);
        setCompetitors([]);
        setContentPlan([]);
        setNotifications([]);
        }
      } catch (error) {
        console.error('Session initialization failed:', error);
      } finally {
        if (active) setAuthReady(true);
      }
    };
    void initializeSession();
    return () => { active = false; };
  }, [loadWorkspaceForUser]);

  const exitWorkspace = useCallback(async () => {
    await apiFetch('/api/auth/logout', { method: 'POST' });
    setUser(null);
    setProfile(null);
    setBillingStatus(DEFAULT_BILLING_STATUS);
    setChannels([]);
    setActiveChannelId('');
    setVideos([]);
    setDailyPerformance([]);
    setAudits([]);
    setOriginalityReports([]);
    setCopyrightCases([]);
    setSeoGenerations([]);
    setCompetitors([]);
    setContentPlan([]);
    setNotifications([]);
  }, []);

  const activeChannel = channels.find((c) => c.id === activeChannelId) ?? channels[0] ?? null;

  const updateProfileSettings = useCallback(
    async (patch: Partial<Omit<UserProfileRecord, 'uid' | 'email' | 'plan'>>) => {
      if (!user?.emailVerified) {
        throw new Error('Kwemeza imeyili birakenewe kugira ngo uhindure igenamiterere.');
      }
      await updateUserProfileRecord(user.uid, patch);
      setProfile((prev) => (prev ? { ...prev, ...patch } : prev));
    },
    [user],
  );

  const setAiLanguage = useCallback(
    async (nextLang: AppLanguage) => {
      aiLanguageRef.current = nextLang;
      setAiLanguageState(nextLang);
      persistAppLanguage(nextLang);
      document.documentElement.lang = nextLang;
      if (user?.emailVerified) {
        const langName = toAiLanguageName(nextLang);
        setProfile((prev) => (prev ? { ...prev, language: langName } : prev));
        try {
          await updateUserProfileRecord(user.uid, { language: langName });
        } catch {
          // Local toggle remains active even if profile sync fails transiently
        }
      }
    },
    [user],
  );

  const toggleAiLanguage = useCallback(async () => {
    const nextLang = toggleAppLanguage(aiLanguageRef.current);
    await setAiLanguage(nextLang);
  }, [setAiLanguage]);

  const saveConnectedChannel = useCallback(
    async (
      channel: Omit<ChannelRecord, 'id' | 'ownerId'> & { id?: string },
      fetchedVideos?: VideoMetricInput[],
    ) => {
      if (!user?.emailVerified) {
        throw new Error('Kwemeza imeyili birakenewe kugira ngo ubike shene.');
      }
      const saved = await upsertChannelRecord(user.uid, channel);
      setChannels((prev) => [saved, ...prev.filter((c) => c.id !== saved.id)]);
      selectActiveChannel(saved.id);
      if (fetchedVideos) {
        setVideos(fetchedVideos);
      }
    },
    [user, selectActiveChannel],
  );

  const removeChannel = useCallback(async (id: string) => {
    const target = channels.find((channel) => channel.id === id);
    if (!target) return;
    if (target.isAuthorized && youtubeStatus.connected) {
      const response = await apiFetch('/api/oauth/youtube/disconnect', { method: 'POST' });
      if (!response.ok) throw new Error('Could not disconnect the YouTube account.');
      setYoutubeStatus((prev) => ({ ...prev, connected: false, googleEmail: null }));
      setDailyPerformance([]);
      setVideos([]);
    }
    await deleteOwnedDoc('youtube_channels', id);
    setChannels((prev) => prev.filter((channel) => channel.id !== id));
    if (activeChannelId === id) {
      const next = channels.find((channel) => channel.id !== id)?.id || '';
      selectActiveChannel(next);
    }
  }, [channels, youtubeStatus.connected, activeChannelId, selectActiveChannel]);

  const addAudit = useCallback(
    async (audit: Omit<AuditRecord, 'id' | 'ownerId'>) => {
      if (!user?.emailVerified) {
        throw new Error('Kwemeza imeyili birakenewe kugira ngo ubike raporo.');
      }
      const saved = await saveAuditRecord(user.uid, audit);
      setAudits((prev) => [saved, ...prev]);
    },
    [user],
  );

  const addOriginalityReport = useCallback(
    async (report: Omit<OriginalityRecord, 'id' | 'ownerId'>) => {
      if (!user?.emailVerified) {
        throw new Error('Kwemeza imeyili birakenewe kugira ngo ubike isesengura.');
      }
      const saved = await saveOriginalityRecord(user.uid, report);
      setOriginalityReports((prev) => [saved, ...prev]);
    },
    [user],
  );

  const addCopyrightCase = useCallback(
    async (item: Omit<CopyrightCaseRecord, 'id' | 'ownerId'>) => {
      if (!user?.emailVerified) {
        throw new Error('Kwemeza imeyili birakenewe kugira ngo ubike ikibazo cya copyright.');
      }
      const saved = await saveCopyrightCaseRecord(user.uid, item);
      setCopyrightCases((prev) => [saved, ...prev]);
    },
    [user],
  );

  const setCopyrightCaseStatus = useCallback(
    async (id: string, status: CopyrightCaseRecord['status']) => {
      if (!user?.emailVerified) return;
      await updateCopyrightCaseStatus(id, status);
      setCopyrightCases((prev) => prev.map((c) => (c.id === id ? { ...c, status } : c)));
    },
    [user],
  );

  const addSeoGeneration = useCallback(
    async (item: Omit<SeoGenerationRecord, 'id' | 'ownerId'>) => {
      if (!user?.emailVerified) {
        throw new Error('Kwemeza imeyili birakenewe kugira ngo ubike SEO.');
      }
      const saved = await saveSeoGenerationRecord(user.uid, item);
      setSeoGenerations((prev) => [saved, ...prev]);
    },
    [user],
  );

  const addCompetitor = useCallback(
    async (item: Omit<CompetitorRecord, 'id' | 'ownerId'>) => {
      if (!user?.emailVerified) {
        throw new Error('Kwemeza imeyili birakenewe kugira ngo wandike abo muhanganye.');
      }
      const saved = await saveCompetitorRecord(user.uid, item);
      setCompetitors((prev) => [saved, ...prev]);
    },
    [user],
  );

  const removeCompetitor = useCallback(
    async (id: string) => {
      if (!user?.emailVerified) return;
      await deleteOwnedDoc('competitor_channels', id);
      setCompetitors((prev) => prev.filter((c) => c.id !== id));
    },
    [user],
  );

  const addContentPlanItem = useCallback(
    async (item: Omit<ContentPlanRecord, 'id' | 'ownerId'>) => {
      if (!user?.emailVerified) {
        throw new Error('Kwemeza imeyili birakenewe kugira ngo wongereho gahunda.');
      }
      const saved = await createContentPlanRecord(user.uid, item);
      setContentPlan((prev) => [saved, ...prev]);
    },
    [user],
  );

  const updateContentPlanItem = useCallback(
    async (id: string, patch: Partial<Omit<ContentPlanRecord, 'id' | 'ownerId'>>) => {
      if (!user?.emailVerified) return;
      await updateContentPlanRecord(id, patch);
      setContentPlan((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)));
    },
    [user],
  );

  const removeContentPlanItem = useCallback(
    async (id: string) => {
      if (!user?.emailVerified) return;
      await deleteOwnedDoc('content_calendar', id);
      setContentPlan((prev) => prev.filter((p) => p.id !== id));
    },
    [user],
  );

  const markNotificationAsRead = useCallback(
    async (id: string) => {
      if (!user?.emailVerified) return;
      await markNotificationRead(id);
      setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
    },
    [user],
  );

  return (
    <WorkspaceContext.Provider
      value={{
        authReady,
        user,
        exitWorkspace,
        reloadWorkspace,
        profile,
        aiLanguage,
        setAiLanguage,
        toggleAiLanguage,
        updateProfileSettings,
        billingStatus,
        refreshBillingStatus,
        youtubeStatus,
        refreshYouTubeStatus,
        disconnectYouTube,
        channels,
        activeChannel,
        setActiveChannelId: selectActiveChannel,
    removeChannel,
        videos,
        setVideos,
        dailyPerformance,
        saveConnectedChannel,
    removeChannel,
        audits,
        addAudit,
        originalityReports,
        addOriginalityReport,
        copyrightCases,
        addCopyrightCase,
        setCopyrightCaseStatus,
        seoGenerations,
        addSeoGeneration,
        competitors,
        addCompetitor,
        removeCompetitor,
        contentPlan,
        addContentPlanItem,
        updateContentPlanItem,
        removeContentPlanItem,
        notifications,
        markNotificationAsRead,
        loadingData,
        dataError,
      }}
    >
      {children}
    </WorkspaceContext.Provider>
  );
}

export function useWorkspace() {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) throw new Error('useWorkspace must be used inside WorkspaceProvider');
  return ctx;
}
