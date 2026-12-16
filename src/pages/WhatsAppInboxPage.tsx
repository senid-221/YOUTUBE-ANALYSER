import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { AppShell } from '../components/AppShell';
import { useWorkspace } from '../context/WorkspaceContext';
import { apiFetch } from '../lib/apiClient';
import { Check, CheckCheck, CircleAlert, LoaderCircle, MessageCircle, RefreshCw, Send, ShieldCheck, Sparkles, UserRound } from 'lucide-react';

type Conversation = {
  phone: string;
  profile_name: string | null;
  last_message_at: string;
  last_message_preview: string;
  unread_count: number;
  last_status: string | null;
  ai_typing: boolean;
};
type Message = {
  id: string;
  wa_message_id: string | null;
  phone: string;
  direction: 'inbound' | 'outbound';
  body: string;
  status: string;
  message_type: string;
  created_at: string;
};

const timeLabel = (value: string) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
};
const dateLabel = (value: string) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString([], { day: 'numeric', month: 'short' });
};

function DeliveryStatus({ status }: { status: string }) {
  if (status === 'failed') return <CircleAlert className="w-3.5 h-3.5 text-rose-400" aria-label="Failed" />;
  if (status === 'read') return <CheckCheck className="w-3.5 h-3.5 text-sky-300" aria-label="Read" />;
  if (status === 'delivered') return <CheckCheck className="w-3.5 h-3.5 text-slate-400" aria-label="Delivered" />;
  if (status === 'sent') return <Check className="w-3.5 h-3.5 text-slate-400" aria-label="Sent" />;
  return <LoaderCircle className="w-3.5 h-3.5 text-slate-500" aria-label="Sending" />;
}

export default function WhatsAppInboxPage() {
  const { aiLanguage } = useWorkspace();
  const isEn = aiLanguage === 'en';
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [selectedPhone, setSelectedPhone] = useState('');
  const [draft, setDraft] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [search, setSearch] = useState('');

  const loadConversations = useCallback(async () => {
    try {
      const response = await apiFetch('/api/admin/whatsapp/conversations');
      const data = await response.json() as { conversations?: Conversation[]; error?: string };
      if (!response.ok) throw new Error(data.error || 'Could not load WhatsApp inbox.');
      const next = data.conversations || [];
      setConversations(next);
      if (!selectedPhone && next[0]) setSelectedPhone(next[0].phone);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'WhatsApp inbox is unavailable.');
    } finally {
      setLoading(false);
    }
  }, [selectedPhone]);

  const loadMessages = useCallback(async (phone: string) => {
    if (!phone) { setMessages([]); return; }
    try {
      const response = await apiFetch('/api/admin/whatsapp/messages/' + encodeURIComponent(phone));
      const data = await response.json() as { messages?: Message[]; error?: string };
      if (!response.ok) throw new Error(data.error || 'Could not load messages.');
      setMessages(data.messages || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load this conversation.');
    }
  }, []);

  useEffect(() => { void loadConversations(); }, [loadConversations]);
  useEffect(() => {
    if (selectedPhone) void loadMessages(selectedPhone);
  }, [selectedPhone, loadMessages]);
  useEffect(() => {
    const timer = window.setInterval(() => {
      void loadConversations();
      if (selectedPhone) void loadMessages(selectedPhone);
    }, 5000);
    return () => window.clearInterval(timer);
  }, [loadConversations, loadMessages, selectedPhone]);

  const active = conversations.find((item) => item.phone === selectedPhone);
  const filtered = useMemo(() => conversations.filter((item) =>
    (item.profile_name || '').toLowerCase().includes(search.toLowerCase()) || item.phone.includes(search)
  ), [conversations, search]);

  async function sendMessage(event: FormEvent) {
    event.preventDefault();
    const message = draft.trim();
    if (!message || !selectedPhone || sending) return;
    setSending(true);
    setError('');
    setNotice('');
    try {
      const response = await apiFetch('/api/admin/whatsapp/messages/' + encodeURIComponent(selectedPhone), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message }),
      });
      const data = await response.json() as { error?: string };
      if (!response.ok) throw new Error(data.error || 'Message could not be sent.');
      setDraft('');
      setNotice(isEn ? 'Message sent.' : 'Ubutumwa bwoherejwe.');
      await loadMessages(selectedPhone);
      await loadConversations();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Message could not be sent.');
    } finally {
      setSending(false);
    }
  }

  return (
    <AppShell
      title={isEn ? 'WhatsApp Business Inbox' : 'Ubutumwa bwa WhatsApp Business'}
      subtitle={isEn ? 'Live customer conversations, AI replies and delivery receipts.' : 'Ibiganiro by’abakiriya, ibisubizo bya AI na status yo kohereza no gusoma.'}
      action={<span className="inline-flex items-center gap-2 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-3 py-1.5 text-xs font-medium text-emerald-300"><span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />{isEn ? 'Live inbox' : 'Iri gukora'}</span>}
    >
      {error && <div className="mb-4 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">{error}</div>}
      {notice && <div className="mb-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200">{notice}</div>}
      <div className="grid min-h-[650px] overflow-hidden rounded-2xl border border-slate-800 bg-[#0B1220] lg:grid-cols-[330px_minmax(0,1fr)]">
        <aside className="flex min-h-[260px] flex-col border-b border-slate-800 lg:border-b-0 lg:border-r">
          <div className="border-b border-slate-800 p-4">
            <div className="mb-3 flex items-center justify-between">
              <div><h2 className="font-semibold text-white">{isEn ? 'Conversations' : 'Ibiganiro'}</h2><p className="text-xs text-slate-500">{conversations.length} {isEn ? 'contacts' : 'bakiriya'}</p></div>
              <button onClick={() => void loadConversations()} className="rounded-lg p-2 text-slate-400 hover:bg-slate-800 hover:text-white" aria-label="Refresh"><RefreshCw className="h-4 w-4" /></button>
            </div>
            <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder={isEn ? 'Search name or phone...' : 'Shakisha izina cyangwa telefone...'} className="w-full rounded-xl border border-slate-700 bg-[#080E19] px-3 py-2.5 text-sm text-slate-100 outline-none placeholder:text-slate-500 focus:border-emerald-500/60" />
          </div>
          <div className="flex-1 overflow-y-auto">
            {loading ? <div className="p-5 text-sm text-slate-500">{isEn ? 'Loading conversations...' : 'Turimo gufungura ibiganiro...'}</div> :
              filtered.length === 0 ? <div className="p-6 text-center"><MessageCircle className="mx-auto mb-3 h-8 w-8 text-slate-600" /><p className="text-sm text-slate-400">{isEn ? 'No conversations yet' : 'Nta biganiro biraboneka'}</p><p className="mt-1 text-xs text-slate-600">{isEn ? 'New WhatsApp messages will appear here.' : 'Ubutumwa bushya bwa WhatsApp buzagaragara hano.'}</p></div> :
              filtered.map((item) => <button key={item.phone} onClick={() => setSelectedPhone(item.phone)} className={`flex w-full gap-3 border-b border-slate-800/70 p-4 text-left transition-colors hover:bg-slate-800/50 ${selectedPhone === item.phone ? 'bg-emerald-500/10' : ''}`}>
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-emerald-500/25 to-cyan-500/20 text-emerald-200"><UserRound className="h-5 w-5" /></span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center justify-between gap-2"><span className="truncate text-sm font-semibold text-slate-100">{item.profile_name || item.phone}</span><span className="shrink-0 text-[10px] text-slate-500">{dateLabel(item.last_message_at)}</span></span>
                  <span className="mt-1 block truncate text-xs text-slate-400">{item.last_message_preview}</span>
                  {item.ai_typing && <span className="mt-1 block text-[11px] font-medium text-emerald-300">{isEn ? 'AI is typing…' : 'AI irimo kwandika…'}</span>}
                </span>
                {item.unread_count > 0 && <span className="mt-2 flex h-5 min-w-5 items-center justify-center rounded-full bg-emerald-500 px-1 text-[10px] font-bold text-slate-950">{item.unread_count}</span>}
              </button>)
            }
          </div>
        </aside>

        <section className="flex min-h-[620px] min-w-0 flex-col">
          {active ? <>
            <header className="flex items-center justify-between gap-3 border-b border-slate-800 px-4 py-3 sm:px-6">
              <div className="flex min-w-0 items-center gap-3"><span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-300"><UserRound className="h-5 w-5" /></span><div className="min-w-0"><h2 className="truncate text-sm font-semibold text-white">{active.profile_name || active.phone}</h2><p className="text-xs text-slate-500">{active.phone}</p></div></div>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/20 bg-emerald-500/10 px-2.5 py-1 text-[11px] text-emerald-300"><ShieldCheck className="h-3.5 w-3.5" /> WhatsApp Cloud</span>
            </header>
            <div className="flex-1 space-y-3 overflow-y-auto bg-[radial-gradient(ellipse_at_top,_rgba(16,185,129,0.06),_transparent_55%)] px-4 py-5 sm:px-6">
              {messages.map((message) => <div key={message.id} className={`flex ${message.direction === 'outbound' ? 'justify-end' : 'justify-start'}`}>
                <div className={`max-w-[88%] rounded-2xl px-4 py-3 shadow-sm sm:max-w-[75%] ${message.direction === 'outbound' ? 'rounded-br-md border border-emerald-500/20 bg-[#12392F] text-emerald-50' : 'rounded-bl-md border border-slate-700 bg-[#141E2D] text-slate-100'}`}>
                  <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">{message.body}</p>
                  <div className="mt-2 flex items-center justify-end gap-1.5 text-[10px] text-slate-400"><span>{timeLabel(message.created_at)}</span>{message.direction === 'outbound' ? <DeliveryStatus status={message.status} /> : message.status === 'read' ? <span className="inline-flex items-center gap-1 text-emerald-300"><CheckCheck className="h-3.5 w-3.5" />{isEn ? 'Read' : 'Yasomwe'}</span> : null}</div>
                </div>
              </div>)}
              {active.ai_typing && <div className="flex justify-start"><div className="flex items-center gap-2 rounded-2xl rounded-bl-md border border-emerald-500/20 bg-[#10291F] px-4 py-3 text-xs text-emerald-200"><Sparkles className="h-3.5 w-3.5" /><span>{isEn ? 'CreatorPilot AI is typing' : 'CreatorPilot AI irimo kwandika'}</span><span className="flex gap-1"><i className="h-1 w-1 animate-bounce rounded-full bg-emerald-300" /><i className="h-1 w-1 animate-bounce rounded-full bg-emerald-300 [animation-delay:120ms]" /><i className="h-1 w-1 animate-bounce rounded-full bg-emerald-300 [animation-delay:240ms]" /></span></div></div>}
              {messages.length === 0 && <p className="py-12 text-center text-sm text-slate-500">{isEn ? 'No messages in this conversation.' : 'Nta butumwa muri iki kiganiro.'}</p>}
            </div>
            <form onSubmit={sendMessage} className="border-t border-slate-800 bg-[#0D1523] p-3 sm:p-4">
              <div className="flex items-end gap-2 rounded-2xl border border-slate-700 bg-[#080E19] p-2 focus-within:border-emerald-500/50">
                <textarea value={draft} onChange={(event) => setDraft(event.target.value)} rows={2} maxLength={3900} placeholder={isEn ? 'Write a WhatsApp message...' : 'Andika ubutumwa bwa WhatsApp...'} className="max-h-36 min-h-12 flex-1 resize-y bg-transparent px-2 py-2 text-sm text-slate-100 outline-none placeholder:text-slate-500" />
                <button type="submit" disabled={!draft.trim() || sending} className="mb-1 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500 text-slate-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-40" aria-label={isEn ? 'Send message' : 'Ohereza ubutumwa'}>{sending ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}</button>
              </div>
              <p className="mt-2 px-1 text-[10px] text-slate-500">{isEn ? 'Manual replies are sent through the connected WhatsApp Business number.' : 'Ibisubizo wanditse byoherezwa kuri nimero ya WhatsApp Business ihujwe.'}</p>
            </form>
          </> : <div className="flex flex-1 flex-col items-center justify-center p-8 text-center"><MessageCircle className="mb-4 h-12 w-12 text-slate-700" /><h2 className="font-semibold text-slate-200">{isEn ? 'Select a conversation' : 'Hitamo ikiganiro'}</h2><p className="mt-2 max-w-sm text-sm text-slate-500">{isEn ? 'Incoming WhatsApp messages will appear in this inbox.' : 'Ubutumwa bwinjira kuri WhatsApp buzagaragara muri aka gace.'}</p></div>}
        </section>
      </div>
      <p className="mt-3 text-xs text-slate-500">{isEn ? 'Message states: one check = sent, double check = delivered, blue double check = read.' : 'Status: akamenyetso kamwe = yoherejwe, tubiri = yagezeho, tubiri tw’ubururu = yasomwe.'}</p>
    </AppShell>
  );
}
