import { Navigate, Outlet } from 'react-router-dom';
import { AppShell } from '../components/layout/AppShell';
import { ErrorState, LoadingState } from '../components/ui/StatePanel';
import { useAuth } from '../hooks/useAuth';

export function ProtectedRoute() {
  const { user, isLoading, sessionError, refreshSession } = useAuth();

  if (isLoading) {
    return (
      <div className="min-h-screen bg-[#080d1a] flex items-center justify-center">
        <LoadingState message="Verifying NAVORA session..." />
      </div>
    );
  }

  if (sessionError && !user) {
    return (
      <div className="min-h-screen bg-[#080d1a] flex items-center justify-center p-4">
        <div className="max-w-md w-full">
          <ErrorState
            title="NAVORA API temporarily unavailable"
            message={sessionError}
            onRetry={() => void refreshSession()}
          />
        </div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  return (
    <AppShell>
      <Outlet />
    </AppShell>
  );
}
