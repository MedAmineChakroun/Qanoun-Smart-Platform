import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  confirmNewsletter,
  unsubscribeNewsletter,
} from '@/app/account/accountApi';
import { parseSecretLink } from '@/app/account/accountLogic';
import useAction from '@/app/useAction';
import AuthLayout from '@/components/auth/AuthLayout.jsx';
import ErrorBanner from '@/components/auth/ErrorBanner.jsx';
import { Button } from '@/components/ui/button';

/**
 * Liens des e-mails de la lettre d'information : « #confirmer=… » et « #desabonner=… ».
 * Rien ne se fait sans un clic : certaines messageries ouvrent les liens toutes seules pour les analyser.
 */
export default function NewsletterLink() {
  const { t } = useTranslation();
  document.title = `${t('account.letter.title')} - Qanoun-AI`;
  const { hash } = useLocation();
  const { confirmer, desabonner } = parseSecretLink(hash);
  const { busy, errors, run } = useAction();
  const [done, setDone] = useState(false);
  const action = confirmer ? 'confirm' : 'unsubscribe';

  const submit = async () => {
    const ok = await run(() =>
      confirmer
        ? confirmNewsletter(confirmer)
        : unsubscribeNewsletter(desabonner),
    );
    if (ok) setDone(true);
  };

  return (
    <AuthLayout
      title={t('account.letter.title')}
      footer={
        <Link to="/" className="font-medium text-blue-700 hover:underline">
          {t('nav.home')}
        </Link>
      }
    >
      {confirmer || desabonner ? (
        <div className="space-y-4">
          <p role="status" className="text-gray-800">
            {t(`account.letter.${action}.${done ? 'done' : 'ask'}`)}
          </p>
          <ErrorBanner messages={errors} />
          {!done && (
            <Button
              type="button"
              className="w-full"
              disabled={busy}
              onClick={submit}
            >
              {t(`account.letter.${action}.submit`)}
            </Button>
          )}
        </div>
      ) : (
        <ErrorBanner messages={['auth.err.linkInvalid']} />
      )}
    </AuthLayout>
  );
}
