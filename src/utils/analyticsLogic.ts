export interface VideoMetricInput {
  id: string;
  title: string;
  description?: string;
  publishedAt: string;
  views: number;
  likes: number;
  comments: number;
  durationSeconds?: number;
}

export interface ChannelHealthInput {
  avgCtr: number; // percentage e.g. 6.4
  avgRetention: number; // percentage e.g. 48.0
  uploadsLast30Days: number;
  avgEngagementRate: number; // percentage e.g. 4.2
}

export interface UploadWindowRecommendation {
  dayOfWeek: string;
  hourRange: string;
  avgViews: number;
  sampleSize: number;
  confidence: 'high' | 'moderate' | 'low';
}

export interface MetadataRepetitionResult {
  duplicateTitlePairs: number;
  repeatedDescriptionLeadCount: number;
  avgTitleSimilarity: number;
  riskSignals: string[];
}

export function formatCompactNumber(num: number): string {
  if (!Number.isFinite(num) || num < 0) return '0';
  if (num >= 1_000_000_000) return `${(num / 1_000_000_000).toFixed(1)}B`;
  if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(1)}M`;
  if (num >= 1_000) return `${(num / 1_000).toFixed(1)}K`;
  return Math.round(num).toLocaleString('en-US');
}

export function computeChannelHealthScore(input: ChannelHealthInput): number {
  const ctrScore = Math.min(30, Math.max(0, (input.avgCtr / 8) * 30));
  const retentionScore = Math.min(35, Math.max(0, (input.avgRetention / 55) * 35));
  const consistencyScore = Math.min(20, Math.max(0, (input.uploadsLast30Days / 8) * 20));
  const engagementScore = Math.min(15, Math.max(0, (input.avgEngagementRate / 5) * 15));
  return Math.round(ctrScore + retentionScore + consistencyScore + engagementScore);
}

export function extractYouTubeChannelLookup(rawInput: string): {
  type: 'id' | 'handle' | 'username' | 'invalid';
  value: string;
} {
  const trimmed = rawInput.trim();
  if (!trimmed) return { type: 'invalid', value: '' };

  // Direct UC... channel ID
  if (/^UC[a-zA-Z0-9_-]{20,26}$/.test(trimmed)) {
    return { type: 'id', value: trimmed };
  }

  // Direct @handle
  if (/^@[a-zA-Z0-9._-]{2,60}$/.test(trimmed)) {
    return { type: 'handle', value: trimmed };
  }

  try {
    const parsed = new URL(trimmed.startsWith('http') ? trimmed : `https://${trimmed}`);
    if (!parsed.hostname.includes('youtube.com') && !parsed.hostname.includes('youtu.be')) {
      return { type: 'invalid', value: '' };
    }
    const parts = parsed.pathname.split('/').filter(Boolean);
    if (parts[0] === 'channel' && parts[1] && /^UC[a-zA-Z0-9_-]{20,26}$/.test(parts[1])) {
      return { type: 'id', value: parts[1] };
    }
    if (parts[0] && parts[0].startsWith('@')) {
      return { type: 'handle', value: parts[0] };
    }
    if ((parts[0] === 'user' || parts[0] === 'c') && parts[1]) {
      return { type: 'username', value: parts[1] };
    }
    if (parts[0] && /^[a-zA-Z0-9._-]{2,60}$/.test(parts[0])) {
      return { type: 'handle', value: `@${parts[0]}` };
    }
  } catch {
    if (/^[a-zA-Z0-9._-]{3,60}$/.test(trimmed)) {
      return { type: 'handle', value: `@${trimmed}` };
    }
  }

  return { type: 'invalid', value: '' };
}

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export function analyzeUploadWindows(
  videos: VideoMetricInput[],
  timeZone = 'UTC',
): {
  recommendations: UploadWindowRecommendation[];
  limitationNote: string;
} {
  if (!videos.length) {
    return {
      recommendations: [],
      limitationNote:
        'No historical video publish timestamps available yet. Connect a channel or load video history to compute publishing window confidence.',
    };
  }

  const buckets = new Map<string, { day: string; hour: number; totalViews: number; count: number }>();

  for (const video of videos) {
    const dt = new Date(video.publishedAt);
    if (Number.isNaN(dt.getTime())) continue;

    let dayName = DAYS[dt.getUTCDay()];
    let hour = dt.getUTCHours();

    try {
      const formatter = new Intl.DateTimeFormat('en-US', {
        timeZone,
        weekday: 'long',
        hour: 'numeric',
        hour12: false,
      });
      const parts = formatter.formatToParts(dt);
      const wd = parts.find((p) => p.type === 'weekday')?.value;
      const hr = parts.find((p) => p.type === 'hour')?.value;
      if (wd) dayName = wd;
      if (hr !== undefined) hour = Number(hr) % 24;
    } catch {
      // Fallback to UTC if invalid timezone
    }

    const windowStart = Math.floor(hour / 3) * 3;
    const key = `${dayName}-${windowStart}`;
    const existing = buckets.get(key) ?? {
      day: dayName,
      hour: windowStart,
      totalViews: 0,
      count: 0,
    };
    existing.totalViews += video.views;
    existing.count += 1;
    buckets.set(key, existing);
  }

  const recommendations: UploadWindowRecommendation[] = Array.from(buckets.values())
    .map((b) => {
      const avgViews = Math.round(b.totalViews / b.count);
      const pad = (n: number) => `${String(n).padStart(2, '0')}:00`;
      const confidence: 'high' | 'moderate' | 'low' =
        b.count >= 4 ? 'high' : b.count >= 2 ? 'moderate' : 'low';
      return {
        dayOfWeek: b.day,
        hourRange: `${pad(b.hour)} – ${pad((b.hour + 3) % 24)}`,
        avgViews,
        sampleSize: b.count,
        confidence,
      };
    })
    .sort((a, b) => b.avgViews - a.avgViews)
    .slice(0, 7);

  const limitationNote =
    videos.length < 10
      ? `Based on ${videos.length} published videos. Confidence is limited until at least 15–20 uploads and YouTube Analytics audience-activity data are connected.`
      : `Calculated from ${videos.length} historical upload timestamps in ${timeZone}. Public data reflects publish time performance rather than private real-time subscriber online graphs.`;

  return { recommendations, limitationNote };
}

function tokenize(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((t) => t.length > 2),
  );
}

function jaccard(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let intersection = 0;
  for (const item of a) {
    if (b.has(item)) intersection += 1;
  }
  const union = a.size + b.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

export function detectMetadataRepetition(videos: VideoMetricInput[]): MetadataRepetitionResult {
  if (videos.length < 2) {
    return {
      duplicateTitlePairs: 0,
      repeatedDescriptionLeadCount: 0,
      avgTitleSimilarity: 0,
      riskSignals: [],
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

  const leadMap = new Map<string, number>();
  for (const v of videos) {
    const lead = (v.description ?? '').trim().slice(0, 90).toLowerCase();
    if (lead.length >= 20) {
      leadMap.set(lead, (leadMap.get(lead) ?? 0) + 1);
    }
  }
  let repeatedDescriptionLeadCount = 0;
  for (const count of leadMap.values()) {
    if (count > 1) repeatedDescriptionLeadCount += count - 1;
  }

  const avgTitleSimilarity = pairCount > 0 ? Number((similaritySum / pairCount).toFixed(2)) : 0;
  const riskSignals: string[] = [];

  if (duplicateTitlePairs > 0) {
    riskSignals.push(`${duplicateTitlePairs} video title pair(s) share 65%+ token overlap.`);
  }
  if (repeatedDescriptionLeadCount > 0) {
    riskSignals.push(
      `${repeatedDescriptionLeadCount} video(s) open with identical description text, which can look templated.`,
    );
  }
  if (avgTitleSimilarity >= 0.4) {
    riskSignals.push('High average title similarity across uploads; vary angles and hooks.');
  }

  return {
    duplicateTitlePairs,
    repeatedDescriptionLeadCount,
    avgTitleSimilarity,
    riskSignals,
  };
}
