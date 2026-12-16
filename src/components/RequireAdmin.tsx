import { useEffect, useState, type ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import { apiFetch } from '../lib/apiClient';
import { useWorkspace } from '../context/WorkspaceContext';

export function RequireAdmin({ children }: { children: ReactNode }) {
  const { user, authReady, aiLanguage } = useWorkspace();
  const [checking, setChecking] = useState(true);
  const [allowed, setAllowed] = useState(false);

  useEffect(() => {
    let active = true;
    if (!authReady || !user) return;
    setChecking(true);
    apiFetch('/api/admin/status')
      .then(async (response) => {
        if (!response.ok) return false;
        const data = await response.json() as { isAdmin?: boolean };
        return data.isAdmin === true;
      })
      .then((isAdmin) => { if (active) setAllowed(isAdmin); })
      .catch(() => { if (active) setAllowed(false); })
      .finally(() => { if (active) setChecking(false); });
    return () => { active = false; };
  }, [authReady, user?.uid]);

  const isEn = aiLanguage === 'en';
  if (!authReady || (user && checking)) {
    return <div className="min-h-screen flex items-center justify-center bg-[#070B14] text-sm text-slate-400">{isEn ? 'Verifying administrator access…' : 'Turimo kugenzura uburenganzira bwa admin…'}</div>;
  }
  if (!user) return <Navigate to="/login" replace />;
  if (!allowed) return <Navigate to="/dashboard" replace />;
  return <>{children}</>;
}
