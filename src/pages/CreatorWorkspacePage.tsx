import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Check, ChevronRight, Clapperboard, Plus, Save, Trash2, WandSparkles } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { useWorkspace } from '../context/WorkspaceContext';
import { apiFetch } from '../lib/apiClient';

type Stage = 'idea' | 'script' | 'seo' | 'thumbnail' | 'publish' | 'published';
type Checklist = { scriptFinal: boolean; thumbnailReady: boolean; titleReady: boolean; descriptionReady: boolean; tagsReady: boolean; endScreen: boolean; cards: boolean; scheduled: boolean };
type Project = {
  id: string; title: string; idea: string; format: string; stage: Stage;
  script: string; seoTitle: string; description: string; tags: string;
  thumbnailBrief: string; publishDate: string; checklist: Checklist;
  createdAt?: string; updatedAt?: string;
};
const emptyChecklist: Checklist = { scriptFinal: false, thumbnailReady: false, titleReady: false, descriptionReady: false, tagsReady: false, endScreen: false, cards: false, scheduled: false };
const stages: Stage[] = ['idea', 'script', 'seo', 'thumbnail', 'publish', 'published'];
const stageLabels: Record<Stage, [string, string]> = {
  idea: ['Idea', 'Igitekerezo'], script: ['Script', 'Inyandiko'], seo: ['SEO', 'SEO'],
  thumbnail: ['Thumbnail', 'Thumbnail'], publish: ['Publish', 'Gushyira hanze'], published: ['Published', 'Yasohotse'],
};
const checklistLabels: Array<[keyof Checklist, string, string]> = [
  ['scriptFinal', 'Script finalized', 'Inyandiko yarangiye'],
  ['thumbnailReady', 'Thumbnail ready', 'Thumbnail yiteguye'],
  ['titleReady', 'Title optimized', 'Umutwe wanonosowe'],
  ['descriptionReady', 'Description added', 'Ibisobanuro byuzuye'],
  ['tagsReady', 'Tags and hashtags added', 'Tags na hashtags byuzuye'],
  ['endScreen', 'End screen checked', 'End screen yagenzuwe'],
  ['cards', 'Cards and links checked', 'Cards na links byagenzuwe'],
  ['scheduled', 'Video scheduled', 'Video yashyizwe kuri gahunda'],
];
async function readProjects(): Promise<Project[]> {
  const response = await apiFetch('/api/workspace/creator_projects?limit=100');
  const data = await response.json() as { records?: Project[]; error?: string };
  if (!response.ok) throw new Error(data.error || 'Could not load your video projects.');
  return data.records || [];
}
export default function CreatorWorkspacePage() {
  const { aiLanguage } = useWorkspace();
  const isEn = aiLanguage === 'en';
  const [projects, setProjects] = useState<Project[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [newTitle, setNewTitle] = useState('');
  const [newIdea, setNewIdea] = useState('');
  const [generatingAction, setGeneratingAction] = useState('');
  const selected = projects.find((project) => project.id === selectedId) || null;
  const completed = selected ? Object.values(selected.checklist).filter(Boolean).length : 0;
  const progress = selected ? Math.round((completed / checklistLabels.length) * 100) : 0;

  const refresh = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const records = await readProjects();
      setProjects(records);
      setSelectedId((current) => records.some((item) => item.id === current) ? current : records[0]?.id || '');
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not load projects.'); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void refresh(); }, [refresh]);

  const createProject = async (event: FormEvent) => {
    event.preventDefault();
    if (!newTitle.trim()) return;
    setSaving(true); setError('');
    const id = `video_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const payload: Omit<Project, 'createdAt' | 'updatedAt'> = {
      id, title: newTitle.trim(), idea: newIdea.trim(), format: 'long_form', stage: 'idea',
      script: '', seoTitle: '', description: '', tags: '', thumbnailBrief: '', publishDate: '', checklist: { ...emptyChecklist },
    };
    try {
      const response = await apiFetch('/api/workspace/creator_projects', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
      const data = await response.json() as { record?: Project; error?: string };
      if (!response.ok || !data.record) throw new Error(data.error || 'Could not create project.');
      setProjects((items) => [data.record!, ...items]); setSelectedId(id); setNewTitle(''); setNewIdea('');
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not create project.'); }
    finally { setSaving(false); }
  };

  const updateSelected = (patch: Partial<Project>) => {
    if (!selected) return;
    setProjects((items) => items.map((item) => item.id === selected.id ? { ...item, ...patch } : item));
  };
  const saveSelected = async () => {
    if (!selected) return;
    setSaving(true); setError('');
    try {
      const response = await apiFetch(`/api/workspace/creator_projects/${encodeURIComponent(selected.id)}`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: selected.title, idea: selected.idea, format: selected.format, stage: selected.stage, script: selected.script, seoTitle: selected.seoTitle, description: selected.description, tags: selected.tags, thumbnailBrief: selected.thumbnailBrief, publishDate: selected.publishDate, checklist: selected.checklist }),
      });
      const data = await response.json() as { error?: string };
      if (!response.ok) throw new Error(data.error || 'Could not save project.');
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not save project.'); }
    finally { setSaving(false); }
  };
  const generateStage = async (action: 'idea' | 'script' | 'seo' | 'thumbnail') => {
    if (!selected || generatingAction) return;
    setGeneratingAction(action); setError('');
    try {
      const response = await apiFetch('/api/creator/workspace/generate', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, title: selected.title, idea: selected.idea, format: selected.format, script: selected.script, seoTitle: selected.seoTitle, description: selected.description, tags: selected.tags, thumbnailBrief: selected.thumbnailBrief, language: isEn ? 'English' : 'Kinyarwanda', provider: 'auto' }),
      });
      const data = await response.json() as { result?: Record<string, unknown>; error?: string };
      if (!response.ok || !data.result) throw new Error(data.error || 'AI generation failed.');
      const result = data.result;
      const patch: Partial<Project> = action === 'idea'
        ? { title: String(result.title || selected.title), idea: [String(result.idea || ''), String(result.hook || ''), ...(Array.isArray(result.outline) ? result.outline.map(String) : []), String(result.audience || '')].filter(Boolean).join('\n\n') }
        : action === 'script' ? { script: String(result.script || '') }
        : action === 'seo' ? { seoTitle: String(result.seoTitle || ''), description: String(result.description || ''), tags: Array.isArray(result.tags) ? result.tags.map(String).join(', ') : '' }
        : { thumbnailBrief: [String(result.thumbnailBrief || ''), String(result.textOverlay || ''), String(result.composition || ''), String(result.visualPrompt || '')].filter(Boolean).join('\n\n') };
      const updated = { ...selected, ...patch };
      setProjects((items) => items.map((item) => item.id === selected.id ? updated : item));
      const saveResponse = await apiFetch('/api/workspace/creator_projects/' + encodeURIComponent(selected.id), {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: updated.title, idea: updated.idea, format: updated.format, stage: updated.stage, script: updated.script, seoTitle: updated.seoTitle, description: updated.description, tags: updated.tags, thumbnailBrief: updated.thumbnailBrief, publishDate: updated.publishDate, checklist: updated.checklist }),
      });
      if (!saveResponse.ok) throw new Error('AI content was generated but could not be saved. Please press Save.');
    } catch (e) { setError(e instanceof Error ? e.message : 'AI generation failed.'); }
    finally { setGeneratingAction(''); }
  };

  const deleteSelected = async () => {
    if (!selected || !window.confirm(isEn ? 'Delete this video project?' : 'Urasiba gusiba uyu mushinga wa video?')) return;
    setSaving(true);
    try {
      const response = await apiFetch(`/api/workspace/creator_projects/${encodeURIComponent(selected.id)}`, { method: 'DELETE' });
      if (!response.ok) { const data = await response.json() as { error?: string }; throw new Error(data.error || 'Could not delete project.'); }
      setProjects((items) => items.filter((item) => item.id !== selected.id)); setSelectedId('');
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not delete project.'); }
    finally { setSaving(false); }
  };

  const stageText = (stage: Stage) => stageLabels[stage][isEn ? 0 : 1];
  const projectCount = useMemo(() => projects.length, [projects.length]);

  return (
    <AppShell title={isEn ? 'Creator Workspace' : 'Aho Utegura Video'} subtitle={isEn ? 'One workspace for every video, from the first idea to publishing.' : 'Ahantu hamwe ukurikirana video kuva ku gitekerezo kugeza uyishyize hanze.'}>
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <aside className="xl:col-span-4 space-y-4">
          <form onSubmit={createProject} className="rounded-xl border border-slate-800 bg-[#0E1525] p-4 space-y-3">
            <div className="flex items-center gap-2"><Plus className="h-5 w-5 text-white" /><h2 className="font-semibold">{isEn ? 'New video project' : 'Tegura video nshya'}</h2></div>
            <input value={newTitle} onChange={(e) => setNewTitle(e.target.value)} required placeholder={isEn ? 'Video title or working name' : 'Umutwe wa video'} className="w-full rounded-lg border border-slate-700 bg-[#070B14] px-3 py-2.5 text-sm text-white" />
            <textarea value={newIdea} onChange={(e) => setNewIdea(e.target.value)} rows={3} placeholder={isEn ? 'What is this video about?' : 'Iyi video izaba ivuga ku ki?'} className="w-full rounded-lg border border-slate-700 bg-[#070B14] px-3 py-2.5 text-sm text-white" />
            <button disabled={saving || !newTitle.trim()} className="w-full rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{isEn ? 'Create project' : 'Bika umushinga mushya'}</button>
          </form>
          <div className="rounded-xl border border-slate-800 bg-[#0E1525] p-4">
            <div className="mb-3 flex items-center justify-between"><h2 className="font-semibold">{isEn ? 'Your videos' : 'Video zawe'}</h2><span className="text-xs text-slate-400">{projectCount}</span></div>
            {loading ? <p className="text-sm text-slate-400">{isEn ? 'Loading...' : 'Birimo gufunguka...'}</p> : projects.length === 0 ? <p className="text-sm text-slate-400">{isEn ? 'No projects yet. Create your first video project above.' : 'Nta mushinga urahari. Tangirira hejuru.'}</p> : <div className="space-y-2">{projects.map((project) => <button key={project.id} onClick={() => setSelectedId(project.id)} className={`w-full rounded-lg border p-3 text-left transition ${selectedId === project.id ? 'border-blue-500 bg-blue-500/10' : 'border-slate-800 bg-[#070B14] hover:border-slate-600'}`}><div className="truncate text-sm font-semibold text-slate-100">{project.title}</div><div className="mt-1 flex items-center justify-between gap-2"><span className="text-xs text-slate-400">{stageText(project.stage)}</span><ChevronRight className="h-4 w-4 text-slate-500" /></div></button>)}</div>}
          </div>
        </aside>

        <section className="xl:col-span-8 min-w-0">
          {!selected ? <div className="flex min-h-72 flex-col items-center justify-center rounded-xl border border-dashed border-slate-700 bg-[#0E1525] p-8 text-center"><Clapperboard className="mb-3 h-10 w-10 text-slate-500" /><h2 className="font-semibold">{isEn ? 'Your video journey starts here' : 'Urugendo rwa video rutangirira hano'}</h2><p className="mt-2 max-w-md text-sm text-slate-400">{isEn ? 'Create a project to keep its idea, script, SEO, thumbnail brief and publishing checklist together.' : 'Kora umushinga ubike igitekerezo, inyandiko, SEO, thumbnail na checklist ahantu hamwe.'}</p></div> : <div className="space-y-4">
            <div className="rounded-xl border border-slate-800 bg-[#0E1525] p-4 sm:p-5">
              <div className="flex flex-wrap items-start justify-between gap-3"><div className="min-w-0 flex-1"><input value={selected.title} onChange={(e) => updateSelected({ title: e.target.value })} className="w-full bg-transparent text-xl font-semibold text-white outline-none" aria-label={isEn ? 'Video title' : 'Umutwe wa video'} /><p className="mt-1 text-xs text-slate-400">{isEn ? 'Video production journey' : 'Intambwe zo gutegura video'}</p></div><div className="flex gap-2"><button onClick={() => void saveSelected()} disabled={saving} className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"><Save className="h-4 w-4" />{saving ? (isEn ? 'Saving' : 'Birabikwa') : (isEn ? 'Save' : 'Bika')}</button><button onClick={() => void deleteSelected()} disabled={saving} aria-label={isEn ? 'Delete project' : 'Siba umushinga'} className="rounded-lg border border-red-500/30 p-2 text-red-300"><Trash2 className="h-4 w-4" /></button></div></div>
              <div className="mt-5 grid grid-cols-3 gap-2 sm:grid-cols-6">{stages.map((stage, index) => <button key={stage} onClick={() => updateSelected({ stage })} className={`rounded-lg border px-2 py-2 text-center text-xs ${selected.stage === stage ? 'border-blue-500 bg-blue-500/15 text-blue-200' : stages.indexOf(selected.stage) > index ? 'border-emerald-500/30 bg-emerald-500/5 text-emerald-200' : 'border-slate-700 text-slate-400'}`}><span className="block font-semibold">{index + 1}</span><span>{stageText(stage)}</span></button>)}</div>
              <div className="mt-4"><div className="mb-1 flex justify-between text-xs text-slate-400"><span>{isEn ? 'Publishing readiness' : 'Imyiteguro yo gushyira hanze'}</span><span>{progress}%</span></div><div className="h-2 overflow-hidden rounded-full bg-slate-800"><div className="h-full rounded-full bg-blue-500 transition-all" style={{ width: `${progress}%` }} /></div></div>
            </div>

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <div className="rounded-xl border border-slate-800 bg-[#0E1525] p-4 space-y-3"><div className="flex items-center justify-between gap-2"><h3 className="font-semibold">{isEn ? '1. Video idea' : '1. Igitekerezo cya video'}</h3><button type="button" onClick={() => void generateStage('idea')} disabled={!!generatingAction} className="inline-flex items-center gap-1.5 rounded-lg border border-blue-500/40 px-2.5 py-1.5 text-xs text-blue-200 disabled:opacity-50"><WandSparkles className="h-3.5 w-3.5" />{generatingAction === 'idea' ? (isEn ? 'Creating...' : 'Birakorwa...') : (isEn ? 'Generate' : 'Kora na AI')}</button></div><textarea rows={5} value={selected.idea} onChange={(e) => updateSelected({ idea: e.target.value })} placeholder={isEn ? 'Audience problem, promise and key points...' : 'Ikibazo cy’abareba, icyo ubizeza n’ingingo z’ingenzi...'} className="w-full rounded-lg border border-slate-700 bg-[#070B14] p-3 text-sm text-white" /><select value={selected.format} onChange={(e) => updateSelected({ format: e.target.value })} className="w-full rounded-lg border border-slate-700 bg-[#070B14] p-2.5 text-sm text-white"><option value="long_form">Long-form</option><option value="shorts">Shorts</option><option value="live">Live</option></select></div>
              <div className="rounded-xl border border-slate-800 bg-[#0E1525] p-4 space-y-3"><div className="flex items-center justify-between gap-2"><h3 className="font-semibold">{isEn ? '2. Script' : '2. Inyandiko yo kuvuga'}</h3><button type="button" onClick={() => void generateStage('script')} disabled={!!generatingAction} className="inline-flex items-center gap-1.5 rounded-lg border border-blue-500/40 px-2.5 py-1.5 text-xs text-blue-200 disabled:opacity-50"><WandSparkles className="h-3.5 w-3.5" />{generatingAction === 'script' ? (isEn ? 'Writing...' : 'Irimo kwandika...') : (isEn ? 'Generate' : 'Kora na AI')}</button></div><textarea rows={8} value={selected.script} onChange={(e) => updateSelected({ script: e.target.value })} placeholder={isEn ? 'Hook, intro, main points, examples and CTA...' : 'Intangiriro ikurura, ibisobanuro, ingero n’ubutumire bwo gukurikira...'} className="w-full rounded-lg border border-slate-700 bg-[#070B14] p-3 text-sm text-white" /></div>
              <div className="rounded-xl border border-slate-800 bg-[#0E1525] p-4 space-y-3"><div className="flex items-center justify-between gap-2"><h3 className="font-semibold">{isEn ? '3. SEO package' : '3. SEO ya video'}</h3><button type="button" onClick={() => void generateStage('seo')} disabled={!!generatingAction} className="inline-flex items-center gap-1.5 rounded-lg border border-blue-500/40 px-2.5 py-1.5 text-xs text-blue-200 disabled:opacity-50"><WandSparkles className="h-3.5 w-3.5" />{generatingAction === 'seo' ? (isEn ? 'Optimizing...' : 'Irimo kunonosora...') : (isEn ? 'Generate' : 'Kora na AI')}</button></div><input value={selected.seoTitle} onChange={(e) => updateSelected({ seoTitle: e.target.value })} placeholder={isEn ? 'Search-friendly title' : 'Umutwe worohereza gushakisha'} className="w-full rounded-lg border border-slate-700 bg-[#070B14] p-2.5 text-sm text-white" /><textarea rows={4} value={selected.description} onChange={(e) => updateSelected({ description: e.target.value })} placeholder={isEn ? 'Video description...' : 'Ibisobanuro bya video...'} className="w-full rounded-lg border border-slate-700 bg-[#070B14] p-3 text-sm text-white" /><textarea rows={2} value={selected.tags} onChange={(e) => updateSelected({ tags: e.target.value })} placeholder={isEn ? 'Tags, separated by commas' : 'Tags zitandukanyijwe na koma'} className="w-full rounded-lg border border-slate-700 bg-[#070B14] p-3 text-sm text-white" /></div>
              <div className="rounded-xl border border-slate-800 bg-[#0E1525] p-4 space-y-3"><div className="flex items-center justify-between gap-2"><h3 className="font-semibold">{isEn ? '4. Thumbnail brief' : '4. Igishushanyo cya Thumbnail'}</h3><button type="button" onClick={() => void generateStage('thumbnail')} disabled={!!generatingAction} className="inline-flex items-center gap-1.5 rounded-lg border border-blue-500/40 px-2.5 py-1.5 text-xs text-blue-200 disabled:opacity-50"><WandSparkles className="h-3.5 w-3.5" />{generatingAction === 'thumbnail' ? (isEn ? 'Designing...' : 'Irimo gutegura...') : (isEn ? 'Generate' : 'Kora na AI')}</button></div><textarea rows={7} value={selected.thumbnailBrief} onChange={(e) => updateSelected({ thumbnailBrief: e.target.value })} placeholder={isEn ? 'Main subject, emotion, background, contrast and short text...' : 'Ikintu nyamukuru, amarangamutima, background, amabara n’amagambo make...'} className="w-full rounded-lg border border-slate-700 bg-[#070B14] p-3 text-sm text-white" /></div>
            </div>

            <div className="rounded-xl border border-slate-800 bg-[#0E1525] p-4 sm:p-5 space-y-4"><div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-semibold">{isEn ? '5. Publishing checklist' : '5. Igenzura mbere yo gushyira hanze'}</h3><span className="text-xs text-slate-400">{completed}/{checklistLabels.length}</span></div><div className="grid grid-cols-1 gap-2 sm:grid-cols-2">{checklistLabels.map(([key, en, rw]) => <label key={key} className="flex cursor-pointer items-center gap-3 rounded-lg border border-slate-800 bg-[#070B14] p-3 text-sm text-slate-200"><input type="checkbox" checked={selected.checklist[key]} onChange={(e) => updateSelected({ checklist: { ...selected.checklist, [key]: e.target.checked } })} className="h-4 w-4 accent-blue-500" /><span className={selected.checklist[key] ? 'text-slate-500 line-through' : ''}>{isEn ? en : rw}</span>{selected.checklist[key] && <Check className="ml-auto h-4 w-4 text-emerald-400" />}</label>)}</div><div className="grid grid-cols-1 gap-3 sm:grid-cols-2"><label className="text-xs text-slate-400">{isEn ? 'Planned publish date' : 'Itariki uteganya gusohoreraho'}<input type="datetime-local" value={selected.publishDate} onChange={(e) => updateSelected({ publishDate: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-700 bg-[#070B14] p-2.5 text-sm text-white" /></label><label className="text-xs text-slate-400">{isEn ? 'Current stage' : 'Intambwe igezeho'}<select value={selected.stage} onChange={(e) => updateSelected({ stage: e.target.value as Stage })} className="mt-1 w-full rounded-lg border border-slate-700 bg-[#070B14] p-2.5 text-sm text-white">{stages.map((stage) => <option key={stage} value={stage}>{stageText(stage)}</option>)}</select></label></div></div>
          </div>}
          {error && <p role="alert" className="mt-3 rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-200">{error}</p>}
        </section>
      </div>
    </AppShell>
  );
}
