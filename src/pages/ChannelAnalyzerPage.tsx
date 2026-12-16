import { useEffect, useState, type FormEvent } from 'react';
import { Activity, Download, Sparkles } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { useWorkspace } from '../context/WorkspaceContext';
import { apiFetch } from '../lib/apiClient';
import { formatCompactNumber } from '../utils/analyticsLogic';
import { toAiLanguageName, type AppLanguage } from '../utils/languageLogic';

interface AuditSection {
  title: string;
  assessment: string;
  recommendations: string[];
}

interface GeneratedAudit {
  overallScore: number;
  summary: string;
  sections: AuditSection[];
  reportMarkdown: string;
}

export default function ChannelAnalyzerPage() {
  const { activeChannel, videos, audits, addAudit, aiLanguage } = useWorkspace();
  const isEn = aiLanguage === 'en';
  const [channelQuery, setChannelQuery] = useState('');
  const [targetTitle, setTargetTitle] = useState(activeChannel?.title || '');
  const [targetSubs, setTargetSubs] = useState(activeChannel?.subscriberCount || 0);
  const [targetViews, setTargetViews] = useState(activeChannel?.viewCount || 0);
  const [targetVideosCount, setTargetVideosCount] = useState(activeChannel?.videoCount || 0);
  const [targetVideos, setTargetVideos] = useState(videos);

  const [loadingLookup, setLoadingLookup] = useState(false);
  const [runningAudit, setRunningAudit] = useState(false);
  const [showLanguagePrompt, setShowLanguagePrompt] = useState(false);
  const [auditLanguage, setAuditLanguage] = useState<AppLanguage>(aiLanguage);
  const [error, setError] = useState<string | null>(null);
  const [latestAudit, setLatestAudit] = useState<GeneratedAudit | null>(null);
  const [aiProgress, setAiProgress] = useState<Array<{ stage: string; message: string; provider?: string }>>([]);

  useEffect(() => {
    if (activeChannel && !channelQuery) {
      setTargetTitle(activeChannel.title);
      setTargetSubs(activeChannel.subscriberCount);
      setTargetViews(activeChannel.viewCount);
      setTargetVideosCount(activeChannel.videoCount);
      setTargetVideos(videos);
    }
  }, [activeChannel, videos, channelQuery]);

  const handleFetchPublic = async (e: FormEvent) => {
    e.preventDefault();
    if (!channelQuery.trim()) return;
    setError(null);
    setLoadingLookup(true);
    try {
      const res = await apiFetch(
        `/api/youtube/public-channel?q=${encodeURIComponent(channelQuery.trim())}`,
      );
      const data = (await res.json()) as {
        error?: string;
        channel?: { title: string; subscriberCount: number; viewCount: number; videoCount: number };
        videos?: typeof videos;
      };
      if (!res.ok || !data.channel) {
        setError(
          data.error ||
            (isEn ? 'Could not fetch channel data.' : 'Ntibyashobotse gukura amakuru ya shene.'),
        );
        return;
      }
      setTargetTitle(data.channel.title);
      setTargetSubs(data.channel.subscriberCount);
      setTargetViews(data.channel.viewCount);
      setTargetVideosCount(data.channel.videoCount);
      if (data.videos) setTargetVideos(data.videos);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isEn
            ? 'Channel lookup failed.'
            : 'Gushaka shene byanze.',
      );
    } finally {
      setLoadingLookup(false);
    }
  };

  const handleRunAudit = async (selectedLanguage: AppLanguage) => {
    setShowLanguagePrompt(false);
    if (!targetTitle.trim()) {
      setError(
        isEn
          ? 'Connect your channel or look up a public channel URL first.'
          : 'Banza uhuze shene yawe cyangwa wongereho link ya shene rusange.',
      );
      return;
    }
    setError(null);
    setRunningAudit(true);
    try {
      setAiProgress([]);
      const res = await apiFetch('/api/ai/channel-audit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream' },
        body: JSON.stringify({
          channelTitle: targetTitle,
          subscribers: targetSubs,
          totalViews: targetViews,
          videoCount: targetVideosCount,
          avgCtr: activeChannel?.avgCtr || 0,
          avgRetention: activeChannel?.avgRetention || 0,
          language: toAiLanguageName(selectedLanguage),
          recentVideos: targetVideos.slice(0, 12).map((v) => ({
            title: v.title, views: v.views, likes: v.likes, comments: v.comments, publishedAt: v.publishedAt,
          })),
        }),
      });
      if (!res.ok || !res.body) {
        const failure = await res.json().catch(() => ({})) as { error?: string };
        throw new Error(failure.error || (isEn ? 'Could not start the AI audit.' : 'Ntibyashobotse gutangiza isesengura.'));
      }
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let completedReport: GeneratedAudit | null = null;
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split('\n\n');
        buffer = events.pop() || '';
        for (const eventText of events) {
          const line = eventText.split('\n').find((part) => part.startsWith('data: '));
          if (!line) continue;
          const event = JSON.parse(line.slice(6)) as {
            type: string; stage?: string; message?: string; provider?: string;
            report?: GeneratedAudit; error?: string;
          };
          if (event.type === 'progress') {
            setAiProgress((current) => [...current, {
              stage: event.stage || 'working',
              message: event.message || (isEn ? 'AI is working...' : 'AI iri gukora...'),
              provider: event.provider,
            }]);
          } else if (event.type === 'complete' && event.report) {
            completedReport = event.report;
          } else if (event.type === 'error') {
            throw new Error(event.error || 'AI audit failed.');
          }
        }
      }
      if (!completedReport) throw new Error(isEn ? 'The AI stream ended before the report was ready.' : 'AI yahagaritse mbere y’uko raporo irangira.');
      setLatestAudit(completedReport);
      await addAudit({
        channelId: activeChannel?.id || `public_${Date.now()}`,
        channelTitle: targetTitle,
        overallScore: completedReport.overallScore,
        summary: completedReport.summary,
        reportMarkdown: completedReport.reportMarkdown,
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isEn
            ? 'Channel audit failed.'
            : 'Isesengura rya shene ryanze.',
      );
    } finally {
      setRunningAudit(false);
    }
  };

  const handleDownloadReport = (markdown: string, title: string) => {
    const blob = new Blob([markdown], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${isEn ? 'audit' : 'isesengura'}.md`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <AppShell
      title={isEn ? 'YouTube Channel Analyzer' : 'Isesengura rya Shene ya YouTube'}
      subtitle={
        isEn
          ? 'Generate a 9-section AI audit report for your channel or any public YouTube channel.'
          : 'Kora raporo y’ibice 9 ya AI kuri shene yawe cyangwa shene iyo ari yo yose ya YouTube.'
      }
      action={
        latestAudit ? (
          <button
            type="button"
            onClick={() => handleDownloadReport(latestAudit.reportMarkdown, targetTitle)}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-700 bg-[#0E1525] hover:bg-slate-800 text-xs font-medium text-slate-200 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{isEn ? 'Download Report (.md)' : 'Kuramo Raporo (.md)'}</span>
          </button>
        ) : undefined
      }
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 space-y-6">
          <div className="p-5 rounded-xl bg-[#0E1525] border border-slate-800/80 space-y-4">
            <h2 className="text-base font-semibold text-slate-100">
              {isEn ? 'Select Channel to Analyze' : 'Hitamo Shene Yo Gusesengura'}
            </h2>
            <form onSubmit={handleFetchPublic} className="space-y-3">
              <label htmlFor="analyzer-url" className="block text-xs font-medium text-slate-300">
                {isEn ? 'Channel URL, @handle, or ID' : 'Link ya Shene, @izina, cyangwa ID'}
              </label>
              <div className="flex gap-2">
                <input
                  id="analyzer-url"
                  type="text"
                  value={channelQuery}
                  onChange={(e) => setChannelQuery(e.target.value)}
                  placeholder={
                    isEn ? 'https://youtube.com/@channel or UC...' : 'https://youtube.com/@shene cyangwa UC...'
                  }
                  className="flex-1 px-3 py-2 rounded-lg bg-[#070B14] border border-slate-700 text-sm text-slate-100 focus:outline-none focus:border-blue-500"
                />
                <button
                  type="submit"
                  disabled={loadingLookup}
                  className="px-3.5 py-2 rounded-lg border border-slate-700 bg-slate-900 hover:bg-slate-800 text-xs font-medium text-slate-200 whitespace-nowrap"
                >
                  {loadingLookup ? (isEn ? 'Loading...' : 'Biraza...') : isEn ? 'Load' : 'Zana'}
                </button>
              </div>
            </form>

            <div className="pt-4 border-t border-slate-800/80 space-y-2 text-sm">
              <div className="font-medium text-slate-100">
                {targetTitle || (isEn ? 'No channel selected' : 'Nta shene irahitemwo')}
              </div>
              <div className="grid grid-cols-3 gap-3 text-xs pt-1">
                <div>
                  <span className="text-slate-400">Subscribers</span>
                  <div className="font-mono tabular-nums text-slate-100 mt-0.5">
                    {formatCompactNumber(targetSubs)}
                  </div>
                </div>
                <div>
                  <span className="text-slate-400">Views</span>
                  <div className="font-mono tabular-nums text-slate-100 mt-0.5">
                    {formatCompactNumber(targetViews)}
                  </div>
                </div>
                <div>
                  <span className="text-slate-400">{isEn ? 'Videos' : 'Amashusho'}</span>
                  <div className="font-mono tabular-nums text-slate-100 mt-0.5">
                    {targetVideosCount}
                  </div>
                </div>
              </div>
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
              type="button"
              onClick={() => { setAuditLanguage(aiLanguage); setShowLanguagePrompt(true); }}
              disabled={runningAudit || !targetTitle.trim()}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-sm font-medium text-white transition-colors"
            >
              <Sparkles className="w-4 h-4" />
              <span>
                {runningAudit
                  ? isEn
                    ? 'AI is analyzing...'
                    : 'AI iri gusesengura...'
                  : isEn
                    ? 'Run AI Channel Audit'
                    : 'Kora Isesengura rya AI'}
              </span>
            </button>
            {runningAudit && (
              <div className="rounded-lg border border-blue-500/30 bg-blue-950/20 p-3 space-y-2" aria-live="polite">
                <div className="flex items-center gap-2 text-xs font-semibold text-blue-200">
                  <Activity className="w-4 h-4 animate-pulse" />
                  {isEn ? 'Live AI audit activity' : 'Ibikorwa AI iri gukora ubu'}
                </div>
                {aiProgress.length === 0 ? (
                  <p className="text-xs text-slate-300">{isEn ? 'Connecting to AI providers and preparing channel data...' : 'AI iri kwihuza no gutegura amakuru ya shene...'}</p>
                ) : aiProgress.map((item, index) => (
                  <div key={index} className="flex gap-2 text-xs text-slate-300">
                    <span className="mt-1 h-1.5 w-1.5 rounded-full bg-blue-400 shrink-0" />
                    <span>{item.message}{item.provider ? ` · ${item.provider.toUpperCase()}` : ''}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {audits.length > 0 && (
            <div className="p-5 rounded-xl bg-[#0E1525] border border-slate-800/80 space-y-3">
              <h3 className="text-sm font-semibold text-slate-100">
                {isEn ? 'Saved Audits' : 'Raporo Zabitswe'}
              </h3>
              <ul className="divide-y divide-slate-800/80 text-xs">
                {audits.slice(0, 5).map((a) => (
                  <li key={a.id} className="py-2.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="font-medium text-slate-200 truncate">{a.channelTitle}</div>
                      <div className="text-slate-400 font-mono tabular-nums">
                        {isEn ? 'Score' : 'Amanota'} {a.overallScore}/100
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDownloadReport(a.reportMarkdown, a.channelTitle)}
                      className="text-blue-400 hover:text-blue-300 shrink-0"
                    >
                      {isEn ? 'Download' : 'Kuramo'}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        <div className="lg:col-span-7">
          {!latestAudit ? (
            <div className="p-8 rounded-xl bg-[#0E1525] border border-slate-800/80 text-center space-y-3">
              <Activity className="w-8 h-8 text-blue-400 mx-auto" />
              <h3 className="text-base font-semibold text-slate-100">
                {targetTitle
                  ? isEn
                    ? `Ready to analyze ${targetTitle}`
                    : `Witeguye gusesengura ${targetTitle}`
                  : isEn
                    ? 'Connect or Select a Channel'
                    : 'Huza cyangwa Hitamo Shene'}
              </h3>
              <p className="text-sm text-slate-400 max-w-md mx-auto">
                {isEn
                  ? 'Click "Run AI Channel Audit" to evaluate content strategy, growth, engagement, SEO, and next steps.'
                  : 'Kanda "Kora Isesengura rya AI" kugira ngo usuzume gahunda y’ibikorwa, imikurire, ubwitabire, SEO, n’inama zo kunoza shene.'}
              </p>
            </div>
          ) : (
            <div className="p-6 rounded-xl bg-[#0E1525] border border-slate-800/80 space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-800/80">
                <div>
                  <div className="text-xs text-slate-400">
                    {isEn ? '9-Section Channel Audit Report' : 'Raporo y’Ibice 9 ya Shene'}
                  </div>
                  <h2 className="text-xl font-semibold text-slate-50 mt-0.5">{targetTitle}</h2>
                </div>
                <div className="text-right">
                  <div className="text-xs text-slate-400">
                    {isEn ? 'Overall Score' : 'Amanota Rusange'}
                  </div>
                  <div className="text-2xl font-bold font-mono tabular-nums text-blue-400">
                    {latestAudit.overallScore} / 100
                  </div>
                </div>
              </div>

              <p className="text-sm text-slate-300 leading-relaxed">{latestAudit.summary}</p>

              <div className="space-y-5">
                {latestAudit.sections.map((sec, idx) => (
                  <div key={sec.title} className="pt-4 border-t border-slate-800/70 space-y-2">
                    <h3 className="text-sm font-semibold text-slate-100">
                      0{idx + 1}. {sec.title}
                    </h3>
                    <p className="text-sm text-slate-300 leading-relaxed">{sec.assessment}</p>
                    <ul className="list-disc pl-5 text-xs text-slate-400 space-y-1">
                      {sec.recommendations.map((rec) => (
                        <li key={rec}>{rec}</li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
      {showLanguagePrompt && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 p-4" role="dialog" aria-modal="true" aria-labelledby="audit-language-title">
          <div className="w-full max-w-md rounded-2xl border border-slate-700 bg-[#0E1525] p-6 shadow-2xl space-y-5">
            <div>
              <h2 id="audit-language-title" className="text-lg font-semibold text-slate-50">
                {isEn ? 'Choose your report language' : 'Hitamo ururimi rwa raporo'}
              </h2>
              <p className="mt-2 text-sm text-slate-400">
                {isEn ? 'AI can understand your channel content in different languages. Select the language you want for the analysis and final report.' : 'AI ishobora gusoma ibikubiye muri shene mu ndimi zitandukanye. Hitamo ururimi ushaka ko isesengura na raporo byandikwamo.'}
              </p>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <button type="button" onClick={() => setAuditLanguage('en')} aria-pressed={auditLanguage === 'en'} className={`rounded-xl border p-4 text-left transition-colors ${auditLanguage === 'en' ? 'border-blue-500 bg-blue-950/50 text-white' : 'border-slate-700 bg-[#070B14] text-slate-300'}`}>
                <span className="block text-sm font-semibold">English</span>
                <span className="mt-1 block text-xs opacity-70">ENG</span>
              </button>
              <button type="button" onClick={() => setAuditLanguage('rw')} aria-pressed={auditLanguage === 'rw'} className={`rounded-xl border p-4 text-left transition-colors ${auditLanguage === 'rw' ? 'border-blue-500 bg-blue-950/50 text-white' : 'border-slate-700 bg-[#070B14] text-slate-300'}`}>
                <span className="block text-sm font-semibold">Kinyarwanda</span>
                <span className="mt-1 block text-xs opacity-70">KINY</span>
              </button>
            </div>
            <div className="flex justify-end gap-3">
              <button type="button" onClick={() => setShowLanguagePrompt(false)} className="rounded-lg border border-slate-700 px-4 py-2 text-sm text-slate-300 hover:bg-slate-800">{isEn ? 'Cancel' : 'Hagarika'}</button>
              <button type="button" onClick={() => void handleRunAudit(auditLanguage)} disabled={runningAudit} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-500">{isEn ? 'Start Analysis' : 'Tangira Isesengura'}</button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
