import { useState, type FormEvent } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Plus, Sparkles, Trash2, Users } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { useWorkspace } from '../context/WorkspaceContext';
import { apiFetch } from '../lib/apiClient';
import { formatCompactNumber, type VideoMetricInput } from '../utils/analyticsLogic';
import { toAiLanguageName } from '../utils/languageLogic';

interface GapReport {
  executiveSummary: string;
  contentGaps: string[];
  topicOpportunities: string[];
  differentiationStrategies: string[];
}

export default function CompetitorsPage() {
  const { activeChannel, competitors, addCompetitor, removeCompetitor, profile, aiLanguage } =
    useWorkspace();
  const isEn = aiLanguage === 'en';
  const [query, setQuery] = useState('');
  const [adding, setAdding] = useState(false);
  const [runningGap, setRunningGap] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [gapReport, setGapReport] = useState<GapReport | null>(null);

  const handleAddCompetitor = async (e: FormEvent) => {
    e.preventDefault();
    if (!query.trim()) {
      setError(
        isEn
          ? 'Enter a competitor channel URL, @handle, or ID.'
          : 'Andika link ya shene muhanganye, @izina, cyangwa ID.',
      );
      return;
    }
    setError(null);
    setAdding(true);
    try {
      const res = await apiFetch(
        `/api/youtube/public-channel?q=${encodeURIComponent(query.trim())}`,
      );
      const data = (await res.json()) as {
        error?: string;
        channel?: {
          youtubeChannelId: string;
          title: string;
          handle: string;
          subscriberCount: number;
          viewCount: number;
          videoCount: number;
        };
        videos?: VideoMetricInput[];
      };
      if (!res.ok || !data.channel) {
        setError(
          data.error ||
            (isEn ? 'Could not find that channel.' : 'Ntibyashobotse kubona iyo shene.'),
        );
        return;
      }

      const vids = data.videos ?? [];
      let uploadsPerMonth = 0;
      if (vids.length >= 2) {
        const timestamps = vids
          .map((v) => Date.parse(v.publishedAt))
          .filter((t) => Number.isFinite(t))
          .sort((a, b) => a - b);
        if (timestamps.length >= 2) {
          const spanDays = Math.max(
            7,
            (timestamps[timestamps.length - 1] - timestamps[0]) / (1000 * 60 * 60 * 24),
          );
          uploadsPerMonth = Number(((timestamps.length / spanDays) * 30).toFixed(1));
        }
      } else if (vids.length === 1) {
        uploadsPerMonth = 1;
      }

      await addCompetitor({
        youtubeChannelId: data.channel.youtubeChannelId,
        title: data.channel.title,
        handle: data.channel.handle,
        subscriberCount: data.channel.subscriberCount,
        viewCount: data.channel.viewCount,
        videoCount: data.channel.videoCount,
        uploadsPerMonth,
        gapSummary: isEn
          ? 'Synced from YouTube Data API.'
          : 'Yongeweho ivuye kuri YouTube Data API.',
      });
      setQuery('');
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isEn
            ? 'Failed to add competitor.'
            : 'Kongeraho shene byanze.',
      );
    } finally {
      setAdding(false);
    }
  };

  const handleRunGapAnalysis = async () => {
    if (competitors.length === 0) return;
    setError(null);
    setRunningGap(true);
    try {
      const res = await apiFetch('/api/ai/competitor-gap', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ownChannelTitle:
            activeChannel?.title || profile?.displayName || (isEn ? 'My Channel' : 'Shene Yanjye'),
          ownNiche: profile?.niche || (isEn ? 'Technology' : 'Ikoranabuhanga'),
          language: toAiLanguageName(aiLanguage),
          competitors: competitors.map((c) => ({
            title: c.title,
            subscribers: c.subscriberCount,
            views: c.viewCount,
            videoCount: c.videoCount,
            uploadsPerMonth: c.uploadsPerMonth,
          })),
        }),
      });
      const data = (await res.json()) as { report?: GapReport; error?: string };
      if (!res.ok || !data.report) {
        setError(
          data.error ||
            (isEn ? 'Could not run gap analysis.' : 'Ntibyashobotse gukora isesengura.'),
        );
        return;
      }
      setGapReport(data.report);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : isEn ? 'Analysis failed.' : 'Isesengura ryanze.',
      );
    } finally {
      setRunningGap(false);
    }
  };

  const chartData = [
    ...(activeChannel
      ? [{ name: activeChannel.title, subscribers: activeChannel.subscriberCount }]
      : []),
    ...competitors.map((c) => ({ name: c.title, subscribers: c.subscriberCount })),
  ];

  return (
    <AppShell
      title={isEn ? 'Competitor Intelligence' : 'Abo Muhanganye (Competitors)'}
      subtitle={
        isEn
          ? 'Compare subscribers, monthly upload cadence, and untapped content gaps.'
          : 'Gereranya abiyandikishije, amashusho ashyirwaho ku kwezi, n’amahirwe utarabonwa.'
      }
      action={
        <button
          type="button"
          onClick={() => void handleRunGapAnalysis()}
          disabled={runningGap || competitors.length === 0}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-xs font-medium text-white whitespace-nowrap"
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>
            {runningGap
              ? isEn
                ? 'Analyzing...'
                : 'AI iri kugereranya...'
              : isEn
                ? 'Run AI Gap Analysis'
                : 'Gereranya na AI'}
          </span>
        </button>
      }
    >
      <div className="mb-6 p-4 rounded-xl bg-[#0E1525] border border-slate-800/80 text-xs text-slate-300">
        <strong className="text-slate-100">{isEn ? 'Notice:' : 'Icyitonderwa:'}</strong>{' '}
        {isEn
          ? 'Benchmarks use public YouTube metrics only (subscribers, total views, and recent upload frequency).'
          : 'Ubugenzuzi bukoresha imibare rusange gusa ya YouTube (abiyandikishije, views rusange, n’inshuro bashyiraho amashusho).'}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 mb-6">
        <form
          onSubmit={handleAddCompetitor}
          className="lg:col-span-5 p-5 rounded-xl bg-[#0E1525] border border-slate-800/80 space-y-3"
        >
          <h2 className="text-base font-semibold text-slate-100">
            {isEn ? 'Add Competitor Channel' : 'Ongeramo Shene Muhanganye'}
          </h2>
          <label htmlFor="comp-query" className="block text-xs text-slate-400">
            {isEn
              ? 'Enter a YouTube URL, @handle, or ID (UC...)'
              : 'Andika link ya YouTube, @izina, cyangwa ID (UC...)'}
          </label>
          <div className="flex gap-2">
            <input
              id="comp-query"
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={isEn ? 'https://youtube.com/@handle' : 'https://youtube.com/@izina'}
              className="flex-1 px-3 py-2 rounded-lg bg-[#070B14] border border-slate-700 text-sm text-slate-100 focus:outline-none focus:border-blue-500"
            />
            <button
              type="submit"
              disabled={adding}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-100 whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>
                {adding ? (isEn ? 'Adding...' : 'Biraza...') : isEn ? 'Add' : 'Ongeramo'}
              </span>
            </button>
          </div>
          {error && (
            <p role="alert" className="text-xs text-amber-300">
              {error}
            </p>
          )}
        </form>

        <div className="lg:col-span-7 p-5 rounded-xl bg-[#0E1525] border border-slate-800/80">
          <h2 className="text-sm font-semibold text-slate-100 mb-3">
            {isEn ? 'Subscriber Comparison' : 'Igereranya ry’Abiyandikishije'}
          </h2>
          <div className="h-44 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                <XAxis dataKey="name" stroke="#94A3B8" fontSize={12} />
                <YAxis stroke="#64748B" fontSize={12} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0A101E',
                    borderColor: '#1E293B',
                    borderRadius: '8px',
                    color: '#F1F5F9',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="subscribers" fill="#3B82F6" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      <div className="p-5 rounded-xl bg-[#0E1525] border border-slate-800/80 overflow-x-auto mb-6">
        <h2 className="text-base font-semibold text-slate-100 mb-4">
          {isEn ? 'Tracked Channels' : 'Shene Zikurikiranwa'}
        </h2>
        {competitors.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-400 space-y-2">
            <Users className="w-6 h-6 text-slate-500 mx-auto" />
            <div>
              {isEn
                ? 'No competitor channels tracked yet. Add one above.'
                : 'Nta shene muhanganye irandikwa. Ongeramo hejuru.'}
            </div>
          </div>
        ) : (
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-800 text-xs text-slate-400">
                <th className="py-2.5 pr-4 font-medium">{isEn ? 'Channel' : 'Shene'}</th>
                <th className="py-2.5 px-3 font-medium text-right">Subscribers</th>
                <th className="py-2.5 px-3 font-medium text-right">
                  {isEn ? 'Total Views' : 'Views Zose'}
                </th>
                <th className="py-2.5 px-3 font-medium text-right">
                  {isEn ? 'Videos' : 'Amashusho'}
                </th>
                <th className="py-2.5 px-3 font-medium text-right">
                  {isEn ? 'Uploads / Mo' : 'Ku Kwezi'}
                </th>
                <th className="py-2.5 pl-3 font-medium text-right">
                  {isEn ? 'Remove' : 'Siba'}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {competitors.map((comp) => (
                <tr key={comp.id} className="hover:bg-slate-800/25">
                  <td className="py-3 pr-4">
                    <div className="font-medium text-slate-100">{comp.title}</div>
                    <div className="text-xs text-slate-400">{comp.handle}</div>
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-200">
                    {formatCompactNumber(comp.subscriberCount)}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-300">
                    {formatCompactNumber(comp.viewCount)}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-300">
                    {comp.videoCount}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-300">
                    {comp.uploadsPerMonth}
                  </td>
                  <td className="py-3 pl-3 text-right">
                    <button
                      type="button"
                      onClick={() => void removeCompetitor(comp.id)}
                      aria-label={`${isEn ? 'Delete' : 'Siba'} ${comp.title}`}
                      className="p-1.5 text-slate-400 hover:text-red-400 rounded-md"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {gapReport && (
        <div className="p-6 rounded-xl bg-[#0E1525] border border-slate-800/80 space-y-5">
          <div>
            <h3 className="text-base font-semibold text-slate-100">
              {isEn ? 'Gap & Opportunity Report' : 'Raporo y’Icyuho & Amahirwe'}
            </h3>
            <p className="text-sm text-slate-300 mt-1.5 leading-relaxed">
              {gapReport.executiveSummary}
            </p>
          </div>
          <div className="grid md:grid-cols-3 gap-5 pt-4 border-t border-slate-800/80">
            <div>
              <h4 className="text-xs font-semibold text-slate-200 uppercase tracking-wider mb-2">
                {isEn ? 'Competitor Content Gaps' : 'Ibura ku Mashene Yabo'}
              </h4>
              <ul className="list-disc pl-4 text-xs text-slate-300 space-y-1.5">
                {gapReport.contentGaps.map((g) => (
                  <li key={g}>{g}</li>
                ))}
              </ul>
            </div>
            <div>
              <h4 className="text-xs font-semibold text-slate-200 uppercase tracking-wider mb-2">
                {isEn ? 'Topic Opportunities' : 'Ingingo Wakoraho'}
              </h4>
              <ul className="list-disc pl-4 text-xs text-slate-300 space-y-1.5">
                {gapReport.topicOpportunities.map((o) => (
                  <li key={o}>{o}</li>
                ))}
              </ul>
            </div>
            <div>
              <h4 className="text-xs font-semibold text-slate-200 uppercase tracking-wider mb-2">
                {isEn ? 'Differentiation Strategy' : 'Uko Wakwihariha'}
              </h4>
              <ul className="list-disc pl-4 text-xs text-slate-300 space-y-1.5">
                {gapReport.differentiationStrategies.map((d) => (
                  <li key={d}>{d}</li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
