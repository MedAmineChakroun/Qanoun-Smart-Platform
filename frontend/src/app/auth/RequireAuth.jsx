import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from './AuthContext.jsx';
import { hasRole } from './authLogic';

/**
 * Réserve une page aux utilisateurs connectés ; sinon renvoie vers /sign-in, puis revient ici.
 * Avec `role`, la page est réservée à ce profil ; les autres retournent à l'accueil.
 */
export default function RequireAuth({ role, children }) {
  const { isAuthenticated, user } = useAuth();
  const location = useLocation();
  if (!isAuthenticated) {
    return (
      <Navigate
        to="/sign-in"
        replace
        state={{ from: `${location.pathname}${location.search}` }}
      />
    );
  }
  if (role && !hasRole(user, role)) return <Navigate to="/" replace />;
  return children;
}
