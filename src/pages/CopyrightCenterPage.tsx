import { useState, type FormEvent } from 'react';
import { AlertTriangle, CheckCircle2, Scale, ShieldCheck } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { CopyButton } from '../components/CopyButton';
import { useWorkspace } from '../context/WorkspaceContext';
import { apiFetch } from '../lib/apiClient';
import type { CopyrightCaseRecord } from '../lib/workspaceStore';
import { toAiLanguageName } from '../utils/languageLogic';

interface CopyrightAssistance {
  classificationExplanation: string;
  riskAndLegalNotice: string;
  recommendedPath: string;
  evidenceChecklist: string[];
  fairUseAnalysis: string;
  draftLetter: string;
}

export default function CopyrightCenterPage() {
  const { copyrightCases, addCopyrightCase, setCopyrightCaseStatus, aiLanguage } = useWorkspace();
  const isEn = aiLanguage === 'en';

  const policyGuide = [
    {
      title: 'Content ID Claim',
      desc: isEn
        ? 'Automated claim when third-party audio or video is detected. Usually affects ad revenue without issuing a strike.'
        : 'Igenzura ryikora iyo ukoresheje umuziki cyangwa amashusho y’undi. Akenshi rireba inyungu z’amafaranga ntiritere strike.',
    },
    {
      title: 'Copyright Takedown & Strike',
      desc: isEn
        ? 'A formal legal request (DMCA) that removes the video and places a strike on the channel.'
        : 'Ikirego cyemewe n’amategeko (DMCA) gituma ishusho rivanwaho kandi shene ikabona strike.',
    },
    {
      title: isEn ? 'Monetization Restriction' : 'Ihagarikwa ryo Kwinjiza Amafaranga',
      desc: isEn
        ? 'YouTube Partner Program policy reviews (such as Reused Content) separate from copyright ownership disputes.'
        : 'Ibibazo bya politiki ya YouTube (nka Reused Content) bitandukanye no kurwanira uburenganzira bw’igihangano.',
    },
  ];

  const [caseType, setCaseType] =
    useState<CopyrightCaseRecord['caseType']>('content_id_claim');
  const [videoTitle, setVideoTitle] = useState('');
  const [claimant, setClaimant] = useState('');
  const [notificationText, setNotificationText] = useState('');
  const [ownershipNotes, setOwnershipNotes] = useState('');
  const [evidenceProvided, setEvidenceProvided] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [assistance, setAssistance] = useState<CopyrightAssistance | null>(null);

  const handleGenerate = async (e: FormEvent) => {
    e.preventDefault();
    if (!videoTitle.trim() || notificationText.trim().length < 5) {
      setError(
        isEn
          ? 'Enter the video title and the copyright notice details you received.'
          : 'Shyiramo umutwe w’ishusho n’amakuru y’ikirego wabonye.',
      );
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const res = await apiFetch('/api/ai/copyright-assist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          caseType,
          videoTitle: videoTitle.trim(),
          claimant: claimant.trim(),
          notificationText: notificationText.trim(),
          ownershipNotes: ownershipNotes.trim(),
          evidenceProvided: evidenceProvided.trim(),
          language: toAiLanguageName(aiLanguage),
        }),
      });
      const data = (await res.json()) as {
        assistance?: CopyrightAssistance;
        error?: string;
      };
      if (!res.ok || !data.assistance) {
        setError(
          data.error ||
            (isEn
              ? 'Could not generate copyright guidance.'
              : 'Ntibyashobotse gukora ubusesenguzi bwa copyright.'),
        );
        return;
      }
      setAssistance(data.assistance);
      await addCopyrightCase({
        caseType,
        status: 'preparing_dispute',
        videoTitle: videoTitle.trim(),
        claimant: claimant.trim() || (isEn ? 'Unknown' : 'Utazwi'),
        notificationText: notificationText.trim(),
        ownershipNotes: ownershipNotes.trim(),
        draftLetter: data.assistance.draftLetter,
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isEn
            ? 'Action failed.'
            : 'Igikorwa cyananiranye.',
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <AppShell
      title={isEn ? 'Copyright & Strike Center' : 'Ikigo cya Copyright & Strike'}
      subtitle={
        isEn
          ? 'Understand claims, organize evidence, and draft structured dispute responses.'
          : 'Sesengura ibirego bya copyright, utegure ibimenyetso, unandike ibaruwa yo kuburana.'
      }
    >
      <div className="mb-6 p-4 rounded-xl bg-amber-950/30 border border-amber-800/60 flex items-start gap-3 text-xs text-amber-200 leading-relaxed">
        <AlertTriangle className="w-4 h-4 text-amber-400 mt-0.5 shrink-0" />
        <div>
          <strong>
            {isEn
              ? 'Educational Guidance Only — Not Legal Advice:'
              : 'Inama z’Ubumenyi Gusa — Si Ubwunganizi mu Mategeko:'}
          </strong>{' '}
          {isEn
            ? 'CreatorPilot AI never submits disputes on your behalf and does not guarantee claim release. Verify all facts before filing in YouTube Studio.'
            : 'CreatorPilot AI ntiyohereza ibaruwa mu izina ryawe kandi ntiyemeza ko ikirego kizakurwaho. Suzuma ibimenyetso byawe mbere yo kohereza ubujurire kuri YouTube.'}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
        {policyGuide.map((item) => (
          <div key={item.title} className="p-4 rounded-xl bg-[#0E1525] border border-slate-800/80">
            <div className="text-sm font-semibold text-slate-100">{item.title}</div>
            <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">{item.desc}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form
          onSubmit={handleGenerate}
          className="lg:col-span-6 p-6 rounded-xl bg-[#0E1525] border border-slate-800/80 space-y-4"
        >
          <div className="flex items-center gap-2">
            <Scale className="w-4 h-4 text-blue-400" />
            <h2 className="text-base font-semibold text-slate-100">
              {isEn ? 'Prepare Claim / Dispute' : 'Tegura Ikirego / Ubujurire'}
            </h2>
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="cc-type" className="block text-xs font-medium text-slate-300 mb-1.5">
                {isEn ? 'Case Type' : 'Ubwoko bw’Ikibazo'}
              </label>
              <select
                id="cc-type"
                value={caseType}
                onChange={(e) => setCaseType(e.target.value as CopyrightCaseRecord['caseType'])}
                className="w-full px-3 py-2.5 rounded-lg bg-[#070B14] border border-slate-700 text-sm text-slate-100 focus:outline-none focus:border-blue-500"
              >
                <option value="content_id_claim">Content ID Claim</option>
                <option value="copyright_takedown">Copyright Takedown</option>
                <option value="copyright_strike">Copyright Strike</option>
                <option value="monetization_restriction">
                  {isEn ? 'Monetization Restriction' : 'Ihagarikwa rya Monetization'}
                </option>
              </select>
            </div>
            <div>
              <label htmlFor="cc-claimant" className="block text-xs font-medium text-slate-300 mb-1.5">
                {isEn ? 'Claimant' : 'Uwatanze Ikirego'}
              </label>
              <input
                id="cc-claimant"
                type="text"
                value={claimant}
                onChange={(e) => setClaimant(e.target.value)}
                placeholder={isEn ? 'e.g. Meridian Music' : 'Urugero: Meridian Music'}
                className="w-full px-3 py-2.5 rounded-lg bg-[#070B14] border border-slate-700 text-sm text-slate-100 focus:outline-none focus:border-blue-500"
              />
            </div>
          </div>

          <div>
            <label htmlFor="cc-video" className="block text-xs font-medium text-slate-300 mb-1.5">
              {isEn ? 'Video Title *' : 'Umutwe w’Ishusho *'}
            </label>
            <input
              id="cc-video"
              type="text"
              required
              value={videoTitle}
              onChange={(e) => setVideoTitle(e.target.value)}
              placeholder={
                isEn ? 'Video title in YouTube Studio' : 'Umutwe w’ishusho muri YouTube Studio'
              }
              className="w-full px-3 py-2.5 rounded-lg bg-[#070B14] border border-slate-700 text-sm text-slate-100 focus:outline-none focus:border-blue-500"
            />
          </div>

          <div>
            <label htmlFor="cc-notice" className="block text-xs font-medium text-slate-300 mb-1.5">
              {isEn ? 'YouTube Notice Details *' : 'Ubutumwa bwa YouTube *'}
            </label>
            <textarea
              id="cc-notice"
              rows={3}
              required
              value={notificationText}
              onChange={(e) => setNotificationText(e.target.value)}
              placeholder={
                isEn
                  ? 'Paste the YouTube notice, claimed timestamps, and claimed asset...'
                  : 'Andika ubutumwa bwa YouTube, iminota iregwa, n’icyo barega...'
              }
              className="w-full px-3 py-2.5 rounded-lg bg-[#070B14] border border-slate-700 text-sm text-slate-100 focus:outline-none focus:border-blue-500"
            />
          </div>

          <div>
            <label htmlFor="cc-ownership" className="block text-xs font-medium text-slate-300 mb-1.5">
              {isEn ? 'Ownership & License Rights' : 'Uburenganzira & Licence Ufite'}
            </label>
            <textarea
              id="cc-ownership"
              rows={2}
              value={ownershipNotes}
              onChange={(e) => setOwnershipNotes(e.target.value)}
              placeholder={
                isEn
                  ? 'e.g. Paid license invoice, original recording, or Fair Use basis...'
                  : 'Urugero: Invoice ya licence, umuziki wanjye bwite, cyangwa Fair Use...'
              }
              className="w-full px-3 py-2.5 rounded-lg bg-[#070B14] border border-slate-700 text-sm text-slate-100 focus:outline-none focus:border-blue-500"
            />
          </div>

          <div>
            <label htmlFor="cc-evidence" className="block text-xs font-medium text-slate-300 mb-1.5">
              {isEn ? 'Available Evidence' : 'Ibimenyetso Bihari'}
            </label>
            <input
              id="cc-evidence"
              type="text"
              value={evidenceProvided}
              onChange={(e) => setEvidenceProvided(e.target.value)}
              placeholder={
                isEn
                  ? 'e.g. License receipt (PDF), raw project files'
                  : 'Urugero: Inyemezabuguzi (PDF), amajwi y’umwimerere'
              }
              className="w-full px-3 py-2.5 rounded-lg bg-[#070B14] border border-slate-700 text-sm text-slate-100 focus:outline-none focus:border-blue-500"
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
                ? 'Preparing...'
                : 'Birimo Gutegurwa...'
              : isEn
                ? 'Analyze Claim & Draft Response'
                : 'Sesengura Ikirego & Kora Ibaruwa'}
          </button>
        </form>

        <div className="lg:col-span-6 space-y-6">
          {assistance ? (
            <div className="p-6 rounded-xl bg-[#0E1525] border border-slate-800/80 space-y-5">
              <div className="flex items-center justify-between border-b border-slate-800/80 pb-3">
                <h3 className="text-base font-semibold text-slate-100">
                  {isEn ? 'Guidance & Draft Letter' : 'Inama & Ibaruwa y’Ubujurire'}
                </h3>
                <CopyButton
                  text={assistance.draftLetter}
                  label={isEn ? 'Copy Letter' : 'Koporora Ibaruwa'}
                />
              </div>

              <div className="space-y-1.5 text-sm">
                <div className="font-medium text-slate-100">
                  {isEn ? 'Classification' : 'Ubwoko bw’Ikibazo'}
                </div>
                <p className="text-slate-300 leading-relaxed">
                  {assistance.classificationExplanation}
                </p>
              </div>

              <div className="space-y-1.5 text-sm">
                <div className="font-medium text-slate-100">
                  {isEn ? 'Recommended Path' : 'Inzira Yaboneye'}
                </div>
                <p className="text-slate-300 leading-relaxed">{assistance.recommendedPath}</p>
              </div>

              <div className="space-y-1.5 text-xs text-amber-200 bg-amber-950/30 p-3.5 rounded-lg border border-amber-800/50">
                <div className="font-semibold">
                  {isEn ? 'Risk & Legal Notice' : 'Ingaruka z’Amategeko'}
                </div>
                <p>{assistance.riskAndLegalNotice}</p>
              </div>

              <div>
                <div className="text-sm font-medium text-slate-100 mb-2">
                  {isEn ? 'Required Evidence' : 'Ibimenyetso Bikenewe'}
                </div>
                <ul className="space-y-1.5 text-xs text-slate-300">
                  {assistance.evidenceChecklist.map((item) => (
                    <li key={item} className="flex items-start gap-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-blue-400 mt-0.5 shrink-0" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div>
                <div className="text-sm font-medium text-slate-100 mb-1.5">
                  {isEn
                    ? 'Draft Dispute Letter (Review Carefully)'
                    : 'Ibaruwa Yateguwe (Banza Ugenzure Amakuru)'}
                </div>
                <pre className="p-3.5 rounded-lg bg-[#070B14] border border-slate-800 text-xs text-slate-200 whitespace-pre-wrap font-sans leading-relaxed">
                  {assistance.draftLetter}
                </pre>
              </div>
            </div>
          ) : (
            <div className="p-6 rounded-xl bg-[#0E1525] border border-slate-800/80 text-center space-y-2">
              <ShieldCheck className="w-7 h-7 text-blue-400 mx-auto" />
              <div className="text-sm font-semibold text-slate-100">
                {isEn ? 'No Dispute Draft Yet' : 'Nta baruwa irakorwa'}
              </div>
              <p className="text-xs text-slate-400">
                {isEn
                  ? 'Fill in the YouTube claim details on the left to generate guidance and a structured letter.'
                  : 'Uzuza amakuru y’ikirego cya YouTube ibumoso kugira ngo ukorerwe inama n’ibaruwa yo gusubiza.'}
              </p>
            </div>
          )}

          <div className="p-5 rounded-xl bg-[#0E1525] border border-slate-800/80 space-y-3">
            <h3 className="text-sm font-semibold text-slate-100">
              {isEn ? 'Case Tracker' : 'Gukurikirana Ibirego'}
            </h3>
            {copyrightCases.length === 0 ? (
              <p className="text-xs text-slate-400">
                {isEn ? 'No copyright cases recorded yet.' : 'Nta kibazo cya copyright kirandikwa.'}
              </p>
            ) : (
              <div className="divide-y divide-slate-800/80">
                {copyrightCases.map((c) => (
                  <div key={c.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-slate-100 truncate">{c.videoTitle}</div>
                      <div className="text-xs text-slate-400 mt-0.5">
                        {c.claimant} · {c.caseType.replace(/_/g, ' ')}
                      </div>
                    </div>
                    <select
                      aria-label={
                        isEn
                          ? `Update status for ${c.videoTitle}`
                          : `Hindura uko bihagaze kuri ${c.videoTitle}`
                      }
                      value={c.status}
                      disabled={c.status === 'resolved'}
                      onChange={(e) =>
                        void setCopyrightCaseStatus(
                          c.id,
                          e.target.value as CopyrightCaseRecord['status'],
                        )
                      }
                      className="px-2.5 py-1.5 rounded-md bg-[#070B14] border border-slate-700 text-xs text-slate-200 disabled:opacity-60"
                    >
                      <option value="open">{isEn ? 'Open' : 'Rirafunguye'}</option>
                      <option value="preparing_dispute">
                        {isEn ? 'Preparing Dispute' : 'Gutegura Ubujurire'}
                      </option>
                      <option value="submitted">{isEn ? 'Submitted' : 'Ryoherejwe'}</option>
                      <option value="resolved">{isEn ? 'Resolved' : 'Ryakemutse'}</option>
                    </select>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </AppShell>
  );
}
