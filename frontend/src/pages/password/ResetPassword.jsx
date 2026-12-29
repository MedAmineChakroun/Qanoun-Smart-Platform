import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { resetPassword } from '@/app/account/accountApi';
import { newPasswordErrors, parseSecretLink } from '@/app/account/accountLogic';
import { useAuth } from '@/app/auth/AuthContext.jsx';
import useAction from '@/app/useAction';
import AuthLayout from '@/components/auth/AuthLayout.jsx';
import ErrorBanner from '@/components/auth/ErrorBanner.jsx';
import FormField from '@/components/auth/FormField.jsx';
import { Button } from '@/components/ui/button';

/** Lien reçu par e-mail : choisir un nouveau mot de passe, puis se connecter. */
export default function ResetPassword() {
  const { t } = useTranslation();
  document.title = `${t('account.reset.title')} - Qanoun-AI`;
  const { hash } = useLocation();
  const { email, token } = parseSecretLink(hash);
  const { logout } = useAuth();
  const navigate = useNavigate();
  const { busy, errors, run } = useAction();
  const [form, setForm] = useState({ password: '', confirm: '' });
  const [fieldErrors, setFieldErrors] = useState({});

  const update = (event) =>
    setForm((old) => ({ ...old, [event.target.name]: event.target.value }));

  const submit = async (event) => {
    event.preventDefault();
    const problems = newPasswordErrors(form);
    setFieldErrors(problems);
    if (Object.keys(problems).length > 0) return;
    const done = await run(() =>
      resetPassword({ email, token, password: form.password }),
    );
    if (!done) return;
    logout();
    navigate('/sign-in', { replace: true, state: { passwordChanged: true } });
  };

  const newLink = (
    <Link
      to="/mot-de-passe-oublie"
      className="font-medium text-blue-700 hover:underline"
    >
      {t('account.reset.askAgain')}
    </Link>
  );

  return (
    <AuthLayout title={t('account.reset.title')} footer={newLink}>
      {email && token ? (
        <form onSubmit={submit} noValidate className="space-y-4">
          <p className="text-sm text-gray-700">
            {t('auth.email')} : <bdi className="font-medium">{email}</bdi>
          </p>
          <ErrorBanner messages={errors} />
          <FormField
            id="password"
            type="password"
            label="account.newPassword"
            hint="auth.passwordHint"
            autoComplete="new-password"
            value={form.password}
            onChange={update}
            error={fieldErrors.password}
          />
          <FormField
            id="confirm"
            type="password"
            label="auth.confirm"
            autoComplete="new-password"
            value={form.confirm}
            onChange={update}
            error={fieldErrors.confirm}
          />
          <Button type="submit" className="w-full" disabled={busy}>
            {t('account.changePassword')}
          </Button>
        </form>
      ) : (
        <ErrorBanner messages={['auth.err.linkInvalid']} />
      )}
    </AuthLayout>
  );
}
