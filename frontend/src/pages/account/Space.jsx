import { Navigate } from 'react-router-dom';
import { useAuth } from '@/app/auth/AuthContext.jsx';
import { ROLE_ADMIN, ROLE_LAWYER, hasRole } from '@/app/auth/authLogic';

/**
 * Pages de « Mon espace » : l'avocat et le citoyen partagent les adresses, pas le contenu.
 * L'administrateur a les siennes sous /admin.
 */
export default function Space({ lawyer, citizen }) {
  const { user } = useAuth();
  if (hasRole(user, ROLE_ADMIN)) return <Navigate to="/admin" replace />;
  const page = hasRole(user, ROLE_LAWYER) ? lawyer : citizen;
  return page ?? <Navigate to="/espace" replace />;
}
