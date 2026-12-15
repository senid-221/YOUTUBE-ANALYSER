import { useEffect, useState, type FormEvent } from 'react';
import { SearchCheck, Sparkles } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { CopyButton } from '../components/CopyButton';
import { useWorkspace } from '../context/WorkspaceContext';
import { apiFetch } from '../lib/apiClient';
import { toAiLanguageName } from '../utils/languageLogic';

interface SeoBundleOutput {
  titles: string[];
  description: string;
  tags: string[];
  hashtags: string[];
  thumbnailConcepts: Array<{
    conceptName: string;
    overlayText: string;
    composition: string;
    imagePrompt: string;
  }>;
  chapters: string[];
  pinnedComment: string;
  communityPost: string;
  shortsCaption: string;
  scriptOutline: string;
  videoIdeas: string[];
}

export default function SeoStudioPage() {
  const { addSeoGeneration, aiLanguage } = useWorkspace();
  const isEn = aiLanguage === 'en';
  const [topic, setTopic] = useState('');
  const [primaryKeyword, setPrimaryKeyword] = useState('');
  const [targetAudience, setTargetAudience] = useState('YouTube Creators');
  const [category, setCategory] = useState('Education / Tech');
  const [language, setLanguage] = useState<string>(() => toAiLanguageName(aiLanguage));
  const [targetCountry, setTargetCountry] = useState('Rwanda');
  const [format, setFormat] = useState('Long-form 16:9');
  const [scriptOrNotes, setScriptOrNotes] = useState('');
  const [timestamps, setTimestamps] = useState('');
  const [links, setLinks] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [seo, setSeo] = useState<SeoBundleOutput | null>(null);

  useEffect(() => {
    setLanguage(toAiLanguageName(aiLanguage));
  }, [aiLanguage]);

  const handleGenerate = async (e: FormEvent) => {
    e.preventDefault();
    if (!topic.trim() || !primaryKeyword.trim()) {
      setError(
        isEn
          ? 'Enter a video topic and primary keyword.'
          : 'Shyiramo ingingo y’ishusho n’ijambo ry’ingenzi (Keyword).',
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
          primaryKeyword: primaryKeyword.trim(),
          targetAudience,
          category,
          language,
          targetCountry,
          format,
          scriptOrNotes,
          timestamps: timestamps.trim() || undefined,
          links: links.trim() || undefined,
        }),
      });
      const data = (await res.json()) as { seo?: SeoBundleOutput; error?: string };
      if (!res.ok || !data.seo) {
        setError(
          data.error ||
            (isEn ? 'Could not generate SEO bundle.' : 'Ntibyashobotse gukora SEO.'),
        );
        return;
      }
      setSeo(data.seo);
      await addSeoGeneration({
        topic: topic.trim(),
        primaryKeyword: primaryKeyword.trim(),
        format,
        titles: data.seo.titles,
        description: data.seo.description,
        tags: data.seo.tags,
        hashtags: data.seo.hashtags,
        pinnedComment: data.seo.pinnedComment,
        communityPost: data.seo.communityPost,
        shortsCaption: data.seo.shortsCaption,
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isEn
            ? 'SEO generation failed.'
            : 'Gukora SEO byanze.',
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <AppShell
      title={isEn ? 'YouTube SEO Studio' : 'Sitidiyo ya SEO kuri YouTube'}
      subtitle={
        isEn
          ? 'Generate 10 high-CTR titles, full descriptions, tags, chapters, and AI script outlines.'
          : 'Kora imitwe 10 ikurura abantu, ubusobanuro bunonosoye, tags, chapters, na script ya AI.'
      }
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form
          onSubmit={handleGenerate}
          className="lg:col-span-5 p-6 rounded-xl bg-[#0E1525] border border-slate-800/80 space-y-4 h-fit"
        >
          <h2 className="text-base font-semibold text-slate-100">
            {isEn ? 'Video Details' : 'Amakuru y’Ishusho'}
          </h2>

          <div>
            <label htmlFor="seo-topic" className="block text-xs font-medium text-slate-300 mb-1">
              {isEn ? 'Video Topic *' : 'Ingingo y’Ishusho *'}
            </label>
            <input
              id="seo-topic"
              type="text"
              required
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder={
                isEn
                  ? 'e.g. How to start a YouTube channel in 2026'
                  : 'Urugero: Uko watangira shene ya YouTube mu Rwanda'
              }
              className="w-full px-3 py-2 rounded-lg bg-[#070B14] border border-slate-700 text-sm text-slate-100 focus:outline-none focus:border-blue-500"
            />
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="seo-kw" className="block text-xs font-medium text-slate-300 mb-1">
                {isEn ? 'Primary Keyword *' : 'Ijambo ry’Ingenzi (Keyword) *'}
              </label>
              <input
                id="seo-kw"
                type="text"
                required
                value={primaryKeyword}
                onChange={(e) => setPrimaryKeyword(e.target.value)}
                placeholder={isEn ? 'start youtube channel' : 'gutangira youtube'}
                className="w-full px-3 py-2 rounded-lg bg-[#070B14] border border-slate-700 text-sm text-slate-100 focus:outline-none focus:border-blue-500"
              />
            </div>
            <div>
              <label htmlFor="seo-format" className="block text-xs font-medium text-slate-300 mb-1">
                {isEn ? 'Video Format' : 'Ubwoko bw’Ishusho'}
              </label>
              <select
                id="seo-format"
                value={format}
                onChange={(e) => setFormat(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#070B14] border border-slate-700 text-sm text-slate-100 focus:outline-none focus:border-blue-500"
              >
                <option value="Long-form 16:9">
                  {isEn ? 'Long-form Video (16:9)' : 'Ishusho Ndende (16:9)'}
                </option>
                <option value="YouTube Shorts 9:16">YouTube Shorts (9:16)</option>
                <option value="Livestream">
                  {isEn ? 'Livestream' : 'Imbonankubone (Live)'}
                </option>
                <option value="Tutorial / Walkthrough">
                  {isEn ? 'Tutorial / Walkthrough' : 'Isomo / Ubusobanuro'}
                </option>
              </select>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="seo-audience" className="block text-xs font-medium text-slate-300 mb-1">
                {isEn ? 'Target Audience' : 'Abareba Bagenewe'}
              </label>
              <input
                id="seo-audience"
                type="text"
                value={targetAudience}
                onChange={(e) => setTargetAudience(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#070B14] border border-slate-700 text-sm text-slate-100 focus:outline-none focus:border-blue-500"
              />
            </div>
            <div>
              <label htmlFor="seo-category" className="block text-xs font-medium text-slate-300 mb-1">
                {isEn ? 'Category' : 'Icyiciro'}
              </label>
              <input
                id="seo-category"
                type="text"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#070B14] border border-slate-700 text-sm text-slate-100 focus:outline-none focus:border-blue-500"
              />
            </div>
            <div>
              <label htmlFor="seo-lang" className="block text-xs font-medium text-slate-300 mb-1">
                {isEn ? 'AI Output Language' : 'Ururimi rwa AI'}
              </label>
              <input
                id="seo-lang"
                type="text"
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#070B14] border border-slate-700 text-sm text-slate-100 focus:outline-none focus:border-blue-500"
              />
            </div>
            <div>
              <label htmlFor="seo-country" className="block text-xs font-medium text-slate-300 mb-1">
                {isEn ? 'Target Country' : 'Igihugu'}
              </label>
              <input
                id="seo-country"
                type="text"
                value={targetCountry}
                onChange={(e) => setTargetCountry(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#070B14] border border-slate-700 text-sm text-slate-100 focus:outline-none focus:border-blue-500"
              />
            </div>
          </div>

          <div>
            <label htmlFor="seo-script" className="block text-xs font-medium text-slate-300 mb-1">
              {isEn ? 'Script Summary or Key Points' : 'Incamake ya Script cyangwa Ibyingenzi'}
            </label>
            <textarea
              id="seo-script"
              rows={3}
              value={scriptOrNotes}
              onChange={(e) => setScriptOrNotes(e.target.value)}
              placeholder={
                isEn ? 'Main points covered in the video...' : "Andika ingingo z'ingenzi uvugaho..."
              }
              className="w-full px-3 py-2 rounded-lg bg-[#070B14] border border-slate-700 text-sm text-slate-100 focus:outline-none focus:border-blue-500"
            />
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="seo-ts" className="block text-xs font-medium text-slate-300 mb-1">
                {isEn ? 'Timestamps' : 'Ibihe (Timestamps)'}
              </label>
              <input
                id="seo-ts"
                type="text"
                value={timestamps}
                onChange={(e) => setTimestamps(e.target.value)}
                placeholder={isEn ? '00:00 Intro, 02:15 Gear...' : '00:00 Intangiriro, 02:15 Ibikoresho...'}
                className="w-full px-3 py-2 rounded-lg bg-[#070B14] border border-slate-700 text-sm text-slate-100 focus:outline-none focus:border-blue-500"
              />
            </div>
            <div>
              <label htmlFor="seo-links" className="block text-xs font-medium text-slate-300 mb-1">
                {isEn ? 'Links' : 'Amahuza (Links)'}
              </label>
              <input
                id="seo-links"
                type="text"
                value={links}
                onChange={(e) => setLinks(e.target.value)}
                placeholder={isEn ? 'https://example.com' : 'https://urugero.com'}
                className="w-full px-3 py-2 rounded-lg bg-[#070B14] border border-slate-700 text-sm text-slate-100 focus:outline-none focus:border-blue-500"
              />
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
                  ? 'Generating SEO...'
                  : 'AI iri gukora SEO...'
                : isEn
                  ? 'Generate Full SEO Pack'
                  : 'Kora SEO Yuzuye'}
            </span>
          </button>
        </form>

        <div className="lg:col-span-7 space-y-5">
          {!seo ? (
            <div className="p-8 rounded-xl bg-[#0E1525] border border-slate-800/80 text-center space-y-2">
              <SearchCheck className="w-7 h-7 text-blue-400 mx-auto" />
              <div className="text-sm font-semibold text-slate-100">
                {isEn ? 'SEO Studio Ready' : 'Sitidiyo ya SEO Iriteguye'}
              </div>
              <p className="text-xs text-slate-400 max-w-md mx-auto">
                {isEn
                  ? 'Enter your topic and primary keyword to generate 10 titles, descriptions, tags, hashtags, chapters, and a script outline.'
                  : 'Shyiramo ingingo n’ijambo ry’ingenzi kugira ngo ukorerwe imitwe 10, ubusobanuro, tags, hashtags, chapters, na script.'}
              </p>
            </div>
          ) : (
            <>
              <div className="p-5 rounded-xl bg-[#0E1525] border border-slate-800/80 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-slate-100">
                    {isEn ? '10 SEO Title Ideas' : 'Imitwe 10 ya SEO'}
                  </h3>
                  <CopyButton
                    text={seo.titles.join('\n')}
                    label={isEn ? 'Copy All' : 'Koporora Yose'}
                  />
                </div>
                <ol className="space-y-2 text-sm">
                  {seo.titles.map((title, idx) => (
                    <li
                      key={`${idx}-${title}`}
                      className="flex items-center justify-between gap-3 py-1.5 border-b border-slate-800/60 last:border-b-0"
                    >
                      <span className="text-slate-200">
                        <span className="font-mono text-xs text-slate-500 mr-2">
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                        {title}
                      </span>
                      <CopyButton text={title} label={isEn ? 'Title' : 'Umutwe'} />
                    </li>
                  ))}
                </ol>
              </div>

              <div className="p-5 rounded-xl bg-[#0E1525] border border-slate-800/80 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-slate-100">
                    {isEn ? 'Description' : 'Ubusobanuro (Description)'}
                  </h3>
                  <CopyButton text={seo.description} />
                </div>
                <pre className="p-3.5 rounded-lg bg-[#070B14] border border-slate-800 text-xs text-slate-200 whitespace-pre-wrap font-sans leading-relaxed">
                  {seo.description}
                </pre>
              </div>

              <div className="grid sm:grid-cols-2 gap-5">
                <div className="p-5 rounded-xl bg-[#0E1525] border border-slate-800/80 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-slate-100">
                      {isEn ? 'Search Tags' : 'Tags zo Gushakisha'}
                    </h3>
                    <CopyButton text={seo.tags.join(', ')} label="Tags" />
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed">{seo.tags.join(' · ')}</p>
                </div>

                <div className="p-5 rounded-xl bg-[#0E1525] border border-slate-800/80 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-slate-100">Hashtags & Chapters</h3>
                    <CopyButton
                      text={`${seo.hashtags.join(' ')}\n\n${seo.chapters.join('\n')}`}
                    />
                  </div>
                  <div className="text-xs text-blue-400">{seo.hashtags.join('  ')}</div>
                  <div className="text-xs text-slate-300 space-y-1 pt-2 border-t border-slate-800/70">
                    {seo.chapters.map((ch) => (
                      <div key={ch} className="font-mono">
                        {ch}
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="grid sm:grid-cols-3 gap-4">
                <div className="p-4 rounded-xl bg-[#0E1525] border border-slate-800/80 space-y-2">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-semibold text-slate-100">
                      {isEn ? 'Pinned Comment' : 'Igitekerezo Cyomekwa'}
                    </h4>
                    <CopyButton text={seo.pinnedComment} />
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed">{seo.pinnedComment}</p>
                </div>
                <div className="p-4 rounded-xl bg-[#0E1525] border border-slate-800/80 space-y-2">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-semibold text-slate-100">Community Post</h4>
                    <CopyButton text={seo.communityPost} />
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed">{seo.communityPost}</p>
                </div>
                <div className="p-4 rounded-xl bg-[#0E1525] border border-slate-800/80 space-y-2">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-semibold text-slate-100">Shorts Caption</h4>
                    <CopyButton text={seo.shortsCaption} />
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed">{seo.shortsCaption}</p>
                </div>
              </div>

              <div className="p-5 rounded-xl bg-[#0E1525] border border-slate-800/80 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-slate-100">
                    {isEn
                      ? 'Script Outline & Next Video Ideas'
                      : 'Gahunda ya Script & Ibitekerezo Bikurikira'}
                  </h3>
                  <CopyButton text={seo.scriptOutline} label="Script" />
                </div>
                <pre className="p-3.5 rounded-lg bg-[#070B14] border border-slate-800 text-xs text-slate-200 whitespace-pre-wrap font-sans leading-relaxed">
                  {seo.scriptOutline}
                </pre>
                <div className="pt-2">
                  <div className="text-xs font-semibold text-slate-200 mb-1.5">
                    {isEn ? 'Follow-Up Video Ideas' : 'Amashusho Wakora Ubutaha'}
                  </div>
                  <ul className="list-disc pl-5 text-xs text-slate-300 space-y-1">
                    {seo.videoIdeas.map((idea) => (
                      <li key={idea}>{idea}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </AppShell>
  );
}
