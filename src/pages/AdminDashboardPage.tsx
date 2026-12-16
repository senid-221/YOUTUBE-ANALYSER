import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AppShell } from '../components/AppShell';
import { apiFetch } from '../lib/apiClient';
import { MessageCircle, ShieldCheck, ArrowUpRight, MessagesSquare, RefreshCw } from 'lucide-react';

type Conversation = { phone: string; profile_name: string | null; unread_count: number; last_message_at: string; last_message_preview: string; ai_typing: boolean };

export default function AdminDashboardPage() {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const load = async () => {
    setLoading(true);
    try {
      const response = await apiFetch('/api/admin/whatsapp/conversations');
      const data = await response.json() as { conversations?: Conversation[]; error?: string };
      if (!response.ok) throw new Error(data.error || 'Could not load admin overview.');
      setConversations(data.conversations || []);
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Admin overview unavailable.');
    } finally { setLoading(false); }
  };
  useEffect(() => { void load(); }, []);
  const unread = conversations.reduce((sum, item) => sum + item.unread_count, 0);
  const typing = conversations.filter((item) => item.ai_typing).length;

  return (
    <AppShell title="Admin Dashboard" subtitle="CreatorPilot AI · Secure operations and customer support">
      <div className="mb-6 flex items-center justify-between rounded-2xl border border-emerald-500/20 bg-emerald-500/[0.06] p-4">
        <div className="flex items-center gap-3"><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-300"><ShieldCheck className="h-5 w-5" /></span><div><h2 className="font-semibold text-slate-100">Administrator access</h2><p className="text-xs text-slate-400">Protected by server-side role verification</p></div></div>
        <span className="rounded-full border border-emerald-500/25 px-3 py-1 text-xs text-emerald-300">Verified session</span>
      </div>
      {error && <p className="mb-4 rounded-xl border border-rose-500/20 bg-rose-500/10 p-3 text-sm text-rose-200">{error}</p>}
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-800 bg-[#0B1220] p-5"><p className="text-xs text-slate-500">WhatsApp conversations</p><p className="mt-2 text-3xl font-semibold text-white">{loading ? '—' : conversations.length}</p></div>
        <div className="rounded-2xl border border-slate-800 bg-[#0B1220] p-5"><p className="text-xs text-slate-500">Unread messages</p><p className="mt-2 text-3xl font-semibold text-white">{loading ? '—' : unread}</p></div>
        <div className="rounded-2xl border border-slate-800 bg-[#0B1220] p-5"><p className="text-xs text-slate-500">AI typing now</p><p className="mt-2 text-3xl font-semibold text-white">{loading ? '—' : typing}</p></div>
      </div>
      <section className="rounded-2xl border border-slate-800 bg-[#0B1220] p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3"><div className="flex items-center gap-3"><span className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-300"><MessageCircle className="h-5 w-5" /></span><div><h2 className="font-semibold text-white">WhatsApp Business Cloud</h2><p className="text-xs text-slate-400">Customer inbox, AI responses, read receipts and delivery tracking</p></div></div><button onClick={() => void load()} className="rounded-lg p-2 text-slate-400 hover:bg-slate-800 hover:text-white" aria-label="Refresh"><RefreshCw className="h-4 w-4" /></button></div>
        <div className="mt-5 grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-slate-800 bg-[#080E19] p-4"><MessagesSquare className="mb-3 h-5 w-5 text-emerald-300" /><p className="text-sm font-medium text-slate-100">Live customer conversations</p><p className="mt-1 text-xs leading-relaxed text-slate-500">View inbound messages, answer customers manually and monitor AI activity.</p></div>
          <div className="rounded-xl border border-slate-800 bg-[#080E19] p-4"><ShieldCheck className="mb-3 h-5 w-5 text-sky-300" /><p className="text-sm font-medium text-slate-100">Message delivery and read status</p><p className="mt-1 text-xs leading-relaxed text-slate-500">Follow sent, delivered, read and failed message states.</p></div>
        </div>
        <Link to="/admin/whatsapp" className="mt-5 inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-3 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400">Open WhatsApp Inbox <ArrowUpRight className="h-4 w-4" /></Link>
      </section>
      <p className="mt-4 text-xs text-slate-500">Customer messages and credentials are handled by protected server APIs. Only the configured administrator account can access this area.</p>
    </AppShell>
  );
}
