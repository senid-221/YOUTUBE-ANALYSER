import { useState, type FormEvent } from 'react';
import { AlertCircle, CheckCircle2, ShieldAlert } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { useWorkspace } from '../context/WorkspaceContext';
import { apiFetch } from '../lib/apiClient';
import { detectMetadataRepetition } from '../utils/analyticsLogic';
import { toAiLanguageName } from '../utils/languageLogic';

interface ReusedAnalysis {
  riskLevel: 'low' | 'moderate' | 'high';
  originalityScore: number;
  explanation: string;
  policyDistinction: string;
  evidence: string[];
  recommendations: string[];
  checklist: string[];
}

export default function ReusedContentPage() {
  const { videos, addOriginalityReport, originalityReports, aiLanguage } = useWorkspace();
  const isEn = aiLanguage === 'en';

  const riskLabel: Record<ReusedAnalysis['riskLevel'], string> = {
    low: isEn ? 'Low Risk' : 'Ibyago Bike',
    moderate: isEn ? 'Moderate Risk' : 'Ibyago Biringaniye',
    high: isEn ? 'High Risk' : 'Ibyago Byinshi',
  };

  const [channelQuery, setChannelQuery] = useState('');
  const [discoverLoading, setDiscoverLoading] = useState(false);
  const [discoverError, setDiscoverError] = useState<string | null>(null);
  const [discoverResult, setDiscoverResult] = useState<any>(null);
  const [videoTitle, setVideoTitle] = useState('');
  const [description, setDescription] = useState('');
  const [transcript, setTranscript] = useState('');
  const [productionNotes, setProductionNotes] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ReusedAnalysis | null>(null);

  const channelRepetition = detectMetadataRepetition(videos);


  const handleDiscover = async (e: FormEvent) => {
    e.preventDefault();
    if (!channelQuery.trim()) return;
    setDiscoverLoading(true);
    setDiscoverError(null);
    setDiscoverResult(null);
    try {
      const response = await apiFetch('/api/ai/reused-content/discover', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ channel: channelQuery.trim(), language: toAiLanguageName(aiLanguage) }),
      });
      const contentType = response.headers.get('content-type') || '';
      const data = contentType.includes('application/json') ? await response.json() : null;
      if (!response.ok) throw new Error(data?.error || 'Discovery API returned HTTP ' + response.status + '. Check server logs.');
      if (!data) throw new Error('Discovery API did not return JSON. Check that the Node.js backend is running.');
      setDiscoverResult(data);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Discovery failed.';
      setDiscoverError(message === 'Failed to fetch'
        ? (isEn
          ? 'Cannot reach the CreatorPilot server. Check that the Node.js service is running and that this page is using the correct app URL.'
          : 'Ntibishobotse kugera kuri server ya CreatorPilot. Reba ko Node.js service iri gukora kandi ko URL ikoreshwa ari yo.')
        : message);
    } finally {
      setDiscoverLoading(false);
    }
  };

  const handleAnalyze = async (e: FormEvent) => {
    e.preventDefault();
    if (!videoTitle.trim()) {
      setError(
        isEn
          ? 'Enter the video title you want to inspect.'
          : 'Andika umutwe w’ishusho ushaka gusuzuma.',
      );
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const res = await apiFetch('/api/ai/reused-content', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          videoTitle: videoTitle.trim(),
          description: description.trim(),
          transcript: transcript.trim(),
          existingTitles: videos.map((v) => v.title),
          productionNotes: productionNotes.trim(),
          language: toAiLanguageName(aiLanguage),
        }),
      });
      const data = (await res.json()) as { analysis?: ReusedAnalysis; error?: string };
      if (!res.ok || !data.analysis) {
        setError(
          data.error ||
            (isEn
              ? 'Could not complete reused content analysis.'
              : 'Ntibyashobotse gusuzuma amashusho yasubiwemo.'),
        );
        return;
      }
      setResult(data.analysis);
      await addOriginalityReport({
        videoTitle: videoTitle.trim(),
        riskLevel: data.analysis.riskLevel,
        originalityScore: data.analysis.originalityScore,
        explanation: data.analysis.explanation,
        evidence: data.analysis.evidence,
        recommendations: data.analysis.recommendations,
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : isEn ? 'Analysis failed.' : 'Isesengura ryanze.',
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <AppShell
      title={
        isEn
          ? 'Reused Content Risk Analyzer'
          : 'Kugenzura Amashusho Yasubiwemo (Reused Content)'
      }
      subtitle={
        isEn
          ? 'Inspect titles, descriptions, and transcripts to protect YouTube Partner Program eligibility.'
          : 'Suzuma imitwe, ubusobanuro, n’inyandiko kugira ngo wirinde ibihano bya YouTube Partner Program.'
      }
    >
      <div className="mb-6 p-4 rounded-xl bg-[#0E1525] border border-slate-800/80 text-xs text-slate-300 leading-relaxed">
        <strong className="text-slate-100">{isEn ? 'Notice:' : 'Icyitonderwa:'}</strong>{' '}
        {isEn
          ? 'CreatorPilot AI does not access YouTube’s private Content ID database. This analysis helps strengthen originality before monetization reviews.'
          : 'CreatorPilot AI ntigeraho Content ID yihariye ya YouTube. Iri suzuma rigufasha kunoza umwimerere w’amashusho yawe mbere yo gusaba kwinjiza amafaranga (monetization).'}
      </div>


      <section className="mb-6 rounded-2xl border border-blue-500/20 bg-[#0E1525] p-5 sm:p-6 space-y-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-100">{isEn ? 'AI Discover — Channel Reuse Search' : 'AI Discover — Shakisha Reused Content muri Shene'}</h2>
          <p className="mt-1 text-sm leading-6 text-slate-400">{isEn ? 'Enter a public YouTube channel URL or ID. AI checks a small batch of recent uploads and public candidates using Gemini video/audio understanding plus metadata search.' : 'Shyiramo link ya YouTube channel cyangwa Channel ID. Gemini isuzuma amajwi n’amashusho bya videos nke ziheruka, ikanagereranya n’izindi videos rusange zishakishijwe kuri YouTube.'}</p>
        </div>
        <form onSubmit={handleDiscover} className="flex flex-col sm:flex-row gap-3">
          <input value={channelQuery} onChange={(e) => setChannelQuery(e.target.value)} placeholder={isEn ? 'https://youtube.com/@channel or UC...' : 'https://youtube.com/@channel cyangwa UC...'} className="min-w-0 flex-1 rounded-lg border border-slate-700 bg-[#070B14] px-3.5 py-3 text-sm text-slate-100 focus:border-blue-500 focus:outline-none" required />
          <button disabled={discoverLoading} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-500 disabled:opacity-60">
            {discoverLoading ? (isEn ? 'Searching YouTube...' : 'Turimo gushakisha...') : (isEn ? 'Discover matches' : 'Shakisha ibishobora kuba byarasubiwemo')}
          </button>
        </form>
        {discoverLoading && <div className="rounded-lg border border-blue-500/20 bg-blue-500/5 p-3 text-sm text-blue-200" aria-live="polite">{isEn ? 'Reading recent uploads, analyzing accessible video visuals and audio with Gemini, then comparing likely public matches...' : 'Turimo gusoma uploads ziheruka, gusesengura amashusho n’amajwi na Gemini, no kugereranya videos zishobora kuba zihura...'}</div>}
        {discoverError && <p className="text-sm text-rose-300">{discoverError}</p>}
        {discoverResult && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-slate-200">
              <strong>{discoverResult.channel?.title}</strong>
              <span className="text-slate-400">{isEn ? `Scanned ${discoverResult.scannedVideos} uploads · audio/video analyzed: ${discoverResult.analyzedVideos ?? 0} · candidates compared: ${discoverResult.candidateVideosCompared ?? 0}` : `Uploads ${discoverResult.scannedVideos} · audio/video byasuzumwe: ${discoverResult.analyzedVideos ?? 0} · candidates: ${discoverResult.candidateVideosCompared ?? 0}`}</span>
            </div>
            {discoverResult.matches?.length ? discoverResult.matches.map((match: any) => (
              <article key={match.candidateVideoId} className="rounded-xl border border-slate-700 bg-slate-900/60 p-4 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wide text-amber-300">{match.likelihood} audiovisual match · {match.similarityScore}/100</span>
                  <a className="text-xs text-blue-300 hover:underline" href={match.candidateUrl} target="_blank" rel="noreferrer">{isEn ? 'Open candidate video' : 'Fungura video yabonetse'}</a>
                </div>
                <p className="text-sm font-semibold text-slate-100">{match.candidateTitle}</p>
                <p className="text-xs text-slate-400">{match.candidateChannelTitle}</p>
                <p className="text-sm text-slate-300">{match.reason}</p>
                <div className="flex flex-wrap gap-2 text-xs">
                  <span className="rounded-full bg-slate-800 px-2.5 py-1 text-slate-200">{isEn ? 'Visual' : 'Amashusho'}: {match.visualSimilarity}</span>
                  <span className="rounded-full bg-slate-800 px-2.5 py-1 text-slate-200">{isEn ? 'Audio' : 'Amajwi'}: {match.audioSimilarity}</span>
                </div>
                {match.evidence?.length > 0 && <ul className="list-disc pl-5 text-xs text-slate-300 space-y-1">{match.evidence.map((item: string, index: number) => <li key={index}>{item}</li>)}</ul>}
                <p className="text-xs text-slate-400">{isEn ? 'Compared source:' : 'Video yagereranyijwe:'} <a className="text-blue-300 hover:underline" href={match.sourceUrl} target="_blank" rel="noreferrer">{match.sourceTitle}</a></p>
              </article>
            )) : <p className="text-sm text-emerald-300">{isEn ? 'No strong audiovisual matches were found in this scanned batch.' : 'Nta mashusho cyangwa majwi asa cyane yabonetse muri iyi batch yasuzumwe.'}</p>}
            {discoverResult.analysisErrors?.length > 0 && <p className="rounded-lg border border-rose-500/20 bg-rose-500/5 p-3 text-xs leading-5 text-rose-200">{isEn ? `${discoverResult.analysisErrors.length} video(s) could not be analyzed. Some videos may be private, age-restricted, unavailable to Gemini, or over model limits.` : `Videos ${discoverResult.analysisErrors.length} ntizashoboye gusesengurwa. Zimwe zishobora kuba private, age-restricted cyangwa zitagerwaho na Gemini.`}</p>}
            <p className="rounded-lg border border-amber-500/20 bg-amber-500/5 p-3 text-xs leading-5 text-amber-200">{discoverResult.limitations}</p>
          </div>
        )}
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form
          onSubmit={handleAnalyze}
          className="lg:col-span-6 p-6 rounded-xl bg-[#0E1525] border border-slate-800/80 space-y-4"
        >
          <h2 className="text-base font-semibold text-slate-100">
            {isEn ? 'Inspect Video Originality' : 'Suzuma Umwimerere w’Ishusho'}
          </h2>

          <div>
            <label htmlFor="rc-title" className="block text-xs font-medium text-slate-300 mb-1.5">
              {isEn ? 'Video Title *' : 'Umutwe w’Ishusho *'}
            </label>
            <input
              id="rc-title"
              type="text"
              required
              value={videoTitle}
              onChange={(e) => setVideoTitle(e.target.value)}
              placeholder={
                isEn
                  ? 'e.g. Modern color grading workflow step by step'
                  : 'Urugero: Uko batunganya amashusho ya sinema mu buryo bugezweho'
              }
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#070B14] border border-slate-700 text-sm text-slate-100 focus:outline-none focus:border-blue-500"
            />
          </div>

          <div>
            <label htmlFor="rc-desc" className="block text-xs font-medium text-slate-300 mb-1.5">
              {isEn ? 'Video Description' : 'Ubusobanuro bw’Ishusho (Description)'}
            </label>
            <textarea
              id="rc-desc"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={
                isEn
                  ? 'Paste your video description to check for templated repetition...'
                  : 'Shyiramo ubusobanuro bw’ishusho kugira ngo dusuzume ko budasa n’ubwanditswe kenshi...'
              }
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#070B14] border border-slate-700 text-sm text-slate-100 focus:outline-none focus:border-blue-500"
            />
          </div>

          <div>
            <label
              htmlFor="rc-transcript"
              className="block text-xs font-medium text-slate-300 mb-1.5"
            >
              {isEn
                ? 'Script or Transcript'
                : 'Inyandiko cyangwa Ibyavugiwe mu Ishusho (Transcript)'}
            </label>
            <textarea
              id="rc-transcript"
              rows={4}
              value={transcript}
              onChange={(e) => setTranscript(e.target.value)}
              placeholder={
                isEn
                  ? 'Paste spoken commentary or script excerpts...'
                  : 'Andikamo cyangwa ushyiremo amagambo avugwa mu ishusho...'
              }
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#070B14] border border-slate-700 text-sm text-slate-100 focus:outline-none focus:border-blue-500"
            />
          </div>

          <div>
            <label htmlFor="rc-notes" className="block text-xs font-medium text-slate-300 mb-1.5">
              {isEn ? 'Third-Party Footage / Production Notes' : 'Ibikoresho by’Abandi Byakoreshejwe'}
            </label>
            <textarea
              id="rc-notes"
              rows={2}
              value={productionNotes}
              onChange={(e) => setProductionNotes(e.target.value)}
              placeholder={
                isEn
                  ? 'Describe third-party clips, your original voiceover, or transformative commentary...'
                  : 'Sobanura niba warifashishije amashusho y’abandi, ijwi ryawe, cyangwa inyigisho zawe bwite...'
              }
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#070B14] border border-slate-700 text-sm text-slate-100 focus:outline-none focus:border-blue-500"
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
                : 'Birimo Gusuzumwa...'
              : isEn
                ? 'Analyze Reused Content Risk'
                : 'Suzuma Ibyago bya Reused Content'}
          </button>
        </form>

        <div className="lg:col-span-6 space-y-6">
          <div className="p-5 rounded-xl bg-[#0E1525] border border-slate-800/80 space-y-3">
            <h3 className="text-sm font-semibold text-slate-100">
              {isEn
                ? `Channel Metadata Repetition Check (${videos.length} videos)`
                : `Isuzuma ry’Imitwe Yisubiramo (${videos.length} amashusho)`}
            </h3>
            <div className="grid grid-cols-3 gap-3 text-xs">
              <div>
                <div className="text-slate-400">{isEn ? 'Similar Titles' : 'Imitwe Isa'}</div>
                <div className="font-mono tabular-nums text-slate-100 text-base mt-0.5">
                  {channelRepetition.duplicateTitlePairs}
                </div>
              </div>
              <div>
                <div className="text-slate-400">
                  {isEn ? 'Repeated Intros' : 'Intangiriro Zisa'}
                </div>
                <div className="font-mono tabular-nums text-slate-100 text-base mt-0.5">
                  {channelRepetition.repeatedDescriptionLeadCount}
                </div>
              </div>
              <div>
                <div className="text-slate-400">
                  {isEn ? 'Avg Similarity' : 'Ikigereranyo cy’Isano'}
                </div>
                <div className="font-mono tabular-nums text-slate-100 text-base mt-0.5">
                  {Math.round(channelRepetition.avgTitleSimilarity * 100)}%
                </div>
              </div>
            </div>
            {channelRepetition.riskSignals.length > 0 ? (
              <ul className="text-xs text-amber-300 space-y-1 pt-2">
                {channelRepetition.riskSignals.map((sig) => (
                  <li key={sig} className="flex items-start gap-2">
                    <AlertCircle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                    <span>{sig}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-emerald-400 flex items-center gap-1.5 pt-1">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>
                  {isEn
                    ? 'No excessive title or description repetition detected.'
                    : 'Nta mitwe cyangwa ubusobanuro bwisubiramo bikabije byabonetse.'}
                </span>
              </p>
            )}
          </div>

          {result ? (
            <div className="p-6 rounded-xl bg-[#0E1525] border border-slate-800/80 space-y-5">
              <div className="flex items-center justify-between border-b border-slate-800/80 pb-4">
                <div>
                  <div className="text-xs text-slate-400">
                    {isEn ? 'Risk Level' : 'Urwego rw’Ibyago'}
                  </div>
                  <div
                    className={`text-lg font-semibold mt-0.5 ${
                      result.riskLevel === 'high'
                        ? 'text-red-400'
                        : result.riskLevel === 'moderate'
                          ? 'text-amber-400'
                          : 'text-emerald-400'
                    }`}
                  >
                    {riskLabel[result.riskLevel]}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-xs text-slate-400">
                    {isEn ? 'Originality Score' : 'Amanota y’Umwimerere'}
                  </div>
                  <div className="text-2xl font-bold font-mono tabular-nums text-slate-50">
                    {result.originalityScore} / 100
                  </div>
                </div>
              </div>

              <div className="space-y-2 text-sm text-slate-300">
                <h3 className="font-semibold text-slate-100">
                  {isEn ? 'Explanation' : 'Ibisobanuro'}
                </h3>
                <p className="leading-relaxed">{result.explanation}</p>
              </div>

              <div className="space-y-1.5 text-xs text-slate-400 bg-[#070B14] p-3.5 rounded-lg border border-slate-800">
                <div className="font-medium text-slate-200">
                  {isEn
                    ? 'Policy Distinction (Reused Content vs Copyright)'
                    : 'Itandukaniro (Reused Content na Copyright)'}
                </div>
                <p>{result.policyDistinction}</p>
              </div>

              <div>
                <h3 className="text-sm font-semibold text-slate-100 mb-2">
                  {isEn ? 'Observed Signals' : 'Ibimenyetso Byagaragaye'}
                </h3>
                <ul className="list-disc pl-5 text-xs text-slate-300 space-y-1">
                  {result.evidence.map((ev) => (
                    <li key={ev}>{ev}</li>
                  ))}
                </ul>
              </div>

              <div>
                <h3 className="text-sm font-semibold text-slate-100 mb-2">
                  {isEn ? 'Originality Checklist' : 'Inama zo Kunoza Umwimerere'}
                </h3>
                <ul className="space-y-1.5 text-xs text-slate-300">
                  {result.checklist.map((item) => (
                    <li key={item} className="flex items-start gap-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-blue-400 mt-0.5 shrink-0" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          ) : (
            <div className="p-8 rounded-xl bg-[#0E1525] border border-slate-800/80 text-center space-y-2">
              <ShieldAlert className="w-7 h-7 text-blue-400 mx-auto" />
              <div className="text-sm font-medium text-slate-100">
                {isEn ? 'No Video Analyzed Yet' : 'Nta shusho rirasuzumwa'}
              </div>
              <p className="text-xs text-slate-400">
                {isEn
                  ? 'Enter a video title and description on the left to evaluate reused content risk.'
                  : 'Andika umutwe n’ubusobanuro bw’ishusho ibumoso kugira ngo usuzume ibyago bya Reused Content.'}
              </p>
            </div>
          )}

          {originalityReports.length > 0 && (
            <div className="p-5 rounded-xl bg-[#0E1525] border border-slate-800/80">
              <h3 className="text-sm font-semibold text-slate-100 mb-3">
                {isEn ? 'Recent Inspections' : 'Amasuzuma Aheruka'}
              </h3>
              <ul className="divide-y divide-slate-800/80 text-xs">
                {originalityReports.slice(0, 4).map((rep) => (
                  <li key={rep.id} className="py-2 flex items-center justify-between gap-2">
                    <span className="text-slate-200 truncate">{rep.videoTitle}</span>
                    <span className="font-mono tabular-nums text-slate-400 shrink-0">
                      {riskLabel[rep.riskLevel]} · {rep.originalityScore}/100
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
}
