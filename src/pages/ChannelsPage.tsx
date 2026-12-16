import { useState, type FormEvent } from 'react';
import { CheckCircle2, Search, Tv, Trash2 } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { YouTubeConnectButton } from '../components/YouTubeConnectButton';
import { useWorkspace } from '../context/WorkspaceContext';
import { apiFetch } from '../lib/apiClient';
import {
  computeChannelHealthScore,
  formatCompactNumber,
  type VideoMetricInput,
} from '../utils/analyticsLogic';

export default function ChannelsPage() {
  const {
    channels,
    activeChannel,
    setActiveChannelId,
    saveConnectedChannel,
    removeChannel,
    youtubeStatus,
    aiLanguage,
  } = useWorkspace();
  const isEn = aiLanguage === 'en';

  const [lookupQuery, setLookupQuery] = useState('');
  const [lookingUp, setLookingUp] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [lookupNotice, setLookupNotice] = useState<string | null>(null);
  const [removingChannelId, setRemovingChannelId] = useState<string | null>(null);

  const handlePublicLookup = async (e: FormEvent) => {
    e.preventDefault();
    if (!lookupQuery.trim()) {
      setLookupError(
        isEn
          ? 'Enter a YouTube channel URL, @handle, or ID (UC...).'
          : 'Andika link ya shene ya YouTube, @izina, cyangwa ID (UC...).',
      );
      return;
    }
    setLookingUp(true);
    setLookupError(null);
    setLookupNotice(null);

    try {
      const resp = await apiFetch(
        `/api/youtube/public-channel?q=${encodeURIComponent(lookupQuery.trim())}`,
      );
      const data = (await resp.json()) as {
        error?: string;
        channel?: {
          youtubeChannelId: string;
          title: string;
          handle: string;
          subscriberCount: number;
          viewCount: number;
          videoCount: number;
          isAuthorized: boolean;
        };
        videos?: VideoMetricInput[];
      };

      if (!resp.ok || !data.channel) {
        setLookupError(
          data.error ||
            (isEn
              ? 'Could not find that YouTube channel.'
              : 'Ntibyashobotse kubona iyo shene ya YouTube.'),
        );
        return;
      }

      const fetchedVideos = data.videos ?? [];
      const totalViews = fetchedVideos.reduce((sum, v) => sum + v.views, 0);
      const totalEngagement = fetchedVideos.reduce((sum, v) => sum + v.likes + v.comments, 0);
      const avgEngagementRate =
        totalViews > 0 ? Number(((totalEngagement / totalViews) * 100).toFixed(2)) : 0;

      const health = computeChannelHealthScore({
        avgCtr: 0,
        avgRetention: 0,
        uploadsLast30Days: fetchedVideos.length,
        avgEngagementRate,
      });

      await saveConnectedChannel(
        {
          youtubeChannelId: data.channel.youtubeChannelId,
          title: data.channel.title,
          handle: data.channel.handle,
          subscriberCount: data.channel.subscriberCount,
          viewCount: data.channel.viewCount,
          videoCount: data.channel.videoCount,
          watchTimeHours: 0,
          avgCtr: 0,
          avgRetention: 0,
          healthScore: health,
          isAuthorized: data.channel.isAuthorized,
        },
        fetchedVideos,
      );

      setLookupNotice(
        isEn
          ? `Channel "${data.channel.title}" was added to your account.`
          : `Shene "${data.channel.title}" yongewe muri konti yawe.`,
      );
      setLookupQuery('');
    } catch (err) {
      setLookupError(
        err instanceof Error
          ? err.message
          : isEn
            ? 'Channel lookup failed.'
            : 'Gushaka shene byanze.',
      );
    } finally {
      setLookingUp(false);
    }
  };

  return (
    <AppShell
      title={isEn ? 'My YouTube Channels' : 'Shene Zanjye za YouTube'}
      subtitle={
        isEn
          ? 'Connect your YouTube account with Google OAuth 2.0 or track public channels.'
          : 'Huza konti yawe ya YouTube ukoresheje Google OAuth 2.0 cyangwa ukurikirane shene rusange.'
      }
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 p-6 rounded-xl bg-[#0E1525] border border-slate-800/80 space-y-4">
          <div className="flex items-center gap-2.5">
            <Tv className="w-5 h-5 text-red-400" />
            <h2 className="text-base font-semibold text-slate-100">
              {isEn ? 'Connect YouTube Account (OAuth)' : 'Guhuza Konti ya YouTube (OAuth)'}
            </h2>
          </div>
          <p className="text-sm text-slate-400 leading-relaxed">
            {isEn
              ? 'Authorize read-only access ('
              : 'Huza konti yawe ukoresheje uburenganzira bwo gusoma gusa ('}
            <code className="text-xs font-mono text-slate-300">youtube.readonly</code>{' '}
            {isEn ? 'and' : 'na'}{' '}
            <code className="text-xs font-mono text-slate-300">yt-analytics.readonly</code>)
            {isEn
              ? ' to load watch time, retention, and subscriber analytics.'
              : ' kugira ngo ubone amasaha yo kurebwa, retention, n’abiyandikishije.'}
          </p>

          <YouTubeConnectButton />

          <div className="pt-3 border-t border-slate-800/80 text-xs text-slate-400 space-y-1">
            <div>
              {isEn ? 'OAuth Status: ' : 'Imiterere ya OAuth: '}
              <span className={youtubeStatus.oauthConfigured ? 'text-emerald-400' : 'text-amber-300'}>
                {youtubeStatus.oauthConfigured
                  ? isEn
                    ? 'GOOGLE_CLIENT_ID & SECRET configured'
                    : 'GOOGLE_CLIENT_ID & SECRET biraboneka'
                  : isEn
                    ? 'Waiting for GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET'
                    : 'Tegereje GOOGLE_CLIENT_ID na GOOGLE_CLIENT_SECRET'}
              </span>
            </div>
            <div className="break-all">
              {isEn ? 'Authorized Redirect URI: ' : 'Redirect URI Yemejwe: '}
              <code className="font-mono text-slate-300">{youtubeStatus.redirectUri}</code>
            </div>
          </div>
        </div>

        <div className="lg:col-span-6 p-6 rounded-xl bg-[#0E1525] border border-slate-800/80 space-y-4">
          <h2 className="text-base font-semibold text-slate-100">
            {isEn ? 'Add Public Channel' : 'Ongeramo Shene Rusange'}
          </h2>
          <p className="text-sm text-slate-400">
            {isEn
              ? 'Fetch public metrics for any YouTube channel from YouTube Data API v3.'
              : 'Zana imibare rusange ya shene iyo ari yo yose uvanye kuri YouTube Data API v3.'}
          </p>
          <form onSubmit={handlePublicLookup} className="space-y-3">
            <div>
              <label htmlFor="channel-lookup" className="block text-xs font-medium text-slate-300 mb-1.5">
                {isEn ? 'Channel URL, @handle, or ID' : 'Link ya Shene, @izina, cyangwa ID'}
              </label>
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-slate-500 absolute left-3 top-3" />
                  <input
                    id="channel-lookup"
                    type="text"
                    value={lookupQuery}
                    onChange={(e) => setLookupQuery(e.target.value)}
                    placeholder={
                      isEn ? 'https://youtube.com/@handle or UC...' : 'https://youtube.com/@izina cyangwa UC...'
                    }
                    className="w-full pl-10 pr-3.5 py-2.5 rounded-lg bg-[#070B14] border border-slate-700 text-sm text-slate-100 focus:outline-none focus:border-blue-500"
                  />
                </div>
                <button
                  type="submit"
                  disabled={lookingUp}
                  className="px-4 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-sm font-medium text-white whitespace-nowrap"
                >
                  {lookingUp ? (isEn ? 'Loading...' : 'Birashakwa...') : isEn ? 'Add Channel' : 'Zana Shene'}
                </button>
              </div>
            </div>
            {lookupError && (
              <p role="alert" className="text-xs text-amber-300">
                {lookupError}
              </p>
            )}
            {lookupNotice && (
              <p role="status" className="text-xs text-emerald-400">
                {lookupNotice}
              </p>
            )}
          </form>
        </div>
      </div>

      <section className="mt-8">
        <h2 className="text-base font-semibold text-slate-100 mb-4">
          {isEn ? 'Saved Channels' : 'Shene Zibitswe'}
        </h2>
        {channels.length === 0 ? (
          <div className="p-6 rounded-xl bg-[#0E1525] border border-slate-800/80 text-xs text-slate-400">
            {isEn
              ? 'No channels saved yet. Connect your YouTube account or add a public channel above.'
              : 'Nta shene irabikwa. Huza konti yawe ya YouTube cyangwa wongereho shene rusange hejuru.'}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {channels.map((ch) => {
              const isSelected = ch.id === activeChannel?.id;
              const handleRemove = async () => {
                const confirmed = window.confirm(isEn
                  ? `Remove ${ch.title} from your saved channels?`
                  : `Urashaka gukura ${ch.title} muri shene zibitswe?`);
                if (!confirmed) return;
                setRemovingChannelId(ch.id);
                try { await removeChannel(ch.id); }
                catch (error) { setLookupError(error instanceof Error ? error.message : (isEn ? 'Could not remove channel.' : 'Ntibyashobotse gukuraho shene.')); }
                finally { setRemovingChannelId(null); }
              };
              return (
                <div
                  key={ch.id}
                  className={`p-5 rounded-xl bg-[#0E1525] border transition-colors ${
                    isSelected ? 'border-blue-500/70' : 'border-slate-800/80'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="text-base font-semibold text-slate-100">{ch.title}</div>
                      <div className="text-xs text-slate-400 mt-0.5 flex items-center gap-1.5">
                        <span>{ch.handle}</span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {ch.isAuthorized
                            ? isEn
                              ? 'Authorized'
                              : 'Yemejwe'
                            : isEn
                              ? 'Public'
                              : 'Rusange'}
                        </span>
                      </div>
                    </div>
                    {isSelected && <CheckCircle2 className="w-4 h-4 text-blue-400 shrink-0" />}
                  </div>

                  <div className="grid grid-cols-3 gap-2 mt-4 pt-4 border-t border-slate-800/80 text-xs">
                    <div>
                      <div className="text-slate-400">Subscribers</div>
                      <div className="font-mono tabular-nums text-slate-100 font-medium mt-0.5">
                        {formatCompactNumber(ch.subscriberCount)}
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-400">Views</div>
                      <div className="font-mono tabular-nums text-slate-100 font-medium mt-0.5">
                        {formatCompactNumber(ch.viewCount)}
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-400">{isEn ? 'Videos' : 'Amashusho'}</div>
                      <div className="font-mono tabular-nums text-slate-100 font-medium mt-0.5">
                        {ch.videoCount}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setActiveChannelId(ch.id)}
                    className={`mt-4 w-full py-2 px-3 rounded-lg text-xs font-medium transition-colors ${
                      isSelected
                        ? 'bg-blue-600/20 text-blue-300 border border-blue-500/30'
                        : 'bg-[#070B14] hover:bg-slate-800 text-slate-200 border border-slate-700'
                    }`}
                  >
                    {isSelected
                      ? isEn
                        ? 'Currently Active'
                        : 'Iri Gukoreshwa Ubu'
                      : isEn
                        ? 'Select This Channel'
                        : 'Hitamo Iyi Shene'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleRemove()}
                    disabled={removingChannelId === ch.id}
                    className="mt-2 w-full inline-flex items-center justify-center gap-2 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs font-semibold text-red-200 hover:bg-red-500/20 disabled:opacity-50"
                  >
                    <Trash2 className="h-4 w-4 text-white" />
                    {removingChannelId === ch.id
                      ? (isEn ? 'Removing...' : 'Birakurwaho...')
                      : (isEn ? 'Remove Channel' : 'Kuraho Shene')}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </AppShell>
  );
}
