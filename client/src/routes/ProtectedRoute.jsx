import { Navigate, Outlet } from 'react-router-dom';
import { LoadingState } from '../components/States';
import { useAuth } from '../hooks/useAuth';
import { ROLE_HOME_ROUTES } from '../utils/constants';

export function ProtectedRoute({ allowedRoles = null }) {
  const { user, loading, isAuthenticated } = useAuth();

  if (loading) {
    return <LoadingState message="Verifying session..." />;
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return <Navigate to={ROLE_HOME_ROUTES[user.role] || '/transparency'} replace />;
  }

  return <Outlet />;
}
