import { useEffect, useState, type FormEvent } from 'react';
import { ExternalLink, Flame, RefreshCw } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { useWorkspace } from '../context/WorkspaceContext';
import { apiFetch } from '../lib/apiClient';
import { formatCompactNumber } from '../utils/analyticsLogic';
import { toAiLanguageName } from '../utils/languageLogic';
import type { YouTubeVideoItem } from '../../server/youtubeService';

interface TrendBriefing {
  briefingMarkdown: string;
  sources: Array<{ url: string; title: string }>;
  generatedAt: string;
}

export default function TrendsPage() {
  const { profile, aiLanguage } = useWorkspace();
  const isEn = aiLanguage === 'en';
  const [niche, setNiche] = useState(profile?.niche || 'Ikoranabuhanga & Amashusho');
  const [country, setCountry] = useState(profile?.country || 'RW');
  const [language, setLanguage] = useState<string>(() => toAiLanguageName(aiLanguage));
  const [frequency, setFrequency] = useState('Daily');

  const [briefing, setBriefing] = useState<TrendBriefing | null>(null);
  const [trendingVideos, setTrendingVideos] = useState<YouTubeVideoItem[]>([]);
  const [loadingTrends, setLoadingTrends] = useState(false);
  const [loadingVideos, setLoadingVideos] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLanguage(toAiLanguageName(aiLanguage));
    setBriefing(null);
    apiFetch('/api/ai/trends/cached', {
      headers: { 'X-AI-Language': toAiLanguageName(aiLanguage) },
    })
      .then((r) => r.json())
      .then((d: { cached?: TrendBriefing | null }) => {
        if (d.cached) setBriefing(d.cached);
      })
      .catch(() => {});
  }, [aiLanguage]);

  const handleResearchTrends = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoadingTrends(true);
    try {
      const res = await apiFetch('/api/ai/trends', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ niche: niche.trim(), country, language }),
      });
      const data = (await res.json()) as TrendBriefing & { error?: string };
      if (!res.ok) {
        setError(
          data.error ||
            (isEn ? 'Could not fetch live trends.' : 'Ntibyashobotse kubona ibigezweho.'),
        );
        return;
      }
      setBriefing(data);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isEn
            ? 'Trend research failed.'
            : 'Gushakisha ibigezweho byanze.',
      );
    } finally {
      setLoadingTrends(false);
    }
  };

  const handleLoadYouTubePopular = async () => {
    setLoadingVideos(true);
    setError(null);
    try {
      const res = await apiFetch(`/api/youtube/trending?region=${encodeURIComponent(country)}`);
      const data = (await res.json()) as { videos?: YouTubeVideoItem[]; error?: string };
      if (!res.ok) {
        setError(
          data.error ||
            (isEn
              ? 'Could not load trending YouTube videos.'
              : 'Ntibyashobotse kubona amashusho akunzwe kuri YouTube.'),
        );
        return;
      }
      setTrendingVideos(data.videos ?? []);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isEn
            ? 'Could not load videos.'
            : 'Kuzana amashusho byanze.',
      );
    } finally {
      setLoadingVideos(false);
    }
  };

  return (
    <AppShell
      title={isEn ? 'Trends & YouTube News' : 'Ibigezweho & Amakuru ya YouTube'}
      subtitle={
        isEn
          ? 'Monitor niche trends, YouTube policy updates, and top regional videos.'
          : 'Kurikirana ibigezweho mu cyiciro cyawe, amakuru mashya ya YouTube, n’amashusho akunzwe mu gihugu.'
      }
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-4 space-y-5">
          <form
            onSubmit={handleResearchTrends}
            className="p-5 rounded-xl bg-[#0E1525] border border-slate-800/80 space-y-4"
          >
            <h2 className="text-base font-semibold text-slate-100">
              {isEn ? 'Research Preferences' : 'Igenamiterere ry’Ubushakashatsi'}
            </h2>

            <div>
              <label htmlFor="tr-niche" className="block text-xs font-medium text-slate-300 mb-1">
                {isEn ? 'Channel Niche *' : 'Icyiciro cya Shene *'}
              </label>
              <input
                id="tr-niche"
                type="text"
                required
                value={niche}
                onChange={(e) => setNiche(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#070B14] border border-slate-700 text-sm text-slate-100 focus:outline-none focus:border-blue-500"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="tr-country" className="block text-xs font-medium text-slate-300 mb-1">
                  {isEn ? 'Country' : 'Igihugu'}
                </label>
                <select
                  id="tr-country"
                  value={country}
                  onChange={(e) => setCountry(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-[#070B14] border border-slate-700 text-sm text-slate-100"
                >
                  <option value="RW">Rwanda (RW)</option>
                  <option value="KE">Kenya (KE)</option>
                  <option value="UG">Uganda (UG)</option>
                  <option value="US">United States (US)</option>
                  <option value="GB">United Kingdom (GB)</option>
                  <option value="CA">Canada (CA)</option>
                  <option value="FR">France (FR)</option>
                </select>
              </div>
              <div>
                <label htmlFor="tr-lang" className="block text-xs font-medium text-slate-300 mb-1">
                  {isEn ? 'Language' : 'Ururimi'}
                </label>
                <input
                  id="tr-lang"
                  type="text"
                  value={language}
                  onChange={(e) => setLanguage(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-[#070B14] border border-slate-700 text-sm text-slate-100"
                />
              </div>
            </div>

            <div>
              <label htmlFor="tr-freq" className="block text-xs font-medium text-slate-300 mb-1">
                {isEn ? 'Briefing Frequency' : 'Inshuro z’Raporo'}
              </label>
              <select
                id="tr-freq"
                value={frequency}
                onChange={(e) => setFrequency(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#070B14] border border-slate-700 text-sm text-slate-100"
              >
                <option value="Daily">{isEn ? 'Daily Briefing' : 'Raporo ya Buri Munsi'}</option>
                <option value="Weekly">{isEn ? 'Weekly Digest' : 'Raporo ya Buri Cyumweru'}</option>
              </select>
            </div>

            {error && (
              <div
                role="alert"
                className="p-3 rounded-lg bg-red-950/50 border border-red-800/70 text-xs text-red-200"
              >
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loadingTrends}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-sm font-medium text-white"
            >
              <RefreshCw className={`w-4 h-4 ${loadingTrends ? 'animate-spin' : ''}`} />
              <span>
                {loadingTrends
                  ? isEn
                    ? 'Researching...'
                    : 'Birashakishwa...'
                  : isEn
                    ? 'Refresh Live Trends'
                    : 'Shaka Ibigezweho Nonaha'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => void handleLoadYouTubePopular()}
              disabled={loadingVideos}
              className="w-full py-2 px-4 rounded-lg border border-slate-700 bg-[#070B14] hover:bg-slate-800 text-xs font-medium text-slate-200"
            >
              {loadingVideos
                ? isEn
                  ? 'Loading...'
                  : 'Biraza...'
                : isEn
                  ? `Load Trending Videos (${country})`
                  : `Reba Amashusho Akunzwe (${country})`}
            </button>
          </form>
        </div>

        <div className="lg:col-span-8 space-y-6">
          {briefing ? (
            <div className="p-6 rounded-xl bg-[#0E1525] border border-slate-800/80 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 pb-3">
                <h2 className="text-base font-semibold text-slate-100">
                  {isEn
                    ? 'Trends & YouTube Updates Briefing'
                    : 'Raporo y’Ibigezweho n’Amakuru ya YouTube'}
                </h2>
                <span className="text-xs font-mono text-slate-400">
                  {isEn ? 'Updated' : 'Yavuguruwe'} {new Date(briefing.generatedAt).toLocaleString()}
                </span>
              </div>
              <div className="text-sm text-slate-200 whitespace-pre-wrap leading-relaxed">
                {briefing.briefingMarkdown}
              </div>
              {briefing.sources.length > 0 && (
                <div className="pt-4 border-t border-slate-800/80">
                  <div className="text-xs font-semibold text-slate-300 mb-2">
                    {isEn ? 'Sources' : 'Inkomoko z’Amakuru'}
                  </div>
                  <ul className="space-y-1.5 text-xs">
                    {briefing.sources
                      .filter((src) => /^https?:\/\//i.test(src.url))
                      .map((src) => (
                        <li key={src.url}>
                          <a
                            href={src.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 text-blue-400 hover:text-blue-300 break-all"
                          >
                            <ExternalLink className="w-3 h-3 shrink-0" />
                            <span>{src.title}</span>
                          </a>
                        </li>
                      ))}
                  </ul>
                </div>
              )}
            </div>
          ) : (
            <div className="p-8 rounded-xl bg-[#0E1525] border border-slate-800/80 text-center space-y-2">
              <Flame className="w-7 h-7 text-red-400 mx-auto" />
              <div className="text-sm font-semibold text-slate-100">
                {isEn ? 'Live Trend Research' : 'Ubushakashatsi bw’Ibigezweho'}
              </div>
              <p className="text-xs text-slate-400 max-w-md mx-auto">
                {isEn
                  ? 'Click "Refresh Live Trends" to fetch current YouTube news and emerging topic ideas.'
                  : 'Kanda “Shaka Ibigezweho Nonaha” kugira ngo ubone amakuru mashya ya YouTube n’ibitekerezo by’amashusho bikunzwe.'}
              </p>
            </div>
          )}

          {trendingVideos.length > 0 && (
            <div className="p-5 rounded-xl bg-[#0E1525] border border-slate-800/80 space-y-3">
              <h3 className="text-sm font-semibold text-slate-100">
                {isEn
                  ? `Popular Videos on YouTube (${country})`
                  : `Amashusho Akunzwe kuri YouTube (${country})`}
              </h3>
              <div className="divide-y divide-slate-800/80">
                {trendingVideos.map((v) => (
                  <div key={v.id} className="py-3 flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-slate-100 truncate">{v.title}</div>
                      <div className="text-xs text-slate-400 mt-0.5">
                        {isEn ? 'Published' : 'Yashyizweho'} {v.publishedAt.slice(0, 10)}
                      </div>
                    </div>
                    <div className="text-right font-mono tabular-nums text-xs text-slate-300 shrink-0">
                      {formatCompactNumber(v.views)} views
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
}
