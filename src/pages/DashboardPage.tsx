import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowUpRight, Flame, ShieldAlert, TrendingUp, Tv } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { YouTubeConnectButton } from '../components/YouTubeConnectButton';
import { useWorkspace } from '../context/WorkspaceContext';
import { formatCompactNumber } from '../utils/analyticsLogic';

export default function DashboardPage() {
  const { activeChannel, videos, dailyPerformance, notifications, youtubeStatus, aiLanguage } =
    useWorkspace();
  const isEn = aiLanguage === 'en';
  const [chartMetric, setChartMetric] = useState<'views' | 'watchTimeHours' | 'subscribers'>('views');

  const topVideos = [...videos].sort((a, b) => b.views - a.views).slice(0, 5);
  const avgLikesPerView =
    videos.length > 0
      ? (
          (videos.reduce((acc, v) => acc + v.likes + v.comments, 0) /
            Math.max(1, videos.reduce((acc, v) => acc + v.views, 0))) *
          100
        ).toFixed(2)
      : '0.00';

  const net28dSubscribers = dailyPerformance.reduce((sum, d) => sum + d.subscribers, 0);

  if (!activeChannel) {
    return (
      <AppShell
        title={isEn ? 'Dashboard' : 'Ahabanza'}
        subtitle={
          isEn
            ? 'Connect your YouTube account or add a public channel to view real analytics.'
            : 'Huza konti yawe ya YouTube cyangwa wongereho shene rusange kugira ngo ubone imibare nyayo.'
        }
        action={
          <Link
            to="/channels"
            className="px-3.5 py-2 rounded-lg border border-slate-700 bg-[#0E1525] hover:bg-slate-800 text-xs font-medium text-slate-200 transition-colors whitespace-nowrap"
          >
            {isEn ? 'Manage Channels' : 'Gucunga Shene'}
          </Link>
        }
      >
        <div className="p-8 rounded-xl bg-[#0E1525] border border-slate-800/80 max-w-2xl space-y-5">
          <div className="flex items-center gap-3">
            <Tv className="w-6 h-6 text-red-400" />
            <h2 className="text-lg font-semibold text-slate-100">
              {isEn ? 'Connect a YouTube Channel' : 'Huza Shene ya YouTube'}
            </h2>
          </div>
          <p className="text-sm text-slate-300 leading-relaxed">
            {isEn
              ? 'CreatorPilot AI shows only real metrics from YouTube Data API v3 and YouTube Analytics API. Connect your Google account or look up any public channel to get started.'
              : 'CreatorPilot AI yerekana gusa imibare nyayo ivuye kuri YouTube Data API v3 na YouTube Analytics API. Huza konti yawe ya Google cyangwa ushakishirize izina rya shene rusange kugira ngo utangire.'}
          </p>
          <div className="flex flex-wrap items-center gap-4 pt-1">
            <YouTubeConnectButton />
            <Link
              to="/channels"
              className="px-4 py-2 rounded-lg border border-slate-700 bg-[#070B14] hover:bg-slate-800 text-sm font-medium text-slate-200 transition-colors"
            >
              {isEn ? 'Add Public Channel by URL' : 'Ongeramo Shene Ukoresheje Link'}
            </Link>
          </div>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell
      title={isEn ? 'Dashboard' : 'Ahabanza'}
      subtitle={
        youtubeStatus.connected
          ? isEn
            ? `Real analytics for ${activeChannel.title} (${activeChannel.handle})`
            : `Imibare nyayo ya ${activeChannel.title} (${activeChannel.handle})`
          : isEn
            ? `Public metrics for ${activeChannel.title} (${activeChannel.handle})`
            : `Imibare rusange ya ${activeChannel.title} (${activeChannel.handle})`
      }
      action={
        <Link
          to="/channels/analyzer"
          className="px-3.5 py-2 rounded-lg border border-slate-700 bg-[#0E1525] hover:bg-slate-800 text-xs font-medium text-slate-200 transition-colors whitespace-nowrap"
        >
          {isEn ? 'Run AI Channel Audit' : 'Kora Isesengura rya AI'}
        </Link>
      }
    >
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-6">
        <div className="p-5 rounded-xl bg-[#0E1525] border border-slate-800/80">
          <div className="flex items-center gap-3 mb-3">
            {activeChannel.thumbnailUrl ? <img src={activeChannel.thumbnailUrl} alt={`${activeChannel.title} profile`} className="h-12 w-12 rounded-full object-cover border border-slate-700" /> : <div className="h-12 w-12 rounded-full bg-slate-800 flex items-center justify-center text-slate-300 font-semibold">{activeChannel.title.slice(0,1).toUpperCase()}</div>}
            <div className="min-w-0"><div className="text-sm font-semibold text-slate-100 truncate">{activeChannel.title}</div><div className="text-xs text-slate-400 truncate">{activeChannel.handle}</div></div>
          </div>
          <div className="text-xs text-slate-400">
            {isEn ? 'Subscribers' : 'Abiyandikishije (Subscribers)'}
          </div>
          <div className="mt-2 text-2xl font-semibold font-mono tabular-nums text-slate-50">
            {formatCompactNumber(activeChannel.subscriberCount)}
          </div>
          <div className="mt-1.5 text-xs text-slate-400 flex items-center gap-1.5">
            <span>
              {activeChannel.isAuthorized
                ? isEn
                  ? 'Authorized Channel'
                  : 'Shene Yemejwe'
                : isEn
                  ? 'Public Channel'
                  : 'Shene Rusange'}
            </span>
            {dailyPerformance.length > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-emerald-400">
                  {net28dSubscribers >= 0 ? `+${net28dSubscribers}` : net28dSubscribers} /{' '}
                  {isEn ? '28d' : 'iminsi 28'}
                </span>
              </>
            )}
          </div>
        </div>

        <div className="p-5 rounded-xl bg-[#0E1525] border border-slate-800/80">
          <div className="text-xs text-slate-400">
            {isEn ? 'Total Views' : 'Abarebye Bose (Views)'}
          </div>
          <div className="mt-2 text-2xl font-semibold font-mono tabular-nums text-slate-50">
            {formatCompactNumber(activeChannel.viewCount)}
          </div>
          <div className="mt-1.5 text-xs text-slate-400 flex items-center gap-1.5">
            <span>
              {isEn ? 'Engagement' : 'Ubwitabire'} {avgLikesPerView}%
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {isEn ? 'Videos' : 'Amashusho'} {activeChannel.videoCount}
            </span>
          </div>
        </div>

        <div className="p-5 rounded-xl bg-[#0E1525] border border-slate-800/80">
          <div className="text-xs text-slate-400">
            {isEn ? 'Watch Time (28 Days)' : 'Igihe cyo Kureba (Iminsi 28)'}
          </div>
          <div className="mt-2 text-2xl font-semibold font-mono tabular-nums text-slate-50">
            {activeChannel.watchTimeHours > 0
              ? `${activeChannel.watchTimeHours.toLocaleString('en-US')} ${isEn ? 'hrs' : 'amasaha'}`
              : isEn ? 'Not available yet' : 'Ntabwo araboneka'}
          </div>
          <div className="mt-1.5 text-xs text-slate-400 flex items-center gap-1.5">
            <span>
              Retention {activeChannel.avgRetention > 0 ? `${activeChannel.avgRetention}%` : '—'}
            </span>
            <span aria-hidden="true">·</span>
            <span>CTR {activeChannel.avgCtr > 0 ? `${activeChannel.avgCtr}%` : '—'}</span>
          </div>
        </div>

        <div className="p-5 rounded-xl bg-[#0E1525] border border-slate-800/80">
          <div className="text-xs text-slate-400">
            {isEn ? 'AI Channel Health Score' : 'Amanota ya Shene (AI)'}
          </div>
          <div className="mt-2 text-2xl font-semibold font-mono tabular-nums text-blue-400">
            {activeChannel.healthScore} / 100
          </div>
          <div className="mt-1.5 text-xs text-slate-400">
            {isEn
              ? 'Based on CTR, retention, and engagement'
              : 'Hashingiwe kuri CTR, retention, n’ubwitabire'}
          </div>
        </div>
      </section>

      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 mb-6">
        <div className="lg:col-span-8 p-5 rounded-xl bg-[#0E1525] border border-slate-800/80">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
            <div>
              <h2 className="text-base font-semibold text-slate-100">
                {isEn ? '28-Day Performance' : 'Imikorere mu Minsi 28'}
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                {youtubeStatus.connected
                  ? isEn
                    ? 'Daily metrics from YouTube Analytics'
                    : 'Imibare ya buri munsi ya YouTube Analytics'
                  : isEn
                    ? 'Connect YouTube OAuth to view daily performance'
                    : 'Huza YouTube OAuth kugira ngo ubone imibare ya buri munsi'}
              </p>
            </div>
            <div className="flex items-center gap-1 p-1 rounded-lg bg-[#070B14] border border-slate-800">
              {(
                [
                  { id: 'views', label: 'Views' },
                  { id: 'watchTimeHours', label: isEn ? 'Hours' : 'Amasaha' },
                  { id: 'subscribers', label: 'Subscribers' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setChartMetric(tab.id)}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                    chartMetric === tab.id
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {dailyPerformance.length === 0 ? (
            <div className="h-72 flex flex-col items-center justify-center text-center px-6 border border-dashed border-slate-800 rounded-lg">
              <p className="text-sm text-slate-300 font-medium">
                {isEn ? '28-day analytics are not available yet' : 'Imibare y’iminsi 28 ntiraboneka'}
              </p>
              <p className="text-xs text-slate-400 mt-1 max-w-md">
                {isEn
                  ? 'Watch time and daily analytics are private. Connect the correct YouTube channel and approve the read-only YouTube Analytics permission. If already connected, reconnect to refresh permissions.'
                  : 'Amasaha yo kurebwa n’imibare ya buri munsi ni amakuru yihariye. Huza shene nyayo kandi wemerere porogaramu gusoma YouTube Analytics. Niba wari warayihuje, ongera uyihuze kugira ngo yongere uburenganzira.'}
              </p>
              <Link
                to="/channels"
                className="mt-4 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-medium text-white"
              >
                {isEn ? 'Connect / Reconnect YouTube' : 'Huza / Ongera uhuze YouTube'}
              </Link>
            </div>
          ) : (
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={dailyPerformance}>
                  <defs>
                    <linearGradient id="cpArea" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#3B82F6" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#3B82F6" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                  <XAxis dataKey="date" stroke="#64748B" fontSize={12} />
                  <YAxis stroke="#64748B" fontSize={12} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0A101E',
                      borderColor: '#1E293B',
                      borderRadius: '8px',
                      color: '#F1F5F9',
                      fontSize: '12px',
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey={chartMetric}
                    stroke="#3B82F6"
                    strokeWidth={2}
                    fillOpacity={1}
                    fill="url(#cpArea)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="lg:col-span-4 p-5 rounded-xl bg-[#0E1525] border border-slate-800/80 flex flex-col justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-100">
              {isEn ? 'Quick Actions' : 'Ibikorwa Byihutirwa'}
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              {isEn ? 'Tools ready to run right now' : 'Ibikoresho wakoresha nonaha'}
            </p>

            <ul className="mt-4 divide-y divide-slate-800/80 text-sm">
              <li className="py-3 flex items-start justify-between gap-3">
                <div>
                  <div className="font-medium text-slate-100">
                    {isEn ? 'Diagnose CTR & Retention' : 'Suzuma CTR na Retention'}
                  </div>
                  <div className="text-xs text-slate-400 mt-0.5">
                    {isEn
                      ? 'Find why videos underperform inside Growth Optimizer.'
                      : 'Reba impamvu amashusho atarebwa cyane mu gice cyo Kuzamura Shene.'}
                  </div>
                </div>
                <Link
                  to="/growth-optimizer"
                  aria-label={isEn ? 'Open Growth Optimizer' : 'Fungura Kuzamura Shene'}
                  className="text-blue-400 hover:text-blue-300 shrink-0"
                >
                  <ArrowUpRight className="w-4 h-4" />
                </Link>
              </li>
              <li className="py-3 flex items-start justify-between gap-3">
                <div>
                  <div className="font-medium text-slate-100">
                    {isEn ? 'Check Copyright & Originality' : 'Genzura Copyright n’Umwimerere'}
                  </div>
                  <div className="text-xs text-slate-400 mt-0.5">
                    {isEn
                      ? 'Track claims and draft disputes in Copyright Center.'
                      : 'Kurikirana ibirego bya copyright mu Kigo cya Copyright.'}
                  </div>
                </div>
                <Link
                  to="/copyright-center"
                  aria-label={isEn ? 'Open Copyright Center' : 'Fungura Ikigo cya Copyright'}
                  className="text-blue-400 hover:text-blue-300 shrink-0"
                >
                  <ArrowUpRight className="w-4 h-4" />
                </Link>
              </li>
              <li className="py-3 flex items-start justify-between gap-3">
                <div>
                  <div className="font-medium text-slate-100">
                    {isEn ? 'Prepare Next Video SEO' : 'Tegura Amashusho Mashya (SEO)'}
                  </div>
                  <div className="text-xs text-slate-400 mt-0.5">
                    {isEn
                      ? 'Generate titles, descriptions, and tags in SEO Studio.'
                      : 'Kora imitwe, ubusobanuro, na tags muri Sitidiyo ya SEO.'}
                  </div>
                </div>
                <Link
                  to="/seo-studio"
                  aria-label={isEn ? 'Open SEO Studio' : 'Fungura Sitidiyo ya SEO'}
                  className="text-blue-400 hover:text-blue-300 shrink-0"
                >
                  <ArrowUpRight className="w-4 h-4" />
                </Link>
              </li>
            </ul>
          </div>

          <Link
            to="/trends"
            className="mt-4 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-slate-700 hover:bg-slate-800 text-xs font-medium text-slate-200 transition-colors"
          >
            <Flame className="w-3.5 h-3.5 text-red-400" />
            <span>
              {isEn ? 'View Trends & YouTube Policy Updates' : 'Reba Ibigezweho & Amategeko ya YouTube'}
            </span>
          </Link>
        </div>
      </section>

      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 p-5 rounded-xl bg-[#0E1525] border border-slate-800/80 overflow-x-auto">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold text-slate-100">
              {isEn ? 'Top Performing Videos' : 'Amashusho Akunzwe Cyane'}
            </h2>
            <Link to="/upload-time" className="text-xs text-blue-400 hover:text-blue-300">
              {isEn ? 'Best Upload Times →' : 'Igihe cyo Gushyiraho →'}
            </Link>
          </div>
          {topVideos.length === 0 ? (
            <p className="text-xs text-slate-400 py-6">
              {isEn
                ? 'No videos synced yet. Connect YouTube OAuth or look up a public channel in My Channels.'
                : 'Nta mashusho arahuzwa. Huza YouTube OAuth cyangwa ushakishirize shene rusange muri Shene Zanjye.'}
            </p>
          ) : (
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-800 text-xs text-slate-400">
                  <th className="py-2.5 pr-4 font-medium">{isEn ? 'Video Title' : 'Umutwe w’Ishusho'}</th>
                  <th className="py-2.5 px-3 font-medium text-right">{isEn ? 'Views' : 'Abarebye'}</th>
                  <th className="py-2.5 px-3 font-medium text-right">{isEn ? 'Likes' : 'Abakunze'}</th>
                  <th className="py-2.5 pl-3 font-medium text-right">{isEn ? 'Comments' : 'Ibitekerezo'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {topVideos.map((vid) => (
                  <tr key={vid.id} className="hover:bg-slate-800/25">
                    <td className="py-3 pr-4">
                      <div className="font-medium text-slate-100 line-clamp-1">{vid.title}</div>
                      <div className="text-xs text-slate-400 mt-0.5">
                        {isEn ? 'Published' : 'Yashyizweho'} {vid.publishedAt.slice(0, 10)}
                      </div>
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-200">
                      {formatCompactNumber(vid.views)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-300">
                      {formatCompactNumber(vid.likes)}
                    </td>
                    <td className="py-3 pl-3 text-right font-mono tabular-nums text-slate-300">
                      {formatCompactNumber(vid.comments)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <div className="lg:col-span-4 p-5 rounded-xl bg-[#0E1525] border border-slate-800/80">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold text-slate-100">
              {isEn ? 'Recent Notifications' : 'Imenyesha Riheruka'}
            </h2>
            <Link to="/notifications" className="text-xs text-blue-400 hover:text-blue-300">
              {isEn ? 'View All' : 'Reba Yose'}
            </Link>
          </div>
          {notifications.length === 0 ? (
            <p className="text-xs text-slate-400 py-4">
              {isEn ? 'No notifications yet.' : 'Nta menyesha rishya rihari.'}
            </p>
          ) : (
            <div className="space-y-4">
              {notifications.slice(0, 3).map((item) => (
                <div
                  key={item.id}
                  className="pb-3 border-b border-slate-800/70 last:border-b-0 last:pb-0"
                >
                  <div className="flex items-center gap-2 text-xs text-slate-400">
                    {item.category === 'copyright' ? (
                      <ShieldAlert className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    ) : (
                      <TrendingUp className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                    )}
                    <span className="capitalize">{item.category.replace('_', ' ')}</span>
                    <span aria-hidden="true">·</span>
                    <span>{item.createdAtLabel || (isEn ? 'Recent' : 'Vuba')}</span>
                  </div>
                  <div className="text-sm font-medium text-slate-100 mt-1">{item.title}</div>
                  <p className="text-xs text-slate-400 mt-0.5 line-clamp-2">{item.message}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </AppShell>
  );
}
