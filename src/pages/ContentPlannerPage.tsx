import { useState, type FormEvent } from 'react';
import { CalendarDays, Plus, Sparkles, Trash2 } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { useWorkspace } from '../context/WorkspaceContext';
import { apiFetch } from '../lib/apiClient';
import type { ContentPlanRecord } from '../lib/firestoreStore';
import { toAiLanguageName } from '../utils/languageLogic';

export default function ContentPlannerPage() {
  const {
    contentPlan,
    addContentPlanItem,
    updateContentPlanItem,
    removeContentPlanItem,
    profile,
    aiLanguage,
  } = useWorkspace();
  const isEn = aiLanguage === 'en';

  const statuses: Array<{ value: ContentPlanRecord['status']; label: string }> = [
    { value: 'idea', label: isEn ? 'Idea' : 'Igitekerezo' },
    { value: 'research', label: isEn ? 'Research' : 'Ubushakashatsi' },
    { value: 'scriptwriting', label: isEn ? 'Scripting' : 'Kwandika Script' },
    { value: 'recording', label: isEn ? 'Recording' : 'Gufata Amashusho' },
    { value: 'editing', label: isEn ? 'Editing' : 'Gutunganya' },
    { value: 'ready_to_publish', label: isEn ? 'Ready' : 'Rirateguwe' },
    { value: 'published', label: isEn ? 'Published' : 'Ryashyizweho' },
  ];

  const [viewMode, setViewMode] = useState<'pipeline' | 'calendar'>('pipeline');
  const [statusFilter, setStatusFilter] = useState<string>('all');

  const [title, setTitle] = useState('');
  const [topic, setTopic] = useState('');
  const [format, setFormat] = useState<ContentPlanRecord['format']>('long_form');
  const [scheduledDate, setScheduledDate] = useState('2026-12-22');
  const [primaryKeyword, setPrimaryKeyword] = useState('');
  const [notes, setNotes] = useState('');

  const [generatingAi, setGeneratingAi] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleAddItem = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError(
        isEn
          ? 'Enter a video title to add to your plan.'
          : 'Andika umutwe w’ishusho ushaka kongera kuri gahunda.',
      );
      return;
    }
    setError(null);
    await addContentPlanItem({
      title: title.trim(),
      topic: topic.trim() || title.trim(),
      format,
      status: 'idea',
      scheduledDate,
      primaryKeyword: primaryKeyword.trim(),
      notes: notes.trim(),
    });
    setTitle('');
    setTopic('');
    setPrimaryKeyword('');
    setNotes('');
  };

  const handleGenerateAiPlan = async () => {
    setError(null);
    setGeneratingAi(true);
    try {
      const res = await apiFetch('/api/ai/content-plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          niche: profile?.niche || (isEn ? 'Tech & Video Creation' : 'Ikoranabuhanga & Amashusho'),
          goal: isEn
            ? 'Grow returning viewers and maintain weekly upload consistency'
            : 'Kongera abareba bagaruka no gushyiraho amashusho buri cyumweru',
          cadencePerWeek: 2,
          country: profile?.country || 'RW',
          language: toAiLanguageName(aiLanguage),
        }),
      });
      const data = (await res.json()) as {
        plan?: {
          items: Array<{
            title: string;
            topic: string;
            format: ContentPlanRecord['format'];
            primaryKeyword: string;
            notes: string;
          }>;
        };
        error?: string;
      };
      if (!res.ok || !data.plan?.items) {
        setError(
          data.error ||
            (isEn ? 'Could not generate AI content plan.' : 'Ntibyashobotse gukora gahunda ya AI.'),
        );
        return;
      }
      const baseDate = new Date();
      for (let i = 0; i < data.plan.items.length; i++) {
        const item = data.plan.items[i];
        const dt = new Date(baseDate.getTime() + (i + 2) * 3 * 24 * 60 * 60 * 1000);
        await addContentPlanItem({
          title: item.title,
          topic: item.topic,
          format: item.format,
          status: 'idea',
          scheduledDate: dt.toISOString().slice(0, 10),
          primaryKeyword: item.primaryKeyword,
          notes: item.notes,
        });
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isEn
            ? 'AI planning failed.'
            : 'Gukora gahunda ya AI byanze.',
      );
    } finally {
      setGeneratingAi(false);
    }
  };

  const visibleItems =
    statusFilter === 'all'
      ? contentPlan
      : contentPlan.filter((item) => item.status === statusFilter);

  return (
    <AppShell
      title={isEn ? 'Content Planner & Calendar' : 'Gahunda y’Ibikorwa & Kalendari'}
      subtitle={
        isEn
          ? 'Manage video ideas, scripts, production stages, and publishing dates.'
          : 'Cunga ibitekerezo by’amashusho, scripts, imirimo yo gutunganya, n’iminsi yo gushyiraho.'
      }
      action={
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 p-1 rounded-lg bg-[#0E1525] border border-slate-800">
            <button
              type="button"
              onClick={() => setViewMode('pipeline')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium ${
                viewMode === 'pipeline' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {isEn ? 'Pipeline' : 'Urutonde'}
            </button>
            <button
              type="button"
              onClick={() => setViewMode('calendar')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium ${
                viewMode === 'calendar' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {isEn ? 'Calendar' : 'Kalendari'}
            </button>
          </div>
          <button
            type="button"
            onClick={() => void handleGenerateAiPlan()}
            disabled={generatingAi}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-xs font-medium text-white whitespace-nowrap"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>
              {generatingAi
                ? isEn
                  ? 'Generating...'
                  : 'Birakorwa...'
                : isEn
                  ? 'AI Plan'
                  : 'Gahunda ya AI'}
            </span>
          </button>
        </div>
      }
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form
          onSubmit={handleAddItem}
          className="lg:col-span-4 p-5 rounded-xl bg-[#0E1525] border border-slate-800/80 space-y-3.5 h-fit"
        >
          <h2 className="text-base font-semibold text-slate-100">
            {isEn ? 'Add Video to Schedule' : 'Ongeramo Ishusho Muri Gahunda'}
          </h2>

          <div>
            <label htmlFor="cp-title" className="block text-xs font-medium text-slate-300 mb-1">
              {isEn ? 'Video Title *' : 'Umutwe w’Ishusho *'}
            </label>
            <input
              id="cp-title"
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={
                isEn
                  ? 'e.g. How to build a compact YouTube studio'
                  : 'Urugero: Uko watunganya sitidiyo ntoya'
              }
              className="w-full px-3 py-2 rounded-lg bg-[#070B14] border border-slate-700 text-sm text-slate-100 focus:outline-none focus:border-blue-500"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="cp-format" className="block text-xs font-medium text-slate-300 mb-1">
                {isEn ? 'Format' : 'Ubwoko'}
              </label>
              <select
                id="cp-format"
                value={format}
                onChange={(e) => setFormat(e.target.value as ContentPlanRecord['format'])}
                className="w-full px-3 py-2 rounded-lg bg-[#070B14] border border-slate-700 text-sm text-slate-100"
              >
                <option value="long_form">{isEn ? 'Long-form' : 'Ishusho Ndende'}</option>
                <option value="shorts">Shorts</option>
                <option value="live">Livestream</option>
                <option value="community">Community Post</option>
              </select>
            </div>
            <div>
              <label htmlFor="cp-date" className="block text-xs font-medium text-slate-300 mb-1">
                {isEn ? 'Target Date' : 'Itariki'}
              </label>
              <input
                id="cp-date"
                type="date"
                value={scheduledDate}
                onChange={(e) => setScheduledDate(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#070B14] border border-slate-700 text-sm text-slate-100"
              />
            </div>
          </div>

          <div>
            <label htmlFor="cp-kw" className="block text-xs font-medium text-slate-300 mb-1">
              {isEn ? 'Primary Keyword' : 'Ijambo ry’Ingenzi (Keyword)'}
            </label>
            <input
              id="cp-kw"
              type="text"
              value={primaryKeyword}
              onChange={(e) => setPrimaryKeyword(e.target.value)}
              placeholder={isEn ? 'youtube studio setup' : 'sitidiyo ya youtube'}
              className="w-full px-3 py-2 rounded-lg bg-[#070B14] border border-slate-700 text-sm text-slate-100"
            />
          </div>

          <div>
            <label htmlFor="cp-notes" className="block text-xs font-medium text-slate-300 mb-1">
              {isEn ? 'Production Notes' : 'Inyandiko z’Ubujyanama'}
            </label>
            <textarea
              id="cp-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={
                isEn ? 'Props, shots, or B-roll needed...' : 'Ibikenewe mu gufata amashusho...'
              }
              className="w-full px-3 py-2 rounded-lg bg-[#070B14] border border-slate-700 text-sm text-slate-100"
            />
          </div>

          {error && (
            <p role="alert" className="text-xs text-red-300">
              {error}
            </p>
          )}

          <button
            type="submit"
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-blue-600 hover:bg-blue-500 text-sm font-medium text-white"
          >
            <Plus className="w-4 h-4" />
            <span>{isEn ? 'Add to Content Plan' : 'Ongeramo Muri Gahunda'}</span>
          </button>
        </form>

        <div className="lg:col-span-8 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[#0E1525] border border-slate-800">
              <button
                type="button"
                onClick={() => setStatusFilter('all')}
                className={`px-2.5 py-1 rounded-md text-xs font-medium ${
                  statusFilter === 'all' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {isEn ? 'All' : 'Byose'} ({contentPlan.length})
              </button>
              {statuses.map((st) => {
                const count = contentPlan.filter((p) => p.status === st.value).length;
                return (
                  <button
                    key={st.value}
                    type="button"
                    onClick={() => setStatusFilter(st.value)}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium whitespace-nowrap ${
                      statusFilter === st.value
                        ? 'bg-blue-600 text-white'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {st.label} ({count})
                  </button>
                );
              })}
            </div>
          </div>

          {visibleItems.length === 0 ? (
            <div className="p-8 rounded-xl bg-[#0E1525] border border-slate-800/80 text-center space-y-2">
              <CalendarDays className="w-7 h-7 text-slate-500 mx-auto" />
              <div className="text-sm font-medium text-slate-200">
                {isEn ? 'No items in this stage' : 'Nta gikorwa kiri muri iki cyiciro'}
              </div>
              <p className="text-xs text-slate-400">
                {isEn
                  ? 'Add a video on the left or click "AI Plan".'
                  : 'Ongeramo ishusho ibumoso cyangwa ukande "Gahunda ya AI".'}
              </p>
            </div>
          ) : viewMode === 'calendar' ? (
            <div className="grid sm:grid-cols-2 gap-4">
              {[...visibleItems]
                .sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate))
                .map((item) => (
                  <div
                    key={item.id}
                    className="p-4 rounded-xl bg-[#0E1525] border border-slate-800/80 space-y-2"
                  >
                    <div className="flex items-center justify-between text-xs text-slate-400">
                      <span className="font-mono tabular-nums text-blue-400">
                        {item.scheduledDate || (isEn ? 'Unscheduled' : 'Nta tariki')}
                      </span>
                      <span className="capitalize">{item.format.replace('_', ' ')}</span>
                    </div>
                    <div className="text-sm font-semibold text-slate-100">{item.title}</div>
                    <div className="flex items-center justify-between pt-2">
                      <select
                        aria-label={`${isEn ? 'Stage for' : 'Icyiciro cya'} ${item.title}`}
                        value={item.status}
                        onChange={(e) =>
                          void updateContentPlanItem(item.id, {
                            status: e.target.value as ContentPlanRecord['status'],
                          })
                        }
                        className="px-2.5 py-1 rounded bg-[#070B14] border border-slate-700 text-xs text-slate-200"
                      >
                        {statuses.map((st) => (
                          <option key={st.value} value={st.value}>
                            {st.label}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => void removeContentPlanItem(item.id)}
                        aria-label={`${isEn ? 'Delete' : 'Siba'} ${item.title}`}
                        className="p-1 text-slate-400 hover:text-red-400"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
            </div>
          ) : (
            <div className="divide-y divide-slate-800/80 rounded-xl bg-[#0E1525] border border-slate-800/80">
              {visibleItems.map((item) => (
                <div
                  key={item.id}
                  className="p-4 flex flex-wrap items-center justify-between gap-4 hover:bg-slate-800/20"
                >
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-semibold text-slate-100">{item.title}</div>
                    <div className="text-xs text-slate-400 mt-1 flex flex-wrap items-center gap-2">
                      <span className="capitalize">{item.format.replace('_', ' ')}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">{item.scheduledDate}</span>
                      {item.primaryKeyword && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>
                            {isEn ? 'Keyword:' : 'Ijambo:'} {item.primaryKeyword}
                          </span>
                        </>
                      )}
                    </div>
                    {item.notes && <p className="text-xs text-slate-400 mt-1.5">{item.notes}</p>}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <select
                      aria-label={`${isEn ? 'Stage for' : 'Icyiciro cya'} ${item.title}`}
                      value={item.status}
                      onChange={(e) =>
                        void updateContentPlanItem(item.id, {
                          status: e.target.value as ContentPlanRecord['status'],
                        })
                      }
                      className="px-2.5 py-1.5 rounded-md bg-[#070B14] border border-slate-700 text-xs text-slate-200"
                    >
                      {statuses.map((st) => (
                        <option key={st.value} value={st.value}>
                          {st.label}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => void removeContentPlanItem(item.id)}
                      aria-label={`${isEn ? 'Delete' : 'Siba'} ${item.title}`}
                      className="p-1.5 text-slate-400 hover:text-red-400 rounded-md"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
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
