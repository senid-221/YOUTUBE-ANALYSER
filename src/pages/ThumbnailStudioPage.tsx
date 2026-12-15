import { useState, type FormEvent } from 'react';
import { Image as ImageIcon, Sparkles } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { CopyButton } from '../components/CopyButton';
import { useWorkspace } from '../context/WorkspaceContext';
import { apiFetch } from '../lib/apiClient';
import { toAiLanguageName } from '../utils/languageLogic';

interface ThumbnailConcept {
  conceptName: string;
  overlayText: string;
  composition: string;
  imagePrompt: string;
}

const ACCENT_CLASSES: Record<string, string> = {
  blue: 'text-blue-400',
  red: 'text-red-500',
  amber: 'text-amber-400',
  emerald: 'text-emerald-400',
};

export default function ThumbnailStudioPage() {
  const { aiLanguage } = useWorkspace();
  const isEn = aiLanguage === 'en';
  const [topic, setTopic] = useState('');
  const [keyword, setKeyword] = useState('');
  const [overlayText, setOverlayText] = useState('');
  const [accentKey, setAccentKey] = useState<'blue' | 'red' | 'amber' | 'emerald'>('blue');
  const [concepts, setConcepts] = useState<ThumbnailConcept[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleGenerateConcepts = async (e: FormEvent) => {
    e.preventDefault();
    if (!topic.trim()) {
      setError(
        isEn
          ? 'Enter a video topic to generate thumbnail concepts.'
          : 'Andika ingingo y’ishusho kugira ngo tukore ibitekerezo bya thumbnail.',
      );
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const res = await apiFetch('/api/ai/seo-generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          topic: topic.trim(),
          primaryKeyword: keyword.trim() || topic.trim(),
          format: 'Long-form 16:9',
          language: toAiLanguageName(aiLanguage),
        }),
      });
      const data = (await res.json()) as {
        seo?: { thumbnailConcepts: ThumbnailConcept[] };
        error?: string;
      };
      if (!res.ok || !data.seo?.thumbnailConcepts) {
        setError(
          data.error ||
            (isEn
              ? 'Could not generate thumbnail concepts.'
              : 'Ntibyashobotse gukora ibitekerezo bya thumbnail.'),
        );
        return;
      }
      setConcepts(data.seo.thumbnailConcepts);
      if (data.seo.thumbnailConcepts[0]?.overlayText) {
        setOverlayText(data.seo.thumbnailConcepts[0].overlayText);
      }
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
      title={isEn ? 'Thumbnail Studio' : 'Sitidiyo ya Thumbnail'}
      subtitle={
        isEn
          ? 'Preview 16:9 thumbnail typography, verify mobile readability, and generate AI image prompts.'
          : 'Tegura imiterere ya thumbnail ya 16:9, ugenzure isomwa ku matelefone, unakore prompts za AI.'
      }
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 p-6 rounded-xl bg-[#0E1525] border border-slate-800/80 space-y-4">
          <h2 className="text-base font-semibold text-slate-100">
            {isEn ? 'Thumbnail Setup' : 'Igenamiterere rya Thumbnail'}
          </h2>
          <form onSubmit={handleGenerateConcepts} className="space-y-3.5">
            <div>
              <label htmlFor="th-topic" className="block text-xs font-medium text-slate-300 mb-1">
                {isEn ? 'Video Topic *' : 'Ingingo y’Ishusho *'}
              </label>
              <input
                id="th-topic"
                type="text"
                required
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder={
                  isEn
                    ? 'e.g. Best cameras for low-light shooting'
                    : 'Urugero: Kamera nziza zo gufata amashusho nijoro'
                }
                className="w-full px-3 py-2 rounded-lg bg-[#070B14] border border-slate-700 text-sm text-slate-100 focus:outline-none focus:border-blue-500"
              />
            </div>

            <div>
              <label htmlFor="th-kw" className="block text-xs font-medium text-slate-300 mb-1">
                {isEn ? 'Primary Keyword' : 'Ijambo ry’Ingenzi'}
              </label>
              <input
                id="th-kw"
                type="text"
                value={keyword}
                onChange={(e) => setKeyword(e.target.value)}
                placeholder={isEn ? 'e.g. youtube camera' : 'Urugero: kamera ya youtube'}
                className="w-full px-3 py-2 rounded-lg bg-[#070B14] border border-slate-700 text-sm text-slate-100 focus:outline-none focus:border-blue-500"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="th-text" className="block text-xs font-medium text-slate-300 mb-1">
                  {isEn ? 'Overlay Text' : 'Amagambo yo Kuri Thumbnail'}
                </label>
                <input
                  id="th-text"
                  type="text"
                  maxLength={24}
                  value={overlayText}
                  onChange={(e) => setOverlayText(e.target.value)}
                  placeholder={isEn ? '2-4 WORDS' : 'AMAGAMBO 2-4'}
                  className="w-full px-3 py-2 rounded-lg bg-[#070B14] border border-slate-700 text-sm text-slate-100 focus:outline-none focus:border-blue-500"
                />
              </div>
              <div>
                <label htmlFor="th-accent" className="block text-xs font-medium text-slate-300 mb-1">
                  {isEn ? 'Text Accent Color' : 'Ibara ry’Amagambo'}
                </label>
                <select
                  id="th-accent"
                  value={accentKey}
                  onChange={(e) =>
                    setAccentKey(e.target.value as 'blue' | 'red' | 'amber' | 'emerald')
                  }
                  className="w-full px-3 py-2 rounded-lg bg-[#070B14] border border-slate-700 text-sm text-slate-100"
                >
                  <option value="blue">{isEn ? 'Blue' : 'Ubururu'}</option>
                  <option value="red">{isEn ? 'YouTube Red' : 'Umutuku wa YouTube'}</option>
                  <option value="amber">{isEn ? 'Amber' : 'Umuhondo'}</option>
                  <option value="emerald">{isEn ? 'Emerald' : 'Icyatsi'}</option>
                </select>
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
              type="submit"
              disabled={loading}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-sm font-medium text-white transition-colors"
            >
              <Sparkles className="w-4 h-4" />
              <span>
                {loading
                  ? isEn
                    ? 'Generating...'
                    : 'Birimo Gukorwa...'
                  : isEn
                    ? 'Generate Thumbnail Concepts'
                    : 'Kora Ibitekerezo bya Thumbnail'}
              </span>
            </button>
          </form>
        </div>

        <div className="lg:col-span-7 space-y-6">
          <div className="p-5 rounded-xl bg-[#0E1525] border border-slate-800/80 space-y-3">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span className="flex items-center gap-1.5 text-slate-200 font-medium">
                <ImageIcon className="w-4 h-4 text-blue-400" />
                {isEn ? '16:9 Safe-Zone Preview' : 'Igaragaza rya 16:9'}
              </span>
              <span>
                {isEn
                  ? 'Bottom-right reserved for timestamp badge'
                  : 'Iburyo hasi hagenewe isaha ya YouTube'}
              </span>
            </div>

            <div className="relative aspect-video w-full rounded-lg overflow-hidden border border-slate-700 bg-[#070B14]">
              <img
                src="/src/assets/images/hero_creator_studio_1797348138260.jpg"
                alt={isEn ? 'Thumbnail preview' : 'Ishusho ya thumbnail'}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover opacity-75"
              />
              <div className="absolute inset-0 bg-gradient-to-r from-[#070B14]/90 via-[#070B14]/45 to-transparent" />
              <div className="absolute inset-y-0 left-0 p-6 sm:p-8 flex flex-col justify-center max-w-[65%]">
                <span
                  className={`text-2xl sm:text-4xl font-bold tracking-tight uppercase leading-none ${ACCENT_CLASSES[accentKey]}`}
                >
                  {overlayText || (isEn ? 'BOLD HOOK' : 'UMUTWE MUGI')}
                </span>
                <span className="text-xs sm:text-sm text-slate-200 mt-2 line-clamp-2">
                  {topic ||
                    (isEn
                      ? 'Enter a video topic to preview your thumbnail'
                      : 'Andika ingingo y’ishusho kugira ngo urebe uko bizagaragara')}
                </span>
              </div>
              <div className="absolute bottom-2.5 right-2.5 px-1.5 py-0.5 rounded bg-black/80 text-[11px] font-mono tabular-nums text-white">
                12:48
              </div>
            </div>
          </div>

          {concepts.length === 0 ? (
            <div className="p-8 rounded-xl bg-[#0E1525] border border-slate-800/80 text-center space-y-2">
              <ImageIcon className="w-7 h-7 text-blue-400 mx-auto" />
              <div className="text-sm font-medium text-slate-100">
                {isEn ? 'AI Thumbnail Concepts' : 'Ibitekerezo bya Thumbnail bya AI'}
              </div>
              <p className="text-xs text-slate-400">
                {isEn
                  ? 'Enter your topic on the left to generate multiple visual directions and prompts.'
                  : 'Shyiramo ingingo y’ishusho ibumoso kugira ngo ukorerwe uburyo butandukanye bwa thumbnail.'}
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {concepts.map((c) => (
                <div
                  key={c.conceptName}
                  className="p-5 rounded-xl bg-[#0E1525] border border-slate-800/80 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-semibold text-slate-100">{c.conceptName}</h3>
                      <div className="text-xs text-blue-400 mt-0.5">
                        {isEn ? 'Overlay:' : 'Amagambo:'} {c.overlayText}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setOverlayText(c.overlayText)}
                        className="px-2.5 py-1.5 rounded-md border border-slate-700 bg-[#070B14] hover:bg-slate-800 text-xs text-slate-200"
                      >
                        {isEn ? 'Preview' : 'Reba'}
                      </button>
                      <CopyButton text={c.imagePrompt} label="Prompt" />
                    </div>
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed">{c.composition}</p>
                  <div className="p-3 rounded-lg bg-[#070B14] border border-slate-800 text-xs text-slate-400">
                    <span className="text-slate-200 font-medium">
                      {isEn ? 'AI Image Prompt: ' : 'Prompt ya AI: '}
                    </span>
                    {c.imagePrompt}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
}
