import { type ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useWorkspace } from '../context/WorkspaceContext';
import { LoadingScreen } from './LoadingScreen';

export function RequireWorkspace({ children }: { children: ReactNode }) {
  const { authReady, user, aiLanguage } = useWorkspace();
  const isEn = aiLanguage === 'en';
  const location = useLocation();

  if (!authReady) {
    return (
      <LoadingScreen
        message={isEn ? 'Loading your account...' : 'Turimo gufungura konti yawe...'}
        detail={isEn ? 'Preparing your CreatorPilot workspace securely.' : 'Turimo gutegura ahakorerwa muri CreatorPilot AI mu mutekano.'}
      />
    );
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  return <>{children}</>;
}
