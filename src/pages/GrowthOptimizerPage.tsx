import { useMemo, useState, type FormEvent } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { TrendingUp } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { useWorkspace } from '../context/WorkspaceContext';
import { apiFetch } from '../lib/apiClient';
import { toAiLanguageName } from '../utils/languageLogic';

interface GrowthOptimizationResult {
  diagnosis: string;
  titleIdeas: string[];
  thumbnailImprovements: string[];
  retentionPlan: string[];
  topicOpportunities: string[];
  publishingStrategy: string;
}

function parseTrafficShares(input: string): Array<{ source: string; share: number }> {
  return input
    .split(',')
    .map((part) => part.trim())
    .map((part) => {
      const match = part.match(/(\d+(?:\.\d+)?)\s*%\s*(.+)/);
      if (!match) return null;
      return { source: match[2].trim(), share: Number(match[1]) };
    })
    .filter((item): item is { source: string; share: number } => Boolean(item && item.share > 0));
}

export default function GrowthOptimizerPage() {
  const { activeChannel, videos, aiLanguage } = useWorkspace();
  const isEn = aiLanguage === 'en';

  const [videoTitle, setVideoTitle] = useState(videos[0]?.title || '');
  const [impressions, setImpressions] = useState<string>('');
  const [ctr, setCtr] = useState<string>(activeChannel?.avgCtr ? String(activeChannel.avgCtr) : '');
  const [avgRetention, setAvgRetention] = useState<string>(
    activeChannel?.avgRetention ? String(activeChannel.avgRetention) : '',
  );
  const [avgViewDurationSeconds, setAvgViewDurationSeconds] = useState<string>('');
  const [trafficSources, setTrafficSources] = useState('');
  const [returningVsNew, setReturningVsNew] = useState('');
  const [notes, setNotes] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<GrowthOptimizationResult | null>(null);

  const parsedTraffic = useMemo(() => parseTrafficShares(trafficSources), [trafficSources]);

  const handleSelectVideo = (title: string) => {
    setVideoTitle(title);
  };

  const handleOptimize = async (e: FormEvent) => {
    e.preventDefault();
    if (!videoTitle.trim()) {
      setError(
        isEn
          ? 'Enter the video title you want to optimize.'
          : 'Andika umutwe w’ishusho ushaka kuzamura.',
      );
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const res = await apiFetch('/api/ai/growth-optimize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          videoTitle: videoTitle.trim(),
          impressions: Number(impressions || 0),
          ctr: Number(ctr || 0),
          avgRetention: Number(avgRetention || 0),
          avgViewDurationSeconds: Number(avgViewDurationSeconds || 0),
          trafficSources,
          returningVsNew,
          notes,
          language: toAiLanguageName(aiLanguage),
        }),
      });
      const data = (await res.json()) as {
        optimization?: GrowthOptimizationResult;
        error?: string;
      };
      if (!res.ok || !data.optimization) {
        setError(
          data.error ||
            (isEn ? 'Could not generate growth plan.' : 'Ntibyashobotse gukora isesengura.'),
        );
        return;
      }
      setResult(data.optimization);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : isEn ? 'Action failed.' : 'Igikorwa cyananiranye.',
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <AppShell
      title={isEn ? 'Growth & CTR Optimizer' : 'Kuzamura Shene & CTR'}
      subtitle={
        isEn
          ? 'Diagnose CTR, audience retention, and traffic sources for better reach.'
          : 'Suzuma CTR, igihe abantu bamara bareba amashusho (retention), n’inkomoko y’abareba.'
      }
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 mb-6">
        <div className="lg:col-span-5 p-6 rounded-xl bg-[#0E1525] border border-slate-800/80 space-y-4">
          <h2 className="text-base font-semibold text-slate-100">
            {isEn ? 'Video Metrics' : 'Imibare y’Ishusho'}
          </h2>
          {videos.length > 0 && (
            <div>
              <label htmlFor="go-select-vid" className="block text-xs font-medium text-slate-300 mb-1">
                {isEn ? 'Choose from Your Videos' : 'Hitamo mu Mashusho Yawe'}
              </label>
              <select
                id="go-select-vid"
                value={videoTitle}
                onChange={(e) => handleSelectVideo(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#070B14] border border-slate-700 text-xs text-slate-100"
              >
                <option value="">{isEn ? 'Select a video...' : 'Hitamo ishusho...'}</option>
                {videos.map((v) => (
                  <option key={v.id} value={v.title}>
                    {v.title} ({v.views.toLocaleString()} views)
                  </option>
                ))}
              </select>
            </div>
          )}

          <form onSubmit={handleOptimize} className="space-y-3.5">
            <div>
              <label htmlFor="go-title" className="block text-xs font-medium text-slate-300 mb-1">
                {isEn ? 'Video Title *' : 'Umutwe w’Ishusho *'}
              </label>
              <input
                id="go-title"
                type="text"
                required
                value={videoTitle}
                onChange={(e) => setVideoTitle(e.target.value)}
                placeholder={
                  isEn
                    ? 'Enter your YouTube video title'
                    : 'Andika umutwe w’ishusho yawe kuri YouTube'
                }
                className="w-full px-3 py-2 rounded-lg bg-[#070B14] border border-slate-700 text-sm text-slate-100 focus:outline-none focus:border-blue-500"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="go-imp" className="block text-xs font-medium text-slate-300 mb-1">
                  Impressions
                </label>
                <input
                  id="go-imp"
                  type="number"
                  min={0}
                  value={impressions}
                  onChange={(e) => setImpressions(e.target.value)}
                  placeholder={isEn ? 'e.g. 54000' : 'Urugero: 54000'}
                  className="w-full px-3 py-2 rounded-lg bg-[#070B14] border border-slate-700 text-sm font-mono tabular-nums text-slate-100 focus:outline-none focus:border-blue-500"
                />
              </div>
              <div>
                <label htmlFor="go-ctr" className="block text-xs font-medium text-slate-300 mb-1">
                  CTR (%)
                </label>
                <input
                  id="go-ctr"
                  type="number"
                  step="0.1"
                  min={0}
                  max={100}
                  value={ctr}
                  onChange={(e) => setCtr(e.target.value)}
                  placeholder={isEn ? 'e.g. 5.2' : 'Urugero: 5.2'}
                  className="w-full px-3 py-2 rounded-lg bg-[#070B14] border border-slate-700 text-sm font-mono tabular-nums text-slate-100 focus:outline-none focus:border-blue-500"
                />
              </div>
              <div>
                <label htmlFor="go-ret" className="block text-xs font-medium text-slate-300 mb-1">
                  Retention (%)
                </label>
                <input
                  id="go-ret"
                  type="number"
                  step="0.1"
                  min={0}
                  max={100}
                  value={avgRetention}
                  onChange={(e) => setAvgRetention(e.target.value)}
                  placeholder={isEn ? 'e.g. 46.5' : 'Urugero: 46.5'}
                  className="w-full px-3 py-2 rounded-lg bg-[#070B14] border border-slate-700 text-sm font-mono tabular-nums text-slate-100 focus:outline-none focus:border-blue-500"
                />
              </div>
              <div>
                <label htmlFor="go-avd" className="block text-xs font-medium text-slate-300 mb-1">
                  {isEn ? 'Avg View Duration (sec)' : 'Igihe Mpuzandengo (amasegonda)'}
                </label>
                <input
                  id="go-avd"
                  type="number"
                  min={0}
                  value={avgViewDurationSeconds}
                  onChange={(e) => setAvgViewDurationSeconds(e.target.value)}
                  placeholder={isEn ? 'e.g. 320' : 'Urugero: 320'}
                  className="w-full px-3 py-2 rounded-lg bg-[#070B14] border border-slate-700 text-sm font-mono tabular-nums text-slate-100 focus:outline-none focus:border-blue-500"
                />
              </div>
            </div>

            <div>
              <label htmlFor="go-traffic" className="block text-xs font-medium text-slate-300 mb-1">
                {isEn ? 'Traffic Sources' : 'Inkomoko y’Abareba (Traffic Sources)'}
              </label>
              <input
                id="go-traffic"
                type="text"
                value={trafficSources}
                onChange={(e) => setTrafficSources(e.target.value)}
                placeholder={
                  isEn
                    ? 'e.g. 42% Browse, 28% Suggested, 18% Search'
                    : 'Urugero: 42% Browse, 28% Suggested, 18% Search'
                }
                className="w-full px-3 py-2 rounded-lg bg-[#070B14] border border-slate-700 text-sm text-slate-100 focus:outline-none focus:border-blue-500"
              />
            </div>

            <div>
              <label htmlFor="go-ret-new" className="block text-xs font-medium text-slate-300 mb-1">
                {isEn ? 'Returning vs. New Viewers' : 'Abagaruka vs. Abashya'}
              </label>
              <input
                id="go-ret-new"
                type="text"
                value={returningVsNew}
                onChange={(e) => setReturningVsNew(e.target.value)}
                placeholder={
                  isEn
                    ? 'e.g. 48% Returning / 52% New'
                    : 'Urugero: 48% Abagaruka / 52% Abashya'
                }
                className="w-full px-3 py-2 rounded-lg bg-[#070B14] border border-slate-700 text-sm text-slate-100 focus:outline-none focus:border-blue-500"
              />
            </div>

            <div>
              <label htmlFor="go-notes" className="block text-xs font-medium text-slate-300 mb-1">
                {isEn ? 'Drop-off Observations' : 'Aho Abareba Bavamo'}
              </label>
              <textarea
                id="go-notes"
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder={
                  isEn
                    ? 'e.g. 35% drop in the first 25 seconds...'
                    : 'Urugero: 35% bavamo mu masegonda 25 ya mbere...'
                }
                className="w-full px-3 py-2 rounded-lg bg-[#070B14] border border-slate-700 text-sm text-slate-100 focus:outline-none focus:border-blue-500"
              />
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
              disabled={loading}
              className="w-full py-2.5 px-4 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-sm font-medium text-white transition-colors"
            >
              {loading
                ? isEn
                  ? 'Analyzing...'
                  : 'Birimo Gusesengurwa...'
                : isEn
                  ? 'Generate Growth Plan'
                  : 'Kora Gahunda yo Kuzamura Shene'}
            </button>
          </form>
        </div>

        <div className="lg:col-span-7 space-y-6">
          <div className="p-5 rounded-xl bg-[#0E1525] border border-slate-800/80">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-semibold text-slate-100">
                {isEn ? 'Traffic Sources (%)' : 'Inkomoko y’Abareba (%)'}
              </h2>
              <span className="text-xs text-slate-400">
                {isEn ? 'From your inputs' : 'Kuva ku mibare yawe'}
              </span>
            </div>
            {parsedTraffic.length === 0 ? (
              <div className="h-44 flex items-center justify-center text-center px-4 border border-dashed border-slate-800 rounded-lg text-xs text-slate-400">
                {isEn ? 'Enter values like' : 'Andika amakuru nka'}{' '}
                <code className="mx-1 text-slate-300">42% Browse, 28% Suggested, 18% Search</code>{' '}
                {isEn ? 'to render the breakdown chart.' : 'kugira ngo ubone igishushanyo.'}
              </div>
            ) : (
              <div className="h-48 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={parsedTraffic} layout="vertical" margin={{ left: 20 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                    <XAxis type="number" stroke="#64748B" fontSize={12} unit="%" />
                    <YAxis dataKey="source" type="category" stroke="#94A3B8" fontSize={12} width={120} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0A101E',
                        borderColor: '#1E293B',
                        borderRadius: '8px',
                        color: '#F1F5F9',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="share" fill="#7C3AED" radius={[0, 4, 4, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          {result ? (
            <div className="p-6 rounded-xl bg-[#0E1525] border border-slate-800/80 space-y-5">
              <div>
                <h3 className="text-base font-semibold text-slate-100">
                  {isEn ? 'Performance Diagnosis' : 'Isuzuma ry’Imikorere'}
                </h3>
                <p className="text-sm text-slate-300 mt-1.5 leading-relaxed">{result.diagnosis}</p>
              </div>

              <div className="grid sm:grid-cols-2 gap-5 pt-4 border-t border-slate-800/80">
                <div>
                  <h4 className="text-xs font-semibold text-slate-200 uppercase tracking-wider mb-2">
                    {isEn ? 'Title Variations' : 'Ibitekerezo by’Imitwe Mishya'}
                  </h4>
                  <ul className="list-disc pl-4 text-xs text-slate-300 space-y-1.5">
                    {result.titleIdeas.map((t) => (
                      <li key={t}>{t}</li>
                    ))}
                  </ul>
                </div>
                <div>
                  <h4 className="text-xs font-semibold text-slate-200 uppercase tracking-wider mb-2">
                    {isEn ? 'Thumbnail Upgrades' : 'Kunoza Thumbnail'}
                  </h4>
                  <ul className="list-disc pl-4 text-xs text-slate-300 space-y-1.5">
                    {result.thumbnailImprovements.map((t) => (
                      <li key={t}>{t}</li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="pt-4 border-t border-slate-800/80 space-y-2">
                <h4 className="text-xs font-semibold text-slate-200 uppercase tracking-wider">
                  {isEn ? 'Retention Plan' : 'Uburyo bwo Kugumana Abareba (Retention)'}
                </h4>
                <ul className="list-disc pl-4 text-xs text-slate-300 space-y-1.5">
                  {result.retentionPlan.map((r) => (
                    <li key={r}>{r}</li>
                  ))}
                </ul>
              </div>

              <div className="pt-4 border-t border-slate-800/80 space-y-1.5">
                <h4 className="text-xs font-semibold text-slate-200 uppercase tracking-wider">
                  {isEn ? 'Publishing Strategy' : 'Gahunda yo Gushyiraho Amashusho'}
                </h4>
                <p className="text-xs text-slate-300 leading-relaxed">{result.publishingStrategy}</p>
              </div>
            </div>
          ) : (
            <div className="p-8 rounded-xl bg-[#0E1525] border border-slate-800/80 text-center space-y-2">
              <TrendingUp className="w-7 h-7 text-blue-400 mx-auto" />
              <div className="text-sm font-medium text-slate-100">
                {isEn ? 'Data-Driven Growth Plan' : 'Isesengura rishingiye ku Mibare'}
              </div>
              <p className="text-xs text-slate-400">
                {isEn
                  ? 'Enter your YouTube Studio metrics on the left to get actionable CTR and retention improvements.'
                  : 'Shyiramo imibare ya YouTube Studio ibumoso kugira ngo ubone inama zo kongera CTR na views.'}
              </p>
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
}
