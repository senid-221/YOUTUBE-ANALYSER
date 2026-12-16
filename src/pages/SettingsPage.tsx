import { useEffect, useState, type FormEvent } from 'react';
import { Save, Settings } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { YouTubeConnectButton } from '../components/YouTubeConnectButton';
import { useWorkspace } from '../context/WorkspaceContext';
import { normalizeAppLanguage, toAiLanguageName } from '../utils/languageLogic';
import { apiFetch } from '../lib/apiClient';
import { MessageCircle, Copy, Link2 } from 'lucide-react';

export default function SettingsPage() {
  const { profile, updateProfileSettings, user, aiLanguage, setAiLanguage } =
    useWorkspace();
  const isEn = aiLanguage === 'en';

  const [displayName, setDisplayName] = useState(profile?.displayName || '');
  const [niche, setNiche] = useState(profile?.niche || '');
  const [timezone, setTimezone] = useState(
    profile?.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone || 'Africa/Kigali',
  );
  const [country, setCountry] = useState(profile?.country || 'RW');
  const [language, setLanguage] = useState<string>(() => toAiLanguageName(aiLanguage));
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [whatsAppCode, setWhatsAppCode] = useState('');
  const [whatsAppCodeExpiry, setWhatsAppCodeExpiry] = useState(0);
  const [whatsAppLinkLoading, setWhatsAppLinkLoading] = useState(false);
  const [whatsAppNotice, setWhatsAppNotice] = useState('');
  const [whatsAppError, setWhatsAppError] = useState('');

  useEffect(() => {
    if (profile) {
      setDisplayName(profile.displayName);
      setNiche(profile.niche);
      setTimezone(profile.timezone);
      setCountry(profile.country);
    }
  }, [profile]);

  useEffect(() => {
    setLanguage(toAiLanguageName(aiLanguage));
  }, [aiLanguage]);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setSavedNotice(null);
    setError(null);
    try {
      await updateProfileSettings({
        displayName: displayName.trim() || (isEn ? 'Creator' : 'Umuremyi'),
        niche: niche.trim(),
        timezone,
        country,
        language,
      });
      await setAiLanguage(normalizeAppLanguage(language));
      setSavedNotice(isEn ? 'Settings saved successfully.' : 'Igenamiterere ryabitswe neza.');
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isEn
            ? 'Failed to save settings.'
            : 'Ntibyashobotse kubika igenamiterere.',
      );
    }
  };

  return (
    <AppShell
      title={isEn ? 'Account Settings' : 'Igenamiterere rya Konti'}
      subtitle={
        isEn
          ? 'Manage your profile, AI language, timezone, and YouTube OAuth connection.'
          : 'Tunganya umwirondoro wawe, ururimi, isaha y’igihugu, n’uko konti yawe ihuzwa na YouTube.'
      }
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">

      <section className="lg:col-span-12 rounded-xl bg-[#0E1525] border border-emerald-500/20 p-6 space-y-4">
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-300"><MessageCircle className="h-5 w-5" /></span>
          <div>
            <h2 className="text-base font-semibold text-slate-100">{isEn ? 'Connect CreatorPilot AI to WhatsApp' : 'Huza CreatorPilot AI na WhatsApp'}</h2>
            <p className="text-xs text-slate-400">{isEn ? 'Use your WhatsApp number to request CreatorPilot tools securely.' : 'Huza nimero yawe ya WhatsApp kugira ngo ubashe gusaba serivisi za CreatorPilot mu ibanga.'}</p>
          </div>
        </div>
        <p className="text-sm leading-relaxed text-slate-300">
          {isEn ? 'Generate a one-time code, then send LINK followed by the code to the official CreatorPilot AI WhatsApp number. The code expires in 10 minutes.' : 'Kanda hano ubone code ikoreshwa rimwe gusa. Hanyuma wohereze kuri WhatsApp yacu wanditse LINK ukurikiwe na code. Irazima nyuma y’iminota 10.'}
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" disabled={whatsAppLinkLoading} onClick={async () => {
            setWhatsAppLinkLoading(true); setWhatsAppError(''); setWhatsAppNotice('');
            try {
              const response = await apiFetch('/api/whatsapp/link-code', { method: 'POST' });
              const data = await response.json() as { code?: string; expiresInMinutes?: number; error?: string };
              if (!response.ok || !data.code) throw new Error(data.error || 'Could not generate a linking code.');
              setWhatsAppCode(data.code); setWhatsAppCodeExpiry(data.expiresInMinutes || 10);
              setWhatsAppNotice(isEn ? 'One-time code generated.' : 'Code nshya yabonetse.');
            } catch (err) { setWhatsAppError(err instanceof Error ? err.message : 'Could not generate a code.'); }
            finally { setWhatsAppLinkLoading(false); }
          }} className="inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-60">
            <Link2 className="h-4 w-4" />{whatsAppLinkLoading ? (isEn ? 'Generating…' : 'Birimo gutegurwa…') : (isEn ? 'Generate secure link code' : 'Bona code yo guhuza')}
          </button>
          {whatsAppCode && <div className="flex items-center gap-3 rounded-lg border border-slate-700 bg-[#070B14] px-4 py-2">
            <span className="font-mono text-xl tracking-[0.25em] text-white">{whatsAppCode}</span>
            <button type="button" onClick={() => { void navigator.clipboard.writeText('LINK ' + whatsAppCode); setWhatsAppNotice(isEn ? 'LINK code copied.' : 'Code yakopowe.'); }} className="rounded-md p-2 text-slate-400 hover:bg-slate-800 hover:text-white" aria-label="Copy link code"><Copy className="h-4 w-4" /></button>
          </div>}
        </div>
        {whatsAppCode && <p className="text-xs text-amber-300">{isEn ? 'Send exactly: LINK ' : 'Ohereza wanditse neza uti: LINK '}{whatsAppCode} · {isEn ? 'Expires in ' + whatsAppCodeExpiry + ' minutes.' : 'Irazima mu minota ' + whatsAppCodeExpiry + '.'}</p>}
        {whatsAppNotice && <p role="status" className="text-xs text-emerald-300">{whatsAppNotice}</p>}
        {whatsAppError && <p role="alert" className="text-xs text-rose-300">{whatsAppError}</p>}
        <p className="text-[11px] text-slate-500">{isEn ? 'Never share this code with anyone except by sending it to the official CreatorPilot AI WhatsApp chat.' : 'Ntugahe undi muntu iyi code. Yohereze gusa kuri WhatsApp yemewe ya CreatorPilot AI.'}</p>
      </section>

        <form
          onSubmit={handleSave}
          className="lg:col-span-7 p-6 rounded-xl bg-[#0E1525] border border-slate-800/80 space-y-4"
        >
          <div className="flex items-center gap-2">
            <Settings className="w-4 h-4 text-blue-400" />
            <h2 className="text-base font-semibold text-slate-100">
              {isEn ? 'Creator Profile' : 'Umwirondoro wawe'}
            </h2>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="st-name" className="block text-xs font-medium text-slate-300 mb-1">
                {isEn ? 'Display Name' : 'Izina Ryerekana'}
              </label>
              <input
                id="st-name"
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#070B14] border border-slate-700 text-sm text-slate-100 focus:outline-none focus:border-blue-500"
              />
            </div>

            <div>
              <label htmlFor="st-email" className="block text-xs font-medium text-slate-300 mb-1">
                {isEn ? 'Account Email' : 'Imeyili ya Konti'}
              </label>
              <input
                id="st-email"
                type="text"
                disabled
                value={user?.email || profile?.email || ''}
                className="w-full px-3 py-2 rounded-lg bg-[#070B14]/60 border border-slate-800 text-sm text-slate-400"
              />
            </div>

            <div>
              <label htmlFor="st-niche" className="block text-xs font-medium text-slate-300 mb-1">
                {isEn ? 'Channel Niche' : 'Icyiciro cya Shene'}
              </label>
              <input
                id="st-niche"
                type="text"
                value={niche}
                onChange={(e) => setNiche(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#070B14] border border-slate-700 text-sm text-slate-100 focus:outline-none focus:border-blue-500"
              />
            </div>

            <div>
              <label htmlFor="st-tz" className="block text-xs font-medium text-slate-300 mb-1">
                {isEn ? 'Timezone' : 'Isaha y’Igihugu (Timezone)'}
              </label>
              <input
                id="st-tz"
                type="text"
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#070B14] border border-slate-700 text-sm text-slate-100 focus:outline-none focus:border-blue-500"
              />
            </div>

            <div>
              <label htmlFor="st-country" className="block text-xs font-medium text-slate-300 mb-1">
                {isEn ? 'Country Code' : 'Kode y’Igihugu'}
              </label>
              <input
                id="st-country"
                type="text"
                maxLength={10}
                value={country}
                onChange={(e) => setCountry(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#070B14] border border-slate-700 text-sm text-slate-100 focus:outline-none focus:border-blue-500"
              />
            </div>

            <div>
              <label htmlFor="st-lang" className="block text-xs font-medium text-slate-300 mb-1">
                {isEn ? 'AI Language' : 'Ururimi rwa AI'}
              </label>
              <select
                id="st-lang"
                value={language}
                onChange={(e) => {
                  const next = e.target.value;
                  setLanguage(next);
                  void setAiLanguage(normalizeAppLanguage(next));
                }}
                className="w-full px-3 py-2 rounded-lg bg-[#070B14] border border-slate-700 text-sm text-slate-100 focus:outline-none focus:border-blue-500"
              >
                <option value="Kinyarwanda">Kinyarwanda</option>
                <option value="English">English</option>
              </select>
            </div>
          </div>

          {error && (
            <p role="alert" className="text-xs text-red-300">
              {error}
            </p>
          )}

          {savedNotice && (
            <p role="status" className="text-xs text-emerald-400">
              {savedNotice}
            </p>
          )}

          <button
            type="submit"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-sm font-medium text-white"
          >
            <Save className="w-4 h-4" />
            <span>{isEn ? 'Save Settings' : 'Bika Igenamiterere'}</span>
          </button>
        </form>

        <div className="lg:col-span-5 p-6 rounded-xl bg-[#0E1525] border border-slate-800/80 space-y-4 h-fit">
          <h2 className="text-base font-semibold text-slate-100">
            {isEn ? 'YouTube Connection (OAuth)' : 'Guhuza na YouTube (OAuth)'}
          </h2>
          <YouTubeConnectButton />
        </div>
      </div>
    </AppShell>
  );
}
