import { useEffect, useRef, useState } from 'react';
import { ExternalLink, Link2, Unplug } from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import { apiFetch } from '../lib/apiClient';

export function YouTubeConnectButton() {
  const { youtubeStatus, refreshYouTubeStatus, disconnectYouTube, aiLanguage } = useWorkspace();
  const isEn = aiLanguage === 'en';
  const [connecting, setConnecting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const popupRef = useRef<Window | null>(null);
  const pollTimerRef = useRef<number | null>(null);

  const stopPolling = () => {
    if (pollTimerRef.current !== null) {
      window.clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  };

  useEffect(() => {
    const handleMessage = async (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      if (!popupRef.current || event.source !== popupRef.current) return;

      if (event.data?.type === 'OAUTH_AUTH_SUCCESS') {
        stopPolling();
        popupRef.current = null;
        setConnecting(false);
        setError(null);
        await refreshYouTubeStatus();
      } else if (event.data?.type === 'OAUTH_AUTH_ERROR') {
        stopPolling();
        popupRef.current = null;
        setConnecting(false);
        setError(event.data.error || (isEn ? 'YouTube connection failed.' : 'Guhuza na YouTube byanze.'));
      }
    };

    window.addEventListener('message', handleMessage);
    return () => {
      window.removeEventListener('message', handleMessage);
      stopPolling();
    };
  }, [refreshYouTubeStatus, isEn]);

  const handleConnect = async () => {
    setError(null);
    setConnecting(true);
    try {
      const response = await apiFetch('/api/oauth/youtube/url');
      const data = (await response.json()) as { url?: string; error?: string };
      if (!response.ok || !data.url) {
        setConnecting(false);
        setError(
          data.error ||
            (isEn
              ? 'Google OAuth is not configured yet. Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in Settings > Secrets.'
              : 'Google OAuth ntabwo irashyirwaho. Ongeramo GOOGLE_CLIENT_ID na GOOGLE_CLIENT_SECRET muri Settings > Secrets.'),
        );
        return;
      }

      const popup = window.open(data.url, 'youtube_oauth_popup', 'width=600,height=720');
      if (!popup) {
        setConnecting(false);
        setError(
          isEn
            ? 'Google sign-in popup was blocked by your browser. Allow popups to connect YouTube.'
            : 'Idirishya rya Google ryafunzwe na browser. Emerera popups kugira ngo uhuze YouTube.',
        );
        return;
      }

      popupRef.current = popup;
      stopPolling();
      pollTimerRef.current = window.setInterval(async () => {
        if (!popup.closed) return;
        stopPolling();
        popupRef.current = null;
        setConnecting(false);
        await refreshYouTubeStatus();
      }, 500);
    } catch (err) {
      setConnecting(false);
      setError(
        err instanceof Error
          ? err.message
          : isEn
            ? 'Could not start YouTube connection.'
            : 'Ntibyashobotse gutangira guhuza YouTube.',
      );
    }
  };

  const handleReconnect = async () => {
    setError(null);
    setConnecting(true);
    try {
      await disconnectYouTube();
      await handleConnect();
    } catch (err) {
      setConnecting(false);
      setError(err instanceof Error ? err.message : (isEn ? 'Could not refresh YouTube permissions.' : 'Ntibyashobotse kuvugurura uburenganzira bwa YouTube.'));
    }
  };

  if (youtubeStatus.connected) {
    return (
      <div className="flex flex-wrap items-center gap-3">
        <span className="text-sm text-emerald-400 font-medium">
          {isEn ? 'Connected' : 'Yahujwe'}
          {youtubeStatus.googleEmail ? ` (${youtubeStatus.googleEmail})` : ''}
        </span>
        <button
          type="button"
          onClick={() => void handleReconnect()}
          disabled={connecting}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-blue-700 bg-blue-950/50 hover:bg-blue-900 disabled:opacity-60 text-xs font-medium text-blue-200 transition-colors whitespace-nowrap"
        >
          <Link2 className="w-3.5 h-3.5" />
          <span>{connecting ? (isEn ? 'Reconnecting...' : 'Irongera guhuza...') : (isEn ? 'Reconnect / Refresh Access' : 'Ongera uhuze / Vugurura uburenganzira')}</span>
        </button>
        <button
          type="button"
          onClick={() => void disconnectYouTube()}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-700 bg-slate-900 hover:bg-slate-800 text-xs font-medium text-slate-200 transition-colors whitespace-nowrap"
        >
          <Unplug className="w-3.5 h-3.5 text-slate-400" />
          <span>{isEn ? 'Disconnect' : 'Hagarika'}</span>
        </button>
        {error && <p role="alert" className="w-full text-xs text-amber-300">{error}</p>}
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <button
        type="button"
        onClick={() => void handleConnect()}
        disabled={connecting}
        className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-red-600 hover:bg-red-500 disabled:opacity-60 text-sm font-medium text-white transition-colors whitespace-nowrap"
      >
        <Link2 className="w-4 h-4" />
        <span>
          {connecting
            ? isEn
              ? 'Approve in Google popup...'
              : 'Tegereza wemere muri Google...'
            : isEn
              ? 'Connect YouTube Account'
              : 'Huza Konti ya YouTube'}
        </span>
        <ExternalLink className="w-3.5 h-3.5 opacity-80" />
      </button>
      {error && (
        <p role="alert" className="text-xs text-amber-300 max-w-xl leading-relaxed">
          {error}
        </p>
      )}
    </div>
  );
}
