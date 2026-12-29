import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { sendToError } from '@/app/admin/adminLogic';
import { localize } from '@/app/auth/authLogic';
import { formatDate } from '@/app/forum/forumLogic';
import {
  approveLawyer,
  createCode,
  rejectLawyer,
} from '@/app/lawyers/lawyerApi';
import {
  DIRECTORY_URL,
  formatCode,
  needsRenewal,
} from '@/app/lawyers/lawyerLogic';
import ErrorBanner from '@/components/auth/ErrorBanner.jsx';
import FormField from '@/components/auth/FormField.jsx';
import ReasonForm from '@/components/common/ReasonForm.jsx';
import UserAvatar from '@/components/common/UserAvatar.jsx';
import { Button } from '@/components/ui/button';
import LawyerStatusBadge from './LawyerStatusBadge.jsx';

/** Le code, affiché une seule fois, et le message à envoyer au contact publié par l'Ordre. */
function CodePanel({ lawyer, issued }) {
  const { t, i18n } = useTranslation();
  const [copied, setCopied] = useState(false);
  // Sans tiret dans le message : dans un texte arabe, « 1234-5678 » s'afficherait « 5678-1234 ».
  const message = t('admin.message', {
    name: lawyer.fullName,
    code: issued.code,
    date: formatDate(issued.expiresAt, i18n.language),
    url: `${window.location.origin}/avocat/verification`,
  });

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(message);
      setCopied(true);
    } catch {
      setCopied(false); // presse-papiers refusé : le texte reste à l'écran, il peut être sélectionné
    }
  };

  return (
    <div className="space-y-3 rounded-lg border border-blue-200 bg-blue-50 p-4 text-sm text-blue-900">
      <p>
        {t('admin.codeReady')}{' '}
        <strong dir="ltr" className="inline-block text-lg tracking-widest">
          {formatCode(issued.code)}
        </strong>
      </p>
      {issued.sentTo && !issued.delivered ? (
        <p
          role="alert"
          className="rounded-md border border-amber-200 bg-amber-50 p-3 font-medium text-amber-900"
        >
          {t('admin.notSent', { email: issued.sentTo })}
        </p>
      ) : (
        <p className="font-medium">
          {issued.sentTo
            ? t('admin.sentTo', { email: issued.sentTo })
            : t('admin.codeWhere')}
        </p>
      )}
      <p
        dir="auto"
        className="whitespace-pre-line rounded-md border border-gray-200 bg-white p-3 text-gray-800"
      >
        {message}
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" size="sm" onClick={copy}>
          {t('admin.copyMessage')}
        </Button>
        <span role="status">{copied ? t('admin.copied') : ''}</span>
      </div>
      <p>{t('admin.codeOnce')}</p>
    </div>
  );
}

/** Création du code. Avec l'adresse publiée par l'Ordre, la plateforme l'envoie ; sans adresse, l'administrateur le transmet. */
function CodeForm({ busy, onSubmit, onCancel }) {
  const { t } = useTranslation();
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');

  const submit = (event) => {
    event.preventDefault();
    const problem = sendToError(email);
    setError(problem);
    if (!problem) onSubmit(email);
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-3">
      <FormField
        id="sendTo"
        type="email"
        dir="ltr"
        label="admin.sendTo"
        hint="admin.sendToHint"
        value={email}
        onChange={(event) => {
          setEmail(event.target.value);
          setError('');
        }}
        error={error}
      />
      <div className="flex flex-wrap gap-3">
        <Button type="submit" size="sm" disabled={busy}>
          {t(email.trim() ? 'admin.createAndSend' : 'admin.createCode')}
        </Button>
        <Button type="button" size="sm" variant="outline" onClick={onCancel}>
          {t('lawyer.cancel')}
        </Button>
      </div>
    </form>
  );
}

export default function LawyerCard({ lawyer, issued, onCode, onChanged }) {
  const { t, i18n } = useTranslation();
  const [action, setAction] = useState(''); // '', 'code', 'approve', 'renew', 'reject' ou 'revoke'
  const [errors, setErrors] = useState([]);
  const [busy, setBusy] = useState(false);
  const verified = lawyer.status === 'verified';
  const date = (value) => formatDate(value, i18n.language);

  const run = async (job) => {
    setBusy(true);
    setErrors([]);
    try {
      await job();
      setAction('');
      onChanged();
    } catch (error) {
      setErrors(error.messages ?? ['auth.err.generic']);
    } finally {
      setBusy(false);
    }
  };

  const facts = [
    ['auth.barNumber', lawyer.barNumber],
    [
      'lawyer.section',
      lawyer.section && t(`lawyer.sections.${lawyer.section}`),
    ],
    [
      'lawyer.governorate',
      lawyer.governorate && t(`lawyer.governorates.${lawyer.governorate}`),
    ],
    ['admin.registered', date(lawyer.createdAt)],
    ['admin.accountEmail', lawyer.email],
  ];

  return (
    <article className="space-y-4 rounded-[14px] bg-board-card p-5 shadow-board sm:p-7">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-4">
          <UserAvatar
            name={lawyer.fullName}
            photoId={lawyer.photoId}
            className="h-12 w-12"
          />
          <h2 dir="auto" className="min-w-0 break-words">
            {lawyer.fullName}
          </h2>
        </div>
        <LawyerStatusBadge status={lawyer.status} />
      </header>

      <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-3">
        {facts.map(([label, value]) => (
          <div key={label} className="min-w-0">
            <dt className="text-gray-500">{localize(t, label)}</dt>
            <dd className="break-words font-medium">
              <bdi>{value || '—'}</bdi>
            </dd>
          </div>
        ))}
      </dl>

      {lawyer.sharedNumber && (
        <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
          {t('admin.sharedNumber')}
        </p>
      )}
      {lawyer.status === 'rejected' && (
        <p className="text-sm text-gray-700">
          {t('admin.reasonGiven')} <bdi>{lawyer.reason}</bdi>
        </p>
      )}
      {(verified || lawyer.status === 'expired') && (
        <p className="text-sm text-gray-700">
          {t('admin.verifiedOn', {
            date: date(lawyer.verifiedAt) || '—',
            until: date(lawyer.verifiedUntil) || '—',
          })}{' '}
          <bdi>{lawyer.note === 'code' ? t('admin.byCode') : lawyer.note}</bdi>
        </p>
      )}
      {lawyer.status === 'code_sent' && !issued && (
        <p className="text-sm text-gray-700">
          {t('admin.waitingCode', { date: date(lawyer.codeExpiresAt) })}
        </p>
      )}

      {issued && <CodePanel lawyer={lawyer} issued={issued} />}
      <ErrorBanner messages={errors} />

      {action === 'code' && (
        <CodeForm
          busy={busy}
          onCancel={() => setAction('')}
          onSubmit={(email) =>
            run(async () => onCode(await createCode(lawyer.id, email)))
          }
        />
      )}
      {action && action !== 'code' && (
        <ReasonForm
          key={action}
          id={`${action}-note`}
          prefix={`admin.${action}`}
          busy={busy}
          onCancel={() => setAction('')}
          onSubmit={(text) =>
            run(() =>
              action === 'approve' || action === 'renew'
                ? approveLawyer(lawyer.id, text)
                : rejectLawyer(lawyer.id, text),
            )
          }
        />
      )}
      {!action && (
        <div className="flex flex-wrap items-center gap-3">
          <Button asChild size="sm" variant="outline">
            <a href={DIRECTORY_URL} target="_blank" rel="noopener noreferrer">
              {t('admin.openDirectory')}
            </a>
          </Button>
          {!verified && (
            <Button
              type="button"
              size="sm"
              disabled={busy}
              onClick={() => setAction('code')}
            >
              {lawyer.status === 'code_sent'
                ? t('admin.newCode')
                : t('admin.createCode')}
            </Button>
          )}
          {needsRenewal(lawyer) ? (
            <Button
              type="button"
              size="sm"
              variant={verified ? 'default' : 'outline'}
              onClick={() => setAction('renew')}
            >
              {t('admin.renew.open')}
            </Button>
          ) : (
            !verified && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setAction('approve')}
              >
                {t('admin.approve.open')}
              </Button>
            )
          )}
          {lawyer.status !== 'rejected' && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="text-red-700"
              onClick={() => setAction(verified ? 'revoke' : 'reject')}
            >
              {t(verified ? 'admin.revoke.open' : 'admin.reject.open')}
            </Button>
          )}
        </div>
      )}
    </article>
  );
}
