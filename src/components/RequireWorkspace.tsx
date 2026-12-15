import { useState, type ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { MailCheck, RefreshCw, LogOut } from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import { logOutUser, refreshCurrentUser, resendVerificationEmail } from '../lib/firebase';
import { BilingualPillToggle } from './BilingualPillToggle';
import { BrandLogo } from './Logo';

export function RequireWorkspace({ children }: { children: ReactNode }) {
  const { authReady, user, reloadWorkspace, aiLanguage } = useWorkspace();
  const isEn = aiLanguage === 'en';
  const location = useLocation();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#070B14] flex items-center justify-center text-slate-400 text-sm">
        {isEn ? 'Loading your account...' : 'Gufungura konti yawe...'}
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  if (!user.emailVerified) {
    const handleResend = async () => {
      setBusy(true);
      setError(null);
      setNotice(null);
      try {
        await resendVerificationEmail();
        setNotice(
          isEn
            ? `Verification link sent to ${user.email}. Check your inbox or spam folder.`
            : `Ihuza ryo kwemeza imeyili ryoherejwe kuri ${user.email}. Reba muri inbox cyangwa spam.`,
        );
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : isEn
              ? 'Failed to resend verification email.'
              : 'Kohereza imeyili yo kwemeza byanze.',
        );
      } finally {
        setBusy(false);
      }
    };

    const handleRefresh = async () => {
      setBusy(true);
      setError(null);
      setNotice(null);
      try {
        const refreshed = await refreshCurrentUser();
        if (refreshed?.emailVerified) {
          await reloadWorkspace();
        } else {
          setNotice(
            isEn
              ? 'Your email is not verified yet. Open the link sent to your inbox, then try again.'
              : 'Imeyili yawe ntiremezwa. Fungura ihuza ryoherejwe muri imeyili hanyuma wongere ugerageze.',
          );
        }
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : isEn
              ? 'Could not check email verification status.'
              : 'Ntibyashobotse kugenzura ko imeyili yemejwe.',
        );
      } finally {
        setBusy(false);
      }
    };

    return (
      <div className="min-h-screen bg-[#070B14] text-slate-100 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-[#0E1525] border border-slate-800 rounded-xl p-7 space-y-5">
          <div className="flex items-center justify-between gap-3">
            <BrandLogo />
            <BilingualPillToggle compact />
          </div>
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-blue-400 text-sm font-medium">
              <MailCheck className="w-4 h-4" />
              <span>{isEn ? 'Email Verification Required' : 'Kwemeza Imeyili Birakenewe'}</span>
            </div>
            <h1 className="text-xl font-semibold text-slate-50">
              {isEn
                ? 'Verify your email to access the workspace'
                : 'Emeza imeyili yawe kugira ngo ukoreshe urubuga'}
            </h1>
            <p className="text-sm text-slate-400 leading-relaxed">
              {isEn ? 'We sent a verification link to ' : 'Twohereje ihuza ryo kwemeza kuri '}
              <span className="text-slate-200 font-medium">{user.email}</span>.{' '}
              {isEn
                ? 'Verify your email before connecting channels, billing, or running AI tools.'
                : 'Emeza imeyili yawe mbere yo guhuza shene, kwishyura, cyangwa gukoresha ibikoresho bya AI.'}
            </p>
          </div>

          {notice && (
            <div
              role="status"
              className="p-3 rounded-lg bg-emerald-950/50 border border-emerald-800/70 text-xs text-emerald-200"
            >
              {notice}
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="p-3 rounded-lg bg-red-950/50 border border-red-800/70 text-xs text-red-200"
            >
              {error}
            </div>
          )}

          <div className="space-y-2.5">
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleRefresh()}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-sm font-medium text-white transition-colors"
            >
              <RefreshCw className="w-4 h-4" />
              <span>{isEn ? 'I Have Verified My Email' : 'Namaze Kwemeza Imeyili'}</span>
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleResend()}
              className="w-full px-4 py-2.5 rounded-lg border border-slate-700 bg-[#070B14] hover:bg-slate-800 disabled:opacity-60 text-xs font-medium text-slate-200 transition-colors"
            >
              {isEn ? 'Resend Verification Email' : 'Ongera Wohereze Imeyili yo Kwemeza'}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void logOutUser()}
              className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs text-slate-400 hover:text-slate-200"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>{isEn ? 'Sign Out' : 'Sohoka'}</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
