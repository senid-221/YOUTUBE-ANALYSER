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
      popup.document.title = 'CreatorPilot AI · Secure YouTube connection';
      popup.document.documentElement.style.background = '#070B14';
      popup.document.body.style.cssText = 'margin:0;min-height:100vh;background:#070B14;color:#e2e8f0;font-family:system-ui,-apple-system,sans-serif;display:grid;place-items:center;';
      popup.document.body.innerHTML = `
        <main style="width:min(340px,calc(100% - 40px));padding:32px 24px;text-align:center;border:1px solid rgba(59,130,246,.25);border-radius:20px;background:#0E1525;box-sizing:border-box">
          <div style="font-size:34px;margin-bottom:14px;animation:toolturn 3s linear infinite">🛠️</div>
          <div style="font-size:11px;letter-spacing:3px;font-weight:700;color:#93c5fd;margin-bottom:12px">CREATORPILOT AI</div>
          <div style="font-size:17px;font-weight:650;margin-bottom:8px">Preparing Google connection</div>
          <p style="font-size:13px;line-height:1.6;color:#94a3b8;margin:0">A secure Google authorization window is opening. Please wait…</p>
          <div style="height:3px;background:#1e293b;border-radius:8px;overflow:hidden;margin:22px auto 0;max-width:150px"><div style="height:100%;width:45%;background:linear-gradient(90deg,#2563eb,#67e8f9);animation:loadbar 1.4s ease-in-out infinite"></div></div>
        </main>
        <style>@keyframes toolturn{to{transform:rotate(360deg)}}@keyframes loadbar{0%{transform:translateX(-110%)}100%{transform:translateX(230%)}}</style>
      `;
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
