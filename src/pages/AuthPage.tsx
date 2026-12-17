import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { KeyRound, Mail } from 'lucide-react';
import { Classic } from '../components/loading-ui/classic';
import { BilingualPillToggle } from '../components/BilingualPillToggle';
import { BrandLogo } from '../components/Logo';
import { useWorkspace } from '../context/WorkspaceContext';

export default function AuthPage({ mode }: { mode: 'login' | 'register' }) {
  const navigate = useNavigate();
  const { aiLanguage } = useWorkspace();
  const isEn = aiLanguage === 'en';
  const redirectTarget = '/channels/analyzer';

  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showReset, setShowReset] = useState(false);
  const [resetToken, setResetToken] = useState<string | null>(() => new URLSearchParams(window.location.search).get('resetToken'));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const handleGoogleSignIn = async () => {
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      window.location.assign(`/api/auth/google?returnTo=${encodeURIComponent(redirectTarget)}`);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isEn
            ? 'Google sign-in failed. Allow popups in your browser.'
            : 'Kwinjira ukoresheje Google byanze. Emerera popups muri browser yawe.',
      );
    } finally {
      setBusy(false);
    }
  };

  const handleEmailSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    if ((!resetToken && !email.trim()) || ((!showReset || resetToken) && password.length < 6)) {
      setError(
        isEn
          ? 'Enter a valid email and a password of at least 6 characters.'
          : 'Andika imeyili nyayo n’ijambobanga rifite nibura inyuguti 6.',
      );
      return;
    }

    setBusy(true);
    try {
      if (resetToken) {
        const response = await fetch('/api/auth/password/reset', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({ token: resetToken, password }),
        });
        const result = await response.json() as { error?: string; message?: string };
        if (!response.ok) throw new Error(result.error || 'Password reset failed.');
        setNotice(result.message || (isEn ? 'Password updated.' : 'Ijambobanga ryahinduwe.'));
        setResetToken(null);
        window.history.replaceState({}, '', '/login');
      } else if (showReset) {
        const response = await fetch('/api/auth/password/forgot', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({ email: email.trim() }),
        });
        const result = await response.json() as { error?: string; message?: string };
        if (!response.ok) throw new Error(result.error || 'Password recovery failed.');
        setNotice(result.message || (isEn ? 'Check your email for a reset link.' : 'Reba imeyili yawe ku ihuza ryo guhindura ijambobanga.'));
        setShowReset(false);
      } else if (mode === 'register') {
        if (!displayName.trim()) {
          setError(
            isEn
              ? 'Enter your name or channel name.'
              : 'Andika izina ryawe cyangwa irya shene yawe.',
          );
          setBusy(false);
          return;
        }
        const response = await fetch('/api/auth/password/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({ email: email.trim(), password, displayName: displayName.trim() }),
        });
        const result = await response.json() as { error?: string; message?: string };
        if (!response.ok) throw new Error(result.error || 'Account registration failed.');
        setNotice(result.message || (isEn ? 'Check your email to verify your account.' : 'Reba imeyili yawe wemeze konti.'));
      } else {
        const response = await fetch('/api/auth/password/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({ email: email.trim(), password }),
        });
        const result = await response.json() as { error?: string };
        if (!response.ok) throw new Error(result.error || 'Sign in failed.');
        navigate(redirectTarget, { replace: true });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : isEn ? 'Sign in failed.' : 'Kwinjira byanze.';
      setError(msg);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#070B14] text-slate-100 flex flex-col justify-between p-6">
      <div className="max-w-md w-full mx-auto pt-6 sm:pt-8 pb-12">
        <div className="mb-8 flex items-center justify-between gap-2">
          <Link to="/" className="shrink-0">
            <BrandLogo />
          </Link>
          <div className="flex items-center gap-2 shrink-0">
            <BilingualPillToggle compact />
            <Link
              to="/"
              className="text-xs text-slate-400 hover:text-slate-200 whitespace-nowrap"
            >
              {isEn ? 'Home' : 'Ahabanza'}
            </Link>
          </div>
        </div>

        <div className="bg-[#0E1525] border border-slate-800 rounded-xl p-6 sm:p-8 space-y-6">
          <div>
            <h1 className="text-2xl font-semibold text-slate-50">
              {resetToken
                ? isEn ? 'Choose a New Password' : 'Hitamo Ijambobanga Rishya'
                : showReset
                ? isEn
                  ? 'Reset Password'
                  : 'Hindura Ijambobanga'
                : mode === 'register'
                  ? isEn
                    ? 'Create CreatorPilot Account'
                    : 'Fungura Konti ya CreatorPilot'
                  : isEn
                    ? 'Sign in to CreatorPilot AI'
                    : 'Injira muri CreatorPilot AI'}
            </h1>
            <p className="text-sm text-slate-400 mt-1.5">
              {resetToken
                ? isEn ? 'Enter your new password to finish resetting your account.' : 'Andika ijambobanga rishya urangize guhindura irya konti.'
                : showReset
                ? isEn
                  ? 'We will send a password reset link to your email.'
                  : 'Tuzohereza ihuza ryo guhindura ijambobanga kuri imeyili yawe.'
                : isEn
                  ? 'Sign in to access channel tools, AI intelligence, SEO, and billing.'
                  : 'Injira kugira ngo ukoreshe ibikoresho bya shene, SEO, no kwishyura.'}
            </p>
          </div>

          {!showReset && !resetToken && (
            <>
              <button
                type="button"
                onClick={() => void handleGoogleSignIn()}
                disabled={busy}
                className="w-full flex items-center justify-center gap-2.5 px-4 py-2.5 rounded-lg bg-white text-slate-900 hover:bg-slate-100 disabled:opacity-60 text-sm font-semibold transition-colors"
              >
                <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                  />
                </svg>
                {busy ? <><Classic className="size-4 text-blue-500" /><span>{isEn ? 'Connecting to Google...' : 'Turimo guhuza na Google...'}</span></> : <span>{isEn ? 'Continue with Google' : 'Komeza na Google'}</span>}
              </button>

              <div className="relative flex items-center py-1">
                <div className="flex-grow border-t border-slate-800" />
                <span className="px-3 text-xs text-slate-500">
                  {isEn ? 'or continue with email' : 'cyangwa ukoreshe imeyili'}
                </span>
                <div className="flex-grow border-t border-slate-800" />
              </div>
            </>
          )}

          <form onSubmit={handleEmailSubmit} className="space-y-4">
            {mode === 'register' && !showReset && (
              <div>
                <label htmlFor="auth-name" className="block text-xs font-medium text-slate-300 mb-1.5">
                  {isEn ? 'Your Name or Channel Name' : 'Izina Ryawe cyangwa Irya Shene'}
                </label>
                <input
                  id="auth-name"
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder={isEn ? 'Channel name' : 'Izina rya shene yawe'}
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#070B14] border border-slate-700 text-sm text-slate-100 focus:outline-none focus:border-blue-500"
                />
              </div>
            )}

            <div>
              <label htmlFor="auth-email" className="block text-xs font-medium text-slate-300 mb-1.5">
                {isEn ? 'Email' : 'Imeyili (Email)'}
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-500 absolute left-3 top-3" />
                <input
                  id="auth-email"
                  type="email"
                  required={!resetToken}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@example.com"
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-lg bg-[#070B14] border border-slate-700 text-sm text-slate-100 focus:outline-none focus:border-blue-500"
                />
              </div>
            </div>

            {(!showReset || Boolean(resetToken)) && (
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label htmlFor="auth-password" className="block text-xs font-medium text-slate-300">
                    {resetToken ? (isEn ? 'New Password' : 'Ijambobanga Rishya') : (isEn ? 'Password' : 'Ijambobanga')}
                  </label>
                  {mode === 'login' && (
                    <button
                      type="button"
                      onClick={() => setShowReset(true)}
                      className="text-xs text-blue-400 hover:text-blue-300"
                    >
                      {isEn ? 'Forgot password?' : 'Wibagiwe ijambobanga?'}
                    </button>
                  )}
                </div>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-slate-500 absolute left-3 top-3" />
                  <input
                    id="auth-password"
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={isEn ? 'At least 6 characters' : 'Nibura inyuguti 6'}
                    className="w-full pl-10 pr-3.5 py-2.5 rounded-lg bg-[#070B14] border border-slate-700 text-sm text-slate-100 focus:outline-none focus:border-blue-500"
                  />
                </div>
              </div>
            )}

            {error && (
              <div role="alert" className="p-3 rounded-lg bg-red-950/50 border border-red-800/70 text-xs text-red-200">
                {error}
              </div>
            )}

            {notice && (
              <div role="status" className="p-3 rounded-lg bg-emerald-950/50 border border-emerald-800/70 text-xs text-emerald-200">
                {notice}
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 px-4 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-sm font-medium text-white transition-colors"
            >
              {busy
                ? <span className="inline-flex items-center justify-center gap-2"><Classic className="size-4" />{isEn ? 'Please wait...' : 'Tegereza gato...'}</span>
                : showReset
                  ? isEn
                    ? 'Send Reset Link'
                    : 'Ohereza Ihuza ryo Guhindura'
                  : mode === 'register'
                    ? isEn
                      ? 'Create Account'
                      : 'Fungura Konti'
                    : isEn
                      ? 'Sign In'
                      : 'Injira'}
            </button>

            {showReset && (
              <button
                type="button"
                onClick={() => { setShowReset(false); setResetToken(null); }}
                className="w-full text-xs text-slate-400 hover:text-slate-200 py-1"
              >
                {isEn ? 'Back to sign in' : 'Subira aho winjirira'}
              </button>
            )}
          </form>

          <div className="pt-4 border-t border-slate-800">
            <p className="text-xs text-center text-slate-400">
              {mode === 'login' ? (
                <>
                  {isEn ? 'New to CreatorPilot AI? ' : 'Uri mushya kuri CreatorPilot AI? '}
                  <Link to="/register" className="text-blue-400 hover:text-blue-300 font-medium">
                    {isEn ? 'Create account' : 'Fungura konti'}
                  </Link>
                </>
              ) : (
                <>
                  {isEn ? 'Already have an account? ' : 'Usanganywe konti? '}
                  <Link to="/login" className="text-blue-400 hover:text-blue-300 font-medium">
                    {isEn ? 'Sign in' : 'Injira'}
                  </Link>
                </>
              )}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
