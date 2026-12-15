import { type ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useWorkspace } from '../context/WorkspaceContext';
import { BilingualPillToggle } from './BilingualPillToggle';
import { BrandLogo } from './Logo';

export function RequireWorkspace({ children }: { children: ReactNode }) {
  const { authReady, user, aiLanguage } = useWorkspace();
  const isEn = aiLanguage === 'en';
  const location = useLocation();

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

  return <>{children}</>;
}
