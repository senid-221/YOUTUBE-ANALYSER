import { useState } from 'react';
import { AppShell } from '../components/AppShell';
import { useWorkspace } from '../context/WorkspaceContext';
import { apiFetch } from '../lib/apiClient';
import { Copy, MessageCircle, Sparkles, ThumbsUp, Lightbulb, HelpCircle } from 'lucide-react';

type Report = {
  sentimentOverview: string;
  audienceThemes: Array<{ theme: string; frequency: string; example: string }>;
  audienceQuestions: string[];
  replySuggestions: Array<{ comment: string; reply: string; tone: string }>;
  nextVideoIdeas: string[];
};

export default function CommunityStudioPage() {
  const { aiLanguage } = useWorkspace();
  const isEn = aiLanguage === 'en';
  const [videoUrl, setVideoUrl] = useState('');
  const [provider, setProvider] = useState<'auto' | 'openai' | 'gemini'>('auto');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [report, setReport] = useState<Report | null>(null);
  const [sampled, setSampled] = useState(0);

  const analyze = async () => {
    setError('');
    setReport(null);
    setLoading(true);
    try {
      const response = await apiFetch('/api/creator/comments/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ videoUrl, provider, language: isEn ? 'English' : 'Kinyarwanda' }),
      });
      const data = await response.json() as { error?: string; report?: Report; sampledComments?: number };
      if (!response.ok || !data.report) throw new Error(data.error || 'Could not analyze comments.');
      setReport(data.report);
      setSampled(data.sampledComments || 0);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Comment analysis failed.');
    } finally {
      setLoading(false);
    }
  };

  const copy = async (value: string) => {
    try { await navigator.clipboard.writeText(value); } catch { setError(isEn ? 'Clipboard access failed.' : 'Ntibyashobotse gukoporora.'); }
  };

  return (
    <AppShell
      title={isEn ? 'Audience & Comments Studio' : 'Sitidiyo y’Abareba n’Ibitekerezo'}
      subtitle={isEn ? 'Understand what viewers ask for, discover content opportunities, and draft thoughtful replies.' : 'Menya ibyo abareba babaza, ibitekerezo bya video nshya, n’uko wabaha ibisubizo byiza.'}
    >
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
        <section className="xl:col-span-1 rounded-2xl border border-slate-800 bg-[#0E1525] p-5 h-fit space-y-4">
          <div className="flex items-center gap-2 text-blue-300"><MessageCircle className="w-5 h-5" /><h2 className="font-semibold">{isEn ? 'Analyze a video' : 'Sesengura video'}</h2></div>
          <label className="block text-xs text-slate-300" htmlFor="community-video">{isEn ? 'Public YouTube video URL' : 'URL ya video ya YouTube'}</label>
          <input id="community-video" value={videoUrl} onChange={e => setVideoUrl(e.target.value)} placeholder="https://www.youtube.com/watch?v=..." className="w-full rounded-lg bg-[#070B14] border border-slate-700 px-3 py-2.5 text-sm text-slate-100 focus:outline-none focus:border-blue-500" />
          <label className="block text-xs text-slate-300" htmlFor="community-provider">{isEn ? 'AI provider' : 'AI ukoresha'}</label>
          <select id="community-provider" value={provider} onChange={e => setProvider(e.target.value as typeof provider)} className="w-full rounded-lg bg-[#070B14] border border-slate-700 px-3 py-2.5 text-sm text-slate-100">
            <option value="auto">{isEn ? 'Automatic (OpenAI → Gemini)' : 'Automatic (OpenAI → Gemini)'}</option>
            <option value="openai">OpenAI</option>
            <option value="gemini">Google Gemini</option>
          </select>
          <button type="button" onClick={() => void analyze()} disabled={loading || !videoUrl.trim()} className="w-full inline-flex justify-center items-center gap-2 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 px-4 py-3 text-sm font-semibold text-white">
            <Sparkles className="w-4 h-4" />{loading ? (isEn ? 'Analyzing comments...' : 'Turimo gusesengura...') : (isEn ? 'Analyze audience' : 'Sesengura abareba')}
          </button>
          <p className="text-xs text-slate-500">{isEn ? 'Uses up to 40 relevant public top-level comments. Replies are drafts; nothing is posted to YouTube.' : 'Ikoresha ibitekerezo rusange bigera kuri 40. Ibisubizo ni inyandiko gusa; nta cyo ishyira kuri YouTube.'}</p>
          {error && <div role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-300">{error}</div>}
        </section>

        <div className="xl:col-span-2 space-y-5">
          {!report && !loading && <div className="rounded-2xl border border-dashed border-slate-700 p-10 text-center text-slate-400"><MessageCircle className="w-8 h-8 mx-auto mb-3 text-slate-500" /><p className="text-sm">{isEn ? 'Paste a video link to discover what your audience is saying.' : 'Shyiramo link ya video umenye ibyo abareba bavuga.'}</p></div>}
          {loading && <div className="rounded-2xl border border-slate-800 bg-[#0E1525] p-10 text-center text-slate-300"><Sparkles className="w-7 h-7 mx-auto mb-3 animate-pulse text-blue-400" /><p>{isEn ? 'Reading comments and preparing insights...' : 'Turimo gusoma ibitekerezo no gutegura raporo...'}</p></div>}
          {report && <>
            <section className="rounded-2xl border border-slate-800 bg-[#0E1525] p-5 space-y-2">
              <div className="flex items-center justify-between gap-3"><h2 className="font-semibold text-slate-100">{isEn ? 'Audience pulse' : 'Uko abareba bumva ibintu'}</h2><span className="text-xs text-slate-400">{sampled} {isEn ? 'comments sampled' : 'ibitekerezo byasuzumwe'}</span></div>
              <p className="text-sm leading-6 text-slate-300">{report.sentimentOverview}</p>
            </section>
            <section className="rounded-2xl border border-slate-800 bg-[#0E1525] p-5 space-y-3">
              <h2 className="font-semibold flex items-center gap-2"><ThumbsUp className="w-4 h-4 text-blue-300" />{isEn ? 'Recurring audience themes' : 'Ibyo abareba bagarukaho'}</h2>
              {report.audienceThemes.map((item, i) => <div key={i} className="border-t border-slate-800 pt-3"><div className="flex justify-between gap-3 text-sm"><strong>{item.theme}</strong><span className="text-xs text-blue-300">{item.frequency}</span></div><p className="text-xs text-slate-400 mt-1">{item.example}</p></div>)}
            </section>
            <section className="rounded-2xl border border-slate-800 bg-[#0E1525] p-5 space-y-3">
              <h2 className="font-semibold flex items-center gap-2"><HelpCircle className="w-4 h-4 text-blue-300" />{isEn ? 'Questions viewers are asking' : 'Ibibazo abareba babaza'}</h2>
              {report.audienceQuestions.map((q, i) => <div key={i} className="flex gap-2 text-sm text-slate-300"><span className="text-blue-300">{i + 1}.</span>{q}</div>)}
            </section>
            <section className="rounded-2xl border border-slate-800 bg-[#0E1525] p-5 space-y-3">
              <h2 className="font-semibold">{isEn ? 'Reply drafts' : 'Ibisubizo ushobora gukoresha'}</h2>
              {report.replySuggestions.map((item, i) => <div key={i} className="border-t border-slate-800 pt-3 space-y-2"><p className="text-xs text-slate-400">“{item.comment}”</p><p className="text-sm text-slate-200">{item.reply}</p><div className="flex items-center justify-between gap-2"><span className="text-xs text-blue-300">{item.tone}</span><button type="button" onClick={() => void copy(item.reply)} className="inline-flex items-center gap-1.5 text-xs text-slate-300 hover:text-white"><Copy className="w-3.5 h-3.5" />{isEn ? 'Copy reply' : 'Koporora'}</button></div></div>)}
            </section>
            <section className="rounded-2xl border border-slate-800 bg-[#0E1525] p-5 space-y-3">
              <h2 className="font-semibold flex items-center gap-2"><Lightbulb className="w-4 h-4 text-amber-300" />{isEn ? 'Video ideas from your audience' : 'Ibitekerezo bya video biva ku bareba'}</h2>
              {report.nextVideoIdeas.map((idea, i) => <div key={i} className="text-sm text-slate-300">{i + 1}. {idea}</div>)}
            </section>
          </>}
        </div>
      </div>
    </AppShell>
  );
}
