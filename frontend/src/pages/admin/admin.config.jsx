import { ROLE_ADMIN } from '@/app/auth/authLogic';
import ChatReviews from './ChatReviews';
import Dashboard from './Dashboard';
import Lawyers from './Lawyers';
import Moderation from './Moderation';
import Newsletter from './Newsletter';
import Users from './Users';

// L'API vérifie aussi le rôle Admin à chaque appel : cette garde évite seulement d'afficher une page vide.
export default [
  { path: '/admin', element: <Dashboard /> },
  { path: '/admin/avis', element: <ChatReviews /> },
  { path: '/admin/avocats', element: <Lawyers /> },
  { path: '/admin/moderation', element: <Moderation /> },
  { path: '/admin/utilisateurs', element: <Users /> },
  { path: '/admin/lettre', element: <Newsletter /> },
].map((route) => ({ ...route, role: ROLE_ADMIN }));
