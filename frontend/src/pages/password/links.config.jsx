import NewsletterLink from '@/pages/newsletter/NewsletterLink';
import ForgotPassword from './ForgotPassword';
import ResetPassword from './ResetPassword';

// Pages ouvertes depuis un e-mail (ou avant la connexion). Leurs adresses sont écrites dans EmailTemplates.cs.
export default [
  { path: '/mot-de-passe-oublie', element: <ForgotPassword /> },
  { path: '/nouveau-mot-de-passe', element: <ResetPassword /> },
  { path: '/lettre', element: <NewsletterLink /> },
].map((route) => ({ ...route, public: true }));
