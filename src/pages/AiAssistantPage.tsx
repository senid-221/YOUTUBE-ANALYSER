import { useEffect, useState, type FormEvent } from 'react';
import { Bot, Send, Sparkles } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { useWorkspace } from '../context/WorkspaceContext';
import { apiFetch } from '../lib/apiClient';
import { toAiLanguageName } from '../utils/languageLogic';

interface ResearchSkill {
  id: string;
  name: string;
  category: string;
  description: string;
  requires: 'channel' | 'topic' | 'video' | 'channel_or_topic';
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
}

const STARTER_PROMPTS_RW = [
  'Sesengura imiterere ya shene yanjye maze ungire inama y’ubwoko 3 bw’amashusho nakora ukwezi gutaha.',
  'Nakwirinda nte guhagarikirwa monetization kubera Reused Content?',
  'Nkore nte intangiriro y’amasegonda 60 ikurura abareba bagakomeza kureba ishusho?',
  'Content ID Claim na Copyright Strike bitandukaniye he?',
];

const STARTER_PROMPTS_EN = [
  'Audit my channel positioning and suggest 3 high-retention video formats for next month.',
  'How do I prevent YouTube Partner Program reused-content rejection?',
  'Help me write a 60-second intro hook that holds early viewer retention.',
  'What is the exact difference between a Content ID claim and a copyright strike?',
];

export default function AiAssistantPage() {
  const { activeChannel, profile, aiLanguage } = useWorkspace();
  const isEn = aiLanguage === 'en';

  const getWelcomeText = (en: boolean) => {
    if (en) {
      return activeChannel
        ? `Hello! I am CreatorPilot AI Strategist for ${activeChannel.title} (${activeChannel.handle}). Ask me anything about channel growth, CTR, SEO, copyright education, or your next upload plan.`
        : `Hello! I am CreatorPilot AI Strategist. Connect a YouTube channel or ask any question about channel growth, SEO, copyright, or reused-content safety.`;
    }
    return activeChannel
      ? `Muraho! Ndi Umufasha wa CreatorPilot AI ushinzwe shene ${activeChannel.title} (${activeChannel.handle}). Mbaza ikibazo cyose kijyanye no kuzamura shene, CTR, SEO, copyright, cyangwa gahunda y’amashusho.`
      : `Muraho! Ndi Umufasha wa CreatorPilot AI. Huza shene yawe muri Shene Zanjye cyangwa umbaze ikibazo cyose kuri YouTube, SEO, copyright, cyangwa Reused Content.`;
  };

  const [messages, setMessages] = useState<ChatMessage[]>(() => [
    {
      id: 'welcome',
      role: 'assistant',
      content: getWelcomeText(isEn),
    },
  ]);
  const [input, setInput] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [researchSkills, setResearchSkills] = useState<ResearchSkill[]>([]);
  const [selectedSkill, setSelectedSkill] = useState('trend-report');
  const [researchTarget, setResearchTarget] = useState(activeChannel?.handle || activeChannel?.id || '');
  const [researchTranscript, setResearchTranscript] = useState('');
  const [runningResearch, setRunningResearch] = useState(false);
  const [aiProvider, setAiProvider] = useState<'auto' | 'openai' | 'gemini'>('auto');

  useEffect(() => {
    let cancelled = false;
    void apiFetch('/api/ai/research-skills')
      .then((response) => response.json())
      .then((data: { skills?: ResearchSkill[] }) => {
        if (!cancelled && data.skills) setResearchSkills(data.skills);
      })
      .catch(() => {
        if (!cancelled) setError(isEn ? 'Research Skills could not be loaded.' : 'Research Skills ntizashoboye gufunguka.');
      });
    return () => { cancelled = true; };
  }, [isEn]);

  useEffect(() => {
    if (activeChannel && !researchTarget) setResearchTarget(activeChannel.handle || activeChannel.id);
  }, [activeChannel?.id]);

  useEffect(() => {
    setMessages((prev) =>
      prev.map((m) => (m.id === 'welcome' ? { ...m, content: getWelcomeText(isEn) } : m)),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isEn, activeChannel?.id]);

  const sendMessage = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || streaming) return;

    setError(null);
    const userMsg: ChatMessage = { id: `u_${Date.now()}`, role: 'user', content: trimmed };
    const assistantId = `a_${Date.now()}`;
    const historyPayload = messages
      .filter((m) => m.id !== 'welcome')
      .map((m) => ({ role: m.role, content: m.content }));

    setMessages((prev) => [...prev, userMsg, { id: assistantId, role: 'assistant', content: '' }]);
    setInput('');
    setStreaming(true);

    try {
      const channelContext = activeChannel
        ? `Channel: ${activeChannel.title} (${activeChannel.handle}), Subscribers: ${activeChannel.subscriberCount}, Total Views: ${activeChannel.viewCount}, Videos: ${activeChannel.videoCount}, Avg CTR: ${activeChannel.avgCtr}%, Avg Retention: ${activeChannel.avgRetention}%, Creator Niche: ${profile?.niche || 'General'}, Country: ${profile?.country || 'RW'}`
        : `Creator Niche: ${profile?.niche || 'General'}, Country: ${profile?.country || 'RW'} (No channel connected)`;

      const resp = await apiFetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: trimmed,
          history: historyPayload,
          channelContext,
          language: toAiLanguageName(aiLanguage),
          provider: aiProvider,
        }),
      });

      if (!resp.ok || !resp.body) {
        const errData = (await resp.json().catch(() => ({}))) as { error?: string };
        throw new Error(
          errData.error ||
            (isEn ? 'AI Assistant failed to respond.' : 'Umufasha wa AI yananiwe gusubiza.'),
        );
      }

      const reader = resp.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';

        for (const line of lines) {
          if (!line.startsWith('data: ')) continue;
          const raw = line.slice(6).trim();
          if (!raw) continue;
          try {
            const evt = JSON.parse(raw) as { type: string; text?: string; error?: string };
            if (evt.type === 'delta' && evt.text) {
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === assistantId ? { ...m, content: m.content + evt.text } : m,
                ),
              );
            } else if (evt.type === 'error') {
              setError(
                evt.error ||
                  (isEn ? 'An error occurred while responding.' : 'Habaye ikibazo mu gusubiza.'),
              );
            }
          } catch {
            // Ignore partial JSON chunk
          }
        }
      }
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : isEn
            ? 'Could not reach AI Assistant.'
            : 'Ntibyashobotse kuvugana n’Umufasha wa AI.';
      setError(msg);
      setMessages((prev) => prev.filter((m) => m.id !== assistantId || m.content.length > 0));
    } finally {
      setStreaming(false);
    }
  };

  const handleRunResearch = async () => {
    const skill = researchSkills.find((item) => item.id === selectedSkill);
    const target = researchTarget.trim();
    if (!skill || !target || runningResearch) return;
    setError(null);
    setRunningResearch(true);
    try {
      const looksLikeChannel = /^(UC[A-Za-z0-9_-]{20,}|@|https?:\/\/(www\.)?youtube\.com\/(channel|@|c|user))/i.test(target);
      const payload: Record<string, string> = {
        skillId: skill.id,
        language: toAiLanguageName(aiLanguage),
        provider: aiProvider,
      };
      if (skill.requires === 'channel' || (skill.requires === 'channel_or_topic' && looksLikeChannel)) payload.channel = target;
      else if (skill.requires === 'video') payload.videoUrl = target;
      else payload.topic = target;
      if (skill.id === 'script-breakdown' && researchTranscript.trim()) payload.transcript = researchTranscript.trim();
      const response = await apiFetch('/api/ai/research-skills/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await response.json() as {
        report?: {
          title: string; executiveSummary: string;
          findings: Array<{ heading: string; detail: string; evidence: string[]; confidence: string }>;
          opportunities: string[];
          actionPlan: Array<{ priority: string; action: string; reason: string }>;
          limitations: string[];
        };
        source?: { videoCount: number; commentCount: number };
        error?: string;
      };
      if (!response.ok || !data.report) throw new Error(data.error || (isEn ? 'Research failed.' : 'Ubushakashatsi bwanze.'));
      const report = data.report;
      const lines = [
        `## ${report.title}`,
        report.executiveSummary,
        '',
        isEn ? 'FINDINGS' : 'IBYAVUYE MU BUSHAKASHATSI',
        ...report.findings.flatMap((item) => [`• ${item.heading} [${item.confidence}]`, item.detail, ...item.evidence.map((e) => `  - ${e}`)]),
        '',
        isEn ? 'OPPORTUNITIES' : 'AMAHIRWE',
        ...report.opportunities.map((item) => `• ${item}`),
        '',
        isEn ? 'ACTION PLAN' : 'GAHUNDA Y’IBIKORWA',
        ...report.actionPlan.map((item) => `• [${item.priority}] ${item.action} — ${item.reason}`),
        '',
        isEn ? 'LIMITATIONS' : 'IMIPAKA Y’UBUSHAKASHATSI',
        ...report.limitations.map((item) => `• ${item}`),
        '',
        isEn ? `Sources: YouTube Data API · ${data.source?.videoCount || 0} videos · ${data.source?.commentCount || 0} comments · ${aiProvider === 'auto' ? 'OpenAI/Gemini automatic' : aiProvider}` : `Aho amakuru yavuye: YouTube Data API · videos ${data.source?.videoCount || 0} · comments ${data.source?.commentCount || 0} · ${aiProvider === 'auto' ? 'OpenAI/Gemini automatic' : aiProvider}`,
      ];
      setMessages((prev) => [...prev, {
        id: `research_${Date.now()}`,
        role: 'assistant',
        content: lines.join('\\n'),
      }]);
    } catch (err) {
      setError(err instanceof Error ? err.message : (isEn ? 'Research failed.' : 'Ubushakashatsi bwanze.'));
    } finally {
      setRunningResearch(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void sendMessage(input);
  };

  const starterPrompts = isEn ? STARTER_PROMPTS_EN : STARTER_PROMPTS_RW;

  return (
    <AppShell
      title={isEn ? 'AI Strategist Assistant' : 'Umufasha wa AI'}
      subtitle={
        isEn
          ? 'Ask any question about YouTube growth, SEO, channel protection, and upload planning.'
          : 'Baza ibibazo byose bijyanye na YouTube, SEO, kurinda shene, no gutegura amashusho.'
      }
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-4 space-y-4">
          <div className="p-5 rounded-xl bg-[#0E1525] border border-slate-800/80 space-y-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
              <Sparkles className="w-4 h-4 text-cyan-300" />
              <span>{isEn ? 'YouTube Research Skills' : 'Ubushakashatsi bwa YouTube'}</span>
            </div>
            <p className="text-xs text-slate-400">{isEn ? '17 research workflows powered by YouTube Data API and Gemini. No TubeLab account or subscription.' : 'Uburyo 17 bw’ubushakashatsi bukoresha YouTube Data API na Gemini. Nta konti cyangwa subscription ya TubeLab bisabwa.'}</p>
            <label htmlFor="ai-provider" className="block text-xs text-slate-300">{isEn ? 'AI provider' : 'Hitamo AI ukoresha'}</label>
            <select id="ai-provider" value={aiProvider} onChange={(e) => setAiProvider(e.target.value as 'auto' | 'openai' | 'gemini')} className="w-full px-3 py-2 rounded-lg bg-[#070B14] border border-slate-700 text-sm text-slate-100">
              <option value="auto">{isEn ? 'Automatic (OpenAI → Gemini fallback)' : 'Automatic (OpenAI → Gemini isimbura)'}</option>
              <option value="openai">OpenAI</option>
              <option value="gemini">Google Gemini</option>
            </select>
            <label htmlFor="research-skill" className="block text-xs text-slate-300">{isEn ? 'Choose a research skill' : 'Hitamo uburyo bw’ubushakashatsi'}</label>
            <select id="research-skill" value={selectedSkill} onChange={(e) => setSelectedSkill(e.target.value)} className="w-full px-3 py-2 rounded-lg bg-[#070B14] border border-slate-700 text-sm text-slate-100">
              {researchSkills.map((skill) => <option key={skill.id} value={skill.id}>{skill.category} · {skill.name}</option>)}
            </select>
            {researchSkills.find((skill) => skill.id === selectedSkill) && <p className="text-xs text-slate-400">{researchSkills.find((skill) => skill.id === selectedSkill)?.description}</p>}
            <label htmlFor="research-target" className="block text-xs text-slate-300">{isEn ? 'Topic, channel URL / ID, or video URL' : 'Topic, link/ID ya channel cyangwa video'}</label>
            <input id="research-target" value={researchTarget} onChange={(e) => setResearchTarget(e.target.value)} placeholder={isEn ? 'e.g. fitness for beginners or @channel' : 'Urugero: fitness for beginners cyangwa @channel'} className="w-full px-3 py-2 rounded-lg bg-[#070B14] border border-slate-700 text-sm text-slate-100" />
            {selectedSkill === 'script-breakdown' && <div className="space-y-1">
              <label htmlFor="research-transcript" className="block text-xs text-slate-300">{isEn ? 'Optional transcript' : 'Transcript (si ngombwa)'}</label>
              <textarea id="research-transcript" rows={4} value={researchTranscript} onChange={(e) => setResearchTranscript(e.target.value)} placeholder={isEn ? 'Paste the transcript here for a detailed beat-by-beat breakdown...' : 'Shyiramo transcript kugira ngo AI isesengure uko script ikurikirana...'} className="w-full px-3 py-2 rounded-lg bg-[#070B14] border border-slate-700 text-xs text-slate-100" />
            </div>}
            <button type="button" onClick={() => void handleRunResearch()} disabled={runningResearch || !researchTarget.trim() || !researchSkills.length} className="w-full inline-flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 text-sm font-semibold text-white">
              <Sparkles className="w-4 h-4" />
              {runningResearch ? (isEn ? 'Researching...' : 'Turimo gukora ubushakashatsi...') : (isEn ? 'Run Research' : 'Tangira Ubushakashatsi')}
            </button>
          </div>
          <div className="p-5 rounded-xl bg-[#0E1525] border border-slate-800/80 space-y-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
              <Sparkles className="w-4 h-4 text-blue-400" />
              <span>{isEn ? 'Suggested Prompts' : 'Ibibazo Wabaza Nonaha'}</span>
            </div>
            <div className="space-y-2">
              {starterPrompts.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => void sendMessage(prompt)}
                  disabled={streaming}
                  className="w-full text-left p-3 rounded-lg bg-[#070B14] hover:bg-slate-800/80 border border-slate-800 text-xs text-slate-300 transition-colors"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="lg:col-span-8 flex flex-col h-[620px] rounded-xl bg-[#0E1525] border border-slate-800/80 overflow-hidden">
          <div className="flex-1 overflow-y-auto p-5 space-y-4">
            {messages.map((m) => (
              <div
                key={m.id}
                className={`flex gap-3 ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                {m.role === 'assistant' && (
                  <div className="w-8 h-8 rounded-lg bg-blue-600/20 border border-blue-500/30 flex items-center justify-center shrink-0">
                    <Bot className="w-4 h-4 text-blue-400" />
                  </div>
                )}
                <div
                  className={`max-w-[82%] rounded-xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                    m.role === 'user'
                      ? 'bg-blue-600 text-white'
                      : 'bg-[#070B14] border border-slate-800 text-slate-200'
                  }`}
                >
                  {m.content || (streaming ? (isEn ? 'Thinking...' : 'Arimo gutekereza...') : '')}
                </div>
              </div>
            ))}
          </div>

          {error && (
            <div role="alert" className="mx-5 mb-2 p-2.5 rounded-lg bg-red-950/60 border border-red-800 text-xs text-red-200">
              {error}
            </div>
          )}

          <form
            onSubmit={handleSubmit}
            className="p-4 border-t border-slate-800/80 bg-[#0A101E] flex items-center gap-2"
          >
            <label htmlFor="ai-chat-input" className="sr-only">
              {isEn ? 'Ask CreatorPilot AI' : 'Baza CreatorPilot AI'}
            </label>
            <input
              id="ai-chat-input"
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={isEn ? 'Type your question here...' : 'Andika ikibazo cyawe hano...'}
              className="flex-1 px-3.5 py-2.5 rounded-lg bg-[#070B14] border border-slate-700 text-sm text-slate-100 focus:outline-none focus:border-blue-500"
            />
            <button
              type="submit"
              disabled={streaming || !input.trim()}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-sm font-medium text-white"
            >
              <Send className="w-4 h-4" />
              <span>{isEn ? 'Send' : 'Ohereza'}</span>
            </button>
          </form>
        </div>
      </div>
    </AppShell>
  );
}
