import { Route, Routes } from 'react-router-dom';
import RequireAuth from '@/app/auth/RequireAuth.jsx';
import routes from './config.jsx';

// Une route est libre si elle porte `public` ou `auth` (pages de connexion / d'inscription) ;
// toutes les autres exigent une session ouverte ; `role` réserve la page à un profil.
const guard = (route) =>
  route.public || route.auth ? (
    route.element
  ) : (
    <RequireAuth role={route.role}>{route.element}</RequireAuth>
  );

function Routing() {
  return (
    <Routes>
      {routes.map((route) => (
        <Route key={route.path} path={route.path} element={guard(route)}>
          {route.children?.map((child) => (
            <Route
              key={`${route.path}${child.path}`}
              path={child.path}
              element={guard(child)}
            />
          ))}
        </Route>
      ))}
    </Routes>
  );
}

export default Routing;
