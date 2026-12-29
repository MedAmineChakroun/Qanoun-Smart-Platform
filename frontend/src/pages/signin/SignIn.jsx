import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@/app/auth/AuthContext.jsx';
import { ROLE_ADMIN, hasRole, validateLogin } from '@/app/auth/authLogic';
import AuthLayout from '@/components/auth/AuthLayout.jsx';
import ErrorBanner from '@/components/auth/ErrorBanner.jsx';
import FormField from '@/components/auth/FormField.jsx';
import { Button } from '@/components/ui/button';

/** Page demandée avant la redirection vers la connexion (toujours une adresse interne), sinon celle du profil. */
export function destinationAfterAuth(location, user) {
  const from = location.state?.from;
  if (
    typeof from === 'string' &&
    from.startsWith('/') &&
    !from.startsWith('//')
  )
    return from;
  return hasRole(user, ROLE_ADMIN) ? '/admin' : '/chat';
}

function SignInPage() {
  const { t } = useTranslation();
  document.title = `${t('auth.signinTitle')} - Qanoun-AI`;
  const { isAuthenticated, user, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [form, setForm] = useState({ email: '', password: '' });
  const [fieldErrors, setFieldErrors] = useState({});
  const [apiErrors, setApiErrors] = useState([]);
  const [loading, setLoading] = useState(false);

  if (isAuthenticated)
    return <Navigate to={destinationAfterAuth(location, user)} replace />;

  const update = (event) =>
    setForm((previous) => ({
      ...previous,
      [event.target.name]: event.target.value,
    }));

  const submit = async (event) => {
    event.preventDefault();
    const errors = validateLogin(form);
    setFieldErrors(errors);
    setApiErrors([]);
    if (Object.keys(errors).length > 0) return;
    setLoading(true);
    try {
      const signedIn = await login(form);
      navigate(destinationAfterAuth(location, signedIn), { replace: true });
    } catch (error) {
      setApiErrors(error.messages ?? ['auth.err.loginFailed']);
      setLoading(false);
    }
  };

  return (
    <AuthLayout
      title={t('auth.signinTitle')}
      subtitle={t('auth.signinSubtitle')}
      footer={
        <>
          {t('auth.noAccount')}{' '}
          <Link
            to="/sign-up"
            state={location.state}
            className="font-medium text-blue-700 hover:underline"
          >
            {t('auth.createAccount')}
          </Link>
        </>
      }
    >
      <form onSubmit={submit} noValidate className="space-y-4">
        {location.state?.passwordChanged && (
          <p role="status" className="text-sm font-medium text-green-700">
            {t('account.reset.done')}
          </p>
        )}
        <ErrorBanner messages={apiErrors} />
        <FormField
          id="email"
          type="email"
          label="auth.email"
          autoComplete="email"
          value={form.email}
          onChange={update}
          error={fieldErrors.email}
        />
        <FormField
          id="password"
          type="password"
          label="auth.password"
          autoComplete="current-password"
          value={form.password}
          onChange={update}
          error={fieldErrors.password}
        />
        <Link
          to="/mot-de-passe-oublie"
          className="inline-block text-sm text-blue-700 hover:underline"
        >
          {t('auth.forgot')}
        </Link>
        <Button type="submit" className="w-full" disabled={loading}>
          {loading ? t('auth.signingIn') : t('auth.signinButton')}
        </Button>
      </form>
    </AuthLayout>
  );
}

export default SignInPage;
