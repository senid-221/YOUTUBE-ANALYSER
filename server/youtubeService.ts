import { extractYouTubeChannelLookup } from '../src/utils/analyticsLogic.ts';

const YT_DATA_BASE = 'https://www.googleapis.com/youtube/v3';
const YT_ANALYTICS_BASE = 'https://youtubeanalytics.googleapis.com/v2';

export interface YouTubeChannelProfile {
  youtubeChannelId: string;
  title: string;
  handle: string;
  description: string;
  thumbnailUrl: string;
  country?: string;
  publishedAt: string;
  subscriberCount: number;
  viewCount: number;
  videoCount: number;
  uploadsPlaylistId?: string;
  isAuthorized: boolean;
}

export interface YouTubeVideoItem {
  id: string;
  title: string;
  description: string;
  publishedAt: string;
  thumbnailUrl: string;
  tags: string[];
  categoryId?: string;
  durationIso: string;
  durationSeconds: number;
  views: number;
  likes: number;
  comments: number;
}

export interface YouTubeAnalyticsSummary {
  startDate: string;
  endDate: string;
  views: number;
  estimatedMinutesWatched: number;
  averageViewDurationSeconds: number;
  averageViewPercentage: number;
  subscribersGained: number;
  subscribersLost: number;
  dailySeries: Array<{
    date: string;
    views: number;
    watchTimeHours: number;
    subscribersGained: number;
  }>;
}

function parseIsoDurationToSeconds(iso: string): number {
  const match = iso.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
  if (!match) return 0;
  const h = Number(match[1] ?? 0);
  const m = Number(match[2] ?? 0);
  const s = Number(match[3] ?? 0);
  return h * 3600 + m * 60 + s;
}

async function fetchYouTubeApiJson<T>(
  url: string,
  auth: { accessToken?: string | null; apiKey?: string | null },
): Promise<T> {
  const targetUrl = new URL(url);
  const headers: Record<string, string> = { Accept: 'application/json' };

  if (auth.accessToken) {
    headers['Authorization'] = `Bearer ${auth.accessToken}`;
  } else if (auth.apiKey) {
    targetUrl.searchParams.set('key', auth.apiKey);
  } else {
    throw new Error(
      'YouTube API credentials not configured. Connect your Google YouTube account or set YOUTUBE_API_KEY in Settings > Secrets.',
    );
  }

  let response: Response;
  try {
    response = await fetch(targetUrl.toString(), { headers, signal: AbortSignal.timeout(20000) });
  } catch (error) {
    const detail = error instanceof Error ? error.message : 'Network request failed';
    throw new Error('Could not reach YouTube Data API: ' + detail);
  }
  const raw = await response.text();
  let data: (T & { error?: { message?: string; code?: number } }) | null = null;
  try {
    data = raw ? JSON.parse(raw) as T & { error?: { message?: string; code?: number } } : null;
  } catch {
    throw new Error('YouTube API returned an unreadable response (HTTP ' + response.status + '). Check API availability and credentials.');
  }
  if (!response.ok || data?.error) throw new Error(data?.error?.message || 'YouTube API request failed (' + response.status + ')');
  if (!data) throw new Error('YouTube API returned an empty response.');
  return data;
}

interface RawYtChannelResponse {
  items?: Array<{
    id: string;
    snippet?: {
      title?: string;
      customUrl?: string;
      description?: string;
      country?: string;
      publishedAt?: string;
      thumbnails?: {
        high?: { url?: string };
        medium?: { url?: string };
        default?: { url?: string };
      };
    };
    statistics?: {
      subscriberCount?: string;
      viewCount?: string;
      videoCount?: string;
    };
    contentDetails?: {
      relatedPlaylists?: { uploads?: string };
    };
  }>;
}

function mapChannelItem(
  item: NonNullable<RawYtChannelResponse['items']>[number],
  isAuthorized: boolean,
): YouTubeChannelProfile {
  return {
    youtubeChannelId: item.id,
    title: item.snippet?.title || 'Untitled Channel',
    handle: item.snippet?.customUrl || item.id,
    description: item.snippet?.description || '',
    thumbnailUrl:
      item.snippet?.thumbnails?.high?.url ||
      item.snippet?.thumbnails?.medium?.url ||
      item.snippet?.thumbnails?.default?.url ||
      '',
    country: item.snippet?.country,
    publishedAt: item.snippet?.publishedAt || '',
    subscriberCount: Number(item.statistics?.subscriberCount || 0),
    viewCount: Number(item.statistics?.viewCount || 0),
    videoCount: Number(item.statistics?.videoCount || 0),
    uploadsPlaylistId: item.contentDetails?.relatedPlaylists?.uploads,
    isAuthorized,
  };
}

export async function fetchAuthorizedChannels(accessToken: string): Promise<YouTubeChannelProfile[]> {
  const data = await fetchYouTubeApiJson<RawYtChannelResponse>(
    `${YT_DATA_BASE}/channels?part=snippet,statistics,contentDetails&mine=true&maxResults=10`,
    { accessToken },
  );
  return (data.items ?? []).map((item) => mapChannelItem(item, true));
}

export async function fetchPublicChannelProfile(
  rawQuery: string,
  auth: { accessToken?: string | null; apiKey?: string | null },
): Promise<YouTubeChannelProfile> {
  const lookup = extractYouTubeChannelLookup(rawQuery);
  if (lookup.type === 'invalid') {
    throw new Error('Enter a valid YouTube channel ID (UC...), @handle, or youtube.com channel URL.');
  }

  const url = new URL(`${YT_DATA_BASE}/channels`);
  url.searchParams.set('part', 'snippet,statistics,contentDetails');
  if (lookup.type === 'id') {
    url.searchParams.set('id', lookup.value);
  } else if (lookup.type === 'handle') {
    url.searchParams.set('forHandle', lookup.value.replace(/^@/, ''));
  } else {
    url.searchParams.set('forUsername', lookup.value);
  }

  const data = await fetchYouTubeApiJson<RawYtChannelResponse>(url.toString(), auth);
  const first = data.items?.[0];
  if (!first) {
    throw new Error('No YouTube channel matched that handle, ID, or URL.');
  }
  return mapChannelItem(first, false);
}

export async function fetchChannelRecentVideos(
  uploadsPlaylistId: string,
  auth: { accessToken?: string | null; apiKey?: string | null },
  maxResults = 20,
): Promise<YouTubeVideoItem[]> {
  if (!uploadsPlaylistId) return [];

  const playlistRes = await fetchYouTubeApiJson<{
    items?: Array<{ contentDetails?: { videoId?: string } }>;
  }>(
    `${YT_DATA_BASE}/playlistItems?part=contentDetails&playlistId=${encodeURIComponent(uploadsPlaylistId)}&maxResults=${Math.min(25, maxResults)}`,
    auth,
  );

  const videoIds = (playlistRes.items ?? [])
    .map((i) => i.contentDetails?.videoId)
    .filter((id): id is string => Boolean(id));

  if (videoIds.length === 0) return [];

  const videosRes = await fetchYouTubeApiJson<{
    items?: Array<{
      id: string;
      snippet?: {
        title?: string;
        description?: string;
        publishedAt?: string;
        tags?: string[];
        categoryId?: string;
        thumbnails?: {
          high?: { url?: string };
          medium?: { url?: string };
        };
      };
      statistics?: {
        viewCount?: string;
        likeCount?: string;
        commentCount?: string;
      };
      contentDetails?: {
        duration?: string;
      };
    }>;
  }>(
    `${YT_DATA_BASE}/videos?part=snippet,statistics,contentDetails&id=${encodeURIComponent(videoIds.join(','))}`,
    auth,
  );

  return (videosRes.items ?? []).map((v) => {
    const durationIso = v.contentDetails?.duration || 'PT0S';
    return {
      id: v.id,
      title: v.snippet?.title || 'Untitled Video',
      description: v.snippet?.description || '',
      publishedAt: v.snippet?.publishedAt || '',
      thumbnailUrl:
        v.snippet?.thumbnails?.high?.url || v.snippet?.thumbnails?.medium?.url || '',
      tags: v.snippet?.tags ?? [],
      categoryId: v.snippet?.categoryId,
      durationIso,
      durationSeconds: parseIsoDurationToSeconds(durationIso),
      views: Number(v.statistics?.viewCount || 0),
      likes: Number(v.statistics?.likeCount || 0),
      comments: Number(v.statistics?.commentCount || 0),
    };
  });
}


export async function searchPublicYouTubeVideos(
  query: string,
  auth: { accessToken?: string | null; apiKey?: string | null },
  maxResults = 12,
): Promise<YouTubeVideoItem[]> {
  const searchUrl = new URL(`${YT_DATA_BASE}/search`);
  searchUrl.searchParams.set('part', 'snippet');
  searchUrl.searchParams.set('type', 'video');
  searchUrl.searchParams.set('q', query.slice(0, 180));
  searchUrl.searchParams.set('order', 'relevance');
  searchUrl.searchParams.set('maxResults', String(Math.min(25, Math.max(1, maxResults))));
  const search = await fetchYouTubeApiJson<{
    items?: Array<{ id?: { videoId?: string } }>;
  }>(searchUrl.toString(), auth);
  const ids = (search.items ?? []).map((item) => item.id?.videoId).filter((id): id is string => Boolean(id));
  if (!ids.length) return [];
  const videosUrl = new URL(`${YT_DATA_BASE}/videos`);
  videosUrl.searchParams.set('part', 'snippet,statistics,contentDetails');
  videosUrl.searchParams.set('id', ids.join(','));
  const data = await fetchYouTubeApiJson<{
    items?: Array<{
      id: string;
      snippet?: { title?: string; description?: string; publishedAt?: string; tags?: string[]; categoryId?: string; thumbnails?: { high?: { url?: string }; medium?: { url?: string } } };
      statistics?: { viewCount?: string; likeCount?: string; commentCount?: string };
      contentDetails?: { duration?: string };
    }>;
  }>(videosUrl.toString(), auth);
  return (data.items ?? []).map((video) => {
    const durationIso = video.contentDetails?.duration || 'PT0S';
    return {
      id: video.id,
      title: video.snippet?.title || 'Untitled Video',
      description: video.snippet?.description || '',
      publishedAt: video.snippet?.publishedAt || '',
      thumbnailUrl: video.snippet?.thumbnails?.high?.url || video.snippet?.thumbnails?.medium?.url || '',
      tags: video.snippet?.tags ?? [],
      categoryId: video.snippet?.categoryId,
      durationIso,
      durationSeconds: parseIsoDurationToSeconds(durationIso),
      views: Number(video.statistics?.viewCount || 0),
      likes: Number(video.statistics?.likeCount || 0),
      comments: Number(video.statistics?.commentCount || 0),
    };
  });
}

export async function fetchPublicVideoComments(
  videoId: string,
  auth: { accessToken?: string | null; apiKey?: string | null },
  maxResults = 30,
): Promise<Array<{ text: string; likeCount: number; publishedAt: string }>> {
  const url = new URL(`${YT_DATA_BASE}/commentThreads`);
  url.searchParams.set('part', 'snippet');
  url.searchParams.set('videoId', videoId);
  url.searchParams.set('order', 'relevance');
  url.searchParams.set('textFormat', 'plainText');
  url.searchParams.set('maxResults', String(Math.min(100, Math.max(1, maxResults))));
  const data = await fetchYouTubeApiJson<{
    items?: Array<{ snippet?: { topLevelComment?: { snippet?: { textDisplay?: string; likeCount?: number; publishedAt?: string } } } }>;
  }>(url.toString(), auth);
  return (data.items ?? []).flatMap((item) => {
    const comment = item.snippet?.topLevelComment?.snippet;
    return comment?.textDisplay ? [{ text: comment.textDisplay.slice(0, 1200), likeCount: Number(comment.likeCount || 0), publishedAt: comment.publishedAt || '' }] : [];
  });
}

export async function fetchYouTubeAnalyticsReport(
  accessToken: string,
  startDate: string,
  endDate: string,
): Promise<YouTubeAnalyticsSummary> {
  const url = new URL(`${YT_ANALYTICS_BASE}/reports`);
  url.searchParams.set('ids', 'channel==MINE');
  url.searchParams.set('startDate', startDate);
  url.searchParams.set('endDate', endDate);
  url.searchParams.set(
    'metrics',
    'views,estimatedMinutesWatched,averageViewDuration,averageViewPercentage,subscribersGained,subscribersLost',
  );
  url.searchParams.set('dimensions', 'day');
  url.searchParams.set('sort', 'day');

  const data = await fetchYouTubeApiJson<{
    rows?: Array<[string, number, number, number, number, number, number]>;
  }>(url.toString(), { accessToken });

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
      subscribersGained: gained,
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
    dailySeries,
  };
}

export async function fetchMostPopularYouTubeVideos(
  regionCode: string,
  auth: { accessToken?: string | null; apiKey?: string | null },
): Promise<YouTubeVideoItem[]> {
  const url = new URL(`${YT_DATA_BASE}/videos`);
  url.searchParams.set('part', 'snippet,statistics,contentDetails');
  url.searchParams.set('chart', 'mostPopular');
  url.searchParams.set('regionCode', regionCode.toUpperCase().slice(0, 2) || 'US');
  url.searchParams.set('maxResults', '12');

  const res = await fetchYouTubeApiJson<{
    items?: Array<{
      id: string;
      snippet?: {
        title?: string;
        description?: string;
        publishedAt?: string;
        tags?: string[];
        categoryId?: string;
        thumbnails?: { high?: { url?: string }; medium?: { url?: string } };
      };
      statistics?: { viewCount?: string; likeCount?: string; commentCount?: string };
      contentDetails?: { duration?: string };
    }>;
  }>(url.toString(), auth);

  return (res.items ?? []).map((v) => {
    const durationIso = v.contentDetails?.duration || 'PT0S';
    return {
      id: v.id,
      title: v.snippet?.title || 'Trending Video',
      description: v.snippet?.description || '',
      publishedAt: v.snippet?.publishedAt || '',
      thumbnailUrl: v.snippet?.thumbnails?.high?.url || v.snippet?.thumbnails?.medium?.url || '',
      tags: v.snippet?.tags ?? [],
      categoryId: v.snippet?.categoryId,
      durationIso,
      durationSeconds: parseIsoDurationToSeconds(durationIso),
      views: Number(v.statistics?.viewCount || 0),
      likes: Number(v.statistics?.likeCount || 0),
      comments: Number(v.statistics?.commentCount || 0),
    };
  });
}


export interface ReuseDiscoveryCandidate {
  sourceVideoId: string;
  sourceTitle: string;
  sourceUrl: string;
  candidateVideoId: string;
  candidateTitle: string;
  candidateChannelTitle: string;
  candidateUrl: string;
  publishedAt: string;
  description: string;
}

export async function discoverSimilarPublicVideos(
  channel: YouTubeChannelProfile,
  videos: YouTubeVideoItem[],
  auth: { accessToken?: string | null; apiKey?: string | null },
): Promise<ReuseDiscoveryCandidate[]> {
  const results: ReuseDiscoveryCandidate[] = [];
  for (const source of videos.slice(0, 12)) {
    const url = new URL(`${YT_DATA_BASE}/search`);
    url.searchParams.set('part', 'snippet');
    url.searchParams.set('type', 'video');
    url.searchParams.set('q', source.title.slice(0, 100));
    url.searchParams.set('maxResults', '5');
    url.searchParams.set('order', 'relevance');
    const data = await fetchYouTubeApiJson<{
      items?: Array<{
        id?: { videoId?: string };
        snippet?: { title?: string; channelTitle?: string; publishedAt?: string; description?: string };
      }>;
    }>(url.toString(), auth);
    for (const item of data.items ?? []) {
      const id = item.id?.videoId;
      if (!id || id === source.id) continue;
      results.push({
        sourceVideoId: source.id,
        sourceTitle: source.title,
        sourceUrl: `https://www.youtube.com/watch?v=${source.id}`,
        candidateVideoId: id,
        candidateTitle: item.snippet?.title || 'Untitled video',
        candidateChannelTitle: item.snippet?.channelTitle || 'Unknown channel',
        candidateUrl: `https://www.youtube.com/watch?v=${id}`,
        publishedAt: item.snippet?.publishedAt || '',
        description: item.snippet?.description || '',
      });
    }
  }
  const unique = new Map<string, ReuseDiscoveryCandidate>();
  for (const item of results) unique.set(item.candidateVideoId, item);
  return [...unique.values()];
}
