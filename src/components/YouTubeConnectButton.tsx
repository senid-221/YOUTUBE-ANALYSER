import { useEffect, useRef, useState } from 'react';
import { ExternalLink, Link2, Unplug } from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import { apiFetch } from '../lib/apiClient';
import { Classic } from './loading-ui/classic';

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

    // Open the popup directly inside the click event. Opening it after an
    // awaited API request is blocked by several mobile browsers.
    const popup = window.open('about:blank', 'youtube_oauth_popup', 'width=600,height=720');
    if (popup) {
      popupRef.current = popup;
      popup.document.title = 'Connecting to Google…';
      popup.document.body.innerHTML = '<p style="font-family:system-ui;padding:24px;color:#334155">Connecting securely to Google…</p>';
    }

    try {
      const response = await apiFetch('/api/oauth/youtube/url');
      const data = (await response.json()) as { url?: string; error?: string };
      if (!response.ok || !data.url) {
        if (popup && !popup.closed) popup.close();
        popupRef.current = null;
        setConnecting(false);
        setError(
          data.error ||
            (isEn
              ? 'Google OAuth is not configured. Check GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET.'
              : 'Google OAuth ntabwo yashyizweho neza. Reba GOOGLE_CLIENT_ID na GOOGLE_CLIENT_SECRET.'),
        );
        return;
      }

      if (popup && !popup.closed) {
        popup.location.replace(data.url);
        stopPolling();
        pollTimerRef.current = window.setInterval(async () => {
          if (!popup.closed) return;
          stopPolling();
          popupRef.current = null;
          setConnecting(false);
          await refreshYouTubeStatus();
        }, 500);
      } else {
        // Same-tab fallback for browsers that block popups. The callback
        // route returns the user to /channels and the app reloads connection status.
        popupRef.current = null;
        window.location.assign(data.url);
      }
    } catch (err) {
      if (popup && !popup.closed) popup.close();
      popupRef.current = null;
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

  if (youtubeStatus.connected) {
    return (
      <div className="flex flex-wrap items-center gap-3">
        <span className="text-sm text-emerald-400 font-medium">
          {isEn ? 'Connected' : 'Yahujwe'}
          {youtubeStatus.googleEmail ? ` (${youtubeStatus.googleEmail})` : ''}
        </span>
        <button
          type="button"
          onClick={() => void disconnectYouTube()}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-700 bg-slate-900 hover:bg-slate-800 text-xs font-medium text-slate-200 transition-colors whitespace-nowrap"
        >
          <Unplug className="w-3.5 h-3.5 text-slate-400" />
          <span>{isEn ? 'Disconnect YouTube' : 'Hagarika Guhuza YouTube'}</span>
        </button>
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
        {connecting ? <Classic className="size-4" /> : <Link2 className="w-4 h-4" />}
        <span>
          {connecting
            ? <span className="inline-flex items-center gap-2"><Classic className="size-4" />{isEn ? 'Waiting for Google approval...' : 'Tegereza kwemeza kuri Google...'}</span>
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
