import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { forgotPassword } from '@/app/account/accountApi';
import { emailProblem } from '@/app/auth/authLogic';
import useAction from '@/app/useAction';
import AuthLayout from '@/components/auth/AuthLayout.jsx';
import ErrorBanner from '@/components/auth/ErrorBanner.jsx';
import FormField from '@/components/auth/FormField.jsx';
import { Button } from '@/components/ui/button';

/** Demande d'un lien. La réponse est la même que l'adresse ait un compte ou non : elle ne révèle rien. */
export default function ForgotPassword() {
  const { t } = useTranslation();
  document.title = `${t('account.forgot.title')} - Qanoun-AI`;
  const { busy, errors, run } = useAction();
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    const problem = emailProblem(email);
    setError(problem);
    if (!problem && (await run(() => forgotPassword(email)))) setSent(true);
  };

  return (
    <AuthLayout
      title={t('account.forgot.title')}
      subtitle={sent ? undefined : t('account.forgot.subtitle')}
      footer={
        <Link
          to="/sign-in"
          className="font-medium text-blue-700 hover:underline"
        >
          {t('account.forgot.back')}
        </Link>
      }
    >
      {sent ? (
        <p role="status" className="text-gray-800">
          {t('account.forgot.sent')}
        </p>
      ) : (
        <form onSubmit={submit} noValidate className="space-y-4">
          <ErrorBanner messages={errors} />
          <FormField
            id="email"
            type="email"
            label="auth.email"
            autoComplete="email"
            value={email}
            onChange={(event) => {
              setEmail(event.target.value);
              setError('');
            }}
            error={error}
          />
          <Button type="submit" className="w-full" disabled={busy}>
            {t('account.forgot.submit')}
          </Button>
        </form>
      )}
    </AuthLayout>
  );
}
