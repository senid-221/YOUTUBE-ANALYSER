import { useState } from 'react';
import { Bell, Check, Mail } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { useWorkspace } from '../context/WorkspaceContext';
import { apiFetch } from '../lib/apiClient';

export default function NotificationsPage() {
  const { notifications, markNotificationAsRead, profile, updateProfileSettings, aiLanguage } =
    useWorkspace();
  const isEn = aiLanguage === 'en';
  const [filter, setFilter] = useState<'all' | 'unread'>('all');
  const [emailStatus, setEmailStatus] = useState<string | null>(null);

  const visible =
    filter === 'unread' ? notifications.filter((n) => !n.read) : notifications;

  const handleTestEmail = async () => {
    setEmailStatus(null);
    try {
      const res = await apiFetch('/api/notifications/test-email', { method: 'POST' });
      const data = (await res.json()) as { message?: string; error?: string };
      setEmailStatus(
        data.message ||
          data.error ||
          (isEn ? 'Email delivery settings checked.' : 'Imikorere ya imeyili yagenzuwe.'),
      );
    } catch {
      setEmailStatus(
        isEn
          ? 'Could not verify email delivery settings.'
          : 'Ntibyashobotse kugenzura imikorere ya imeyili.',
      );
    }
  };

  return (
    <AppShell
      title={isEn ? 'Notifications & Alerts' : 'Amakuru & Imenyesha'}
      subtitle={
        isEn
          ? 'Monitor copyright alerts, YouTube policy updates, and email delivery settings.'
          : 'Reba imenyesha rya copyright, ibigezweho, n’amabwiriza yo kohereza imeyili.'
      }
      action={
        <div className="flex items-center gap-1 p-1 rounded-lg bg-[#0E1525] border border-slate-800">
          <button
            type="button"
            onClick={() => setFilter('all')}
            className={`px-3 py-1.5 rounded-md text-xs font-medium ${
              filter === 'all' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            {isEn ? 'All' : 'Byose'} ({notifications.length})
          </button>
          <button
            type="button"
            onClick={() => setFilter('unread')}
            className={`px-3 py-1.5 rounded-md text-xs font-medium ${
              filter === 'unread' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            {isEn ? 'Unread' : 'Bitarasomwa'} ({notifications.filter((n) => !n.read).length})
          </button>
        </div>
      }
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 space-y-3">
          {visible.length === 0 ? (
            <div className="p-8 rounded-xl bg-[#0E1525] border border-slate-800/80 text-center space-y-2">
              <Bell className="w-7 h-7 text-slate-500 mx-auto" />
              <div className="text-sm font-medium text-slate-200">
                {isEn ? 'No notifications' : 'Nta menyesha rihari'}
              </div>
              <p className="text-xs text-slate-400">
                {isEn ? 'You are all caught up.' : 'Wasomye amakuru yose yerekeye shene yawe.'}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-800/80 rounded-xl bg-[#0E1525] border border-slate-800/80">
              {visible.map((item) => (
                <div key={item.id} className="p-5 flex items-start justify-between gap-4">
                  <div className="space-y-1">
                    <div className="text-xs text-slate-400 flex items-center gap-2">
                      <span className="capitalize">{item.category.replace('_', ' ')}</span>
                      <span aria-hidden="true">·</span>
                      <span>{item.createdAtLabel || (isEn ? 'Recent' : 'Vuba')}</span>
                      {!item.read && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-blue-400 font-medium">
                            {isEn ? 'Unread' : 'Ntirasomwa'}
                          </span>
                        </>
                      )}
                    </div>
                    <div className="text-sm font-semibold text-slate-100">{item.title}</div>
                    <p className="text-xs text-slate-300 leading-relaxed">{item.message}</p>
                  </div>

                  {!item.read && (
                    <button
                      type="button"
                      onClick={() => void markNotificationAsRead(item.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-700 bg-[#070B14] hover:bg-slate-800 text-xs text-slate-200 whitespace-nowrap shrink-0"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>{isEn ? 'Mark Read' : 'Byasomwe'}</span>
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-4 p-5 rounded-xl bg-[#0E1525] border border-slate-800/80 space-y-4 h-fit">
          <div className="flex items-center gap-2">
            <Mail className="w-4 h-4 text-blue-400" />
            <h2 className="text-base font-semibold text-slate-100">
              {isEn ? 'Alert Preferences' : 'Igenamiterere ry’Imenyesha'}
            </h2>
          </div>

          <div className="space-y-3 text-sm">
            {[
              {
                key: 'emailAlerts',
                label: isEn
                  ? 'Email alerts on video upload'
                  : 'Imenyesha kuri imeyili igihe ushyizeho ishusho',
              },
              {
                key: 'weeklyDigest',
                label: isEn
                  ? 'Weekly SEO & growth digest'
                  : 'Incamake ya buri cyumweru kuri SEO n’imikorere',
              },
              {
                key: 'copyrightAlerts',
                label: isEn
                  ? 'Copyright claim & strike alerts'
                  : 'Imenyesha ry’ibirego bya copyright na strike',
              },
              {
                key: 'trendAlerts',
                label: isEn ? 'Daily trend briefings' : 'Amakuru ya buri munsi y’ibigezweho',
              },
            ].map((pref) => {
              const checked = Boolean(profile?.[pref.key as keyof typeof profile]);
              return (
                <label
                  key={pref.key}
                  className="flex items-center justify-between gap-3 cursor-pointer"
                >
                  <span className="text-xs text-slate-300">{pref.label}</span>
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={(e) =>
                      void updateProfileSettings({ [pref.key]: e.target.checked })
                    }
                    className="w-4 h-4 accent-blue-600 rounded"
                  />
                </label>
              );
            })}
          </div>

          <div className="pt-3 border-t border-slate-800/80 space-y-2">
            <button
              type="button"
              onClick={() => void handleTestEmail()}
              className="w-full py-2 px-3 rounded-lg border border-slate-700 bg-[#070B14] hover:bg-slate-800 text-xs font-medium text-slate-200"
            >
              {isEn ? 'Verify Email (SMTP)' : 'Genzura Imeyili (SMTP)'}
            </button>
            {emailStatus && <p className="text-xs text-slate-300 leading-relaxed">{emailStatus}</p>}
          </div>
        </div>
      </div>
    </AppShell>
  );
}
