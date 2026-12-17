import { type ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useWorkspace } from '../context/WorkspaceContext';

export function RequireWorkspace({ children }: { children: ReactNode }) {
  const { authReady, user } = useWorkspace();
  const location = useLocation();

  // Keep the authentication gate visually quiet and lightweight.
  // Workspace data loads separately after the session is confirmed.
  if (!authReady) {
    return (
      <main
        className="min-h-screen bg-[#070B14] flex items-center justify-center"
        role="status"
        aria-label="Checking session"
      >
        <span className="h-6 w-6 rounded-full border-2 border-cyan-300/25 border-t-cyan-300 animate-spin" />
      </main>
    );
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  return <>{children}</>;
}
